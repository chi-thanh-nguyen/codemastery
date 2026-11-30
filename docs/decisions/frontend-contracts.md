# Frontend contract records

This reference preserves frontend technical decisions previously embedded in
[Development setup](../setup.md). Its audience is implementers and reviewers of
shared transport, routing, resource ownership and authoring workflows. The numbered
ADRs remain authoritative for their own contracts; these records retain only their
original delegated scope, provenance, supersession and exclusions.

The original records below were relocated from `docs/setup.md` at
`e14b16832875a44f70fa92b95c0c184858f304cc`. Relocation does not grant a new approval,
ratify an implementation, or resolve an independent review. Dates, old branch/PR
states, relative words such as “above”, and pending gates inside preserved records
describe their original context. Current behavior must be checked against source
and effective amendments, including [ADR014](014-hybrid-refresh-session-authentication.md)
for the session clauses it supersedes.

## Navigation

- [CT16 foundations and approval lineage](#ct16-foundations-and-approval-lineage)
- [Conditional settings and void transport](#conditional-settings-and-void-transport)
- [FE14 Markdown and surviving composition owner](#fe14-markdown-and-surviving-composition-owner)
- [FE16 and FE17 bounded delivery decisions](#fe16-and-fe17-bounded-delivery-decisions)
- [FE11 operation status and shared host decisions](#fe11-operation-status-and-shared-host-decisions)
- [Lesson Q&A](#fe13-production-qa-integration--29-november-2026)
- [Course administration and moderation](#fe21-administrator-course-administration--29-november-2026)
- [Graph, mapping and settings](#fe18-production-graph-mapping-and-settings--29-november-2026)
- [Quiz routes and supporting seams](#fe10-quiz-integration-and-delegated-url-decisions--30-november-2026)
- [Moderation deadlines and departure recovery](#moderation-operation-lifecycle-and-remaining-bound)

The CT16 route table specifies allowed destinations; it does not assert production
activation. `WORKSPACE_ROUTES` and its delivered screen bindings establish current
registration under the recorded activation rule. Historical memory-only reload,
no-cookie/no-refresh and client-only logout descriptions are superseded only as
ADR014 §11 specifies. CT37 embed/file-widget extensions remain in ADR006/ADR010.

New bounded records were reconciled from main `490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`.
Historical statements inside excerpts remain revision-specific; current workflows
are summarized in [setup](../setup.md#delivered-production-workflows).

## CT16 foundations and approval lineage

### CT16 frontend contract proposal — 18 October 2026 historical record

#### Authority, baseline and reconciliation

Prepared on **18 October 2026 (ICT)** under the Leader's scoped instruction to
Codex to investigate and select CT16 contracts. This delegates technical
selection, not a separate manual Leader review, dependency authorization,
implementation authorization or security-risk acceptance. Those selections were
**PROPOSED_NOT_EFFECTIVE** on that date. The bounded 24 October determination
below now records actual delegated technical approval and its integration gates;
it does not backdate approval into PR #84. Effective ADR002 clauses remain authoritative.

Baseline: `main` at
[`35abfdb`](https://github.com/chi-thanh-nguyen/codemastery/commit/35abfdb45667aca650df5f7fae8a2c218e98e2d1).
Read the [requirements](../requirements.md), [architecture](../architecture.md),
[approved inventory](../repository-structure.md), [ADR001](001-modular-monolith-module-boundaries.md),
[ADR002](002-interim-delegated-contracts.md) and
[OpenAPI](../api/openapi.yaml) together. This section defines client conventions,
not new REST operations, backend authorization or feature specifications.

| Decision/evidence | Classification and authority | Disposition and remaining obligation |
| --- | --- | --- |
| Foundations [PR #2](https://github.com/chi-thanh-nguyen/codemastery/pull/2), [PR #4](https://github.com/chi-thanh-nguyen/codemastery/pull/4), [PR #5](https://github.com/chi-thanh-nguyen/codemastery/pull/5); current canonical tree, manifest, Vite/Nginx and CODEOWNERS | APPROVED_AND_CONSISTENT for stack, locations and local build/runtime foundation; no feature router or HTTP behavior follows | REUSE existing React/Vite/MUI structure and exact files. Local defaults do not select an external deployment. |
| CT16.minimum, CT18.minimum, CT38.core; [PR #73](https://github.com/chi-thanh-nguyen/codemastery/pull/73), merged [`729ba60`](https://github.com/chi-thanh-nguyen/codemastery/commit/729ba60cf927ab178aeb0d5c2942db90c36d88c5), 11 October ICT | APPROVED_BUT_INCOMPLETE: bounded delegated approval in ADR002, not approval of every CT16 criterion | REUSE fetch, memory-only bearer, error/page shapes and existing configuration names; EXTEND only unresolved client conventions below. |
| ADR002 CT16.minimum names `courseApi.ts`; canonical original tree, current inventory and FE07 name `features/catalogue/api/catalogueApi.ts` | CONFLICTING_OR_OUTDATED: one path reference conflicts with stronger approved placement; no `courseApi.ts` exists | PROPOSE_SUPERSESSION of that path reference only, using existing `catalogueApi.ts`. ADR002 amendment requires separate explicit file-scope/decision authority and protected integration; this proposal neither edits nor silently overrides it. Generic HTTP does not depend on that correction. |
| [PR #74](https://github.com/chi-thanh-nguyen/codemastery/pull/74), merged [`36adec9`](https://github.com/chi-thanh-nguyen/codemastery/commit/36adec961f750ebc79450750750d1c0f597975d9), 15 October ICT | APPROVED_BUT_INCOMPLETE: recorded Leader review of presentation implementation, not router/Auth/client policy; documented utility, accessibility and authorization-evidence gaps remain | REUSE compatible caller-driven presentation; do not treat the unconditional showcase, sample menu or debounce value as application contracts. |
| Shared errors/page/config implementation, [PR #78](https://github.com/chi-thanh-nguyen/codemastery/pull/78), merged [`166484e`](https://github.com/chi-thanh-nguyen/codemastery/commit/166484ea83aaa570014a04352548de2aeddfd677), 16 October ICT | APPROVED_BUT_INCOMPLETE: consumes bounded ADR002 contracts; independent human review remains outstanding in its ratification record | REUSE authoritative response/config contracts; implementation alone does not prove Auth, CORS or browser behavior. |
| CT01.core and registration/login schemas | APPROVED_AND_CONSISTENT within ADR002 scope | REUSE without changing credentials, JWT validation, roles, endpoint payloads or token lifetime. |
| CT01.identity facade; [PR #82](https://github.com/chi-thanh-nguyen/codemastery/pull/82), merged [`39748f6`](https://github.com/chi-thanh-nguyen/codemastery/commit/39748f62223fcb90bb198366a377ab9b26e9c05b), 17 October; [Issue #18](https://github.com/chi-thanh-nguyen/codemastery/issues/18) Leader sign-off, 18 October | APPROVED_AND_CONSISTENT only for the signed-off read-only Java facade and limited U01 binding | REAFFIRM: a backend Course → Auth boundary, not a frontend identity/profile endpoint or complete CT01 approval. |
| Historical #82/#83 proposals; subsequent [CT01 #91](https://github.com/chi-thanh-nguyen/codemastery/pull/91) and [CT03 #92](https://github.com/chi-thanh-nguyen/codemastery/pull/92), merged 21 October | ADR001 §§11–12 record actual scoped technical approvals; §11.3 separately records personal Leader acceptance of the specific copied-token risks | REUSE those determinations without reopening CT01 or treating merge as proof of protected-integration compliance. Full U07/CT40 and actual security verification remain gated. |
| CT03.catalogue / CT21.catalogue, ADR002 | APPROVED_AND_CONSISTENT: anonymous published-only bounded DTOs and pagination | REUSE for FE07 public reads; display-name REST composition, search/filter and membership remain separately gated. |
| HTTP, types, AuthProvider, routes, guards and feature API files on baseline | UNRESOLVED implementation: files are empty scaffolds | No executable consumer or runtime verification claimed. No router dependency exists. |

No CT01, CT18, CT21, CT22, CT38 or CT40 policy is superseded here. The sole
supersession proposal above concerns a mistaken CT16 filename, not behavior.
Creating `courseApi.ts` or renaming the canonical `catalogueApi.ts` is rejected:
either duplicates or changes the approved inventory. Correcting only ADR002's
reference preserves REST payloads, client responsibility and module boundaries.
Frontend/Course review, explicit Leader approval and ADR002 file-scope authority,
followed by protected integration, are required before that correction is effective.

#### CT16.http — addressing and request boundary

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

#### CT16.auth — memory session and concurrency

> **Superseded in part (16 November 2026):** the memory-only reload, no-cookie,
> no-refresh and client-local logout clauses of this CT16 record are superseded by
> `CT16-SESSION-2026-11-16-r1` and `AUTH-SESSION-2026-11-16-r1`
> ([ADR014 §§7, 11](014-hybrid-refresh-session-authentication.md#11-supersession-register));
> the rest stays effective. The text below is unchanged history.


Reuse effective ADR002 memory-only access-token storage in existing
`app/providers/AuthProvider.tsx`; expose Auth state through existing
`features/auth/hooks/useAuth.ts`. Never persist token/user session snapshots in
localStorage, sessionStorage, IndexedDB, cookies, URL, history state or logs.
Do not add refresh tokens, a session endpoint or persistent reauthentication.
Registration does not auto-login. Reload starts anonymous and requires login.
Roles from the approved login DTO support navigation only; the backend checks
current role/account state on every protected request.

The following client conventions implement ADR001 §11's 21 October technical
determinations. Their CT16 approval is recorded in the 24 October revision below;
this does not reopen or supply new acceptance of CT01 logout security risks:

- Provider state is anonymous or authenticated with token, public login user,
  expiry and monotonic generation. Each invalidation/session replacement changes
  generation and discards private cached state, result callbacks and pending work.
- Concurrent login attempts have monotonically increasing attempt identifiers;
  only the latest still-live attempt may install its validated response. Starting
  a replacement attempt invalidates older login completion. Logout invalidates
  every pending attempt; a late success must never resurrect the session.
- Each authenticated request captures generation. It may publish private data,
  errors or a 401-triggered session clear only if that generation is still current.
  A late 401 from session A cannot clear newer session B. Features also use a
  request identifier to prevent older same-session queries replacing newer views.
- Login response `expiresIn` and decoded JWT `exp` provide only conservative UI
  scheduling: use the earlier of receipt time plus expiresIn and exp; decode no
  claim as trusted authorization. Invalid response/expiry is a protocol failure.
  Check expiry before sends and on focus/resume as well as a timer; server JWT
  validation remains authoritative. Timer cleanup must tolerate React StrictMode.
- Selected client-local logout clears provider token/user/private data immediately,
  invalidates generations, attempts and cached private results, and works offline.
  It makes no server call and promises no cross-tab/device logout, revocation,
  cancellation of admitted server work or rollback. Other tabs have independent
  memory sessions. This is not a newly approved backend logout mechanism.

**Reconciled 24 October:** ADR001 §11.3 records the Leader's personal 21 October
acceptance of precisely the copied-token/expiry, unlock, other-session and admitted-
request residual risks. This is existing evidence, not acceptance inferred from
this delegation. CT01/CT16 protected integration and real FE03/Auth verification
remain separate gates. Public catalogue and independent HTTP/type authoring do
not wait for whole-Issue completion.

#### CT16.shell — router, providers and navigation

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

#### Consumer handoffs, cross-contract gates and acceptance examples

| Slice / consumer | Independently usable output after its approval and separate implementation authorization | Exact remaining dependency |
| --- | --- | --- |
| FE03 HTTP/types | Existing httpClient.ts/apiTypes.ts; public calls and conforming doubles without Auth UI/router/backend availability | CT16.http review/integration and consumed CT18/OpenAPI contracts; no whole CT17 gate. |
| FE03 provider/Auth | AuthProvider/useAuth generation discipline; existing authApi.ts and selected forms/pages | Reuse ADR001 §11 technical determinations and existing §11.3 personal risk acceptance; retain protected-integration and actual verification gates. No profile/recovery contract invented. |
| FE03 shell | Existing App/routes/guard composition and compatible FE01 layouts | Separate pinned-router dependency/file-scope authorization, CT16.shell approval and reviewed presentation compatibility. |
| FE07 catalogue | Existing catalogueApi.ts proposal, existing catalogue types/hooks/pages, anonymous list/detail and CT21 paging | Resolve ADR002 filename correction explicitly before treating this feature placement reconciliation as effective. Search/filter, membership and display-name REST composition remain separately gated. |
| QA07 | Reproducible public/auth/error/race/deep-link cases against doubles during preparation | Actual browser → approved backend → PostgreSQL needed for integration evidence; no test runner or fictitious command selected. |
| CT16 base URL ↔ CT17 access | Compatible proposed same external HTTPS origin and `/api` proxy; absolute-origin mode still supported | CT17 owns actual approved origin/TLS/proxy. Its proposal is not effective authority for CT16; local absolute-origin mode remains independent. |
| CT16 session ↔ CT01/U01 | Memory-only approved minimum; compatible conditional completion above | U01 is backend-only. No browser identity-facade call, frontend security guarantee or CT03 protected approval follows. |
| CT17 runtime ↔ CT38 | Public build-time VITE_API_BASE_URL only; rebuild needed to change it | Actual external origins/CORS/secrets remain independently authorized runtime inputs; no secret VITE variable. |
| CT16 build ↔ CT17 serving | Existing Vite bundle and Nginx static/history behavior | Proposed API proxy/TLS implementation and external verification are CT17/DP obligations, not current functionality. |
| CT18 / CT20.I / QA / DP | Existing error/page conventions and bounded Auth/catalogue Interim scope | Actual deployed Auth, catalogue, lecturer access and independent evidence remain separate; local mastery is not browser/deployment proof. |

Acceptance examples: origin `http://localhost:8080/` plus `/courses` resolves to
`http://localhost:8080/api/courses`; `/api/` on an approved HTTPS browser origin
resolves once to that origin's `/api/courses`, never `/api/api/courses`. A public
catalogue request omits a stored bearer. A malformed 401 problem still triggers
current-session handling only for its authenticated request; public login 401
and old-generation 401 cannot clear another session. A 403 retains the session;
HTML 200 fails JSON decoding. Logout before login completion prevents session
restoration. Hidden catalogue detail remains indistinguishable 404. Changing
VITE_API_BASE_URL after build changes nothing until rebuild/redeployment.

Require Frontend @heizseung, Auth @duyduyit, relevant Course/API owners and Leader
review, required checks, last-push approval and protected integration. No review
is asserted completed here. The documentation CODEOWNER is the current PR-author
account; a compliant independent contributor-authored/pushed PR may be necessary.
Do not bypass protections. No application, browser, deployment or security
verification is claimed by this contract selection or documentation validation.

### CT16 delegated technical approval — 24 October 2026

> **Superseded in part (16 November 2026):** the memory-only reload, no-cookie,
> no-refresh and client-local logout clauses of this CT16 record are superseded by
> `CT16-SESSION-2026-11-16-r1` and `AUTH-SESSION-2026-11-16-r1`
> ([ADR014 §§7, 11](014-hybrid-refresh-session-authentication.md#11-supersession-register));
> the rest stays effective. The text below is unchanged history.


#### Authority, revision and effective-scope boundary

**CT16-2026-10-24-r1: DELEGATED_TECHNICAL_APPROVAL;
[LEADER_APPROVED](README.md#approval-status-labels).** The Project Leader
@chi-thanh-nguyen's explicit instruction **“CodeMastery — Bounded Technical
Approval Under Explicit Leader Delegation”**, dated 24 October 2026 (ICT),
authorizes Codex to investigate, select, reconcile and technically approve only
the specified CT16/CT17 slices. **Codex is the delegated technical decision-maker**
for this revision and approves the determinations below. This is actual technical
approval, not readiness advice or a personal Leader/GitHub review.

The same instruction expressly authorizes these documentation changes and the
exact ADR002 path correction. It does not authorize application implementation,
installation, manifest/lockfile edits, runtime acceptance or Issue closure.
New determinations take effect only after compliant protected integration of the
exact reviewed revision. Earlier approvals retain their original authority.

Fresh inspected remote `main`:
[`9d76732bab363a63d2d91b5bddbf0a72b66a6d91`](https://github.com/chi-thanh-nguyen/codemastery/commit/9d76732bab363a63d2d91b5bddbf0a72b66a6d91),
24 October; unchanged from the preceding assessment. Inspected consumers:
[FE03 #98](https://github.com/chi-thanh-nguyen/codemastery/pull/98), head
`2f459d47a9c398d55dc75c2b4c16622cdaa2adeb`, and
[FE07 #101](https://github.com/chi-thanh-nguyen/codemastery/pull/101), head
`8417205b0c5445a1ebace7b8a5f13847c50eddf5`. Both are open with no submitted review
at inspection. No new approval is inferred from their code or passing checks.
Main still has empty HTTP/Auth/shell scaffolds and no router dependency.

Preserve ADR002 CT16.minimum/CT18.minimum/CT38.core and CT21.catalogue; ADR001
§11's existing CT01 technical determinations, including memory sessions and the
separately recorded personal residual-risk acceptance, are not reopened. PRs
#91/#92 are merged, but their ADR status and available review/protection evidence
do not establish compliant protected integration; that provenance gap is retained,
not silently waived by this CT16 decision. FE01 #99/#100's bounded D1–D4 contracts
remain authoritative for presentation/formatting, not HTTP/Auth/router selection.

Publication preflight rechecked remote `main` at
[`0b2967226fcab946e0145160b1a18e21c30613d8`](https://github.com/chi-thanh-nguyen/codemastery/commit/0b2967226fcab946e0145160b1a18e21c30613d8)
after AD09 [PR #86](https://github.com/chi-thanh-nguyen/codemastery/pull/86)
merged on 24 October. The only delta from the initial baseline is its four
calculator/classifier implementation/test files; none changes these contract
sources or scopes. This task branch starts from that refreshed main revision.

#### Approved determinations, interfaces and rationale

The detailed `CT16.http`, `CT16.auth` and `CT16.shell` conventions above are
approved only as bounded by this revision; historical references to additional
manual technical sign-off are resolved by this explicit delegation. Consumer
review, protected integration and separate implementation authority remain.

| Slice | Actual delegated determination | Boundary and rationale |
| --- | --- | --- |
| CT16.http | APPROVE native fetch, API-base/path normalization, explicit public/authenticated modes, safe response decoding/errors, caller cancellation and no automatic retries, as specified above | Existing httpClient.ts/apiTypes.ts; feature clients own DTO decoders. No parallel client/schema library or new REST contract. |
| CT16.auth | APPROVE concrete generation/attempt/expiry discipline implementing ADR001 §11, without changing its JWT/logout decisions | AuthProvider/useAuth remain memory-only and independently consumable; no server logout, refresh, storage persistence or identity/profile API. |
| CT16.shell | APPROVE declarative BrowserRouter/Routes/Route/Outlet, one router and AuthProvider above route consumers, existing layouts and guards | URL/history/deep-link behavior without a framework/data-router/server stack or extra provider technology. |
| Router dependency | APPROVE the exact production dependency `react-router` version **7.18.4**, without a semver range, for declarative browser routing only | No react-router-dom compatibility wrapper, router Vite plugin, SSR/RSC, loaders/actions or framework packages. No dependency is installed or edited in this task. |
| CT16 path correction | APPROVE correction of ADR002's mistaken courseApi.ts reference to `frontend/src/features/catalogue/api/catalogueApi.ts` | Verified canonical original tree, current inventory and existing file. Only that reference and correction provenance change; no rename, duplicate client or REST behavior change. |

> **Bounded later extension:** [ADR005 §16.2](005-batch-01-contract-approvals.md#162-r2-bounded-ct16-no-content-transport-extension)
> adds no-content success only for the five Batch 1 204 operations. The original
> JSON-only scope below remains unchanged for its existing callers.

The independently usable transport contract accepts an API-root-relative path,
operation method, explicit authentication mode, expected success status, runtime
DTO decoder, separate query/body and optional caller AbortSignal. Callers cannot
supply arbitrary URLs, bearer credentials or cookie/redirect overrides. Transport
and provider coordinate a captured session generation; feature code additionally
tracks current operation identity. Exact exported TypeScript declarations must
express these requirements in the existing files and receive consumer review;
no new file/public backend interface is approved.

Normalize only an explicit absolute origin or same-origin `/api` input as above;
reject namespace escape before fetch and after normalization. Authenticated
requests reject absent/expired sessions locally. All fetches omit credentials and
reject redirects; public register/login/catalogue/detail never attach bearer.
Successful payloads require the operation's status, JSON media type and decoder;
this selected scope has no 204 operation. Typed HTTP errors retain actual status
even if ProblemDetail decoding fails; network, protocol and cancellation remain
distinct. Status handling must not depend on trusting arbitrary error-body text.

A failed replacement login preserves an unrelated valid session. Starting an
attempt supersedes earlier attempts without silently authenticating or logging
out the current user. Only the latest live attempt in the still-current generation
may install a validated response; logout, expiry or session replacement invalidates
pending work. Cancelled/superseded work cannot publish private data or session
side effects. A public 401 never clears a session; an authenticated 401 clears
only its still-current captured session. 403/network/5xx preserve it. Conservative
expiry scheduling, pre-send/resume checks and StrictMode-safe cleanup implement
CT01; browser decoding never supplies trusted authorization.

Approved browser routes are exactly `/login`, `/register`, `/courses`,
`/courses/:courseId`, plus `/` replacing to `/courses` and an in-composition unknown-
route state. Guard conventions are reusable for later separately approved routes,
not authorization to expose new protected features. Validated internal return
navigation remains in memory and cannot become an external/API/asset redirect.
Reuse FE01 layouts and caller-owned formatting parameters; remove showcase/mock
identity behavior from real application composition during separately authorized
remediation. No FE01 contract or demo display becomes an Auth guarantee.

#### Router compatibility, maintenance and security evidence

Checked official sources on 24 October 2026, without installing packages:

- [Versioned declarative documentation](https://reactrouter.com/7.18.4/start/declarative/installation)
  supports this browser-only composition. Existing React/Vite/MUI capabilities do
  not supply URL/history routing; the handwritten state-only #98 selection does
  not meet direct-link/back-forward requirements.
- [Official registry metadata](https://registry.npmjs.org/react-router/7.18.4)
  and version-7 dist-tag identify 7.18.4 as the latest stable v7 release, published
  15 September 2026, MIT, Node >=20 and React/ReactDOM >=18. This covers the
  unchanged Node `^22.12.0 \|\| ^24.0.0` and React/ReactDOM 19.3.0 baseline.
- [Maintainer security policy](https://github.com/remix-run/react-router/blob/main/SECURITY.md)
  supports security updates for v7 and v8. All 22 published advisories returned by
  the [upstream advisory endpoint](https://api.github.com/repos/remix-run/react-router/security-advisories?per_page=100)
  were checked; their react-router affected ranges do not include 7.18.4.
  In particular, GHSA-qwww-vcr4-c8h2 is fixed in 7.18.2; the July redirect,
  manifest, hydration and RSC advisories are patched before this selected version.
- [8.5.0 metadata](https://registry.npmjs.org/react-router/8.5.0) requires
  Node >=22.22.0, excluding part of the repository's declared range. It is not
  selected; CI/image versions do not silently raise that range.

Alternatives retained: handwritten History API avoids a package but adds matching,
subscription and guard maintenance; hash routing avoids server fallback but is
unnecessary with the approved existing Nginx location; framework/data modes add
unneeded ownership/runtime conventions. Select declarative 7.18.4 for the smallest
compatible, maintained capability. This dated advisory review is not a guarantee
of absent vulnerabilities. Its transitive cookie/set-cookie-parser ranges must
be resolved into a reviewed lockfile and scanned in a separately authorized
implementation task; no future lockfile or production artifact is approved here.

#### Acceptance, discrepancies and remaining gates

Contract acceptance cases, not executed tests: valid base/path resolves `/api`
once; malicious URL/path or redirect cannot receive bearer; public requests omit
bearer; malformed/HTML success is protocol failure; malformed 401 retains status
but clears only the current authenticated generation; public/stale 401 and 403
preserve unrelated sessions; delayed login after logout cannot install; expiry
prevents sends; back/forward/deep-link works; reload loses memory session; hidden
catalogue detail retains approved 404; FE01 formatting/layout behavior is preserved.

#98's unconditional global-401 callback, absent generation/expiry protection,
arbitrary fetch URL and state-only navigation require separately authorized
remediation and review; this decision does not retroactively authorize that code.
#101 inherits shared Auth/HTTP changes and additionally calls unapproved CT22
membership APIs. Membership/profile/recovery, CT21 display/search/authoring,
CT40/U07, production Adaptive/Assessment contracts and Final coverage remain
excluded. Current OpenAPI still has only the four register/login/list/detail
operations; it is unchanged.

Frontend @heizseung owns implementation; Auth @duyduyit, Course/API owners and
Leader review consumed boundaries. CT14 FE03/FE07 test additions are preparation
only in the accompanying task report, not approved here. Actual AU05/AU06/CO05
producers, real browser/REST/PostgreSQL checks, CT17 concrete runtime and independent
QA remain downstream gates; no whole-Issue closure is required merely to author
an independently usable approved slice after separate authorization.

All three decision files are sole-Leader CODEOWNER paths. Current main rules
require CODEOWNER/last-push approval, resolved threads, strict Backend/Frontend/
CodeQL checks and security scanning. A Draft PR published under the Leader's
account cannot self-satisfy that review. Compliant independent authorship/push
and eligible human review must be resolved without impersonation or changing
protections. No such human review or effective integration is claimed here.
Codex investigated and authored this decision documentation; no AI runtime service
is introduced. Neither Issue #19 nor any implementation/verification is completed
by this bounded technical approval.

### CT16 Interim technical coverage certification — 24 October 2026

**CT16-INTERIM-COVERAGE-2026-10-24-r1** certifies
**CT16_INTERIM_TECHNICAL_SCOPE_COMPLETE**, limited to technical decision coverage
for the selected Interim Minimum. **LEADER_APPROVED**;
this is neither effective main integration nor whole-Issue, implementation, QA,
runtime or deployment acceptance.

Authority: the Project Leader's explicit **“CodeMastery — Complete Interim
Technical Contract Approvals (CT16, CT17, CT14)”**, supplied 24 October 2026 (ICT),
delegates independent technical investigation, determination and documentation.
Codex is the delegated technical authority for this coverage certification.
No new CT16 behavior or dependency approval is needed: preserve
**CT16-2026-10-24-r1** without reopening, duplicating or broadening it.

Fresh inspected main is
[`0b2967226fcab946e0145160b1a18e21c30613d8`](https://github.com/chi-thanh-nguyen/codemastery/commit/0b2967226fcab946e0145160b1a18e21c30613d8),
including merged AD09 #86. This follow-up is stacked on [Draft PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102)
at **802ee19e38f22b35267bb51dfe04c8ee56b64acb**. Its original record and all other
bytes are preserved. #102 is still unmerged; its technical approval is not an
effective main contract. Integrate its exact reviewed revision compliantly before
this follow-up, then revalidate/review the follow-up against main. No #102 PR body,
head, base, review or Draft state is changed by this task.

| Interim-required decision | Exact existing technical authority | Remaining category, not a missing CT16 decision |
| --- | --- | --- |
| Register/login request and response binding | ADR001 §11.3, ADR002 CT01.core, OpenAPI; CT16-r1 transport/decoder contract above | AU05/AU06 and frontend implementation; actual security/PostgreSQL verification |
| Form validation and safe failures | CT01.core predicates; CT18.minimum; CT16.http safe plain-text field/general errors | UI must use Unicode code-point/UTF-8 limits and preserve exact password; a UTF-16 length shortcut does not amend CT01 |
| Memory-only JWT and offline logout | CT01 §11.3/§11.5 and CT16-r1 auth | No persistent storage, refresh or server logout; implementation and QA |
| Attempts, generations, expiry and 401/403 | CT16-r1 auth and ADR001 §11.5 | Current/stale/public distinctions and StrictMode/resume cleanup require actual implementation/tests |
| API base, namespace, bearer and public mode | CT16-r1 http | Actual approved origin/proxy is CT17 binding; local absolute-origin authoring is independent |
| Runtime decoding, typed failures/cancellation | CT16-r1 http with CT18.minimum and operation-specific OpenAPI | Exported declarations and code must conform; no decoder library/new endpoint is implied |
| Public list/detail DTOs and paging | ADR002 CT03.catalogue/CT21.catalogue; CT16-r1 public transport | CO05/FE07 producer artifacts and real data; no membership/display/search extension |
| Browser routes/history/refresh/deep links | CT16-r1 shell, exactly login/register/courses/detail/root redirect/unknown state | Existing Nginx needs CT17 API-before-SPA binding; no new route is approved |
| Providers, guards and presentation | CT16-r1 shell; FE01 D1–D4 | One declarative BrowserRouter and AuthProvider; preserve caller-owned formatting; frontend guards never authorize backend effects |
| Router/runtime compatibility | CT16-r1 exact react-router@7.18.4 decision and its dated official compatibility/security evidence | Dependency installation/resolved lockfile review remain separately authorized implementation |
| Loading, validation, unavailable and unauthorized UI | CT16.http status table, CT16.shell states and CT21 concealed 404 | Actual English/responsive UI and error/race tests; no fabricated success or role inheritance |
| Independently usable client artifacts and verification | CT16-r1 consumer handoffs; ADR002 CT14.interim/NC-EVIDENCE-MODE | HTTP/provider artifacts do not require whole FE03 completion; CT14 test inventory and QA07 execution are separate |

Current inspected consumer heads remain FE03 #98
`2f459d47a9c398d55dc75c2b4c16622cdaa2adeb` and FE07 #101
`8417205b0c5445a1ebace7b8a5f13847c50eddf5`, with no submitted reviews. #98's global
401 callback, missing attempt/generation/expiry safeguards, arbitrary fetch
boundary and state-only routing are implementation discrepancies. Its registration
form's string.length checks do not enforce CT01 Unicode code-point/UTF-8 predicates.
#101 adds unapproved CT22 membership calls and carries the shared FE03 code.
Remediation needs separate task authority; none is retrospectively legitimized.

No missing CT16-owned Interim technical decision was found. CT22 membership,
CT21 extensions, CT40, recovery/profile APIs, production Adaptive/Assessment and
Final coverage remain excluded. Consumed CT01 protected-integration provenance,
#102/#103 and this follow-up's eligible CODEOWNER/last-push reviews, required checks,
actual producers and independent runtime evidence remain explicit gates. A
Leader-authored sole-Leader-CODEOWNER PR cannot self-satisfy that review; another
contributor's non-owner review or push alone does not resolve it. No reviewer,
protection bypass or personal Leader review is asserted.

### CT16 consolidation and bounded Final approvals — 25 October 2026

> **Superseded in part (16 November 2026):** the memory-only reload, no-cookie,
> no-refresh and client-local logout clauses of this CT16 record are superseded by
> `CT16-SESSION-2026-11-16-r1` and `AUTH-SESSION-2026-11-16-r1`
> ([ADR014 §§7, 11](014-hybrid-refresh-session-authentication.md#11-supersession-register));
> the rest stays effective. The text below is unchanged history.


#### Authority, provenance and canonical review path

**CT16-FINAL-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED.** The Leader's explicit instruction
**“CodeMastery — Consolidate Contract Approval PRs and Complete Eligible Final
Technical Approvals”**, supplied 25 October 2026 (ICT), authorizes consolidation
and actual bounded Final technical approval. Codex is the delegated technical
decision-maker and **approves only F1 and F2 below**. No personal Leader review,
risk acceptance, implementation or verification is asserted.

Fresh main is **0b2967226fcab946e0145160b1a18e21c30613d8**, including AD09 #86.
Canonical [PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102) now
preserves its original **802ee19e38f22b35267bb51dfe04c8ee56b64acb** content and
all unique [PR #104](https://github.com/chi-thanh-nguyen/codemastery/pull/104)
content at **5bf70b45bfafd85bdafcb40cd3742f6d40fb02cd**. The preceding 24 October
stack/dependency descriptions are retained historical process records; the
25 October authorized consolidation replaces that review path with #102 targeting
main. #104 may close as superseded only after independent preservation readback.
No approved decision is backdated, duplicated or silently superseded.

CT16-2026-10-24-r1, CT16-INTERIM-COVERAGE-2026-10-24-r1 and the exact ADR002 path
correction remain intact. CT16_INTERIM_TECHNICAL_SCOPE_COMPLETE still means
technical coverage only. Existing CT01/CT18/CT21/CT38 and FE01 obligations retain
their authority; the Interim-only CT06/CT24/CT36 grants do not become Final policy.

#### F1 — feature state ownership and cross-feature invalidation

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

#### F2 — accessible and responsive application composition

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

#### Entire retained Final decision inventory

| Pending/retained subject | Classification | Exact prerequisite or disposition |
| --- | --- | --- |
| HTTP JSON addressing/errors/decoding/cancellation, generation/expiry, router and reusable guards | E — ALREADY APPROVED | Preserve 24 October clauses; no redundant approval or broader Auth policy |
| State ownership/invalidation and accessibility composition | A — READY FOR DELEGATED TECHNICAL APPROVAL | F1/F2 selected and technically approved above, pending integration |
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

### CT16 bounded Profile extension — 25 October 2026

#### Authority, revision and inspected baseline

**CT16-PROFILE-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED.** The Project Leader
@chi-thanh-nguyen explicitly authorizes actual technical selection and approval
in **“CodeMastery — Complete Additional CT16, CT17 and CT14 Technical Approvals in
Existing PRs”**, supplied 25 October 2026 (ICT). Codex, the delegated technical
decision-maker, **approves the three checkpoints below only**. This instruction
authorizes these documentation/commit/PR updates, not application implementation,
production access, new Auth operations or personal security-risk acceptance.

Inspected remote main is
[e2128919fe0d47c0f24989166343e1d5ecf50483](https://github.com/chi-thanh-nguyen/codemastery/commit/e2128919fe0d47c0f24989166343e1d5ecf50483).
Since the previous 0b29672 baseline, six Auth account-operation/DTO/test files
changed; the governing ADRs, OpenAPI and frontend inventory did not. Inspected
[PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102) starts at
27780018dd20f6ebe01881afa890b2dc121005d5; #103 starts at 9d966c4 and #106 at
a35059c. The existing @TamiaoNguyen APPROVED reviews cover those initial heads,
not this extension. New commits require current-head review under active rules.
No CODEOWNER, last-push or CT01 protected-integration gap is waived.

The authoritative [OpenAPI](../api/openapi.yaml) defines PublicUser with exactly
id (UUID string), displayName (string) and role (Learner, Instructor or
Administrator); LoginResponse requires user: PublicUser. Main's
UserResponse.java now implements that public shape. AuthController implements
registration only; the token-producing login HTTP operation is still absent.
Its future contract is sufficient for a specification, not proof of a working
session. [ADR001 §11](001-modular-monolith-module-boundaries.md#11-ct01-approved-technical-contract--protected-integration-pending)
and ADR002 CT01.core/CT16.minimum/CT18.minimum/CT38.core retain their authority.
The approved tree already contains features/auth/pages/ProfilePage.tsx,
routes/index.tsx, routes/routePaths.ts, routes/guards/ProtectedRoute.tsx,
app/providers/AuthProvider.tsx and features/auth/hooks/useAuth.ts.

#### P1 — authenticated Profile route and navigation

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

Expiry, logout or current-generation authenticated 401 invalidates the session
before personal content can be published and replaces the active protected route
with /login. Navigating back cannot reveal the discarded session. Evaluate
current eligibility before rendering, not only in a post-render redirect effect;
check expiry on resume/pageshow as well as the existing timer/pre-send checks.
No Profile network request or polling is introduced. CT17 serves the same static
SPA shell for deep links; it must not embed personal data in HTML or turn /api
failures into that shell. Client guards do not replace backend authorization.

#### P2 — exact read-only session presentation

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

#### P3 — lifecycle and privacy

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

#### Acceptance, consumers and retained gates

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
to [CT20.I](002-interim-delegated-contracts.md#ct20i--leader_authorized_by_explicit_instruction).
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


### CT16 route map, Learner home composition and CT37 Markdown policy — 8 November 2026

These records were approved on 8 November 2026 by delegated technical approval, as each record states; this section is their authoritative repository location. Earlier CT16 records above are unchanged; where a record below resolves or amends one, it says so.

#### `CT16.routes` — CT16-ROUTES-2026-11-08-r1 — DELEGATED_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Scope.** Browser paths, guard roles, navigation destinations, active navigation item and role start pages for the Final screens of [DESIGN.md r6](https://github.com/chi-thanh-nguyen/codemastery/blob/4eb5b70be0c98df14e162b34d2c0314b02ab47b5/DESIGN.md#information-architecture). It resolves the "routes, menu destinations" part of the CT16-FINAL disposition "Concrete feature APIs, routes, menu destinations and role/resource policies — D — DEFER" (`docs/setup.md`); feature APIs and role/resource policies stay with their owning contracts.

| Path | Screen | Guard (navigation only) | Active item | Owning Issue |
|---|---|---|---|---|
| `/forgot-password`, `/reset-password` | Recovery | anonymous | — | FE06 (how the reset capability is carried is CT02's decision) |
| `/courses/:courseId/learn` | S7 Path | Learner | My courses | FE08 |
| `/courses/:courseId/lessons/:lessonId` | S8 Lesson | Learner | My courses | FE08 |
| `/courses/:courseId/diagnostic` | S9 entry and result | Learner | My courses | FE09 |
| `/courses/:courseId/mastery` | S14 Mastery Map | Learner | My courses | FE12 |
| `/courses/:courseId/assessments` | S10 | Learner | My courses | FE10 (quizzes), FE11 (assignments) |
| `/courses/:courseId/quizzes/:quizId`, `…/quizzes/:quizId/attempt`, `…/quizzes/:quizId/history` | Quiz intro, S11, S12 history | Learner | My courses | FE10 |
| `/courses/:courseId/attempts/:attemptId` | S12 result | Learner | My courses | FE10 |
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
| `/teach/learners` | S22 entry (choose an owned course) | Instructor | Learners | FE19 |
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

#### `CT16.learner-home` — CT16-LEARNER-HOME-2026-11-08-r1 — DELEGATED_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Scope.** Which parts of [S6 Learner home](https://github.com/chi-thanh-nguyen/codemastery/blob/4eb5b70be0c98df14e162b34d2c0314b02ab47b5/DESIGN.md#s6-learner-home--implemented-active-courses--preview-full-design-high-fidelity) enter Final and from which owners, under CT16.final-state (F1: routes compose features; no cross-feature internal import or shared store). It approves no API of another contract.

1. **Your courses** stays the implemented list of active memberships (`GET /api/me/courses`). Each row may add the progress line ("N of M lessons · P%") and the canonical next lesson only when CT22.progress/CT22.resume approve a learner-scoped read that returns them for the listed memberships in one request. The page never loops one request per course.
2. **Continue learning** appears only if CT22.resume approves a learner-level "most recent position" read (US-04). The frontend never compares or ranks courses itself; without that read the tile is omitted.
3. **Up next** keeps only recommendation entries: at most one per active course, that course's current recommendation from an approved course-scoped Adaptive read (CT33 read, CT07 semantics), shown unaltered — type, target lesson, the backend reason verbatim, time — and labelled with its course. Entries follow the "Your courses" order returned by the API. No cross-course ranking, merging, scoring, filtering or selection; courses without adaptive mode or a current recommendation show none. Without an approved learner-scoped read returning per-enrollment items, the aside is omitted.
4. **Deadline, result-available and reply/announcement entries are not part of the Final Learner home** and stay Preview. Learners reach them through Notifications (CT11) and the course Assessments page.
5. Each element loads and fails independently and never hides "Your courses"; no sample data reaches `/home`.

**Alternatives considered.** A dedicated aggregated home endpoint (rejected: no single module owner and a path to cross-course adaptive logic); per-course requests from the browser (rejected: unbounded requests and partial failures); the full r6 design (rejected: no approved data for deadlines, results or typed notifications).

**Consumer requirements (recorded in CT22 and CT33; not approvals of those contracts).** CT22: a learner-scoped progress/next-lesson summary and a learner-level most-recent resume read. CT33: a learner-scoped read of each active enrollment's current recommendation without aggregation.

**Exclusions.** Cross-course adaptive learning remains a non-goal; no CT22/CT33 shape is approved. **Owners for review.** Course (CT22), Adaptive (CT33/CT07), frontend lane, Leader. **Unlocks.** FE33 (still gated on the CT22/CT33 reads).

#### `CT37.markdown` — CT37-MARKDOWN-2026-11-08-r1 — DELEGATED_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Scope.** Rendering of `lessons.content_markdown` and `learning_materials.text_content` (text materials). `CT37.embed` and `CT37.widget` stay pending.

- **Syntax.** CommonMark with GitHub-style tables and fenced code; no other extensions.
- **No HTML path.** Source is parsed to a syntax tree and rendered as React elements in `frontend/src/shared/components/MarkdownRenderer.tsx`. Raw HTML in the source (block or inline) is never interpreted: it is displayed as literal text. No `dangerouslySetInnerHTML`, `innerHTML` or HTML-string rendering is used anywhere in the path, so no HTML sanitiser is needed.
- **Links.** A link target is accepted only if it is (a) an absolute URL whose scheme is exactly `https` or `http`, or (b) a relative reference limited to a root-relative path (`/` followed by a character other than `/` or `\`) or an in-page fragment (`#…`). Everything else renders as plain text, including `javascript:`, `data:`, `vbscript:`, `file:` and any other scheme, protocol-relative `//host` and backslash forms (`\host`, `/\host`). The check runs after decoding character references and percent-encoding and removing whitespace and control characters, compares the scheme case-insensitively, and uses the standard URL parser rather than string prefixes, so encoded or obfuscated variants (for example `jav&#x61;script:` or `%6Aavascript:`) cannot pass. External links carry `rel="noopener noreferrer"`.
- **Images.** Markdown images are not loaded; they render as a link labelled by their alt text whose target follows the same link rule (otherwise the alt text is plain text), so lesson text makes no third-party requests.
- **Structure.** Markdown headings start at `h2` under the lesson's `h1`; fenced code renders with `CodeBlock` (no execution, no highlighting dependency); tables use the shared table style.
- **Backend.** Stores and returns Markdown source only; no server-side HTML rendering.
- **Verification.** Renderer tests must cover `<script>`, event-handler attributes, raw HTML blocks, `javascript:` and `data:` links and images.

**Dependency.** This policy is library-independent. Choosing a parser/renderer is a separate decision under the Dependency Policy at implementation time; any candidate must render without raw HTML and must not enable a raw-HTML plugin.

**Alternatives considered.** HTML string plus a sanitiser (rejected: keeps an HTML injection path and adds a dependency); plain text only (rejected: loses the approved text-material formatting); an in-house parser (not chosen here: maintenance and correctness risk; still allowed if it meets every rule above).

**Owners for review.** Course (CO09), frontend lane, Leader. **Unlocks.** FE08 lesson rendering and the FE14 Markdown preview tab (still gated on their other contracts).


## Conditional settings and void transport

### Batch 1 conditional settings client handoff — F1–F4

> **Current R1/R2 refinement:** [ADR005 §16](005-batch-01-contract-approvals.md#16-r1r3-independent-review-corrections--9-november-2026) completes the precondition channel and adds the bounded CT16 no-content extension. It preserves the N1 handoff below.

[ADR005 §13](005-batch-01-contract-approvals.md#13-focused-f1f4-amendments--8-november-2026)
(`CT06-ENABLEMENT-2026-11-08-r2`) governs FE18/AD08/CO14's current contract.
This documents requirements only; it implements no client, CORS or UI behavior.
The narrow [N1 correction](005-batch-01-contract-approvals.md#15-n1-http-validator-correction)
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


#### R1/R2 current frontend transport handoff — 9 November 2026

**CT16-B1-NO-CONTENT-2026-11-09-r1 — DELEGATED_APPROVED**, selected by Codex
under the Leader's explicit PR #228 independent-review correction instruction.
[ADR005 §16.2](005-batch-01-contract-approvals.md#162-r2-bounded-ct16-no-content-transport-extension)
is the exact scoped amendment of `CT16-2026-10-24-r1`'s JSON-only restriction;
all historical approval provenance, JSON/Auth/security behavior and unrelated
slices remain effective. Protected integration and separate implementation
remain required. This is contract documentation, not delivered client behavior.

Extend existing `shared/api/httpClient.ts` additively: omitted responseMode (or
`'json'`) preserves `RequestOptions<T>`'s decoder and Promise<T>. Explicit
`NoContentRequestOptions` selects `responseMode: 'no-content'`, expectedStatus=204,
no decoder, and Promise<void>, with overloads on both request/client entry points.
Only exact 204 succeeds without media-type requirement/body parsing/DTO decoding;
unexpected success is a protocol error. Invalid mode/status/decoder combinations
fail before fetch. Non-success still uses CT18 safe ProblemDetail/status handling.
Do not globally accept empty JSON, bypass transport or change approved 204s.
Keep all session/operation/abort/expiry checks through the final return, current
401 invalidation, credential/path/redirect rules and no retries.

FE18's existing skillGraphApi/useSkillGraph/SkillGraphEditorPage use void success
for deleteCourseSkill, addCoursePrerequisite, removeCoursePrerequisite,
mapCourseLessonSkill and unmapCourseLessonSkill. Refresh the canonical graph only
for a current Course/operation; a failed/obsolete refresh never undoes the confirmed
mutation or triggers replay. Review actual exported types and consumer tests before
binding. The existing client still needs this extension plus the already documented
GET metadata/412/428 capability; none is claimed implemented here.

Settings normally send If-Match alone. If an optional If-None-Match is sent, preserve
it into the same guarded decision; 412 can mean either failed condition even with
unchanged configuration. Preserve draft, obtain a fresh GET pair and require user
review of draft **and conditions**; do not blindly replay a matching exclusion or
`*`, discard it silently, or clear Auth. Approved-origin CORS must allow this header
when used, plus If-Match and GET ETag exposure; no origin/credential change. Preserve
N1's validator-free PUT and mandatory fresh GET body/tag pairing before another write.
[CT14 B1-O18/O19](005-batch-01-contract-approvals.md#163-ct14-acceptance-oracles-and-direct-consumer-traceability)
defines current tests and their existing allocation.


## FE14 Markdown and surviving composition owner

### FE14 implementation and bounded Markdown decision — 26 November 2026

Authority: the Project Leader's explicit “Complete FE14 Implementation, Bounded Upstream
Completion, PR #279 Replacement and Full-Scope Self-Audit” task. This record uses the
Section 6 delegated technical authority for implementation details, dependencies and focused
supporting/test files. It changes no REST contract, architecture, canonical design, owner review,
protected integration or operational exposure decision. Refs #199; bounded renderer only: #193.


## FE14 bounded renderer and parser selection

### Bounded FE08 renderer adjudication

`MarkdownRenderer.tsx` was empty on main `cc6cb54`; PR #286 at `532039a` has an unmerged
regex-based renderer. Its source does not provide a CommonMark syntax tree and its link admission
uses prefixes, so it is not a complete CT37 renderer baseline. No PR #286 code or commits are reused.

The full FE08 functional inventory below estimates complexity in relative implementation work
units; each row includes its focused testing. These are planning estimates, not LOC, file counts
or a claim that FE08 is complete.

| FE08 work group | Units |
| --- | ---: |
| Canonical outline/Path and order | 5 |
| Progress read and display | 4 |
| Resume/Continue/Start selection and fallback | 4 |
| Explicit completion and authoritative reconciliation | 4 |
| Silent post-render visit recording | 2 |
| Lesson data/routes/access/session isolation | 6 |
| Non-Markdown Lesson material integration: PDF and activated video | 6 |
| Shared Markdown parser/rendering/security regressions (this slice) | 7 |
| My courses aggregate progress read/join | 3 |
| Responsive Lesson reader/outline/drawer | 4 |
| Learning navigation and entry points | 3 |
| Learning-journey recovery/concurrency | 2 |
| Total | 50 |

The bounded addition is 7/50, approximately 14%, below the task's approximately 20% threshold.
It completes only the shared CT37 renderer and its tests/dependency support, required by FE14
Markdown Preview. The other 43 units, including learner progress, resume, completion, learning
routes, reader/PDF/video integration and adaptive guidance, are excluded. No FE08 completion or
independent acceptance is asserted. The estimate aggregates the entire renderer addition.

### Parser selection and dependency review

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


## FE14 surviving operation and Markdown corrections

### FE14 targeted independent-review remediation — 26 November 2026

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



## FE16 and FE17 bounded delivery decisions

### FE16 refusal persistence and exact deadline remediation — 27 November 2026

Refs #201, PR #270. Authority: the Project Leader's explicit targeted instruction
for FE16-R-A01, R-A02 and R-A03, including bounded technical refinements, tests,
author verification, incremental commit/push and PR-body maintenance. Baseline
`d8b021ba55738335a43f1bd2d5f0958ef8da2996`, tree
`3cd876dd3988b056d1cc4f92e1713aa530ab72b7`; main/merge-base
`fe3160d535b33652587e14e2fc55ca267f6a5222`. The five published commits already
include AS12; no additional integration or history reconstruction is necessary.
The final independent report, its probes/archive, prior remediation evidence,
live #201/#270 and failed hosted E2E job 140435509480 were inspected. The report's
REQUEST_CHANGES is not independently superseded by this author correction.
Historical records below retain their original revision and evidence scope.

#### `FE16-COURSE-REFUSAL-PERSISTENCE-2026-11-27-r1`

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

#### `FE16-EXACT-DEADLINE-2026-11-27-r1`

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

#### `FE16-RECOVERY-ERA-2026-11-27-r1`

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

### FE16 targeted independent-review remediation — 27 November 2026

Refs #201, PR #270. The Project Leader explicitly authorizes correction of
FE16-IR-01/02/03, focused regressions, task-local decisions, author self-audit and
incremental publication. Independent `REQUEST_CHANGES` applies to reviewed HEAD
`bd742f4c2774105675234ed2bbe250e3fd87fe26`, not to the remediated revision.
Main/merge-base remains `e2106f68c612468f1d6e4eb5f86c086256010bc7`.
The complete supplied independent report and evidence archive were inspected;
their six negative assertions were reproduced before editing production code.
The historical records below keep their original results and revision scope.

#### `FE16-DEADLINE-INTENT-2026-11-27-r1`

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

#### `FE16-COURSE-REFUSAL-2026-11-27-r1`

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

#### `FE16-NATIVE-BOUNDARY-2026-11-27-r1`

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

### FE16 post-squash integration and recovery decisions — 27 November 2026

Refs #201, existing PR #270. The Project Leader explicitly authorizes full FE16
completion, isolated post-squash reconstruction, task-local decisions, bounded
upstream work, author self-audit, direct remediation and publication. This record
supersedes only the **current stack instructions** of `FE16-STACK-2026-11-27-r1`;
its original record below is preserved as historical evidence. N7 and DRAFT r1
remain effective within their original scope. Historical verification below was
not executed on this revision.

#### `FE16-POST-SQUASH-2026-11-27-r1`

- Live main is `e2106f68c612468f1d6e4eb5f86c086256010bc7`, the FE17 #288
  squash merge. Its tree and independently accepted FE17 HEAD
  `b69e4acd4713ce1750b941002d1607e2f4a92acd` both equal
  `27ca5f24e9f94ddcd123a8b19a84a83ad4d114cd`.
- Transplant only `ca55b231` and `28ad6ffa` from `11ba8e49..28ad6ffa` onto
  that main, without replaying FE17 or FE13. The two documentation conflicts
  retain **both complete records**. The initial effective delta remains seven
  files, +673/-18. Range-diff changes only document insertion context; all five
  non-document files exactly match the original FE16 HEAD before remediation.
- Preserve original HEAD with
  `refs/heads/backup/fe16-post-squash-20261127-pre-restack`. Original patches,
  metadata, histories and a verified complete Git bundle live outside tracked
  files. Existing FE13/FE16/FE17 reconstruction backups remain. PR #271 is still
  `c982ac00ba4b1c24c1d6ff29caddc31db75eb0b2`; no other open PR consumes the
  #270 branch. Do not modify that PR, FE13, #288 or main.
- PR #270 now targets main directly. The deleted FE17 branch and “merge #288
  first” instructions below describe the earlier stacked revision only.
  Alternatives rejected: merging obsolete ancestry, replaying FE17, or discarding
  one side of the documentation conflicts. They would obscure ownership or lose
  accepted behavior/provenance. Publication uses the refreshed original remote
  SHA in an explicit force-with-lease, never unconditional force.
- No missing upstream slice was found: AS09/CO06/FE14/FE15/FE08/FE03/FE32/FE34/FE17
  supply the exact consumed capabilities. New functional scope is **0% per
  upstream Issue**, including tests/supporting work; no upstream implementation,
  backend, contract, route, dependency or migration change is needed.
- Verification: ancestry/range-diff, complete history bundle, unchanged accepted
  grading blobs and shared dependencies, focused consumers and both real REST
  grading handoffs. Independent FE17 evidence remains applicable to unchanged
  behavior; this task does not independently re-accept it.

#### `FE16-RECOVERY-BASELINE-2026-11-27-r1`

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

### FE16 completion and FE13 consolidation decisions — 27 November 2026

Refs #201, PR #270; explicit Project Leader instruction “Consolidate FE13 PRs,
Repurpose PR #270 for Complete FE16 Implementation, Synchronize with FE17, and
Perform Full-Scope Self-Audit”. The Leader authorizes the implementation,
reconstruction, scoped decisions/documentation and publication. This is author
verification, not independent acceptance, protected integration or deployment.

#### `FE16-STACK-2026-11-27-r1`

- Retain FE13 PR #271 at `c982ac00ba4b1c24c1d6ff29caddc31db75eb0b2`.
  Its ancestor `1e0953023c70982859087a4490d714dac8b6a4be` is PR #270's old
  HEAD; #271 is one commit ahead, zero behind. `discussionApi.ts` and
  `useDiscussion.ts` have identical blobs at both HEADs. The remaining change
  to the shared types adds `mine?`; #271 retains the original FE13 API/hook
  implementation plus its UI. No FE13 production file or historical commit is
  changed by this task. Full original histories, PR bodies, binary patches and
  a verified complete Git bundle are retained outside tracked files.
- Reconstruct #270 directly on FE17 HEAD
  `11ba8e49be6af16f5114d264e8bb1cc16b8bdbd1`, with base branch
  `feature/learning-progress-ui`. Merge #288 before #270, then retarget/restack
  only the FE16 delta on main; a squash merge requires tree/patch comparison,
  not assumed ancestry. PR #288's HEAD, history, base and body remain unchanged.
- The FE17 baseline includes main `13d9ca7e58ead77ecc66efc8408199059d57588a`:
  PR #273 authoring, PR #297 AS09 and PR #279 FE14/CT37 are already present.
  Refreshed main also contains AS16 PR #301 (`daddc507f1bb109f66c988537c00cab7bc08f256`),
  which changes no consumed FE16/FE17 frontend or authoring binding. No
  temporary main reconciliation is needed. This does not certify the AS16 journey.
- Alternatives: duplicating FE17 in a main-targeted PR would obscure ownership;
  rewriting #288 or cosmetically rebuilding #271 would invalidate unrelated
  evidence. Neither is needed. No additional upstream capability is required:
  cumulative upstream additions are zero for each consumed Issue.
- Authority: the Leader's explicit stack/reconstruction delegation in this task.
  Security/API/architecture unchanged. New Git Author and Committer metadata are
  `Le Phan Quoc Thang <thangle12012006@gmail.com>`, verified through GitHub's
  `heizseung` association on commit `49eaff63f1d79b1a7cc97b67e9cbb50640ac1b79`.
  The authenticated publisher is `chi-thanh-nguyen`. Metadata attribution does
  not assert personal authorship, signature, review or pushing by heizseung.

#### `FE16-N7-2026-11-27-r1`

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

#### `FE16-DRAFT-2026-11-27-r1`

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

### FE17 targeted recovery, selection and responsive remediation — 27 November 2026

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


### FE17 Instructor grading delivery and delegated decisions — 27 November 2026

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
- **History and attribution:** original PR #288 HEAD
  `bf059fddd3e69ffe2a446f6b751de8f0b5c25d31` is retained in local ref
  `refs/backups/pr288-before-fe17-20261127`. Its four effective commits are
  `3ebcdf4`, `c92467f`, `775bbc9`, `bf059fd`; merge-base was
  `cc6cb54ddedf226966a51c9614fc5fc5756267bb`. The old FE08 effective patch matches
  PR #286 by stable patch ID, not just filenames; #286 remains untouched.
  FE17 starts directly at verified main `13d9ca7e58ead77ecc66efc8408199059d57588a`.
  The reused remote branch name `feature/learning-progress-ui` is explicitly
  authorized. Exact history and verification provenance are in Git and the PR body.
- The Leader explicitly assigns new commit Author and Committer metadata to
  `Le Phan Quoc Thang <thangle12012006@gmail.com>`, independently verified against
  existing commit `3ebcdf419cc81df11f22eca2ebbba2fba4799e6c` and its GitHub
  `heizseung` association. The authenticated pusher is `chi-thanh-nguyen`.
  OpenAI Codex performed the implementation and author self-audit, using Graphify
  for navigation, Impeccable for design checks, and Playwright for browser evidence.
  Attribution does not assert that heizseung personally implemented or reviewed it.

No new dependency, environment variable, public API, migration or operational
setting is needed. DESIGN and effective ADRs remain unchanged. Independent
review, QA, exact-head hosted CI, protected integration and operational acceptance
remain separate. See the FE17 record in `docs/testing.md` for executed evidence.



## FE11 operation status and shared host decisions

### FE11 learner Assignment completion and bounded composition — 27 November 2026

Authority: the Project Leader's explicit task, “FE11 — Comprehensive Code-Completeness
Audit, Authorized Implementation Completion, Bounded Upstream Remediation and Final
Self-Audit”, §§3, 7, 11–12. Codex implements and performs an **author self-audit**;
this is not personal owner confirmation, independent review, whole-Issue acceptance,
merge, deployment, release or operational authorization. Refs #196 / PR #305.

Baseline: incoming `2c5aa49ed4ad37681964eb902616be53bb9caaea`, initial main
`9228c11dfbf5b1361906ade6a3c3db64268c8c5b`, merge-base
`23402754743e0d35048e74cbabebfa133e5e6da3`. The two incoming commits are FE11 work;
nine initial main commits were inherited by ordinary merge `397c071699a88b3b4aa78a5231b3734a56366018`.
Main advanced during execution through FE16 #270, `99abc4072b9893971d7cf15fe3174b25b3da63b9`;
ordinary merge `3d0415903867bc61c8defa92747db07b1716a691` retains it. No history rewrite,
force push, upstream branch import or unrelated worktree modification.

Consumed authority: ADR010 CT09 authorization/lifecycle/rest, CT10 deadline/grading/
replacement/rest, CT37-WIDGET and CT18-B5-ERRORS (12 November r1); CT16.routes and
CT37.markdown (8 November r1); ADR007 §7 CT23 learner Quiz summaries; ADR014 §7
current session generation/cancellation; ADR012 §§8, 9.2, 19.5 best-effort notifications;
DESIGN r13 S10/S13/F9/shared file/Markdown/theme/accessibility, including main's FE16
clarification. Existing server DTOs, admission and public OpenAPI remain unchanged.

#### FE11-D1: exact operation success sets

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

#### FE11-D2: S10 host ownership and bounded FE10 summary slice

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

#### FE11 integration and upstream ledger

| Owner | Verified required capability | Bounded action / remaining handoff |
| --- | --- | --- |
| AS09 #160 / #297 | Learner list/detail, PUT 201/200, own PDF/ZIP file; owner grading | Satisfied on main `85a3fad`; source traced through AssignmentController/AssignmentService/SubmissionService and DTOs. No backend changes (0%). |
| SH05 #154 / #289 | Private FileStorage/S3 | Satisfied on main `c5b9ac0`; no storage-policy/adapter change (0%). |
| FE14 #199 / #279 | Shared multipart/binary/FileUploadField/Markdown and Course context | Satisfied on main `13d9ca7`; reused, no authoring changes (0%). |
| FE17 #202 / #288 | Protected Instructor grading producer/UI | Satisfied on main `e2106f6`; retained. No FE17-owned changes (0%). |
| FE34 #255 / #261 | Light/Dark/System | Satisfied on main `060b8f9`; semantic roles consumed, no duplicate preference state (0%). |
| FE16 #201 / #270 | Owner Assignment authoring is useful for the full journey | Initially open at `ce7f0bbb`; merged during this task as `99abc40` and inherited intact. Not a whole-Issue prerequisite for learner code. No FE16-owned changes (0%). |
| FE10 #195 / #294 | Shared S10 composition | Eligible 10–15% slice above; complete quiz journey intentionally excluded. |
| FE08 #193 / #286 | Related Lesson destination `/courses/:courseId/lessons/:lessonId` | **Substantial; not implemented here (0% actual).** At `532039a`, client/hooks and a partial Lesson page are unmerged. Completing and qualifying lesson body, relational materials/Markdown, file delivery, visit/progress, contextual navigation, denial and lifecycle plus activating S7/S8 is estimated 35–50% of FE08 total implementation, well beyond the allowance. No route fixture or dead link is activated. FE11 preserves the canonical same-Course lesson handoff behind `isDestinationLive`; until FE08 delivers it, a clear unavailable caption appears. |
| IN15 | Best-effort grade notifications | Separate downstream acceptance. Neither required for displaying a grade nor promised by this UI; no IN15 changes (0%). |

S13 `/courses/:courseId/assignments/:assignmentId` and S10
`/courses/:courseId/assessments` are production Learner routes, keyed by actual
session and resource identity, and make **My courses** current. Course membership
actions expose Assessments only for a read active/completed membership; the API
independently authorizes every operation. Direct entry/reload reads current data;
no selected File, submission state or credentials are persisted. Related Lesson
activation remains the explicit upstream production-integration blocker. FE11-owned
code completeness must not be called complete integrated delivery while it remains.

#### Lifecycle, errors and attribution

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

#### FE11 targeted remediation follow-up — 28 November 2026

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

## Related implementation and disclosure references

The [testing guide](../testing.md) and its dated evidence catalogue own executed
verification, including failed runs and environmental limits. Current themes and
UI obligations are in [DESIGN.md](../../DESIGN.md). The existing self-hosted Google
Sans Flex, JetBrains Mono and Poppins fonts retain their OFL notices in
`frontend/public/`; official Python and TypeScript marks identify course languages
and retain their respective trademark provenance. Visual inspiration and known
AI-assisted work are disclosed in DESIGN.md and the root README; no product AI
service follows from development assistance.

Historical FE03/FE07 implementation transcripts, obsolete runtime capability tables,
repeated feature handoffs and branch-integration narration are consolidated into
those owning sources. Their unique delegated decisions above remain discoverable;
implementation, independent acceptance and release/deployment are separate states.

## Original production activation authority

The following record retains the Leader's 6 November 2026 routing amendment and
its original component dispositions. Later delivery and ADR014 supersede the
historical availability/session descriptions only within their effective scope.
The original testing document's separate executed checks remain historical
verification evidence, not approval created by this relocation.

<!-- Verbatim original docs/testing.md at e14b16832875a44f70fa92b95c0c184858f304cc lines 5020-5045; relocation is not approval. -->
## Production activation of eligible UI/UX components — 6 November 2026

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
| S25 landing page at `/` | Activated | Static content; public navigation (Catalogue, Sign in, Create account) and skip link; the example map is a fixed illustration labelled “Illustration · not learner data” in its own lazily loaded chunk (`ExampleMasteryMap`), below 600 px as a list. A signed-in visitor is redirected to `/home` (Learner) or `/courses`. |
| Public navigation | Activated | Logo → `/` for visitors, → start page when signed in; Catalogue for everyone; Sign in / Create account (drawer footer below 900 px); the sign-in and registration logo links to `/`. |
| S6 Learner home at `/home` | Activated (active memberships only) | Learner-only guard; reads `GET /api/me/courses?status=active` (CT22.membership). Rows link to course detail. Resume, progress and Up next are not rendered: CT22 progress/resume, Adaptive, Assessment and Interaction are pending; the full design stays in `/preview`. |
| F2 session-ended notice | Activated | After a session present in this tab ends without signing out (timer, resume/focus checks or a current-session 401), `/login` shows “Your session ended. Sign in again to continue.” once. Observed in the router from `useAuth()`; the provider and session policy are untouched. Not shown after sign-out or for a fresh document. |
| Learner navigation | Activated | Home · Catalogue · My courses (the bell stays omitted). |
| Instructor and Administrator navigation | Unchanged | Only Catalogue is implemented; Teaching, Grading, Learners and every Administrator page remain preview-only. |
| Password recovery (F1), lessons and progress (S7, S8), diagnostic and assessments (S9–S13), Mastery Map (S14), notifications and Q&A (S15), Instructor (S17–S22) and Administrator (S24) screens | Kept preview-only | Their contracts (CT02, CT21, CT22 progress/resume, CT09, CT04/CT10/CT23, Adaptive, Interaction, CT12/CT31, reporting) are pending. |
| S23 reporting, Markdown lesson rendering | Kept preview-only / blocked | No reporting definitions; no approved Markdown sanitisation decision. |


## FE32 R1/B1 targeted remediation — 25 November 2026

The Project Leader's explicit instruction **“CodeMastery — PR #272: Targeted
Remediation of R1/B1 Findings”** transitions the completed review into bounded
remediation in PR #272 (Refs #224). It authorizes fixing inherited B1-F01/F02/F03,
normal commit/push, updating the PR description, and synchronizing these records;
it does not authorize merge, deployment, Issue closure or Project acceptance.

The same instruction explicitly authorizes retaining the existing AuthProvider
test-double compatibility changes, and directly relevant regressions only, in
`assessmentHooks.test.tsx`, `assessmentAuthoring.test.tsx` and
`MyCoursesPage.test.tsx`. No production feature work is authorized there. It also
authorizes narrowly scoped durable regressions in the existing
`shared/components/presentation.browser.cjs`; no new tracked file or dependency.
This resolves the additional-file authorization evidence gap identified in R1.

The starting reviewed HEAD is `10d3198fb681efb1f2ddce156cc89a274e6ebc86`.
`main` `c5b9ac0ac04b057cef7ee7f62fdcb8143202bc9a` (SH05 #289) is incorporated by a
normal merge, preserving the original FE32 commit, #273 and #289. Storage source,
its documentation and the FE32 historical records are retained; obsolete FE15
commits are not reintroduced and no force push is used.

## FE28 notification production handoff — 26 November 2026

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
  DESIGN r13 ordering: bell, Theme, account. S15/F10 rows are plain-text messages
  with preserved line breaks, neutral glyph, timestamp, explicit Mark as read,
  day groups in one surface, server pagination and semantic theme roles.
- Preview uses the same message-only row presentation with preview-owned state;
  explicit sample mark-read replaces its obsolete type-based destination navigation.
  No sample data or preview state enters production.

Delegated choices: reusing the existing composing owner/Outlet avoids separate
hook instances and a new provider; authoritative GET reconciliation is chosen over
optimistic subtraction/zeroing; co-located tests are recorded as
`CT14-FE28-PLACEMENT-2026-11-26-r1` in `docs/repository-structure.md`. These choices
preserve CT11, CT16, CT18, ADR014 and DESIGN; no public contract is amended.

Upstream accounting: IN07 #182 already supplies the four secured REST operations,
owner-scoped persistence and CT17-P6 r13 notification privileges; FE32 #224 supplies
the production route/utility/guard/interception mechanism; FE34 #255 supplies the
shared Light/Dark/System foundation; FE03 #56 supplies authenticated transport and
session lifecycle. Additional upstream functional implementation is **0% for each**:
no missing upstream slice was required, so no under-20% exception was exercised.
Registering/delivering this screen and wiring its utility are FE28-owned handoffs.
IN08 reminders, IN15 subscriptions and producing workflows remain outside this
notification-consumption task and do not block consuming existing rows.

No configuration, dependency, backend, database, deployment or production
infrastructure change is included. Local evidence is recorded in `docs/testing.md`;
formal CODEOWNER review, required CI, QA, protected integration and release remain
separate gates. Codex performed the supplementary implementation, verification and
author self-audit under the Leader's authorization; no AI runtime is introduced.


## Historical design and development provenance

The 6 November 2026 redesign studied [E-learning Platform — Learning Plan Dashboard
by Nixtio](https://dribbble.com/shots/23956256); its composition, screens and assets
were not copied, and no affiliation is implied. The earlier FE01 work studied
[LMS Admin Dashboard UI/UX Design for EdTech SaaS Platforms by Rakibul Ism / Panze
UX Design Studio](https://dribbble.com/shots/27183809-LMS-Admin-Dashboard-UI-UX-Design-for-EdTech-SaaS-Platforms)
as general dashboard guidance, with independent implementation and no proprietary
asset or full composition reuse.

OpenAI Codex assisted FE01 implementation, verification preparation and
documentation reconciliation. Anthropic Claude Code (Claude Opus 5.5) authored
DESIGN r1–r12 and implemented/verified the November redesign, typography, logo
palette and navigation indicator with Impeccable and Playwright CLI; r10–r12
responded to independent Codex reviews of PR #252. These known uses are
development assistance, not an AI-powered adaptive engine. Later bounded
consumer records retain their own contributor/AI and author-verification limits.

## SH01 shared REST infrastructure handoff

SH01 consumes the existing CT18.minimum and CT38.core decisions without changing
ADR002. The current Leader implementation instruction separately delegates the
SH01-local correlation and test-organization choices documented here; these are
new delegated implementation decisions, not historical Leader ADR approvals.

- AppConfig validates Boot DataSourceProperties and effective Hikari overrides
  before initialization. Existing
  spring.datasource overrides, including Testcontainers values, remain supported;
  placeholder credentials, malformed PostgreSQL URLs and empty inputs fail. No
  connection is opened by this validation and no datasource credentials are logged.
- JwtSettings, CorsSettings and SchedulingSettings validate only when consumed
  through dependency injection. Their presence does not activate Auth, CORS
  enforcement or scheduling. JWT_SECRET has no fallback, is decoded from64 hex
  characters and is redacted from the settings string representation. Storage,
  reset and business-scheduler integrations remain outside this implementation.
  VITE_API_BASE_URL remains a frontend consumer responsibility.
- GlobalExceptionHandler applies CT18.minimum to MVC failures. The existing
  OpenAPI response schemas remain unchanged; no API operation is implemented here.
  Security filter-chain
  responses remain an Auth handoff. Feature owners must translate only established
  application conflicts; arbitrary database failures are not treated as duplicates.
- PageResponse uses the five approved fields, defaults0/20, size1..100 and
  overflow-safe total-page calculation. Consumers perform queries and pass the
  actual totals/content; the envelope does not implement feature pagination.
- Correlation uses a new server-generated UUID for each request. Inbound correlation
  headers are ignored, including valid UUIDs; no HTTP response header or outbound
  propagation contract is introduced. A private request attribute retains the ID
  across servlet ASYNC/ERROR dispatches. Explicit filter registration covers
  REQUEST, ASYNC and ERROR dispatches. Each dispatch restores its prior MDC
  correlationId in finally. Arbitrary executor tasks are not automatically covered.
  This avoids trusting client-controlled log values or selecting a new public API.

Shared primitives are locally implemented. Real Auth, Course, browser, PostgreSQL
feature and container integration still require the appropriate QA01/QA02/QA07/DP02
verification. No production origin, deployment, secret value or academic submission
is authorized or established by this handoff. Codex assisted this scoped SH01
implementation and validation.


## FE13 production Q&A integration — 29 November 2026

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


## FE21 Administrator course administration — 29 November 2026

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


### FE22 independent-review remediation — 29 November 2026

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


### FE22/FE21 targeted follow-up — 29 November 2026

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


## FE18 production graph, mapping and settings — 29 November 2026

Refs #203; ADR005 §18 (`FE18-N7-2026-11-29-r1`,
`FE18-SETTINGS-2026-11-29-r1`). The full FE18 instruction explicitly authorizes
implementation and these bounded supporting decisions. OpenAI Codex performed
the implementation and author-side audit under the task's agreed Git metadata;
that arrangement proves neither legal identity nor independent acceptance.


## FE10 Quiz integration and delegated URL decisions — 30 November 2026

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
`/courses/:courseId/attempts/:attemptId` result link and **`attemptId`** on every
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


## PR #319 CodeRabbit remediation — author verification, 29 November 2026

### Authority, revision and finding inventory

The Project Leader explicitly authorized investigation, bounded correction, regression
coverage, documentation, commit and normal push to PR #319. This record is author-side
verification by Codex, not independent approval. No merge, Issue acceptance/Project
write, protection change, deployment, CodeRabbit Autofix/Autopilot or review-thread
resolution was performed.

Incoming PR HEAD: `7674cee77073d69c635167276e14d561ed7ff5b4`; refreshed main:
`d7518c4f980c213498dc6694b53d0e8c27e40aac`, an ancestor (17 commits, 20 PR-owned
files at intake). GitHub review `6102057860` and summary comment `7252957184` both
cover that complete revision: 11 inline findings, one embedded nitpick, one retained
architecture concern. Paginated REST collections and GraphQL review threads were
retrieved: one review, 11 threads, all initially unresolved/not outdated, two
conversation comments, no further page. Generated bot sections are preserved.


### Moderation operation lifecycle and remaining bound

CT16 (`docs/setup.md`, cancellation/error contract), ADR014 session lifecycle and
ADR012 CT30/CT32 remain unchanged. AuthProvider installs the same user/sid renewal
without replacing generation/signal; its existing real-provider renewal test is
included. The new queue tests bind synthetic A/B captures to the actual shared HTTP
client: expiry rejects A's completion even while B keeps the owning session current.
No shared HTTP/authentication source, backend authorization or moderation transaction
was changed.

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


### FE18 review-task ratification provenance

The independent review includes inherited graph/mapping, A14, Course ownership,
conditional Settings, N7 producers/transport, and the complete original PR diff.
Prior author reports were hypotheses and historical evidence. Their local browser
artifacts and original author-session delegation prompt were unavailable; none
was represented as independently reproduced. The current task explicitly
ratifies the bounded technical decisions and implementation/publication authority.
That authority does not establish independent acceptance.
