# Testing

Use this guide to choose and run CodeMastery's tests, maintain their fixtures and
find required verification evidence. [Setup](setup.md) owns local environment
configuration; [deployment](deployment.md) owns operational qualification and
release procedures. [Testing decision records](decisions/testing-contracts.md)
preserve the bounded approvals originally recorded here. Exact feature oracles
remain in their effective ADRs and approved test sources.

Implementation facts were reviewed at
`490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`; dated execution records below retain their
own revisions.

## Test layers and evidence

| Layer | Entry point | Evidence boundary |
| --- | --- | --- |
| Backend unit | `backend/`: `./mvnw test` | Service/domain/mapper/adapter behavior. Mocks do not establish PostgreSQL, configured security or HTTP transport behavior. |
| Backend integration | `backend/`: `./mvnw verify` | Flyway, PostgreSQL persistence, transactions, selected security/MVC and real Tomcat/storage boundaries, according to the selected suite. Requires Docker. |
| Frontend unit/component | `frontend/`: `npm test` | Vitest/jsdom and controlled responses; no real layout, backend or assistive-technology output. |
| Optional browser harness | `frontend/`: `npm run test:browser` | Production/preview rendering and interaction with controlled HTTP responses; no real backend persistence. |
| E2E lifecycle regression | `e2e/`: `node --test fixtures/*.test.mjs` | Resource ownership/recovery using synthetic processes, Docker/Vite doubles and private registry state; no full product flow. |
| Browser E2E | `e2e/`: `npm test` | Actual browser → production frontend → REST → disposable PostgreSQL/MinIO for the implemented cases. |
| Infrastructure qualification | `infrastructure/vm/tests/`, MinIO and release suites | Named script/image/containment/ingress/recovery mechanisms on disposable resources; no automatic production acceptance. |

A required oracle, a test's existence, an executed pass, author verification,
independent review, QA acceptance and release/deployment qualification are separate
states. Use the exact implementation/test revision and environment for every
execution claim. A failed complete run remains failed when an isolated retry passes.
An empty scaffold or unselected case supplies no passing evidence.

## Backend tests

### Unit-test lifecycle

Use Java 25 LTS and the checked-in Maven Wrapper from `backend/`; no global Maven
installation is required. The wrapper pins Maven 3.9.16 and archive hashes in
[its properties](../backend/.mvn/wrapper/maven-wrapper.properties). The build uses
Spring Boot 4.1.1, Boot-managed JUnit Jupiter 6 and Mockito; do not override managed
versions to make a test pass. The approved Jupiter baseline supersedes only the
canonical architecture's earlier JUnit tool-version reference.

```bash
cd backend
./mvnw test
./mvnw -Dtest=CourseFixturesTest test
```

[Surefire](../backend/pom.xml) selects its standard unit-test names outside
`**/integration/**`; its discovery excludes `**/*$*`. Nested tests of a discovered
outer class remain JUnit cases. Unit tests compile the integration sources but do
not initialize the shared PostgreSQL base, so this lifecycle needs no Docker.

`CourseFixturesTest` verifies representations and builder/factory forwarding.
`SkillGraphTest.StructuralFixtures` verifies the FT02 fixtures and separately
consumes the immutable AD07 graph container. Neither fixture suite establishes
valid business defaults, seed loading, Course ancestry, a database round trip or
adaptive evaluation. Read domain and integration tests for those obligations.

<a id="backend-integration-suites"></a>

### Integration-test lifecycle

```bash
cd backend
./mvnw verify
./mvnw verify -DskipITs
```

`verify` includes unit tests, packaging, Failsafe integration tests and JaCoCo
reporting when execution data exists. `-DskipITs` skips integration execution while
still compiling its sources; it does not substitute for full verification.
Failsafe selects `**/integration/**/*IntegrationTest.java`. A conventional `*IT`
filename is not selected by this build. For a focused execution, use existing
`-Dtest` and `-Dit.test` selectors and confirm the actual reports contain the
intended cases; a successful command that selected no cases proves nothing.

[AbstractIntegrationTest](../backend/src/test/java/com/codemastery/integration/AbstractIntegrationTest.java)
manually starts one PostgreSQL Testcontainer per JVM before Spring creates the
datasource. It builds the hardened [PostgreSQL image](../infrastructure/postgres/Dockerfile)
under a unique per-JVM tag, uses dynamic URL/credentials and enables no persistent
reuse. Do not add per-class container callbacks that stop it while cached Spring
contexts still use it. Inherited `@DirtiesContext(AFTER_CLASS)` closes each concrete class's
Spring context and pool while the JVM container stays alive. This bounds retained
connections; `@DirtiesContext` does not delete fixtures. A different JVM gets a
fresh container; each test does not.
A Docker Engine able to build that Dockerfile is required; no host database,
Compose stack, fixed database port or real `.env` is required.

The base uses the `test` profile and a MOCK web environment. Flyway applies the
current V001–V009 migrations and Hibernate validates the schema. The
[test profile](../backend/src/test/resources/application-test.yml) disables the
general scheduler and supplies explicit disabled reminder (`false/1000/90/2`)
and quiz-auto-submit (`false/1000/2`) inputs, plus synthetic
password-recovery configuration; those values are test fixtures, not production
defaults. Consumers arrange ephemeral JWT values or isolated storage as needed.

Select a suite by the boundary it actually exercises:

| Suite | Principal responsibility |
| --- | --- |
| `AuthorizationIntegrationTest` | Configured security/MVC, authentication/session/recovery, role/resource admission, representation and no denied effects. |
| `CourseCatalogueIntegrationTest`, `EnrollmentIntegrationTest`, `repository/CourseRepositoryIntegrationTest` | Real Course queries/mappings, hidden-content filtering, progress/resume/authoring, root serialization and their distinct API/transaction boundaries. |
| `repository/AssessmentPersistenceIntegrationTest` | Question/quiz/assignment/attempt/answer persistence, runtime privileges, clock/lock races, finalized evidence and owned worker lifecycle. |
| `AdaptiveLearningFlowIntegrationTest`, `repository/AdaptivePersistenceIntegrationTest` | Course guard, conditional Settings/readiness/bounds, graph/mastery/history, placement, AD16 and real AD13 submitted-quiz atomicity, including nested suites. |
| `FileStorageIntegrationTest` | Actual pinned MinIO and PostgreSQL, real RANDOM_PORT Tomcat transport, material/submission admission, streaming, compensation and commit uncertainty. |
| `InteractionAdminIntegrationTest`, `InteractionReportIntakeIntegrationTest`, Interaction/Notification/Audit repository suites | Q&A/report/notification/audit persistence, real Admin Course/report orchestration, reminder admission/locks and the nested IN15 after-commit subscriptions. |
| `SampleDataSeedIntegrationTest` | Real psql/Flyway, independently owned scenario databases, dataset/attestation/credential guards, rule-level evaluation and actual protected PDF consumption. |
| `SharedRestInfrastructureIntegrationTest` | Real MVC dispatcher/advice with test-only routes; no PostgreSQL or Auth security chain. |

The shared base's MOCK setting does not describe every suite: FileStorage's
RANDOM_PORT override exercises a listening Tomcat. MockMvc, direct filter calls,
repository tests and real HTTP must be reported with their actual boundaries.

### JaCoCo

JaCoCo 0.8.15 attaches its agent during initialization and reports at `verify`.
The POM defines no coverage check goal or numerical threshold. A report goal or
successful build is not evidence that a feature's required paths were exercised.
Inspect Surefire/Failsafe XML and the relevant coverage report rather than carrying
forward historical test counts. Where nested XML suite headers undercount actual
cases, reconcile completed Maven totals with individual `testcase` elements,
failures/errors and skips; do not silently report an incompatible header sum.

## Test isolation

Use rollback only for synchronous work that actually joins the test transaction.
A rollback does not prove a committed result or undo HTTP/worker/independent
transactions. Force flush/commit when constraints or commit behavior are the oracle;
observe committed effects from an independent permitted connection.

Tests that commit or start workers own their fixture IDs, worker/executor/process
handles and cleanup. Join and qualify all work before deleting its records in
fresh committed FK-safe transactions, including failure paths. Cancellation,
`Future.isDone()`, a returned Java caller, a timeout or an apparently idle pool
alone does not establish remote completion or released transaction/session locks.
Retain fixtures and unresolved ownership when quiescence cannot be proved.
Never truncate shared tables, disable FKs, reset Flyway, depend on test order or
introduce parallel shared-database mutation without an approved isolation design.
`@DirtiesContext` does not clean a database or own the singleton's shutdown.

[IntegrationTestLifecycle](../backend/src/test/java/com/codemastery/integration/IntegrationTestLifecycle.java)
owns worker shutdown and isolation coordination without initializing PostgreSQL.
Its JUnit interceptor always runs `@AfterEach`, including after an earlier loss;
resource release precedes the mutation fence. `releaseResources` attempts every
independent release and aggregates diagnostics. `cleanupSharedPostgresql` checks
the fence before destructive database work. A bounded shutdown requests
interruption and proves termination against one monotonic deadline, preserving
the caller's interrupt; ordinary `ExecutorService.close()` can wait indefinitely.

The shared lifecycle's immutable CAS identity ledger retains every isolation-loss
cause while admission reports the first. Qualification may clear only the exact
known set of its own simulated failures after safe cleanup; a concurrent or
unattributed later loss must survive. Do not reset the guard to make later tests
run. Preserve the original failure and safe cleanup diagnostics.

Assessment direct AS08 worker owners register as soon as their executor exists;
managed AS18 owners register once through their enclosing run. Outer teardown
releases every owner before checking pooled backend PIDs, because one owner can
reuse another's PID. Only the common physical gate authorizes one atomic FK-safe
fixture deletion: workers, callbacks, transactions and relevant locks must all
settle. An observer's own transient transaction/relation lock is distinct from a
session advisory lock, which remains relevant even on a reused observer PID.

Role-switched storage leases reset their role durably only in autocommit mode.
An open transaction can undo `RESET ROLE` during close-time rollback; retire that
lease without committing. The current helper marks in-use entries through
Hikari's public `softEvictConnections`, settles by rollback and then closes the
still-attached proxy. Calling `evictConnection` first detached its connection and
raced Hikari 7.0.2 close/reset into the hosted NPE. Mark/rollback failure forces
physical retirement before proxy close; unsettled retirement fences later tests.
Keep original reset failures and suppressed cleanup causes, exact-once logical
lease return, and explicit physical-session oracles.

Storage fixtures use the Compose-pinned MinIO/mc, private buckets and a separate
bucket-scoped application identity. Bootstrap root credentials remain test-only.
Unknown creation/deletion acknowledgments do not establish ownership or authorize
adopting/deleting an existing bucket/user/policy. Track provisioning stages and
actual remote settlement; synthetic provider faults are not interoperability
proof. Keep suite-specific pools bounded and close private contexts. Flyway may
need a second connection during initialization: SH05's attempted maximum of one
failed before the corrected maximum of two qualified.

## Frontend validation

Use Node.js satisfying `^22.12.0 || ^24.0.0` and the committed npm lockfile:

```bash
cd frontend
npm ci
npm test
npm run build
```

The [manifest](../frontend/package.json) also offers `npm run typecheck`; `build`
already runs it before Vite. There is no lint script. Vitest/jsdom tests own
provider/DOM/history, controlled promises, fake time, request generations, spies,
environment/listeners and cancellation state. Unmount and settle/cancel owned
work, then restore globals even on failure. Avoid concurrent scenarios that share
DOM/history/global state. Assertions should exercise requests, visible states,
navigation and denied effects rather than freeze incidental implementation details.

### Browser harness and E2E suite

Install the pinned Playwright package and browsers from `e2e/`. `npm ci` does not
download browsers:

```bash
cd e2e
npm ci
npx playwright install chromium firefox webkit
```

The optional [browser harness](../frontend/src/shared/components/presentation.browser.cjs)
uses that installation. From `frontend/`:

```bash
npm run test:browser
npm run test:browser -- --engine all
npm run test:browser -- --url <running-frontend-url> --out <evidence-directory> --engine webkit
npm run test:browser -- --playwright <path-to-@playwright/test>
```

Without `--url`, it builds into a temporary directory with `VITE_API_BASE_URL=/api`,
starts a private Vite preview, checks its per-run readiness marker and removes the
owned build/preview. With `--url`, it makes no build and requires no marker.
Its `page.route` responses are doubles. Screenshots, accessibility snapshots and
`browser-report.json` establish only executed rows. `NOT EXERCISED` scenarios
remain distinct from passes; an engine launch failure is not a passing run.
Preserve the harness's documented WebKit `no-preference` emulation exception
without treating it as whole-engine coverage. Geometry, DOM semantics and sampled
contrast do not establish human screen-reader or full accessibility acceptance.

For the real suite, install frontend dependencies first, then from `e2e/`:

```bash
npm test
npm run test:chromium
npm test -- --grep "<title>"
node --test fixtures/*.test.mjs
python3 fixtures/lifecycle.py inspect
npm run stack:down
npm run report
```

The [configuration](../e2e/playwright.config.ts) defines desktop Chromium, Firefox
and WebKit plus Pixel 7 Chromium and iPhone 14 WebKit, with no retries. Defaults
are a per-run disposable backend/PostgreSQL/MinIO, exact built image IDs, a private
network, generated synthetic accounts/secrets and a production frontend build.
Tests cover implemented learner reading/progress/Q&A, Instructor authoring,
submission/grading, Admin Courses/Reports and FE10 quiz journeys in their specs. `adaptive-flow.spec.ts` remains empty.
Do not infer full CT19/CT35 or QA08 acceptance from the configured project matrix.

`npm test` and `test:chromium` enter [lifecycle.py](../e2e/fixtures/lifecycle.py)
before Playwright can clean/write outputs. A direct `npx playwright test`, or a
forged exported hand-down, is refused. Ownership covers the canonical checkout
and all three report roots using nonblocking device/inode locks in the effective
UID's private `~/.codemastery-e2e/` registry, not caller-controlled `HOME`.
Linux/macOS process/birth/boot identity and reliable local filesystem locks are
required; unsupported or unverifiable identity/filesystems fail closed.

The persisted inventory binds creation intents, process birth/group identity,
resource IDs, private preview control and the pinned Docker endpoint/daemon.
Fenced revision updates reject stale writers. Recovery checks writer/process-group
quiescence, cooperatively closes the preview without PID signalling, verifies
absence against the recorded daemon and removes only proven owned resources.
A missing socket, timeout, different daemon or unresolved volume association is
inconclusive. Do not prune Docker, steal locks by age, erase an incomplete record
or delete temporary builds while a writer may live. Exit 2 means another owner;
3 means unresolved prior recovery; 4 means unqualified environment. Inspect the
record and use `stack:down`; explicit manual reconciliation is needed for states
its recovery cannot resolve.

Shared catalogue readers take the run-owned shared file lock; temporary publishers
hold its exclusive lock through cleanup. Track each owned Course immediately after
creation, hide every owned Course and prove both concealed detail and absence from
all validated catalogue pages before releasing the lock. Cleanup attempts all owned
resources and retains original plus cleanup failures. Worker-pipe death releases the
kernel lock; there is no age-based takeover. See
[catalogue isolation](../e2e/fixtures/catalogue-isolation.mjs).

The optional harness rejects empty, unmatched and metadata-only selections with
exit 1 and zero substantive passes. Attach `pageerror` observation before every
navigation, including special no-navigation fixtures; orchestration fails for an
uncaught page error even when all substantive cases pass. Engine launch/close
failures remain failures. Preview isolation records every API request before
fallback; an injected unread-count request must fail the isolation oracle.

`E2E_BASE_URL` optionally targets an already running authorized test environment;
`E2E_API_URL` selects a separate API origin. Fixture-dependent cases are skipped,
and Instructor cases need synthetic `E2E_USERNAME`/`E2E_PASSWORD`. Other tooling
overrides include `E2E_WORKERS`, `E2E_BACKEND_IMAGE` and `E2E_POSTGRES_IMAGE`.
Record all overrides and skip reasons. The suite creates accounts and changes
memberships/content: never target production.

## CI

[CI Backend](../.github/workflows/ci-backend.yml) runs the offline Maven Wrapper
pin regressions and `./mvnw verify` on Java 25. [CI Frontend](../.github/workflows/ci-frontend.yml)
uses Node 22 and runs `npm ci`, `npm test`, `npm run build`.
[CI E2E](../.github/workflows/ci-e2e.yml) uses Node 24, installs locked browser/OS
dependencies, runs lifecycle regressions and all five projects with one worker,
external target/image/account overrides unset and the owned disposable stack.
Its separate `always()` recovery step also fails the job when cleanup is incomplete;
only ownership-conflict exit 2 is retried. Runner loss can prevent best-effort
cleanup. The suite step has a 40-minute budget within the 125-minute job; explicit steps
sum to 113 minutes with 12 minutes of outer margin. It includes source-free
Maven dependency-layer preparation and explicitly enables quiz auto-submit.
The eight-minute always-run recovery and two-minute summary remain bounded.
Configured budgets do not establish performance guarantees or cure assertion failures.

[CI VM](../.github/workflows/ci-vm.yml) has seven jobs: deployment script;
PostgreSQL and containment; real-backend runtime privileges; containerd image
store; HTTPS ingress; MinIO initializer qualification; continuous deployment and
recovery. They exercise synthetic/local disposable resources and do not deploy
the product to the real VM. Many scripts assume Ubuntu, Docker or `sudo`; use
their workflow command and prerequisites, not an unqualified blanket local run.
The optional browser harness does not run in these jobs. CodeQL default setup is
separate from repository workflow files.

Backend, frontend and E2E summaries identify checked-out commit and PR head
separately: a tested merge ref is not the PR head. Informational summaries cannot
turn a failed/skipped/empty step into a pass. Raw reports/traces may contain
synthetic credentials and session material; CI does not upload those artifacts.

[Release](../.github/workflows/release.yml) tooling/rehearsals and
[Deploy](../.github/workflows/deploy.yml) have their own path filters, exact-artifact
qualification and manually gated operations under ADR015/ADR017. Their mechanics
are documented in [deployment](deployment.md). Ordinary CI, a synthetic rehearsal
admission or mechanism-only recovery does not authorize release, public exposure,
production operations or claim measured product RPO/RTO. Verify live rulesets and
exact-head reviews/checks before protected integration; workflow text is not a
current GitHub verdict.

<a id="remaining-gaps"></a>

## Troubleshooting and remaining coverage

- **Wrapper download/integrity failure:** keep archive pins and refused artifacts
  intact; resolve the transport/cache environment. Do not skip the checksum or
  treat a cached different archive as qualified.
- **Mockito attach denied by a sandbox:** this is an execution limitation. Use an
  authorized environment; do not alter JVM/dependencies to fabricate a pass.
- **Docker/process identity unavailable:** leave lifecycle records/resources
  preserved and recover only in an environment that can prove ownership/absence.
  An inability to read `kern.boottime` is not permission to bypass E2E admission.
- **Too many PostgreSQL clients:** inspect suite-owned pools, retained contexts,
  live workers/transactions and teardown. Do not raise production limits or erase
  an isolation loss as a test workaround. A successful affected-phase rerun stays
  separate from the earlier failed full invocation.
- **Unexpected zero selected tests or counts:** inspect selectors, nested class
  names, Surefire/Failsafe reports and skipped/failed setup. Compilation is not
  test execution; overlapping filtered runs must not be added as distinct cases.

At the reviewed baseline, `MasteryProgressTransactionIntegrationTest`,
`AdaptiveProfileScenarioTest`, `ScenarioLoader`, `TestClockConfig` and
`e2e/tests/adaptive-flow.spec.ts` remain empty. AD08 Settings and AD13 submitted-quiz
orchestration now have executable owning tests; the empty transaction filename
must not hide the implemented nested Flow cases. CT36 integrated profile
reproducibility, formal QA and the empty adaptive browser journey still need their
own evidence. Human AT, physical-device, deployed HTTPS/external access, exact
production-image admission and operational recovery remain separate.

The CT19 fixture discrepancy also remains: the disposable stack configures
`STORAGE_BUCKET=codemastery` and inherits the backend's 20MB upload limit, while
ADR013 §7.3 specifies `codemastery-e2e` and 1MB. Successful existing browser cases
do not establish conformance to those two fixture inputs. This documentation
reconciliation changes no runtime/test configuration.

## Maintaining verification documentation

Put reusable suite/lifecycle guidance and stable regression conditions in their
own topic below. Add a new feature's tests to its approved location, with the
owning contract, fixture and acceptance boundary. Update API declarations in
OpenAPI, physical schema in [the data model](data-model.md), configuration in
[setup](setup.md) and adaptive semantics in [adaptive learning](adaptive-learning.md).
QA12's coverage ledger remains requirement/contract/case/path/owner/run-based;
this guide introduces no new approval process or numeric threshold.

Keep future independent-review/remediation transcripts in their attributable PR
or durable evidence source. Retain only unique decisions, stable regression
oracles and concise revision-bound execution evidence here. Preserve failed runs,
known limitations, actual tool/tester provenance and original authority when
summarizing. A later merge or local pass does not independently close an earlier
review finding.

## Regression obligations by responsibility

### Authentication and session coordination

Use [ADR014
§9](decisions/014-hybrid-refresh-session-authentication.md#9-ct14-session-2026-11-16-r1--verification-obligations)
for the effective session matrix. Cover cookie attributes/digest-only storage,
rotation/grace/replay, account locking/reset, the ten-session cap, current-account
admission and opposite-order account/session races. Use actual User/session locks
and independent committed reads for concurrency claims.

Frontend tests must distinguish old/public/current 401s and session generations.
Cross-tab sign-out wins over a pending restore; an explicit sign-in wins over an
older restore/renewal. A failed superseding sign-in must still recover from the
cookie rather than abandon renewal. Assert later requests and scheduled renewal,
not only an internal flag. Native Web Locks/BroadcastChannel tests remain distinct
from stand-ins. Preview aliases stay network/session isolated across navigation,
other-tab events, wakeup and theme changes; `/preview/extra` is a negative control.

Registration preserves exact password bytes, independently tests Unicode code
points versus UTF-8 bounds, and does not authenticate automatically. Profile uses
only the approved session projection and introduces no Profile lookup operation.
SMTP diagnostics require actual encoded-credential and ordinary-log positive
controls; supported STARTTLS/trust/hostname/authentication failures must submit no
message. Provider configuration and arbitrary replacement transports retain their
recorded trust limits.

### Course structure, progress and transaction participation

Exercise Course-root READ COMMITTED write admission, ownership before effects,
post-wait rereads, compatible outer transaction joining and lock lifetime.
Read-only/incompatible contexts, queued JPA changes and unauthorized prior writes
or locks are rejected. Savepoint rollback and suspended REQUIRES_NEW must not
leave an apparently valid root marker; verify before completion even if a callback
exception was swallowed. Distinguish the guard's NOWAIT `55P03` from caller
cancellation and unrelated lock failures. Test independent courses concurrently.

Progress uses currently published required Lessons, true-only/idempotent completion,
preserved mastery-skip labels, and non-vacuous zero-Lesson behavior. Stored membership
status and computed progress differ; LEFT history and rejoin semantics remain
intact. Explicit visits update pointer/time atomically; reads/prefetch do not.
Use observed PostgreSQL waits and independent committed outcomes for publication,
completion, leave and visit races. V008→V009 upgrade tests must verify only the
reviewed pre-migration deferral and post-migration hardening, rejecting history/drift.

The Course atomic participant accepts only the permitted caller transaction,
Course marker and ordered Enrollment/progress scope. It never relabels an already
completed manual row and rolls back with its caller. CT33 learner reads use their
approved read-only REPEATABLE READ context, not a root lock or a mutable snapshot.
Owner/Learner structure projections preserve canonical order, role-specific
visibility and ancestry, and fail safely on corrupt mappings instead of repairing
or partially returning a graph.

### Assessment evidence and execution

[ADR007](decisions/007-batch-03-contract-approvals.md) owns question/quiz immutability,
start/save/submit/expiry and stored evidence; its amendments own execution markers,
AS18 coverage and event shape. Preserve closed JSON, duplicate/trailing-token and
strict text/storability checks after the exact access/media/query/body stages.
Count/page share one snapshot; column-targeted updates must work under the actual
runtime privilege matrix. Full membership replacement and failure rollback require
real PostgreSQL, not only mocks.

Grading uses exact complete selection-mask equality, equal weights and HALF_UP to
two decimals: `1/3 → 33.33`, `2/3 → 66.67`, `1/32 → 3.13`; an unanswered all-false
mask earns zero. Practice selection preserves the approved state/difficulty mapping,
ordered fallback, whole-quiz mapped-skill coverage and Java title/UUID tie rules.
An unused difficulty port or pure selector is not an integrated practice flow.

Capture membership and evidence completely before terminal grading, using the
Course→Quiz→Attempt→Answer lock order and post-wait rereads. Logical expiry is the
stored submission instant, and racing manual/expiry paths produce one immutable
terminal result. A callback returning precedes physical commit: worker helpers
must distinguish pending, cancelled, admitted and actual after-completion outcomes.
Admission winning can permit commit even when a Future was cancelled; UNKNOWN or
missing completion fails cleanup. Preserve primary and suppressed diagnostics.

AS12 publishes only after flush/validation of the stored result and full immutable
capture, through the actual mandatory publisher. A rolled-back retry can invoke
publication again; one event per committed terminal transition is not an outbox or
crash-proof exactly-once guarantee. AS16/AS17 reads use exact caller populations,
latest-per-pair ordering including `started_at`, hidden-history rules, independent
per-skill history and HALF_UP aggregate rounding (`16.665 → 16.67`). AS18 must
return every requested key including zero, reject corrupt/unrequested/duplicate
rows, and enforce the execution marker's thread/transaction/callback lifetime.

### Files, deadlines and grading

[ADR010](decisions/010-batch-05-contract-approvals.md) owns the B5 oracle matrix.
Exercise admission before body/part access, encoded route equivalence, multipart
multiplicity/media precedence, strict UTF-8, filename/signature/size boundaries and
no denied effects. Object keys stay private; storage uses new generated keys.
Store before the database commit, remove only after a known outcome and retain
both objects on uncertainty. Real COMMIT-before/after fault injection is separate
from a thrown mock exception.

Downloads use the required read snapshot, release database connections before
streaming, reread exactly once only for a missing superseded object, and close
resources even on header/copy/disconnect/close failure. Check suppression and the
one-connection paused-stream regression. Materials emit no content-publication
notification event or progress/mastery side effect.

Assignment deadlines are exact UTC microsecond instants in years 0000–9999.
Cross-check persisted SQL epoch independently of the application round trip;
exercise year zero, cutover/early years, offsets and insert/update/native/JPQL/lock
reads. A symmetric mapping round trip previously concealed incorrect SQL instants.
Any erroneous historical-row repair needs its separate provenance/authorization.
Submissions preserve stable identity and monotonic opaque version, exclusive
post-lock deadline, Assignment-before-Submission lock order and exact decimal
validation. Manual grading never updates mastery/progress.

Grading UI keeps reviewed A/T1 evidence separate from current B/T2 and from download
completion. A GET or a download alone cannot promote a retained draft to reviewed
B. Replacement requires the current download plus deliberate acknowledgement;
PUT independently compares identities/version. The binary download provides no
authoritative version token, so completed download does not prove bytes matched a
previously captured token. Preserve that limit and backend conflict handling.

### Frontend owner reads and mutations

Keep last same-key/session data and drafts on unknown background-read failure;
clear them on definitive refusal or identity/session replacement. Sent writes
belong to the surviving Course owner, across child remounts. Pending and unknown
outcomes block their applicable editors until a causally eligible successful GET;
a GET does not prove an earlier server transaction has ended and never replays
its write. Compound skill edits report saved, refused and unattempted work
separately without compensating writes or duplicate creation.

Settings acknowledgement is not GET evidence: recovery is bound to a successful
GET initiated at or after its recorded causal floor, retained across Settings
remounts. An older accepted read below a newly scheduled floor cannot clear
Course403/404 refusal, even before the replacement GET starts. Pending/transient
replacement reads retain the barrier. Only explicit later writes follow recovery.

Deadline editing separates draft-owned exact intent, persisted state and immutable
sent binding. Preserve DST-fold occurrences and microseconds through unchanged
values, unrelated changes, dirty Hide/Publish and failed/different recovery.
Validate numeric calendar/UTC bounds without whole-string native fractional Date
rounding. Exact UTC fallback remains readable where native local input cannot
represent a boundary year; deliberate replacement does not resurrect stale precision.

Learner upload callbacks require both current synchronous operation authority and
matching committed rendered publication, even for unchanged opaque tokens.
Read failure withdraws authority before unlocking; mutation→checking has no stale
admission gap. Cancel binds the exact displayed controller/resource. Preserve
verbatim safe error text, real multipart bytes and protected Object URL cleanup;
no frontend token comparison invents backend CAS or exactly-once semantics.

### Rendering, navigation and accessibility

Test the approved Markdown AST and actual parser destination separately from its
inspected spelling: standard first-definition resolution, safe URL origin/kind,
verbatim content, literal HTML and no remote image fetch. Pathological whitespace
must remain linear without changing URL admission. A differential corpus or a
measured former slowdown establishes regression sensitivity, not a CI latency SLA.

Navigation admits only delivered role routes and exact path segments. Delayed
heading focus is one navigation intent and cancels on user/session/query/route
changes. Full future-menu capacity fixtures do not activate product routes.
Theme tests preserve one control, first paint, OS/other-tab updates, keyboard
semantics, Escape suppression, pointer delay despite MUI hysteresis and preview
countdown independence. Do not generalize one control's delay policy to all MUI
tooltips. Geometry must test hit targets/overlap, not only scroll width.

Notification counts preserve full safe-integer text and stable anchor identity
across zero/unknown/999↔1000. Home/bell targets remain operable without interception.
Keyboard mutations/page changes synchronously focus the stable updates region;
late results cannot reclaim focus after departure. Native zoom, screen readers,
physical devices and full contrast acceptance require their actual evidence.

Learner Discussion drafts survive authoritative list remount/recovery and clear
only on confirmed current success. Session/Course/Lesson changes dispose ownership;
concealment removes controls. Bind expected notifications to the actual reply UUID.
All four OpenAPI CT30 content schema references must match the Java producer's
blank predicate: FEFF is valid, Java whitespace/spacechar plus NEL-only is blank.
Keep scalar/NUL checks separate, reject lone surrogates, retain valid pairs and
invent no content-length cap or normalization.

Admin dialogs bind selection to an instance and authoritative snapshot, and each
confirmation to its mounted lifetime. Refresh revokes idle admission synchronously;
a sent decision remains immutable and settles into a latest-criteria GET. Obsolete
session/same-row callbacks cannot release a newer gate or close a reopened dialog.
A current cancelled read exposes Retry/Refresh; a current uncertain write warns
and reads once without replay. Access-token renewal within a session retains
ownership only while that captured token remains valid; an expired old token
cannot admit its late result.

Moderation GET/PUT has one 30,000ms deadline covering fetch, body and decode. Its scoped
departure receipt retains only generation/predicate/deadline, blocks writes until
that original deadline and then invalidates entry evidence and requests one GET.
Further departure cannot extend it. Full reload/background throttling and a server
commit beyond that deadline remain uncertain. These are bounded frontend decisions
recorded in [frontend contracts](decisions/frontend-contracts.md), not server CAS.

Measure actual unbroken-title containment, focus traps/return after portal removal,
WebKit's named focusable scrollable detail region, available brand-slot width and
real nonoverlapping 44px targets. Reports and Courses are now active Admin children;
Overview/Users/Audit remain negative routes. For segmented controls, check painted
four-edge focus outlines, same-node responsive focus and every cardinal-edge
activation after alternating filters; computed CSS alone cannot establish paint.
Keep requested scheme/font/text/transition readiness and independently initialized
activation scenarios. Geometry settlement must not turn missing paint into success.

FE18 Settings state belongs to Course/session after first open, including settlement
while its child is absent; accepted body and strong tag remain one GET observation.
Graph mutations retain independently committed acknowledged/refused/unknown and
unattempted outcomes. Render Graph results only in Graph while retaining ownership
across all nine destination changes. A created identity cannot attach to an edited
replacement form. Mapping stays Saving/Refreshing through its causal read floor,
then moves focus to its row; retry is GET-only. N7 error details require exact
operation/route/envelope and ordered bounded readiness grammar, never raw fields or
arbitrary extensions. Test helpers cancel/drain timed-out work before another root.

FE10 Attempt tests reserve canonical identity for the entire final-save→submit
sequence, require each view's exact GET before actions, and prevent an old result
from admitting a replacement view. Every 401/403/404 path purges private captured
content, masks, results, timers and callbacks; expiry cannot revive No access.
Unknown full-set save remains unload-unsafe even after a local revert. Always send
the final identical full set PUT, wait for 200, then POST; no automatic write replay.
Summary/hint caches bind document/user/session/Course/Quiz and cannot let stale
history replace fresher rows. Keep captured positive increasing positions distinct
from presentation ordinals. A result409 needs deliberate retry, not browser polling.

Heading-focus tests require actual content and positive focus plus cancellation
on user/route/query/session/visibility/blur changes. An internal identity-adding
REPLACE can carry intent only for its exact prior location/session/path/hash and
sole attemptId addition. The real Theme control changes preference without changing
URL, answers or deadline. Maintain one nonnested main region through every state.
Native E2E imports the pinned five-project Playwright Test registry; test-side API
waiting for expiry is separate from a browser that does not poll. Explicitly
disabling the disposable scheduler must fail the expiry case, not skip its oracle.

### Interaction, audit and moderation

[ADR012](decisions/012-batch-07-contract-approvals.md) owns Q&A, notifications, audit
and moderation. Preserve derived-ID idempotence, opposite-order creators,
owner-only mark/read/count, immutable identity and exact mutable-column rights.
Reply creation and its notification share a transaction. Moderation locks content
before UUID-ordered open reports, refreshes after waits and preserves terminal
resolved/dismissed state in the Admin caller's required transaction.

Malformed deep/cyclic discussion ancestry stays concealed; valid replies do not
create a second reply level. Reject unpaired surrogate/NUL at the correct field
stage while retaining valid supplementary/combining text. Strict streaming UTF-8
must reject an invalid prefix before consuming the whole body and close the input;
materializing the JSON tree still has memory cost and adds no arbitrary body cap.
Audit writes join/flush the caller unit, propagate failure and remain append-only;
read metrics, actor projections and no-op action cardinality are distinct tests.

Admin Course list tests use literal case-insensitive substring matching (including
`%`/`_`), title/UUID order, count/page and page-only distinct instructor-name reads
in one read-only REPEATABLE READ snapshot. Hiding admits Course existence before
body parsing, then takes the Course root first in its read-write unit and rereads
after waits. Assert no child cascade, exact Enrollment reconciliation, one audit
for a real hide and none for no-op, republish→hide auditing, and real failure after
Course/Enrollment writes or audit with complete rollback. Configured security,
pre-security form bypass and no-store apply only to the exact approved routes.
IN21 exact report lookup is owned by ADR012 §23; privileged orchestration does not
bypass concealment, terminal-state or exact-body admission rules.

Reminder tests follow [ADR012 §24](decisions/012-batch-07-contract-approvals.md#24-in08-implementation-decisions--29-november-2026).
Supply all four reminder and all three quiz scheduling inputs explicitly, including
when disabled. Remove ambient environment/system-property sources from missing-input
test runners; keep every other required input valid. Qualify all flag combinations,
separate named one-thread schedulers, blocked-reminder/continuing-quiz execution
and managed shutdown. No shared application Clock or operational timeliness SLA
is introduced.

One reminder pass fixes microsecond `(now, now + lead]`, traverses all strict
`(deadline, id)` keyset pages and uses discovery only for IDs/cursors. Each candidate
starts a separate read-write READ COMMITTED transaction, with Assignment's native
share lock as its first row lock, then refreshes current title/deadline/binding and
submitters and resamples time after waiting against the original upper bound.
Require exact Course/Lesson ancestry/publication and joined learners minus every
submitted learner. Repeated/concurrent passes use the deadline-bound derived ID;
a changed deadline creates a new identity. A failed candidate rolls back its real
partial INSERT, leaves later candidates able to commit and retries next pass.
Unlocked Course/Lesson/membership reads do not promise stronger hide/leave races.

Fan-out is one ordered `INSERT SELECT` over four bound arrays, caller-owned and
flushed after pending JPA parents, with exact first-wins deduplication and count.
A 2,048-row result alone cannot distinguish one statement from 2,048 statements:
retain the transactional `FOR EACH STATEMENT` counter oracle and replay increment.
Pause after real INSERT before commit, prove own visibility/independent invisibility
and all four actual Assignment writers blocked behind that connection. A fixture
constructor that fails after committed setup must delete its own FK-safe rows and
rethrow the identical RuntimeException/Error with cleanup failures suppressed and
an isolation fence if cleanup cannot settle.

IN15's four actual handlers are AFTER_COMMIT/REQUIRES_NEW with fallback disabled.
Rollback/outside-transaction publication does not notify; an Interaction failure
cannot undo the committed producer. Adaptive remains synchronous in the producer's
physical transaction. CT26 retains captured recipients but rereads publication;
CT27 first locks Assignment and uses its current title/binding/submitters plus
current joined membership. CT29 emits at most two notifications: one visible
inserted remedial and one skip aggregate keyed by the lowest lowercase UUID;
a single skip needs its published Lesson, multiple skips need only the Course.
No Continue/unchanged event, outbox, retry queue or crash-proof delivery is implied.

The live subscriber oracle counts registrations, exact framework adapter/bean/method
and actual source class/ResolvableType; it must not filter generic business listeners
or collapse duplicate display identities. Exempt a genuine Security delegator only
after checking every delegate, and capture exact authorized probes before a test.
Validate before the real synchronous multicaster dispatch: a self-removing consumer
can disappear before a post-commit scan. Keep outcomes by payload object identity,
including repeated publication of the same object; callback/rollback/teardown must
retain original Throwable identity and every pending failure. An intentional
negative control retires only its exact observed failure, never another isolation loss.


### Adaptive rules, projections and evaluation

Use [adaptive learning](adaptive-learning.md) and effective ADR005/ADR011/ADR016
for the exact algorithm, not an illustrative description. Test long/transitive
DAG paths and reverse-edge races, same-Course ancestry, no cascade repair, exact
rational classification, Unknown versus zero evidence, canonical routing,
no prerequisite hard block, deterministic ties/reasons and course isolation.

AD06 writes require one state-only upsert and plain history INSERT; duplicate
history IDs must not rewrite existing rows. Verify caller transaction/ordering,
committed invisibility, rollback, concurrent first writes and exact timestamps
under restricted runtime roles. These adapter obligations also remain effective
inside the now-implemented production orchestration.
Placement distinguishes absent mastery from every stored state including explicit
Unknown, enforces the one-time diagnostic and uses the actual server-selected quiz.

AD16 reads preserve all Course skills/states, never recompute mastery on read,
validate ancestry before visibility and fail on duplicate/cyclic mappings or
ambiguous newest history. Choose newest history before visibility and never fall
back to an older recommendation. Home uses the same active/published population,
ordering/paging as its progress producer. Learner/Instructor/actorless reporting
and held-root execution histories have separate audiences/transactions.

CT36 rule-level P1/P2/P3/G/G′/P2-R checks use approved exact oracles and independently
reviewed measures. Constructed mastery profiles and a seeded graph do not prove
quiz→mastery→progress orchestration or integrated evaluation. Preserve remaining QA04/QA05/adaptive E2E and integrated scenario reproducibility
obligations; the implemented AD13 nested suite is evidence for its actual tested
atomic boundaries, not all profile-level evaluation.

Settings tests use the exact normalized rational policy and canonical compact UTF-8
GET body/strong ETag pair. Validate closed integer-only request/stored forms, GCD
fractions and long cross-products without coercion/defaults. PUT follows effective
ADR005 §§17–18: ownership, decoded semantic policy, required strong If-Match then
optional weak If-None-Match against one fresh guarded state. Revalidate readiness
for every true request, even no-op; false skips readiness, not a changed-threshold
freeze. Any submitted Attempt or stored mastery, including explicit Unknown,
freezes changed normalized thresholds. Equivalent ratios, `n` and toggles retain
their separate rules. Distinguish insufficient valid coverage (409) from corrupt,
incomplete or unavailable providers (500). No replay/reclassification is allowed.

Settings transaction bounds install before Course admission; preserve shorter
existing timers, never restart a joined unit's clock and fail on lost LOCAL GUCs.
A savepoint can roll back installation while Java synchronization survives:
verify the unique database installation token and actual bounded nonzero timers
on reuse/return/precommit, and latch failure rather than reinstalling. Real hard
timer termination must release locks/retire the broken connection. Interruption
is not HTTP-disconnect detection; commit-with-lost-response remains separate.

AD13 consumes exact authoritative per-skill correct/total evidence, not rounded
quiz score. Null policy does nothing; valid policy classifies only assessed skills.
Enabled/joined learners additionally require full graph/readiness and actorless
held-root ancestry validation before filtering hidden mappings. Hidden valid
Course data is excluded; foreign/missing mapping rolls back the whole unit.
Preserve root→Quiz→Attempt→answers→mastery→Enrollment→progress→history ordering,
state-only mastery identity, monotonic Course test-out and caller-owned atomicity.
Diagnostic CT25.init uses this pipeline without a second listener/writer.

Actual synchronous Adaptive failure rolls back result, grading, mastery, progress,
Enrollment and history; a later retry after fixing the cause can commit. The two
client operations full-save PUT then submit POST remain separate transactions;
another document's saved masks may win. Runtime-role oracles snapshot exact IDs,
states, masks, terminal nulls and the witnessed failing stage. V11/V12 need fresh
per-attempt fault witnesses after the real append and explicit physical completion.
V12's delivered `attemptState` asserts nonnull correctness/timestamp, not the exact
boolean sequence or logical-expiry equality: separate Assessment/producer/Flow
oracles and the explicitly supplemental reviewer probe own those claims.

### Seeds, lifecycle and operational qualification

Seed tests prove attestation before locks, READ COMMITTED regardless of inherited
default, exact UUIDv5 rows, unchanged `xmin` on identical rerun and complete rollback
on conflicts. Explicit dataset selector overrides ambient GUC state. Final passwords
are distinct, exact whitespace/Unicode survives, and no secret/hash/salt/checksum
reaches argv/client/server diagnostics. Real log/credential detection needs positive
controls. Literal README upload/inspect/resume procedures use strict status/identity
checks, no automatic upload replay and in-memory readback that preserves symlinks
and existing files. Unknown database/IAM ownership or remote completion fails closed.

All five seed loaders use `pg_catalog, pg_temp`, not a search path containing
`public`: exact-type overloads can beat polymorphic built-ins even after
`pg_catalog`. Retain independent attestation and boolean-array operator mutation
controls. SD04 preserves 120 independently keyed Questions, 82 Quizzes, 280
memberships and 484 UUIDv5 identities; `SampleDataSeedIntegrationTest.SD04_ANSWERS`
is the independent 20×6 mask oracle, not derived from seed SQL. Every stem must
support every keyed-correct option. No fabricated mastery/history is loaded.

A used partial Quiz cannot acquire new membership; identical reload is a no-op.
The Course table lock serializes with actual AttemptService starts in both orders:
seed-first captures six questions, application-first captures five then rejects the
seed completion. Strict explicit-offset timestamps are checked before locks and
again with the final `clock_timestamp` boundary, equality rejected atomically.
Qualify the unassessed Final dataset through actual AD16 operations: 20 Unknowns,
placement offered, easy practice, null Home guidance, no answers/evidence/progress.

E2E lifecycle tests preserve every pre-entry/fencing/process-group/daemon/volume
condition described above. Exercise crash/signal/concurrent-checkout and stale
finalizer paths; normal Linux CI alone does not prove cancellation recovery.
Build-pin tests must reject wrong archives before extraction or launcher use,
including warm cache and PowerShell order. A quiet unverified launcher cannot
hide behind expected output or a later checksum failure. Native Windows/cmd/NTFS
and PowerShell 5.1 remain distinct from a Linux PowerShell AST-body fixture.

Release evaluation uses the current effective ADR015 amendments: exact authenticated
workflow/check identity, latest authoritative attempt, paginated snapshots/rereads
and equal-tree CodeQL fallback only within its approved scope. Malformed newer
candidates cannot admit stale success. Admission verifies trusted tooling separately
from product source before executing repository code. SSH/recovery tests preserve
writer exclusion, interrupted evidence, full PostgreSQL plus same-image MinIO
restore receipts and qualified publication/readback. Synthetic signed OIDC fixtures,
cloud doubles and image scans do not establish actual GitHub identity, VM/Blob/NSG/
ACME/Keychain/reboot behavior, runtime advisory reachability or measured RPO/RTO.

<a id="authorized-interim-verification-contracts"></a>

## Testing contract records

These stable locations now lead to the exact relocated records. Their historical
conditions and scope remain unchanged; the current amendment chain is summarized
in the [record introduction](decisions/testing-contracts.md).

<a id="f1--approved-course-access-regression-specification-for-final-consumers"></a>

- [F1 — approved Course access regression specification for Final consumers](decisions/testing-contracts.md#f1--approved-course-access-regression-specification-for-final-consumers).

<a id="approved-interim-fe03fe07-verification-contract--24-october-2026"></a>

- [Approved Interim FE03/FE07 verification contract — 24 October 2026](decisions/testing-contracts.md#approved-interim-fe03fe07-verification-contract--24-october-2026).

<a id="ct14-consolidation-and-bounded-final-approvals--25-october-2026"></a>

- [CT14 consolidation and bounded Final approvals — 25 October 2026](decisions/testing-contracts.md#ct14-consolidation-and-bounded-final-approvals--25-october-2026).

<a id="ct14-profile-and-auth-ui-verification-extension--25-october-2026"></a>

- [CT14 Profile and Auth UI verification extension — 25 October 2026](decisions/testing-contracts.md#ct14-profile-and-auth-ui-verification-extension--25-october-2026).

<a id="ct14-coverage-and-isolation-reconciliation--proposal"></a>

- [CT14 coverage and isolation reconciliation — proposal](decisions/testing-contracts.md#ct14-coverage-and-isolation-reconciliation--proposal).

<a id="approved-au03-persistence-regression-test-placement"></a>

- [Approved AU03 persistence regression-test placement](decisions/testing-contracts.md#approved-au03-persistence-regression-test-placement).

<a id="approved-au04-password-validation-regression-test-placement"></a>

- [Approved AU04 password-validation regression-test placement](decisions/testing-contracts.md#approved-au04-password-validation-regression-test-placement).

<a id="bounded-fe01-decisions-and-regression-coverage"></a>

- [Bounded FE01 decisions and regression coverage](decisions/testing-contracts.md#bounded-fe01-decisions-and-regression-coverage).


<a id="latest-recorded-results"></a>

## Historical verification evidence

This topic catalogue reconciles the original
`e14b16832875a44f70fa92b95c0c184858f304cc` records with incoming evidence through
`490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`. It retains distinguishing results,
failures, attribution and limitations rather than a chronological implementation
transcript. None is a new execution by this documentation refactor or a claim
about the current PR's CI. Counts are selections for their named revisions,
not quantities to add across rows. “Author” includes AI-assisted implementation
verification; only explicitly identified independent evidence is independent.

Each original-record link is pinned to its complete source revision and
supplements the retained summary. Local temporary reports are historical evidence
locations, not promised downloadable artifacts or portable commands. Exact
operational identities/provenance also remain in deployment.md and effective
ADRs; actual risk/exposure authority and unresolved gates are preserved.

New records retain original contributor work and disclosed Claude Code assistance;
Codex-authored implementation, independent incoming review and subsequent author
remediation are identified by their actual phases. Task-authorized retention of
Git author/committer metadata is attribution, not proof of personal implementation,
legal identity, signature or human approval; authenticated publication is separate.
No evidence here confers QA, exact-current-head protected integration or deployment.

### Authentication and membership evidence

<a id="fe03-implementation-regression-evidence--25-october-2026"></a>

**FE03 transport, provider and route implementation (25 October).** [PR
#98](https://github.com/chi-thanh-nguyen/codemastery/pull/98) recorded 251 tests (194 FE03 and 57
inherited FE01), the 31-check Chromium harness and 28 additional controlled-response browser checks.
Five prior-form continuation regressions failed their negative control. This revision lacked a real
login HTTP producer, so it supplied no browser-to-backend, PostgreSQL or deployed deep-link
acceptance. Codex assisted implementation and verification. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L3570-L3635).

**FE07 membership and catalogue (26–27 October).** The conflict-only tree based on [PR
#101](https://github.com/chi-thanh-nguyen/codemastery/pull/101) head `8417205` and main `21088c8`
passed 279 DOM tests but failed typecheck/build with four CT22-dependent errors. After separately
authorized membership implementation, full verification passed 451 unit + 51 integration, 302
frontend and seven real Chromium scenarios. Subsequent large-page, NUL/UTF-16/strict-UUID, long-card
and syllabus-region regressions progressed to 462 unit + 91 integration, 356 frontend and 14 real
browser scenarios. Preserve page=107374183,size=20 → 200 empty page with coherent totals; q=50 emoji
allowed, 51 rejected; unbounded valid titles/instructor text wrap without clipping; stable
accessible chapter regions. Those local results did not independently accept QA or external
deployment. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L3636-L3912).

<a id="adr014-hybrid-authentication-verification--16-november-2026"></a>
<a id="independent-review-remediation--17-november-2026"></a>
<a id="second-independent-review-remediation--17-november-2026"></a>
<a id="comprehensive-audit-remediation-a01-and-main-integration--17-november-2026"></a>

**Hybrid sessions and independent-review remediation (16–17 November).** [PR
#246](https://github.com/chi-thanh-nguyen/codemastery/pull/246) records the original
`8001e1a`/`13dba67`/`56da61d`/`b18d3cf` revisions and successive affected executions: 631 unit +197
integration initially, then 200/207/209 integration cases as corrections landed; frontend
486/491/494 and final 505. Final focused evidence includes 24 refresh integration cases, 152
lifecycle tests and 85 E2E passes +3 deliberate skips. F01–F05, N02 and A01 negative controls cover
real lock/race and cross-tab renewal boundaries. An earlier full WebKit sign-in failure remains
failed despite 78 isolated repeats; native Firefox and independent QA were not established by author
execution. Cookie/session expectations are now owned by ADR014, rather than the older
memory-only/no-cookie records. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6123-L6406).

The original bounded authority/selection text is retained in the [decision
record](decisions/testing-contracts.md#adr014-hybrid-authentication-verification--16-november-2026).

**CO07 stored-status filters (17 November).** [PR
#247](https://github.com/chi-thanh-nguyen/codemastery/pull/247), after main `78e783d`, passed 18
unit +59 integration cases. My Courses filters use stored membership status independently from
calculated progress, including rejoin behavior. This is bounded author evidence. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6407-L6431).

### Frontend behavior and accessibility evidence

**FE16 causal refusal recovery (27 November).** At reviewed
`d4867a38c82b9d4f071ee78e5cb90db29261181f`, the original causal probe gave 2 pass / 1 fail; after
correction it gave 3 pass. Nine durable regressions gave 7 fail / 2 pass before the fix. The final
119 distinct selected cases span disjoint files; overlapping/debug runs were not added. Hosted
run 45998514619 at merge `8120bea9fd8209f35c7c6c4a801c5a921f63fc0e` recorded historical 149 pass / 11
skip, not a fresh run. The late Settings acknowledgement cannot allow an older accepted GET to clear
a scheduled refusal floor. Codex author verification does not independently close REQUEST_CHANGES or
formal AC10/AT qualification. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L3-L108).

**FE16 exact deadlines and retained drafts (27 November).** The R-A01–03 review baseline
`d8b021ba55738335a43f1bd2d5f0958ef8da2996` gave 15 pass / 11 fail on the unmodified 26-case
independent controlled probe, then 26 pass after correction. Hosted 45978295528 had 147 pass / 2 WebKit
boundary failures/11 skips. Final controlled selections passed 326 plus disjoint 134 cases; attempted
new local engines/REST were blocked, and incomplete ownership inventory was preserved. Earlier
IR01–03 baseline `bd742f4` reproduced 6 fail / 2 pass; later 468 distinct applicable tests were based
on separate runs, not one full 468 run, with one real Chromium case. The post-squash scope retained
FE13/accepted FE17 attribution/backups and original range `11ba8e49..28ad6ffa`; 759 applicable
cases, real Chromium/WebKit 4 then strengthened 2 cases remain historical author evidence. Retain the
13/13 implementation denominator without calling it independent acceptance. Initial fixture/geometry
failures and the separately recorded 717-case earlier author history are superseded execution
iterations, not extra current coverage. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L109-L729).

**FE17 reviewed-evidence and grading recovery (27 November).** Independent review found defects at
`11ba8e49be6af16f5114d264e8bb1cc16b8bdbd1`; main `daddc507` was normally merged before remediation.
Final author evidence passed 98 grading +420 shared/route/component cases, 33 controlled scenarios
per Chromium/WebKit and 4 real REST/browser cases; the initial 27 pass / 6 timing failures per engine
remain distinct. The A/T1→B/T2 reviewed-evidence gate, retained paginated selection and visible
native form-associated action are the durable corrections. The prior 14/14 implementation inventory
and 689/690 consumer +67 affected tests are earlier author evidence. Binary download still has no
authoritative token, and physical-device/AT/native zoom/IN15 acceptance remain separate. Codex
performed remediation; contributor metadata was retained only under the recorded task arrangement.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L730-L1036).

<a id="uiux-r1-implementation-verification--6-november-2026"></a>

<a id="production-activation-of-eligible-uiux-components--6-november-2026"></a>

**Design preview, production activation and typography (6–7 November).** UI/UX r1 code
`a1ed70e`/`b2e9035` passed 414 frontend tests and 30 controlled browser checks per Chromium/WebKit;
Firefox failed at launch. The earlier disposable run passed 41 non-Firefox cases,
skipped four and failed ten Firefox launches, with owned cleanup verified.
Impeccable's 78 scans of 39 URLs produced five reviewed warnings for specified
dashed surfaces/sticky asides; the dated npm audits reported zero vulnerabilities.
The former Figtree asset was traced to `@fontsource-variable/figtree@5.2.10`
(OFL-1.1, recorded SHA-256 `4ba7d3d0…7462dd`); VoiceOver and branch CI were not run.
Production activation later passed 422 frontend, 34 harness checks per engine and
E2E 53 pass / 4 deliberate skip/13 Firefox launch failures. [PR
#209](https://github.com/chi-thanh-nguyen/codemastery/pull/209) revisions
`0ba1db0`→`39fce76`/`a9d9dac` culminated in local 444, hosted 458 frontend cases and 15 browser
lifecycle cases; run 42361109743 passed its 12 checks. Earlier style iteration counts are consolidated
rather than added. Preserve OFL/font/subset provenance, actual Claude/Codex/Impeccable/CLI
assistance and Firefox/VoiceOver limits. The bounded UX-R1 and [production activation authority](decisions/frontend-contracts.md#production-activation-of-eligible-uiux-components--6-november-2026) remain
separately discoverable. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4928-L5322).

The original bounded authority/selection text is retained in the [decision
record](decisions/testing-contracts.md#uiux-r1-implementation-verification--6-november-2026).

<a id="fe34-theme-system-verification--20-november-2026"></a>

**Theme, preview isolation and tooltip regressions (20–21 November).** [PR
#261](https://github.com/chi-thanh-nguyen/codemastery/pull/261) main `307e8c2` and dated heads
`5346144` through `6ba62b4` record successive author corrections. Final selected evidence reached 682
frontend cases, 155 lifecycle tests, 87 E2E passes/5 skips and 69 Chromium/68 WebKit harness checks,
with one WebKit scenario NOT_EXERCISED. Preserve the failed Firefox launch commands, earlier 77
ResizeObserver failures, one worker-lifecycle failure and an unexplained early Chromium abort; later
isolated passes do not rewrite them. The tooltip 25-seed negative control failed 8/25 before and 0
after; rendered capacity/text-enlargement checks retain 44 px/hit targets and preview countdown
semantics. No real screen-reader/native zoom/Windows high-contrast or physical touch acceptance was
claimed. Academic assistance/metadata provenance remains attributed to its actual dated record.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6927-L7503).

<a id="pr-273-u1u6-remediation-verification--25-november-2026"></a>
<a id="fe15-consolidation-and-instructor-upstream-integration-verification--25-november-2026"></a>

**Instructor settings and exact Assignment UTC persistence (25 November).** [PR
#273](https://github.com/chi-thanh-nguyen/codemastery/pull/273) revisions
`bb31410`/`be522b4`/`49eaff6` recorded 776→787→805 frontend cases; U1–U6 also passed 1146 unit + 502
integration, 155 lifecycle and 91 E2E/5 skip. The initial symmetric UTC mapping claim was invalidated:
D2 `3f7c184` had 42 units pass but 16 integration with 9 failures/2 errors, then corrected 42 + 29
integration + 3 HTTP passed, independently checking SQL epoch `-14825894400`/`-62167219200`. No
historical-row repair was authorized. D1-R1 `00f8084` gave 16 fail / 2 pass before and 184 affected
cases after; D1-R2 `77b3128` gave 9 fail / 5 pass before, 211 after plus 14 reused independent probes.
GET-initiation causal floors and provider-retained acknowledgement survive remounts; no PUT replay
or global-freshness guarantee. N7 generic-error/design mismatch and deferred U7/U8 were not hidden
by passing runs. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L9089-L9472).

<a id="fe32-role-navigation-self-audit--25-november-2026"></a>
<a id="fe32-r1b1-targeted-remediation--25-november-2026"></a>

**Role navigation and responsive capacity (25 November).** [PR
#272](https://github.com/chi-thanh-nguyen/codemastery/pull/272) initially passed 591 component cases
/ build while every browser launch failed before assertions; those widths remained UNVERIFIED. After
independent review of `10d3198` and normal main integration `739b6dc`, selected evidence passed 468
shared + 141 feature tests, 172 focused Firefox checks and 16 Firefox/WebKit capacity cases.
The 126-case matrix failed 33 cases against old source; final 44 px targets and actual menu capacity
retained a maximum reach error 0.475 px within unchanged 1 px tolerance. Synthetic future-route capacity
fixtures do not activate production routes or establish backend integration. Codex/Impeccable
assistance and unchanged-head approval limits remain explicit. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L9473-L9700).

**Notifications badge, focus and stable Home anchor (26 November).** FE28 at main
`cc6cb54ddedf226966a51c9614fc5fc5756267bb` initially passed 356 Vitest, 38 controlled browser and 14
backend cases. IR review `35b921247d030a5b434aa370124140b52caa514b` exposed badge intrusion and
focus loss; final 362 components / 57 three-engine checks included original before-fix failures. Delta
baseline `fe874324b99a5be466219c618be9dc4906f0c13f` gave 6 failure/2 positive component controls and
six expected browser failures; final 370 components and 90 checks/1884 measurements preserve anchor
identity across 999↔1000, zero/unknown and 44 px Home geometry. Linux network-disabled Playwright image
testing used controlled responses, not native macOS or browser-to-backend evidence.
Screen-reader/physical-device/native zoom acceptance remains open. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L10140-L10509).

<a id="fe14-ir-04-storage-capability-gating--26-november-2026"></a>
<a id="fe14-post-upstream-integration-verification--27-november-2026"></a>

**Course authoring, file capability and Markdown (26–27 November).** FE14's original 522-case author
selection and one real Chromium journey were followed by independent REQUEST_CHANGES at `e4d7eb3`.
IR01–03 passed 534 distinct affected cases and 6 real E2E/2 skip, with WebKit delayed multipart
acceptance unqualified. Main integration preserved both histories. IR04 default storage opt-in
initially caused hosted 5×500; local recovery was blocked by Buildx/boot identity and every project
stayed NOT_RUN. Shared default MinIO fixture later superseded opt-in: the integrated tree
`6f44a30ee641196fbcff61ebd049ba042019a12d` passed 67 lifecycle/293 component cases, but real default
E2E remained 11 pass / 4 skip/5 fail (4 Firefox launch and one transient Chromium width). IR05/06 code
`a78c34db225d6256c6ae7777ebc43728343ca200` passed 186 affected units, 49164 URL differential inputs
and real 12 pass / 4 skip/4 Firefox launch failures with no product assertion failure. Corrected
theme-readiness wait retains the strict geometry oracle; measured regex slowdown is not an SLA.
Prior 39/41 verified/Q02 partial/U02 defective dispositions are historical, not automatic 41/41
acceptance. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L11167-L11959).

<a id="fe11-targeted-ir-01ir-02-remediation--28-november-2026"></a>

**Learner Assignment upload and rendered-operation authority (27–28 November).** FE11 original code
`98c6fd14f57922df5d4c04faf6e620e084d3b1bc` passed 621 affected components and one real journey in
each of three engines, with full bytes/current-file/85.25 grade readback and owned cleanup.
Subsequent review requested changes at `75b6db7f`; remediation code
`78e2697e1432260281a332e69ee04ee633b06bcc` changed synchronous/committed-render authority,
operation-bound Cancel and safe error copy. The recovered original probe went 7 fail / 2 positive→9
pass; durable 66 cases gave 24 fail / 42 positive on old source and 66 pass final.
API/transport/routes 393 and final route 207 overlap and must not be added. Final Chromium real case
passed with all seven owned resources absent. Successful GET does not prove earlier server
completion; no backend CAS/exactly-once guarantee, full FE10/AT/zoom/QA08 acceptance was added.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L13249-L13632).

<a id="fe13-final-targeted-remediation--29-november-2026"></a>
<a id="fe13-independent-review-and-author-verified-remediation--29-november-2026"></a>
<a id="fe13-production-completion-verification--29-november-2026"></a>

**Learner Discussion and strict reading geometry.** [PR #271](https://github.com/chi-thanh-nguyen/codemastery/pull/271)
initial `182c2a9` received REQUEST_CHANGES for reply-draft and schema discrepancies;
author remediation recorded 629 standalone/764 combined/329 FE21-delta cases and
two journeys in each of Chromium/WebKit after harness repair. Earlier `10c01ed`
recorded 1,775 frontend, 54 unit + 89 integration and two browser cases. Targeted
`ed176983` against `093dfeb` passed 104 cases; old schema gave seven intended
failures, and 1,114,112 scalar plus 11,292 UTF-16 inputs checked producer parity.
The 747/213/20 selections overlap. Strict reading geometry passed eight checks per
Chromium/WebKit; Firefox profile failed, and fresh backend E2E was blocked by Docker
(two collected, none executed). Hosted [run 46218047122](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46218047122)
retains 164 pass/8 fail/11 skip/1 interrupted/1 unrun at the former 25-minute cap,
with seven resources removed. The geometry correction does not explain or erase
that run. No screen-reader/device/native-zoom acceptance follows. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L1-L239).

<a id="fe18-ir-08-targeted-notice-scope-remediation--29-november-2026"></a>
<a id="fe18-comprehensive-independent-review-and-remediation--29-november-2026"></a>
<a id="fe18-graph-mapping-and-conditional-settings-author-verification--29-november-2026"></a>

**Course Settings, graph and mapping consumers.** [PR #318](https://github.com/chi-thanh-nguyen/codemastery/pull/318)
original `6ed435a` recorded 324 + 20 overlapping tests, one remount failure among
191 then a focused four-case pass; 75 other cases, 12 unit + 6 PG and a separate PG
case, two real browser journeys. Same-origin browser CORS was then NOT_RUN despite
approved direct CORS evidence. Independent incoming `7f3dbde6` identified one P1,
four P2 and one P3; author code `4501406` passed 189 PG + 12 unit, Linux original
150 pass/42 fail→212 pass, macOS full 1,824, final authoring213 and four-feature1,289.
FE22 integration refresh added a 556-case selection and two real journeys; header
matrix252 is separate. Earlier preview 1,819/1,820 stays red; CodeQL engine was
unavailable and hosted gates not awaited. IR08 incoming `ec99c097` still left IR03
partial: presentation-only remediation passed 70, its 27-row destination/outcome
matrix plus two identity checks made old code fail13/pass15, and the original
three leak probes went fail→pass. Earlier independent closures apply only to
unchanged scope; these fixes are author-verified. N7/Settings/header ratification
is ADR005§18, not a new informal error contract. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L11533-L12146).

<a id="fe21-focused-final-delta-review-and-authorized-remediation--29-november-2026"></a>

<a id="fe21-course-administration-author-verification--29-november-2026"></a>

<a id="fe21-independent-review-and-authorized-remediation--29-november-2026"></a>

**Admin Courses and Reports.** [PR #317](https://github.com/chi-thanh-nguyen/codemastery/pull/317)
FE21 initial `123c83a`/`7a2639d` passed 856 selected + 8 lifecycle, then94 delta/865
distinct union and24 controlled checks per engine; read-error delta one each.
Initial timeouts/stopped runs and title-focus defect remain; no real backend/full
E2E/Firefox qualification was supplied at that point. Comprehensive `6da6e31`
received REQUEST_CHANGES:744 baseline + 8 lifecycle, four new failures, author final
1,043 and24 per-engine title-oracle checks. Focused `fae726b` independently closed
IR01/02 but added IR03/04 (seven before-fix failures);536 standalone/845 combined
are distinct selected sets, not a full 845-case run. An unmatched harness selector counts
zero. Its required backend gate failed logging concurrency; earlier local probes
cannot diagnose that hosted assertion. [Sources](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L240-L352),
[focused/comprehensive review](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L18367-L18615).

<a id="fe22-moderation-author-verification--29-november-2026"></a>
<a id="fe22-independent-review-and-targeted-remediation--29-november-2026"></a>
<a id="fe22fe21-targeted-presentation-and-reliability-follow-up--29-november-2026"></a>

[PR #319](https://github.com/chi-thanh-nguyen/codemastery/pull/319) FE22 initial
`3b388c6`/`7a2639d` recorded61/212/44/209 selections, a real Chromium15-row
matrix/hide-audit; independent 526 baseline and eight new failures led to94.
`ac2570f` passed 350 + 88, combined 712, FE21 delta 273, actual35 + 6 journeys; FE13 refresh
173 + five real checks remained separate. Database-owner qualification was not the
restricted runtime role. Presentation `ec99c097`/`99b4801` integrated `d7518c4`:
468 + 147 overlap; initial engine launches executed zero assertions, so pane evidence
was unverified. Subsequent IR06/07 checks passed 10 Chromium/8 WebKit plus31 each,
but retained `b662bb8` still received REQUEST_CHANGES with IR06 partial, IR07 closed;
104 components + 25/19 checks and old ten failures per engine discriminate it. Six
old WebKit paint failures remain meaningful controls. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L17628-L18366).

<a id="pr-319-coderabbit-remediation--author-verification-29-november-2026"></a>

FE22 CodeRabbit incoming `7674cee` on main `d7518c4` had13 confirmed author fixes,
821 selected cases,25/19 segmented checks and separate detail/no-navigation cases.
The real-provider follow-up `9d26ad4` passed one case with its old variant failing;
it does not create a new 822 total. CR14 [review6102164370](https://github.com/chi-thanh-nguyen/codemastery/pull/319#pullrequestreview-6102164370)
added one orchestration and four checks per engine, without changing production.
The new 30-second/departure-receipt authority is preserved exactly in frontend
contracts. Native zoom/screen readers and named real-backend gates remain separate;
author fixes do not inherit earlier independent approval. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L18616-L18821).

<a id="fe10-pr-294-completion-and-author-self-audit--2930-november-2026"></a>
<a id="fe10-pr-294-independent-incoming-review-and-direct-remediation--30-november-2026"></a>
<a id="fe10-targeted-coderabbit-delta-remediation--30-november-2026"></a>

**Quiz browser ownership and native registry.** [PR #294](https://github.com/chi-thanh-nguyen/codemastery/pull/294)
FE10 initial `bec98bd`/main `16c54a5` had1,062 + 348 overlapping cases,27 fixture cases,
and historical two + one browser checks using a global CLI/Chrome; that project claim
is superseded by the native pinned registry. Its real adaptive-disabled outcomes
were not configured adaptive-fault qualification; FE09/12 remained excluded.
Independent incoming `c214dea` had348 green while11 hook + four API/page probes failed.
Author `32426de`, normal merge `cdbec44`, corrected R01–13:1,115 frontend + 27 fixture,
eight native cases over four projects, one interactive Chrome and targeted1 + 1 + 2;
local Firefox profile failed while five-project CI remained required. Targeted
`81b06049` against `32426de` corrected D01–12 with 790 cases/eight files, four native
cases and11 intended negative controls. Hosted [run 46367452890 attempt1](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46367452890/attempts/1)
had2,393 pass/one existing 5,000ms timeout; [attempt2](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46367452890/attempts/2)
had2,394 pass (case 4,065ms), sampled main 3,714ms and local six isolated760–805ms.
No unique scheduler cause or PR functional defect was established; no arbitrary
per-test timeout change is inferred. Final PUT then POST remains two transactions
with ADR011§5's cross-document risk. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L20857-L21308).

### Persistence, files and sample data evidence

<a id="as09-full-scope-author-verification--27-november-2026"></a>

**Assignment/submission implementation and safe integration (27 November).** AS09 initial source
`5af4f4b` on main `2340275` passed 87 unit + 14 integration, matrix/containment/typecheck after nine
confirmed author corrections. Independent inventory later corrected earlier 25/25 author scope
to 28/29. At review `21bb06cd963f3b8e00d1b8583981f24b9e0bcfd3`, an exact IllegalStateException oracle
failed; removing the MANDATORY interceptor preserved explicit caller-transaction admission, then 2
unit + 2 realPG passed and author 29/29 remained pending independent review. Integration parent
`b36d9397` with main `114aeec3` preserved AS08 r15 plus AS09 r16 privileges: 44 unit + 12 IT, 121
containment probes/36 rejections and 198 packaged-runtime assertions passed using image
`sha256:d49fda50a96b857b2185e7649b8584492bffb2834b358b5bc86dc8bb2d245bb4`. No shared/production
grant or downstream notification acceptance occurred. Original minhtan contribution and actual Codex
follow-up metadata remain distinct. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L1037-L1384).

<a id="co09-protected-materials-qualification--25-november-2026"></a>

**Protected materials, strict transport and consumer coexistence (25–26 November).** CO09 review
`52eb2f9b8eb1fb8cc7faf71da79ed4914739f44b` found encoded-route/form-filter precedence,
resource-before-JSON and lossy UTF-8 defects despite earlier author 30/30 claims. Negative controls
gave 9/11 and 3/4 failures; final 192 unit + 34 real storage/HTTP/security cases passed. Retain
corrected fixture-expectation failures separately. Normal CO12 integration passed 83 unit + 11 IT;
later IN07 integration passed 97 unit + 44 IT, 115 containment probes/36 rejects and
packaged-runtime/upgrade using image
`sha256:9d254679ef2fa167fb254d887fb96252817183188971cd26ded93cca6f0dbfc9`. Unknown COMMIT outcomes
retain both objects, downloads release the one available connection, and material operations stay
event/progress silent. Runtime r13/r14 renumbering changed no ceiling or real grants. Codex author
verification and task-specific contributor metadata are not human independent acceptance. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L1385-L1716).

<a id="sh05-storage-adapter-qualification--25-november-2026"></a>

**Storage stream/lifecycle and output-boundary confidentiality (25 November).** SH05 first full
`verify` passed 1104 unit + 74 storage cases but failed the integration phase on PostgreSQL client
exhaustion; maximum-one pool then failed Flyway. The corrected two-connection storage context passed
a separate 572-case integration phase, never retroactively passing the original full command.
SH05-R01 first source-filter reset repair at `bba812e` passed 18 selected cases but later review of
`1ba256d3504b8879ce4d26b805585be3a022460e` classified it PARTIALLY_FIXED: 999 provider events
escaped 10,000 resets. Final output-boundary guard passed 19 cases and actual default/ECS
lifecycle/concurrency children; removing sink filters failed the paused-event negative control. Real
pinned MinIO stream checks and provider HTTP doubles remain distinct; 26/26 author obligations did
not grant independent acceptance or production security admission. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L1765-L1975).

<a id="sd01sd02-seed-verification--30-october-2026"></a>

**Interim seed isolation and disclosure (30 October).** CT15-SD-2026-10-30-r3 passed 468 unit + 135
integration including 42 seed cases; reverse-order execution and three further concurrency
repetitions retained catalogue totals/cleanup. Before the READ COMMITTED correction, inherited
REPEATABLE READ produced duplicate-key failure and SERIALIZABLE failed serialization. Before
diagnostic correction, an intentionally changed row leaked two hashes; final sanitized failure
retained no BCrypt-shaped value. Exact UUIDv5/rerun/xmin/attestation-before-lock, PDF 12-page
provenance and real local Auth/catalogue consumption remain necessary. The literal Compose
walkthrough was r1, not rerun r3; no QA13/MinIO acceptance was implied. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L3913-L3999).

<a id="sd01sd03-final-dataset-completion-and-author-self-audit--28-november-2026"></a>

**Final dataset, literal procedure and resource ownership (28 November).** [PR
#310](https://github.com/chi-thanh-nguyen/codemastery/pull/310) original `f2e8ede` on main `e76b375`
was author-completed with Claude assistance: 94 seed cases and 223 reverse-order cases passed after
two fixture defects, and literal README Steps 1–6 passed real HTTP/Flyway/MinIO readback. Independent
review `535cc6c` requested changes despite 94/460 passing cases. Six remediations passed final 146
seed/512 cross-suite; a preliminary cross-suite execution was interrupted and is not complete
evidence. Independent delta review `ca17dd9283d70fcdda3eef886b703b2914f06780` still found
IR02 partial/newIR 07–08. Final author lifecycle/ledger/IAM remediation passed 181 seed, 547 cross-suite
and 46 focused; mutation controls failed the intended 3 worker/4 loss-clearance/IAM-adoption cases.
Current-base/seed blobs `c46b627d25b92a8daa24664448f537573b533761` /
`c6f66508f86655712d56ec0808d77404e3db67b5` bind the final behavior. SD04/AD13/integrated QA05/QA13
and deployment were not absorbed. Codex follow-up retained Tai metadata with explicit consent; the
pusher remained chi-thanh-nguyen. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4000-L4396).

The original bounded authority/selection text is retained in the [decision
record](decisions/testing-contracts.md#sd01sd03-final-dataset-completion-and-author-self-audit--28-november-2026).

<a id="sd04-completion-and-author-self-audit--28-november-2026"></a>
<a id="pr-311-main-integration-and-independent-review--28-november-2026"></a>

**SD04 independent keys, loader namespace and used-quiz serialization.** [PR #311](https://github.com/chi-thanh-nguyen/codemastery/pull/311)
started `00020e4e30b0099837357ba041453887dc408b45` with main
`451eb96d0b09a49892c6f7ff8d082d024dcfc513`. Initial181 seed baseline passed;
new 20 cases gave five intended failures and one foreign-FK fixture error; namespace
two negatives failed. Author `3dcef258f270cadddb6b3b5cbd4bc33f83f4af25` passed 723 related
cases; `9b52fe2b5a05ba3b7033c6a45781e6da8209581b` refined the valid all-false unanswered
mask oracle for0%/50% outcomes. Independent `7324ac1` found residual public overload
attestation/conflict escapes and four ambiguous stems; reviewer fixes `40e34d9` /
`5aade49` were self-verified, including 105 independent Python checks and all 484IDs.
Default `40e34d9 clean verify` remains failed:1,307 unit pass/1,014 IT six failures,
121 errors; pristine `e14b168` also exhausted clients (935 IT/two failures/75 errors),
attributing the shared infrastructure limit rather than an SD04 regression.
A SQL-session sampler contaminated another run (1,016/one failure/249 errors), which
was discarded. Reverse-order partition at `5aade49` passed 906 IT in one JVM,
262 seed; it does not replace the failed default full run. Actual AttemptService
both-order races and unassessed AD16 reads supplement pure seed assertions.
Post-#311 merge used actual main `f83e3da0028fcdd83e3667dbf22ce4919021f5f6`
(equal tree to `eeb0c6b778367bc384900ab7ce58d30af72ba656`), normal integration
`952eb55563602df0606bc5da90a255f91e09773b`, consumer correction
`d817c027c951b46826bda43f235cf32da0f6b360`, tested tree
`385293ad24c32a6236de1ecf01417600a42b5bec`:12 unit + eightIT passed. Earlier 99-case rehearsal
is not relabelled postmerge evidence. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L17262-L17627).

### Course and Adaptive evidence

<a id="ft02-structural-fixture-verification--26-november-2026"></a>

**Structural fixture consumers (26 November FT02).** [PR
#295](https://github.com/chi-thanh-nguyen/codemastery/pull/295) baseline
`677a6df15f257dd7162f1979f7ec77326ab4a201` passed 14 FT02 structural tests and 24 combined cases
including 10 existing representation tests. They verify field/reference forwarding, builders,
defensive graph copying and null forwarding to production validation without Docker/Spring. Local
UUID sentinels are not approved datasets, and structural fixture construction is not Course
ancestry, CT36 evaluation or integrated Adaptive verification. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L2102-L2178).

**Course-owned reporting projection (17 November).** CO16 [PR
#249](https://github.com/chi-thanh-nguyen/codemastery/pull/249) after main `78e783d` passed 19 unit +
61 integration cases, including the foreign-Course progress regression. Runtime lesson_progress
SELECT qualification remained its own implementation gate at that revision. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6293-L6332).

<a id="co08-progress-completion-and-resume-verification--17-november-2026"></a>

**Progress/resume and runtime upgrade (17 November).** CO08 [PR
#248](https://github.com/chi-thanh-nguyen/codemastery/pull/248) after main `78e783d` recorded 683
unit + 221 integration, focused 52 + 12 and 70→71 integration cases. The pre-migration r4 consumer
initially failed on the absent column; corrected UPGRADE qualification passed. Preserve strict
trailing-JSON 400, mastery-skipped INSERT versus denied UPDATE behavior and corrupt Flyway-history
rejection. No new real production grant was applied. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6497-L6563).

<a id="co03-and-co14-course-persistence-and-configuration-guard-verification--21-november-2026"></a>

<a id="co06-instructor-authoring-and-administrator-course-handoff-verification--22-november-2026"></a>

<a id="pr-265-independent-re-review-remediation-and-ct40-structure-projection--22-november-2026"></a>

**Course guard, authoring and graph (21–22 November).** CO03/CO14 [PR
#262](https://github.com/chi-thanh-nguyen/codemastery/pull/262) `c570f76`→`2439f25` first failed a
full run with too many PostgreSQL clients, then passed 738 unit + 279 IT; independent guard findings
were corrected to 739 + 294. CO06 [PR #265](https://github.com/chi-thanh-nguyen/codemastery/pull/265)
`e69d521`/`274d196`/`8d9cbc9` progressed 746 + 297→746 + 310→752 + 316, with three failing-before
controls and CT40 snapshot mutation detection. AD07 [PR
#264](https://github.com/chi-thanh-nguyen/codemastery/pull/264) `f83237e` progressed 39 unit + 61
IT/778 + 307 full to 56 unit + 67 IT/808 + 335 full; seven unpaired-surrogate units and real HTTP 201
reproduced before strict 400. Savepoint/before-commit/dirty-state/reverse-edge and root-wait tests
use barriers rather than sleeps. Runtime r5 qualification is separate from applying any grant.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L7749-L8160).

**Mastery/history persistence (23 November).** AD06 [PR
#263](https://github.com/chi-thanh-nguyen/codemastery/pull/263) under ADR016 originally gave 20
integration cases with 11 failures/3 errors; fixed 26 unit + 20 IT and 966 unit + 408 IT full
verification passed. State-only upsert required r8 SELECT(state), demonstrated under the restricted
role. Matrix/containment/runtime upgrade passed, but that runtime harness had no AD06 HTTP caller
and no real database was provisioned. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L8292-L8349).

<a id="co15-atomic-lessonprogress-participant-verification--24-november-2026"></a>

<a id="ad11-adaptive-decision-rules-verification--25-november-2026"></a>

**Atomic Course participant, practice and decisions (24–25 November).** CO15 [PR
#285](https://github.com/chi-thanh-nguyen/codemastery/pull/285) final full verification recorded 1023
unit + 485 integration by actual testcase/Maven totals; XML root attributes undercounted 1021/481. A
sandbox 74 MockMaker-error invocation remains failed; authorized host rerun passed. Runtime 94 SQL/143
HTTP+upgrade probes did not prove AD13 or LD11 acceptance. AS07 [PR
#287](https://github.com/chi-thanh-nguyen/codemastery/pull/287) passed 167 unit + 12 IT and 1048 unit
+ 488 IT full, qualifying pure selector and restricted profile read without a production port
caller. AD11 [PR #278](https://github.com/chi-thanh-nguyen/codemastery/pull/278) passed 47 pure cases
/ 1063 + 485 earlier, then final 167 units plus 6 B8/24 persistence cases; no full final run was
claimed. Canonical order, mapped-only candidates, deterministic reasons and historical exclusions
retain their scoped contracts. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L8808-L9088).

**Placement/guidance and ancestry remediation (28 November).** [PR
#304](https://github.com/chi-thanh-nguyen/codemastery/pull/304) initial `463145ac` on main `e76b375`
integrated normally as `30ef07c`; 255 unit + 147 PG passed, with three original-source placement
negative failures. Diagnostic absence versus explicit Unknown, server-selected quiz and
newest-guidance-before-visibility were qualified; CT25 initialization stayed AD13-blocked. At review
`2b4ae3d2f591bdb9568a3857757bf407ec668e5a`, foreign published/hidden mappings needed
ancestry-before-visibility. Final 17 unit + 28 PG including five mapping cases passed; two old-source
negatives and a valid-hidden control discriminate the fix. Matrix/shell checks were not actual
runtime qualification, and r18 added no real grant. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L14088-L14417).

<a id="ad16-and-course-scope-author-verification--28-november-2026"></a>

**AD16, Home and Course producer verification (28 November).** [PR
#313](https://github.com/chi-thanh-nguyen/codemastery/pull/313) began at main `451eb96`/head
`78783a` and preserved normal merge history. Author verification passed 1306 unit + 403 PG, then
overlapping/final-source 136 unit + 61 IT including 22 AD16/39 Authorization; OpenAPI changed seven
metadata leaves only. The newest-row DISTINCT ON mutant returned 200 instead of required 500 and
failed its PostgreSQL oracle; its 10 passing unit cases did not replace that result. Earlier
incomplete 130-case run, 385 unit/one fixture failure and 289 IT/one missing test role grant are not
passes. Eight CT33 GETs, full skill population, ancestry, newest ties/no fallback, Home bulk and
execution-history audiences are qualified within their boundaries.
AD13/QA04/settings/notifications/frontend and open [PR
#312](https://github.com/chi-thanh-nguyen/codemastery/pull/312) remain separate; author evidence is
not independent acceptance. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L14418-L14624).

<a id="pr-314-ad08-completion-and-author-audit--29-november-2026"></a>
<a id="pr-314-independent-review-main-integration-and-savepoint-remediation--29-november-2026"></a>

**Settings/readiness and bounded transaction recovery.** [PR #314](https://github.com/chi-thanh-nguyen/codemastery/pull/314)
author implementation `ea3afcdc50827d4317ff77fbaad0b0237af7d2a5`, integrated parent
`98316d3546f99aa4f0a722a22bb1423eca1751c5`, passed 11 unit + 178 Flow + 26 persistence;
focused 123 + 39 Authorization + 2 Flow and12 + 3 hidden-history selections overlap.
Image `sha256:0202ad25e4e6c1a6972d434f05ca8e4fb8fb673525dfdad10fdaa8311f1af70f`
qualified27-relation r19, containment/runtime/upgrade. Broad330 unit had12 SMTP
failures; separate88 SMTP and three probes do not erase or explain them.
Independent incoming `6fa0c20014e9c26a52c07221c25b9bf8af54df51`, review tree
`3ec29161b06e6302574f802e37cbdee27d8a2cff`, found lost savepoint bounds (P1) and a
self-imposed 100ms oracle (P2). Author `6da7987100f0933dd7cfbb96130cb45cc5541ac9`
passed 477 unit + 302 PG; six new PG cases gave two failures on original production.
Auth testcase identities219 differ from217 suite header. Native timer1 PG and
SD04 rehearsal 99 PG at `9bdd4ffc49dd156bc267637c412a588ef6ae4c1b` remain separate.
Main differential330 unit passed; original SMTP cause remains unknown. Image
`sha256:4397df7c37b6237a0147e7e08b6b25113949f12e67fe8408f35e64ee9bf1b821`
passed runtime + upgrade; first containment exit2/empty output remains failed.
Later head `51b4d895f9666e6f2ca43f86f4eb7ac66e8f96b4` failed [job 141101716831](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46184650019/job/141101716831)
for two approved Compose names. `aa34a0780d75593e4e36b60272b3d923ed3ed68b` narrowly
corrected admission; actual-function policy-only harness passed controls, explicitly
HOST_PLATFORM_NOT_QUALIFIED. macOS preflight/socket limits supplied no Linux-native
or new hosted pass. New fixes are author-verified pending scoped independent closure.
[Sources](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L16327-L16519),
[independent delta](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L17028-L17261).

<a id="pr-321-ad13-and-ad10-completion-and-author-self-audit--29-november-2026"></a>
<a id="pr-321-final-independent-review-and-test-remediation--29-november-2026"></a>

**Real submitted-quiz mastery/progress and placement initialization.** [PR #321](https://github.com/chi-thanh-nguyen/codemastery/pull/321)
author `f84f402afdc809459e07995deab0130306f31e58` integrated main
`d7518c4f980c213498dc6694b53d0e8c27e40aac`:650 unit + 327 PG (292 outer/producers + 35 nested),
14 runtime checks using image
`sha256:a7b463f7295399a1d71685127ff17ebaa89cdf4dc110b2f82d95b831360e3587`,
consumer + upgrade and335-source/test/build equality manifest. Original foreign mapping
returned200 instead of500; metadata14/five-fail and hidden-rejection mutants failed.
Original Windows fullverify five failures/24 errors remains failed. Independent
incoming `82bdc38ba37d2507abdf168504034e8e2fd68734` received REQUEST_CHANGES;
production IR01/02 were independently fixed, while test corrections T01–04/D01
at `4cdc5f31f390233a2646d407720755bcdeb0bd14` are author-verified,257 production/build
bytes unchanged. Final650 unit + 339 PG means189 outer + 47 nested + 77 producer + 26 repository:
401 unit + 327 PG independent Phase A; 249 later units plus final 236 Flow/runtime 20 author
phase. Image `sha256:16ca96a653305ccfec575ad53e4617a88a4c322c252e3db477dd6c0532c14aea`
passed 20AD13 + consumer + upgrade,zero42501. Generic-subscriber/cleanup/full-snapshot
mutants discriminate the corrected oracles. The wrong empty SkillMapper location
is corrected to `SkillRepositoryImpl.toDomain`, not credited as an executed file.
[Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L18822-L19309).

<a id="pr-321-targeted-coderabbit-remediation--29-november-2026"></a>
<a id="pr-319-main-integration-and-ad321-final-d02-documentation-correction--29-november-2026"></a>

CodeRabbit incoming `f4bad82c5ac33406e0d1b65ad7bb3df5cdc375ed`, tests
`ab9c456bdf7f336c917338a734730f0d07bef556`, passed 33 listener + five V11/V12 PG;
old 27 listener gave eight intended failures, three witness/body mutants gave four
intended failures/fivePG plus NOWAIT positive. These overlap650/339, not another
38 distinct cases. AD321-FINAL-D02 corrected the delivered V12 overclaim: nonnull
submitted/correctness is not exact time/boolean sequence. Reviewer scratch at
`8d1637f9c153a7df54ea15c4ce7baa07223d63e9` supplied exact expiry + [true,true,false,false]
in two supplemental passes, excluded from269 product cases (33 + 236); original
REQUEST_CHANGES remains and no documentation-task rerun occurred. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L19310-L19474).

### Assessment and Interaction evidence

**Interaction repository placement and real-role behavior (18 November).** IN06.repo [PR
#250](https://github.com/chi-thanh-nguyen/codemastery/pull/250) after main `65d14ca` passed 17 unit +
14 IT. Old-adapter mutation produced four failures and one 42501. A first complete run failed client
exhaustion; after closing test context, 654 unit + 224 IT passed; a later combined tree with [PR
#248](https://github.com/chi-thanh-nguyen/codemastery/pull/248) `f50a156` and #249 `4204045`
passed 713 + 240. That compatible isolated role did not establish the entire deployed matrix or QA06.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6432-L6485).

**Audit and question-bank boundaries (20–24 November).** IN10 [PR
#276](https://github.com/chi-thanh-nguyen/codemastery/pull/276)'s original testing entry listed
coverage but no executed result; no pass is inferred. AS05 [PR
#259](https://github.com/chi-thanh-nguyen/codemastery/pull/259) `ee177bd` after `dfd816c` initially
passed 79 focused/792 unit while Docker 500 blocked integration, then 85 focused and 893 unit + 360 IT
plus r1–r6 matrix/runtime upgrade. Preserve strict body/storability, snapshot/race and column-write
mutation oracles without conflating container startup failure with product failure. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6795-L6926).

**Grading and quiz composition (20–21 November).** AS04 [PR
#258](https://github.com/chi-thanh-nguyen/codemastery/pull/258) after `e72d9fd` passed 12 focused
and 725 unit + 240 IT full; HALF_UP/defensive-copy mutants failed. AS06 [PR
#260](https://github.com/chi-thanh-nguyen/codemastery/pull/260) main `307e8c2`→`03b2a45` recorded 56
focused (41AS06), 8 HTTP, 766 + 248 then integrated 925 + 375/937 + 388, with actual rollback/snapshot
negative controls. A temporary 500 ms repository fixture was not production policy. Final
nonblank/body follow-up passed 88 + 44 unit and 9 HTTP without a fresh full run. External
quiet-wrapper 404 and initial fixture failures retain their original limits. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L7504-L7748).

<a id="in07-notifications--25-november-2026"></a>

**Own-notification REST and persistence (25 November).** IN07 [PR
#292](https://github.com/chi-thanh-nguyen/codemastery/pull/292) passed 14 unit + 14 IT plus
runtime/containment. Derived-ID idempotence, exact r13 update(is_read), owner-only marking and
concealment were tested; event producers, reminders and browser acceptance remained separate.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L9701-L9721).

**Timed attempts, completion gates and CT38 consumers (26 November).** AS08 original author
code-complete claim at `031dbffffd4d7f8c60570755354ec11e7eb056b5` was superseded by independent
REQUEST_CHANGES. Initial 254 distinct unit + 158 IT came from focused runs, not one verify; later 56
unit + 48 IT remained scoped. IR296-01/02/03 first remediation `10bcc9c` passed 119 SQL/36 denials, 97
release/rendered controls and 52 AssessmentIT, but independent review only partially closed 03.
Completion-gate tests reproduced 54 cases / 2 fail; final 62 passed and a 60-case mutation run failed 7
intended cases. MinIO CT38 baseline `a7da23a10ff78fd1650e442ede394bd26c4642ff` then qualified the
actual environment generator: ten mutations rejected, two smoke passes and 30/29/29 runtime checks
for Golithus/Chainguard/minimal. Explicit false/1000/2 are synthetic required inputs, not production
defaults. No exact archived candidate, operational scheduler/pool budget or multi-instance
timeliness was qualified. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L10510-L11012).

**AS16 producer qualification and independent review (27 November).** Original
`fdb7be41f13fa67a3b3d63f998e8d2cd3a3e2805` needed no production correction; final author 72 unit + 67
PG passed after earlier fixture errors. Independent review at
`257cea5f8e55c27eb1ebd32cf918641601c9ef28`, main `13d9ca7e58ead77ecc66efc8408199059d57588a`,
verified 12/12 producer units and A01/A02, APPROVE_AFTER_GATES: 72 unit + 67 PG plus one additional PG
probe and 11 AST controls (9 expected refusals/2 positive). Signed UUID ordering, latest per-skill
selection, populated foreign learner and SELECT-only role were independently checked. Zero-selected
invocation and sandbox attach error establish neither positive nor negative product evidence;
exact-head CODEOWNER/CI and downstream composition stayed separate. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L11960-L12241).

**QuizSubmittedEvent producer and independent review (27 November).** AS12 original
`550ff24972cb16be5f2387d71452b7f50fa494be` final author 86 unit + 76 PG passed after separately
retained negative/fixture runs; actual 244 production/63 test sources compiled. Common manual/expiry
finalizer flushes full stored capture before immutable 10 top-level/4 nested-field publication.
Independent review froze `b71af2d935016611f7322f82cac64b80885f6c12` against main
`e2106f68c612468f1d6e4eb5f86c086256010bc7`, passed 86 unit + 76 PG and APPROVE_AFTER_GATES for
code/tests; R01–R03 were independently fixed, R04 remained stale delivery prose only until body
readback. Old author mutation runs were not relabelled independent. Exactly one committed terminal
transition is not crash-proof exactly-once; actual Adaptive/Interaction subscribers and QA04
remained separate. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L12265-L12623).

**Q&A/moderation completion and independent delta closure (27 November).** The earlier
intake coverage declaration recorded no execution and supplies no PASS. IN06 [PR
#303](https://github.com/chi-thanh-nguyen/codemastery/pull/303) incoming `a8eea307` was normally
integrated with main `fe3160d5`; author 192 unit + 210 IT then 15 unit + 27 PG, 138
containment/36 denials and 205 runtime assertions passed. Expanded 448-unit selection had 61 failures and
stayed failed; one SMTP case failed equally on sampled main/incoming and passed isolated, leaving
the other 60 unadjudicated. Independent incoming review at `3ab9ee28cc267169f80f2f34e49041c4e102554c`
found deep/cyclic parent visibility, surrogate replacement and whole-body buffering despite 114 unit
+ 71 IT passing. Remediation 17 unit + 32 PG and 205 packaged assertions passed. Final independent
review at `b6887e239c72970a642de7c923fabeb3ec88c700` verified all three fixes, APPROVE_AFTER_GATES,
with 17 unit + 32 PG, 77 decoder cases and four real Tomcat/PG probes. Invalid-prefix consumption
fell 1048577→8192 bytes and >1.1 million valid reason characters survived; no constant-memory/body-cap
claim was made. IN21 Admin orchestration/FE13, formal CODEOWNER/currentCI/QA remained separate.
Task-specific contributor metadata and actual Codex implementation/reviewer provenance are
preserved. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L12624-L13248).

**Outcome reporting read (28 November).** AS17 initial `3bfc55cfe965f242249c7b8e817e34ede31bfda2` on
main `4ae384bd632bf4c6920b049cc155bc4a68576905` passed 78 unit + 5 PG; final 78 + 7 PG added
discriminating HALF_UP/startedAt/snapshot/role oracles. Truncation, context and tuple mutants
failed. Claude Code author work needed no new production behavior; no reporting REST/UI/QA06
acceptance or solution to the observed ~65k bind-parameter scalability limit was approved. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L13633-L13721).

**Conditional question coverage and fixture quiescence (28 November).** AS18 production/test
`e6b2c6a` passed 191 unit + 84 PG after incoming constraint error, plus nine endpoint cases.
Subsequent reviewed `c03bf2d`/metadata `6fce59d` still had fixture defects; final IR01/02
`26389e7`/metadata `5e22a57` passed 32 focused and 97 Assessment cases, with setup/order mutants
detecting leaks. Two independent views at `0feaddd` disagreed; the Leader selected IR03
outer-teardown fail-closed remediation, not retrospective acceptance. Final 35 focused (21 AS18 +
14 helper) and 757 full integration passed; old autocommit teardown failed all three new cases, missing
outcome/loss controls also failed. Shared admission fails after uncertain quiescence; the current
immutable multi-cause ledger is stronger than early single-token prose. These author results did not
independently close every earlier partial disposition or complete AD08/AD13/QA03/QA04. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L13722-L14087).

<a id="in20-pr-312-author-verification--28-november-2026"></a>
<a id="in20-pr-312-independent-review-and-remediation--28-november-2026"></a>

**Admin Course implementation and independent test remediation.** [PR #312](https://github.com/chi-thanh-nguyen/codemastery/pull/312)
author `0843fff73b39d1fcf7a1548fe6a9294f393db7ce` on
`e76b375caf10603c0e121b1eb3ba028b001e4610` passed 123 unit + 86 IT. Independent incoming
`3e9141196621b495ad222a07309bc1023c5a54ee` requested changes for interrupted worker
cleanup/fencing and weak literal-query/rollback/blocking/consumer oracles. Four
restored defects failed intended controls. Final131 unit + 106 IT passed; one additional
HTTP case passed separately, yielding107 distinct integration cases across two runs,
not one 107 case command. Actual AS18/readiness contention replaced the earlier
missing-consumer limitation at its proper later boundary. Runtime ceiling/grants
were unchanged; Windows path normalization was inspected, not natively run.
Reviewer-authored fixes are self-verified, not human/CODEOWNER acceptance.
[Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L15398-L15671).

<a id="in15-full-scope-author-verification--29-november-2026"></a>
<a id="in15-full-scope-independent-review-and-bounded-remediation--29-november-2026"></a>

**IN15 producer isolation and subscriber-oracle supersession.** [PR #320](https://github.com/chi-thanh-nguyen/codemastery/pull/320)
initial `394c6fb9997c81dd18950120a5f745bacbe79aa0`, main
`a57597be91f3fe9c4415bde727e2f65e41ede5d3`, author code
`91eb338c6a5810bf649ed5193288626effd20378` /
`13edb15f9d120000f9353987ffc71eb0cb338428`:416 unit + 675 IT and later 36 unit + 84 IT
selections overlap. Incoming `6e0a28f3c602f20a1eda415d89e0fcff2eca0600` received
REQUEST_CHANGES: runtime IN07 harness assumed two rows but legitimate producers
made seven; async callback RuntimeException could escape witness collection and
cleanup could mask original failures. Dedicated nonenrolled IN07 recipients and
full producer-row preservation plus catch-all callback/cleanup aggregation passed
final 195 unit + 93 PG (47AD13 + 38IN15 + 8 repository), after incoming 181 + 84. Two external
controls first falsely passed; corrected one fails directly and one fences later
cleanup, not two independent assertion failures. Independent receipt
`c5939fcf1c46d10a7de717ee77070979c107e5a4` verified IR01/02. Production listener blob
`dc8101f53abbb2c7c60f7f462698dc5de19dff6c` stayed unchanged. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L19723-L20074).

<a id="in15-targeted-coderabbit-remediation--29-november-2026"></a>
<a id="in15-focused-final-micro-delta-independent-review--29-november-2026"></a>
<a id="in15-late-coderabbit-dispatch-finding-and-bounded-author-remediation--29-november-2026"></a>

CR01–06 author increment passed 36 unit + 23 PG plus six external PG controls, but
independent `6019cb3525ea903a4790458797ae368eedba4076` left CR01 partial while closing
CR02–06 and raised source-envelope/probe-exemption CRDELTA01/02. Independent
`e7425dccf369ea477f7f9570eee03b17d0de66a2` passed 20 unit + 20 PG, five source-envelope
and three exact-probe mutants, and APPROVE_AFTER_GATES for that revision.
Late CRDELTA03 superseded overall CR01 closure: an ordinary or genuine Security
delegate could consume then remove itself during synchronous dispatch before the
old scan; two independent controls falsely accepted it. Latest author fix checks
before the real two-argument multicaster call and retains payload-identity repeated
publication/rollback failures. Four new controls passed; final selected 37 PG
supersedes overlapping20/22/36 counts. Earlier independent CR02–06/IR01–02 and
CRDELTA01/02 closures survive; **overall CR01/latest CRDELTA03 is author-fixed,
not independently closed**. Unchanged production is not a substitute for scoped
independent review of new material oracles. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L20075-L20562).

<a id="in08-pr-323-author-verification--29-november-2026"></a>

**Deadline reminders, actual runtime preservation and new test delta.** [PR #323](https://github.com/chi-thanh-nguyen/codemastery/pull/323)
initial `3ed99d115e7193b68af2bc94860e89ab703d72b5` against main
`41db49afbb00fb1058d40650caa984e65e982f4d`, implementation
`cdb8bad30d4eac57b72bd0f2ed8609815be137dd`, passed 1,503 unit + 35 PG
(23 reminder + 9 repository + 3AS09),98 release/26 stack/30 MinIO controls and real runtime
consumer + upgrade (two→three→six actual reminder rows); r19 adds no privilege.
Supplementary current-image checks remain separate from a cached older frontend's
401/403 mismatch. Compose F10 binds rendered effective reminder and quiz values;
F11 checks outgoing AU07 diagnostics before replacement. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L19471-L19722).

<a id="in08-pr-323-latest-main-full-scope-independent-review--29-november-2026"></a>

Independent actual-main merge `fd22713ef0e1d9b2e21444cb46e3da71fd44e43d` combines
incoming `5db582f9d7e501712bd3fc3b4b6c79b8e38b9d33` with IN15
`16c54a5d77fbdcba32745756bc20e667e91a8a72`.1,530 unit + 295 distinctPG passed,
including56 nestedIN15 that an initial outer selector missed and later explicitly
ran; do not add overlapping units twice. Runtime consumer + upgrade proves full-row
producer preservation, dedicated IN07 recipient, both permission gates;98 release,
26 stack,30 MinIO, 14 generated-input and 12 effective-override controls passed.
Production review was APPROVE_AFTER_GATES. Source comment claiming every Assignment
read is REPEATABLE READ is inaccurate: reminder discovery is READ COMMITTED and
admission joins the caller's write unit. Documentation reflects actual semantics
without changing source. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L20563-L20754).

<a id="in08-pr-323-coderabbit-test-remediation-and-e2e-budget--30-november-2026"></a>

Incoming `2c08730512b73287800a615910d84eae84a3a94f` then received four test findings.
Author remediation passed 96 unit + 97 PG (32 reminder + 56IN15 + 9 repository); ambient-input
positive45 unit + 14 PG overlaps. Four mutants expose constructor cleanup, post-INSERT
lock lifetime, ambient missing-input masking and2,048 statements versus one. First
constructor mutation produces one direct failure plus fenced cascade, not seven
independent failures. This new test delta is author-verified; prior production
review's no-further-review recommendation is superseded for it only. E2E
[46280422870/attempt1](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46280422870/attempts/1)
timed out 25m06s; [same-head attempt2](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46280422870/attempts/2)
passed 21m23s. Run46261527964 likewise timed out; distinct successful 22m15/22m18
runs justify suite25→40/job 110→125 without relaxing per-test assertions or cleanup.
Run46353783531's179 pass/fiveFE10 fail at 24.6m is an assertion failure the budget
change does not repair. Historical actionlint1.7.12 passed; there is no new-head
hosted E2E pass from this documentation work. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L20755-L20856).

### Build, infrastructure and qualification evidence

<a id="dp01-private-health-probe-verification--1-november-2026"></a>

**Private health probe (1 November).** Main `204483c` reproduced 401 for private health; corrected 468
unit + 167 IT and two negative-control failures established 200 UP / 503 when PostgreSQL stopped,
protected actuator/docs paths and actual local HTTP. No Azure VM, external access, linux/amd64
release artifact or deploy operation was qualified. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4397-L4416).

<a id="dp01-minimal-minio-server-qualification--1-november-2026"></a>
<a id="dp01-minio-console-hardening-verification--2-november-2026"></a>

**Minimal MinIO identity and Console controls (1–2 November).** The three-server suite initially
passed 24/24 locally, but native CI 41306581519 failed minimal directory permissions; corrected [PR
#126](https://github.com/chi-thanh-nguyen/codemastery/pull/126) `a23436b` run 41308772749 passed 24/24
each. Initializer-identity probes previously accepted copied mc or wrong dev base; corrected
layer/diff-ID/hash controls rejected those artifacts, followed by 24/24 each. The dated Grype 151→0
and verified supply-chain evidence were scanner/artifact facts, not security admission. Console-off
hardening then passed 26/26 each with CORS/model/copy-header rejection and only frontend 443 in the VM
model. Native root-layer inspection, actual VM/preflight and release-admission gaps remain as
recorded. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4417-L4533).

<a id="dp01-pre-release-security-hardening-verification--2-november-2026"></a>

**PostgreSQL image/volume and pre-release security (2–3 November).** Initial su-exec image
`sha256:f7cccf3d0c3f03268d18d1ca519bb1c23170cb65239b7ddad62972739af359bd` had zero merged-view Trivy
findings but retained old gosu bytes in OCI layers; flattening was then only an experiment. Foreign
glibc volumes exited 78 unchanged; the disposable 600-row dump/restore/amcheck passed. Later adopted
byte-clean image/reproducible mc source qualified 27/27 MinIO servers and 468 unit + 171 IT. One
frontend invocation passed 389/390 with an unattributed failure; 390/390 retry did not erase it.
Five-image provision/deploy paths stubbed archive/image/port/hostTLS checks and were not a real
release archive or Azure deployment. Second-pass r5 image identities and scanner residuals are
retained in deployment.md; the first-pass Docker socket permission change was restored 0660 and
operator checks repeated without mutation. No frontend rerun was claimed in that second pass.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4534-L4702).

<a id="dp01-independent-review-remediation-verification--3-november-2026"></a>

**Credential-length and trust-store fail-closed regressions (3 November).** [PR
#132](https://github.com/chi-thanh-nguyen/codemastery/pull/132) review `d6a4eeb` reproduced
a 5000-byte initializer secret silently truncated to 4096 and keytool exit 42 accepted by a negated
pipeline. Corrected boundary tests accept exact 4095/4096 bytes and reject 4097/5000 before mc, verify
UTF-8 byte limits/no argv disclosure, and run 13 uncached trust-store controls including
malformed/error/same-CN cases. Final 468 unit + 171 IT, 28/28 per MinIO server and 65 real-backend
HTTPS assertions passed. Linux host/archive/containerd/browser/rescan/signature/Azure qualification
was not newly supplied by this delta. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4703-L4767).

<a id="dp01-post-merge-security-requalification--3-november-2026"></a>

**Post-merge exact-artifact requalification (3 November).** Main
`0535ec4f3ad9939f532648a78296516e7e61801e` was compared with `b2984a1`. Six local index IDs and
saved platform-config digests remain separately catalogued in deployment.md. Dated Trivy 0.76.1
DB2026-11-03 and govulncheck 1.9.0 scans reported frontend 0 findings, backend 24 MEDIUM/4 LOW with no
fix, PostgreSQL/initializer 0 and MinIO one UNKNOWN GO-2026-5932; merged runtime fixes did not
eradicate inherited old library bytes or establish advisory reachability. Passed 468 unit + 171
IT, 390 frontend, 28/28 three-server, 126 stub/65 real HTTPS and ownership/volume/identity checks.
Optional browser invocation exited before execution because Playwright was missing; full
containerd/native-amd64/VM/security admission stayed unverified. Codex assisted the work. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L4768-L4927).

**Final recovery qualification boundary (9 November).** ADR009 Q01–Q09 retain actual resource/cut,
complete PostgreSQL/MinIO restore, key/encryption/provenance, publication/retention and
product/security obligations. Public DNS/read-only historical artifact checks and timed-out
SSH/HTTPS did not establish a VM/certificate/restore pass. RPO24h/RTO48h/capture 8h were design
targets, not measured guarantees. Later mechanism evidence refines only its named boundaries.
[Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L2795-L2818).

<a id="ct17-r2-executed-mechanism-qualification--10-november-2026"></a>
<a id="q03p6-focused-reproduction--10-november-2026"></a>

**CT17 r2 mechanisms and Q03/P6 reproduction (10 November).** ADR009 §9.5–9.6 preserves the actual
artifact hashes and fixture limits for the cold PostgreSQL/MinIO restore/CMS framing/publication/TLS
mechanism runs. Original excess PostgreSQL CREATE privilege invalidated P6, raw-empty CMS failed
until explicit framing, and CORS PUT501 remained a limitation; unavailable temporary harness paths
are not portable procedures. The separate Q03/P6 reproduction then passed 75 cases
including 42501/P0001/uniqueness/CHECK/FK after an initial cleanup-case failure,
finishing 09:39:59 UTC. Synthetic Flyway history/no sequences did not execute the Flyway engine or
full product restore. No cloud/VM/RPO/RTO/QA acceptance follows. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L5514-L5678).

<a id="fe24-ct34-r2-lifecycle-implementation--13-november-2026"></a>

<a id="sh07-e2e-ci-first-executions--13-november-2026"></a>

**E2E ownership and CI execution (13–17 November).** FE24 lifecycle revisions
`626e9f5`/`47f6f85`→`dcbf877`→`1b1e473` progressed 85→111→133→152 tests; final 152 passed on macOS and
Debian root/nonroot, with 17 old-source regression failures, real
signal/crash/stale-finalizer/concurrent-checkout controls and verified owned cleanup. Historical
all-project 53 pass / 4 skip/13 Firefox launch failures remain. SH07 [PR
#241](https://github.com/chi-thanh-nguyen/codemastery/pull/241) head `8f3be1d`, tested merge
`eca7a86`, run 43296414482 recorded 85 lifecycle/66 E2E pass / 4 skip on all five projects. Later head
`beb25e`, merge `a35b757`, run 43951662691 recorded 152/66 + 4. The signal-forwarding correction
reduced an observed orphan 53s→4s and bounded ownership-conflict recovery 48 calls; normal hosted Linux
execution was not hosted cancellation fault injection. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L5805-L6122).

**Intermittent E2E/bootstrap and WebKit sign-in failures (17–19 November).** [PR
#246](https://github.com/chi-thanh-nguyen/codemastery/pull/246) `aa6995d`/same-tree `be8bef0` had a
lifecycle race and an unattributed quiet build failure; focused 5/152 and later CI retry passed
without retroactively identifying the build cause. [PR
#253](https://github.com/chi-thanh-nguyen/codemastery/pull/253) `6b95699`/`d0a7d05` retained
distinct run 44289337659/44296326736/44247097650/44370098810 evidence: an earlier network cause was
unknown, later 429 was confirmed. Repeated 195 Linux + 104 macOS attempts did not reproduce the
earlier WebKit loss; two five-project selections gave 106 pass / 4 skip and 155 lifecycle. A stub exit
control changed 8/40 fail → 40/40; actual WebKit logs later showed nine 1–3 ms email losses after restore
and the fixed wait gave 960/960. The browser engine root cause remained undetermined; diagnostics
excluded credentials/session material. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6486-L6748).

<a id="focused-review-remediation--23-november-2026"></a>
<a id="independent-review-remediation--23-november-2026"></a>
<a id="phase-4-release-pipeline-verification--23-november-2026"></a>

**Release pipeline mechanisms (23 November).** [PR
#267](https://github.com/chi-thanh-nguyen/codemastery/pull/267) main `257a915` and
runs 45048852193/45049370417/45050651836/45058829044 recorded 21→28→32 tooling tests and 18/19/27
rehearsal checks of exact five-image candidates. Q01 pull-progress failure at `3a4158e` was
corrected by `3decdc3`. Scanner findings remain dated exact-artifact evidence in deployment.md, not
risk acceptance. Original all-historical-check/admission rules were later superseded by ADR015
A1/A2; real dispatch/promotion/deployment was not exercised here. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L8161-L8291).

<a id="release-admission-redesign-verification--23-november-2026"></a>
<a id="dp01-release-image-security-remediation-verification--23-november-2026"></a>

**Security inputs and admission redesign (23 November).** DP01 main `cc86c08`
exact-image/trust/foreign-volume checks reported Trivy 4 CRITICAL/28 HIGH→0/0, 80 MEDIUM→31, 13 LOW→5, with
the one UNKNOWN unchanged; no risk admission was inferred. [PR
#269](https://github.com/chi-thanh-nguyen/codemastery/pull/269) `b43ab1c`→`dee517c` passed 37→48→59
tooling tests and 26 rehearsal refusals, plus 16 bootstrap procedures/43 SHA controls. Trusted tooling
is authenticated independently from source and existing-destination markers never execute. Candidate
metadata run 45091629955 used synthetic admission context; actual admission/promotion remained unrun.
The historical path-filter mismatch is not a current check-state claim. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L8350-L8489).

<a id="latest-authenticated-ci-evaluation-verification--24-november-2026"></a>
<a id="review-remediation-f1-and-f2--24-november-2026"></a>
<a id="second-independent-review-remediation-n1-and-n2--24-november-2026"></a>
<a id="phase-5-ssh-deployment-verification--23-november-2026"></a>

**SSH recovery and authenticated latest-check evaluation (23–24 November).** Phase 5 ADR017
recorded 30 unit, SSH/recovery/containment and read-only real-VM preflight/source/capacity checks
(57.2GB available vs 2.8GB estimate); r4 was BLOCKED and r9 required upgrade. [PR
#274](https://github.com/chi-thanh-nguyen/codemastery/pull/274) incoming `ba2d7dcc`/base `e9d6da15`
passed 45 deployment + 59 release tests and six old-source negative controls, including an
arbitrary-root marker. Synthetic signed OIDC/full restore receipts do not establish genuine GitHub
tokens or production cloud/ACME/timers/RPO/RTO; rc1 source `1d0658`/tooling `e9d6da15` was not a
newly qualified r9 release. [PR #275](https://github.com/chi-thanh-nguyen/codemastery/pull/275)
`efda42f`→`a741dc6339f` passed 81→86→95 release tests, killed 18 mutants and retained actual-shell 8
before fail → 15 fixed executions. Live read-only `84d10a3` evaluation admitted 10 contexts:
VM run 45194866405 attempt2 superseded failed job 137762522469; equal-tree CodeQL job 137717841069 belonged
to `cac03de`. CI was deliberately not queried in the remediation itself; no candidate dispatch or
independent rereview was claimed. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L8490-L8807).

<a id="ci-package-index-remediation-qualification--25-november-2026"></a>
<a id="pr-293-powershell-extraction-order-regression-remediation--26-november-2026"></a>
<a id="pr-293-host-wrapper-pin-remediation-ir293-sec-01--26-november-2026"></a>

**Package-index, Maven integrity and PowerShell order (25–26 November).** [PR
#293](https://github.com/chi-thanh-nguyen/codemastery/pull/293) main `1e4c54b` old libexpat pin
exited 4; corrected clean-amd64 build, trust 13/stub 168/real 83/CA3 and full runtime/upgrade passed
after separately retained host/Alpine harness failures. Dated 25 Nov Trivy DB 13:07:24 reported
frontend 0 and backend 29 MEDIUM/5 LOW; inherited-layer eradication/admission was not claimed. Maven
bootstrap passed 10→18→31/32 Docker cases, both architectures, and full 1146 unit + 594→595 IT; quiet
unverified-launcher/sentinel mutants distinguish output from execution. `94118b6` CI recorded 114
pass / 6 skip but original SH05 attempt 1 remained unattributed. Host pin review `5bf8a62` passed 108
macOS Unix, 70 Ubuntu per architecture and Linux PowerShell 36/Unix-body 19; Retry-After observations
are historical external-response behavior. Extraction-order review
`a43c6626f47cbcfae95648c089a882040a7c9579` passed 108 macOS, 72 Unix + 27 PowerShell amd64 and 72 Unix
arm64 with early-extraction mutants rejected. Native Windows/cmd/NTFS/PowerShell 5.1 remain
unqualified. Sonar baseline 139705810941 had 38 S7688 and five S5332 issues pending separate
authority; HTTP test-network confinement was not automatic false-positive approval. Actual Claude
Code/Codex assistance is preserved by the dated source records. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L9722-L10139).

**Shared CI reliability and actual consumer generators (26 November).** Distinct failed attempts
remain attributable: 45845186528 (APK then digest-output oracle), 45845186426 (archive ENOENT then
APK), 45844066644 Central 429, 45834577950 storage then APK, 45849479517 release APK. Cold Central 429
also prevented cache export in 45855378142/job 140032235617; cache reuse is not outage resilience.
Final author qualification passed 1167 unit + 638 IT, 32 Maven bootstrap per architecture, 159 E2E
fixtures and 96 release tests. Full frontend 1052 pass / 14 fail remains failed despite 87 isolated
passes. Narrow checks remain separate: PR #294 typecheck/build; #295 70 unit cases; #297
47 unit cases; #298 135 discovered but unexecuted cases; #296 98 unit + 62 integration
and 46 Chromium passes / 2 skips; #279 14 passes / 5 skips and one WebKit 377/360
geometry failure.

ReadRecord suppresses ENOENT only, actual MinIO initializer precedes backend with separate
identities, and safe Bash 3.2 cache arguments/quiet-launcher sentinels are durable oracles. [Original
record](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L11013-L11166).

The 26 November Maven/recovery security-analysis record left ordinary S5332
issue adjudication with the Leader/security authority. Exact renamed/source issue
IDs were `AaIWP_jE02ZzFMqK9oxo`/`AaIL-_0KPWUT3T_MHBiC` (line 99),
`AaIWP_jE02ZzFMqK9oxp`/`AaIL-_0KPWUT3T_MHBiD` (102),
`AaIWP_jE02ZzFMqK9oxq`/`AaIL-_0KPWUT3T_MHBiE` (112),
`AaIWP_jE02ZzFMqK9oxr`/`AaIL-_0KPWUT3T_MHBiF` (300), and
`AaIWP_jE02ZzFMqK9oxs`/`AaIL-_0KPWUT3T_MHBiG` (305). Identical source
hashes/timestamps supported existing-issue attribution, not knowledge of Sonar's
internal rename algorithm. Internal test networking is not encryption; no False
Positive/Safe/risk disposition or threshold change was applied by that record or
this refactor.

<a id="pr-312-backend-resource-lifecycle-remediation--28-november-2026"></a>
<a id="pr-312-targeted-lifecycle-remediation--28-november-2026"></a>
<a id="pr-312-main-integration--28-november-2026"></a>
<a id="pr-312-integration-after-pr-313--28-november-2026"></a>

**Shared pool/worker/isolation repairs and physical teardown.** Starting
`5075c1a29dfdb6ccdf03f4144b93f3520269fbf9`, a complete1,323 unit pass/833 IT run
failed with 96 errors (`53300`), measured 94 clients including observer. Cached contexts
and pools, interruption/cancellation, failed SET/RESET ROLE and held-lock acquisition
were distinct causes. Initial corrected1,323 unit + 837 IT two orders passed, but
independent review of `c0f6924b438d55665599ed23ea0d124d85c8e5eb` retained partial
worker/role findings and added teardown-interception, DB-initializing log-child and
multi-loss-clearance defects. Final `15eef2ab395796c5e71d1bc81250fc232cc160d2` passed
1,323 unit + 846 IT in both historical and alphabetical orders, same testcase multiset;
observed peaks21/41 with all 27 pools closed, at most two live. Sampled peaks do not
replace physical worker/lease/PID oracles. Nine new cases cover four session states,
three real Jupiter teardown paths, no-DB logging and concurrent loss clearance.
The earlier `08P01` SSLRequest failure retained no unexpected byte/source trace;
synthetic X reproduces it while the owned real endpoint and unchanged JDBC modes
connect. Its origin remains unknown; it was not dismissed as environmental or
fixed by disabling SSL. Main merge `90e1140d9d40dd9557d589f2516f92604c6a95c3`
retained seed work; after actual #313/main integration incoming
`6d94927da8eb6de7a8678ce87f3231bf053d93bf`,1,334 unit + 344 selectedIT passed/all 12 pools
closed while FD01 remained open. [Sources](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L15672-L16118),
[main integration](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L16520-L16569).

<a id="pr-312-tinf-fd-01-direct-as08-settlement-remediation--28-november-2026"></a>

FD01 final code `b3361f0f497a328abb7224ab937816c6e42282e6` repaired unregistered
direct AS08 owners: outer teardown previously deleted13 primary rows while a live
transaction retained locks. Six new PG invocations/four restored-defect controls
qualified immediate registration, all-owner release and common physical gate for
13 primary + 10 managed rows. Focused77 and final clean1,334 unit + 1,008 IT passed; XML
headers1,332/1,004 undercounted testcase/Maven totals. All38 pools closed; a last
sample of ten clients is not a final-quiescence claim, separate Docker absence
readback closes resource evidence. Interrupted complete runs and JaCoCo
`Unknown block type 4c` remain failed. These are author fixes, no fresh independent
FD01 closure. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L16570-L16787).

<a id="pr-312-jdbc-lease-retirement-ci-remediation--29-november-2026"></a>

Hosted [run 46165475835/job 141041955673](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/46165475835/job/141041955673)
then failed two role cases at the tree-equivalent `437f128b` after
`0221539274efc5be678240fe1dad3032ba72a0a1`:1,334 units passed/1,008 IT twoerrors,
Hikari7.0.2 detached-entry NPE. A held-physical-close control reproduced four errors
on macOS; unpinned Linux failed once/ten. Mark-before-close retirement fixed the
causal race; settle-before-evict alone and abandoning idle transactions were
negative controls. Final six macOS focused,10×6 Linux focused + 123 storage and full
1,334 unit + 1,008 IT passed/all 38 pools closed. Reset25P02 remains primary with zero
spurious suppressed NPE. Local Linux arm64 Docker reproduces the mechanism but is
not native hosted x86 qualification; an unchecked SET ROLE creation theory was
not observed or fixed. [Source](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L16788-L17027).
