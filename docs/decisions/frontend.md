# Frontend decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

CT16 records are scoped technical decisions. ADR004 establishes the effectiveness of its named earlier merged records. AUTH-SESSION/CT16-SESSION supersede only the old reload-loss, no-cookie/no-refresh and client-only-logout clauses. Later route/start-page/transport/error extensions apply only to their named operations. Dated availability tables describe historical activation, never substitute for current WORKSPACE_ROUTES/source. Executed tests and independent-review outcomes belong in testing.md or their immutable evidence source.

## Decision and revision map

<a id="auth-response-timing--ct16-auth-clock-2026-12-08-r1"></a>

### Auth response timing — CT16-AUTH-CLOCK-2026-12-08-r2

The Leader's 8 December PR #360 instruction authorizes verification and repair of
device-dependent sign-in refusal after registration. This bounded clarification
refines only the frontend receipt/expiry projection; backend JWT validation,
PT15M lifetime, zero skew, session authority and API representations stay unchanged.
The Leader's subsequent PR #360 focused security/integration review with remediation
also authorizes this r2 correction: it supersedes only r1's wall-clock projection,
retaining its request-bound budget and precision deduction. Remediation verification
is author-side; independent acceptance remains separate.

Successful login/refresh issues a fresh token. The browser validates its fixed
profile and `exp - iat = expiresIn = 900`, without comparing server epochs with
the device wall clock. A private monotonic deadline starts before request dispatch;
its budget deducts one second for the issuer's whole-second truncation. Network,
body and coordination time consume that budget. Installation and all eligibility,
expiry, renewal and retry checks retain that monotonic coordinate; changing the
device wall clock never changes the budget. It never restarts at receipt or
installation. An exhausted budget is refused. Visible focus, pageshow and visibility
wake signals revalidate through the existing single-flight refresh, including on
platforms whose monotonic clock pauses during sleep; overlapping wake signals share
work. A cookie-operation response crossing a known wake is revalidated once with
the resulting cookie under the same operation lock before installation. A further
wake during that confirmation refuses the response; credentials are never replayed
and confirmation cannot loop. The required canonical session UUID is checked before installation. No timing
metadata enters the wire DTO or persistent storage. Backend signature, future-iat,
expiry and current-session checks remain authoritative for every protected call.

The Leader's focused PR #360 closure delegation also clarifies the failure boundary:
explicit sign-in confirmation must retain the credential response's user and `sid`,
including without Web Locks. An accepted exchange whose confirmation fails or is
cancelled ends the local session without background cookie adoption. A current
protected 401 racing wake validation may join that same refresh as restoration;
it never replays the protected request, and later sign-out/sign-in still wins.

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [ADR002 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR006 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR010 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR014 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [ADR005 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [ADR013 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [setup.md original (frontend contracts)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 45 topic slices; unrelated decisions stay with their owning domain |
| [testing.md original (testing contracts)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr002-ct16minimum--delegated_approved"></a>

## CT16.minimum — DELEGATED_APPROVED

Original record: [CT16.minimum — DELEGATED_APPROVED](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L47-L69).

Use native fetch in existing shared/api/httpClient.ts with explicit VITE_API_BASE_URL (absolute origin or same-origin /api path), JSON request/response normalization matching OpenAPI, typed PageResponse and ProblemDetail in shared/types/apiTypes.ts. Bearer token held in Auth-provider memory only; reload requires login. Send Authorization only to the configured API origin; no browser persistent token storage, URL token or default credentials cookie. On401 clear memory and request login; preserve403 separately; show safe English validation/general/network errors. No automatic retries for POST; GET retries, cancellation and router package selection remain deferred. Feature-specific clients use existing authApi.ts and frontend/src/features/catalogue/api/catalogueApi.ts paths; no new Axios/client framework dependency.

Rationale: Native fetch satisfies the bounded client need without dependency duplication. Memory-only token handling reduces durable token theft, with explicit re-login usability cost.

Alternatives considered: Multiple clients or cookie/token hybrids create inconsistent trust behavior. Hand-written routing makes deep links and history harder. Latest router is not automatically compatible with the declared Node range; no runtime upgrade is selected.

Owner: Frontend @heizseung; Auth and Leader review. Consumers: CT16, FE03, FE07, QA07. Checkpoints: ['CT16.http', 'CT16.shell', 'CT16.auth', 'FE03', 'FE07 consumed client'].

Deferred: Server logout semantics; router dependency selection and full Frontend behavior; no existing executable consumer assumed.

**CT16 path correction provenance — 24 October 2026:** Under the Leader's
explicit “CodeMastery — Bounded Technical Approval Under Explicit Leader
Delegation”, Codex technically approves only the mistaken `courseApi.ts`
reference correction above to the canonical existing
`frontend/src/features/catalogue/api/catalogueApi.ts`. The immutable original
repository tree and current approved inventory agree on this location. See
[CT16-2026-10-24-r1](../setup.md#ct16-delegated-technical-approval--24-october-2026)
for authority, evidence and protected-integration gates. This correction is
**[LEADER_APPROVED](README.md#approval-status-labels)**; no filename, API, unrelated ADR002
clause or historical disposition is changed, and no implementation is authorized.

<a id="hybrid-session-operation-precedence"></a>

## Hybrid-session operation precedence and request bounds

| Record | Authority and scope |
| --- | --- |
| [ADR014 §§14–17 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L370-L616) | Same AUTH-SESSION/CT16-SESSION delegation; revisions unchanged; author remediation, not independent acceptance |

A broadcast sign-out advances restore epoch and generation and settles restoring, so a late restore cannot install. An explicit sign-in supersedes a pending restore; it is cancelled only by a newer sign-in or sign-out. Expiry, current-session 401 and refused refresh end only the old session and never cancel a pending sign-in. A failed sign-in re-runs the restore it superseded.

Apply precedence consistently: renewal < restore/adoption < explicit sign-in < sign-out. Renewal discards a result if a sign-in is pending or began after renewal. The A01 completion-order protocol below guarantees a normal new renewal after overlapping failed/cancelled sign-in, including abandonment while queued; a one-sided deferred flag is insufficient. Web Locks still serialize cross-tab cookie operations, no mutation is replayed, and the sign-out request has the same 15-second bound as refresh. A hung sign-in inside that lock remains a recorded availability limitation.

<a id="adr006-6-ct37embed"></a>

## CT37.embed

Original record: [6. CT37.embed](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L250-L285).

Approve YouTube's privacy-enhanced embedded player as the **single initial provider**.
Canonical stored URL is exactly `https://www.youtube-nocookie.com/embed/{videoId}`,
where videoId is a nonempty ASCII sequence of letters, digits, `_` or `-`.
Backend accepts only this form after outer ASCII-space trim. Reject any query,
fragment, userinfo, port, backslash, percent escape, control character, additional
path segment, scheme/host variation, playlist or raw HTML. Parse as URL and compare
the entire canonical serialization; host-prefix or substring checks are insufficient.
Frontend revalidates before embedding and constructs src from the validated ID and
fixed origin. Existing unsupported stored URLs render safe unavailable text; do not
follow redirects or proxy/fetch arbitrary URLs server-side. Provider approval does
not approve any specific third-party video, licence, provenance or seed row.

Use existing LessonContent.tsx / instructor MaterialForm.tsx. Initially show a
keyboard-accessible “Load external video” control naming YouTube; create no iframe,
thumbnail, provider script, preconnect or external request before activation.
On activation use a React-created iframe with title, controls, allowFullScreen,
`allow="encrypted-media; fullscreen"`, no autoplay/JS API/query parameters and
referrerPolicy=`strict-origin-when-cross-origin` (origin only across origins, no
bearer or protected URL parameters). No arbitrary embed HTML or Markdown HTML path.
If viewport cannot provide the provider's 200×200 minimum, offer the validated
YouTube watch link instead of a too-small player. External links use noopener
noreferrer; loading/playback never marks completion or mastery. Provider failure
leaves text/progress/resume available. No SDK, token, API key or new dependency.

Rationale: one fixed origin and canonical URL prevent arbitrary-frame/SSRF paths,
while explicit activation isolates third-party loading from existing Markdown.
The provider requires a Referer; suppressing it would break playback. Privacy-
enhanced mode is not a claim of zero provider data collection after activation.
Source references: [YouTube embed/privacy mode](https://support.google.com/youtube/answer/171780?hl=en),
[player parameters and viewport](https://developers.google.com/youtube/player_parameters),
[embedded-client identification](https://developers.google.com/youtube/terms/required-minimum-functionality).
Actual browser/player behavior, content rights and deployment frame policy remain
verification gates; this task performs no playback or media-rights acceptance.

### Native lazy player — CT37-EMBED-2026-12-06-r2

**DELEGATED_APPROVED.** The Leader's explicit PR #344 F–J continuation of
6 December 2026 authorizes replacing explicit activation with native lazy loading
and the necessary pre-play third-party requests. This supersedes only r1's Load
control and prohibition on provider requests before activation. The fixed provider,
canonical stored/validated URL, exact iframe src, no query/autoplay/JS API, title,
fullscreen, referrer policy and no completion/mastery side effect remain binding.

A React-created `loading="lazy"` privacy-enhanced YouTube iframe reserves a 16:9
region with a 200 px minimum height and is emitted only when both measured dimensions
meet the provider's 200 px minimum. Native lazy loading is browser-scheduled, not a
promise of no pre-visibility requests. The native provider owns its real thumbnail,
branding, controls, error UI and captions. The validated watch link remains visible
for unavailable/non-embeddable videos or blocked requests. No unreliable cross-origin
error inference, simulated player, parent-page thumbnail request, SDK or preconnect
is added. Other Markdown image/HTML policies, trusted API origins and deployment
security controls are unchanged; this permits only the existing provider frame and
its required third-party resources. Privacy-enhanced mode does not mean zero data
collection before Play. Actual playback/content rights remain verification gates.

Alternatives: keep explicit activation (rejected for the authorized pre-play player
requirement), manually fetch thumbnails (adds parent requests and imitates provider
UI), or load a player SDK (unnecessary for native controls). References: the existing
[YouTube privacy-mode](https://support.google.com/youtube/answer/171780?hl=en) and
[player requirements](https://developers.google.com/youtube/player_parameters).
Independent review, protected integration and release are separate.

<a id="adr010-13-ct37widget"></a>

## CT37.widget

Original record: [13. CT37.widget](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L562-L596).

The shared widget is the existing `frontend/src/shared/components/FileUploadField.tsx`.
Its upload field stays presentational; the same file may also export the shared
download action. Feature API files (`assignmentApi.ts`, `gradingApi.ts`,
`instructorCourseApi.ts`, `learningApi.ts`) call the §11 transport. No new file
or dependency.

- **Upload.** One file. `accept` and the requirement text come from §5: “PDF file”
  for materials, “PDF or ZIP file” for submissions. Client checks (extension,
  non-empty) only improve feedback; the backend decides. States: idle, uploading
  (indeterminate progress), accepted (file name and server time), rejected (safe
  message). The control is disabled while a request is pending; there is no
  automatic retry; cancellation uses the request signal. After a network failure or
  a 500 the outcome is unknown (§5 can keep an upload whose commit outcome was
  unknown): the UI reloads the resource and shows its current file before
  offering another upload.
  Replacing an existing submission requires an explicit confirmation showing the
  current file name and time.
- **Messages.** 400 field errors are shown verbatim; 409 maps to “The deadline has
  passed.” or “This submission has been graded and can no longer be replaced.”
  (from the reloaded state); 413 to “The file is larger than the allowed size.”;
  other failures to the shared generic messages. The size limit is not displayed,
  because the frontend receives no configuration.
- **Download.** A button fetches the Blob through the shared transport, creates an
  object URL, triggers an anchor with the server filename, then revokes the URL.
  No inline preview, iframe or new tab; nothing is persisted.
- **Grading precondition.** The grading view (`gradingApi.ts`) keeps each
  submission row's `submittedAt` as the exact string from the response and sends
  that string unchanged as the grade request's `submittedAt` (§9); its TypeScript
  type is `string`, and it never passes through `Date`. After a 409 the view
  reloads the submission row before another grade can be saved.
- **Accessibility.** Keyboard operation, the existing `aria-describedby`
  requirement text and the existing `role="status"` region are kept; all text is English.

<a id="adr014-7-ct16-session-2026-11-16-r1--frontend-session-coordination"></a>

## `CT16-SESSION-2026-11-16-r1` — frontend session coordination

Original record: [7. `CT16-SESSION-2026-11-16-r1` — frontend session coordination](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L191-L226).

`AuthProvider` (existing file) gains the `refreshSessions` lifecycle, enabled by `App`:

- **Bootstrap.** On load it restores from the cookie (`POST /api/auth/refresh` with
  credentials). While restoring, `restoring` is true: protected routes show “Restoring
  your session…” instead of redirecting, the landing page waits, and header sign-in
  actions are hidden. A document opened at `/preview` does not restore, keeping the
  design preview network-free (CT14).
- **Renewal.** 60 seconds before access-token expiry (never sooner than 30 seconds
  after the previous schedule, so a fast browser clock cannot loop). Same user and same
  `sid` (decoded only for this comparison) is an **in-place** rotation: generation,
  mounted pages and their requests stay current. A different user or session is a
  replacement with a new generation. A refusal (401/403/unusable response) ends the
  session with the existing session-ended notice; network or 5xx failures retry every
  10 seconds until expiry. Waking after expiry clears and restores once, rate-limited.
- **Single flight and cross-tab coordination.** One refresh per document at a time
  (also under React StrictMode). Sign-in, refresh and sign-out of all tabs run under
  one Web Lock (`codemastery-auth-session`), so each tab sends the newest rotated
  cookie and a late response cannot overwrite a newer cookie; without Web Locks only
  the document is serialized and the server's 30-second grace absorbs races.
  A `BroadcastChannel` (`codemastery-auth`) tells other tabs `signed-out` (clear
  without a request) and `signed-in` (adopt the cookie session).
- **Logout.** Clears the browser state immediately (also offline), broadcasts, then
  calls logout with `keepalive`. Until the server confirms, a non-secret marker
  (`codemastery.auth.pendingSignOut`) makes the next load retry logout instead of
  restoring; a successful sign-in removes it. No token is ever stored.
- **Unchanged.** Generation/attempt discipline, stale-response suppression, 401 on the
  current session clears it, 403 preserves it, network/5xx are not authentication
  failures, **no automatic replay of any mutation** (no idempotency contract exists),
  routes, English copy and accessibility.
- **Transport.** `httpClient.ts` sends `credentials: 'include'` only for public `POST`
  to `/auth/login`, `/auth/refresh` and `/auth/logout` (logout also `keepalive`);
  everything else keeps `credentials: 'omit'`, and callers still cannot set credential
  headers. A 204 is accepted only where expected and its body is never read.

<a id="adr014-17-comprehensive-audit-remediation-a01-and-main-integration--17-november-2026"></a>

## Comprehensive audit remediation (A01) and main integration — 17 November 2026

Original record: [17. Comprehensive audit remediation (A01) and main integration — 17 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L555-L616).

Under the same ADR014 delegation, A01 restores the existing CT16-SESSION guarantee without changing IDs, public AuthContextValue, backend, REST or database. Each explicit sign-in publishes a promise settled for every outcome, including abandonment while queued. A completed renewal waits while any sign-in is pending, then checks current state: a replaced generation/sign-out/expiry discards it; an overlapping failed/cancelled sign-in that left the session in place triggers one normal renewal from the current cookie; otherwise install the result. Both completion orders are covered. Recovery uses the existing single flight and Web Lock, occurs at most once per overlapping sign-in, treats a changed sid as session replacement, and ends the session on refusal. Precedence remains renewal < restore/adoption < explicit sign-in < sign-out; no mutation is replayed. The F01–F05/N01/N02/A01 regression histories and ordinary main merges are commit-pinned verification provenance; they do not independently accept this record. Residual risks remain PENDING_LEADER_RISK_ACCEPTANCE.

<a id="adr005-162-r2-bounded-ct16-no-content-transport-extension"></a>

## No-content transport extension

| Record | Authority and scope |
| --- | --- |
| [16.2 R2: bounded CT16 no-content transport extension](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1274-L1341) | CT16-B1-NO-CONTENT-2026-11-09-r1: DELEGATED_APPROVED; only five named graph operations. |

The existing `frontend/src/shared/api/httpClient.ts` always requires JSON media and
calls `response.json()` for successful responses. Merely setting expectedStatus=204
is insufficient; it currently produces a protocol failure after a server mutation
could have committed. This record specifies the later authorized extension; no
transport or application implementation is delivered here.

In the existing file, retain `RequestOptions<T>`/its JSON defaults and add optional
`responseMode?: 'json'`. Add a named `NoContentRequestOptions` based on the same
request/security/cancellation fields, with `responseMode: 'no-content'`,
`expectedStatus: 204` and `decode?: never`. Its exact additive shape and request
entry-point overloads are:

```typescript
type NoContentRequestOptions =
    Omit<RequestOptions<never>, 'responseMode' | 'expectedStatus' | 'decode'> &
    { responseMode: 'no-content'; expectedStatus: 204; decode?: never };
declare function request(path: string, options: NoContentRequestOptions): Promise<void>;
declare function request<T>(path: string, options: RequestOptions<T>): Promise<T>;
```

The function returned by `createHttpClient` exposes those same two call signatures.

No-content mode is explicitly selected only by approved 204 operations. Existing
callers without responseMode still require exact status, JSON media, a nonempty
valid JSON body and successful runtime decoding. They continue returning `Promise<T>`;
204 remains a protocol failure for a JSON caller. No-content mode rejects a decoder
or non-204 expectedStatus as a configuration error before fetch, including untyped
callers. No inference from method, missing decoder, empty payload or response status
may silently switch modes. Raw Response objects/credentials are not exposed.

For an explicitly selected no-content request: validate options, capture/check
session and operation generation, send through the same normalized path, bearer,
credentials:'omit', redirect:'error' and cancellation policy. After fetch, perform
all current-session/operation/expiry/abort checks and current authenticated-401
invalidation **before** success handling. Only exact **204** succeeds, followed by
a final current check immediately before returning `undefined`. Do not require
Content-Type, read/parse JSON or invoke any DTO decoder for that success. Incidental
Content-Type is not a JSON parsing instruction. Unexpected 200/201/202 successes
are protocol failures, not synthetic void success. Non-success responses use the
unchanged safe ProblemDetail/status/fallback logic even in no-content mode; a
matching expected success must never suppress an HTTP error. No retries.

Scope: `deleteCourseSkill`, `addCoursePrerequisite`, `removeCoursePrerequisite`,
`mapCourseLessonSkill`, `unmapCourseLessonSkill` in OpenAPI (§8.1). All five retain
204 with **no response content** and no fabricated JSON DTO. Server/final-ingress
acceptance must verify actual empty 204 framing (including no Content-Length under
[RFC 9110 §§8.6/15.3.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.5));
a Fetch null body alone does not establish what was sent on the wire.

FE18's existing `skill-graph-editor/api/skillGraphApi.ts` returns `Promise<void>`
for these five operations through the shared no-content mode. The existing hook
and page update mutation outcome only for the still-current Course/operation.
An acknowledged current 204 is success and permits a deliberate graph GET to
refresh canonical state; a failed refresh leaves the acknowledged mutation intact
and the view requiring refresh. No optimistic fabricated graph, duplicate retry,
false rollback or authentication reset. Cancelled/obsolete results cannot update
a later Course/session; cancellation never proves the server rolled back.
The response-metadata extension required for settings GET/N1 remains additive and
separately verified; no-content support does not expose a PUT validator.

Changing the five successes to JSON 200 would unnecessarily alter the approved API;
a feature-local fetch duplicates security/cancellation logic; accepting empty JSON
success globally weakens existing decoder guarantees. The explicit opt-in overload
is the smallest compatible extension. It adds no dependency, file, framework,
endpoint, generic binary/multipart/streaming transport or feature implementation.

<a id="adr005-18-fe18-bounded-public-errors-and-production-settings--29-november-2026"></a>

## S20 public-error admission, conditional settings and header scope

| Record | Authority and scope |
| --- | --- |
| [18. FE18 bounded public errors and production settings — 29 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1549-L1649) | FE18-N7/SETTINGS/HEADER-2026-11-29-r1: DELEGATED_APPROVED under the explicit FE18 instruction; author verification is distinct from acceptance. |

**DELEGATED_APPROVED; FE18-N7-2026-11-29-r1.** Codex's delegated technical
approval under the Project Leader/Repository Owner's explicit “Full FE18
Implementation, Bounded Upstream Remediation, Delegated Contract Reconciliation,
Parallel Frontend Integration & Comprehensive Final Audit” instruction. Scope is
Issue #203, its eleven consumed operations and the bounded supporting changes
below. This is author-side implementation/technical selection, not independent
acceptance, personal Leader review, operational risk acceptance or merge authority.

### Deficiency, selection and predecessor clauses

S20 requires explainable refusals, but CT16's implemented status-only error
normalizer discarded even §17's safe AD08 details. AD07 used diagnostic-only
exceptions for self-edges/cycles/referenced deletion. FE16-N7-2026-11-27-r1
explicitly excludes S20 and cannot resolve this discrepancy.

Retain CT18's envelope checks and diagnostic isolation. Amend only CT16's
status-only normalization for the following authenticated operation/status pairs:

- `replaceCourseAdaptiveSettings`, 409: the two exact threshold-freeze messages
  already emitted by AD08; the fixed busy message “Course configuration is busy.
  Reload settings before trying again.”; and §17's readiness grammar.
- `addCoursePrerequisite`, 409: “This prerequisite would create a cycle.”
- Add/remove prerequisite, 400: “A skill cannot be its own prerequisite.”
- `deleteCourseSkill`, 409: “A referenced skill cannot be deleted.” This also
  covers the existing specifically identified FK refusal for Question/mastery
  references; no SQL message or constraint name reaches the response.

Admission requires the expected UUID route, HTTP method, authenticated request,
actual status and the existing `about:blank`/title/status/instance envelope.
Readiness detail is a closed, ordered, nonduplicated list of §17's four labels:
no skills; no published Lessons; positive int64 count of unmapped published
Lessons; positive int64 count of skills below positive int32 configured n.
The whole message is bounded to 400 characters. No identifiers, names, arbitrary
extensions, rejected values or arbitrary field messages are admitted. Unknown
wording, malformed counts/envelopes, other operations/methods/statuses and all
unrelated consumers retain the existing safe fallback.

Mapping 400/404 and generic validation failures retain CT18's safe form/row
fallback. AD08's closed deserializer does not promise field-level errors: local
exact integer/rational validation supplies actionable form guidance; no backend
field details are fabricated. No global public-detail forwarding or generic
caller-provided decoder is introduced. Rejected alternatives were globally
exposing `detail`, guessing causes from status alone, and adding a new public
error-code schema across every producer. The closed existing-message grammar is
the smallest compatible change; later producer wording changes must update the
bounded consumer and tests together.

This supersedes only the status-only handling of those named S20 pairs. It
preserves §17, CT18 sanitization, N1, R1–R3, CT03 concealment, every unrelated
consumer and FE16-N7's separate scope. OpenAPI descriptions record the same
bounded messages without changing response DTOs or permissions.

### Settings, concurrency and supporting scope

**FE18-SETTINGS-2026-11-29-r1.** Preserve S20/D11-2. GET body and a syntactically
strong single ETag are one immutable write snapshot. Draft text is separate;
positive bounded-int fractions use BigInt cross-products. No default policy is
invented for disabled/null-policy Courses. One deliberately submitted PUT uses
only the snapshot tag, never If-None-Match. 400/409 retain the snapshot/draft;
412/428 and unknown outcomes invalidate and read again, compare every field and
require a deliberate reconciliation. Acknowledged PUT body is shown while the
mandatory GET runs; failed refresh never negates the save. No mutation replay.

The Course shell's existing synchronous operation owner serializes settings,
Lesson/mapping and complete multi-step skill saves. Each skill HTTP operation
still commits independently; acknowledged, refused, unknown and unattempted
steps are reported separately. The composing owner retains sent work across
child unmounts. A remounted Settings tab invalidates any read begun before that
retained write settles and obtains a new paired GET before another write.
Course/session keys, cancellation ownership and dirty-navigation guards remain
mandatory. A current GET after transport loss is inspection, not proof that an
unobserved server operation has terminated.

Estimated supporting scope by functional responsibility: FE03 #56 **5–10%**
(closed error admission and regression coverage); AD07 #165 **under 5%** (three
safe refusal texts, including its FK adapter); AD08 #166 **under 5%** (busy text);
FE14 #199 **under 5%** (optional mark-only graph-staleness notification, avoiding
a duplicate GET when the existing shared owner owns refresh). Existing A14
metadata/no-content/session/CORS capabilities are consumed, not reimplemented.
No migrations, new dependencies, module boundary or major upstream capability.
AD13, diagnostics, learner Mastery Map and Instructor insights remain excluded.

Implementation/test locations and actual verification are recorded in
repository-structure.md, setup.md and testing.md. Required independent review,
hosted CI, protected integration, QA and release/deployment remain separate.

**FE18-HEADER-2026-11-29-r1 (same explicit delegation).** Real Chromium/WebKit
S20 reflow qualification exposed a shared header defect: at 360 px with the
notification utility and account button, flex shrank the account button to 12 px
while its nonshrinking avatar remained 40 px; document scroll width became 377 px.
This is FE34 #255 supporting scope, estimated **under 5%** of its full theme/shell
foundation. Preserve the mobile account target at 52 px. At widths below 390 px
only when both an account and header utility exist, reuse the existing mark-only
lockup; retain its accessible home-link name. This narrowly amends DESIGN's
below-360-only wordmark hiding clause for that complete signed-in header. Other
headers, logo proportions, typography steps, themes and desktop account behavior
remain unchanged. Shrinking hit targets, clipping page overflow and weakening the
reflow assertion were rejected. Actual browser geometry and regression evidence
belong in testing.md; no accessibility conformance claim is made.

<a id="adr013-195-frontend-binding-part-of-ct07-practice-recommendation-r1"></a>

## Recommended-practice composition

| Record | Authority and scope |
| --- | --- |
| [19.5 Frontend binding (part of CT07-PRACTICE-RECOMMENDATION r1)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L962-L981) | CT07-PRACTICE-RECOMMENDATION-2026-11-15-r1: DELEGATED_APPROVED; exact authority and backend selection in adaptive-learning.md. |

All UI changes stay in `features/learning`, so there is no cross-feature import
(repository-structure CT16.final-state F1). The existing files involved are
`learningApi.ts`, `learningTypes.ts`, `useCourseLearning.ts`,
`CourseLearningPage.tsx` and `LessonPage.tsx`.

- **Course workspace (FE09 guidance).** For the Lesson that guidance points to,
  the client calls the operation and shows a “Recommended practice” entry. That
  Lesson is the visible current recommendation's target when one exists, otherwise
  CT22's `nextLessonId`. This is §6's “continue … with practice quiz at selected
  difficulty”.
- **Lesson page.** The same entry is shown for the open Lesson.
- **Entry content.** The Quiz title and level, the reason verbatim and a link to
  the existing CT16 quiz route. It also carries ADR011 §9's required statement:
  “Mastery states reflect the latest submitted quiz evidence for each skill.”
- **Null result.** Nothing is shown.
- **Client rules.** The client never selects a Quiz itself and never shows
  thresholds. Text is plain and in English, and the layout is responsive.

FE09 composes the existing CT33 clients at the route boundary. Course/Lesson
advice is reconciled against canonical progress; inconsistent reads expose
read-only recovery without blocking lesson content. Practice belongs to the current
Course, Lesson target, session and advice read; replacement reads discard old
results. Guidance and practice failures have separate explicit read retries.
A practice transport/decoding failure retries only practice. A cross-read conflict
discards advice; deliberate recovery refreshes the canonical workspace, then CT33
and practice. Transient recovery failures keep admitted lesson content usable
and wait for explicit retry. Canonical workspace 403/404 refusals instead discard
admission and show the existing access/unavailable state; optional advisory
refusals do not establish loss of learning access. No mutation is replayed.

<a id="ct16http--addressing-and-request-boundary"></a>

## HTTP addressing, decoding and cancellation

| Record | Authority and scope |
| --- | --- |
| [CT16.http — addressing and request boundary](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1643-L1739) | CT16-2026-10-24-r1: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED under ADR004. The 18 October source was a proposal; the 24 October instruction approves these exact bounded conventions. Cookie exceptions are governed only by AUTH-SESSION/CT16-SESSION. |

Select one native-fetch client in existing `src/shared/api/httpClient.ts` and
shared transport types in `src/shared/types/apiTypes.ts`; feature clients own
operation DTOs, decoding and domain interpretation. Reject Axios, duplicate
transport stacks and generated-client/tooling additions as unnecessary for this
bounded slice. Generic TypeScript types are not runtime JSON validation: each
selected feature decoder checks required fields, types and approved enum values
before exposing successful data. Malformed success data is a protocol failure.
Publish typed request options for authentication mode/cancellation and distinguish
HTTP/problem, network, cancellation and protocol failures in the shared artifact.
Frontend/consumer review of its actual exported TypeScript signatures precedes
feature binding; this selects no additional file or REST interface.

Require explicit `VITE_API_BASE_URL` when the API client is actually consumed;
the independent presentation bootstrap may still build without it. Trim outer
whitespace, reject empty/placeholder values and accept exactly these forms:

| Input | Normalized API root |
| --- | --- |
| Absolute HTTP(S) origin, with optional trailing `/` and no other path | That origin followed by `/api` |
| `/api` or `/api/` | Current browser origin followed by `/api` |

Reject user-info, query, fragment, protocol-relative addresses, arbitrary prefixes
and absolute URLs containing an API path; do not guess whether `/api` is already
present. HTTPS is required outside already-approved loopback development.
No real deployment hostname is selected. An absolute origin supports current
host-local `http://localhost:8080`; same-origin `/api` requires a real proxy and
is not provided by the current Vite/Nginx configuration.

Feature callers supply API-root-relative paths such as `/courses`, not `/api/courses`,
and query parameters separately. They cannot supply arbitrary URLs, origins,
credentials or Authorization headers. The client rejects URL schemes, `//`,
backslashes, traversal/dot segments (including encoded forms) and fragments,
and verifies the final normalized URL remains inside the configured origin and
`/api/` namespace. Encode each resource path segment; serialize queries with
`URLSearchParams`. Never concatenate untrusted input into the API origin.

Use explicit public/authenticated request mode; never infer authentication from
whether a token happens to exist. Public registration/login/catalogue/detail
omit Authorization even during a signed-in session. Authenticated calls capture
the current session generation/token and fail locally if absent/expired. Only
the configured API origin receives the bearer. All API fetches use
`credentials: 'omit'` and `redirect: 'error'`; do not discover an unsafe redirect
after following it. No cookie authentication or refresh flow is introduced.
A rejected redirect is a transport failure, not a new login signal.
Authenticated requests and register/login also use `cache: 'no-store'` to avoid
retaining private responses in the browser HTTP cache. This client policy does
not prove correct server/proxy cache controls or replace private-state cleanup.

For selected JSON operations send `Accept: application/json, application/problem+json`;
set `Content-Type: application/json` only with a JSON body. Feature clients select
the exact documented method, status and payload. No GET body, implicit mutation,
upload contract or undocumented endpoint is added. Future CT09 multipart/download
operations require their own approved decoding/content-type rules.

Parse JSON only for the expected media type (allow its parameters). Successful
status must match the operation; empty bodies are accepted only where its
contract permits them. Non-success responses never become successful data.
On an error, preserve HTTP status independently of body parsing. Accept only
CT18's `application/problem+json` envelope with matching status and expected field
types; malformed/HTML/empty error bodies produce a safe generic fallback while
retaining HTTP status. Never render raw response bodies, stack traces or HTML.
Render approved safe English problem text as plain text; otherwise use a local
English fallback. Field validation maps `errors[{field,code,message}]` to known
form fields, retaining the approved field/code ordering; unknown fields remain
a general error. Never display rejected passwords/tokens, database details or
network exception strings. Do not log request credentials or sensitive bodies.

| Outcome | Client interpretation |
| --- | --- |
| 400 / 409 | Approved validation/conflict handling; preserve session. |
| 401 from public login | Invalid credentials; does not clear an unrelated current session. |
| 401 from authenticated call | Clear only the still-current captured session, request login; no replay. |
| 403 | Forbidden state; retain session, no login loop or mutation retry. |
| 404 | Unavailable resource; no distinction exposing concealed content. |
| 405 / 415 / 5xx or unexpected status | Safe operation/general failure; no automatic logout. |
| Network/CORS/TLS/redirect failure | Safe connectivity failure; browser cannot reliably distinguish every cause; preserve session. |
| Caller cancellation / superseded response | Suppress obsolete result/error UI; do not mislabel as server denial. |

Typed `PageResponse<T>` retains exactly `content,page,size,totalElements,totalPages`.
Use zero-based page, default 0/20 and size 1–100; invalid inputs are not silently
clamped. Beyond-last-page remains a successful empty page, with server totals.
Do not derive totals from returned content, add fields or send unsupported
search/filter/sort parameters. Feature code validates its item DTOs.

Select **no automatic retries**, including GET: simple predictable behavior and
no duplicate authentication/side effects. A user may explicitly retry a current
read; a failed mutation has uncertain completion after transport loss and is
not blindly resubmitted. No idempotency mechanism is invented. Reject GET-retry
backoff machinery as unnecessary for Interim and mutation retries as unsafe.

Support caller-owned `AbortSignal`; abort superseded reads, unmounted consumers
and session-bound work on invalidation. A cancelled fetch does not cancel a
committed server mutation. No unmeasured global numeric timeout is selected:
without an operation-specific approved deadline, only caller cancellation
applies. A later approved operation deadline must distinguish timeout from
explicit cancellation and must not imply rollback. Cancellation plus generation
checks is required because abort can race with already-resolved promises.

<a id="ct16auth--memory-session-and-concurrency"></a>

## Session generations and request ownership

| Record | Authority and scope |
| --- | --- |
| [CT16.auth — memory session and concurrency](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1743-L1790) | CT16-2026-10-24-r1; the original no-cookie/no-refresh/client-local-logout scope is superseded only by ADR014. |

AuthProvider owns the memory-only access token and validated user snapshot; useAuth exposes it to features. Each authenticated request captures a monotonic generation and may publish data or invalidate authentication only while that generation remains current. Features also reject superseded same-session request identities. Login attempts use increasing identifiers: only the latest live attempt may install a validated response; a failed replacement login preserves an unrelated valid session. Logout invalidates pending work immediately. No token/user snapshot enters persistent storage, URL, history or logs. Conservative UI expiry uses the request-bound budget above, checked before sends and on resume; only the backend authorizes. AUTH-SESSION/CT16-SESSION below provide the later cookie bootstrap/renewal/logout mechanism and F04/F05/N02/A01 precedence; all other generation, cancellation and privacy obligations remain.

The bearer must be valid at dispatch. Response/body completion checks the live
expiry of the same session generation: in-place renewal can preserve pending
responses after the dispatched bearer expires. Logout, replacement, live session
expiry, cancellation and feature-level guards still reject stale completion.
A 401 may clear authentication only when both its captured generation and bearer
still match the installed session; the provider checks them atomically. A refused
superseded-bearer request remains an HTTP 401, preserves the renewed session and
allows explicit read recovery without treating a refused mutation as successful
or replaying it. Consumers must not infer session termination from that status
alone. This implements the existing generation contract
in [PR #308](https://github.com/chi-thanh-nguyen/codemastery/pull/308), without a
new authentication or backend admission policy.

<a id="ct16shell--router-providers-and-navigation"></a>

## Router composition and initial routing rationale

| Record | Authority and scope |
| --- | --- |
| [CT16.shell — router, providers and navigation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1794-L1847) | CT16-2026-10-24-r1: LEADER_APPROVED under ADR004. The 24 October decision selected exact react-router 7.18.4; dated 18 October alternatives below are provenance. Later production-route and start-page amendments govern their exact scopes. |

The 18 October proposal recommended **React Router declarative `BrowserRouter`**,
with nested `Routes`,
`Route` and `Outlet`, using existing routes/index.tsx, routePaths.ts and
ProtectedRoute.tsx. Its original status was dependency proposal only: adding
the package,
manifest/lockfile edits and implementation require **separate explicit Leader
authorization** and normal review. No dependency is added by this contract.

| Alternative | Assessment |
| --- | --- |
| `react-router` **7.18.4**, declarative mode | Preferred compatible pinned candidate: official registry metadata declares Node >=20 and React/ReactDOM >=18, covering current manifest Node `^22.12.0 \|\| ^24.0.0` and React 19.3.0. No framework/server/Vite-router plugin needed. Recheck release/security metadata at dependency approval. |
| Current `react-router` 8.4.0 | Not selected: requires Node >=22.22.0, excluding part of the repository's declared Node range; do not silently raise its floor. |
| Hash routing | Avoids server fallback but adds fragment URLs despite existing history fallback capability; not preferred. |
| Handwritten History API router | No package, but recreates matching, nested guards, history subscriptions and redirect edge cases; higher maintenance burden. |
| Framework/data-router stack | Loaders/actions/build/server conventions exceed the selected shell need and overlap feature HTTP/session ownership. |

Sources checked 18 October: [official declarative installation](https://reactrouter.com/start/declarative/installation),
[BrowserRouter](https://reactrouter.com/api/declarative-routers/BrowserRouter),
[pinned 7.18.4 package metadata](https://registry.npmjs.org/react-router/7.18.4) and
[8.4.0 package metadata](https://registry.npmjs.org/react-router/8.4.0).
Current CI uses Node 22; the frontend image uses Node 22.23.3. Neither narrows
the approved manifest range automatically. Keep existing npm scripts unchanged.

Propose public `/login`, `/register`, `/courses` and `/courses/:courseId` routes;
`/` replaces to `/courses`. These are browser routes, not new REST operations.
Keep future protected feature routes gated by their own approved functionality;
no profile, recovery, enrolment, Instructor or Administrator operation is approved
here. Render unknown-route and wrong-role English states within existing route
composition rather than inventing new page files. Public catalogue does not
require login or a complete protected Course access contract.

App.tsx composes the existing theme/CssBaseline, one BrowserRouter, one
AuthProvider above route consumers, then existing Auth/Dashboard layouts as
appropriate. AuthProvider state/HTTP coordination does not require router APIs;
route consumers perform navigation so the provider is independently usable.
Keep StrictMode in main.tsx. Do not treat PR #74's showcase navigation/sample
identity as real routes or signed-in state; reuse its presentation without
carrying demo callbacks into real behavior. No extra provider framework is needed.

Unauthenticated protected navigation replaces to login and retains only a
validated same-origin internal destination in memory. Reject external URLs,
protocol-relative paths and API/asset destinations. After successful login,
replace to that still-permitted route, otherwise `/courses`; do not replay an
attempted mutation. Wrong-role users retain their session and see forbidden UI,
not another login redirect. No implicit Administrator role inheritance. Backend
403 remains authoritative even if the navigation role is stale.

Support back/forward and direct deep links; reload loses Auth memory. Nginx's
existing history fallback serves browser routes, while assets retain real 404s.
CT17 must route `/api` before the SPA fallback; HTML returned for an API path is
a protocol failure. Show loading per current operation, safe errors with explicit
retry for reads, and empty states distinct from failures. Clean up subscriptions,
abort work and suppress obsolete callbacks on navigation/unmount. Never hide a
backend denial by routing to a fabricated success view.

### PR #340 UI refinement — CT16-UI-REFINEMENT-2026-12-03-r1

**DELEGATED_APPROVED.** The Project Leader's explicit PR #340 instructions of
3 December 2026 authorize these presentation amendments;
[DESIGN r15](../../DESIGN.md#design-decisions-of-r15-3-december-2026) (D15-1–D15-16)
owns the exact specification. Author verification does not establish independent
acceptance, protected integration or deployment authorization.

- **CT16.shell / FE28:** desktop utilities read Theme → Notifications (when the
  role has that destination) → Account menu; Landing Catalogue sits beside the
  wordmark. Supersedes D13-2/D13-3 and FE28's bell-first order only.
- **CT16.profile-data / CT30:** the decoded session `user.id` and discussion
  `authorId` seed the shared, local deterministic avatar palette. Names and roles
  never seed colour; nothing is added to markup, storage, telemetry or requests.
- **S4 membership:** one primary course action, a secondary My courses link and a
  Course actions overflow (Assessments, confirmed Leave course); other roles see no
  membership notice. Server membership, mutation recovery and confirmation are unchanged.
- **Theme:** System, Light and Dark keep radio semantics; the effective System
  scheme is an accessible description, not a visible caption.
- **Guidance and hover:** every entry keeps its family tint and soft layers;
  Remedial and Recommended practice share Lilac. Guidance pills, action-bearing
  cards, rows, notification links, graph nodes and quiz navigator circles use the
  existing hover tokens, with reduced motion dropping movement.
- **Notification destinations (FE28, S15, F10):** a validated CT11 descriptor
  renders one native link through the route registry and role guards. An
  Instructor reply opens the course Q&A with its `lessonId` selector; a Learner
  reply opens the Lesson `#discussion` fragment, focused by the route focus owner.
  Legacy rows stay plain text, opening never marks read and target APIs
  reauthorize. Supersedes the message-only restriction only; preview keeps
  message-only sample rows.
- **Interaction quality:** clipboard outcomes stay local to the current sample;
  question-sheet drafts keep the existing confirmation, unload and native-link
  rules; headers reflow at enlarged text with skip links clipped until focused;
  the grading save bar is sticky with caret clearance; audit timestamps wrap at
  the date/time boundary.
- **Course editor tabs** use canonical route constants; the course Learners
  section stays distinct from the global `/teach/learners` selector.

No public REST, persistence, security policy, dependency or route change is
selected by this slice.

### PR #345 navigation — CT16-NAVIGATION-2026-12-05-r1

**DELEGATED_APPROVED.** The Project Leader's explicit PR #345 instruction of
5 December 2026 authorizes this CT16.shell refinement;
[DESIGN r16](../../DESIGN.md#design-decisions-of-r16-5-december-2026) (D16-1–D16-5)
and [Navigation semantics](../../DESIGN.md#navigation-semantics) own the behavior.
Author verification does not establish independent acceptance, protected
integration or deployment authorization.

- **One owner, memory only.** `shared/hooks/useNavigationHistory.tsx` records, for
  each history entry of the current document, its in-app origin entry, presentation
  state and scroll position. `AppRouter` provides it keyed by the Auth generation
  and user, so a session change clears it. Nothing is written to the URL, history
  state or storage; a reload starts empty. The declarative `BrowserRouter`
  (CT16.shell) is kept: no data router, blocker or new dependency.
- **Returns.** `PageHeader` back links and breadcrumbs, and workflow returns
  (`useReturnTo`) after their unsaved-edit confirmation, navigate in the
  application. They take `navigate(-n)` only to a recorded origin entry that still
  exists (a replaced entry is dropped) and React Router's history indices prove it
  lies exactly `n` entries back. The current native key and index are checked again
  at activation; missing or inconsistent indices use the canonical path. Only one
  history step may be outstanding; repeated activations during it are ignored. A delayed confirmation cannot navigate after
  session end/replacement or role change; a stale contextual origin falls back to
  the canonical destination. A canonical push is an upward step that records no origin.
  Contextual targets come from the route
  registry (`returnPlace`): live for the role, same `courseId`, outside the current
  page's lineage and never an attempt, form or editor. Labels come from that
  registry, not from history data; only same-origin application paths qualify.
  Authored Markdown links (`MarkdownRenderer`) navigate in the application on a
  plain primary click only for a workspace route; API, file, asset and external
  destinations stay native. Link activations (back links and breadcrumbs without
  their own `onClick`, Markdown links) go through the shell navigation guard, so a
  mounted editor with unsaved edits asks first; workflow returns run after their own
  confirmation. `CircleAction` and every such link keep native modified, middle and
  new-tab clicks, with the same query and fragment as the plain-click destination.
- **Restoration.** `useEntryState` keeps plain presentation values per entry; pages
  read their server data again. A page that stays mounted adopts the returned
  entry's value in the same render (render-time checks see it), keeps its on-screen
  value for a new entry and starts from its initial value in a new session. Setters
  belong to their entry/session; obsolete async settlements cannot update another
  entry. Grading lists reconcile restored pagination with authoritative result bounds.
  Entries the browser discards on a new navigation are forgotten. While the provider is mounted,
  `history.scrollRestoration` is `manual`: a pushed page scrolls to the top, and
  Back/Forward re-apply the saved position while the page renders, until it
  settles, the reader scrolls or presses a key, or a bounded time passes. Same-path
  PUSH/REPLACE entries retain visible scroll through query changes and short loading
  states; an explicit fragment keeps its own scroll intent. Session end cancels restoration.
  Route focus keeps its intent rules and focuses the heading with `preventScroll`
  (the `#discussion` fragment still scrolls to its target).
- **Shell rendering.** The canvas outline is written to the element in its
  ResizeObserver callback (before paint) instead of through React state. The
  canvas reach is a small state machine (`nextReachShape`): slide, in-place rise
  (closed at the target, style flushed, then raised) and in-place sink by mask
  height with a proportional edge overlap, a sink freezing the painted position of
  an interrupted slide; jumps for first placement, layout,
  breakpoint and navigation-set changes; no transition with reduced motion.

Timed Quiz and Diagnostic identity, answer durability, cancellation, session
generations and unsaved-editor guards are unchanged. No public REST,
persistence, security policy, dependency or route path is added.

<a id="ct16-delegated-technical-approval--24-october-2026"></a>

## CT16 transport, shell and dependency approval

| Record | Authority and scope |
| --- | --- |
| [CT16 delegated technical approval — 24 October 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1743-L2053) | CT16-2026-10-24-r1: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. |

On 24 October 2026 the Leader’s explicit “CodeMastery — Bounded Technical Approval Under Explicit Leader Delegation” instruction delegated technical investigation, reconciliation and approval to Codex for only CT16/CT17’s named slices, plus the ADR002 path correction. Codex approved the HTTP addressing/decoder/error/cancellation/no-retry contract, generation/attempt/expiry discipline, declarative BrowserRouter/Routes/Route/Outlet with one AuthProvider, exact production dependency react-router 7.18.4 (no range; no react-router-dom/framework/Vite-router/server stack), and the mistaken courseApi.ts reference correction to features/catalogue/api/catalogueApi.ts. This authorized documentation, not installation, manifest edits, application implementation, runtime acceptance or Issue closure. ADR004 later makes the exact bounded merged records effective. Official compatibility/advisory observations were dated 24 October; the selection covered Node ^22.12.0 || ^24.0.0 and React/ReactDOM 19.3.0, while v8’s higher Node floor was rejected. A dated no-advisory result is no future security guarantee. Review the actual lockfile/transitives and consumers during authorized implementation. Contract examples require malicious-path/redirect rejection, exact status/media/runtime decoding, current/public/stale-401 separation, 403 preservation, no obsolete private callbacks, expiry checks and browser deep-link/back-forward behavior; examples are not executed QA. Scoped no-content, multipart, binary, metadata and status-set extensions are recorded separately in this topic.

<a id="ct16-interim-technical-coverage-certification--24-october-2026"></a>

## Interim decision-coverage boundary

| Record | Authority and scope |
| --- | --- |
| [CT16 Interim technical coverage certification — 24 October 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2057-L2110) | CT16-INTERIM-COVERAGE-2026-10-24-r1: LEADER_APPROVED; CT16_INTERIM_TECHNICAL_SCOPE_COMPLETE only. |

The 24 October Leader instruction “CodeMastery — Complete Interim Technical Contract Approvals (CT16, CT17, CT14)” delegates this coverage determination to Codex. It certifies technical-decision completeness only for Interim Minimum, retaining CT16-2026-10-24-r1 without reopening or broadening it. Contract inputs remain CT01 register/login, CT18 errors/page, CT38 consumed base URL and the bounded public catalogue. UI password validation must count Unicode code points and UTF-8 bytes, not JavaScript string.length. Reusable guards/providers, English states, decoding/cancellation and routing need actual feature implementation, approved test placement and independent browser→REST→PostgreSQL evidence. CT22 membership and later feature/profile/recovery/adaptive decisions are outside that certification unless separately approved. No implementation, QA, runtime/deployment acceptance, eligible CODEOWNER review or protection waiver follows from coverage.

<a id="f1--feature-state-ownership-and-cross-feature-invalidation"></a>

## Feature state ownership and accessible composition

| Record | Authority and scope |
| --- | --- |
| [F1 — feature state ownership and cross-feature invalidation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2148-L2237) | CT16-FINAL-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED under ADR004. Codex approved only F1/F2 under “CodeMastery — Consolidate Contract Approval PRs and Complete Eligible Final Technical Approvals”, 25 October 2026; later scoped extensions govern the listed historical deferrals. |

**Checkpoint CT16.final-state: APPROVE** the reusable composition boundary for
future *separately approved* feature operations, without approving those operations.
Keep transient feature/query state in its owning feature's existing hooks/pages;
share it only at the closest composing React owner that actually needs it.
AuthProvider owns authentication, theme owns presentation policy, and routes
compose features. Do not turn AuthProvider or a shared component into an enrolment,
attempt, mastery or administration data store. No global store/cache/event-bus
library, cross-feature internal import, new provider/file or duplicate client.

When approved feature operations interact, the composing caller explicitly owns
revalidation of affected reads through the existing approved feature client/hook.
Publish only a decoded, operation-defined outcome; do not infer a transaction's
completion or start dependent business effects from a generic HTTP success alone.
Do not optimistically manufacture server-owned membership/progress/mastery state,
replay a mutation after transport loss, or invent a cross-module event. On an
uncertain outcome, retain a safe pending/error state and re-read only an approved
read operation when the feature contract permits it. No rollback/retry semantics
are supplied to an unapproved feature.

Use operation identity plus the existing session-generation/cancellation rules;
private feature data cannot outlive its owning session. Route unmount invalidates
owned callbacks; same-session superseded reads cannot overwrite the current view.
Independent public catalogue state is not fabricated as private state. Navigation
availability is derived from the approved current role/feature policy, never used
as backend authorization; concrete routes/menu permissions await their owner.

Alternatives: a global cache/state framework adds dependency/invalidation policy
without current need; ad-hoc cross-feature subscriptions duplicate business state.
Select React ownership and explicit composing calls already supported by the stack.
Acceptance: a late response cannot restore discarded private state; one feature
cannot mutate another's owned state implicitly; successful rendering never implies
unapproved enrolment/scoring/admin effects. Interface review checks existing
hooks/client inputs/outputs, not invented backend DTOs or a new route registry.

### F2 — accessible and responsive application composition

**Checkpoint CT16.final-accessible-composition: APPROVE** application-level
integration conventions using existing React/MUI/FE01 components: semantic main/
navigation/form structure, named controls and links, keyboard-operable actions,
visible focus, programmatic field-error associations and announced loading/error
state. A new route moves focus to its meaningful content heading; an ordinary
async update must not steal focus from ongoing input. Failed form submission
exposes and focuses an actionable invalid field or error summary. Existing dialog
focus trapping/return behavior is preserved, not recreated in page code.

Do not communicate authorization/error/mastery state by colour alone; retain
readable English labels and actual unavailable/forbidden states. Compose the
existing responsive layouts without concealing required actions/content on mobile
or placing fixed overlays over focused content. Reuse current theme and FE01
caller-owned formatting; no new global breakpoint/locale/timezone/precision policy,
WCAG conformance claim, icon system or accessibility dependency is selected.
An inaccessible component integration must be corrected rather than treated as
compliant merely because MUI is installed.

Alternatives: mouse-only callbacks and visual-only errors fail the interaction
boundary; a second component/audit framework is unnecessary for these conventions.
Acceptance review observes keyboard traversal, meaningful names/status, focus after
navigation/error/dialog, mobile content access and no stale update focus theft.
Real browser/accessibility verification remains separate; existing CT14/QA07 and
feature-specific approved tests supply evidence only within their actual scope.

Technical evidence: [React state ownership](https://react.dev/learn/sharing-state-between-components),
[MUI composition](https://mui.com/material-ui/guides/composition/), actual existing
app/providers/routes/layouts/theme inventory and official requirements §6.
Sources inform the selections; this explicit delegation supplies their authority.
No installed package version is changed or claimed to have passed an audit here.

### Entire retained Final decision inventory

| Pending/retained subject | Classification | Exact prerequisite or disposition |
| --- | --- | --- |
| HTTP JSON addressing/errors/decoding/cancellation, generation/expiry, router and reusable guards | E — ALREADY APPROVED | Preserve 24 October clauses; no redundant approval or broader Auth policy |
| State ownership/invalidation and accessibility composition | A — READY FOR DELEGATED TECHNICAL APPROVAL | F1/F2 selected and technically approved in the 25 October record; its pending-integration wording is historical under ADR004 |
| Concrete feature APIs, routes, menu destinations and role/resource policies | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT21 authoring/display/search, CT22, Assessment/Adaptive/Interaction/Admin owning operations must define actual payloads/access/workflows first |
| Multipart, download/stream/binary errors, upload limits and storage delivery | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT09/owning feature contract and actual response/request boundaries; current JSON contract does not approve these transports |
| Recovery/profile/session evolution for additional workflows | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT02/owning account workflow and CT01 security authority; no new endpoint, refresh, server logout or persistent storage |
| New state/client/router dependency or runtime change | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | No current need or compatible/security-reviewed candidate beyond existing approved stack; existing router pin retained |
| Adaptive/skill-map state/API integration | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT05/CT06/CT07/CT08/CT24/CT40 and actual approved consumers; this record supplies no policy/threshold/event |
| Production origin/exposure/security exception | C — LEADER-RESERVED DECISION | Actual CT17 binding and personal authority, not a frontend-default selection |

**CT16_FINAL_TECHNICAL_SCOPE_PARTIALLY_APPROVED.** F1/F2 are complete reusable
CT16-owned selections; concrete transport/workflow integrations remain gated as
listed. No whole Final or Issue approval is claimed. #98 at
2f459d47a9c398d55dc75c2b4c16622cdaa2adeb and #101 at
8417205b0c5445a1ebace7b8a5f13847c50eddf5 still require separately authorized
remediation; their code is not retroactively approved. Frontend @heizseung owns
implementation; Auth/Course/affected feature owners review actual consumed
boundaries. Sole-Leader documentation CODEOWNER/author conflict, independent
last-push review, exact-head CI/security checks and protected integration remain.
No reviewer, merge, implementation permission or actual QA success is invented.

<a id="p1--authenticated-profile-route-and-navigation"></a>

## Read-only Profile routing, presentation and privacy

| Record | Authority and scope |
| --- | --- |
| [P1 — authenticated Profile route and navigation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2276-L2395) | CT16-PROFILE-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED under ADR004. Authority: explicit Leader instruction “CodeMastery — Complete Additional CT16, CT17 and CT14 Technical Approvals in Existing PRs”, 25 October; P1/P2/P3 only. Session restoration supersession remains bounded by ADR014. |

**Checkpoint CT16.profile-routing: APPROVE** one additional browser route,
**/profile**, for an effective, unexpired authenticated session of any existing
role. Compose the existing ProfilePage through the selected declarative
BrowserRouter/Routes/Route/Outlet architecture and existing ProtectedRoute; reuse
one AuthProvider and FE01 layouts. No new router/provider/file, role inheritance,
permission, role-specific administration route or backend operation is selected.
Show one English Profile navigation destination only for the current eligible
session; hiding a link is not authorization. Route protection must also apply to
address-bar entry, internal navigation and browser back/forward.

An anonymous/expired visit renders no Profile subtree or old user fields and
replaces the protected history entry with /login. Capture only the validated
literal return pathname /profile in transient provider/router memory, without
query/fragment, user fields or credentials. After a valid, still-current login,
consume it once and replace to /profile; otherwise retain the existing /courses
fallback. Do not accept a URL/query/history-payload return target supplied by a
caller as authority. Explicit logout clears a stored return destination; its
redirect must not re-arm that destination from the discarded Profile. A new
deliberate protected-route visit can establish a new return intent. Reuse CT16's
external/API/asset/traversal rejection; no open redirect. A fresh document load loses both session and return memory; a new
anonymous /profile entry may capture /profile again, not restore an old session.

*Amendment, 7 November 2026 (Leader instruction, recorded here without changing the
approved text above):* when no `/profile` return is pending, a Learner's sign-in
fallback is `/home` (Learner home) instead of `/courses`; Instructors and
Administrators keep `/courses`. The return capture, one-time consumption, rejection
of caller-supplied targets and logout behavior are unchanged.

*Amendment, 8 November 2026 (`CT16-ROUTES-2026-11-08-r1`, delegated technical approval; see [the CT16 route map](#ct16routes--ct16-routes-2026-11-08-r1--delegated_approved)):* Instructors start at `/teach` and Administrators at `/admin` once those screens are routed in production; until then both keep `/courses`. The Learner fallback, return capture and one-time consumption are unchanged.

Expiry, logout or an [eligible authenticated 401](#ct16auth--memory-session-and-concurrency) invalidates the session
before personal content can be published and replaces the active protected route
with /login. Navigating back cannot reveal the discarded session. Evaluate
current eligibility before rendering, not only in a post-render redirect effect;
check expiry on resume/pageshow as well as the existing timer/pre-send checks.
No Profile network request or polling is introduced. CT17 serves the same static
SPA shell for deep links; it must not embed personal data in HTML or turn /api
failures into that shell. Client guards do not replace backend authorization.

### P2 — exact read-only session presentation

**Checkpoint CT16.profile-data: APPROVE** projection of the validated current
LoginResponse.user snapshot only, through existing useAuth, in the existing
ProfilePage. The feature owns presentation; AuthProvider owns the snapshot and
its generation. There is no independently fetched/cached Profile resource.

| Existing field | Permitted presentation and invariant |
| --- | --- |
| id | Display only the current session's decoded UUID as plain text with an English User ID label; never as a token or lookup/directory capability. |
| displayName | Render the returned display name as React text with an English label/heading; do not interpret HTML/Markdown, derive identity from the login email, or add another normalization/truncation rule. Preserve the validated value. |
| role | Display exactly Learner, Instructor or Administrator with a Role label; do not present it as a list of granted permissions, ownership or implicit Administrator inheritance. |

The existing LoginResponse decoder must establish the approved user/token/expiry
shape before atomic session installation. Missing/invalid required user data is
a protocol failure; do not mount a partially populated Profile or synthesize data.
A failed replacement login leaves an unrelated valid current session intact.
The snapshot is login-time display data, not a live account-status/role authority
or a guarantee of subsequent freshness; backend checks remain authoritative.
Do not expose accessToken, JWT claims, email, account status, password/hash, image,
settings or permissions. No edit form, password change, account management,
/api/profile, /api/users/me, public directory or extra request is approved.
Additional fields/freshness/workflows await the owning CT01/CT02/API contract.

### P3 — lifecycle and privacy

**Checkpoint CT16.profile-lifecycle: APPROVE** the following concrete application
of the already approved generation/expiry/logout rules, without changing CT01:

- Install Profile eligibility/data only with the successfully decoded, latest live
  login attempt in the still-current generation. Do not reuse registration's
  PublicUser as an authenticated session or automatically log in after registration.
- Logout, expiry and eligible current-session 401 clear the token/user/private
  state, invalidate pending attempts/callbacks and remove personal UI. Stale/public
  failures, cancellation, 403 and network/5xx errors do not invalidate another
  valid session. Delayed login cannot resurrect a logout.
- Successful session replacement atomically removes the previous user's private
  view/state and installs the new snapshot/generation. A response from session A
  cannot publish into session B, even if both have the same user UUID.
- Read Profile values directly from current eligible provider state; do not copy
  them into an independently persistent page cache. Route unmount/navigation
  releases page-owned references/listeners/work and invalidates callbacks. Leaving
  Profile alone does not log out or delete the still-valid provider session.
  StrictMode mount/cleanup must not duplicate listeners or restore old data.
- Refresh starts anonymous. Tokens/user snapshots never enter localStorage,
  sessionStorage, IndexedDB, cookies, URLs/query/hash, history.state, logs,
  diagnostics, analytics or a service-worker cache. No new persistence or telemetry
  mechanism is introduced. This is state isolation, not forensic memory erasure.

### Acceptance, consumers and retained gates

Frontend @heizseung owns separately authorized implementation in the existing
files; Auth @duyduyit reviews DTO/session consumption, Leader reviews documentation,
and QA07 owns independent browser/integration evidence. CT14's bounded Profile/Auth
extension in [PR #106](https://github.com/chi-thanh-nguyen/codemastery/pull/106)
allocates deterministic cases to the existing provider and route suites. Verify
all three roles, anonymous deep link/refresh, safe one-use return, expiry/logout,
back/forward, replacement/late callbacks, exact plain-text fields and zero Profile
requests. Real browser history/focus/responsive and configured Auth/security proof
remain distinct from DOM tests. No result is claimed by this record.

Alternatives: a /me/Profile endpoint duplicates an adequate login snapshot and
requires missing Auth/API authority; local persistence changes CT01 security;
a dedicated Profile cache creates stale cross-session state. Select the existing
session projection and guard. Auth-free rendering or JWT role-based permission
claims violate the established boundary.

This is an **additional read-only Profile capability**, not part of or an expansion
to [CT20.I](governance.md#adr002-ct20i--leader_authorized_by_explicit_instruction).
CT16-2026-10-24-r1, CT16-INTERIM-COVERAGE-2026-10-24-r1, CT16-FINAL-2026-10-25-r1
and the ADR002 path correction remain intact. Earlier route/Profile deferrals
are prospectively refined only for /profile and these three fields/lifecycle;
all Profile API/mutation/recovery deferrals remain. CT16 Final coverage remains
partial. #98's existing Profile code/state-only navigation/session races are not
retrospectively approved. Effective CT01 and exact CT16 protected integration,
separate implementation authorization, actual login producer, required checks,
eligible independent CODEOWNER/last-push review and QA evidence remain gates.

Technical references: [declarative route composition](https://reactrouter.com/7.18.4/start/declarative/routing)
and [React state ownership/reset](https://react.dev/learn/preserving-and-resetting-state);
these support the existing-stack mechanism, not new backend authority.

<a id="ct16-route-map-learner-home-composition-and-ct37-markdown-policy--8-november-2026"></a>

## Production route map, Learner home and safe Markdown

| Record | Authority and scope |
| --- | --- |
| [CT16 route map, Learner home composition and CT37 Markdown policy — 8 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2400-L2485) | CT16-ROUTES/LEARNER-HOME-2026-11-08-r1 and CT37-MARKDOWN-2026-11-08-r1: DELEGATED_APPROVED; original distinct scope/authority retained. |

These records were approved on 8 November 2026 by delegated technical approval, as each record states; this section is their authoritative repository location. Earlier CT16 records above are unchanged; where a record below resolves or amends one, it says so.

### `CT16.routes` — CT16-ROUTES-2026-11-08-r1 — DELEGATED_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Scope.** Browser paths, guard roles, navigation destinations, active navigation item and role start pages for the Final screens of [DESIGN.md r6](https://github.com/chi-thanh-nguyen/codemastery/blob/4eb5b70be0c98df14e162b34d2c0314b02ab47b5/DESIGN.md#information-architecture). It resolves the "routes, menu destinations" part of the CT16-FINAL disposition "Concrete feature APIs, routes, menu destinations and role/resource policies — D — DEFER" (`docs/setup.md`); feature APIs and role/resource policies stay with their owning contracts.

| Path | Screen | Guard (navigation only) | Active item | Owning Issue |
| --- | --- | --- | --- | --- |
| `/forgot-password`, `/reset-password` | Recovery | anonymous | — | FE06 (how the reset capability is carried is CT02's decision) |
| `/courses/:courseId/learn` | S7 Path | Learner | My courses | FE08 |
| `/courses/:courseId/lessons/:lessonId` | S8 Lesson | Learner | My courses | FE08 |
| `/courses/:courseId/diagnostic` | S9 entry and result | Learner | My courses | FE09 |
| `/courses/:courseId/mastery` | S14 Mastery Map | Learner | My courses | FE12 |
| `/courses/:courseId/assessments` | S10 | Learner | My courses | FE10 (quizzes), FE11 (assignments) |
| `/courses/:courseId/quizzes/:quizId`, `…/quizzes/:quizId/attempt`, `…/quizzes/:quizId/history` | Quiz intro, S11, S12 history | Learner | My courses | FE10 |
| `/courses/:courseId/attempts/:attemptId?quizId=:quizId` | S12 result | Learner | My courses | FE10 |
| `/courses/:courseId/assignments/:assignmentId` | S13 | Learner | My courses | FE11 |
| `/notifications` | S15 | Learner, Instructor (only where CT11 grants the read) | bell (current) | FE28 |
| `/teach` | S17 Teaching home | Instructor | Teaching | FE14 |
| `/teach/courses/:courseId` with tabs `/content` (default), `/settings` | S18 | Instructor | Teaching | FE14 |
| `/teach/courses/:courseId/lessons/:lessonId` | S18 lesson editor | Instructor | Teaching | FE14 |
| `/teach/courses/:courseId/skills` | S20 | Instructor | Teaching | FE18 |
| `/teach/courses/:courseId/assessments`, `…/quizzes/:quizId` | S19 bank, quiz editor | Instructor | Teaching | FE15 |
| `/teach/courses/:courseId/assignments/:assignmentId` | S19 assignment editor | Instructor | Teaching | FE16 |
| `/teach/courses/:courseId/qa` | Lesson Q&A | Instructor | Teaching | FE13 |
| `/teach/courses/:courseId/learners`, `…/learners/:learnerId` | S22 | Instructor | Teaching | FE19 |
| `/teach/learners`, `/teach/learners/:courseId`, `…/:learnerId` | S22 global workspace (PR #366 amendment below) | Instructor | Learners | FE19 |
| `/teach/grading`, `/teach/grading/:submissionId` | S21 | Instructor | Grading | FE17 |
| `/admin` | S23 Platform overview | Administrator | Overview | FE23 |
| `/admin/users`, `/admin/courses`, `/admin/reports`, `/admin/audit` | S24 | Administrator | Users, Courses, Reports, Audit log | FE20, FE21, FE22, FE23 |

Creation screens use the literal segment `new` in the identifier position (for example `/teach/courses/new`, `…/lessons/new`, `…/quizzes/new`); identifiers are UUIDs, so `new` cannot collide. Record detail in Administrator tables opens in a side sheet without a route. Query parameters inside a screen belong to its owning Issue.

**Navigation.** Learner: Home, Catalogue, My courses, bell. Instructor: Teaching, Grading, Learners, Catalogue, bell. Administrator: Overview, Users, Courses, Reports, Audit log, Catalogue. Every signed-in role keeps the account menu (Profile, Sign out). Roles never inherit each other's items. `/courses/:courseId` (detail) keeps Catalogue active; the Learner course-workspace paths above make My courses active.

**Activation rule.** A path is registered in production, and its navigation item rendered, only when its screen's consumed contracts are approved, its Issue is authorized for implementation and the screen is delivered. Until then the path shows the existing Page not found state; no preview component, placeholder or sample data is routed.

**Start pages.** Learner: `/home` (unchanged). Instructor: `/teach` once Teaching home is routed in production; Administrator: `/admin` once Platform overview is routed; until then both keep `/courses`. The one-use `/profile` return of CT16-PROFILE P1 keeps precedence and is consumed once; `/` and the logo use the same start page. This amends P1's fallback (as amended on 7 November 2026) for Instructor and Administrator only, conditional on activation; the earlier text is preserved.

**Guards.** Wrong role shows Access denied from the session role; anonymous visits replace to `/login`, and return capture stays limited to `/profile`. Guards are navigation conveniences; backend authorization in each owning contract stays authoritative.

**Alternatives considered.** A new contract Issue for routes (rejected: duplicates CT16's ownership of routing); deferring each path to its feature contract (rejected: 18 Issues gated on an unowned decision and inconsistent namespaces); the sitemap verbatim (adopted, with its "…" segments resolved directly under `/courses/:courseId/` and `/teach/courses/:courseId/`, and a `/teach/learners` entry for the Learners navigation item).

**Exclusions.** No API, payload, permission, role, dependency or new provider; no extension of return capture; no route for preview-only behavior.

**Owners for review.** Frontend lane CODEOWNER; Leader. **Unlocks.** Removes the route/navigation gate from FE06, FE08–FE23 and FE28 (each stays gated on its own contracts); consumed by FE32. **Retained gates.** Repository record in `docs/setup.md`, implementation authorization, CODEOWNER review, protected integration and verification.

### Instructor workspaces — CT16-INSTRUCTOR-WORKSPACES-2026-12-11-r1

**DELEGATED_APPROVED.** The Leader’s explicit “Instructor Workspace UX Investigation,
Remediation and Contract Reconciliation — PR #366” instruction authorizes the reported
UX remediation and necessary bounded frontend navigation/presentation amendments.
[DESIGN r34 D34-1–D34-2](../../DESIGN.md#design-decisions-of-r34-11-december-2026)
owns presentation; [PR #366](https://github.com/chi-thanh-nguyen/codemastery/pull/366)
owns implementation pending protected integration, independently reviewed acceptance and release.

- Global Learners is a workspace: `/teach/learners` chooses an owned Course;
  `/teach/learners/:courseId` retains the chooser and displays that Course’s
  learners; `…/:learnerId` reuses the existing learner detail. All activate
  **Learners**. The global detail’s canonical return is its global Course list.
- Existing `/teach/courses/:courseId/learners` and `…/:learnerId` still activate
  **Teaching**, retain FE14’s shared Course and their existing canonical return.
  No route is redirected and no delivered functionality is removed.
- Both contexts reuse FE19’s decoded list/detail and session-owned hooks. The
  global parent shares one `getOwnedCourse` read across its list/detail without
  authoring/skill-editor reads. Each learner operation still reauthorizes on the
  server. Course selection is URL-owned; pagination is server-owned and its
  presentation state stays with the history entry. A selected Course outside the
  current selector page retains its admitted owner-read label. There is no eager
  Course scan, automatic selection, fallback to another Course or durable cache.
- Register the global paths, guard composition, active item and return lineage
  together. CT16-NAVIGATION r1 and the existing focus-intent rules continue to own
  native links, modified clicks, direct entry/reload and Back/Forward restoration.
  List/detail return targets have the same Course scope in either workspace.
- Grading retains FE17’s exact query identities, reviewed-version context,
  protected download and conflict/unknown-outcome recovery. D34-2 adds an explicit
  unselected prompt and instructional state, with its existing Course/Assignment
  reads only; Teaching attention remains on S17.

This supersedes only CT16.routes’ selector-only global entry, its absent global
Course/detail registrations and the corresponding S22/F12 presentation. The
Course-specific Teaching mapping, role guards, privacy, backend/API/domain rules,
mutation/leave guards, dependencies and independent protected gates are unchanged.
A misleading active-item override and an announced transfer into Teaching were
rejected because neither retains the global Course-switching workspace. Duplicated
learner implementations were rejected in favour of shared composition.

### `CT16.learner-home` — CT16-LEARNER-HOME-2026-11-08-r1 — DELEGATED_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Historical scope.** The linked r6 screen title reflects the terminology of
8 November. D38-2 retires its external comparison criterion. For the activity
exclusion in §4 below, see [CT16-UP-NEXT-RESOURCES](#existing-resource-up-next--ct16-up-next-resources-2026-12-03-r1)
for the later, bounded addition of Deadlines, Results and Replies.

**Scope.** Which parts of [S6 Learner home](https://github.com/chi-thanh-nguyen/codemastery/blob/4eb5b70be0c98df14e162b34d2c0314b02ab47b5/DESIGN.md#s6-learner-home--implemented-active-courses--preview-full-design-high-fidelity) enter Final and from which owners, under CT16.final-state (F1: routes compose features; no cross-feature internal import or shared store). It approves no API of another contract.

1. **Your courses** stays the implemented list of active memberships (`GET /api/me/courses`). Each row may add the progress line ("N of M lessons · P%") and the canonical next lesson only when CT22.progress/CT22.resume approve a learner-scoped read that returns them for the listed memberships in one request. The page never loops one request per course.
2. **Continue learning** appears only if CT22.resume approves a learner-level "most recent position" read (US-04). The frontend never compares or ranks courses itself; without that read the tile is omitted.
3. **Up next** keeps only recommendation entries: at most one per active course, that course's current recommendation from an approved course-scoped Adaptive read (CT33 read, CT07 semantics), shown unaltered — type, target lesson, the backend reason verbatim, time — and labelled with its course. Entries follow the "Your courses" order returned by the API. No cross-course ranking, merging, scoring, filtering or selection; courses without adaptive mode or a current recommendation show none. Without an approved learner-scoped read returning per-enrollment items, the aside is omitted.
4. **Deadline, result-available and reply/announcement entries are not part of the Final Learner home** and stay Preview. Learners reach them through Notifications (CT11) and the course Assessments page.
5. Each element loads and fails independently and never hides "Your courses"; no sample data reaches `/home`.

**Alternatives considered.** A dedicated aggregated home endpoint (rejected: no single module owner and a path to cross-course adaptive logic); per-course requests from the browser (rejected: unbounded requests and partial failures); the full r6 design (rejected: no approved data for deadlines, results or typed notifications).

**Consumer requirements (recorded in CT22 and CT33; not approvals of those contracts).** CT22: a learner-scoped progress/next-lesson summary and a learner-level most-recent resume read. CT33: a learner-scoped read of each active enrollment's current recommendation without aggregation.

**Exclusions.** Cross-course adaptive learning remains a non-goal; no CT22/CT33 shape is approved. **Owners for review.** Course (CT22), Adaptive (CT33/CT07), frontend lane, Leader. **Unlocks.** FE33 (still gated on the CT22/CT33 reads).

### FE33 composition binding — 2 December 2026

Under the Leader's explicit PR #330 completion and bounded upstream delegation,
Home uses the existing CT22 filtered progress operation once for the visible
membership IDs (page 0, size 100). Join by Course ID; a missing row or changed title
is a retryable snapshot mismatch, never completion. Keep the membership list usable
and offer a fresh membership read. Traversing every progress page or assuming
independent snapshots share offsets would add requests or silently misjoin rows.

The mastery client and `useMyRecommendations` in `useMasteryMap.ts` own the CT33
learner page; the route passes its presentation into Learning. Up next pages keep
the returned order and null semantics, without intersecting, ranking or reconciling
them against another endpoint's snapshot. The original deliberate, one-page-at-a-
time read policy is refined by CT16 Guidance r4's bounded adjacent prefetch below;
no endpoint promises a shared version across requests. This bounded missing
FE09/FE12 binding leaves course guidance, diagnostic and Map behavior unchanged.
Learning owns its single public syllabus read for resume titles. Each owner read
and enrichment has independent cancellation, session ownership and retry.

This applies the existing CT16, CT22 and CT33 contracts; it amends no payload,
adaptive rule, approval or exposure policy. Alternatives rejected: per-Course
fan-out, client-selected resume/recommendations and a new aggregate Home endpoint.
Implementation-side verification and pending integration are recorded in
[PR #330](https://github.com/chi-thanh-nguyen/codemastery/pull/330); independent
review, operational-risk acceptance and deployment remain separate.

### Quiz prompt fences — CT16-QUIZ-CODE-2026-12-12-r1

**DELEGATED_APPROVED.** The Project Leader's 12 December 2026 instruction for
[PR #369](https://github.com/chi-thanh-nguyen/codemastery/pull/369), sections 1, 4–5
and 8, delegates this presentation decision and implementation to OpenAI Codex.
It supersedes only the blanket plain-text restriction for complete blocks in
Quiz prompts in DESIGN r38. [D39-1](../../DESIGN.md#design-decisions-of-r39-12-december-2026)
owns presentation. Independent review and protected integration remain separate.

Recognize a line starting with exactly three backticks, an optional language
identifier (ASCII letters, digits, `_`, `+`, `#`, `.` or `-`) and a closing line of
three backticks. Allow spaces and tabs around the identifier and after the
closing marker. Blocks do not nest. A new labelled opening leaves the previous
unclosed fragment literal. Under the Leader's PR #369 follow-up (§4.2), a
malformed opening outside code (including indentation or a longer marker)
keeps the next bare fence literal as its close. An indented or longer bare
close also ends this fragment. A valid labelled opening always starts fresh.
Inside code, invalid marker lines are payload. Otherwise bare markers pair
left to right. Preserve the nonblank payload between the two
framing line breaks, including indentation and interior line endings.
Empty, malformed and unclosed blocks stay literal. Apply
[CT37 r2](#pr-344-local-syntax-highlighting--ct37-markdown-2026-12-06-r2)
only to the isolated code. General Markdown could reinterpret program text,
create links and absorb an unclosed fence. All other text, including every
option and selection, stays literal. CT23 source, CT04 masks, identity and
key withholding, and the existing Markdown scopes are unchanged.

### `CT37.markdown` — CT37-MARKDOWN-2026-11-08-r1 — DELEGATED_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Scope.** Rendering of `lessons.content_markdown` and `learning_materials.text_content` (text materials). `CT37.embed` and `CT37.widget` stay pending.

- **Syntax.** CommonMark with GitHub-style tables and fenced code; no other extensions.
- **No HTML path.** Source is parsed to a syntax tree and rendered as React elements in `frontend/src/shared/components/MarkdownRenderer.tsx`. Raw HTML in the source (block or inline) is never interpreted: it is displayed as literal text. No `dangerouslySetInnerHTML`, `innerHTML` or HTML-string rendering is used anywhere in the path, so no HTML sanitiser is needed.
- **Links.** A link target is accepted only if it is (a) an absolute URL whose scheme is exactly `https` or `http`, or (b) a relative reference limited to a root-relative path (`/` followed by a character other than `/` or `\`) or an in-page fragment (`#…`). Everything else renders as plain text, including `javascript:`, `data:`, `vbscript:`, `file:` and any other scheme, protocol-relative `//host` and backslash forms (`\host`, `/\host`). The check runs after decoding character references and percent-encoding and removing whitespace and control characters, compares the scheme case-insensitively, and uses the standard URL parser rather than string prefixes, so encoded or obfuscated variants (for example `jav&#x61;script:` or `%6Aavascript:`) cannot pass. External links carry `rel="noopener noreferrer"`.
- **Images.** Markdown images are not loaded; they render as a link labelled by their alt text whose target follows the same link rule (otherwise the alt text is plain text), so lesson text makes no third-party requests.
- **Structure.** Markdown headings start at `h2` under the lesson's `h1`; fenced code renders with `CodeBlock` (no execution; the original no-highlighting restriction is superseded only by [r2](#pr-344-local-syntax-highlighting--ct37-markdown-2026-12-06-r2)); tables use the shared table style.
- **Backend.** Stores and returns Markdown source only; no server-side HTML rendering.
- **Verification.** Renderer tests must cover `<script>`, event-handler attributes, raw HTML blocks, `javascript:` and `data:` links and images.

**Dependency.** This policy is library-independent. Choosing a parser/renderer is a separate decision under the Dependency Policy at implementation time; any candidate must render without raw HTML and must not enable a raw-HTML plugin.

**Alternatives considered.** HTML string plus a sanitiser (rejected: keeps an HTML injection path and adds a dependency); plain text only (rejected: loses the approved text-material formatting); an in-house parser (not chosen here: maintenance and correctness risk; still allowed if it meets every rule above).

**Owners for review.** Course (CO09), frontend lane, Leader. **Unlocks.** FE08 lesson rendering and the FE14 Markdown preview tab (still gated on their other contracts).

## PR #344 local syntax highlighting — CT37-MARKDOWN-2026-12-06-r2

**DELEGATED_APPROVED.** The Project Leader's explicit PR #344 instruction of
6 December 2026, section 4, authorizes this bounded amendment and its implementation.
It supersedes only r1's no-highlighting-dependency restriction. The earlier parser
selection remains in force; its no-highlighter statement is a historical description.
Independent review, CODEOWNERS, protected integration and release remain separate.

Fenced code retains CommonMark's language identifier and source. `CodeBlock` uses
`lowlight` 3.3.0 (MIT) with direct `highlight.js` 11.11.1 (BSD-3-Clause), exact
manifest/lockfile versions compatible with lowlight's 11.11.x dependency and Node
24/Vite. Only Bash, C, C++, C#, CSS, Java, JavaScript, JSON, Python, SQL,
TypeScript and XML/HTML grammars are registered, including their aliases and the
current content's `js-nolint` alias. Grammar metadata after the fenced language
is not executable. Missing/unsupported languages, errors, source mismatch and
samples over 50,000 UTF-16 units use complete plain text. This size prefilter is
not a tokenization-time bound. Under the Leader's PR #344 independent-review and
remediation delegation, tokenization runs in one same-origin module Worker at a
time, with a 1,000 ms per-job budget including startup. Timeout or worker failure
terminates that worker and retains plain source; no automatic retry of that sample.
Unmount/replacement cancels queued or active work. Storage, display and Copy remain
complete, and no new dependency, remote service, blob URL or code execution is added.

[Lowlight](https://github.com/wooorm/lowlight) supplies a syntax tree. Only text and
span classes are rendered as React elements; no raw HTML, injected attributes,
automatic detection, execution, CDN, remote grammar or semantic-language service
is used. The local engine is delivered in a same-origin lazy chunk only for supported, size-eligible blocks; pending or failed import/initialization leaves the full source visible. The source and Copy receipt lifecycle remain unchanged. URL admission,
literal raw HTML, image-as-link policy, CSP, external-video policy (with only the
activation clause subsequently superseded by CT37.embed r2 above), backend contracts and all other CT37 security/privacy invariants remain effective.

A handwritten lexer was rejected for multi-language correctness and maintenance;
HTML-string highlighters would violate the existing no-HTML path; TextMate/WASM
editor engines add unnecessary assets and initialization for static lesson blocks.
The selected grammars cover the checked-in course fences without bundling the full
language catalogue. The Dark Modern palette is an approximation of grammar scopes;
[DESIGN D17-4](../../DESIGN.md#design-decisions-of-r17-6-december-2026) owns presentation.
Package licenses are distributed in `frontend/public/code-highlighting-NOTICES.txt`. This is a supporting frontend
dependency decision, with no architecture, API, data ownership or adaptive change.

**Lesson prose amendment — 6 December 2026.** The Leader's explicit PR #344
follow-up delegates the Reader measure and supporting implementation. Under
[DESIGN D19-1](../../DESIGN.md#design-decisions-of-r19-6-december-2026), the Lesson
owner opts `MarkdownRenderer` into 80ch paragraphs, lists and quotes for its body
and text materials. The shared default remains 70ch, including assignment and
authoring previews; table-cell wrappers remain 8ch–70ch and rich content retains
its column width. This is a presentation refinement only: parsing, source/Copy,
HTML/URL/image security, API/data ownership and approval gates are unchanged.

## PR #344 guidance presentation — CT16-GUIDANCE-2026-12-06-r1

**DELEGATED_APPROVED** under the same bounded instruction. The r1 navigation
clauses below are historical where superseded by r2; unaffected grouping, resource
read and identity obligations remain effective. Frontend entry adapters
name their functional group. Only adjacent entries with the same explicit group
and semantic family share an outer card; absent group keys stay separate. Local
entry selection never fetches, reorders or merges server pages.
The current entry retains its original fields and action. Singleton groups omit
controls; there is no timed rotation or cross-course ranking.

CT16-UP-NEXT-RESOURCES and CT16-TEACHING-ATTENTION keep their original resource
reads, sizes, ordering, independent paging/retry, cancellation and feature ownership.
Recommendations and practice can share a Recommendations card; deadlines, results,
replies, each teaching-attention kind and task notices stay distinct. Loading,
errors and blocking warnings are not converted into hidden entries. Session/route
ownership still remounts the consumer; server-page changes reset local selection.
The same independent-review delegation clarifies local identity: surviving entry
IDs, not family ordinals, match groups. A split follows its surviving selection;
a merge prefers the focused group's surviving selection, then incoming source order.
If a focused action/group disappears, the synchronous pre-mutation snapshot
recovers to its surviving group content, the first remaining group, or the empty
list. Prior blur, outside interaction, unmount or route replacement grants no
later focus claim.

**Navigation amendment — 6 December 2026.** The Leader's explicit PR #344
Focused Independent Delta Closure instruction authorizes the presentation in
[DESIGN D20-1](../../DESIGN.md#design-decisions-of-r20-6-december-2026): named
chevrons with an Item count above local card content, and explicit Previous page /
Next page buttons below the independent resource-page status. Home recommendations
share the page-control pattern. Bounds stay focusable and guarded; singleton
local groups omit controls, while filtered-empty pages retain available server
paging. Entry actions have entry identity, separate from stable group/navigation
identity, so removal cannot silently redirect a focused action. This refines
[D17-3](../../DESIGN.md#design-decisions-of-r17-6-december-2026) without changing
resource sizes, ordering, destination admission, retry or focus/session ownership.

### Unified Guidance — CT16-GUIDANCE-2026-12-07-r2

**DELEGATED_APPROVED** under the Leader’s explicit PR #343 comprehensive UI/UX
remediation instruction of 7 December 2026. Supersedes only r1’s separate local
Item toolbar/resource pager and page-reset presentation, together with DESIGN
D20-1; [D21-1](../../DESIGN.md#design-decisions-of-r21-7-december-2026) owns the
footer presentation. Within-page selection performs no read. At a boundary, the
same control requests one adjacent owner page, selecting its first eligible entry
for Next or last for Previous, retaining that direction through bounds recovery.
Successful reads resolve selection to an entry ID that survives re-reads while
still eligible. The Leader’s follow-up removes arrow hover tooltips; accessible
names remain. The later compact-navigation follow-up changes only presentation:
secondary circles and observed-height reservation. Its original current-page
counter policy is superseded only by r3 below; r4 subsequently refines boundary
loading and introduces bounded adjacent prefetch. Unaffected ordering and
error/cancellation rules remain as specified. Empty filtered/null-recommendation pages keep their
empty state and available directions; no eager crawl or invented global total.
Task updates remain one owner-ordered stream; each selected notice retains its
original semantic family and action. Separate resource groups stay independent.

Forward reads cannot be repeated while pending; Previous may cancel and return.
Failures permit explicit same-page retry or available Previous; shrinking bounds
re-read the last valid page (zero for an empty population). Navigation identity
survives reads; removal recovers to the group heading only for its current focus
owner. Entry action identity stays separate. Replaced readers, routes and sessions
invalidate stale work before commit. Resource APIs, sizes, ordering, decoders,
destination admission, security and feature ownership are unchanged. Local-only
Guidance Stack groups retain r1’s surviving-ID/split/merge selection rules.

### Global Guidance position — CT16-GUIDANCE-2026-12-07-r3

**DELEGATED_APPROVED** by the Leader’s comprehensive PR #343 root-cause audit and
remediation instruction of 7 December 2026. Supersedes only r2’s current-page
counter clause; [DESIGN D22-1](../../DESIGN.md#design-decisions-of-r22-7-december-2026)
owns presentation. For one-to-one resource adapters (Deadlines, Results, Replies,
Ungraded submissions, Unanswered questions), use the same decoded response’s page,
size and totalElements for global position/total. The owner explicitly guarantees
eligibility across all pages; the current adapter output must also retain every
row. Never combine an old total with a new page or assume an immutable snapshot.
Filtered/nullable streams (Home Recommendations, readiness, Task updates) expose
no global total: multi-page navigation says “Browse items”; a complete single
page may count its actual eligible entries. This counter amendment introduces no
page accumulation, enlarged page size, eager crawl or extra request; r4 separately
authorizes bounded adjacent caching/prefetch. All unaffected r2 lifecycle,
resource/API/security and ownership rules remain binding.

### Smooth Guidance reads — CT16-GUIDANCE-2026-12-07-r4

**DELEGATED_APPROVED** by the Leader’s explicit PR #343 Guidance navigation /
Your courses alignment follow-up of 7 December 2026, including necessary technical
contract updates. [DESIGN D23-1](../../DESIGN.md#design-decisions-of-r23-7-december-2026)
owns presentation. Supersedes only r2/r3’s boundary-only/no-extra-read policy,
FE33 composition's matching one-page-at-a-time clause and replacement-card loading
presentation; all unaffected clauses remain binding.

D23-1 also refines r2's observed-height reservation: use the current entry's latest
geometry plus the prior-card maximum, clearing old geometry on width/font changes.
Same-entry revalidation/reflow may replace its height; transient layout samples
must not become a permanent reservation. No hidden duplicate cards or clipping.

The mounted resource owner (shared by Home Recommendations and paged Guidance
consumers) may retain only the current and immediately adjacent decoded pages.
After a foreground success, warm missing immediate neighbours within its returned
bounds. Speculative completion never schedules more reads; speculative failure is
quiet and explicit navigation/retry can read again. Do not enlarge page sizes,
combine independent groups, persist snapshots, invent a TTL or infer immutability.

Activate a cached page immediately and revalidate it in the background, reusing
any in-flight read for that page. On a miss retain the selected card, announce
loading and guard repeated forward reads. Previous may cancel the miss and resume
a settled displayed snapshot without replaying its read; an interrupted activation
must revalidate again. Fresh bounds that remove the displayed page prevent resuming
it, but Previous may read an earlier page than the valid recovery target, even
during pending or failed recovery. Fresh responses replace only
their own page; use their own count/destination fields and preserve an eligible
selected ID. Changed bounds invalidate incompatible cached neighbours and cancel
out-of-bounds work; shrinking bounds recover to the last valid page with traversal
direction preserved. Foreground errors retain explicit retry; 403/404 discards
cached/displayed data. Session/route/Course/reader replacement or unmount aborts
and discards the owner’s pages, with late completion guarded before cache/display
commit. Same-session token renewal does not replace the resource owner. Local-only
stacks, APIs, sizes, ordering, decoders, destination admission, mutation rules,
security and feature ownership are unchanged.

### Authentication feedback — CT16-AUTH-FEEDBACK-2026-12-07-r1

**DELEGATED_APPROVED** by the same PR #343 instruction, within presentation only;
[DESIGN D22-2 / F1](../../DESIGN.md#f1-create-account-sign-in-and-recover-access)
owns copy and interaction. CT01/CT02/ADR014 predicates, generic credential
refusals, account-enumeration protection, verification cost and session semantics
are unchanged. Operation/status plus an admitted ProblemDetail envelope gate
registration-conflict and server field feedback; only code-owned text is shown.
Static alert summaries do not draw the shared control focus ring. Their actions
retain keyboard indicators. The existing auth form helpers own guarded pending
submit behavior, announcements outside busy forms and one relinquishable focus
claim per submission, including recovery forms. No async response reacquires a
claim after the user moves focus away.

### Contextual scrolling — CT16-CONTEXTUAL-SCROLL-2026-12-07-r1

**DELEGATED_APPROVED** by the same PR #343 instruction. Shared Page contextual
content uses native overflow/sticky behavior at the existing 1200 px aside
breakpoint; DESIGN D21-3 owns geometry, short-viewport fallback and accessibility.
Course/Lesson single-column aside grids use zero-minimum tracks so enlarged text
wraps inside that column instead of creating hidden horizontal overflow.
The existing CT16 Navigation history/session memory also holds its numeric scroll
offset per location and aside. Restoration shares the document’s bounded wait and
user-cancellation policy, waits for asynchronously loaded content and stops on
session replacement. New history entries start at zero; Back/Forward may restore
only that entry’s offset. Breakpoint and short-viewport reflow preserve the saved
offset when nested scrolling is temporarily disabled. No storage, navigation provider, wheel interception,
server-data cache or competing restoration system is added. The document, Lesson
action bar and Course Outline retain their owners.

### PR #359 consistency — CT16-UI-CONSISTENCY-2026-12-09-r1

**DELEGATED_APPROVED** under the Leader’s explicit F01–F15 PR #359 instruction,
including necessary task-scoped design, technical and structural refinements.
[DESIGN D24-1–D24-6](../../DESIGN.md#design-decisions-of-r24-9-december-2026)
owns the presentation rules. This narrowly refines CT16-AUTH-FEEDBACK r1’s
registration feedback/resend/recovery presentation and CT16-CONTEXTUAL-SCROLL
r1’s external viewport gutters. Native scrolling, history/session restoration,
Guidance paging/cache/height ownership and independent resource ordering remain.

One Auth-owned native OTP input supplies value, selection, caret, paste and
supported AutoFill to six decorative positions; no extra credential store,
dependency, endpoint or automatic submission is introduced. Public feedback stays
operation/envelope-gated; only code-owned refusals clear on code editing.
The Theme menu remains non-modal and body-portalled, using end alignment, fixed
top/left coordinates and existing collision/flip handling. Focus/dismissal,
theme persistence, header behavior and assessment state retain their owners.
Shared foreground and Guidance/notification hierarchy changes preserve semantic
backgrounds, Never-Alone cues, DTO fidelity, destinations and explicit read writes.
No domain, API, security policy or route activation changes; independent acceptance,
protected integration and deployment remain separate.

### PR #359 supplementary consistency — CT16-UI-CONSISTENCY-2026-12-09-r2

**DELEGATED_APPROVED** under the Leader's explicit F16–F26 continuation.
[DESIGN D25-1–D25-7](../../DESIGN.md#design-decisions-of-r25-9-december-2026)
owns the bounded presentation refinements. CT11 presentation r2 narrows its
visible acknowledgement rule; other r1 contracts remain. CourseMark adds two
locally attributed/permitted assets and conservative language resolution;
it adds no metadata or per-course mapping. The auth-owned AutoFill paint
preserves native controls and declares its platform limits. Alert baseline and
dismiss styling remain shared; unrelated IconButtons retain their states.
No backend, public API, schema, dependency, architecture, route activation,
credential storage, mutation replay or security-policy change. F01–F15 state,
cancellation/focus, recovery, contextual-scroll and Theme-positioning ownership,
independent acceptance, protected integration and release remain unchanged.

### S25 refinement and public illustration — 7 December 2026

The Leader’s PR #343 delegation and follow-ups authorize DESIGN D21-4. All six
original skills, including Conditionals, remain; the latest follow-up omits the
visible illustration subtitle. Graph/list rendering, shared graph/layout,
viewport and selection follow `main` (`8b998ff5`), with the Mastery Map title and
Show list / Show map. The read-only list is automatic below 600 px.

The latest quiz-journey refinement supersedes the independent uniform-state deck.
A scripted seven-step illustration starts with the original mixed snapshot:
later submitted quizzes improve Loops from Weak to Learning to Mastered, then
Conditionals from Learning to Mastered; Functions stays Unknown until assessed,
then moves to Learning and Mastered. Unassessed skills retain their states, as
CT06.production requires. Existing prerequisite relationships contextualize the
sequence without hard-blocking access. A “Replay:” prefix in the first caption
identifies the return to
the initial illustration; it is not automatic mastery decay. No Lesson completion,
score, threshold, client calculation, learner read/write or recommendation is
invented. This changes public presentation only, not quiz-owned mastery policy.

DESIGN S25 owns the sliding state explanation, synchronized graph/step position,
reserved caption/list height, remaining-time and transition pause/resume, reduced
motion and document/viewport visibility. The latest copy follow-up omits the general
mastery footnote and visible journey counter, retaining the per-state explanation.
The two-column Hero, exact headline, main graph geometry and selection remain effective.

The Leader’s separate header follow-up omits S25’s Catalogue link because the
Hero CTA already opens `/courses`; the footer and application navigation retain
their Catalogue links. Session restoration, lazy loading, public destinations, academic origin, licensing
and route activation remain effective. Author implementation and verification do
not constitute independent acceptance, protected integration or release.

<a id="batch-1-conditional-settings-client-handoff--f1f4"></a>

## Conditional settings snapshots and deliberate reconciliation

| Record | Authority and scope |
| --- | --- |
| [Batch 1 conditional settings client handoff — F1–F4](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2569-L2604) | CT06-ENABLEMENT-2026-11-08-r2 and subsequent N1/R1/R2 refinement; authority in adaptive-learning.md. |

> **Current R1/R2 refinement:** [ADR005 §16](adaptive-learning.md#adr005-r1r3-independent-review-corrections--9-november-2026) completes the precondition channel and adds the bounded CT16 no-content extension. It preserves the N1 handoff below.

[ADR005 §13](adaptive-learning.md#adr005-focused-f1f4-amendments--8-november-2026)
(`CT06-ENABLEMENT-2026-11-08-r2`) governs FE18/AD08/CO14's current contract.
This documents requirements only; it implements no client, CORS or UI behavior.
The narrow [N1 correction](adaptive-learning.md#adr005-settings-put-validator-correction)
preserves r2 approval provenance: only GET emits an ETag; successful canonicalizing
PUT must omit all validator fields, including ETag and Last-Modified.

The existing Instructor `skill-graph-editor/api/skillGraphApi.ts`,
`hooks/useSkillGraph.ts` and `components/AdaptiveSettingsPanel.tsx` must retain the
successful GET settings body and its strong ETag as one snapshot. All settings PUTs
send If-Match; 412 retains the draft, refreshes latest state, and requires deliberate
user reconciliation before resubmission. Never refresh the tag and automatically
replay a stale full form. 428 requires fetching a tag; 409 requires safe explanation
and deliberate retry/review. None clears Auth. Same-policy disable, enable and n
changes remain possible; thresholds may be changed only before submitted history
and stored mastery. No whole-Course replay/catch-up progress indicator is promised.

After successful PUT, invalidate the previous write validator and perform GET before
another update. Retain only that GET's body and ETag as a paired snapshot: a concurrent
writer may have changed the resource since PUT. Do not combine the PUT body with the
GET tag, derive a tag in the client, or reuse the prior snapshot without this refresh.
A no-op can yield the same freshly obtained ETag. Failed/cancelled or obsolete GET
does not undo a successful PUT and must not trigger automatic PUT replay; wait for a
successful current-generation GET before another write. Existing session isolation
and explicit stale-draft reconciliation remain required.

`shared/api/httpClient.ts` currently accepts custom request headers and returns only
decoded bodies. A later authorized additive response-metadata capability is required
to observe GET's ETag only after successful status/decoding and current-generation checks;
preserve existing callers, cancellation and session isolation. Its existing 412/428
safe ProblemDetail title handling also needs implementation. Do not bypass shared
transport, expose credentials, or introduce a store/framework for validators.
The existing CORS policy must allow If-Match and expose ETag for approved origins,
without changing origins, credentials or role policy. This is a bounded header
requirement, not proof of current browser integration. Use a same-origin test and
an approved-origin cross-origin test before FE18 acceptance. Current preview/local
components do not prove backend readiness or conditional-write support.

<a id="optional-settings-exclusion-precondition"></a>

## Optional settings exclusion precondition

| Record | Authority and scope |
| --- | --- |
| [Optional settings exclusion precondition](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2636-L2644) | CT16-B1-NO-CONTENT-2026-11-09-r1 handoff; settings precondition rules remain bounded to their original operation. |

Settings normally send If-Match alone. If an optional If-None-Match is sent, preserve
it into the same guarded decision; 412 can mean either failed condition even with
unchanged configuration. Preserve draft, obtain a fresh GET pair and require user
review of draft **and conditions**; do not blindly replay a matching exclusion or
`*`, discard it silently, or clear Auth. Approved-origin CORS must allow this header
when used, plus If-Match and GET ETag exposure; no origin/credential change. Preserve
N1's validator-free PUT and mandatory fresh GET body/tag pairing before another write.
[CT14 B1-O18/O19](verification-and-evaluation.md#adr005-ct14-acceptance-oracles-and-direct-consumer-traceability)
defines current tests and their existing allocation.

<a id="fe14-implementation-and-bounded-markdown-decision--26-november-2026"></a>

## Markdown renderer implementation authority

| Record | Authority and scope |
| --- | --- |
| [FE14 implementation and bounded Markdown decision — 26 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3117-L3121) | Explicit 26 November FE14 delegation; no canonical or public behavior change. |

Authority: the Project Leader's explicit “Complete FE14 Implementation, Bounded Upstream
Completion, PR #279 Replacement and Full-Scope Self-Audit” task. This record uses the
Section 6 delegated technical authority for implementation details, dependencies and focused
supporting/test files. It changes no REST contract, architecture, canonical design, owner review,
protected integration or operational exposure decision. Refs #199; bounded renderer only: #193.

<a id="bounded-fe08-renderer-adjudication"></a>

## Bounded FE08 renderer dependency

| Record | Authority and scope |
| --- | --- |
| [Bounded FE08 renderer adjudication](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3148-L3178) | Explicit FE14 necessary-upstream authority; renderer and focused tests only. |

FE14’s Markdown Preview requires the shared CT37 renderer. The approved bounded contribution is the renderer/parser/security regressions and dependency support, estimated 7 of 50 full FE08 work units (about 14%, below the task’s 20% bound). It excludes Path/order, progress, resume, completion, visits, real learning routes/content, non-Markdown PDF/video integration, responsive Lesson UI, navigation and journey recovery. At the 26 November inspected baseline, main’s renderer was empty and PR #286’s regex-based draft was unmerged; neither established a CommonMark AST baseline. The immutable source preserves the estimate and inspected revisions; this is no FE08 completion or independent acceptance.

<a id="parser-selection-and-dependency-review"></a>

## CommonMark parser and URL emission

| Record | Authority and scope |
| --- | --- |
| [Parser selection and dependency review](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3180-L3200) | Explicit FE14 delegated implementation/dependency choice, 26 November 2026. |

Selected exact production versions (MIT): `mdast-util-from-markdown` 2.1.0,
`mdast-util-gfm-table` 2.0.1, `micromark-extension-gfm-table` 2.1.2 and
`micromark-util-decode-string` 2.0.1. The npm registry was queried before installation;
Node 24.21.0 and Vite 8 consume their ESM modules, and the table adapter supports the parser's
2.x line. Manifests/lockfile are synchronized. Installation's audit returned zero known
vulnerabilities; that is a dated registry result, not a security guarantee.

Primary package documentation: [from-markdown](https://github.com/syntax-tree/mdast-util-from-markdown),
[table adapter](https://github.com/syntax-tree/mdast-util-gfm-table),
[table tokenizer](https://github.com/micromark/micromark-extension-gfm-table).
Alternatives: an in-house parser was rejected for CommonMark/security maintenance; full
`remark-gfm` would enable unapproved extensions; HTML generation plus sanitization retains an
unnecessary HTML-string path. The chosen AST is rendered through an explicit React node allowlist:
raw HTML is literal text, images become safe links, headings begin at h2, code uses CodeBlock,
and tables use MUI's shared table style. URL admission checks character references, iterative
percent decoding, whitespace/control removal and standard URL parsing. Backslashes are rejected
before Markdown escape decoding. No HTML/raw plugin, highlighter, HTML injection or automatic
image request is introduced. Original implementation was AI-assisted with Codex; package
attributions/licenses are retained in installed packages and the lockfile.

<a id="fe14-targeted-independent-review-remediation--26-november-2026"></a>

## Surviving Course operation owner and Markdown references

| Record | Authority and scope |
| --- | --- |
| [FE14 targeted independent-review remediation — 26 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3223-L3268) | Explicit FE14 independent-finding remediation authority; author verification, not independent acceptance. |

The Leader explicitly authorized additive remediation of PR #279 after independent
`REQUEST_CHANGES` at `e4d7eb3febfad8f89db1b9091c7931ed3308654a`: FE14-IR-01
(P1, sent work lost on child unmount), IR-02 (P2, encoded URL semantics) and IR-03
(P2, nested reference definitions). The original implementation and A1–A4 audit
above remain historical evidence; they do not close these subsequent findings.
This is author remediation with Codex assistance, not independent acceptance.

Within CT16.final-state F1, the existing Course composing owner now registers a
single operation/controller before dispatch. Course and mapping mutation runners
share its synchronous entry barrier. A child can disappear without aborting that
owner's sent request; its callbacks are still discarded. Course/session replacement
or owner teardown aborts and invalidates the old work. Explicit upload cancellation
and the owner's "Stop waiting" action still signal cancellation, never rollback.
Known settlement establishes the floor of an authoritative Course/graph GET; an
older GET cannot answer it. Failed recovery retains the floor and supports explicit
read retry. Settings acknowledgments are recorded by the surviving owner; drafting
can continue after acknowledgment, but another dependent write waits for recovery.

Unknown/cancelled transport outcomes retain a visible uncertainty notice even
after inspection. CT16/CT37 permit resource inspection before a new deliberate
attempt; that inspection does not prove termination of an unobserved transaction.
There is no mutation replay, transaction-status endpoint, idempotency key, global
store/provider, timeout or browser-history blocker. Native Back/Forward retains
DESIGN A15's limitation. Leaving the whole composing owner still follows CT16
session/cancellation rules; this correction guarantees child-route survival.

Course metadata/publication, Chapter/Lesson authoring, all eight material operations
and Lesson–Skill mapping use the applicable owner. S20 mapping shares the same
lifecycle; other S20 multi-step skill/prerequisite work keeps its existing ownership
and checks the shared entry barrier. FE15 question/quiz and FE16 assignment writes
do not replace Course/Lesson/material/mapping state and retain their existing
operations. Their Course/skill selectors still consume the shared authoritative
reads. D12-3 ownership, D1/D1-R1/D1-R2 acknowledgment and A3/N1 deliberate graph
retry remain in place; no unrelated assessment operation was migrated.

Markdown keeps the approved parser stack. Security inspection decodes bounded
layers and compares admitted reference kind, effective scheme and origin against
the browser-parsed emitted destination. It emits the original mdast destination,
preserving encoded path/query/fragment data and CommonMark entity/escape handling.
Backslashes and malformed source encodings remain rejected. Definitions are
collected recursively in document order using mdast's normalized identifiers and
first-definition precedence. Images remain alt-text links; HTML remains literal.
Executed verification and the CodeQL test-helper correction are appended to
`docs/testing.md`. No effective contract, OpenAPI, dependency or governance rule
was changed.

<a id="fe16-course-refusal-persistence-2026-11-27-r1"></a>

## Course refusal persistence and causal read floor

| Record | Authority and scope |
| --- | --- |
| [`FE16-COURSE-REFUSAL-PERSISTENCE-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L121-L163) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

Refines COURSE-REFUSAL r1's implementation without changing shared owner-read
semantics. The existing Course shell owns FE16's established 403/404 together
with its Course/session identity and actual read sequence. This lifetime survives
Assignment child remounts. A pending, transient or protocol read cannot remove
it; only a later, current, settled decoded owner GET clears the derived refusal.
The owner-read lifecycle still rejects obsolete/superseded/session responses.
Changing Course/session discards this evidence. Recreating the whole Course owner
requires its own new authoritative read; no cross-owner private cache is added.
Direct mutation refusal and Assignment disappearance remain separate editor state.

The additive FE16-only Course members are `assignmentRefusal` and
`assignmentWritesBlocked`. Reload synchronously closes the latter before GET
initiation, so stale Create/Save/Publish/Hide or open confirmation handlers cannot
slip through the scheduling gap. Existing error/loading/data/successfulRead remain
truthful attempt state. Refusal copy, read-only controls, grading availability and
Stay/Leave/unload protection use established refusal. Deliberate retry remains
available and successful recovery never replays a write. Initial transient-only
failures retain their prior behavior. FE14/FE15 do not consume the new policy.

Reject deriving authority from absence of error, stale retained data, successful
reads from another identity, an editor-local latch lost on remount, global
useOwnerRead changes, a shared mutation lock, polling or another Course fetch.
No browser/private draft persistence or backend authorization change is added.
Controlled production-composition regressions assert actual mutation counts,
read-only presentation, current recovery, obsolete success and navigation.

**Causal eligibility clarification — FE16-R-B01, 27 November 2026.** The
Project Leader explicitly authorizes this smallest task-local refinement of this
same persistence decision. Reviewed baseline is `d4867a38c82b9d4f071ee78e5cb90db29261181f`
(tree `08b99e15c2dede59b9eb60f9672efbb3430bbc30`), with main/merge-base
`fe3160d535b33652587e14e2fc55ca267f6a5222`. A settled decoded success must be newer
than the denial **and reach the latest scheduled Course-read floor**, alongside
the existing current-owner, settled-success and cancellation rules. A real late
Settings PUT acknowledgment can schedule B before B's effect starts, while A
is still current. Success A at sequence 3 must not erase refusal when the floor
is already 4; pending/transient B cannot undo that refusal. Eligible B success
still clears it, without replay. `successfulRead >= scheduledRead.current` adds
this missing condition; no owner-read or Settings lifetime change is needed.
Coalesced calls still target actual next initiation, not one sequence per call.
The original unmodified causal probe fails before and passes after the change;
see testing. R-B01 is the residual R-A01/IR-02 subcase. Author disposition is
`FIXED_AUTHOR_VERIFIED`, with independent closure reserved for the next reviewer.
All other decisions and historical evidence below retain their original scope.

<a id="fe16-exact-deadline-2026-11-27-r1"></a>

## Exact Assignment deadline decoding

| Record | Authority and scope |
| --- | --- |
| [`FE16-EXACT-DEADLINE-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L167-L190) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

The existing assessment API module owns the bounded `parseAssignmentDeadline`
helper and exact UTC serialization; no new file, dependency or project-wide date
abstraction. Admission keeps its existing strict four-digit/calendar/offset and
1..6 fractional-digit response grammar. Validated numeric components construct
fraction-free calendar seconds using setUTCFullYear (including years 0000–0099),
apply the offset, and compare UTC seconds to the inclusive 0000–9999 bounds.
Microseconds stay separate; decoded deadline strings and outgoing payloads stay
verbatim. Comparison alone also accepts zero sub-microsecond request spellings,
as the backend does; extracting the helper does not broaden response admission.

Native input and localized Assignment display derive Date from whole seconds,
never the complete microsecond string. Existing exact draft-intent and immutable
sent snapshots remain separate from persisted Assignment state. This preserves
IR-01, both DST-fold occurrences, deliberate replacements and PS-A01. List/read,
creation/replacement/publication and FE17 owner-Assignment selectors share the
same decoder. Submission version tokens are still echoed unchanged.

Reject removing UTC-range checks, clamping, rounding or normalizing stored
strings, Date.UTC's 0–99 remapping, and using the old permissive comparison helper
as an admission parser. This corrects an actual shared-decoder defect under the
new explicit authorization; it does not change ADR010/OpenAPI/backend range,
precision, endpoints or the native-input supported domain. NATIVE-BOUNDARY r1's
prior recommendation against a decoder workaround is refined only to permit
this contract-preserving correction, not contract narrowing.

<a id="fe16-recovery-era-2026-11-27-r1"></a>

## Deadline-era presentation

| Record | Authority and scope |
| --- | --- |
| [`FE16-RECOVERY-ERA-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L194-L210) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

The shared owner deadline formatter shows exact UTC for UTC year zero or local
years outside 0001–9999. Thus 0000/BCE cannot be confused with 0001/CE, and local
year crossings cannot silently misrepresent the calendar. Ordinary localized
absolute dates, timezone labels and relative captions remain. S19 uses the actual
current recovery response, not the retained draft or an older persisted value.
The same bounded correction applies to the Assignments list and grading selector.
Native UTC fallback, accessible labeling and deliberate Replace remain unchanged.
Reject substituting draft state, hiding the boundary or a broad formatting redesign.

N7, G4/G7, existing DRAFT/RECOVERY-BASELINE, CT10/16/18/21/37 and ADR014 remain
effective; no DESIGN, canonical ADR, OpenAPI, backend, route or dependency change.
Accepted FE17 production behavior, original FE13 history and AS12 integration are
preserved. OpenAI Codex implemented and author-verified this delta. Git metadata
attribution to heizseung does not establish personal implementation, signing,
independent review or pushing by that contributor. Verification limits, including
unavailable real browsers, are explicit in testing; independent review, exact-head
hosted checks, formal QA and protected integration remain separate.

<a id="fe16-deadline-intent-2026-11-27-r1"></a>

## Draft deadline intent and sent snapshots

| Record | Authority and scope |
| --- | --- |
| [`FE16-DEADLINE-INTENT-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L225-L239) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

Refines the implementation of DRAFT r1 and RECOVERY-BASELINE r1. Persisted
Assignment state, retained draft deadline intent and an immutable sent snapshot
have separate ownership. The draft binding captures the exact instant at load
or deliberate deadline selection. A current owner GET advances persisted state;
retaining a newer draft never swaps its binding. An unchanged sent draft may
adopt the confirmed body and become Saved; newer edits remain explicitly unsaved.
A later deliberate selection resolves against the current persisted Assignment,
not the older draft binding. This preserves both DST-fold identity/microseconds
and PS-A01's prohibition on resurrecting obsolete fractional seconds.

Reject merely reverting persisted-baseline advancement, retaining only native
text, comparing milliseconds, or inferring intent from text equality after a
GET. They cannot preserve both earlier and newer edits. Publication and differing
or unknown recovery results retain draft intent; another mutation is explicit.
Full replacement, last-save-wins, single flight and cancellation remain unchanged.

<a id="fe16-course-refusal-2026-11-27-r1"></a>

## Course denial admission and recovery

| Record | Authority and scope |
| --- | --- |
| [`FE16-COURSE-REFUSAL-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L243-L258) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

The existing identity-safe shared Course owner read supplies `error` and a
pending-read flag to FE16 through additive, optional interface members. It retains
FE14's one shared pipeline, sequence, error and session semantics. No polling,
new endpoint or parallel read owner is added. A selected-Lesson POST 404 is
ambiguous: one Course refresh follows; only a current definitive Course 403/404
establishes read-only refusal. The draft and Stay/Leave/unload guards remain;
create/save/publication handlers enforce the same refusal and pending-read guard.
A successful tree missing the Lesson permits correction. Network/protocol/5xx
is an unconfirmed refresh, never deletion or ownership loss, and does not impose
a permanent mutation lock. Nothing is replayed. Suppress the redundant missing-
Lesson reread for the ID already inspected by this POST recovery.

Reject blaming the Lesson from POST 404 alone, using `status` without error
classification, or using the broader Course mutation-revalidation flag as a
permanent FE16 lock after transient failure. Other shared consumers retain their
existing policies; optional members preserve existing context overrides.

<a id="fe16-native-boundary-2026-11-27-r1"></a>

## Native deadline-control boundary

| Record | Authority and scope |
| --- | --- |
| [`FE16-NATIVE-BOUNDARY-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L262-L285) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

The normal control remains native `datetime-local`; its supported local parser
remains positive four-digit years with calendar/DST-gap and UTC-range checks.
For a decoded deadline outside that local domain, show a labeled exact UTC
`time` value with all microseconds and an explicit Replace deadline action.
Replacement focuses the native control and clears the old binding; an empty or
invalid replacement cannot be submitted. Unrelated edits/recovery/publication
keep the existing exact instant. No server response is rejected for this UI limit.

Chrome accepts positive local year 10000, but native year zero/negative years
sanitize to blank. Direct JavaScript parsing of a five-digit local year also
needs expanded-year normalization outside the existing parser. Use the same
truthful UTC fallback for extended local years instead of expanding that parser
in this bounded correction. Reject clamping, year-zero coercion, a new picker,
contract narrowing or changes to the shared Assignment decoder. UTC 0000–9999
and backend/OpenAPI precision remain unchanged.

Authority for all three task-local refinements is this remediation instruction;
N7, POST-SQUASH, G4/G7, CT10/16/18/21/37, architecture and security remain effective.
No DESIGN/ADR/OpenAPI, FE13 or FE17-owned source change is needed. OpenAI Codex
implemented and author-verified the corrections; this is not independent closure.
Git attribution remains `Le Phan Quoc Thang <thangle12012006@gmail.com>` associated
with `heizseung`; authenticated publication uses `chi-thanh-nguyen`. Metadata does
not prove personal implementation, signing, review or pushing by heizseung.
Focused execution, limitations and preserved behavior are recorded in testing.

<a id="fe16-recovery-baseline-2026-11-27-r1"></a>

## Authoritative recovery baseline

| Record | Authority and scope |
| --- | --- |
| [`FE16-RECOVERY-BASELINE-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L331-L364) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

- A current GET confirming an earlier full replacement advances the persisted
  deadline baseline, as an acknowledged PUT does. An unchanged sent draft adopts
  the confirmed body; newer unsent edits remain dirty and verbatim. A subsequent
  explicit return to an older displayed date must not resurrect the old date's
  microseconds. An unconfirmed differing GET or publication reconciliation still
  retains the draft's original exact baseline. This refines the implementation
  of DRAFT r1 without changing full replacement or last-save-wins semantics.
- A creation 404 with no related Lesson is a definitive unavailable Course,
  rather than an unknown Assignment creation. Retain the draft read-only and
  offer catalogue navigation. A Lesson-related 404 retains the existing bounded
  Course refresh/field recovery; failed GETs never establish deletion.
- Read-only retained drafts still use the existing dirty-navigation and native
  unload protection. Catalogue departure asks Stay/Leave; session-generation
  replacement still discards private resource state. No new persistence,
  synchronization restriction or automatic mutation replay is introduced.
- Validate the UTC instant range after applying RFC 3339 offsets when decoding
  Assignment deadlines, matching OpenAPI and the actual backend parser.
- Authority: the Leader's explicit task-local technical delegation. Alternatives
  (keeping a stale baseline, treating definitive 404 as retryable creation,
  silently losing refused drafts, admitting an out-of-contract UTC year) contradict
  existing S19/ADR010/CT16 requirements. Scope is FE16 only; no amendment of
  canonical contracts, no wider FE15/S20 N7 resolution, no owner confirmation or
  security/operational waiver. Negative controls and focused regressions verify
  each correction; see the current testing record.

OpenAI Codex performed implementation and author self-audit. Verified Git metadata
uses `Le Phan Quoc Thang <thangle12012006@gmail.com>` for Author and Committer;
GitHub associates this with `heizseung`. Authenticated publication is by
`chi-thanh-nguyen`. Metadata is not proof of personal implementation, signature
or review. Graphify was used only for navigation of its stale graph; source was
verified directly. Impeccable context/audit guidance and its mechanical detector
were used; Playwright supplies controlled and real REST/browser evidence. No AI
service is introduced into the product. Independent review, CI, QA, protected
integration, release and deployment remain separate.

<a id="fe16-n7-2026-11-27-r1"></a>

## Safe Assignment validation fallback

| Record | Authority and scope |
| --- | --- |
| [`FE16-N7-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L407-L425) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

- Actual `AssignmentRequests` manually validates closed writes and raises a
  `BusinessRuleException`; `GlobalExceptionHandler` returns the safe CT18 400
  without Assignment field errors. `httpClient.ts` replaces server detail and
  admits only safe authentication fields, not arbitrary Assignment diagnostics.
  OpenAPI and CT18 do not guarantee useful per-field Assignment reasons.
- Select local title/instructions/deadline validation with a submit summary,
  linked field errors and first-error focus. When a 400 has no admitted field
  errors, show the shared safe form message and preserve the exact draft and
  selected Preview. Refused drafts remain read-only for 403/404; Preview stays usable.
  This is the existing F14 fallback, explicitly reconciled for FE16 in S19.
- Alternatives: fabricated `errors[]` or raw server text would misrepresent the
  implemented contract and weaken diagnostic isolation; adding a global error
  response/transport contract is unnecessary and beyond this correction.
- Authority: explicit task-local technical decision and N7 reconciliation
  delegation from the Project Leader. No CT18/CT16/OpenAPI change, new status,
  backend implementation, risk waiver or broader FE15/S20 N7 resolution.
- Verify with the actual disposable-backend Assignment 400, existing transport
  tests, local validation/focus and draft/Preview refusal tests. Hypothetical
  field-error doubles are not proof of a server capability.

<a id="fe16-draft-2026-11-27-r1"></a>

## Assignment drafts and Markdown preview

| Record | Authority and scope |
| --- | --- |
| [`FE16-DRAFT-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L429-L461) | Explicit FE16 task-local Leader delegation, 27 November 2026; named revision/constraints retained below. No broader CT10/CT16/CT18/CT21/CT37 or API amendment. |

- Use the existing CT37 `MarkdownRenderer` and Lesson editor's segmented
  Instructions/Preview pattern. Switching views changes no draft, deadline,
  related Lesson or mutation state; validation brings an invalid Instructions
  field back into view. The renderer admits links, treats raw HTML as text,
  replaces images with links, and renders code without execution.
- Keep each draft's exact original server deadline until that draft is replaced
  by a confirmed body. A publication/recovery read must not replace its precision
  baseline while edits are retained. Reject invalid native calendar normalization
  rather than silently choosing a different local time; past deadlines remain valid.
- A later recovery read may confirm an earlier save while the user has newer
  edits. Only the unchanged sent snapshot can become “Saved”; newer edits remain
  dirty with an explicit earlier-save notice. A failed GET after a lesson-related
  404 cannot prove deletion. Never replay a mutation.
- Alternatives: `Date`-roundtripping an untouched deadline loses microseconds;
  overwriting retained drafts loses work; treating a failed read as deletion or
  an earlier save as the current draft's success makes unsupported claims.
- Authority: the same task's delegated bounded technical decisions, preserving
  ADR010 full-replacement/last-save-wins and the existing navigation limitation.
  No new API, dependency, route, persistence, shared theme state or upstream slice.
  Verify the concurrency/precision regressions and real browser authoring journey.

G4 is the already recorded FE17 delegated choice of `courseId`/`assignmentId`
below. G7 is the FE15/FE16 owner confirmation reported through the Project Leader
in live Issue #201's 25 November entry; this task does not invent personal owner
statements or reopen that confirmation. The two existing FE17 grading handoffs
and their route activation checks are preserved.

OpenAI Codex implemented and self-audited these FE16 changes. Graphify was used
for navigation (the graph predates this authoring implementation); source was
verified directly. Impeccable guidance was read directly because no engine was
available at the inspected local locations. Playwright supplies rendered and
real REST evidence. No AI service is added to the product. Executed verification
and remaining independent gates are recorded in `docs/testing.md`.

<a id="fe16-post-squash-2026-11-27-r1"></a>

## FE16 post-squash provenance

| Record | Authority and scope |
| --- | --- |
| [`FE16-POST-SQUASH-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L299-L327) | FE16-POST-SQUASH-2026-11-27-r1 replaces only FE16-STACK current stack instructions. |

The original reconstruction and recovery references preserve full contributor history, patch/tree comparisons, accepted unchanged FE17 behavior, backups and explicit lease publication. FE16-POST-SQUASH supersedes only FE16-STACK’s earlier merge-order/branch instructions. Recovery-baseline, N7 and DRAFT technical decisions retain their distinct scope below; no feature, security or API semantics are superseded by branch ancestry. Full reconstruction evidence remains at the immutable original; it is not a continuing operational procedure.

<a id="fe16-stack-2026-11-27-r1"></a>

## FE16 original stack provenance

| Record | Authority and scope |
| --- | --- |
| [`FE16-STACK-2026-11-27-r1`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L376-L403) | FE16-STACK-2026-11-27-r1: stack instructions superseded by FE16-POST-SQUASH. |

The original record preserves FE13/FE16/FE17 source ownership, consent-based metadata and recoverable histories. Its obsolete stacked-branch sequence is replaced by FE16-POST-SQUASH, not applied to future work. Git author/committer attribution does not prove personal implementation, signatures, review or authenticated pushing; Codex performed assisted implementation and author verification. The exact historical references remain at the immutable original.

<a id="fe17-targeted-recovery-selection-and-responsive-remediation--27-november-2026"></a>

## Reviewed-submission recovery and grading layout

| Record | Authority and scope |
| --- | --- |
| [FE17 targeted recovery, selection and responsive remediation — 27 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L465-L499) | Explicit FE17 targeted remediation authority, 27 November 2026; author verification is separate from independent closure. |

PR #288 / Issue #202: author-verified correction of FE17-IR-01 (P1), IR-02 (P2)
and IR-03 (P3), under the Project Leader's targeted remediation instruction.
Reviewed baseline `11ba8e49` was REQUEST_CHANGES; the historical delivery record
below remains evidence of that revision, not independent acceptance. Ordinary
main integration is merge `4e3a6260`, parents `11ba8e49` and main `daddc507`;
AS16 backend and both historical testing records are preserved without conflicts.

- Reviewed-submission eligibility is separate from the refreshed authoritative
  row. Unknown-result recovery retains the draft and current-result information.
  If the exact token or bound evidence changes, downloading the current file and
  explicit review are required before eligibility advances. Each recovery read
  has a new identity and grading remains locked while it is pending/failed/unknown.
  The PUT boundary checks reviewed eligibility independently of disabled controls.
  Ordinary initial grading/regrading has no new mandatory download rule.
- Download completion does not prove the bytes' timestamp under ADR010 §11;
  filenames are not version identities. No new API/header/schema is introduced,
  and further replacement still yields the existing exact-token backend 409.
- Selected Course/Assignment labels are independent of visible paginated windows.
  Existing decoded page summaries are reused; a missing selected summary is
  resolved with one approved `getOwnedCourse` or `b5ReadOwnedAssignment` supporting
  owner read. URL identities remain authoritative; generation/resource changes
  invalidate summaries and obsolete requests. This is an additional use of an
  existing owner operation, not a new backend contract or public catalogue read.
- S21 has one top action region, before potentially long title/recovery content.
  Its Save/Update action retains native form association and the existing
  validation, confirmation and busy/refusal locks. No global shell/layout change.

No dependency/configuration change or setup step is required. OpenAI Codex
performed this remediation and implementation-author self-audit; Claude Code did
not execute this session. Verified heizseung metadata is assigned under explicit
Leader authority and does not establish personal implementation or independent
review. Normal push is by chi-thanh-nguyen. The original reconstruction/G4/FE16
provenance below is retained. See the new FE17 record in `docs/testing.md` for
actual focused, rendered and disposable real backend/storage evidence, failures
corrected in tests, limitations and separate independent/QA/integration gates.

<a id="fe17-instructor-grading-delivery-and-delegated-decisions--27-november-2026"></a>

## Instructor grading URL and reviewed-version handoff

| Record | Authority and scope |
| --- | --- |
| [FE17 Instructor grading delivery and delegated decisions — 27 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L504-L567) | Explicit FE17 reconstruction and bounded FE16 handoff delegation, 27 November 2026. G4 is a delegated choice, not personal owner confirmation. |

Refs #202; implementation and author verification in PR #288. This is the
Project Leader's explicitly authorized FE17 reconstruction, including bounded
FE16 handoffs. It is not independent acceptance or a deployment instruction.

- Production Instructor routes are `/teach/grading?courseId=<uuid>&assignmentId=<uuid>`
  and `/teach/grading/:submissionId?courseId=<uuid>&assignmentId=<uuid>`.
  `WORKSPACE_ROUTES` registers both through the existing FE32 role guard and
  navigation model. No other route is activated.
- **G4:** selected `courseId` and `assignmentId`, under the Leader's explicit
  task-scoped decision delegation, after checking CT16.routes, DESIGN S21,
  D9-4/D10-2/D11-3 and existing consumers. Alternatives were different names
  (unnecessary incompatibility) or path/API changes (outside the existing
  contract). This records delegated selection, not a personal owner statement.
  The bounded-scan limitation remains intentional; no single-submission GET exists.
- Course and assignment lists reuse CO06 and AS09 clients. The FE17 client adds
  the approved submission list, protected binary download and grade operations.
  All six S21 operations use the shared authenticated transport. No storage URL,
  object key, browser-persisted file, notification guarantee or mastery write is added.
- Navigation carries only an opaque reference to a validated row held in this
  document, bound to the current session generation and all route identities.
  Retained history after reload cannot resolve it. Direct loads use page size
  100 and no more than the first response's page count; an unsuccessful lookup
  remains unknown, with explicit retry. Assignment title uses current-document
  context or one `b5ReadOwnedAssignment`, falling back to `Assignment`.
- Feedback is required plain text and sent verbatim. Initial grading and regrading
  accept 0–100 with at most two decimal places. `submittedAt` is copied unchanged,
  including microseconds. A 409 preserves the draft and refreshes the bounded
  submission read; the current file must be downloaded and explicitly acknowledged
  as reviewed before another deliberate save. An unconfirmed mutation is never
  replayed or called successful: the UI reads current state, retains the draft,
  and requires explicit review before another save.
- **Bounded FE16 (#201):** Grade in the Assignments view when `submissionCount > 0`,
  and Open grading in the existing editor. Both carry the two identities and use
  route availability; editor navigation retains its dirty-state guard. Estimated
  additional scope is about 5% of FE16: two navigation actions, compared with its
  paginated list, create/read/update editor, publication, deadline/lesson controls,
  validation and recovery lifecycle. No broader FE16 completion or G7 change is claimed.
- AS09 (#160), SH05 (#154), CO06 (#172), FE32 (#224) and FE34 (#255) already supply
  the required producers/foundations on main `13d9ca7`. No additional backend,
  storage, privilege or theme capability was needed. The shared download widget
  gains only an optional label and completion callback; existing PDF consumers
  keep their defaults. IN15 (#187) subscriptions remain separate downstream work;
  its listener scaffold does not block authoritative grade persistence.

No new dependency, environment variable, public API, migration or operational setting is needed. DESIGN and effective ADRs remain unchanged. Independent
review, QA, exact-head hosted CI, protected integration and operational acceptance
remain separate. See the FE17 record in `docs/testing.md` for executed evidence.

<a id="fe11-d1-exact-operation-success-sets"></a>

## Exact operation success-status sets

| Record | Authority and scope |
| --- | --- |
| [FE11-D1: exact operation success sets](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3388-L3399) | Explicit FE11 task §§3/7/11–12 delegated authority, 27 November 2026; existing backend 201/200 contract, no API amendment. |

Decision gap: the existing JSON/multipart transport accepted one numeric status,
but CT10's one PUT succeeds as either 201 (created) or 200 (replaced). Under the
above technical delegation, `RequestOptions.expectedStatus` additionally admits a
nonempty explicit readonly success-status set. FE11 alone selects `[200, 201]`;
existing numeric callers remain exact, binary remains exact 200 and no-content
remains exact 204. Media, decoder, current-generation, abort, authentication and
unknown-upload behavior remain inside the same shared lifecycle. No request is
replayed. Alternatives rejected: status guessed from a previous read (racy), a
second PUT after a status mismatch (duplicate mutation), accepting all 2xx (weakens
the operation oracle), or a second transport (duplicates security behavior).
This implements the existing backend contract; no status, API or security-policy
amendment is made. Independent shared-consumer review remains required.

<a id="fe11-d2-s10-host-ownership-and-bounded-fe10-summary-slice"></a>

## Shared S10 host ownership

| Record | Authority and scope |
| --- | --- |
| [FE11-D2: S10 host ownership and bounded FE10 summary slice](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3403-L3430) | Same explicit FE11 delegation; FE10 summary-only scope, complete attempt journey excluded. |

CT16's existing table explicitly co-owns S10 with FE10 (Quizzes) and FE11
(Assignments); current S10 requires two independently paginated reads. Issue #196's
older statement assigning the whole list to FE10 conflicts with this narrower
current route contract and the present task's explicit C7 authorization. FE10 #294
at `bec98bd0b740b746b4a069523d75175d05bf69fb` supplies a `LiveCourseAssessmentsPage`
host with an Assignments placeholder. Its complete branch is neither imported
nor modified. FE11 delivers that existing page module's live composition, with
an optional `courseId/courseTitle` signature compatible with the inspected host,
plus the Assignment-owned operation/paging/status/Open handoff. The original
preview export and its props remain supported; its fixture model never enters
production. FE11's default live tab is Assignments; the segmented switch has only
Quizzes and Assignments. No score/grade is fabricated from a list summary.

The cumulative FE10 contribution is the **one summary read/decoder/type plus its
S10 table/pagination seam**, estimated **10–15%** of FE10 implementation effort:
one of seven API operation families, with simple read lifecycle, against the much
larger intro/history lookup, start/resume, timed answer/save-before-submit, expiry,
unknown-outcome, result and route state machines. Host-only source overlap is
bounded; no attempt, answer, history, result or diagnostic implementation is taken.
The small API/type/host additions support the estimate; line count is not its basis.
This is eligible under the task's cumulative less-than-20% allowance. A complete
quiz journey remains FE10 #195 / PR #294 (and diagnostic entry FE09), outside FE11.
Quiz Open is rendered only when `isDestinationLive` admits its delivered screen;
otherwise an explicit unavailable caption is shown. FE10 must retain this host's
Assignment slice and independent paging when integrating its attempt code. This
is a delegated composition decision, not fabricated consent from the FE10 owner.
Alternatives rejected: importing all #294, duplicate page hosts, filtering one
mixed/incomplete page, or delaying the separable Assignment list.

<a id="lifecycle-errors-and-attribution"></a>

## Learner Assignment operation ownership

| Record | Authority and scope |
| --- | --- |
| [Lifecycle, errors and attribution](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3457-L3479) | Same explicit FE11 delegation; CT09/CT10/CT37 and ADR014 remain effective. |

The hook synchronously reserves a single mutation, checks current session and the
confirmed submission timestamp at invocation, aborts obsolete reads/operations, and
uses read initiation order to reject stale settlements. Every upload settlement
starts a subsequent authoritative read before another upload is allowed. Network,
5xx, cancelled uploads and unusable success are unknown outcomes; failed reads
keep mutation disabled until deliberate read recovery. Cancelling cannot promise
rollback. No automatic mutation/read retry, optimistic authoritative state or file
persistence. Client extension/nonempty feedback does not replace backend admission.
409 wording follows the reloaded graded/open state; 413 uses the approved exact
message. The actual CT18 producer supplies no admitted file field errors for these
400s; safe local/general feedback is used, consistent with CT16 and F14, without
inventing fields or exposing arbitrary server diagnostics. The upload limit is
never displayed. Download remains possible for a current file after closure/grading.

The incoming Git objects record author and committer as
`Le Phan Quoc Thang <thangle12012006@gmail.com>`. Under the task's explicit mutual
consent arrangement, new assisted commits use those exact fields with current
timestamps and command-scoped configuration. Codex performed the remediation,
verification and author audit; the separately authenticated publishing account is
`chi-thanh-nguyen`. These self-declared Git fields do not establish a legal identity
or imply the contributor personally performed Codex's work. Other contributors'
historical commits, AI disclosure, signatures and independent gates are preserved;
no global identity, forged signature, credentials or co-author is introduced.

<a id="fe11-targeted-remediation-follow-up--28-november-2026"></a>

## Synchronous submission evidence and confirmation

| Record | Authority and scope |
| --- | --- |
| [FE11 targeted remediation follow-up — 28 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3570-L3597) | Explicit 28 November FE11-IR-01/02 remediation authority; FIXED_AUTHOR_VERIFIED does not establish independent closure. |

The Project Leader explicitly authorized targeted remediation of independent
FE11-IR-01 (P2) and FE11-IR-02 (P3), regressions, documentation, author self-audit,
commit and direct ordinary push to existing PR #305. Incoming reviewed HEAD was
`75b6db7f6c2ed21182806c2f859264e581088908`; main/merge-base remained `99abc407`.
The independent **REQUEST_CHANGES** history qualifies the earlier lifecycle and
code-complete claims above: those claims did not establish safety across GET
settlement before React commits. The earlier custom 400/415 copy also diverged
from ADR010 §13's shared fallback, despite the preceding general-feedback wording.

The corrected hook synchronously installs authority before releasing reservations;
React only acknowledges matching committed presentation. File selection and
submission callbacks must refer to that evidence. The dialog retains the exact
reviewed filename/submitted-time string, withdraws obsolete confirmation, and the
hook rejects stale/null replacement tokens. Cancel is bound to its rendered
operation controller. Shared safe `ApiError.message` supplies 400/415; exact
409/413 and unknown-outcome reconciliation remain. No contract, FE11-D1/FE11-D2,
shared transport, storage or dependency decision changes. No setup input changes.

Both findings are **FIXED_AUTHOR_VERIFIED**, subject to subsequent independent
closure; the seven original failing invariants now pass. The detailed regression
sensitivity, final tested source, real disposable smoke, preservation and remaining
gates are in [the remediation record](../testing.md#fe11-targeted-ir-01ir-02-remediation--28-november-2026).
FE11-owned implementation completeness is restored by author verification only.
FE08's Related Lesson and FE10's complete attempt/integration handoffs remain;
whole-Issue acceptance, CODEOWNER/QA, hosted checks and protected integration are
separate. The existing consent-based metadata arrangement above remains applicable:
Codex performed the corrections and checks, Git author/committer fields retain the
original contributor, and authenticated publication uses `chi-thanh-nguyen`.

<a id="related-implementation-and-disclosure-references"></a>

## Assets, disclosure and evidence ownership

| Record | Authority and scope |
| --- | --- |
| [Related implementation and disclosure references](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1166-L1192) | Original licensing and known AI/service provenance retained. |

The [testing guide](../testing.md) and its dated evidence links own executed
verification, including failed runs and environmental limits. Current themes and
UI obligations are in [DESIGN.md](../../DESIGN.md). The existing self-hosted Google
Sans Flex, JetBrains Mono and Poppins fonts retain their OFL notices in
`frontend/public/`; official Python and TypeScript marks identify course languages
and retain their respective trademark provenance. The [complete asset credits](../credits.md#third-party-assets-and-notices)
distinguish all externally sourced language marks from the project's SQL identifier.
See [design and development provenance](#historical-design-and-development-provenance)
for the current inspiration decision and the separate roles of coding agents.

Historical FE03/FE07 implementation transcripts, obsolete runtime capability tables,
repeated feature handoffs and branch-integration narration are consolidated into
those owning sources. Their unique delegated decisions above remain discoverable;
implementation, independent acceptance and release/deployment are separate states.

<a id="production-activation-of-eligible-uiux-components--6-november-2026"></a>

## Original production-route activation authority

| Record | Authority and scope |
| --- | --- |
| [Production activation of eligible UI/UX components — 6 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L5386-L5410) | Explicit personal Leader 6 November 2026 instruction; later deliveries amend availability only for their effective scope. |

### Authority

The Leader's instruction of 6 November 2026 asked to activate in production every
component that works on approved contracts or needs no backend, keeping everything
else in `/preview`, and approved the frontend routing decisions this needs without
any API or backend change. It supersedes, for these routes only, the CT16 shell's
root redirect (`/` → `/courses`) and resolves the `DESIGN.md` open questions on the
landing page (S25), a Learner home route (S6) and the session-ended notice (F2).
Post-sign-in navigation (`/courses`, or the one-use `/profile` return), the memory
session, expiry, 401 handling, guards and every API call are unchanged.

### Disposition by component

| Component | Disposition | Basis |
| --- | --- | --- |
| S25 landing page at `/` | Activated route; PR #343 refinements await protected integration | The existing public route, authentication destinations, skip link and lazy illustration remain activated. PR #343 refines the header, Hero and illustration, including its title, manual list toggle and quiz journey (DESIGN S25 / D21-4); these refinements are implemented on that PR, not yet integrated. A signed-in visitor is redirected to `/home` (Learner) or `/courses`. |
| Public navigation | Activated | Logo → `/` for visitors, → start page when signed in; Catalogue for everyone; Sign in / Create account (drawer footer below 900 px); the sign-in and registration logo links to `/`. |
| S6 Learner home at `/home` | Activated (active memberships only) | Learner-only guard; reads `GET /api/me/courses?status=active` (CT22.membership). Rows link to course detail. Resume, progress and Up next are not rendered: CT22 progress/resume, Adaptive, Assessment and Interaction are pending; the full design stays in `/preview`. |
| F2 session-ended notice | Activated | After a session present in this tab ends without signing out (timer, resume/focus checks or a current-session 401), `/login` shows “Your session ended. Sign in again to continue.” once. Observed in the router from `useAuth()`; the provider and session policy are untouched. Not shown after sign-out or for a fresh document. |
| Learner navigation | Activated | Home · Catalogue · My courses (the bell stays omitted). |
| Instructor and Administrator navigation | Unchanged | Only Catalogue is implemented; Teaching, Grading, Learners and every Administrator page remain preview-only. |
| Password recovery (F1), lessons and progress (S7, S8), diagnostic and assessments (S9–S13), Mastery Map (S14), notifications and Q&A (S15), Instructor (S17–S22) and Administrator (S24) screens | Kept preview-only | Their contracts (CT02, CT21, CT22 progress/resume, CT09, CT04/CT10/CT23, Adaptive, Interaction, CT12/CT31, reporting) are pending. |
| S23 reporting, Markdown lesson rendering | Kept preview-only / blocked | No reporting definitions; no approved Markdown sanitisation decision. |

<a id="fe32-r1b1-targeted-remediation--25-november-2026"></a>

## FE32 bounded supporting test authorization

| Record | Authority and scope |
| --- | --- |
| [FE32 R1/B1 targeted remediation — 25 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L2983-L3003) | Explicit Leader PR #272 targeted remediation instruction, 25 November 2026. |

The PR #272 instruction authorizes B1-F01/F02/F03 remediation, retains AuthProvider test-double compatibility changes only in assessmentHooks.test.tsx, assessmentAuthoring.test.tsx and MyCoursesPage.test.tsx, and permits directly relevant durable regressions in the existing shared/components/presentation.browser.cjs. It authorizes no new tracked file, dependency or production feature there. Normal-main integration and preserved prior records remain historical evidence; no merge, deployment, Issue completion or Project acceptance is conferred.

<a id="fe28-notification-production-handoff--26-november-2026"></a>

## Notifications composition and authoritative reconciliation

| Record | Authority and scope |
| --- | --- |
| [FE28 notification production handoff — 26 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3042-L3097) | Explicit FE28 consolidation/completion delegation, 26 November 2026. |

Authority: the Project Leader's explicit “CodeMastery — FE28 PR Consolidation,
Complete Implementation, Targeted Verification and Self-Audit” instruction.
This branch implements FE28 (#210) by retaining PR #280 and the original API/hook
commit already shared with #279, integrating remote `main` `cc6cb54`, and completing
the following bounded consumer. Earlier preview-only and pending-contract status
lines are dated history; this record describes the proposed PR implementation,
not protected integration or independent acceptance.

- `/notifications` is registered once in `WORKSPACE_ROUTES` and bound to
  `LiveNotificationsPage`. CT16.routes admits Learner and Instructor; Administrator
  remains excluded even though CT11 backend reads admit every active role.
- `Workspace` composes one `useNotifications` instance, passes its count to the
  existing header utility and its page state through the existing router `Outlet`.
  This is CT16.final-state F1's closest React owner: no provider, global store,
  duplicate registry, authentication-store change or cross-feature cache is added.
- Only the count is fetched when the bell mounts. Navigation re-reads it; an open
  notification page reads the selected server filter/page. All four existing CT11
  operations use shared authenticated HTTP and strict runtime decoding. Mutations
  are explicit, serialized and never automatically replayed. Completion re-reads
  list/count, including after an uncertain response; mark-all never assumes zero.
- Page/operation/session identities and abort signals exclude stale rows, counts,
  errors and feedback, including same-account session replacement. Empty pages
  after Unread mutations re-read the last extant page or page zero. Count failure
  silently hides the badge and leaves the bell available; unknown count is not zero.
- The bell retains native modified-link clicks; plain clicks use the existing
  unsaved-editor interceptor. It is current on the notification page and uses
  the r15 ordering, Theme, bell, account (CT16-UI-REFINEMENT-2026-12-03-r1 supersedes the original bell, Theme, account order). S15/F10 rows are plain-text messages
  with preserved line breaks, neutral glyph (superseded for typed rows by
  [CT11 presentation r1](interaction-and-administration.md#notification-inbox-presentation--ct11-presentation-2026-12-06-r1)), timestamp, explicit Mark as read,
  day groups in one surface, server pagination and semantic theme roles.
- Production adds metadata-only native destinations under CT11 destinations r1;
  this supersedes this handoff’s message-only navigation restriction only.
- Preview uses message-only row presentation with preview-owned state;
  explicit sample mark-read replaces its obsolete type-based destination navigation.
  No sample data or preview state enters production.

Delegated choices: reusing the existing composing owner/Outlet avoids separate
hook instances and a new provider; authoritative GET reconciliation is chosen over
optimistic subtraction/zeroing; co-located tests are recorded as
`CT14-FE28-PLACEMENT-2026-11-26-r1` in `docs/repository-structure.md`. These choices
preserve CT11, CT16, CT18, ADR014 and DESIGN; no public contract is amended.

IN08 reminders, IN15 subscriptions and producing workflows remain outside this
notification-consumption task and do not block consuming existing rows.

No configuration, dependency, backend, database, deployment or production
infrastructure change is included. Local evidence is recorded in `docs/testing.md`;
formal CODEOWNER review, required CI, QA, protected integration and release remain
separate gates. Codex performed the supplementary implementation, verification and
author self-audit under the Leader's authorization; no AI runtime is introduced.

<a id="historical-design-and-development-provenance"></a>

## Design inspiration and known development assistance

| Record | Authority and scope |
| --- | --- |
| [DESIGN-2026-12-12-r38, D38-1–D38-3](../../DESIGN.md#design-decisions-of-r38-12-december-2026) | Direct Project Leader instruction for [PR #348](https://github.com/chi-thanh-nguyen/codemastery/pull/348) on 12 December 2026. Design authority, academic purpose and documentation only. CT16, OpenAPI, implementation and acceptance gates are unchanged. |
| [Historical design and development provenance](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1324-L1345) | Historical provenance; no affiliation, asset-copy or product-AI claim. |

**Current decision.** CodeMastery uses its own design system for its
[non-commercial academic application](../credits.md#project-context).
The Leader retains [E-learning Platform — Learning Plan Dashboard](https://dribbble.com/shots/23956256-E-learning-Platform-Learning-Plan-Dashboard)
by Bogdan Nikitin for Nixtio as the sole external UI inspiration. Its title
and attribution were checked on Dribbble on 12 December 2026 for PR #367.
Implementation follows the applicable [CodeMastery specification](../../DESIGN.md#design-quality-standards)
and approved technical contracts. No external resemblance test applies.
Credit implies no affiliation, endorsement, license or asset reuse permission.

**Historical provenance.** FE01 studied [LMS Admin Dashboard UI/UX Design for EdTech SaaS Platforms](https://dribbble.com/shots/27183809-LMS-Admin-Dashboard-UI-UX-Design-for-EdTech-SaaS-Platforms)
by Rakibul Ism / Panze UX Design Studio as general dashboard guidance.
The Leader retired that source on 12 December 2026. The 6 November redesign
studied the Nixtio dashboard. The [former analysis and similarity target](https://github.com/chi-thanh-nguyen/codemastery/blob/15a847a5875ea6e5391ed8a0de0224decc3295be/DESIGN.md#L669-L738)
and the tracing and events-column descriptions are superseded by r38.
The project recorded independent implementation without reuse of either
dashboard's proprietary assets or complete screen composition.

**Development assistance.** The Leader confirms that OpenAI Codex assisted
with project-authored frontend algorithms, component logic, custom icon paths,
geometry and SVG generation, including work on Canvas Reach. The
[November implementation](https://github.com/chi-thanh-nguyen/codemastery/blob/882751e0d16556e665cc4cf53dda22ebf9dc7ba6/frontend/src/shared/components/AppHeader.tsx)
already contains the mathematical path generator. The Leader describes its
curve as different from the dashboard's. This is a provenance statement.
PR #348 includes no visual comparison or change to the curve. Codex assisted
with the r38 source audit and documentation update.

OpenAI Codex assisted FE01 implementation, verification preparation and
documentation reconciliation. Anthropic Claude Code (Claude Opus 5.5) authored
DESIGN r1–r12 and implemented/verified the November redesign, typography, logo
palette and navigation indicator with Impeccable and Playwright CLI; r10–r12
responded to independent Codex reviews of PR #252. These known uses are
development assistance, not an AI-powered adaptive engine. Later bounded
consumer records retain their own contributor/AI and author-verification limits.

<a id="fe13-production-qa-integration--29-november-2026"></a>

## Lesson Q&A composition and query selection

| Record | Authority and scope |
| --- | --- |
| [FE13 production Q&A integration — 29 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L1-L35) | FE13-DECISIONS-2026-11-29-r1 under explicit full-completion/task-local delegation; author verification, not acceptance. |

Refs #198, PR #271. The Project Leader explicitly authorized completion,
production composition, bounded technical decisions and direct remediation.
The existing FE13 history is retained; OpenAI Codex performed this implementation
and author-side audit under the agreed task-scoped contributor metadata.

- Learner Q&A mounts only after FE08 admits and renders the Lesson. Route-owned
  composition uses its `discussion` and `reportAction` seams; report failures
  remain local to Interaction. No preview data enters these routes.
- `/teach/courses/:courseId/qa` shares FE14's Course editor provider, owned tree
  and navigation guards. `lessonId` is FE13's query key: absent selects the first
  canonical Lesson, a supplied invalid/duplicate value selects none, and deliberate
  selection participates in Back/Forward. Hidden Lessons are marked `(hidden)`.
- **FE13-DECISIONS-2026-11-29-r1:** CT30 grants the same creation/report operations
  to admitted Learners and owning Instructors. S18c therefore exposes the question
  composer and Lesson report as well as replies/post reports, rather than imposing
  an undocumented Instructor-only restriction. These are presentation/composition
  choices under the explicit task delegation; no public contract is amended.
- Every operation owns its Course, Lesson, session, effect lifetime and request.
  Synchronous admission serializes competing mutations. Stopping a request never
  means rollback. Unknown outcomes retain drafts and require a deliberate
  `Allow another attempt`; nothing is replayed automatically.
- **Independent-review remediation:** reply drafts now live in the keyed discussion
  panel across transient list remounts, and are cleared after a confirmed current
  success. Concealed targets have no controls; Course/Lesson/session replacement
  still disposes the scope. Nonblank text matches the CT30 Java producer rather
  than ECMAScript `trim`: FEFF is valid content, NEL and U+001C–001F are whitespace.
  Text is never normalized and NUL/unpaired-surrogate protections remain.
- Successful posts reconcile from page zero. `Show more questions` re-reads the
  requested offset-page prefix, checking changed totals, duplicate identities and
  ordering; observed movement asks for refresh. CT30 supplies no cross-request
  snapshot, so undetectable changes between reads remain possible. `Refresh
  questions` provides explicit re-admission after external moderation; no polling,
  push channel or frontend moderation model is introduced.

<a id="fe21-administrator-course-administration--29-november-2026"></a>

## Administrator Course supporting scope and attribution

| Record | Authority and scope |
| --- | --- |
| [FE21 Administrator course administration — 29 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L52-L104) | Explicit FE21 full-implementation task, 29 November 2026; no new technical contract or independent acceptance. |

Refs #206; implementation and author verification in PR #317. The Project Leader's
explicit FE21 full-implementation instruction authorizes the existing branch's
replacement, supporting shared-file/test changes, synchronization and publication.
It grants no merge, deployment, independent acceptance or Issue/Project completion.

### FE21 supporting scope and attribution

- IN20 (#188), CT31 audit, CT01 user summaries, CT16/ADR014, FE32 (#224) and FE34
  (#255) already provide the required upstream capabilities on baseline
  `7a2639dd66cd28d61cad75ab7cadf1401de85e94`. No supplemental upstream feature,
  backend change, OpenAPI amendment, normative decision or dependency is required.
  Shared dialog options are ordinary FE21 supporting composition, not a new
  authentication, transport, authorization or cancellation policy.
- OpenAI Codex implemented and performed the author self-audit, with Graphify for
  orientation, Impeccable for design checks and Playwright for controlled browser
  verification. Author/Committer metadata uses the original PR's verified Git
  Author name/email under explicit confirmed-consent delegation; publication uses
  `chi-thanh-nguyen`. This is metadata attribution, not proof of legal identity or
  a claim that heizseung personally implemented or independently reviewed the work.

No environment variable, setup step, backend schema or runtime privilege changes.
See the FE21 record in [testing](../testing.md) for actual execution, sibling snapshot
identities, limitations and the separate review, CI, QA and protected-integration gates.

The bounded FE22 snapshot/Unicode corrections and FE22/FE21 follow-up are owned
by [Moderation snapshot ownership and Unicode reasons](#fe22-independent-review-remediation--29-november-2026)
and [Administrator reflow and Unicode parity](#fe22fe21-targeted-follow-up--29-november-2026).

<a id="fe22-independent-review-remediation--29-november-2026"></a>

## Moderation snapshot ownership and Unicode reasons

| Record | Authority and scope |
| --- | --- |
| [FE22 independent-review remediation — 29 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3515-L3551) | Explicit FE22 comprehensive-remediation delegation, 29 November 2026; FE22-D1 corrects representation to existing producer semantics only. |

Refs #207, PR #319. The Leader's comprehensive independent-review task authorizes
FE22 corrections, supporting regression tests and necessary bounded representation
corrections. The initial independently reviewed revision is `3b388c668584175daebffbb1ba62b791b6670143`.
Subsequent implementation and tests are Codex author-side remediation verification;
they do not independently accept the resulting revision.

- Each queue selection owns a fresh instance and exact authoritative page snapshot.
  Close and decide callbacks must still own that instance. Each nested decision
  confirmation additionally owns a unique snapshot and mounted-component lifetime;
  cancellation invalidates it synchronously. Reopening the same report or switching
  the decision cannot revive an earlier callback. Reads and writes retain separate
  controllers; an old session's settlement cannot release another write's gate.
- When a decision removes its row action, the queue heading recovers focus only if
  overlay cleanup left focus on the document body. Surviving triggers and deliberate
  user focus retain precedence.
- The signed-in phone header reuses the existing compact brand lockup, including
  Administrator without a notification bell, to preserve reflow at large text size.
- **FE22-D1 — bounded CT30/CT32 Unicode reason representation correction.**
  Fresh real IN06 POST and IN21 GET demonstrate that U+FEFF is accepted and stored
  verbatim. The producer requires Unicode scalar text without NUL, and rejects text
  consisting solely of Java `Character.isWhitespace`, `Character.isSpaceChar` or
  U+0085. JavaScript `trim` and the OpenAPI shorthand `\S` differ: they reject
  U+FEFF but omit some producer whitespace. Under the task's explicit necessary
  technical-correction delegation, the decoder and the two `reason` schema patterns
  (`B7ContentReportWrite`, `B7ModerationReport`) now spell out the existing producer
  predicate. This corrects an inaccurate representation constraint; it changes no
  endpoint, DTO field, backend admission, persisted value, transaction or audit
  contract. No backend code or sibling implementation is absorbed. At the initial FE13
  head `182c2a9`, its input controls were stricter for invisible-only text. The
  concurrent sibling update `22231ac` now matches the producer too; that
  implementation remains solely in FE13, outside this FE22 delta.

Detailed independent findings, regression sensitivity and newly executed checks
are recorded in [testing](../testing.md). CODEOWNER review, independent delta review,
hosted gates, protected integration, QA and deployment remain separate.

<a id="fe22fe21-targeted-follow-up--29-november-2026"></a>

## Administrator reflow and Unicode parity follow-up

| Record | Authority and scope |
| --- | --- |
| [FE22/FE21 targeted follow-up — 29 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3554-L3566) | Explicit FE21-VQA-01 follow-up within PR #319, 29 November 2026; author verification only. |

The Leader explicitly authorizes FE21-VQA-01 follow-up within PR #319 (Refs #206,
#207). Current main's FE21/FE13 implementation is integrated; Administrator
navigation is Courses → Reports → Catalogue in one group. Shared segments retain
36px visible pills inside real 44px targets and preserve intrinsic widths while
their track scrolls. Mobile brand compaction follows measured remaining space,
retaining the home name; FE18's separately owned utility amendment composes cleanly.
During publication FE18 merged into main as `d7518c4`; that actual protected main
was integrated, with the rehearsed source tree preserved. The decoder replaces Sonar typescript:S6324's scalar regex
with equivalent iteration. See the dated testing record for actual pane geometry,
Unicode parity, untouched independent evidence and blocked Chromium/WebKit reruns.
This is author-side remediation, not completed presentation acceptance or Done.

<a id="fe18-production-graph-mapping-and-settings--29-november-2026"></a>

## FE18 graph and settings provenance

| Record | Authority and scope |
| --- | --- |
| [FE18 production graph, mapping and settings — 29 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3611-L3617) | FE18-N7/SETTINGS-2026-11-29-r1 authority in S20 section above; no personal or independent acceptance. |

The full FE18 task authorizes graph/mapping/settings implementation and its bounded supporting decisions. Codex performed implementation and author-side audit under the agreed contributor-metadata arrangement. That attribution establishes neither legal identity nor personal execution or independent acceptance. Authoritative S20 message/settings/header decisions are retained once in this topic; their original API/guard/ETag/session contracts remain effective.

<a id="fe10-quiz-integration-and-delegated-url-decisions--30-november-2026"></a>

## Quiz URL identities, session-owned attempt and supporting seams

| Record | Authority and scope |
| --- | --- |
| [FE10 Quiz integration and delegated URL decisions — 30 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#L3671-L3772) | Explicit PR #294 full-completion/bounded-reconciliation instruction, 29 November 2026; recorded 30 November; author verification, not independent acceptance. |

PR [#294](https://github.com/chi-thanh-nguyen/codemastery/pull/294),
Refs [#195](https://github.com/chi-thanh-nguyen/codemastery/issues/195).
The Project Leader's instruction of 29 November 2026, **“CodeMastery — PR #294
Full-Scope FE10 Completion, Bounded Upstream Integration, Delegated Contract
Reconciliation, Comprehensive Self-Audit and Playwright CLI Verification”**,
authorizes implementation, compatible supporting changes, bounded upstream work,
technical decisions and necessary narrow contract corrections, commits and push.
It does not authorize merge, independent acceptance, release or deployment.
OpenAI Codex performed this implementation and author self-audit under that
instruction; Git author/committer metadata uses the original contributor by the
explicit consent arrangement, and the authenticated pusher is the Leader.

### G3/G6 technical disposition

The effective basis is DESIGN-2026-11-21-r13, D9-4/D12-1, and CT16.routes:
query parameters belong to the screen-owning Issue. Use **`quizId`** on every
`/courses/:courseId/attempts/:attemptId?quizId=:quizId` result link and **`attemptId`** on every
`/courses/:courseId/quizzes/:quizId/attempt` link. Values are UUIDs. This is a
compatible internal URL decision under the above delegated technical authority,
not a REST/path/schema amendment or a claim that `heizseung` personally confirmed
it. The historical owner-confirmation notes remain history; personal owner
confirmation has not been obtained. The explicit Leader delegation resolves the
technical selection needed for FE10 route implementation; independent review of
the delivered route remains required.

Alternatives: starting from a Quiz-only Resume can create a retake after a stale
history snapshot; relying on navigation state fails reload/direct links; a new
single-attempt global API or changing the approved paths would expand contracts.
The selected query identities preserve every approved path and the existing
course/Quiz/Attempt backend isolation. Malformed result identities are handled
locally; a well-formed foreign pair receives the concealed API 404. An attempt
link without `attemptId` reads history page 0, size 1 and never starts.

Navigation summaries are complete only for the current document and authenticated
session generation/user, with matching Course/Quiz identity and all summary fields.
S10 and the intro share a session-scoped document cache. A complete navigation
summary carries `{docInstance, sessionGeneration, userId, quizSummary}`.
A recommended-practice handoff may provide
`{docInstance, sessionGeneration, userId, courseId, quizId, provisionalTitle, difficulty}`; its title and
`easy|medium|hard` difficulty are display hints only. Missing summary fields still
require the bounded list lookup. This does not activate the undelivered FE09
recommended-practice producer or permit the client to select a Quiz.

### Preserved contracts and supporting seams

ADR007 §§7–11 and ADR011 §5 remain effective without behavioral amendment.
The shared transport's explicitly selected `json-with-status` mode returns
`{body,status}` only after the existing status/media/decoder/session checks; it
distinguishes start 200 from 201 without replay or duplicated transport. Existing
JSON, ETag metadata, no-content and binary consumers retain their modes.
`AuthContext.sessionSignal` exposes only the existing session's AbortSignal,
allowing document-memory answers and submitted selections to be purged
synchronously when that session ends. It exposes no credentials and adds no
storage or authentication system.

The effective FE10 implementation activates the Quiz intro, exact-identity Focus
attempt, paginated history and result under Learner guards, while retaining
FE11's production S10 Assignments and independent resource pagination. FE08's
learning/Lesson routes and FE34's shared Theme control remain in place.
Diagnostic and Mastery Map links check the production route tree; no placeholder
route or production fixture is registered. The result reads current guidance
through the existing decoded `b6ReadAdaptiveGuidance` composition and uses only
current-document Quiz metadata, own selections and server correctness/score.

The attempt record is owned by document/session/Course/Quiz/Attempt, separately
from its mounted view. It sequences full-set saves, preserves edits during a
save, records already-dispatched outcomes after unmount, re-reads on remount,
and requires explicit reconciliation after differing server evidence. Submit
reserves synchronously, waits for any save, always sends a separate final save,
and submits the same confirmed set only after 200. Expiry and server `overdue`
lock mutation admission; the client never finalizes or polls results. None of
this provides a cross-tab transaction, version token or isolation between the
final save and submission (ADR011 §5's conditional guarantee is unchanged).

### Upstream assessment and bounded contribution register

This register describes PR #294's original contribution boundary. Its FE09/FE12
availability statements are historical; [PR #308's handoffs](#mastery-map-and-diagnostic-handoffs)
describe the current implementation. The original effort estimates are not current
completion percentages or an expansion of FE10's authorization.

| Owning Issue / module | Missing capability needed by FE10 | Cumulative scope estimate and basis | Files, verification and remaining scope |
| --- | --- | --- | --- |
| FE03 #56 / shared transport and Auth composition | Validated status metadata for start 200/201, and immediate session-lifetime cleanup of document-private state | Approximately 2–5% of FE03's effective behavior: two narrow seams within an already delivered HTTP/Auth/router foundation. Registration, forms, token handling, restore, renewal, Web Lock, BroadcastChannel, cookie scoping and guards are already implemented and are not reimplemented | `httpClient.ts`, `AuthProvider.tsx`; transport/Auth/route regression suites and real browser session restoration/sign-out. No remaining FE10 transport dependency; independent review remains |
| FE09 #194 / learning adaptive guidance | Complete production S9 offer/exposure, eligible server-selected diagnostic, skip/canonical-path entry, history-dependent start/resume/overdue/refusal handling and its course-entry composition | Excluded: approximately 30–40% of FE09's effective behavioral responsibility, including the complete diagnostic journey and its admission/lifecycle integration. Existing presentation (`PlacementPrompt`) is not a production implementation; FE08 supplies course/progress/prerequisite projections, while production current guidance and recommended-practice composition remain separate FE09 work. The missing S9 admission/composition cannot safely be represented by a link alone | No FE09 production source absorbed. `b6ReadAdaptiveGuidance` and diagnostic backend binding exist, but `/diagnostic` is not activated. S10/intro handoffs remain unavailable, rather than starting a diagnostic from a generic list. FE09 must deliver and qualify that journey |
| FE12 #197 / mastery UI | Production map data/lifecycle orchestration, skill/related-Lesson identity and titles, graph/list parity, selection/deep-link behavior, recommendation placement, session change tracking and failures | Excluded: approximately 60–75% of FE12's effective implementation and verification. `MasteryMapPage` and graph presentation exist, but `useMasteryMap.ts` is empty and no production route is registered; rendering components alone do not supply the missing read/interaction ownership | No FE12 production source absorbed. Existing `masteryApi.ts` decoders are available; result guidance and explanatory text are FE10-owned, but the map destination remains gated pending FE12 |
| CT34 testing support / E2E fixture | A real local server-expiry scenario needs an explicitly enabled test scheduler | Test support only; no missing upstream production capability is implemented and no production percentage is claimed | `local-stack.ts` adds an exact true/false `E2E_QUIZ_AUTO_SUBMIT_ENABLED` fixture switch; `local-stack.test.mjs` verifies it. Existing ownership, fencing, resources and recovery are unchanged |

Already satisfied on the refreshed main: AS06 learner Quiz list; AS08 lifecycle
and expiry; AS09 assignment list; AS12 synchronous event publication; AD13/AD10
atomic execution and diagnostic initialization; AD16 guidance/map reads; CO15
progress participant; FE08 learning workspace; FE11 S10 Assignments; FE34 global
themes. Assessment grading/persistence calls synchronous `QuizSubmittedEvent`,
whose listener joins the active transaction; mastery execution, Course progress
skips and recommendation recording run in that transaction and exceptions
propagate to rollback. These source facts supersede stale AS08 integration-blocked
OpenAPI metadata; only descriptions/status extensions were updated, with no path,
request, response, security or status-code contract change. Source availability
is not independent acceptance or operational qualification.

The explicit disposable scheduler case uses enabled `true`, 1000 ms delay and
batch size 2 only for the local test. Production still requires explicit
`APP_QUIZ_AUTO_SUBMIT_ENABLED`, `APP_QUIZ_AUTO_SUBMIT_DELAY_MS` and
`APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE`, runtime activation and operator qualification.
No production defaults, credentials, resources or residual-risk acceptance were
selected here. See the FE10 evidence section in [testing](../testing.md).

## Mastery Map and diagnostic handoffs

PR [#308](https://github.com/chi-thanh-nguyen/codemastery/pull/308), FE12 #197 and
the bounded FE09 #194 diagnostic entry implement existing CT33, CT25, CT04 and
DESIGN S9/S12/S14 under the Leader's explicit implementation/remediation instruction.
They amend no public contract and grant no integration or exposure authority.

- The Map reconciles decoded map/guidance with Course syllabus/progress. A
  contradictory snapshot gets one fresh read, then a recoverable error; the client
  invents no mastery or recommendation. `?skill=` selects only a returned skill.
  D8-14 Updated markers require a successful assessment-result return and an
  earlier same-session learner/Course snapshot; markers survive refresh/query
  changes on that Map visit and clear on departure or owner/session change.
- S9 uses only CT25's offered Quiz. History decides Start, read-only Resume,
  overdue Check again or submitted-result navigation. An initial failed history
  read retains explicit Start. A known 404/409 Start refusal keeps the unchanged
  offer read-only; Check again reloads guidance/history, and a different offered
  Quiz can restore Start. Unknown outcomes require read reconciliation. No
  polling, automatic POST replay or timer reset is introduced. Skip opens the
  canonical Course path without a write.
- S12 starts no Quiz-summary list lookup. A held complete summary takes precedence;
  otherwise placement identity is display evidence only, confirmed by guidance
  after an attempt exists and freezes the Quiz definition. Confirmation runs in
  the background without delaying Start/Resume; late evidence can update the result
  handoff. Memory is document/session/Course scoped with case-insensitive UUIDs,
  purged at session end and never persisted. Cold/reloaded results keep the generic
  secondary Map action. Result access always requires its authoritative read.
- Destination actions retain real hrefs, SPA ordinary activation and native
  modified/middle-click behavior; cancelled events invoke no navigation callback.
  Callback-only preview actions retain their existing behavior.

Other FE09 guidance/remedial/recommended-practice composition remains separately
owned. [ADR011 §5](adaptive-learning.md#adr011-ct08failure) remains
`PENDING_LEADER_RISK_ACCEPTANCE`; route registration, tests and source review do
not accept that risk or authorize operational exposure. The original FE10 scope
register above does not supersede this implementation boundary.

<a id="authority-revision-and-finding-inventory"></a>

## Moderation remediation authority

| Record | Authority and scope |
| --- | --- |
| [Authority, revision and finding inventory](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L18602-L18616) | Explicit Leader PR #319 CodeRabbit-remediation instruction; author verification only. |

The instruction authorizes bounded investigation, correction, regressions, commit and ordinary push to PR #319. It grants no merge, Issue acceptance, Project write, protection change, deployment, CodeRabbit automation or review-thread resolution. The full original review/finding inventory and exact reviewed SHA remain at the immutable original; the durable liveness/re-entry decisions follow below.

<a id="moderation-operation-lifecycle-and-remaining-bound"></a>

## Moderation liveness budget and departure recovery

| Record | Authority and scope |
| --- | --- |
| [Moderation operation lifecycle and remaining bound](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L18644-L18683) | Explicit PR #319 technical authorization, 29 November 2026; 30,000 ms feature-local client budget, no server SLA or rollback claim. |

CT16, ADR014 and ADR012 CT30/CT32 remain unchanged. The original PR #319 tests
observed captured-bearer expiry rejecting completion despite same-session renewal;
that transport observation is historical. Current completion follows
[session-generation ownership](#ct16auth--memory-session-and-concurrency), including
live session expiry and feature cancellation guards. This implementation correction
changes neither backend admission nor the moderation budget below.

Each GET and admitted PUT has a **30,000ms total client liveness budget** from start
through fetch, response body and asynchronous decode completion. It is a feature
policy selected under this task's explicit technical authorization, not a measured
server SLA or a shared transport default. CT16 explicitly permits an authorized
operation-specific deadline. No effective repository total moderation deadline or
explicit ingress total deadline was found. Nginx inactivity/default behavior, fetch
headers, Spring READ COMMITTED transactions and row locks do not establish one.
Thirty seconds bounds an interactive stall while permitting ordinary lock/network
latency; it never establishes that the server transaction rolled back.

The timer rejects distinctly before aborting the transport. The ownership controller
stays current for warning/reconciliation, and completion/abort releases the timer and
listener. A current cancelled read exposes explicit retry; a current uncertain write
clears pending, warns and requests one authoritative GET, without PUT replay. A
stalled reconciliation GET reaches retry after its own deadline. Late fetch/body
completion cannot publish success, release a newer reservation or cross sessions.
The exact 409 text remains `This report was already decided.`

A departure receipt stores only provider-predicate identity, generation and original
deadline in a feature-local WeakMap: no bearer, report ID/content or durable storage.
On same-session re-entry, GET may initially return pre-commit state; the receipt
blocks new write admission until the original deadline and then invalidates that
snapshot before the single follow-up GET. Further departure retains the original
budget; replacement generations ignore/delete the receipt. Cleanup before dispatch
creates neither PUT nor uncertainty receipt. This is bounded same-document recovery,
not durable transaction tracking: a full reload discards it, a backgrounded timer
runs when the event loop resumes, and a server commit later than the client budget
can still require explicit Refresh. The warning persists; no result or rollback is
invented. An eventual-completion guarantee would require a separately specified
server budget/status mechanism. There is no polling or automatic write replay.

<a id="fe18-review-task-ratification-provenance"></a>

## FE18 ratification and independent-evidence boundary

| Record | Authority and scope |
| --- | --- |
| [FE18 review-task ratification provenance](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L11651-L11657) | Explicit review-task ratification; no independent acceptance. |

The independent review includes inherited graph/mapping, A14, Course ownership,
conditional Settings, N7 producers/transport, and the complete original PR diff.
Prior author reports were hypotheses and historical evidence. Their local browser
artifacts and original author-session delegation prompt were unavailable; none
was represented as independently reproduced. The current task explicitly
ratifies the bounded technical decisions and implementation/publication authority.
That authority does not establish independent acceptance.

<a id="caller-owned-formatting-and-finite-durations"></a>

## Caller-owned formatting and finite durations

| Record | Authority and scope |
| --- | --- |
| [Caller-owned formatting and finite durations](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L2892-L2911) | D1/D2 under the Leader’s explicit “CodeMastery — Authorized FE01 Remediation and Professional Dashboard UI/UX Implementation”, 23 October 2026; source SHA-256 8a24e52a354dfaa333f48f8c614b3a8a3d31661f19a6f627a1a921e079b5ee5b. PR #99 merge 89998c6e0be1764ed5ec8fcf101124a369a984f2; 24 October post-merge documentation instruction does not retroactively approve PR #74 or establish independent review. |

**D1 — Caller-owned formatting.** [format.ts](../../frontend/src/shared/utils/format.ts)
retains the helper names and configuration objects, with explicit supported locale,
display timezone and date/time presentation. Dates accept a valid `Date`, epoch
milliseconds, or a complete four-digit-year ISO timestamp with seconds, optional
one-to-three fractional digits, and `Z` or a numeric offset. Nullish, invalid,
date-only and timezone-less inputs return empty output. Valid date inputs require
valid caller configuration; native Intl validation remains effective. Number
formatting requires a style, rounding mode and exactly one complete minimum/maximum
fraction-digit or significant-digit pair, plus currency/unit identifiers where
applicable. Missing/invalid policy is rejected rather than defaulted; runtime
support for the requested rounding mode is checked. Nullish/NaN numbers return
empty output; Infinity retains native Intl display. Locale-derived conventions
remain caller-selected. This avoids host-timezone interpretation and implicit
precision without demanding irrelevant Intl options. The showcase alone selects
`en-US`, `UTC` and its numeric presentation; these are not platform policies.

**D2 — Finite duration parts.** Support nonnegative finite seconds whose floored
value is a safe integer. Floor fractions, normalize negative zero, and preserve
the `{ hours, minutes, seconds }` shape. Nullish, NaN, infinite, negative or unsafe
values return zero parts. This preserves valid behavior and the existing fallback;
it intentionally does not distinguish invalid input from a valid zero.

<a id="fe01-scope-and-retained-consumer-gates"></a>

## FE01 scope and retained consumer gates

| Record | Authority and scope |
| --- | --- |
| [FE01 scope and retained consumer gates](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L2956-L2965) | Same bounded FE01 delegation; D4 exclusions and independent-acceptance boundaries retained. |

**D4 — Scope and retained gates.** The same delegation authorized all seven FE74
corrections, necessary frontend test/dependency/file extensions and a separate
presentation-only dashboard redesign. [Setup](../setup.md#frontend-setup-and-validation)
records its design foundation, attribution and known AI assistance. It authorizes
no router, role menus, Auth/session behavior, HTTP client, backend/API changes or
new business workflows. Caller-facing signatures remain local implementation
artifacts. Focused independent review, applicable consumer compatibility review
before binding, documentation integration and both FE01 checkpoint/Issue #37
acceptance remain distinct from implementation merge and test success. Broader
CT14/CT37 approval and frontend/backend integration are not implied.

## Preview isolation and response metadata handoff

| Record | Authority and scope |
| --- | --- |
| [PR #261 FE03 remediation, A13/AUD-01/A14](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/setup.md#L1162-L1190) | Leader-authorized implementation/remediation, 20–21 November 2026; author-side evidence, not independent QA or later FE18 acceptance. |

A document opened on the preview route decides isolation once with React Router
`matchRoutes` against rendering's same `PREVIEW_PATH`. Case variants, trailing
slashes and valid percent-encoded aliases qualify; `/preview/<anything>` and
malformed encodings that render Page not found do not. Isolation suppresses
automatic restore on load, other-tab sign-in, failed sign-in, focus, pageshow and
wake-up. Sign-out broadcast changes nothing without a session or pending sign-in.
Explicit sign-in ends isolation and restores the ordinary ADR014 lifecycle.

A14 adds GET-only `responseMode: 'json-with-metadata'`, returning `{body, etag}`
only after status/media/decoding/current-generation checks. The approved exact-204
no-content mode and safe 412/428 handling remain distinct. Original downstream
CORS/readiness observations were dated gates, not acceptance of later integration.

## Navigation focus intent and actual targets

| Record | Authority and scope |
| --- | --- |
| [PR #272 R1/B1 remediation](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/setup.md#L2871-L2909) | Leader-authorized bounded implementation refinement of CT16 F2; no new route, backend permission or acceptance grant. |

Retain intrinsic navigation width and actual 44×44 px icon-link targets. One
pathname-navigation intent may focus a delayed first meaningful heading. User
interaction, query-only navigation, a different route, session replacement, blur
or unmount cancels it and removes observation/listeners. Initial restoration can
provide that navigation's first session; ordinary updates never create another
intent. There is no repeating focus timer. Activation, Profile return, backend
admission and no-mutation-replay rules are unchanged.

## PR #359 navigation semantics — 9 December 2026

The Leader's explicit application-wide navigation audit/remediation instruction
authorizes the bounded presentation/consumer clarification in DESIGN r32 D32-1.
The Leader's “Application-wide Navigation Design Reconciliation and UX/UI
Consistency Audit (PR #359)” instruction of 10 December 2026 authorizes
[DESIGN r33 D33-1](../../DESIGN.md#design-decisions-of-r33-10-december-2026), which
supersedes only D32-1's shared pill-track treatment of page destinations and
mandatory persistent Learner Course sibling navigation. DESIGN's owning
[control rules](../../DESIGN.md#tabs-and-segmented-filters) specify presentation.

Local view/filter/mode changes within one logical page retain segmented controls
or the established local View Rail, including when they change a query or request
data. Independent page destinations retain native hrefs and current-page semantics
where applicable. Course Path is the Learner Course hub; Mastery Map and
Assessments retain contextual returns without sibling groups. Instructor Course
editor section access stays persistent. Production and preview retain their own
destinations, ordinary in-app routing/unsaved-edit confirmation and native modified
clicks. CT16-NAVIGATION r1 still owns contextual returns and entry restoration.
No route registration, role policy, API, data router, durable state or protected
acceptance is changed or inferred.

## Related references

[Decision index](README.md) · [Architecture](../architecture.md) · [Implementation and verification](../testing.md)


<a id="fe23-audit-calendar-days"></a>

## FE23 audit calendar days

**`FE23-AUDIT-DATES-2026-12-03-r1` — delegated technical decision.** Authority:
the Project Leader's FE23 full-scope completion instruction for
[PR #328](https://github.com/chi-thanh-nguyen/codemastery/pull/328), §7.
CT31 defines inclusive/exclusive RFC 3339 instants but no browser calendar timezone;
CT37 formatting leaves timezone selection to the caller. For S24 audit only, label
and interpret From/To as UTC calendar dates. Send From at UTC midnight and To at
the following UTC midnight, so a same-day range includes that whole day. Validate
calendar dates and ordering before sending. Render the returned timestamp verbatim
with its offset and microseconds. UTC avoids browser-zone/DST-dependent searches;
browser-local days were considered but would give the same visible dates different
boundaries across Administrators. This selects frontend presentation only:
CT31 filters, precision, ordering, paging and server authorization are unchanged;
no prior contract clause is superseded. Date-boundary regressions live in
`reportingPages.test.tsx`; independent acceptance remains separate.

### Teaching attention — CT16-TEACHING-ATTENTION-2026-12-03-r1

**Authorization.** The Project Leader's explicit PR #340 completion instruction
(3 December 2026) authorizes the missing frontend parts and their necessary
contract additions. This is task-scoped implementation authorization, not
CODEOWNER review, independent acceptance, protected integration, release or merge.
It supersedes only S17's withdrawn Needs attention composition.

Teaching composes three Instructor-only owner reads and one Interaction read:

- Assessment `GET /api/me/teaching/grading`: ungraded Submissions per owned Course.
- Interaction `GET /api/me/teaching/questions`: visible root questions by another
  author without a visible reply from the owning Instructor.
- Adaptive `GET /api/me/teaching/readiness`: existing enablement-readiness
  problems per owned Course, including ready Courses with no problems.
- Interaction `GET /api/me/notifications/activity`: unread typed task updates
  (CT11-ACTIVITY), shown as historical notices, never as current counts.

Count reads page only positive-count Courses; readiness pages up to five owned
Courses. All order by Course title `COLLATE "C"`, then UUID. The UI requests five
rows per group; count reads accept CT18 sizes 1–100 and readiness caps size at
five. No client totals across pages, metrics endpoint or shared feature store.
Each group loads, fails, retries and pages independently, with stale-session
cancellation and native links.

### Existing-resource Up next — CT16-UP-NEXT-RESOURCES-2026-12-03-r1

**Authorization.** The same instruction and the Leader's explicit follow-up to
populate Up next from existing deadlines, results and replies. It supersedes only
CT16.learner-home §4's exclusion of that activity. Recommendation ordering, no
cross-course adaptive ranking and CT16 F1 feature ownership remain unchanged.

Assessment owns `GET /api/me/up-next/deadlines` and `GET /api/me/up-next/results`;
Interaction owns `GET /api/me/up-next/replies`. Each is authenticated, Learner-only,
no-store and one read-only REPEATABLE READ snapshot for rows and count. Query:
optional strict UUID `courseId` and CT18 `page`/`size` (defaults 0/3, maximum 100);
unknown or duplicate keys are invalid. Every branch filters the actor's current
active or completed Enrollment, the published Course and any applicable published
same-Course Lesson or resource before count and paging. A foreign or missing
Course filter returns an empty own page. Scalar Course and Enrollment
ownership/visibility joins are authorized solely for these projections.

- **Deadlines:** future published Assignments with no own Submission, compared
  with the transaction `CURRENT_TIMESTAMP`; no reminder window. Due time, kind,
  UUID ascending.
- **Results:** the latest submitted Attempt per published Quiz by attemptNumber
  (an active newer Attempt is ignored) and own graded Submissions to visible
  published Assignments. Result time descending, kind ascending, UUID descending.
  Reading never finalizes an Attempt.
- **Replies:** visible replies by someone else to the Learner's own visible root
  question in a published Lesson. Created time, then UUID, descending.

Rows are closed objects: `id`, `courseId`, `courseTitle`, `resourceId`, `quizId`,
`kind`, `title`, `occurredAt`, `scorePercentage`, `body`. Kinds are `DEADLINE`,
`QUIZ_RESULT`, `ASSIGNMENT_RESULT` and `REPLY`; `resourceId` is the Assignment,
Attempt, Assignment or Lesson respectively. `quizId` is non-null only for
`QUIZ_RESULT`, `scorePercentage` only for results, and `body` holds reply text or
Assignment feedback. Links reuse the notification destination policy: Assignment,
the specific Attempt with `quizId`, or Lesson `#discussion`.

No notification table, read flag, message matching, backfill, seed data, migration
or write participates. Three fixed, independently paged groups are route-composed
inside Up next on Home (all Courses) and admitted Course and Lesson pages (that
Course); no per-Course browser fan-out or shared feature store.
