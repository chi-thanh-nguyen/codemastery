# Testing and fixture decision records

These records were relocated from `docs/testing.md` at
`e14b16832875a44f70fa92b95c0c184858f304cc`. They preserve the original authority,
revision identifiers, conditions, exclusions and historical wording. Relocation
creates no new approval and does not convert a proposal or implementation report
into an accepted contract. [Testing](../testing.md) owns current commands,
coverage boundaries, regression guidance and compact historical evidence.

Read these records with [ADR004](004-leader-approval-of-delegated-records.md),
[ADR005](005-batch-01-contract-approvals.md),
[ADR008](008-batch-04-contract-approvals.md),
[ADR012](012-batch-07-contract-approvals.md) and
[ADR014](014-hybrid-refresh-session-authentication.md). Those scoped amendments
resolve only their stated subjects; the original CT14 proposal is not effective
wholesale. In particular ADR014 supersedes the earlier session/cookie/reload
expectations. Statements about then-current files, pending integration, tooling
and protection rules remain dated evidence, not today's implementation or gate
verdict. The existing contribution/governance rules still apply.

Current additional authority is already recorded in its owning documents:
ADR005 §§17–18 (Settings bounds and conditional/error contracts), ADR011 §24
(AD13 execution and nested placement), ADR012 §§22–24 (Admin admission, report
lookup and IN08 implementation decisions), and the repository structure's
`CT14-IN20-PLACEMENT-2026-11-28-r1`. These references do not amend the exact
historical records below or convert author verification into independent approval.

## Bounded FE01 decisions and regression coverage

**Authority and timing.** Project Leader/Owner @chi-thanh-nguyen explicitly
delegated D1–D4 in “CodeMastery — Authorized FE01 Remediation and Professional
Dashboard UI/UX Implementation”, supplied on 2026-10-23 (Asia/Ho_Chi_Minh;
source SHA-256 `8a24e52a354dfaa333f48f8c614b3a8a3d31661f19a6f627a1a921e079b5ee5b`).
The implementing agent selected the following bounded decisions under that
delegation. [PR #99](https://github.com/chi-thanh-nguyen/codemastery/pull/99)
delivered them at merge `89998c6e0be1764ed5ec8fcf101124a369a984f2` on
2026-10-24 at 00:06:34 ICT. The Leader's subsequent instruction “CodeMastery —
Post-Merge FE01 Documentation, Governance and Completion Review”, supplied on
2026-10-24, authorizes this documentation reconciliation. This is a post-merge
correction of synchronization debt, not retrospective satisfaction of the
same-logical-change documentation requirement or retrospective approval of PR #74.
Independent CODEOWNER review and protected integration of this correction remain
required. This existing-document record adds no ADR and leaves ADR001/ADR002,
unrelated CT14 proposals and the remaining CT37 family unchanged.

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

**D3 — Bounded verification.** Vitest/jsdom with real React DOM, `act` and controlled
timers avoids a second renderer and keeps production dependencies unchanged. These
versions retain the manifest's `^22.12.0 || ^24.0.0` Node range. The exact additions,
also recorded in [the inventory](../repository-structure.md#bounded-fe01-inventory-additions),
are:

| File under `frontend/` | Coverage |
| --- | --- |
| `src/shared/utils/format.test.ts` | Explicit locale/timezone/precision/rounding, invalid dates, duration boundaries and reconstruction. |
| `src/shared/hooks/useDebounce.test.tsx` | Function identity, Strict Mode, timing/rescheduling, rapid updates and unmount cleanup. |
| `src/shared/components/presentation.test.tsx` | Controlled navigation/current state, zero badges, named loaders, status content, callbacks and confirmation semantics. |
| `src/shared/components/presentation.browser.cjs` | Optional Chromium checks, screenshots, accessibility tree, computed contrast, focus, dialogs, drawers, overflow and reduced motion. Its contents were replaced on 6 November 2026 ([current interface](../testing.md#browser-harness-and-e2e-suite)). |

**Superseded harness interface (6 November 2026).** The paragraph after the
timezone commands records the FE01 harness as it was. That harness and its modes
(`--standalone`, `--test-catalogue-filter`, `--test-auth-focus`, `--test-api-errors`,
`--test-chart-escape`) targeted the retired FE01 preview; the UI/UX r1 record below
replaces them and maps their retained checks.

To reproduce host-timezone checks from `frontend/`, run
`TZ=UTC npm test -- src/shared/utils/format.test.ts` and
`TZ=America/Los_Angeles npm test -- src/shared/utils/format.test.ts`.
The browser script requires a separately available compatible Playwright Node
module and its installed Chromium browser. Neither `npm ci` nor this harness
installs Playwright or downloads browsers. The empty `e2e/` package/configuration
defines no installation or execution command. Build and start `npm run preview`
(or use `npm run dev`); in another terminal, from `frontend/`, substitute actual
paths and the URL printed by Vite:

```bash
npm run test:browser -- "<installed-playwright-module>" "<evidence-directory>" "<preview-url>"
```

Supply the URL explicitly: the harness fallback `http://127.0.0.1:5173/` need not
match Vite's chosen port. It writes screenshots, `browser-report.json` and
`studio-accessibility-tree.yml` to the supplied evidence directory. Retain those
outside tracked source together with the exact revision, environment, commands
and outcomes. The harness covers desktop 1440×900, tablet 1024×768, mobile
390×844/320px and relevant breakpoint boundaries. DOM semantics, Chromium
accessibility output and keyboard checks do not establish actual screen-reader
announcements, full WCAG certification, backend integration or Final E2E delivery.
Report unavailable checks explicitly; successful build/CI is not a substitute.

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


## Authorized Interim verification contracts

> **Dated records.** This section and those after it keep the wording of their
> date. Statements in them such as "scaffolds remain empty" or "CI runs install
> and build only" describe that date. The current state is in the sections above.

[ADR002](002-interim-delegated-contracts.md) remains authoritative for
`CT14.interim`, `CT36.I-results` and `NC-EVIDENCE-MODE`. The detailed placement,
isolation and evidence proposal below extends those bounded decisions without
redefining their behavior or claiming execution. Test authoring, actual execution,
independent verification and external deployment remain separate obligations.

## SH01 delegated verification organization

The current SH01 implementation instruction delegates this local test placement
within existing directories. It does not amend CT14 for other contributors or add
a framework, dependency, test runner, coverage threshold or production endpoint.

| Existing directory | New SH01 test | Verification boundary |
| --- | --- | --- |
| support | PageResponseTest | Defaults, invalid bounds, immutable content and total-page arithmetic |
| support | AppConfigTest | Consumed settings, lazy optional bindings, YAML defaults and Boot datasource initialization validation |
| support | CorrelationIdFilterTest | Untrusted headers, server IDs, dispatch propagation, failure cleanup and MDC restoration |
| integration | SharedRestInfrastructureIntegrationTest | MVC dispatch, validation, ProblemDetail JSON, statuses/headers and test-only page endpoints |

Run `./mvnw test` and `./mvnw verify` from `backend/`. Surefire executes the three
shared tests; Failsafe executes the MVC integration test. These tests need no
Docker, real database or runtime credentials. Test JWT keys are generated
ephemerally. The MVC fixture creates no feature APIs and intentionally includes
no Auth SecurityFilterChain. Its security-exception check only establishes that
MVC advice leaves Auth ownership intact; it does not verify authentication.

Configuration tests include both accepted and deliberately rejected contexts.
Expected context-initialization warnings are negative-test evidence, not successful
application startup. Check Surefire/Failsafe XML for exact counts and outcomes.
No PostgreSQL feature integration, browser flow, container feature runtime,
production deployment or remote CI result is implied. Focused review and the
applicable downstream QA checkpoints remain necessary.

## Approved AU03 persistence regression-test placement

**Leader technical approval, 2026-10-22 (Asia/Ho_Chi_Minh); protected integration
pending.** In the instruction “CodeMastery — AU03 B2: Approve and Record Bounded
Test Placement”, Project Leader and repository Owner @chi-thanh-nguyen explicitly
approved exactly one additional test filename, subject to consistency verification,
and delegated that verification and this two-document record to Codex. Verification
against `main` at `37c33a4056975f42c65a6704ec69c272d4a1f6e1` found the placement
consistent with the approved architecture, Auth ownership, existing test stack and
Maven lifecycle. This records the Leader's approval, not an independent GitHub
Approve review or completed protected integration.

The exact approved addition is
`backend/src/test/java/com/codemastery/modules/auth/UserPersistenceTest.java`.
It is a bounded exception to the finalized file inventory, recorded in
[the repository structure](../repository-structure.md#bounded-auth-test-inventory-addition).
The initial placement-only record did not implement the file. Its only
responsibilities are unit tests of `UserMapper` and mocked-adapter tests of
`UserRepositoryImpl` for the effective `AU03.mapping` and `AU03.operations` checkpoints in
[AU03 #40](https://github.com/chi-thanh-nguyen/codemastery/issues/40), addressing
the B2 regression-coverage finding for
[PR #94](https://github.com/chi-thanh-nguyen/codemastery/pull/94).

Permitted regression cases are:

- Bidirectional preservation of all six User fields: UUID, canonical email,
  encoded password hash, display name, role and account status; valid round trips.
- Explicit stored-code conversion for roles `learner`, `instructor`, `admin`
  and statuses `active`, `locked`, including invalid and null stored-code rejection.
- Present and absent `findById`/`findByEmail` results, exact lookup delegation,
  `save` delegation and mapping of the entity returned by persistence.
- Relevant failure propagation without invented normalization, hashing,
  account-state policy or repository-level HTTP error translation.

Use the existing Boot-managed JUnit Jupiter 6 and Mockito infrastructure in the
existing Auth test package. The `*Test.java` filename follows the current Surefire
selection outside `integration`; no new framework, dependency, directory,
configuration, production change, coverage threshold or unrelated testing policy
is approved. The decision adds a local regression location to ADR002's effective
`CT14.interim` baseline. It resolves only this bounded placement under
[CT14 #27](https://github.com/chi-thanh-nguyen/codemastery/issues/27), not the
remaining `CT14.coverage` proposals below. PR #87's merge does not activate
clauses still marked `PROPOSED_NOT_EFFECTIVE`. Existing valid decisions,
historical evidence and unrelated pending gates retain their dispositions.

Unit conversion and mocked persistence assertions do not verify Spring Data
query execution, transactions, PostgreSQL round trips or physical constraints,
authentication, authorization or browser integration. `AU03.database-verification`
remains an outstanding integration gate under AU03's Definition of Done; this
placement neither executes nor waives it and adds no standalone integration-test
filename. The initial placement-only approval required separate explicit
implementation/file-scope authorization before authoring this test, followed by
actual validation and review. The placement approval alone does not resolve B2,
complete AU03, establish PR #94 approval
readiness or retrospectively authorize earlier AU03 implementation.

**Prospective B2 implementation authorization, 2026-10-22 (Asia/Ho_Chi_Minh).**
In “CodeMastery — PR #94: Implement Approved B2 Remediation Directly”, Leader/Owner
@chi-thanh-nguyen reaffirmed this single-file placement and expressly authorized
its focused tests, these two documentation records, and the PR #94 description
update directly on the existing PR branch. This supplies the separate authorization
required by the initial placement-only record above. Auth ownership remains
@duyduyit and @chi-thanh-nguyen under the existing CODEOWNERS rule; documentation
ownership remains @chi-thanh-nguyen. The test uses a real `UserMapper` and mocked
`UserJpaRepository`, with separate mapper and adapter groups and no Spring context
or PostgreSQL. Record actual commands, results and coverage evidence in the PR
handoff. Protected review/integration and fresh independent assessment remain
required; this prospective grant does not establish the original implementation's
authorization provenance. All unrelated pending CT14 proposals and the outstanding
`AU03.database-verification` gate remain unchanged.

## Approved AU04 password-validation regression-test placement

**Explicit Leader technical approval and prospective implementation authorization,
2026-10-22 (Asia/Ho_Chi_Minh).** In “CodeMastery — PR #95: Direct B2
Regression-Test Remediation”, Project Leader and repository Owner
@chi-thanh-nguyen approved exactly
`backend/src/test/java/com/codemastery/modules/auth/StrongPasswordTest.java`
and authorized its implementation and these two documentation updates directly
on PR #95's existing `feature/password-validation` branch. This instruction is
the approval provenance; it does not retrospectively establish authorization for
the original AU04 production implementation or waive protected review/integration.
Auth test ownership remains @duyduyit and @chi-thanh-nguyen under CODEOWNERS;
these documentation files remain Leader-owned.

This is a bounded AU04 extension of ADR002's effective `CT14.interim` placement
for [AU04 #51](https://github.com/chi-thanh-nguyen/codemastery/issues/51), recorded
as [one structural exception](../repository-structure.md#bounded-au04-test-inventory-addition).
`AuthServiceTest.java` retains application-orchestration responsibilities;
the independently executable constraint needs regression protection before AU06
is implemented. The new file covers only:

- The effective `CT01.core` predicate: minimum 15 Unicode code points, maximum
  72 UTF-8 bytes, without trimming, normalization or character-class rules.
- Independent Unicode/byte boundary oracles, whitespace, null and compatible
  `CharSequence` inputs; malformed/unpaired surrogate policy remains unspecified.
- Actual Jakarta Bean Validation discovery and `@NotNull @StrongPassword`
  composition, including null acceptance by the standalone constraint and safe
  default violation messages, using fixtures local to this test file.

Use existing Boot-managed JUnit Jupiter 6 parameterized tests and the existing
Bean Validation provider, without a Spring context, PostgreSQL, new dependency
or configuration. Surefire selects this `*Test.java` outside `integration`.
Run `./mvnw test` and `./mvnw verify` from `backend/`; report actual Surefire,
Failsafe and JaCoCo evidence separately from downstream integration.

This approval resolves only AU04's dedicated placement and prospective B2 work.
It does not approve unrelated `CT14.coverage` or `PROPOSED_NOT_EFFECTIVE` clauses,
change ADR001/ADR002, or authorize other files or production functionality.
Existing AU03 decisions and all other pending proposals retain their dispositions.
AU06 #53 retains registration DTO requiredness, service/API validation and
consumer handoff verification; QA01 #61 retains real BCrypt/security/repository
integration acceptance. These local tests neither execute nor waive those gates,
complete AU04 acceptance, nor establish PR approval readiness. The PR description
remains Leader-maintained and is not changed by this remediation.

## CT14 coverage and isolation reconciliation — proposal

### Authority and historical reconciliation

**New selections: PROPOSED_NOT_EFFECTIVE.** On 2026-10-18 (Asia/Ho_Chi_Minh),
the Leader delegated CT14 investigation and technical selection to Codex, with
edits limited to this file and [setup](../setup.md). This is proposal provenance,
not a separate manual Leader review, implementation authorization or test result.
Revalidated on 2026-10-19 against the same live `main` revision and PR #86 head.
New clauses require affected-owner review, explicit Leader approval and protected
integration; effective bounded approvals below remain unchanged.

Inspected baseline: `main` at `754b6511e85bc8a70ef6a4b8fb7b1210c6cbd6b4`;
[CT14 #27](https://github.com/chi-thanh-nguyen/codemastery/issues/27), actual
Maven/test/profile/CI files, approved requirements §6/§8.3, architecture testing
strategy and repository inventory. PRs below link to their actual historical
changes; merge, technical authority and independently verified behavior are
separate facts.

| Decision and source | Current evidence, authority and limit | Classification; disposition |
|---|---|---|
| Foundation [PR #2](https://github.com/chi-thanh-nguyen/codemastery/pull/2), [#4](https://github.com/chi-thanh-nguyen/codemastery/pull/4), [#5](https://github.com/chi-thanh-nguyen/codemastery/pull/5); AGENTS testing-baseline supersession; current `pom.xml` | Boot 4.1.1 dependency management resolves Jupiter 6.0.3, Mockito 5.23.0, Surefire/Failsafe 3.5.6 and Testcontainers 2.0.5; Wrapper/Surefire/Failsafe/JaCoCo and singleton PostgreSQL harness remain suitable. JUnit 5 in the canonical architecture is explicitly superseded only for that tool version. | APPROVED_AND_CONSISTENT; REAFFIRM |
| [PR #73](https://github.com/chi-thanh-nguyen/codemastery/pull/73), merge `729ba60`; ADR002 `CT14.interim`, `CT20.I`, `NC-EVIDENCE-MODE` | Approved bounded placements, two exact Course test-file additions, backend automation plus independent manual browser protocol. No execution or Final E2E waiver. | APPROVED_AND_CONSISTENT; REUSE |
| ADR002 `CT06.prototype`, `CT24.calculation`, `CT36.I-results`; [PR #79](https://github.com/chi-thanh-nguyen/codemastery/pull/79), merge `1e43194` | Pure calculation/signatures/oracles and accepted categorical AD03 representations. AD03 declarations are neither calculation nor database round-trip evidence. | APPROVED_AND_CONSISTENT within bounded scope; REUSE |
| [PR #78](https://github.com/chi-thanh-nguyen/codemastery/pull/78), merge `166484e`; SH01 handoff above | Concrete shared tests exercise local configuration/page/correlation/MVC behavior; MVC fixture has no Auth chain or PostgreSQL. Wider independent SH01 acceptance remains separate. | APPROVED_BUT_INCOMPLETE; REUSE bounded primitives, retain verification gates |
| [PR #82](https://github.com/chi-thanh-nguyen/codemastery/pull/82), merge `39748f6`; ADR001 §11.4 and explicit 18 October Leader identity sign-off | Read-only Auth identity boundary is approved; security-chain implementation and logout residual-risk acceptance do not follow. | APPROVED_AND_CONSISTENT for identity only; REUSE |
| [PR #83](https://github.com/chi-thanh-nguyen/codemastery/pull/83), merge `8906c59`; [#84](https://github.com/chi-thanh-nguyen/codemastery/pull/84), merge `754b651`; [#85](https://github.com/chi-thanh-nguyen/codemastery/pull/85), merge `35cf5ae` | Integrated CT03/CT16/CT17 documentation retains explicit sign-off/dependency gates. Recorded PR approval and merge do not independently discharge reserved contract conditions. Test against each effective consumed clause; proposed clauses permit preparation only. | PROPOSED_NOT_EFFECTIVE for still-reserved selections; DEFER those acceptance claims |
| [AD09 PR #86](https://github.com/chi-thanh-nguyen/codemastery/pull/86), head `d51930b` | OPEN at inspection; four-file calculator/classifier and two-test proposal. Main's corresponding four files are empty. Its green checks are head-specific execution evidence, not integration or independent oracle acceptance. Actual diff differs from CT24 (Snapshot/Calculation/Thresholds/Rational rather than approved records, no isUnknown, nulls throw NullPointerException, public output bypasses validation and thresholds use long operands). Preserve CT24; correct implementation under its own authorization. | PROPOSED_NOT_EFFECTIVE as a main artifact; CLARIFY nonconformance, no contract supersession |
| CT14 remaining coverage/isolation detail below; CT34/CT35/CT39 and remaining CT36 | Previously undefined detail is selected here; runner, selected E2E journeys, optional clock behavior and Final evaluation oracles retain their owning approvals. | UNRESOLVED before this proposal; EXTEND CT14 only, DEFER other contracts |

No harness replacement or effective-contract supersession is justified. Existing
code is evidence of implementation scope, not independent approval authority.
Empty scaffolds are missing coverage, not executed failures or proof of success.

### CT14.coverage — placement, ownership and prerequisites

Paths below are relative to `backend/src/test/java/com/codemastery/`. All named
existing Java paths were inventoried; the two **approved additions** are absent on
this baseline and were selected by ADR002 B5, not newly authorized here. Creating
or editing any test still needs its separate implementation/file authorization.

| Capability and owner | Exact approved location / layer | Oracle, fixtures, prerequisites and independent handoff |
|---|---|---|
| Auth orchestration/password; Auth | `modules/auth/AuthServiceTest.java`; unit | CT01.core canonical email, learner-only registration, unchanged password input, Unicode/code-point and UTF-8 byte bounds, real BCrypt verification and safe failures. Mockito can isolate repositories, but cannot prove uniqueness races or persistence. Generate synthetic test secrets/password inputs locally; QA01 checks actual encoded storage and no disclosure. Internal password helper is initially covered through Auth behavior; no extra utility test file selected. |
| JWT; Auth | `modules/auth/JwtTokenProviderTest.java`; unit | Effective CT01/CT38 fixed algorithm/issuer/audience/claims/expiry and malformed/missing/invalid inputs, including exact expiry boundary. Use explicit instants/inputs through approved callable shapes; do not add a clock API or weaken validation to make tests pass. Current-account lock/role enforcement additionally needs actual Auth data/security integration. |
| Backend security and registration persistence; QA01/Auth | `integration/AuthorizationIntegrationTest.java`; integration | Real configured Auth security components and PostgreSQL, approved selected endpoints and role/resource rules, unauthenticated 401 versus role 403 versus concealed 404, locked or removed account, registration canonical-email conflict including concurrent inserts. Check CT18 safe problems and 401 headers. Prove no denied side effect. Mocked identity/security alone cannot establish this handoff. |
| Catalogue service; Course | `modules/course/application/service/CourseServiceTest.java`; unit, **approved addition** | Effective CT03.catalogue/CT21.catalogue DTO/privacy and syllabus mapping/order, missing/hidden detail equivalence and validated pagination. Isolated repository doubles establish orchestration only; no Auth dependency is required for anonymous catalogue. |
| Catalogue REST/query composition; Course/QA02 | `integration/CourseCatalogueIntegrationTest.java`; integration, **approved addition** | Real PostgreSQL publication filtering before pagination/count, stable title/UUID order and canonical syllabus order, empty/beyond-last page, invalid/default/boundary sizes, unsupported parameters, safe 404 and no hidden fields/content/storage/settings. Exercise actual Course API/advice for REST claims; a repository-only test cannot prove serialization. |
| Course mappings/constraints; QA02/Course | `integration/repository/CourseRepositoryIntegrationTest.java`; integration | V002/accepted scalar mappings, real FK/uniqueness/nullability and approved query predicates. Flush/clear or otherwise force database evaluation before claiming a round trip/constraint; setup and assertions must not merely return cached/in-memory representations. Coordinate catalogue assertions with the preceding row without duplicating identical tests. |
| Local mastery; AD09 with independent CT36/QA14 reviewer | `modules/adaptive/mastery/MasteryCalculatorTest.java`, `modules/adaptive/mastery/MasteryStateClassifierTest.java`; unit | Only effective CT06.prototype/CT24.calculation and exact CT36.I-results table, including unknown versus zero successes, equality, alternate rational policy, invalid/null inputs and maximum-int multiplication. Pure in-memory evidence; no Spring, DB, clock, events, grading or production aggregation prerequisite. Reviewer independently checks arithmetic before accepting results; CT14 creates no new threshold/oracle. |
| Shared infrastructure; SH01 | `support/PageResponseTest.java`, `support/AppConfigTest.java`, `support/CorrelationIdFilterTest.java`; local tests; `integration/SharedRestInfrastructureIntegrationTest.java`; MVC integration | Preserve current delegated tests and their limited boundary above. Real feature security/PG assertions belong to owning integration suites, not invented shared endpoints. Existing `CourseFixturesTest.java` in `modules/course/` establishes structural fixture behavior only. |
| Browser Auth/catalogue and UI; Frontend/QA07 | Existing Auth/catalogue clients/pages, read-only browser protocol; no new test file | NC-EVIDENCE-MODE requires actual browser → REST → PostgreSQL plus redacted query evidence and hidden-course contrast, memory-only session/reload/401/403 behavior under effective policies, safe English validation/errors and responsive presentation. Actual FE03/FE07, AU06/CO05 and consumed configuration are execution prerequisites; doubles allow preparation only. Record localhost integration separately from DP03 external access. |
| Final/selected Stretch; owning modules and QA | Existing files listed below; unit/integration and conditional E2E | Map required behavior to these inventories now; behavior, fixtures and expected outcomes must first be approved by their owning contracts. Unimplemented and unselected cases remain explicit coverage gaps; they do not block independently approved Interim units. |

The remaining approved inventory is preserved, without selecting new behavior:

- Course enrolment/progress: `modules/course/application/service/EnrollmentServiceTest.java` and
  `modules/course/LessonProgressServiceTest.java`; CT22 owns mutation/resume semantics.
- Assessment: `modules/assessment/AttemptServiceTest.java`,
  `modules/assessment/QuizGradingServiceTest.java`,
  `modules/assessment/SubmissionServiceTest.java`; consumed lifecycle,
  exact-mask grading and manual-submission policies precede assertions.
- Adaptive graph/settings/routing/listener/scenarios:
  `modules/adaptive/skillgraph/SkillGraphTest.java`,
  `modules/adaptive/mastery/AdaptiveSettingsServiceTest.java`,
  `modules/adaptive/mastery/MasteryUpdateServiceTest.java`,
  `modules/adaptive/mastery/PlacementDiagnosticServiceTest.java`,
  `modules/adaptive/decision/AdaptiveDecisionEngineTest.java`,
  `modules/adaptive/decision/NextLessonResolverTest.java`,
  `modules/adaptive/decision/PracticeDifficultySelectorTest.java`,
  `modules/adaptive/listener/QuizSubmittedEventListenerTest.java`, and
  `modules/adaptive/evaluation/AdaptiveProfileScenarioTest.java`.
  CT05/CT06/CT07/CT08/CT24/CT36/CT40 supply their consumed policies and interfaces.
- Integrated Adaptive/atomic progress: `integration/AdaptiveLearningFlowIntegrationTest.java`
  and `integration/MasteryProgressTransactionIntegrationTest.java`; QA03/QA04 verify actual
  cross-module effects and commit/rollback, with CT08/CT22 authorization.
- Interaction/Admin: `modules/interaction/DeadlineReminderSchedulerTest.java`,
  `modules/interaction/NotificationEventListenerTest.java`,
  `modules/admin/UserManagementServiceTest.java`;
  feature policy, time/event inputs and approved access rules precede execution.
- Playwright locations remain `e2e/playwright.config.ts`,
  `e2e/fixtures/auth-fixture.ts`, `e2e/tests/learner-flow.spec.ts`, and
  `e2e/tests/adaptive-flow.spec.ts`, relative to the repository root. CT34 owns runner/fixtures;
  CT19/CT35 own selected cases, FE24–FE26 their implementation and QA08 actual
  execution. Existing empty package/config files supply no command. Frontend
  automated unit/component-test placement and framework outside the
  [bounded FE01 grant](#bounded-fe01-decisions-and-regression-coverage) remain
  unapproved by this proposal.

### Isolation and feature configuration selections

Retain the existing singleton and profile unchanged. Prefer per-test Spring
rollback for synchronous persistence work that actually joins the test-managed
transaction; this is simpler than global truncation or a fresh container per
class. Force the relevant flush/commit boundary when the assertion depends on
constraints or commit behavior. Do not claim rollback of a test transaction
proved a successful commit, an asynchronous effect or a production transaction.

For real HTTP, separate transactions, concurrent inserts or asynchronous work,
the test owner must explicitly track created IDs, wait for work to finish, and
clean up owned records in fresh committed transactions in FK-safe order, including
failure paths. Do not leave late work mutating the shared database after cleanup.
If deterministic cleanup cannot be demonstrated, stop that suite until separately
authorized isolation is available; do not truncate shared tables, disable FKs or
reset Flyway. Thread-bound transactions do not roll back work on other threads;
avoid preemptive timeouts that move such tests outside their transaction.

Tests must arrange their own synthetic inputs and not require test-class order,
pre-existing developer data or another test's success. Keep the current execution
configuration; database-mutating tests sharing the singleton must not be made
parallel without an explicit isolation decision. A fresh JVM has a fresh
container, not a fresh database per test. Context caching is not database cleanup;
`@DirtiesContext` neither replaces cleanup nor owns container shutdown.

Reuse `CourseFixtures` for explicit representations; it supplies neither valid
business defaults nor database loading/reset. Use ADR002 CT15.I-data only when
that selected versioned dataset is actually consumed and reviewed; never run its
loader implicitly in every test or write seed data into migrations. Pure mastery
counts/policy require no DB dataset. Final scenario JSON remains governed by
CT15/CT36, not an assumed approved oracle merely because a filename exists.

Keep `application-test.yml` scheduler suppression and dynamic datasource values.
Feature tests that actually consume JWT settings generate a fresh 32-byte key,
encode it as 64 hex characters and apply effective CT01/CT38 validation; malformed
config cases use synthetic rejected values without leaking them. Do not globally
require JWT/storage configuration for unused features or replace real security
with permissive stubs in claimed authorization tests. No storage configuration,
MinIO testcontainer, new credentials policy or feature mock is approved here:
unit doubles must be labelled, and real storage evidence requires CT09 policy,
existing abstraction and separately approved test configuration/placement. That
storage-specific gate does not block independent Auth/catalogue/mastery tests.
Listening-server HTTP configuration is also a separately authorized test-specific
choice; the unchanged shared base uses MOCK and does not start a server.

### Evidence, alternatives and consumer gates

Select layer-specific evidence instead of a single large mocked suite: mocks
cannot prove PostgreSQL constraints, MVC dispatch cannot prove browser networking,
and browser screenshots cannot prove every server denial. Preserve manual
independent Interim browser verification instead of introducing a runner now;
Playwright and mandatory automated Final E2E remain obligations. Retain exact
existing test locations rather than duplicate suites or extra frameworks. No
coverage percentage, fixed timeout or new script is selected.

| Relationship | Exact consumed prerequisite and retained owner |
|---|---|
| CT06 ↔ CT14 | CT14 places and isolates tests; CT06 owns mastery/enablement policy. The parallel CT06 proposal is not an effective oracle. Production/settings tests wait for their specific approved policy and CT40 boundary, not closure of prototype testing. |
| CT24 ↔ CT36 ↔ AD09 | CT24 owns callable types; CT36 owns independently reviewed oracles; AD09 owns its two tests. QA14 reproduces actual reviewed results and limitations rather than authoring duplicate tests. |
| CT40 / CT07 / CT08 / CT22 | Structural lookup, routing and events/atomic mutation remain their owners' decisions. Test through approved producer/consumer boundaries; do not authorize internal cross-module imports for convenience. |
| QA01 / QA02 / QA07 | Each owns its actual security, persistence or browser verification. CT14 coverage approval is a plan, not verification or authorization to edit their files. |
| CT20.I / NC-EVIDENCE-MODE / DP03 | Independent local arithmetic, actual Auth/catalogue integration and independent external access are separate evidence items. Local Compose health, compilation and CI alone satisfy none of the missing feature claims. |
| CT34 / CT19 / CT35 / CT39 | Runner/fixtures, selected E2E cases and optional clock behavior stay deferred to their owners. This proposal adds no dependency or interface to resolve them. |

Each reported case must identify effective contract/oracle revision, implementation
commit, test name or manual step, exact command, runtime/browser/OS and applicable
DB/image/configuration, synthetic input provenance, expected and observed result,
execution time/tester, adverse cases and failures. Retain redacted Surefire/Failsafe
XML and relevant logs; never attach credentials, bearer tokens, unredacted account
records or full secret-bearing configuration. Independent CT36 arithmetic review
and reproduction require someone other than the implementation/oracle author,
with reviewer identity/time recorded. Reports label unexecuted, blocked, failed,
passed-local and independently verified separately; no result is claimed here.

Require Leader/shared-harness, Auth, Course, Adaptive and Frontend/QA review for
consumed placements and evidence; Assessment/Interaction/Admin owners review
applicable Final handoffs. Existing CODEOWNERS and required checks/last-push review
remain in force. Where PR author is the sole documentation CODEOWNER, use a
compliant independent contributor-authored/pushed review path; no bypass is
approved. This documentation proposal changes no code, test, dependency, migration,
runner, configuration, test result or academic evaluation evidence.

Framework references: [Spring test-managed transactions](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/tx.html)
and [Testcontainers singleton lifecycle](https://java.testcontainers.org/test_framework_integration/manual_lifecycle_control/).

## Approved Interim FE03/FE07 verification contract — 24 October 2026

### Authority, exact revision and pending dependencies

**CT14-INTERIM-FE03-FE07-2026-10-24-r1: DELEGATED_TECHNICAL_APPROVAL;
[LEADER_APPROVED](README.md#approval-status-labels).** The Project Leader explicitly delegates
actual Interim CT14 technical selection/approval in **“CodeMastery — Complete
Interim Technical Contract Approvals (CT16, CT17, CT14)”**, supplied 24 October 2026
(ICT). Codex, as the delegated technical decision-maker, **approves the exact six
paths, ownership, case allocation, tooling reuse and isolation below**, including
the six-file inventory exception in [repository structure](../repository-structure.md#bounded-interim-fe03fe07-test-inventory).
This is approval of the test contract, not permission to create or execute tests.

Fresh main is
[`0b2967226fcab946e0145160b1a18e21c30613d8`](https://github.com/chi-thanh-nguyen/codemastery/commit/0b2967226fcab946e0145160b1a18e21c30613d8),
including AD09 #86. Current frontend has Vitest 5.0.5/jsdom 27.4.0, React/ReactDOM
19.3.0, the existing npm test script and FE01 act/createRoot examples. No six-file
implementation exists on inspected main. Preserve FE01 D1–D4, Boot-managed
JUnit/Mockito, ADR002 CT14.interim/NC-EVIDENCE-MODE and all existing approved paths.
No whole CT14.coverage/Final approval or activation of the entire #87 proposal.

Behavior depends on **CT16-2026-10-24-r1** in unmerged [Draft PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102),
exact **802ee19e38f22b35267bb51dfe04c8ee56b64acb**, including its canonical catalogue
path correction. CT16 completeness certification preserves that behavior; no new
behavioral prerequisite is invented. This CT14 PR is independently based on main,
with an explicit integration dependency on #102. Do not treat its pending text as
an effective main contract. Revalidate after that reviewed revision integrates;
separate explicit implementation authority is still required. Existing consumed
CT01 protected-integration provenance is retained, not waived by this test contract.

### Exact six-file inventory and nonduplicated case allocation

All paths are repository-relative. Under current CODEOWNERS every path has
**@heizseung and @chi-thanh-nguyen** ownership; Frontend authors under a separate
task, Auth @duyduyit and Course @TamiaoNguyen review their consumed behavior.
QA07 reviews the boundary between DOM and real integration evidence.

| Approved new path | Required observable behavior and boundary |
| --- | --- |
| frontend/src/shared/api/httpClient.test.ts | Generic base/path/query normalization and namespace escape rejection; bearer only for current authenticated API requests, none for public calls; credentials omitted/redirects rejected; expected status/media type and required decoder; malformed/HTML/empty bodies; HTTP status retained on invalid ProblemDetail; safe typed HTTP/network/protocol/cancel errors; no retries and no effect from cancelled/superseded work. Mock fetch, not the client under test. |
| frontend/src/app/providers/AuthProvider.test.tsx | Real provider/useAuth with controllable transport: latest login attempt, failed replacement preserves current session, logout-before-login completion, old/public 401 versus current authenticated 401, 403/network/5xx preservation, exact expiry/resume/pre-send behavior, no persistent token/private state, cancellation and StrictMode cleanup. Mount existing Auth forms/pages within this file for selected registration/login payload/validation/error handoff, no-auto-login and exact password preservation; include supplementary Unicode and UTF-8 boundaries from CT01. No extra Auth form test file is needed. |
| frontend/src/routes/index.test.tsx | Real selected route composition with BrowserRouter/guard and controlled approved provider state: root redirect, login/register/catalogue/detail, URL/back-forward transitions, invalid return destination rejection, unauthenticated/forbidden reusable guard behavior, unknown-route state, cleanup and FE01 layout compatibility. Test-only guarded child content is a UI fixture, never a new protected API/product route. DOM route tests do not prove Nginx deep-link serving. |
| frontend/src/features/catalogue/api/catalogueApi.test.ts | Real catalogue client with transport seam: exact public list/detail method/path/query and expected status; defaults/bounds from CT21/CT18; required DTO/page/UUID/type decoding and rejection of invalid shapes; required-nullable prerequisiteDescription; no hidden content/settings/storage/membership or invented display-name fields. Item/DTO decoding belongs here rather than duplicating generic fetch tests. |
| frontend/src/features/catalogue/pages/CourseCataloguePage.test.tsx | Page plus real useCourseCatalogue/CourseCard, controllable API results: loading/success/empty/error, approved page/size/beyond-last behavior, server totals/order preservation, detail navigation, current-request identity, rapid query replacement, cancellation and unmount cleanup. Exercise hook behavior here instead of adding a redundant useCourseCatalogue.test.tsx. |
| frontend/src/features/catalogue/pages/CourseDetailPage.test.tsx | Exact approved detail/prerequisite/syllabus rendering, canonical order supplied by server, missing/hidden indistinguishable unavailable state, loading/error/retry of current reads, route-ID changes and stale detail suppression. No enrolment/leave/My Courses or membership button/API is part of this contract. |

All six are justified: generic transport, provider/Auth composition, routing,
feature DTO client, list page and detail page have different public behavioral
boundaries. Fewer files would mix those responsibilities; extra hook/form/guard
files would duplicate the allocated cases without current need. No generic helper,
fixture/setup file, new directory, additional backend test path or tooling package
is approved by this inventory exception.

### Tools, deterministic isolation and permitted seams

Reuse existing **Vitest/jsdom**, React **act/createRoot**, existing app theme/layouts,
native DOM events and existing TypeScript configuration; use per-file jsdom
annotation when DOM is required. Keep manifest/lockfile/scripts/Node baseline
unchanged. React Router tests consume the exact dependency already technically
selected by CT16 only after separate installation/file authority; no data/framework
router, new renderer, testing-library, request mock server or E2E runner is added.

- Use explicit synthetic CT01/CT21-conforming inputs and deterministic fixture
  timestamps/UUIDs. A fabricated JWT payload used for UI expiry scheduling cannot
  prove signature/account validation or authenticate a real backend. Never use
  production/lecturer credentials, persist real secrets or print tokens/passwords.
- Use controlled promises and fake system time/timers where relevant; test just
  before, at and after the approved expiry. Do not wait real time, use random
  sleeps, change production expiry, or introduce a production Clock/CT39 API.
- Each test owns fresh provider state, DOM root, request identifiers, promise and
  AbortController state, fetch spy and history fixture. Restore URL/history,
  mocks/globals/environment/timers/listeners and module callback subscriptions;
  unmount inside act and settle or cancel owned work even on failure. No late
  completion may contaminate another test. Do not run shared-global DOM/history
  cases concurrently in one environment.
- Provider-global 401 callbacks must be unset on cleanup; abort alone is not a
  generation check. Verify public/stale/cancelled requests cannot clear another
  session or publish private state after logout.
- Assert observable requests, UI, navigation and denied effects; do not duplicate
  implementation internals or freeze incidental export signatures/layout snapshots.
  DOM tests cannot assert real browser navigation/TLS/network guarantees.

Future execution uses existing npm test from frontend/ with the approved file
filters; no command is executed by this documentation task. At the 24 October contract-selection baseline, CI built/typechecked frontend
without npm test; the later FE03 implementation added npm test to CI (see below). No new CI job, coverage percentage,
pass count, browser installation or success result is invented here.

### Existing Interim backend and independent evidence contracts

No further backend test-file approval is required for this selected Minimum:
ADR002 CT14.interim already places AuthServiceTest/JwtTokenProviderTest and
AuthorizationIntegrationTest, the two bounded Course additions and the two local
mastery tests. Keep actual module ownership and the existing singleton
AbstractIntegrationTest PostgreSQL lifecycle, test-profile scheduler=false and
Surefire/Failsafe selection. Dynamic test datasource inputs stay disposable;
production privilege configuration is not copied into the shared test harness.

For those consumed Interim tests, explicitly approve the narrow isolation detail:
rollback only work that actually joins the test transaction; force flush/commit
where a constraint/commit is claimed; record owned fixture IDs for separate
transactions/HTTP/concurrent work, await completion, then cleanup in fresh
committed FK-safe transactions even on failure. If deterministic cleanup is not
available, stop execution; no truncation/FK disabling/Flyway reset/container reuse.
Generate ephemeral consumed JWT test secrets; retain exact CT01 claims/lifetime
and current-account checks. No other Final fixture/configuration/clock selection.
This refines only existing CT14.interim isolation, not the full #87 proposal.

| Evidence layer | Required separate execution; never replaced by these six files |
| --- | --- |
| Configured backend security / QA01 | Actual configured security chain and approved operations/roles, account lock/state, password storage and PostgreSQL uniqueness; no fake security-probe endpoint |
| Persistence / QA02 | Real PostgreSQL/Flyway queries, publication/count/order/hidden cases, mapped data and transactional isolation |
| Browser integration / QA07 | Actual browser → approved Auth/Course REST → PostgreSQL, English/responsive interaction, session/reload/race behavior; labels manual observations and automation separately |
| External deployment / DP03 | Approved real HTTPS origin reachable outside developer network, correct proxy/deep links/private infrastructure and usable secure lecturer handoff |
| Local mastery / CT36, QA14 | Independently checked exact oracles and reproduction of merged AD09; not self-authored expectations, DOM results or cross-module integration claims |

Existing independent manual browser evidence mode remains sufficient for Interim;
mandatory Final Playwright obligations remain. No empty e2e scaffold supplies a
runner command. Required tests for a yet-unapproved protected operation await its
own binding; anonymous catalogue checks alone cannot prove authorization.

### Readiness, exclusions and protection

**CT14_INTERIM_TECHNICAL_SCOPE_COMPLETE** means the existing Interim contract plus
this exact frontend extension and consumed isolation detail covers the selected
Minimum's testing decisions. It does not certify executed coverage or approve
all CT14, CT19/CT34/CT35, Final evaluation or deployment. No source/test/dependency
is created or executed, and no implementation is authorized.

Current #98/#101 have no corresponding automated behavior suites; that is missing
implementation/evidence, not a reason to weaken CT01/CT16. Their scope discrepancies
must be remediated separately; CT22 remains excluded. Every new determination
stays LEADER_APPROVED, with #102's dependency explicit.
The sole-Leader-CODEOWNER PR-authorship conflict, eligible independent human
review, last-push approval, checks and exact-revision integration remain unresolved;
non-owner review or another contributor's push alone cannot substitute. Issue #27
checkboxes/whole-Issue completion remain unchanged.

## Enrollment unit-test placement amendment — 29 October 2026

During PR #114 review/remediation, the Project Leader explicitly authorized
retaining the existing relocation and synchronizing documentation. The canonical
file is now `backend/src/test/java/com/codemastery/modules/course/application/service/EnrollmentServiceTest.java`,
matching its existing `com.codemastery.modules.course.application.service` package.
[ADR002](002-interim-delegated-contracts.md#ct14interim--delegated_approved)
records the exact authority and bounded location supersession. Existing test
contents/responsibilities, package-private access and Course CODEOWNERS remain
unchanged. This is placement approval, not approval of new CT22 behavior or an
executed test result; only one canonical test class is retained.

## CT14 consolidation and bounded Final approvals — 25 October 2026

### Authority, predecessor and canonical scope

**CT14-FINAL-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED.** Under the Leader's explicit
**“CodeMastery — Consolidate Contract Approval PRs and Complete Eligible Final
Technical Approvals”**, supplied 25 October 2026 (ICT), Codex acts as delegated
technical decision-maker and **approves F1/F2 below only**. This does not authorize
test creation/execution, workflow edits or implementation.

Fresh main is **0b2967226fcab946e0145160b1a18e21c30613d8**. Canonical
[PR #106](https://github.com/chi-thanh-nguyen/codemastery/pull/106) preserves its
original **39673f162afe5749eb21e1831c183834c9473d0a** testing record and exact
six-path repository-structure exception. Existing FE01 D1–D4, backend decisions,
CT14-INTERIM-FE03-FE07-2026-10-24-r1 and CT14_INTERIM_TECHNICAL_SCOPE_COMPLETE
remain intact. No new path or repository-structure exception is needed for F1/F2.
The CT16 dependency is canonical #102 after consolidation, retaining original
802ee19/5bf70b4 provenance; its pending approval is not effective on main.

### F1 — approved Course access regression specification for Final consumers

**Checkpoint CT14.final-course-access-regression: APPROVE** the test allocation
below, derived from ADR001 §12's approved CT03-owned predicates and failure order.
It extends coverage beyond the Interim public catalogue without approving a
Course mutation, Assessment/Interaction operation, CT40 projection or complete U07.
Existing case/test grants are E, not approved again; F1 newly approves the Final
regression allocation/evidence boundary only. These are already approved test
locations, not new inventory or permission to edit them. Current #96 at **9c6238c39b5a96bf41ece29f4716c1901feac22e** demonstrates
feasible boundaries, not authority or retrospective approval of its implementation.

| Exact repository-relative path | Layer, responsibility, owner and acceptance |
| --- | --- |
| backend/src/test/java/com/codemastery/modules/course/application/service/CourseServiceTest.java | Unit; Course @TamiaoNguyen and Leader CODEOWNERS. Cover all five public/two package-private approved assertions in their owning package context. The path matches the declared `com.codemastery.modules.course.application.service` package under the [Leader-authorized 26 October placement amendment](002-interim-delegated-contracts.md#ct14interim--delegated_approved); the former directory/package mismatch allowance is superseded for this file. Trusted-identity seams are labelled doubles, never security integration. |
| backend/src/test/java/com/codemastery/modules/course/CourseRepositoryImplTest.java | Unit adapter; same Course/Leader ownership. Check parameter/fact mapping and failure propagation at the existing private Course boundary; mocks cannot establish SQL, isolation or coherent PostgreSQL behavior. No new public repository interface is authorized. |
| backend/src/test/java/com/codemastery/integration/CourseCatalogueIntegrationTest.java | Real PostgreSQL/Flyway; the earlier bounded addition already permits repository/access/pagination coverage. Course is responsible and Leader coordinates integration review under ADR002; this exact file currently has **no matching CODEOWNERS rule**, which is not silently changed or reported as an assigned CODEOWNER. Preserve catalogue cases and add only distinct coherent-read/ancestry/publication/membership evidence; no duplicated mock assertions or fictitious REST endpoint. |

Required matrix: Learner ACTIVE/COMPLETED membership versus LEFT/absent;
Instructor own/other Course including approved hidden owner preview; no implicit
Administrator inheritance; Lesson/Chapter/Course and Material ancestry; unavailable
versus disclosed-denied resources with exact CT03 401/403/404 precedence; single-
Lesson read concealment; trusted-identity infrastructure failure propagated safely;
no hard block based solely on mastery/prerequisite absence. Enrolment eligibility
creates no row and does not decide repeat/leave/re-enrolment policy.

For coherence claims, exercise the actual PostgreSQL adapter and demonstrate that
the returned Course-owned facts correspond to a coherent permitted read context;
where interleaving is tested use controlled transaction barriers and joined worker
completion, not sleeps. Do not select a new lock/isolation/propagation policy or
claim whole-operation linearizability. Keep snapshots internal to Course. Use the
approved singleton, explicit owned fixture IDs and committed FK-safe cleanup for
non-rollback work. Test actual database outcomes, not only invocation counts.

No cross-module consumer reaches Course entities/repositories. Actual production
identity binding still needs the implemented approved Auth facade; #96's fail-closed
placeholder is not authentication. Full security-chain verification remains in
AuthorizationIntegrationTest and real selected operations; real consumer E2E/atomic
work waits for its owning contract. No new data fields, seeds, schema, permissions,
threshold or result is selected by this test specification.

Alternatives: a new access suite duplicates an already approved service location;
putting these assertions in enrolment/progress tests would imply unapproved mutation
semantics. Existing scoped files preserve layering and require no new dependency.
CT03 owner/consumer and Auth reviews accompany Leader/test review. All test edits,
actual execution, target-service coverage and QA acceptance remain separate tasks.

### F2 — existing-tool CI regression and exact-head evidence contract

**Checkpoint CT14.final-ci-regression: APPROVE** future execution of the already
selected backend/frontend local regressions in existing CI jobs after separate
workflow/file authorization. Backend retains Maven Wrapper **./mvnw verify** from
backend/ with the current JUnit/Mockito, Surefire/Failsafe and PostgreSQL harness;
claiming persistence coverage requires Docker and actual database cases, not
skipITs. Frontend uses existing **npm ci**, **npm test**, **npm run build** from
frontend/. npm test is the existing Vitest script; this is not selection of CT34's
Playwright runner, a new script/library or optional browser-harness dependencies.

This approves adding the existing frontend test execution to its existing job;
current ci.yml still performs install/build only and is unchanged by this task.
Preserve Backend/Frontend/CodeQL required contexts and security protections. Do
not make a skipped, empty, failed or wrong-head suite green by ignoring its exit
status. Record the resolved implementation head and actual checked-out revision;
PR merge-ref runs must identify both rather than mislabel a different commit.

Evidence includes invoked commands/environment, named cases and failures/skips,
Surefire/Failsafe XML, relevant target-service JaCoCo reports where applicable,
frontend Vitest output and run URL. Existing Maven report locations and Action
logs suffice; no new tracked report file/helper, artifact service, numeric coverage
threshold or retention commitment. Reports separate mocked unit, DOM, actual PG,
configured security, browser/E2E and external checks. Unit/build success cannot
certify an unexercised target. Reruns after changed heads need new evidence.

Alternatives: build-only frontend CI misses the already implemented/approved
regressions; another runner duplicates the selected toolchain. Select existing
jobs/tools with honest layer-specific evidence. Test owners maintain their cases;
workflow implementation remains Leader-owned. No CI job or test is executed locally
by this documentation task; automatic platform checks are reported separately.

### Entire retained Final decision inventory

| Subject | Classification | Exact remaining prerequisite or disposition |
| --- | --- | --- |
| Approved Interim Auth/catalogue/mastery, FE01 and six frontend paths/tools/isolation | E — ALREADY APPROVED | Preserve their exact scopes; no duplicate approval or promotion of prototype oracles into Final Adaptive policy |
| CT03-owned access regression and existing-tool CI execution/evidence | A — READY FOR DELEGATED TECHNICAL APPROVAL | F1/F2 approved above; no new paths, production operations or runner |
| Enrolment/progress/resume tests | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT22 transitions, errors/concurrency and actual interfaces/oracles; existing EnrollmentServiceTest/LessonProgressServiceTest names supply no behavior |
| Assessment attempts/publication, graph, production mastery/settings/recommendation | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT04/CT23/CT05/CT06/CT07/CT24/CT40 approved policies, callables and expected results |
| Submitted-quiz/atomic mastery-progress and failure/replay tests | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT08/CT22 transaction/event/duplicate semantics and real producers; existing AdaptiveLearningFlowIntegrationTest/MasteryProgressTransactionIntegrationTest are not speculative authority |
| Other frontend feature test paths and API contract scenarios | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | Owning feature request/response/access contracts and exact inventory review; do not duplicate the approved six suites |
| Storage-specific harness/configuration and recovery testing | B — REQUIRES ADDITIONAL TECHNICAL EVIDENCE | CT09 transport/storage semantics, qualified storage build/configuration and safe fixture isolation; no new MinIO testcontainer approved |
| Playwright runner/fixtures and particular E2E journeys | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT34 runner/configuration, CT19/CT35 cases and effective feature interfaces; mandatory Final E2E still required, not waived or auto-assigned to both empty suites |
| P1/P2/P3 profiles, routing/learning metrics and independent evaluation | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT36.final, CT06/CT07/CT24 rules and reviewed baseline/oracles; preserve the separately approved evaluation target without turning it into a mastery threshold |
| Performance/load/reliability numeric acceptance | B — REQUIRES ADDITIONAL TECHNICAL EVIDENCE | Actual workload, deployed capacity, feature timing/consistency obligations and measured baseline before choosing justified limits; no invented percentage/latency/concurrency |
| Access to real environment/accounts and material risk exception | C — LEADER-RESERVED DECISION | Actual access/custody/exposure grants; ordinary test placement is not personal Leader risk authority |

**CT14_FINAL_TECHNICAL_SCOPE_PARTIALLY_APPROVED.** The current Final test-contract
scope gains only F1/F2; independent assessment of every remaining subject does not
turn missing APIs/oracles/runner authority into an approval. Mandatory Final tests,
security, integrated advanced demonstration, evaluation and reproducibility remain.
No whole #87 proposal, other testing contract or Issue is approved by this record.

Evidence sources are ADR001 §12, ADR002 CT14, current #96 diff, exact approved test
inventory, backend pom.xml/AbstractIntegrationTest, frontend package/FE01 examples
and ci.yml. Actual code/results support feasibility only. No implementation, test
run, deployment, review submission or merge is authorized. Required eligible
CODEOWNER/last-push review, exact-head checks, resolved threads and protected
integration remain mandatory; sole-Leader documentation ownership cannot be
self-approved or satisfied by an unrelated non-owner review/push alone.

## CT14 Profile and Auth UI verification extension — 25 October 2026

### Authority, revision and behavioral dependency

**CT14-PROFILE-AUTH-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED.** Under the Leader's explicit
**“CodeMastery — Complete Additional CT16, CT17 and CT14 Technical Approvals in
Existing PRs”**, supplied 25 October 2026 (ICT), Codex acts as delegated technical
decision-maker and **approves the specification below only**. Test creation/run,
application/workflow/tooling changes and QA acceptance are not authorized.

Inspected main is
[e2128919fe0d47c0f24989166343e1d5ecf50483](https://github.com/chi-thanh-nguyen/codemastery/commit/e2128919fe0d47c0f24989166343e1d5ecf50483);
[PR #106](https://github.com/chi-thanh-nguyen/codemastery/pull/106) starts at
a35059cd254db7a087b97a069028eefe71479b26. Its @TamiaoNguyen APPROVED review
covers that old head, not the new extension. Preserve active re-review rules.
CT14-INTERIM-FE03-FE07-2026-10-24-r1, its six-path inventory exception, existing
FE01/backend grants and CT14-FINAL-2026-10-25-r1 F1/F2 are unchanged.

The exact producer contract is **CT16-PROFILE-2026-10-25-r1**, checkpoints
profile-routing/profile-data/profile-lifecycle in canonical
[PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102), plus existing
CT16 HTTP/Auth/F2 and ADR001 §11/ADR002 CT01/CT18/CT38. These pending decisions
must validly integrate before dependent implementation. Main's UserResponse and
OpenAPI PublicUser/LoginResponse agree on id/displayName/role; a real login HTTP
producer and frontend implementation are still missing. Synthetic provider/HTTP
results below are labelled doubles, never proof of authentication/security.

### V1 — Profile allocation without new inventory

**Checkpoint CT14.profile-verification: APPROVE** cases in exactly the following
two already approved suites. The other four suites retain their existing cases.

| Existing approved path | Layer and nonduplicated responsibility |
| --- | --- |
| frontend/src/app/providers/AuthProvider.test.tsx | Real provider/useAuth with controlled approved login transport and session observation: atomically install the three-field snapshot; invalid response cannot install partial state; registration never authenticates; failed replacement preserves valid A; successful B removes A; same-UUID replacement still invalidates A callbacks; logout-before-login completion, exact expiry/resume and current/stale/public 401 rules; private-state/storage/log leakage and StrictMode listener cleanup. |
| frontend/src/routes/index.test.tsx | Mount the real existing ProfilePage with the real declarative route/guard/provider composition. Cover signed-in access for all three roles and navigation visibility; anonymous /profile redirect without even transient personal rendering; no external/query/history-payload return target; one-use memory-only /profile return, cleared on explicit logout without automatic re-arming; root fallback; deep-link entry, reload simulation, back/forward and unknown-route behavior; logout/expiry removes active Profile; session replacement never displays A in B; exact fields/English labels/plain-text hostile displayName; leaving/unmounting Profile cleans owned work but preserves a valid provider session. Assert no Profile lookup/API call, edit controls or invented fields/permissions. |

Observe requests through the existing transport/fetch seam; only explicit approved
login/register or unrelated approved reads initiated by the scenario are allowed.
Profile entry/render/resume must issue **zero additional data requests**, including
/api/profile, /api/users/me or a user-directory request. Never render actual token
or fixtures' email/secret sentinel values. Test current state and intermediate
commits/publications, not only the eventual redirect screen after effects settle.
Use controlled promises/fake time rather than sleeps for stale/race boundaries.
Reload simulation creates a fresh provider at /profile; it cannot establish real
HTTP deep-link delivery. Simulated popstate/history transitions cannot establish
browser bfcache behavior. Those remain V2/QA07 browser obligations.

**No ProfilePage.test.tsx is selected.** Profile is a three-field session projection;
its meaningful behavior is guard/provider composition, already exercised with the
real page in routes/index.test.tsx. A third suite would duplicate those boundaries.
The canonical component location is features/auth/pages/ProfilePage.tsx; this fact
does not approve a new test sibling. No repository-structure exception, helper,
fixture/setup file, dependency, runner or directory is needed.

### V2 — Auth UI regression and evidence boundary

**Checkpoint CT14.auth-ui-regression: APPROVE** the following explicit regression
allocation. Existing password/session cases remain previously approved; this
extension adds observable UI integration/accessible-state/focus obligations and
Profile composition without duplicating the earlier generic HTTP matrix.

In **AuthProvider.test.tsx**, mount the existing LoginPage, RegisterForm and
RegisterPage with the real AuthProvider; the route suite owns navigation/focus-on-route cases:

- Registration: 14 versus 15 Unicode code points; supplementary-plane characters
  count once, combining sequences count by code point, not grapheme/UTF-16 length.
  Independently constructed 71/72/73 UTF-8-byte cases also satisfy the minimum
  point count, so each boundary has an unambiguous oracle. Display name is trimmed
  first, nonblank, at most 100 points and has no control characters; cover 100/101
  after trimming. Do not silently truncate/normalize passwords or reuse JS length
  or HTML minlength/maxlength as the authoritative Unicode predicate.
- Exact password preservation: leading/trailing spaces and canonically equivalent
  but byte-distinct strings reach the request unchanged. Email uses the existing
  canonical ASCII contract. Login does not apply registration complexity rules:
  syntactically valid login requests with unsuitable credentials take the approved
  generic failure path; over-72-byte candidates are not truncated or assigned a
  fabricated client registration error. Backend costly/dummy BCrypt remains backend
  evidence, never a DOM assertion.
- Controlled pending/success/400/401/409/network/5xx results exercise applicable
  login versus registration outcomes, loading/status/error rendering, safe known
  field associations/general fallback, no registration auto-login and no hidden
  automatic mutation retry. A public login failure cannot erase valid Profile A.
- Assert semantic names, labels, role/status/error associations, focusable controls
  and intended programmatic invalid-field/error-summary focus. No raw problem HTML,
  rejected password, token, sensitive diagnostic or unapproved account field may
  appear in DOM/log/storage. Synthetic keyboard events exercise explicit handlers;
  jsdom does not simulate actual Tab traversal, default browser actions, assistive
  announcements or visual focus visibility.
- Reuse the controlled logout/expiry/replacement/late-login cases from V1/earlier
  CT14; each responsibility has one owning case rather than duplicated fixtures.
  In routes/index.test.tsx verify intended heading focus after approved navigation
  and no focus theft by ordinary delayed updates. DOM focus assertions establish
  wiring only, not correct focus behavior in a real browser.

Reuse the exact approved Vitest/jsdom/React act/createRoot toolchain, per-file DOM
environment, current scripts and six-path isolation rules. Each scenario owns
fresh provider/DOM/history, fetch/promise/abort state, fake time and listeners;
unmount/settle or cancel owned work and restore spies/globals/storage/history even
on failure. StrictMode double setup/cleanup leaves no duplicate subscriptions,
late updates or cross-test state. No concurrent shared-global DOM scenarios.
A route remount with the same live provider differs from a fresh-document reload.

**QA07 independent browser allocation:** verify actual keyboard Tab/Shift+Tab and
activation, visible focus, route/error/dialog focus, announced pending/error states,
English labels and desktop/mobile layout with real viewport/zoom. Record actual
browser/viewport/zoom and observations; reuse FE01's approved responsive design,
not a new numerical breakpoint or conformance claim. Check direct /profile load,
refresh/back/forward/pageshow, no stale personal content, and the absence of Profile
requests in real browser traffic. Inspect only redacted storage/log/network evidence;
do not publish credentials/tokens. Nginx/TLS/deep-link serving, browser-to-real-REST/
PostgreSQL, configured backend authorization and lecturer access require actual
producers/environment and separate evidence. No jsdom/CI result substitutes for
them. Preserve existing Interim manual browser mode and Final Playwright obligations;
no runner configuration, new E2E path or WCAG certification is selected.

### Owners, acceptance and retained gates

Frontend @heizseung and Leader remain the two suites' actual CODEOWNERS; Auth
@duyduyit reviews DTO/credential/session expectations, QA07 @heizseung conducts
independent browser verification under its existing responsibility, and Leader
coordinates evidence review. This is responsibility allocation, not a fabricated
independent person/result. Test authorship and independent verification must be
identified separately in actual evidence.

Accept the specification only with traceability from V1/V2 to the exact CT16
Profile revision, CT01 validation/session and CT16 F2; no contradictory expected
permissions, private fields, endpoint or refresh/revocation behavior. Record actual
head/commands/named cases/failures/skips and distinguish mocks/DOM/browser/security/
PostgreSQL. The six-file inventory is unchanged. Missing implementation/execution
is not a failing executed test and is not acceptance. CT20.I remains unchanged:
Profile is additional capability, not a new Interim completion prerequisite.

**Additional bounded Profile/Auth test specification: technically approved;
LEADER_APPROVED.** Whole CT14/Final remains partially
approved. CT16/CT01 integration, separately authorized implementation, actual
producers, current-head checks, eligible independent CODEOWNER/last-push review
and real QA evidence remain required. No unrelated Final testing contract is
expanded and no tests are created or run by this decision record.

Tool evidence: [jsdom unimplemented navigation/layout](https://github.com/jsdom/jsdom#unimplemented-parts-of-the-web-platform)
confirms why DOM results cannot replace independent real-browser evidence.



## SD01–SD03 Final dataset completion and author self-audit — 28 November 2026

Scope: SD01 #59, SD02 #60 and SD03 #190 in PR #310, under the Project Leader's
“Comprehensive Implementation Completion and Remediation Audit — PR #310”
instruction, which authorizes completing SD01–SD03 in full and delegates bounded
technical decisions. Implemented and audited with AI assistance (Claude Code). This
is an author self-audit, not independent CODEOWNER review, QA13 acceptance or Issue
closure. Incoming PR HEAD `f2e8ede` (contributor commit kept unchanged), based on
`main` `e76b375`, which was still current; no integration was needed.

**Effective contracts.** `CT15-F-ADMIN-ACCOUNT-2026-11-15-r1` (ADR013 §3),
`CT15-F-ADAPTIVE-2026-11-15-r1` completed by r2 (ADR013 §§4.1–4.2, §16.1), ADR002
CT15.I-data and `CT15-SD-2026-10-30-r3` (T1–T3, M1, M2, V1) for `interim-v1`, ADR005
§6.2 (policy schema), ADR010 §§4, 11 (CT09 authorization and REST), CT36.F-scenarios
(ADR013 §5) as the rule-level oracle, and CT01 hashing (`$2b$`, cost 14).


### Delegated decision `SD-F-DATASET-SELECTOR-2026-11-28-r1`

`01` and `02` take one optional input, `seed_dataset` /
`CODEMASTERY_SEED_DATASET`. Unset or `interim-v1`: exactly the ADR002 inputs and
rows, unchanged. `final-v1`: additionally the four hashes
(`CODEMASTERY_SEED_ADMIN_PASSWORD_HASH`, `..._P1_...`, `..._P2_...`, `..._P3_...`)
and the three policy inputs are required. Any other value is rejected, and so is any
`final-v1` input supplied without the selector, so a forgotten selector cannot
silently load only `interim-v1`. `final-v1` also rejects a hash reused for two
accounts (ADR013 §3: a distinct password per account). The selection is a literal
comparison before the transaction; it reads no table and takes no lock, and the
T1 guard order (READ COMMITTED, guard, locks, writes) is unchanged.

Alternatives: always requiring the Final inputs (IN-01, breaks ADR002 T2); inferring
the dataset from which inputs are present (a forgotten input silently loads
`interim-v1`); separate Final files (ADR013 places the rows in the existing files and
excludes new loaders). Authority: the Leader's delegation for SD01/SD02 inputs; it
changes no schema, API, ADR or application behavior. `03` and `05` are
`final-v1`-only and unchanged except `05`'s message naming the SD01 selector.


## UI/UX r1 implementation verification — 6 November 2026

### Authority and scope

On 6 November 2026 (Asia/Ho_Chi_Minh) the Project Leader/Owner instructed
“CodeMastery — Complete Frontend Redesign & Implementation” and then
“CodeMastery — Finalize UI/UX Implementation, Verification & Local Commit”. The
second instruction approves, for this UI/UX task only: documentation and
repository-structure synchronization, the `frontend/src/app/preview/` structure,
frontend component/test/fixture changes, removal of verified-obsolete assets,
replacement of the browser harness, Playwright configuration and E2E
infrastructure with justified dependencies, and local commits. It excludes changes
to API endpoints or contracts, backend logic, schema, JWT/session policy, security
or authorization rules, deferred contracts, and any push, PR, merge, release or
deployment. The design source is the local, untracked root `DESIGN.md`, revision
`DESIGN-2026-11-06-r1`. These approvals are prospective from that date; no earlier
approval is implied.

### Decisions applied under that authority

| ID | Decision | Rationale |
| --- | --- | --- |
| UX-R1-T1 | `@playwright/test` 1.63.0 and `@types/node` 22.20.5 as `e2e/` dev dependencies, with a regenerated `e2e/package-lock.json` | One Playwright for E2E and the harness; 1.63.0 matches the browser builds already used by earlier recorded runs (Chromium 153.0.8010.12); `npm audit`: 0 vulnerabilities. No frontend or backend dependency changed. |
| UX-R1-T2 | Disposable local stack in Playwright global setup, deterministic `fixtures/catalogue-fixture.sql`, Instructor created through the API and promoted only in the disposable database | Reruns never depend on a developer database; generated secrets stay out of argv, logs and the repository. |
| UX-R1-T3 | `presentation.browser.cjs` rewritten for the new UI; FE01-only modes retired | The FE01 preview it targeted no longer exists. |
| UX-R1-T4 | `plus-jakarta-sans-latin-wght.woff2` and `public/plus-jakarta-sans-OFL.txt` deleted | No source, test, script or workflow referenced them after the switch to Figtree. Sample-material PDFs that embed Plus Jakarta Sans are unrelated and unchanged. |
| UX-R1-T5 | Design deviations closed in code: My courses tile overflow menu (Leave course / Re-enroll, reusing the approved CT22.membership calls); full-screen confirmation sheet below 600 px; 1.2 s skeleton shimmer, static with reduced motion; Mastery Map nodes 220 × 72 px with a fit-when-readable initial viewport (0.85 floor, a preselected node pulled into view at no less than 0.75); preview navigation per role as specified | Bring the implementation to the specification rather than amend it. |
| UX-R1-T6 | Keyboard focus ring restored on every MUI `ButtonBase` (the global ring lost to ButtonBase's `outline: 0`), with the light ring on the ink header, drawer footer and quiz header | Found by the new harness: contained buttons had no visible focus indicator. |


## Batch 1 bounded verification allocation — 8 November 2026

> **Current amendment:** [CT14-B1-COVERAGE-2026-11-08-r2](005-batch-01-contract-approvals.md#13-focused-f1f4-amendments--8-november-2026) preserves the locations below but replaces the original whole-Course B1-O10 with lifecycle refusal/no-reclassification checks and adds B1-O12–O16. The earlier wording below is retained as r1 history.

**CT14-B1-COVERAGE-2026-11-08-r1 — DELEGATED_APPROVED**, under the Leader's
“Batch 1 Complete Contract Approval & Integration Preparation” instruction;
Codex independently approves this allocation in [ADR005 §9](005-batch-01-contract-approvals.md#9-amendments-prerequisites-and-compatibility).
Only these Batch 1 obligations are added to the existing inventory, relative to
`backend/src/test/java/com/codemastery/`:

| Existing location | Required contract coverage |
|---|---|
| `modules/adaptive/skillgraph/SkillGraphTest.java` | B1-O01/O02/O11: representation/graph, invalid references, cycle/self/duplicate behavior, mapping consumption and deletion outcomes using explicit fixtures/doubles. |
| `modules/adaptive/mastery/AdaptiveSettingsServiceTest.java` | B1-O05/O08/O09/O10: closed policy validation, coverage completeness, readiness, disabled-mode and settings-change orchestration with conforming producer doubles. |
| `modules/adaptive/mastery/MasteryCalculatorTest.java`, `MasteryStateClassifierTest.java` | B1-O06: unchanged pure CT24 arithmetic, symbolic thresholds/equality/invalid/max-int oracles; CT36 independent review remains separate. |
| `integration/AdaptiveLearningFlowIntegrationTest.java` | B1-O01/O03/O04/O05/O07/O08/O11: real Course/Adaptive/Assessment providers, authenticated scopes, PostgreSQL concurrent graph writes and coverage/publication races, FK and rollback evidence. Use independent transactions and barriers, not sleeps or mocks. |
| `integration/MasteryProgressTransactionIntegrationTest.java` | B1-O07/O09/O10: actual evidence ordering/replay, policy reclassification and mastery/progress all-or-nothing behavior after CT08/CT22 execution contracts and providers exist. |

Do not mistake allocated tests for implemented tests or runtime success. All paths
already exist; no new suite, framework, fixture lifecycle, runner or whole Final
CT14.coverage/E2E approval is granted. Preserve shared Testcontainers/Flyway lifecycle,
synthetic identities and explicit cleanup/isolation. Real concurrency assertions
must examine committed state after success/failure and prove guard participation;
unit doubles cannot establish the PostgreSQL guarantees. The normative expected
results are [ADR005 B1-O01–O11](005-batch-01-contract-approvals.md#82-required-oracles-specification-not-executed-tests).
Application verification has not been executed by this documentation task.


### F1–F4 focused Batch 1 verification amendment

**CT14-B1-COVERAGE-2026-11-08-r2 — DELEGATED_APPROVED.** Authority, exact predecessor,
expected results and limits: [ADR005 §13](005-batch-01-contract-approvals.md#13-focused-f1f4-amendments--8-november-2026).
Use existing locations relative to `backend/src/test/java/com/codemastery/`:

| Existing suite | Amended acceptance obligations; not executed functionality |
|---|---|
| `modules/adaptive/mastery/AdaptiveSettingsServiceTest.java` | B1-O10/O12/O13: full conditional-write cases, two-tab disable protection, canonical/GCD tags, documented ABA, frozen thresholds for submitted or any mastery history, n-only/toggle/re-enable without replay, provider failure. |
| `integration/AdaptiveLearningFlowIntegrationTest.java` | B1-O12–O15 with real Spring/PostgreSQL: self-invocation, external entry, actual isolation/read-only checks, compatible joining, outer rollback/commit failure, stale preloaded JPA state and dirty queued flush, lock ordering and NOWAIT settings vs enrollment. Verify committed states, lock lifetime/release, independent Courses and bounded cancellation/deadlines. |
| `integration/MasteryProgressTransactionIntegrationTest.java` | B1-O13/O14 after CT08/CT22 approval: first submission/mastery-row creation versus threshold edit shares Course root; outer failure cannot commit callback/mastery/progress effects. No reversed lower-level lock ordering. |
| `modules/adaptive/evaluation/AdaptiveProfileScenarioTest.java` | B1-O16 required CT36 evaluation cases: one-question success/failure, alternation, one later failure replacing older larger success, unassessed preservation and same evidence with larger bank n. Outcomes follow current policy; no invented stability target, sample floor or Final dataset approval. |

Finite test budgets are explicit fixtures, not production configuration approval.
Record actual statement/transaction timeout/cancellation behavior and query plans
before implementation acceptance; NOWAIT alone does not bound all database work.
Controlled models or parsing checks in this docs PR do not prove a real Spring
proxy, PostgreSQL lock, HTTP precondition or browser implementation.

### N1 successful-PUT validator correction

[ADR005 §15](005-batch-01-contract-approvals.md#15-n1-http-validator-correction),
`CT06-ENABLEMENT-N1-2026-11-08-r1`, preserves CT14 r2's approval and existing suite
allocation while adding B1-O17/N1-01–N1-06. In
`modules/adaptive/mastery/AdaptiveSettingsServiceTest.java`, cover canonicalized
fractions and unchanged conditional-write results. In
`integration/AdaptiveLearningFlowIntegrationTest.java`, verify actual HTTP GET ETag,
successful PUT **absence** of ETag/Last-Modified for canonicalized and already-reduced
fractions/no-ops, no-store, subsequent canonical GET and stale If-Match rejection.
Use real participants for the intervening-writer schedule; no new test path is added.
Assert validator absence on the final HTTP response through applicable filters and
ingress, so a downstream layer cannot reintroduce ETag or Last-Modified after the controller.

The later FE18 verification must also prove body/tag pairing after PUT→GET, a writer
between those requests, and failed/cancelled/obsolete follow-up GET without PUT
replay or false rollback. A fresh GET can yield the same tag for unchanged state.
These are verification obligations, not implemented endpoint/browser tests or a new
CT14/CT18 prerequisite approval. Current documentation/model results are recorded
separately in ADR005 §15.


### R1/R2 conditional HTTP and no-content verification amendment

**CT14-B1-COVERAGE-2026-11-09-r3 — DELEGATED_APPROVED**, independently selected
by Codex under the Leader's explicit PR #228 review-correction instruction.
[ADR005 §16](005-batch-01-contract-approvals.md#16-r1r3-independent-review-corrections--9-november-2026)
preserves r2/N1's approval provenance, B1-O01–O17 and all paths/harness boundaries.
B1-O18/O19 are future implementation acceptance obligations, not executed features:

| Existing allocation | Exact added obligations |
|---|---|
| `modules/adaptive/mastery/AdaptiveSettingsServiceTest.java` | B1-O18a: combined If-Match/If-None-Match, strong vs weak comparisons, wildcard, nonmatching/empty lists, header grammar, missing mandatory header, early failure/no provider effects; no-op cannot bypass conditions. |
| `integration/AdaptiveLearningFlowIntegrationTest.java` | B1-O18b/c: both checks against one fresh locked snapshot, A→B writer with If-Match {A,B} and exclusion B/A, real HTTP/application/DB, normal error and date/range precedence, generic safe 412, no post-write framework reversal and preserved N1. B1-O19c: final HTTP/ingress no-content 204 framing/no Content-Length. Preserve all F3 real guard/rollback/lock-order/deadline oracles. |
| `frontend/src/shared/api/httpClient.test.ts` | B1-O19a/b: opt-in void 204 without JSON parsing/media requirement; exact success status; invalid option combinations before fetch; default JSON callers unchanged; typed overload positive/negative cases; valid/malformed error fallback, current-only 401 invalidation, abort/logout/expiry/replacement/supersession and no retries. Mock fetch through the real client; no feature-local substitute. |

Backend entries are relative to `backend/src/test/java/com/codemastery/`; frontend
entry is repository-relative and already in the approved six-file frontend inventory.
FE18 consumer/browser review must cover all five OpenAPI operation IDs, successful
mutation then failed/obsolete graph refresh, Course/session switch and uncertain
completion, using existing approved allocations when feature execution is authorized.
No new frontend test file, runner, browser route or Final coverage scope is approved.
Mock Fetch null-body assertions cannot prove wire framing. Settings GET body/tag
pairing, validator-free PUT, exact CT18 error envelope and CT36 small-sample scenarios
remain required. Concrete results for this documentation revision are recorded in
ADR005 §16 separately from these implementation obligations.


## ADR014 hybrid authentication verification — 16 November 2026

`CT14-SESSION-2026-11-16-r1` (**DELEGATED_APPROVED**,
[ADR014 §9](014-hybrid-refresh-session-authentication.md#9-ct14-session-2026-11-16-r1--verification-obligations))
replaces the earlier session expectations: E2E no longer expects zero cookies or a
signed-out reload. It expects exactly the HttpOnly refresh cookie, no token in Web
Storage or `document.cookie`, and restoration on reload. The landing page no longer
expects zero API requests. It expects exactly one bearer-less `POST /api/auth/refresh`
session check. The earlier records above keep their dated wording.

**Test locations (existing files only).**

| Area | Location | Coverage |
|---|---|---|
| Backend unit | `modules/auth/JwtTokenProviderTest` | required canonical `sid` claim (missing, mistyped, upper-case, list, null); revoked/expired/foreign session rejects a valid token without a business effect; refresh/logout never read a bearer and need a trusted Origin; cookie mode selection (`__Host-` for any HTTPS origin, `cm_refresh` only for pure HTTP loopback), exact Set-Cookie/clear strings, duplicate cookies unusable |
| Backend unit | `modules/auth/AuthServiceTest` | controller and security-slice wiring with the new collaborators |
| Backend integration (PostgreSQL) | `integration/AuthorizationIntegrationTest$RefreshSessions` | issuance, attributes, digest-only storage and `sid` binding; rotation; reuse within 30 s without revocation; replay after 30 s revoking the family and its access JWTs; six concurrent refreshes → exactly one 200; logout (also without or with unknown cookie); malformed/unknown/duplicate/expired-token/expired-session cookies; locked account; role change; login replacement and the 10-session cap; untrusted/`null` Origin, cross-site Fetch Metadata and navigation mode; credentialed CORS only on cookie paths |
| Backend integration | `AuthorizationIntegrationTest` (reset test) | a session-bound bearer issued before a password reset is rejected afterwards and its session is revoked (supersedes the ADR006 §9.4 residual assertion) |
| Backend integration | `CourseCatalogueIntegrationTest`, `EnrollmentIntegrationTest`, `SampleDataSeedIntegrationTest` | fixtures bind tokens to sessions and clean session rows; no behavior change |
| Frontend | `app/providers/AuthProvider.test.tsx` | restore (StrictMode, one request, nothing stored), refused restore, preview without restore, in-place renewal versus replacement, refused and transient renewal, late renewal after sign-out, sign-out with pending-sign-out retry, sign-in during restore, cross-tab messages, Web Lock use, wake-up restore, no mutation replay |
| Frontend | `shared/components/presentation.browser.cjs` (optional harness) | landing sends only the anonymous session check |
| Frontend | `shared/api/httpClient.test.ts`, `routes/index.test.tsx` | credentials only for the three cookie operations (keepalive for logout), 204 handling, refused refresh not invalidating; protected reload waits and then renders, refused restore redirects without the session-ended notice |
| E2E | `e2e/tests/learner-flow.spec.ts` | cookie attributes and no stored token; reload restoration; second tab adopts the session and follows sign-out; renewal before expiry (Playwright clock) with a private request afterwards; cross-site (`localhost` versus `127.0.0.1`) refresh/logout refused with 403 and the session survives; session-ended notice after a refused refresh; sign-out deletes the cookie; landing page sends only the anonymous session check |
| Ingress | `infrastructure/vm/tests/test-ingress-stub-backend.sh`, `test-ingress-real-backend.sh` | Cookie and Fetch Metadata only on the three exact locations; Set-Cookie pass-through; `;` rejection; real backend: issue, rotation, CSRF rejections, logout revocation through HTTPS |
| Privileges | `test-deploy-privilege-matrix-contract.sh`, `test-postgres-privilege-matrix-containment.sh`, `test-runtime-real-backend-privileges.sh` | r3 rows pinned to the record (27 relations); grants and denials on V001–V008; sign-in, rotation, logout and reset revocation under the runtime role |

The original author execution record is summarized, with its later review and
failure boundaries, in [the historical evidence catalogue](../testing.md#adr014-hybrid-authentication-verification--16-november-2026).
The verification obligations above remain the exact bounded allocation record.


## IN06 complete code scope and implementation-side audit — 27 November 2026

**Authority and provenance.** The Project Leader's explicit “Comprehensive IN06
Completion, Bounded Upstream Implementation, Technical Decision Reconciliation and
Post-Implementation Audit on Existing PR #303” instruction authorizes implementation,
small upstream provider additions, bounded technical/test-placement decisions,
main synchronization, task commits/push and PR title/body maintenance. OpenAI Codex
performed the additional implementation, integration, review and remediation; this
is author-side verification, not independent acceptance. The original verified Git
identity `tihh647-ui <tihh647@gmail.com>` is used for author and committer metadata
only, under the Leader's explicit task-specific arrangement. It is not evidence
that the original contributor personally implemented or approved the additions.
The authenticated GitHub account was checked as `chi-thanh-nguyen`; identity metadata
and authenticated account names do not prove legal identity.

**Baselines.** Incoming PR `a8eea307b274466b2b4f4cea9fdb80883e84d9d9`, main
`fe3160d535b33652587e14e2fc55ca267f6a5222`, merge-base
`daddc507f1bb109f66c988537c00cab7bc08f256`. Normal merge `3aab3f90` integrated
main without rewriting original commits. Concurrent remote merge `fe7e24eec078c49df686256e03f1c45c4b1f9d37`
was then preserved by normal merge `339fcf84`; its only tree difference from the local
integration was one blank line in this document. No existing worktree was changed.
The delivered immutable SHA and remote readback are recorded in PR #303.

No new product/API/module contract was selected. Bounded implementation decisions
under the task delegation are recorded as `IN06-IMPLEMENTATION-2026-11-27-r1`:

- Preserve ADR012 §12 by reading strict UTF-8 JSON through a deferred supplier after
  CT03 and path-target admission. Reject duplicate fields and trailing values; for
  a usable body-supplied parent, conceal/admit that parent before other body field
  rules. Framework `@RequestBody Map` could not preserve those stages.
- Use database `LIMIT/OFFSET` with a long offset and a separate snapshot count for
  question/queue pages; JPA's integer first-result API cannot represent every valid
  CT18 page. SQL fixes both timestamp and UUID tie ordering.
- CT32 mutations use MANDATORY propagation and reject read-only/explicit non-READ-COMMITTED
  callers, so Interaction cannot commit before Admin's required hide/audit transaction.
  Locked entities are refreshed to prevent pre-lock JPA identity-map state from reopening
  a terminal report. Course-root/lesson hiding and audit rows are IN21's caller obligations.
- Extend the existing BusinessRuleException with an optional code-owned field identifier
  for CT18 errors (`parentPostId`, `content`, `reason`); legacy constructors and response
  behavior remain unchanged. No new exception file/status, diagnostic disclosure or
  rejected value is introduced.
- `CT14-IN06-COMPLETION-PLACEMENT-2026-11-27-r1`: add
  `modules/interaction/application/service/DiscussionServiceTest.java`, extend the
  existing `CourseServiceTest` and `InteractionReportIntakeIntegrationTest` for focused
  provider/Q&A/CT32/PostgreSQL cases. The latter reuses the original PR's committed
  fixtures, real filter chain and shared AbstractIntegrationTest lifecycle. Existing
  InteractionAdminIntegrationTest remains intact and is rerun for audit transaction
  compatibility. This additive placement avoids restructuring existing suites.
- CT17-P6 r17 ships only the ADR012 §19.2 discussion/report ceiling rows with script,
  matrix-contract, containment and real-backend consumer probes; no deployed grant.
