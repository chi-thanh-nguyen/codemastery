# Testing

Use this guide to choose and run CodeMastery's tests, maintain their fixtures and
find required verification evidence. [Setup](setup.md) owns local environment
configuration; [Release](release.md), [Deployment](deployment.md) and [Recovery](recovery.md)
own their respective operational procedures and qualification. [Testing decision records](decisions/verification-and-evaluation.md)
preserve the bounded approvals originally recorded here. Exact feature oracles
remain in their effective ADRs and approved test sources.

Implementation facts were reviewed at
`490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`; dated execution records below retain their
own revisions.

## Password, Reader and guidance presentation

In `frontend/`, run the focused component/security regressions:

```bash
npm test -- src/shared/components/refinements.test.tsx src/shared/components/MarkdownRenderer.test.tsx src/shared/components/presentation.test.tsx
```

They cover split/merge/reorder identity and focus, including incoming-order merge
ties and removal of a focused selected-entry action; nested syntax source/keys; worker queue cancellation,
timeout/failure fallback, source/clipboard fidelity, Markdown security and the
Lesson-only 80ch opt-in versus the shared 70ch default. `npm run test:browser -- --pr344 --engine all` uses the existing pinned
Playwright installation for public/auth, production Lesson and Instructor consumers,
responsive edges and Light/Dark/System. `--case "guidance navigation"` checks
entry versus page controls on Home, Course, Lesson and Teaching, including
44 px targets, source order, singletons, page resets and enlarged text. `--case "FJ surfaces"` selects native-frame composition, full-bar completion centring, connector continuity, landing hierarchy and typed inbox checks with controlled provider responses. Actual YouTube playback and its third-party network behavior require a separate live-provider check. `--playwright` selects an existing module;
`--out` keeps captures outside the source tree. The existing `--layout` selection
checks sticky clearance and aligned Reader/aside edges.

These controlled-response browser checks do not establish native Safari Password
AutoFill/password-generation integration, real backend persistence, assistive
technology output or independent acceptance. Verify native Safari with its actual
password-manager decoration; Playwright WebKit is not a substitute for that check.

## Manual deployment regressions

CI VM and Release qualify upload/image/environment binding, conditional headers,
NSG scope/cleanup, shutdown windows, checkout cleanliness and exact full-recovery
acknowledgement. See [PR #349](https://github.com/chi-thanh-nguyen/codemastery/pull/349)
for execution evidence and limits; use current-head CI before integration.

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
current V001–V014 migrations and Hibernate validates the schema. The
[test profile](../backend/src/test/resources/application-test.yml) disables the
general scheduler and supplies explicit disabled reminder (`false/1000/90/2`)
and quiz-auto-submit (`false/1000/2`) inputs, plus synthetic
password-recovery configuration; those values are test fixtures, not production
defaults. Consumers arrange ephemeral JWT values or isolated storage as needed.

Select a suite by the boundary it actually exercises:

| Suite | Principal responsibility |
| --- | --- |
| `AuthorizationIntegrationTest` | Configured security/MVC, authentication/session/recovery, IN11 user administration, role/resource admission, representation and no denied effects. |
| `CourseCatalogueIntegrationTest`, `EnrollmentIntegrationTest`, `repository/CourseRepositoryIntegrationTest` | Real Course queries/mappings, hidden-content filtering, progress/resume/authoring, root serialization and their distinct API/transaction boundaries. |
| `repository/AssessmentPersistenceIntegrationTest` | Question/quiz/assignment/attempt/answer persistence, runtime privileges, clock/lock races, finalized evidence and owned worker lifecycle. |
| `AdaptiveLearningFlowIntegrationTest`, `repository/AdaptivePersistenceIntegrationTest` | Course guard, conditional Settings/readiness/bounds, graph/mastery/history, placement and AD16 reads; QA03 integrated business flows use the flow suite. |
| `MasteryProgressTransactionIntegrationTest` | QA04 production submit/expiry atomicity, fault-stage witnesses, independent committed snapshots, answer durability and consolidated AD13/AD10 transaction regressions. |
| `FileStorageIntegrationTest` | Actual pinned MinIO and PostgreSQL, real RANDOM_PORT Tomcat transport, material/submission admission, streaming, compensation and commit uncertainty. |
| `InteractionAdminIntegrationTest`, `InteractionReportIntakeIntegrationTest`, Interaction/Notification/Audit repository suites | Q&A/report/notification/audit persistence, real Admin user/Course/report orchestration, reminder admission/locks and the nested IN15 after-commit subscriptions. |
| `SampleDataSeedIntegrationTest` | Real psql/Flyway, independently owned scenario databases, dataset/attestation/credential guards, rule-level evaluation and actual protected PDF consumption. |
| `SharedRestInfrastructureIntegrationTest` | Real MVC dispatcher/advice with test-only routes; no PostgreSQL or Auth security chain. |

QA04 consolidates PR #321's `Ad13QuizExecution` fixture and cases in the dedicated
transaction suite under [ADR011 §24's placement continuation](decisions/adaptive-learning.md#adr011-ad13-execution-mapping-ancestry-and-completion--29-november-2026).
QA03 retains guard, settings, graph, placement/guidance and read-flow coverage.
Its business scenarios author Course/graph/question/Quiz fixtures through MockMvc
and the production security/services, then start, save and submit real attempts.
They verify exact mastery/evidence, committed Test-out/history, remedial access,
assessment-generated contrasting learners and Course isolation. MockMvc does not
exercise a listening HTTP server or browser. The local rational policies are test
inputs, not production defaults. Profile-level evaluation, browser verification
and live demonstration remain separate obligations.
The shared submission fixture also retains AD13/AD10 diagnostic, ordering,
subscriber, admission and recovery regressions; they execute once. QA04 checks
full pre-existing rows, progress insertion/update, manual completion, Enrollment
reconciliation, uncommitted invisibility and exact V12 expiry/correctness.
Concurrency oracles identify the physical workers and Course-root blocking chain,
rejecting unrelated waits and downstream-first locks. Both threshold ordering cases
check production classification and resulting progress/routing. Repeated processing
compares complete committed rows and total quiz-publication counts; the subscriber
allowlist observes the actual quiz envelope before dispatch and retains failures across
rollback. A context without the recorder configuration verifies the application-selected
multicaster and subscribers. Report ordinary publication assertions from a result callback
after fixture teardown, so they do not falsely invalidate PostgreSQL cleanup isolation.
Run it without unrelated suites from `backend/`:

```bash
./mvnw -B -q test-compile failsafe:integration-test failsafe:verify '-Dit.test=MasteryProgressTransactionIntegrationTest'
```

[PR #299](https://github.com/chi-thanh-nguyen/codemastery/pull/299) owns execution
and self-audit evidence. Author verification does not establish independent QA or
CODEOWNER acceptance.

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
Concurrent logging probes retain the full event history for confidentiality checks.
After logging workers terminate, assert configured output/filter protection before
rebuilding output and its observer for the final application positive control;
a sink attached during reset is not a settled observer. Reassess the pinned Logback
snapshot-publication scheduling seam when upgrading that dependency.
Unknown creation/deletion acknowledgments do not establish ownership or authorize
adopting/deleting an existing bucket/user/policy. Track provisioning stages and
actual remote settlement; synthetic provider faults are not interoperability
proof. Keep suite-specific pools bounded and close private contexts. Flyway may
need a second connection during initialization: SH05's attempted maximum of one
failed before the corrected maximum of two qualified.

The notification saturation probe owns a private application context and two-connection
pool, with test-only acquisition, statement and socket bounds. Cancel pending work
and prove bounded worker termination before deleting fixtures; an unsettled worker
fences shared cleanup and subsequent tests. The exact delivery-count assertion runs
without a competing reader; ordinary reads verify recovery after the callbacks settle.
Gate the first admitted delivery before transaction acquisition while the other callback
completes. Callback and acquisition gates wait interruptibly for controller-owned release;
the delayed-controller case outlives the former worker deadlines without expiring them.
Require one admission skip and no subscription failure for those event IDs;
delivery count alone also admits an acquisition-timeout false pass. The Java caller
allowlist uses the JDK compiler with annotation processing disabled, including Unicode
translation and resolved invocation/member-reference identity; parse or resolution errors
fail the oracle rather than yielding an empty caller inventory.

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
Guidance focus regressions distinguish owned committed removal from explicit blur and
document departure; the completion harness includes Chromium Tab out of desktop Home.
The PR340 context/destination E2E journey traverses local Guidance entries and
independent server pages by authoritative href. Earlier-title ungraded Courses
place its target beyond the first Teaching page; prior-project notices remain
valid. Keep the exact Course/count, destination, role and read-state assertions.

### FE23 reporting verification

The colocated [API](../frontend/src/features/admin/reporting-dashboard/api/reportingApi.test.ts),
[hook](../frontend/src/features/admin/reporting-dashboard/hooks/reportingHooks.test.tsx)
and [screen](../frontend/src/features/admin/reporting-dashboard/pages/reportingPages.test.tsx)
regressions cover strict CT13/CT31/CT12 reads, nullable metrics, request ownership,
role/session loss, applied filters, paging, UTC dates and preview isolation. Existing
route/AuthProvider tests cover Administrator activation and role start behavior.
The optional browser harness accepts `--fe23 --engine chromium` for production
screens with controlled HTTP responses at the DESIGN widths and theme variants.
The focused FE23 journey in `e2e/tests/learner-flow.spec.ts` uses the existing
disposable stack and the same generated Administrator as FE20, CT12 status changes
and PostgreSQL-backed metrics/audit/search reads. Its catalogue-owned Courses record
population after publication and shift metrics page membership; target Courses are
located through server pagination. Run it from `e2e/` with
`npm test -- --project=chromium-desktop --project=chromium-mobile --project=webkit-mobile --grep "FE23 reporting"`.
Row assertions cover both tables and stacked lists; audit calendar bounds come
from the generated audit timestamps. Controlled-response
checks alone do not establish real-backend persistence; neither suite establishes
independent QA or release acceptance.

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
npm run test:browser -- --layout
npm run test:browser -- --navigation --engine webkit,chromium
```

`--exploratory` derives the production route inventory from the actual router and
checks that controlled-response scenarios cover every route pattern. It reads literal
route metadata with Vite’s TypeScript AST parser without executing the source;
unsupported expressions or public JSX children require an explicit harness update.
Whitespace and JSX comments are ignored; concrete scenario pathnames must resolve
to their discovered route ID. Controlled API delegates validate HTTP method/path
pairs, including membership GET/PUT/DELETE. It records
populated-state markers, API mismatches, page errors, geometry and screenshots
at desktop/mobile widths in Light and Dark. Creation, access-denied and Not Found
states supplement the route set. Inspect the images separately: a captured image
or geometry pass alone is not visual acceptance. `--case <substring>` (or comma-separated substrings) narrows a
focused rerun; the report distinguishes routes, additional states and omissions.
After text-size or layout changes, settle rendering before sampling header hit
targets; document scroll width alone cannot exclude overlapping controls.

`--layout` distinguishes initial tall-field entry from caret movement, including
collapsed selections at position zero and subsequent resize.

`--refinement` runs DESIGN r15 navigation, identity, Theme accessibility,
enlarged-text header/skip-link and Course Detail action regressions against production routes with controlled REST
responses, plus shared Q&A presentation. It supports `--engine chromium,webkit`
and `--case <substring>`; it proves presentation and interaction, not backend
persistence, real authorization, physical-device or screen-reader acceptance.

`--navigation` runs the DESIGN r16 navigation regressions on production routes with
controlled REST responses: back links and contextual returns (history step, no
document load, no added entry, canonical fallback after direct entry and reload),
restored view modes, tabs, search, page numbers and scroll (also behind a delayed
read), modified clicks and keyboard activation, the canvas outline in the frame of
a height change, and canvas reach rise, sink, slide and interruption sampled every
animation frame, a paused mid-rise frame checked by pixels in Light and Dark, jumps on
first paint, resize and breakpoints, and reduced motion. It supports `--engine` and
`--case <substring>`; like the other modes it is presentation evidence, not backend,
screen-reader or physical-device acceptance.

`npm run test:browser -- --navigation --case 'PR359 navigation' --engine chromium,webkit`
checks native sibling-route links separately from local segmented views, current
location, exact destinations, 44 px targets, narrow-track focus, native modified
activation and unchanged history/presentation restoration, across Light/Dark/System,
320–1440 px and enlarged text. Instructor cases retain
unsaved-edit confirmation; contextual returns remain a separate operation.
`fe14Authoring.test.tsx` also checks that direct-entry aliases accepted by the
router select the correct Course editor section, keep Content reachable and
retain all six canonical native destinations.

Authoring pagination regressions in `assessmentAuthoring.test.tsx` restore each
Questions, Quizzes and Assignments entry against fresh page envelopes. Cover valid
pages, a removed final-page record, several removed pages, zero remaining records,
course/session changes and aborted late responses. An out-of-range success reads
the last valid page once, keeps loading until that read settles and never flashes
a false empty state; a failed correction requires explicit retry.
Attempt history's held-read regressions in `quiz.test.tsx` likewise require loading
through a page correction, including zero remaining records; the superseded
read's completion must not announce an empty history.

`npm run test:browser -- --fe22-targeted --case 'segmented shared caller' --engine chromium,webkit`
exercises FE21 filters, FE22 filters and horizontal ViewRail as local button
controls, including exclusive keyboard selection, exact read counts and targets.

`--layout` runs only the DESIGN.md width-policy geometry checks (Lesson reader and
stacked aside, stacked row height, Form columns, landing section edges) on preview
screens and controlled production routes. Production Lesson checks cover long-code
text materials and copy reachability, Report lesson alignment, and short/long-reader
action reachability during scrolling, resizing, completion and recovery.
Production Quiz, Assignment and Lesson editor checks use long titles and short
landscape windows: the sticky save bar is on the first viewport, the header keeps
its 32 px and keyboard focus, forwards and backwards, stays clear of the sticky top
and save bars, as it does for Lesson Q&A focus under the Lesson actions.
Tall-field cases cover both scroll directions, clearance boundaries, retained-focus
resize and bar growth. Shell checks measure sticky-header clearance and native focus
scrolling; Lesson recovery covers successful, failed and superseded focus intent.
The Instructor authoring journey verifies Form
width, header separation and visible save actions at desktop/mobile sizes,
including Dark and System mode.

Without `--url`, it builds into a temporary directory with `VITE_API_BASE_URL=/api`,
starts a private Vite preview, checks its per-run readiness marker and removes the
owned build/preview. With `--url`, it makes no build and requires no marker.
Its `page.route` responses are doubles. Screenshots, accessibility snapshots and
`browser-report.json` establish only executed rows. `NOT EXERCISED` scenarios
remain distinct from passes; an engine launch failure is not a passing run.
Preserve the harness's documented WebKit `no-preference` emulation exception
without treating it as whole-engine coverage. Geometry, DOM semantics and sampled
contrast do not establish human screen-reader or full accessibility acceptance.

`npm run test:browser -- --completion --engine chromium,webkit` checks the production
Home, Course, Lesson and Teaching compositions with controlled owner responses in
Light and Dark at 390 and 1440 px, with reduced motion, native targets, retained
pager focus, explicit retry, long titles and hit-tested access to the last aside
action. It rejects an unsupported `--case` filter. It does not establish backend,
physical-device or screen-reader acceptance.

`NotificationRepositoryIntegrationTest` covers the notification and Up next
persistence: V009 → V013 migration preserving a legacy read row, V011's orphan-Quiz
negative control and atomic V012 validation, closed-shape constraints, immutable
metadata, deduplication, foreign-account concealment, unread typed-activity paging,
grading and question counts, and the deadline, result and reply projections (no
notices, completed membership, latest submitted results, hidden or bound Lesson
admission, Course filters). `InteractionAdminIntegrationTest` covers the real
after-commit producers. Strict client tests cover every destination kind, malformed
metadata, native links and explicit read controls. The `PR340` journey in
`adaptive-flow.spec.ts` uses real publication and submission producers on the
managed disposable stack, marks every notice read before checking the
existing-resource cards, and checks two owned Course populations and the Lesson,
reply and quiz-result destinations.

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

Coordinated infrastructure tests share `fixtures/registry-test-helper.mjs`. It
uses the effective OS account home, preserving the coordinator's path spelling
and ignoring `HOME`. Each reservation holds a `fixture-owner-*` directory in the
private account registry until its own record and lock are removed. After a hard
stop, retain that directory. Its private `reservation.json` records the original
key and owner-directory name and is flushed, with its parent directories, before
either registry entry is created. The initial record and stable record lock carry
the same test-only proof; a seeded inventory records the fixture checkout identity.
For manual reconciliation, first establish that the fixture process and its
children have exited and no resources remain. Validate the same-account private,
ordinary marker and use its original key for `runs/<dev>-<ino>.json` and
`runs/.<dev>-<ino>.json.lock`; do not recompute the key from a device number that
may have changed after reboot. Require matching fixture proof in the lock and
either matching placeholder proof or the fixture checkout identity in the record.
Remove only positively identified fixture entries, marker next and directory last.
Preserve missing, corrupt or mismatching evidence; the marker is not permission to
delete another reservation. Never bulk-delete registry state or reclaim a genuine
incomplete run this way.

The [configuration](../e2e/playwright.config.ts) defines desktop Chromium, Firefox
and WebKit plus Pixel 7 Chromium and iPhone 14 WebKit, with no retries. Defaults
are a per-run disposable backend/PostgreSQL/MinIO, exact built image IDs, a private
network, generated synthetic accounts/secrets and a production frontend build.
Tests implement CT19 L-A1–L-A5 and L-N1–L-N4 in `learner-flow.spec.ts`, alongside
Instructor authoring, submission/grading, Admin Courses/Reports and FE10 quiz
journeys in their owning specs. [`adaptive-flow.spec.ts`](../e2e/tests/adaptive-flow.spec.ts)
covers the FE12/S9 diagnostic-to-mastery journey, committed mastery/progress/guidance
transitions, native graph interaction, responsive/theme behavior and lookup-free cold results.
It also covers FE09 canonical placement Skip, Course/Lesson guidance and
server-selected Recommended practice, keyboard entry without automatic Attempt
start, adaptive-off suppression and retained Test-out completion. Concurrent
mastery changes must recover through fresh workspace/projection reads before
practice is shown again, without replaying mutations or remounting admitted
Lesson content on transient failure. Canonical access/unavailability refusals
must remove stale content/actions; optional advice refusals remain nonblocking.
Completion settlement before the next render must leave advice recoverable.
Controlled transport cases remain distinct from producer-backed
integration; warning dismissal must be checked in the rendered browser, not only
by the presence of a `hidden` attribute.
The same spec implements CT35 r2 A-1–A-4 using per-test Journey Courses and the
explicit `weak 1/2`, `mastered 4/5`, `minimumQuestionsPerSkill 2` policy. Fixture
readback checks the five-skill topology, ten-question bank and eleven published
Quizzes. Oracles bind mastery, Test-out completion, guidance and practice to the
authored identities and fixed contract reasons, including the absent-Medium fallback.
Skip checks distinguish API projections from direct counts in a read-only PostgreSQL
transaction after canonical checkout/registry, live coordinator/runner/worker, fence,
pinned local daemon and immutable container checks. Browser and REST targets must
match the live preview control channel and owned backend port, with the backend and
PostgreSQL on the recorded network; PostgreSQL mounts must match owned volumes.
Initial browser request URLs outside the admitted origins are refused.
The Leader-authorized exception in [PR #298](https://github.com/chi-thanh-nguyen/codemastery/pull/298)
to CT19's direct-SQL restriction is
limited to CT35 A-3's read-only counts on this disposable PostgreSQL; it permits no
learner-state provisioning or writes. Profiles use
Playwright-owned contexts and the production sign-out/sign-in flow.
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

**Shared catalogue isolation.** `@catalogue-reader` cases take the run-owned
shared kernel lock; non-journey `@catalogue-writer` publishers retain exclusivity
through cleanup. Register each Course immediately with
`catalogue.track(id, ownerHeaders)` and call `catalogue.recordPopulation()` after
publication. Owned titles must sort before `~E2E Journey ` under `COLLATE "C"`.
CT19/CT35 Journey Courses instead follow
[ADR013 §7.2](decisions/verification-and-evaluation.md#adr013-72-ct19fixtures):
publish without that lock or per-Course cleanup, use the required prefix, exclude
`foundations` from title/description and leave prerequisite text null.

Exact population checks apply to the stable non-journey prefix. Journey Courses
may interleave within the growing suffix; they need not append in publication
order. The `catalogue-population` attachment records `fixtureRelative`. Scans
validate pagination, identities and title/UUID order, reject observed decreases,
and permit repeated Journey identities only with intervening growth and the same
title. They inspect the initial page bound (at most 1000 pages), with a 30-second
scan budget and reads capped at 10 seconds. Additional suffix pages cannot conceal
a prefix-owned Course; this is not an atomic or global snapshot of that suffix.

Cleanup hides each registered Course through its owner API, verifies public 404,
and excludes all IDs hidden so far from every scanned row regardless of title.
Rows shifted beyond the initial page range are outside that scan. Non-journey
identities and titles are preserved except those hidden. Cleanup attempts all
resources and retains baseline, original, cleanup, reporting and lock-release
failures. Worker-pipe death releases the kernel lock; there is no age-based
takeover. External targets acquire no lock and run no cleanup. See
[catalogue isolation](../e2e/fixtures/catalogue-isolation.mjs) and its
[regressions](../e2e/fixtures/catalogue-isolation.test.mjs).

**CT19 oracle maintenance.** Preserve the
[selected scope](decisions/verification-and-evaluation.md#adr013-ct19--learner-e2e-suite-f20)
and later session/authoring regressions. Resume targets a visited Lesson distinct
from the first/completed and canonical-next Lessons. Quiz persistence and results
cover every expected question identity and option vector, partial multiple-choice
is incorrect, and the timer follows the actual attempt deadline. Assignment checks
a generated PDF, a protected byte-identical storage round trip, the opaque grading
precondition and event-derived notification. Q&A checks the exact parent/reply and
report target, receipt and reply-derived notification. Case inputs belong to
[setup](setup.md#disposable-e2e-storage); execution/review evidence stays in
[PR #266](https://github.com/chi-thanh-nguyen/codemastery/pull/266).

**Catalogue snapshot totals.** The Leader's explicit 3 December 2026 PR #338
amendment to [ADR013 §7.2](decisions/verification-and-evaluation.md#ct19fixtures)
reconciles the former cross-request “same N” wording with PR #266 D-02:
each page's count and range use that response's total, and page 2's total is no
smaller than page 1's. Journey publication can occur between reads. Exact fixture
order, identities, search/filter and hidden-resource oracles remain unchanged.
Documentation and author evidence do not establish independent acceptance or
CT20.F evidence on the exact release commit.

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
uses Node 22 and runs `npm ci --ignore-scripts`, `npm test`, `npm run build`.
[CI E2E](../.github/workflows/ci-e2e.yml) uses Node 24 and the
[CT34.ci r3 execution model](decisions/verification-and-evaluation.md#adr008-ct34ci).
A planner runs infrastructure regressions once and discovers the complete current
inventory through lifecycle ownership. Four partitions cover all five configured
projects: Chromium desktop/mobile together, Firefox desktop, WebKit desktop and
WebKit mobile. Each additional WebKit project also gets its own partition.
At most four independent hosted jobs run concurrently, with one worker
per disposable stack. Frontend and E2E dependencies are installed with lifecycle
scripts disabled, as in the frontend image build; each job installs its pinned
engine and OS dependencies through the locked local Playwright CLI. The CI
planner/qualifier uses `/usr/bin/git` and `/usr/bin/python3` on the qualified
macOS/Ubuntu hosts. External target/image/account
overrides are cleared. Every partition rediscovers
the full inventory, matches the plan digest, admits its engine/project selector and verifies exact test identities,
parameterizations, authored skips, substantive project execution and completed
ownership/cleanup. Discovery uses only the disposable fixture's non-secret flags;
it does not start an application stack.

The sole required `E2E` aggregate runs with `always()` and requires both the planner
and every matrix expansion to succeed. It checks the complete current-attempt
GitHub job listing, including retained prerequisite outcomes, rather than trusting
the matrix wrapper result alone; only this job additionally needs `actions: read`.
`fail-fast: false` preserves failure and cleanup evidence from other partitions.
Partial reruns retain GitHub's run/attempt provenance and rerun dependent jobs;
each newly executed partition creates its own fresh discovery snapshot. The existing
release verifier still authenticates the latest `E2E` job evaluation. No report artifact is shared
between jobs; plan outputs contain only partition IDs, engines, project selectors and an inventory digest.
If retained prerequisites are absent or inconsistent in GitHub's attempt listing,
the gate refuses them; rerun all jobs instead of combining local evidence from attempts.

Each browser suite retains its 55-minute budget within a 140-minute job. Explicit
step budgets sum to 128 minutes, leaving 12 minutes of outer margin. The planner
has 18 minutes of explicit steps within 30 minutes; the aggregate is bounded at
five minutes. Both discovery and browser jobs perform independent eight-minute
`always()` recovery; only ownership-conflict exit 2 is retried. A browser job
additionally qualifies results after recovery. Runner loss can prevent best-effort
cleanup. Per-test limits and zero retries remain unchanged. Source-free Maven
layers retain their existing key and consumers; every stack still builds the
checked-out application. Fixed-name numeric phase timings and per-project test
durations support later workload qualification without logging operation inputs,
results or errors. Informational summaries distinguish discovery-only evidence,
unavailable execution reports and partial execution (including tests that did not run).
Discovery cancellation is forwarded to its coordinator, and the wrapper waits for
finalization; independent recovery remains bounded. Budgets and projections are
not performance guarantees.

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

`AdaptiveProfileScenarioTest`, `ScenarioLoader` and `TestClockConfig` remain empty.
AD08 Settings and AD13
submitted-quiz orchestration have executable owning tests, and
[`adaptive-flow.spec.ts`](../e2e/tests/adaptive-flow.spec.ts) covers the FE12/S9
journey; neither completes the separately owned CT35/CT36 profile scenarios.
Integrated profile reproducibility, formal QA, human AT, physical-device,
deployed HTTPS/external access, exact production-image admission and operational
recovery still require their own evidence.

CT19's bucket and explicit upload-limit inputs are reconciled in the shared
fixture; [setup](setup.md#disposable-e2e-storage) owns their current values.
That configuration change alone does not establish full CT19/QA08 acceptance.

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
§9](decisions/verification-and-evaluation.md#adr014-9-ct14-session-2026-11-16-r1--verification-obligations)
for the effective session matrix. Cover cookie attributes/digest-only storage,
rotation/grace/replay, account locking/reset, the ten-session cap, current-account
admission and opposite-order account/session races. Use actual User/session locks
and independent committed reads for concurrency claims.

Frontend tests must distinguish old/public/current 401s and session generations.
Auth timing regressions hold server JWT timestamps fixed while changing device
clocks, exercise login/bootstrap/renewal, and deduct request/coordination delay
without extending the issued lifetime. The real-backend mailbox suite uses the
same newly registered account with normal, slow and fast browser clocks; backend
future-iat/expired-token rejection remains a separate unchanged oracle.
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

Auth timing regressions independently control wall and monotonic clocks: post-login
clock changes must preserve the original deadline, transport ownership, renewal and
retry schedule. OTP resend countdowns retain their full duration across clock changes.
Wake checks cover paused monotonic clocks, overlapping signals,
refusal and sign-out; login/refresh responses require a canonical session UUID.

#### Transactional Auth email fixtures

[AUTH-EMAIL-2026-12-07-r1](decisions/authentication.md#transactional-authentication-email--7-december-2026)
requires real PostgreSQL transaction/lock tests for proof consumption, persisted
wrong guesses, cumulative limits, concurrent creation/reservations, quota denial
without replacement, restart, rollback and disabled configuration. Use
`AuthEmailIntegrationTest`, the registration cases in `AuthorizationIntegrationTest`
and `AuthEmailSettingsTest`; these fixtures never activate a production bypass.
`AuthEmailIntegrationTest` owns a unique database inside the shared PostgreSQL
container. It verifies that database identity before its whole-ledger quota resets;
other classes keep their original database. Teardown settles every registration
worker after prior queued tasks, or quarantines and proves termination before any
fixture deletion, including when mailbox waiting fails.

PR #359 verification regressions retain those isolation boundaries. Exercise
unknown, foreign, expired, exhausted and wrong proofs without allocating arbitrary
counter rows or spending another challenge’s allowance. Compare public request,
resend, invalid-proof and login responses across synthetic account populations;
hold recovery work in a test-owned queue before any delivery. Bounded timing
samples are diagnostics without pass/fail latency thresholds: interleave cases,
exclude fixture setup, retain generic responses and report environment limits.
They do not establish production exploitability or constant latency.

From `frontend/`, `npm run test:browser -- --pr344 --case PR359 --engine chromium,webkit`
selects the focused verification-field, Guidance, inbox and Theme regressions in
the existing harness. Check native value/selection and explicit submission,
retained OTP on resend, three themes, narrow widths/enlarged text, header event
times, unchanged resource titles, neutral unread hierarchy and popup geometry
during actual scroll events. The existing `--case 'PR343 aside'` scenarios cover
bounded scrolling and history restoration. Inspect captures as well as geometry;
WebKit is not direct Safari, OS AutoFill, assistive-technology or device acceptance.
The CT19 L-N3/L-N4 notification journeys require the persisted event-derived row,
its accessible Unread heading, visible unread dot and explicit Mark as read action;
they do not require a separate visible Unread pill.

`npm run test:browser -- --pr344 --case 'PR359 Selected skill' --engine chromium,webkit`
checks the shared Graph/List panel at 320–1440 px in all three themes: native
relationship disclosure/navigation, preserved evidence, full Lesson/status groups,
wrapping, alignment, spacing and keyboard focus without extra API requests.
The real-backend FE12 journey opens Skill connections before measuring and
following its controls, retaining computed CSS and rendered 44 px checks. CT35
A-1/A-3 verify each related Lesson's exact title, native destination and complete
accessible name, including its own progress and recommendation tags.
After a cold Mastery Map entry, FE12 follows the canonical contextual return to
Course Path, its outlined Assessments link and the Quizzes segmented view before
opening the exact practice Quiz. Both transitions must retain the same document;
Mastery Map and Assessments must not regain Course-section sibling groups (D33-1).

`npm run test:browser -- --theme --case 'Theme menu:' --engine chromium,webkit`
selects the shared Theme menu state checks: transparent 600-weight selection with
a trailing check, neutral hover/focus, keyboard outline and trigger-focus restoration.
Case selection precedes each scenario's browser setup; excluded scenarios perform
no context creation, navigation or capture. Runtime and console-error checks still
apply to every executed page, and an unmatched filter fails the run.
Omit `--case` to exercise the complete shared Theme matrix, including persistence,
live System changes, compact controls, popup placement and forced colours.

`infrastructure/testing/auth-email/` supplies a lifecycle-owned SMTP sink that
requires STARTTLS and AUTH, with per-run synthetic credentials and certificates.
Its mailbox decodes the actual `text/plain` MIME body (including charset and
transfer encoding), retaining single-part compatibility and envelope-recipient
ownership. `capacity.py --transport-only`, run inside the owned sink, also checks
single-part/alternative messages, UTF-8, quoted-printable/base64, subject, proof
extraction, sequence and freshness; HTML and attachments cannot supply the proof.
`AuthServiceTest.PasswordRecovery` covers serialized MIME for both fixed templates,
sender identity, exact code/fragment preservation, escaping, equivalent guidance,
the HTML-related MIME part, exact packaged PNG/constant CID, base64 transfer
and the existing sink DATA-size bound
under the [format amendment](decisions/authentication.md#transactional-email-presentation--8-december-2026).
The frame-paint regression compares its inline image/solid fallbacks with the
packaged PNG ground. Render a separate forced-recolour case with dark media
queries removed and CID pixels preserved; retain the failing old-frame control.
This models the reported Gmail iOS failure, not the client's full rendering engine.
The fluid-canvas regression rejects the old desktop/Outlook width clamp; check
message-pane widths beyond 600 px as well as the mobile widths in DESIGN.md.
Check that each unsolicited-request notice remains inside the content/frame after
its divider, including with stripped CSS. Refined plain/HTML copy must retain the
registration proof prefix, issue-based expiry, earlier registration cutoff,
same-browser/private-code guidance, no-account-created statement and exact reset URL.
For OTP typography, verify exact six-digit selection and balanced centring at
mobile/desktop widths and with the stylesheet removed; retain a single text node.
Repeat at 200% text size: the message must not overflow, and the labelled OTP
region must remain keyboard-scrollable without splitting or shrinking the code.
Recipient refusal includes MIME groups (even empty or single-member groups);
one address object alone does not establish one SMTP mailbox. Missing/unreadable
brand assets must submit nothing for either purpose, without retry.
It runs as non-root. Its transport probes require remote rejection of TLS 1.0/1.1,
verified TLS 1.2/1.3, and refusal of plaintext/unauthenticated/wrong-key submission.
Runtime-role/ingress tests and managed sample-data use the same fixture. The
runtime-role test also exercises 50 concurrent synthetic requests; that isolated
capacity check does not establish provider throughput or a production SLA.
Deploy configuration rejection tests run with Python optimization both disabled
and enabled; quota, TTL and secret-independence checks must not rely on `assert`.

The disposable E2E stack defaults to owned loopback HTTPS, with a temporary
frontend certificate, same-origin API proxy and verified backend-to-SMTP trust.
Browser request observers and cookie-based API clients use that proxy origin;
bearer-only fixture clients may use the separately bound loopback backend. The
private preview identity reports its actual HTTP/HTTPS listener and target admission
retains the exact scheme, port, process, daemon and resource-ownership checks.
`E2E_EMAIL_HTTPS=false` retains HTTP for lifecycle stubs; external targets keep
normal TLS verification. External targets skip Learner/proof-dependent cases;
no registration email may be requested before an owned loopback mailbox is validated
and snapshotted. Proof clients ignore retained messages predating that snapshot.
The SMTP certificate/key remain private in the owned container across restart;
container removal retires them. To run the mailbox-to-form flows:

```bash
cd e2e
E2E_EMAIL_HTTPS=true npm test -- auth-email.spec.ts --project=chromium-desktop --project=chromium-mobile
```

The focused suite reads OTP/reset proofs through Node, disables automatic
trace/failure screenshots and captures theme layouts before entering a code.
It checks actual signup/sign-in, fragment erasure, reset and replay rejection.
Do not attach mailbox contents or proof-bearing artifacts. Local sink submission
proves neither Resend authentication nor real mailbox delivery; independent QA,
protected integration and deployment acceptance remain separate.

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
completion, leave and visit races. V008-to-current real-backend upgrade tests
derive the expected successful migration count from the contiguous source inventory;
the historical V008 stage remains explicit. Verify the reviewed pre-migration
deferral and complete post-migration matrix, rejecting history/drift. Recovery
preflight tests cover the V009–V013 notification cutover states and refuse an old
V009 release after V010 commits, before any image-only rollback.

The Course atomic participant accepts only the permitted caller transaction,
Course marker and ordered Enrollment/progress scope. It never relabels an already
completed manual row and rolls back with its caller. CT33 learner reads use their
approved read-only REPEATABLE READ context, not a root lock or a mutable snapshot.
Owner/Learner structure projections preserve canonical order, role-specific
visibility and ancestry, and fail safely on corrupt mappings instead of repairing
or partially returning a graph.

### Assessment evidence and execution

[ADR007](decisions/assessment.md) owns question/quiz immutability,
start/save/submit/expiry and stored evidence; its amendments own execution markers,
AS18 coverage and event shape. Preserve closed JSON, duplicate/trailing-token and
strict text/storability checks after the exact access/media/query/body stages.
Count/page share one snapshot; column-targeted updates must work under the actual
runtime privilege matrix. Full membership replacement and failure rollback require
real PostgreSQL, not only mocks.

For BE-F006, run `AssessmentPersistenceIntegrationTest` with the real PostgreSQL
fixture. Its learner snapshot checks the selected Attempt and score per Skill,
including a shared capture and a second batch at 101 Attempts. Check Hibernate
statement counts and managed entities independently. For BE-F007,
`FileStorageIntegrationTest` checks visibility before pagination and rejects
invalid published text outside the requested page. Neither check measures latency.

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

[ADR010](decisions/assessment.md) owns the B5 oracle matrix.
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

FE20's colocated API tests exercise all three CT12 user operations through the
actual shared HTTP transport, including exact decoding, target correspondence and
the two allowlisted protection details. Hook and page tests cover independent
read/write ownership, session replacement, synchronous confirmation admission,
directory reconciliation and uncertainty retained through failed reads. A lost
write response requires a successful read and explicit review before new writes;
the read never proves the earlier write committed. The local 30-second liveness
budget does not cancel a server transaction. Same-session route departures retain
only a memory-only recovery receipt, with no account data. The colocated transport
witnesses use the real feature client and shared HTTP client to distinguish
session-owned refusal from obsolete data, stalled error bodies and pre-deadline
snapshots. Deferred commits demonstrate that acknowledgment proves no server
termination or ordering; full reload and session replacement lose the receipt.

From `frontend/`, `npm run test:browser -- --fe20` uses controlled REST responses
for S24 responsive, theme, keyboard and recovery checks. From `e2e/`,
`npm test -- tests/admin-users.spec.ts --project=chromium-desktop --workers=1`
exercises the production UI and IN11 on the lifecycle-owned disposable stack,
including next-request role authority and lock/unlock session behavior. It skips
external targets. Generated Administrator credentials stay in the runner's
environment; they are never configuration for a shared deployment. Execution
results and limitations belong in PR #325, not this coverage inventory.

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

FE19 regressions are colocated in `learnerInsightsApi.test.ts`,
`useLearnerInsights.test.tsx` and `learnerInsights.test.tsx`. Cover closed DTOs,
response identity, graph integrity, answer masks without keys, out-of-order
success/failure, sheet close/reopen, session replacement, Course/Attempt/history
pagination boundaries and one FE14 Course read across routed list/detail views.
`adaptive-flow.spec.ts` owns the disposable real-backend Instructor insight
journey; controlled frontend responses alone do not establish that integration.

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
ownership while the same session generation remains live, including response/body
completion after the dispatched bearer expires. Test cancellation on logout,
replacement, live session expiry and superseded feature requests independently;
do not replay a request on renewal. See [session ownership](decisions/frontend.md#ct16auth--memory-session-and-concurrency).

Moderation GET/PUT has one 30,000ms deadline covering fetch, body and decode. Its scoped
departure receipt retains only generation/predicate/deadline, blocks writes until
that original deadline and then invalidates entry evidence and requests one GET.
Further departure cannot extend it. Full reload/background throttling and a server
commit beyond that deadline remain uncertain. These are bounded frontend decisions
recorded in [frontend contracts](decisions/frontend.md), not server CAS.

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

FE33 regressions belong in `learning/pages/LearnerHomePage.test.tsx`,
`learning/api/learningApi.test.ts` and `mastery/api/masteryApi.test.ts`.
Exercise the production route and real runtime decoders: bounded request counts,
ID-based progress joins, snapshot mismatch recovery, completed Remedial guidance,
strict identities/paging/instants, null responses, isolated retries and aborted or
late reads across navigation and session changes. Enrichment failure must retain
the real resume link and the approved fallback without invented titles or ordinals.
Recommendation pagination must retain keyboard focus, expose Previous on read
failure, reject late replaced pages and recover after population shrinkage. An
all-null page must not claim later pages contain no recommendations. Browser
empty-state checks must await each independently owned read's settled state.
`npm run test:browser -- --fe33` uses controlled REST responses against an owned
production build for S6 widths (including 1199/1200), Light/Dark/System, long
content, keyboard links/focus and failure recovery. It needs local loopback and
browser permission. It is not real-backend or screen-reader evidence; executed
receipts and limitations remain in [PR #330](https://github.com/chi-thanh-nguyen/codemastery/pull/330).

FE12/S9 regressions belong in `masteryApi.test.ts` and `quiz.test.tsx`; shared
navigation behavior belongs in `presentation.test.tsx`. Preserve coherent
cross-read identities, D8-14 marker lifetime, graph/list parity and combined
Updated/selection rings. Distinguish initial failed history, known Start refusal,
unknown outcome, active, overdue and submitted recovery; unchanged refused offers
must not replay Start. Pending optional confirmation must block neither questions
nor Resume, and late evidence must respect session/Course/Quiz and result admission.
S12 retry/history/cold-entry tests forbid summary lookups. Use alphabetic UUIDs in
both case directions so normalization oracles discriminate. Browser Graph checks
select Graph below 900 px, use actual touch on touch projects and pointer input
on desktop, and retain List defaults on fresh visits. These obligations implement
[the handoff rules](decisions/frontend.md#mastery-map-and-diagnostic-handoffs);
execution and review receipts remain in [PR #308](https://github.com/chi-thanh-nguyen/codemastery/pull/308).

### Interaction, audit and moderation

[ADR012](decisions/interaction-and-administration.md) owns Q&A, notifications, audit
and moderation. Preserve derived-ID idempotence, opposite-order creators,
owner-only mark/read/count, immutable identity and exact mutable-column rights.
Reply creation and its notification share a transaction. Moderation locks content
before UUID-ordered open reports, refreshes after waits and preserves terminal
resolved/dismissed state in the Admin caller's required transaction.

For the [CT40 r2 moderation batch](decisions/interaction-and-administration.md#ct40-moderation-batch),
`CourseServiceTest` checks the caller allowlist and the 0–100 ID bound.
`CourseCatalogueIntegrationTest` also checks Auth's JDBC column lists and
one prepared read per identity set, including role-free historical names.
For Course contexts it compares one batch with 100 individual JDBC
reads against PostgreSQL, including missing IDs and mixed publication states
across Courses. `ContentModerationServiceTest` checks admission, one batch per
nonempty page, missing or inconsistent contexts and row order. Keep the real
paging, concurrent snapshot and decision checks in `InteractionAdminIntegrationTest`.

Malformed deep/cyclic discussion ancestry stays concealed; valid replies do not
create a second reply level. Reject unpaired surrogate/NUL at the correct field
stage while retaining valid supplementary/combining text. Strict streaming UTF-8
must reject an invalid prefix before consuming the whole body and close the input;
materializing the JSON tree still has memory cost and adds no arbitrary body cap.
Audit writes join/flush the caller unit, propagate failure and remain append-only;
read metrics, actor projections and no-op action cardinality are distinct tests.

IN11 witnesses require actual PostgreSQL lock waits for both session-issuance
orders and mutual Administrator removal, plus the r3 membership and foreign-key
counterexamples. Register concurrent fixtures before submission and settle workers
before cleanup, including a timeout after commit. Transaction-start faults must
preserve query/role/body admission before safe provider failures; account, session
revocation and audit still share one READ COMMITTED unit.

IN11 originating-session regression (`CT12-SESSION-2026-12-02-r1`) uses the
production security chain and real PostgreSQL blocking PIDs: reset committed
while a request waits on r3 must yield 401/no-store with unchanged target and no
audit; reset waiting behind the mutation's actor lock must follow its commit.
Cover fresh missing/revoked/expired/mismatched sessions, another valid session
that cannot substitute, actor demotion/locking 403 precedence, no-ops and safe
provider failure. Identity-only fixtures cannot authorize these writes. Admission
validation and role/body decisions must survive mutation-acquisition faults;
Admin read snapshots must refuse incompatible caller transactions.
Moderation write guards must check physical PostgreSQL isolation and write mode,
including callers with unspecified Spring isolation metadata; default READ COMMITTED
callers remain supported, with completion and rollback owned by the outer caller.

Account-lock recovery (`CT02-LOCK-RECOVERY-2026-12-02-r1`) requires real HTTP/
PostgreSQL witnesses: a valid pre-lock capability is retired with sessions/status/
audit, stays unusable after unlock and is replaced by a usable single-use new
capability. Verify another user's row, absent/expired rows, role changes and no-ops.
Inject retirement, later session/audit and completion failures, observe intended
pending effects and read committed rollback from another connection. Observe actual
blocking PIDs for issuance/confirmation versus User locks, including an old digest
observed before lock and confirmed only after unlock. Complete a marker on the real
asynchronous FIFO and settle owned workers before resetting mocks or cleanup, even
after test-body failure. Unproved settlement fences shared fixtures and quarantines
the context; automatic mock reset must not race a surviving recovery worker.
Moderation guard witnesses also compare enlisted JDBC/JPA PID/transaction identity,
retain a dirty entity without flushing, and fail after pending Course hide effects
to prove caught failures cannot commit those effects.

IN12 metrics use the Spring-managed `PlatformMetricsService` in
`InteractionAdminIntegrationTest`: real Course/Assessment/Adaptive reads share one
read-only REPEATABLE READ physical snapshot, opened after syntax and Administrator
admission, across a barrier-controlled concurrent commit. Reject incompatible outer
transactions even for an empty page. Keep hand-computed CT22 completion, tuple-latest
quiz pairs, midpoint half-up rounding, missing mastery/left-learner exclusions, empty populations and
page totals, plus large-cohort array binding and the executable runtime privilege
matrix. `AuthorizationIntegrationTest` owns authentication-before-syntax,
syntax-before-role, role-before-lookup, current-session refusal, exact nullable
wire fields, safe provider failures and no-store; retain IN10 regression coverage.
Reporting transaction-setup failure must not preempt malformed-query or role refusal.
Mocks alone do not establish this integration or whole-QA06 acceptance.

QA06 uses `InteractionAdminIntegrationTest.SeededDatasetMetricsOracle` for focused
synthetic populations and an independent SQL oracle over committed rows. Keep
hand-computed checks for status versus actual completion (including explicit
incomplete progress rows), zero-Lesson Courses, empty populations with existing
Skills, latest eligible quiz pairs, midpoint rounding, exclusions and paging.
Make submission time win against both later start time and larger attempt number,
so neither production nor the SQL oracle can omit that leading sort key silently.
Preserve zero-count Skill rows with an outer join;
count only real joined Enrollments. Sort Skill names by CT07's UTF-16 order in the
test, independently of production helpers and database collation. The same oracle
checks actual `final-v1` rows in `SampleDataSeedIntegrationTest`, through its existing
attested psql loader and owned consumer lifecycle. Synthetic fixtures are not actual
seed execution.

The role/status catalogue test checks each mutation's exact audit delta, actor,
action, target and microsecond timestamp before checking its no-op separately;
cumulative totals alone can conceal a missing row paired with a duplicate. Real
INSERT corruption controls must fail on their intended audit check, with mutation
outcomes asserted outside the expected-failure block. Existing Course/moderation
integration tests retain their catalogue, rollback and concurrency responsibilities.
`SampleDataSeedIntegrationTest` additionally exercises the CT11 Assessment activity
subscription through actual publication and file-submission/replacement producers,
with real MinIO, rollback silence and after-commit INSERT-failure isolation. Observe
actual events through the unchanged publisher, independently derive notification
IDs and verify that explicit redelivery preserves committed rows. Quiz-result checks
compare the complete notification row set, including only recommendations derived
independently from committed history; type filters must not conceal extra or untyped
rows. Submission-task checks retain the exact message. Rollback controls
must reach their intended boundary: pending publication plus the exact injected
exception, or a deferred-trigger sequence witness after the replacement and event
publication. An arbitrary earlier failure is not rollback evidence. These checks
extend QA06 evidence; independent acceptance remains separate.

Admin Course list tests use literal case-insensitive substring matching (including
`%`/`_`), title/UUID order, count/page and page-only distinct instructor-name reads
in one read-only REPEATABLE READ snapshot. Hiding admits Course existence before
body parsing, then takes the Course root first in its read-write unit and rereads
after waits. Assert no child cascade, exact Enrollment reconciliation, one audit
for a real hide and none for no-op, republish→hide auditing, and real failure after
Course/Enrollment writes or audit with complete rollback. Configured security,
pre-security form bypass and no-store apply only to the exact approved routes.
IN21 exact report lookup is owned by [ADR012 §23](decisions/interaction-and-administration.md#adr012-in21-exact-report-lookup--29-november-2026); privileged orchestration does not
bypass concealment, terminal-state or exact-body admission rules.

Reminder tests follow [ADR012 §24](decisions/interaction-and-administration.md#adr012-in08-implementation-decisions--29-november-2026).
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

IN15's notification handlers use AFTER_COMMIT with fallback disabled and non-waiting
pool admission before programmatic REQUIRES_NEW (ADR012 §8). Verify saturation with
independent producers held at completion, plus an unsaturated control, durable
producer rows, bounded notification loss, ordinary-read recovery and released connections.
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
[ADR005 §§17–18](decisions/adaptive-learning.md#adr005-ad08-bounded-execution-and-explainable-errors--29-november-2026): ownership, decoded semantic policy, required strong If-Match then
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
restore receipts and qualified publication/readback. The SSH host fixture retries
APT fetches a bounded number of times, rejects incomplete index updates and emits
the captured image-build log on failure while preserving the build exit status.
Synthetic signed OIDC fixtures, cloud doubles and image scans do not establish
actual GitHub identity, VM/Blob/NSG/
ACME/Keychain/reboot behavior, runtime advisory reachability or measured RPO/RTO.

<a id="authorized-interim-verification-contracts"></a>

## Testing contract records

These stable locations now lead to the exact relocated records. Their historical
conditions and scope remain unchanged; the current amendment chain is summarized
in the [record introduction](decisions/verification-and-evaluation.md).

<a id="f1--approved-course-access-regression-specification-for-final-consumers"></a>

- [F1 — approved Course access regression specification for Final consumers](decisions/verification-and-evaluation.md#testing-f1--approved-course-access-regression-specification-for-final-consumers).

<a id="approved-interim-fe03fe07-verification-contract--24-october-2026"></a>

- [Approved Interim FE03/FE07 verification contract — 24 October 2026](decisions/verification-and-evaluation.md#testing-approved-interim-fe03fe07-verification-contract--24-october-2026).

<a id="ct14-consolidation-and-bounded-final-approvals--25-october-2026"></a>

- [CT14 consolidation and bounded Final approvals — 25 October 2026](decisions/verification-and-evaluation.md#testing-ct14-consolidation-and-bounded-final-approvals--25-october-2026).

<a id="ct14-profile-and-auth-ui-verification-extension--25-october-2026"></a>

- [CT14 Profile and Auth UI verification extension — 25 October 2026](decisions/verification-and-evaluation.md#testing-ct14-profile-and-auth-ui-verification-extension--25-october-2026).

<a id="ct14-coverage-and-isolation-reconciliation--proposal"></a>

- [CT14 coverage and isolation reconciliation — proposal](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#ct14-coverage-and-isolation-reconciliation--proposal).

<a id="approved-au03-persistence-regression-test-placement"></a>

- [Approved AU03 persistence regression-test placement](decisions/verification-and-evaluation.md#testing-approved-au03-persistence-regression-test-placement).

<a id="approved-au04-password-validation-regression-test-placement"></a>

- [Approved AU04 password-validation regression-test placement](decisions/verification-and-evaluation.md#testing-approved-au04-password-validation-regression-test-placement).

<a id="bounded-fe01-decisions-and-regression-coverage"></a>

- [Bounded FE01 decisions and regression coverage](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#bounded-fe01-decisions-and-regression-coverage).


<a id="latest-recorded-results"></a>

## Historical verification evidence

Use the [complete original testing record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md)
for exact runs, counts, revisions, negative controls, failures and actual AI/
contributor/reviewer provenance; its dated sections are linked individually below.
Those are historical observations, not this PR's executions. Counts from overlapping selections are never additive;
isolated retries do not turn failed full runs into passes.

| Evidence family | Material confidence boundary retained |
| --- | --- |
| Auth/session | PR #246's real lock/rotation/cross-tab negatives remain distinct from native-browser and independent QA; an earlier full WebKit sign-in failure was not explained by isolated repeats. |
| Frontend lifecycle | FE14/16/17/18/21/22/10 corrections have revision-specific independent findings and later author-only fixes. No historical approval carries to changed code/oracles. FE18 reviewed `7f3dbde` and FE22 PR #319 route provenance are linked from Setup compatibility entries. |
| Accessibility | Geometry, controlled responses and sampled contrast do not establish human screen-reader, native zoom/high-contrast or physical-device acceptance. Launch failures and NOT_EXERCISED cases are not passes. |
| Files and persistence | CO09/AS09 real HTTP, unknown-COMMIT and restricted-role controls are separate from mocks; SH05's initially failed full run and one-connection Flyway failure remain failed despite corrected two-connection integration evidence. |
| Seeds | SD01–04 exact keys, namespace mutations, used-quiz races and real AD16 observations do not establish integrated profile/QA acceptance. Historical client-exhaustion runs and contaminated observer sampling are not passing evidence. |
| Adaptive | AD13's synchronous rollback and valid-hidden/foreign-mapping negatives qualify tested atomic boundaries. QA04 now delivers V12 logical-expiry equality and exact per-answer correctness in both save schedules; historical supplemental reviewer probes remain separate. |
| Subscriber isolation | Earlier IN15 IR01/02 and CR02–06/CRDELTA01/02 closures retain scope. Overall CR01/latest CRDELTA03 is author-fixed, not independently closed; pre-dispatch, payload-identity and self-removing-listener controls remain required. |
| Reminders | IN08 production review is separate from its later author-only test corrections. Constructor cleanup, post-INSERT locks, ambient-input masking and one-statement fan-out mutants are discriminating controls; the E2E budget increase repairs no assertion failure. |
| Shared test lifecycle | FD01 cleanup and mark-before-close Hikari lease retirement have physical-session/worker controls. Interrupted/failed full runs, unattributed SSLRequest bytes and hosted-vs-local architecture limits retain their original dispositions; local author fixes do not establish fresh independent closure. |
| Build/toolchain | Wrapper extraction/pin negatives and Docker trust checks do not qualify native Windows/cmd/NTFS/PowerShell 5.1. Cache reuse is not outage resilience; external 429/503 observations are dated. |
| Release and runtime | Exact image scans, byte-clean PostgreSQL, MinIO source and authenticated CI/admission mechanisms are not risk acceptance, binary licensing, actual GitHub approval or VM operations. Synthetic OIDC/cloud/ACME fixtures retain their limits. |
| Recovery | Full PostgreSQL plus same-image MinIO object/IAM receipt is required; Q03/P6's synthetic history/no-sequence limits and original excess-CREATE failure are not full Flyway/product restore. RPO/RTO remain unmeasured targets. |

The 26 November security-analysis record leaves ordinary S5332 issue adjudication
with the Leader/security authority. Internal test HTTP is not encryption and no
False Positive/Safe/risk disposition is implied. Exact issue IDs, source hashes
and the unresolved earlier diagnostic causes remain in the pinned original testing record.

### Compatibility evidence links

Each retained fragment links to its actual original record rather than a generic
current-feature summary. These references preserve meaning and date; they grant
no current-head acceptance.

<a id="fe03-implementation-regression-evidence--25-october-2026"></a>

- [fe03 implementation regression evidence — 25 october 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe03-implementation-regression-evidence--25-october-2026).

<a id="adr014-hybrid-authentication-verification--16-november-2026"></a>

- [adr014 hybrid authentication verification — 16 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#adr014-hybrid-authentication-verification--16-november-2026).

<a id="independent-review-remediation--17-november-2026"></a>

- [independent review remediation — 17 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#independent-review-remediation--17-november-2026).

<a id="second-independent-review-remediation--17-november-2026"></a>

- [second independent review remediation — 17 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#second-independent-review-remediation--17-november-2026).

<a id="comprehensive-audit-remediation-a01-and-main-integration--17-november-2026"></a>

- [comprehensive audit remediation a01 and main integration — 17 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#comprehensive-audit-remediation-a01-and-main-integration--17-november-2026).

<a id="uiux-r1-implementation-verification--6-november-2026"></a>

- [uiux r1 implementation verification — 6 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#uiux-r1-implementation-verification--6-november-2026).

<a id="production-activation-of-eligible-uiux-components--6-november-2026"></a>

- [production activation of eligible uiux components — 6 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#production-activation-of-eligible-uiux-components--6-november-2026).

<a id="fe34-theme-system-verification--20-november-2026"></a>

- [fe34 theme system verification — 20 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe34-theme-system-verification--20-november-2026).

<a id="pr-273-u1u6-remediation-verification--25-november-2026"></a>

- [pr 273 u1u6 remediation verification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-273-u1u6-remediation-verification--25-november-2026).

<a id="fe15-consolidation-and-instructor-upstream-integration-verification--25-november-2026"></a>

- [fe15 consolidation and instructor upstream integration verification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe15-consolidation-and-instructor-upstream-integration-verification--25-november-2026).

<a id="fe32-role-navigation-self-audit--25-november-2026"></a>

- [fe32 role navigation self audit — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe32-role-navigation-self-audit--25-november-2026).

<a id="fe32-r1b1-targeted-remediation--25-november-2026"></a>

- [fe32 r1b1 targeted remediation — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe32-r1b1-targeted-remediation--25-november-2026).

<a id="fe14-ir-04-storage-capability-gating--26-november-2026"></a>

- [fe14 ir 04 storage capability gating — 26 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe14-ir-04-storage-capability-gating--26-november-2026).

<a id="fe14-post-upstream-integration-verification--27-november-2026"></a>

- [fe14 post upstream integration verification — 27 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe14-post-upstream-integration-verification--27-november-2026).

<a id="fe11-targeted-ir-01ir-02-remediation--28-november-2026"></a>

- [fe11 targeted ir 01ir 02 remediation — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe11-targeted-ir-01ir-02-remediation--28-november-2026).

<a id="fe13-final-targeted-remediation--29-november-2026"></a>

- [fe13 final targeted remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe13-final-targeted-remediation--29-november-2026).

<a id="fe13-independent-review-and-author-verified-remediation--29-november-2026"></a>

- [fe13 independent review and author verified remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe13-independent-review-and-author-verified-remediation--29-november-2026).

<a id="fe13-production-completion-verification--29-november-2026"></a>

- [fe13 production completion verification — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe13-production-completion-verification--29-november-2026).

<a id="fe18-ir-08-targeted-notice-scope-remediation--29-november-2026"></a>

- [fe18 ir 08 targeted notice scope remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe18-ir-08-targeted-notice-scope-remediation--29-november-2026).

<a id="fe18-comprehensive-independent-review-and-remediation--29-november-2026"></a>

- [fe18 comprehensive independent review and remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe18-comprehensive-independent-review-and-remediation--29-november-2026).

<a id="fe18-graph-mapping-and-conditional-settings-author-verification--29-november-2026"></a>

- [fe18 graph mapping and conditional settings author verification — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe18-graph-mapping-and-conditional-settings-author-verification--29-november-2026).

<a id="fe21-focused-final-delta-review-and-authorized-remediation--29-november-2026"></a>

- [fe21 focused final delta review and authorized remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe21-focused-final-delta-review-and-authorized-remediation--29-november-2026).

<a id="fe21-course-administration-author-verification--29-november-2026"></a>

- [fe21 course administration author verification — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe21-course-administration-author-verification--29-november-2026).

<a id="fe21-independent-review-and-authorized-remediation--29-november-2026"></a>

- [fe21 independent review and authorized remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe21-independent-review-and-authorized-remediation--29-november-2026).

<a id="fe22-moderation-author-verification--29-november-2026"></a>

- [fe22 moderation author verification — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe22-moderation-author-verification--29-november-2026).

<a id="fe22-independent-review-and-targeted-remediation--29-november-2026"></a>

- [fe22 independent review and targeted remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe22-independent-review-and-targeted-remediation--29-november-2026).

<a id="fe22fe21-targeted-presentation-and-reliability-follow-up--29-november-2026"></a>

- [fe22fe21 targeted presentation and reliability follow up — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe22fe21-targeted-presentation-and-reliability-follow-up--29-november-2026).

<a id="pr-319-coderabbit-remediation--author-verification-29-november-2026"></a>

- [pr 319 coderabbit remediation — author verification 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-319-coderabbit-remediation--author-verification-29-november-2026).

<a id="fe10-pr-294-completion-and-author-self-audit--2930-november-2026"></a>

- [fe10 pr 294 completion and author self audit — 2930 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe10-pr-294-completion-and-author-self-audit--2930-november-2026).

<a id="fe10-pr-294-independent-incoming-review-and-direct-remediation--30-november-2026"></a>

- [fe10 pr 294 independent incoming review and direct remediation — 30 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe10-pr-294-independent-incoming-review-and-direct-remediation--30-november-2026).

<a id="fe10-targeted-coderabbit-delta-remediation--30-november-2026"></a>

- [fe10 targeted coderabbit delta remediation — 30 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe10-targeted-coderabbit-delta-remediation--30-november-2026).

<a id="as09-full-scope-author-verification--27-november-2026"></a>

- [as09 full scope author verification — 27 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#as09-full-scope-author-verification--27-november-2026).

<a id="co09-protected-materials-qualification--25-november-2026"></a>

- [co09 protected materials qualification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#co09-protected-materials-qualification--25-november-2026).

<a id="co12-publication-producer-qualification--25-november-2026"></a>

- [co12 publication producer qualification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L2067-L2114).

<a id="sh05-storage-adapter-qualification--25-november-2026"></a>

- [sh05 storage adapter qualification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#sh05-storage-adapter-qualification--25-november-2026).

<a id="sd01sd02-seed-verification--30-october-2026"></a>

- [sd01sd02 seed verification — 30 october 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#sd01sd02-seed-verification--30-october-2026).

<a id="sd01sd03-final-dataset-completion-and-author-self-audit--28-november-2026"></a>

- [sd01sd03 final dataset completion and author self audit — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#sd01sd03-final-dataset-completion-and-author-self-audit--28-november-2026).

<a id="sd04-completion-and-author-self-audit--28-november-2026"></a>

- [sd04 completion and author self audit — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#sd04-completion-and-author-self-audit--28-november-2026).

<a id="pr-311-main-integration-and-independent-review--28-november-2026"></a>

- [pr 311 main integration and independent review — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-311-main-integration-and-independent-review--28-november-2026).

<a id="ft02-structural-fixture-verification--26-november-2026"></a>

- [ft02 structural fixture verification — 26 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#ft02-structural-fixture-verification--26-november-2026).

<a id="co08-progress-completion-and-resume-verification--17-november-2026"></a>

- [co08 progress completion and resume verification — 17 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#co08-progress-completion-and-resume-verification--17-november-2026).

<a id="co03-and-co14-course-persistence-and-configuration-guard-verification--21-november-2026"></a>

- [co03 and co14 course persistence and configuration guard verification — 21 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#co03-and-co14-course-persistence-and-configuration-guard-verification--21-november-2026).

<a id="co06-instructor-authoring-and-administrator-course-handoff-verification--22-november-2026"></a>

- [co06 instructor authoring and administrator course handoff verification — 22 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#co06-instructor-authoring-and-administrator-course-handoff-verification--22-november-2026).

<a id="pr-265-independent-re-review-remediation-and-ct40-structure-projection--22-november-2026"></a>

- [pr 265 independent re review remediation and ct40 structure projection — 22 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-265-independent-re-review-remediation-and-ct40-structure-projection--22-november-2026).

<a id="co15-atomic-lessonprogress-participant-verification--24-november-2026"></a>

- [co15 atomic lessonprogress participant verification — 24 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#co15-atomic-lessonprogress-participant-verification--24-november-2026).

<a id="ad11-adaptive-decision-rules-verification--25-november-2026"></a>

- [ad11 adaptive decision rules verification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#ad11-adaptive-decision-rules-verification--25-november-2026).

<a id="ad16-and-course-scope-author-verification--28-november-2026"></a>

- [ad16 and course scope author verification — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#ad16-and-course-scope-author-verification--28-november-2026).

<a id="pr-314-ad08-completion-and-author-audit--29-november-2026"></a>

- [pr 314 ad08 completion and author audit — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-314-ad08-completion-and-author-audit--29-november-2026).

<a id="pr-314-independent-review-main-integration-and-savepoint-remediation--29-november-2026"></a>

- [pr 314 independent review main integration and savepoint remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-314-independent-review-main-integration-and-savepoint-remediation--29-november-2026).

<a id="pr-321-ad13-and-ad10-completion-and-author-self-audit--29-november-2026"></a>

- [pr 321 ad13 and ad10 completion and author self audit — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-321-ad13-and-ad10-completion-and-author-self-audit--29-november-2026).

<a id="pr-321-final-independent-review-and-test-remediation--29-november-2026"></a>

- [pr 321 final independent review and test remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-321-final-independent-review-and-test-remediation--29-november-2026).

<a id="pr-321-targeted-coderabbit-remediation--29-november-2026"></a>

- [pr 321 targeted coderabbit remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-321-targeted-coderabbit-remediation--29-november-2026).

<a id="pr-319-main-integration-and-ad321-final-d02-documentation-correction--29-november-2026"></a>

- [pr 319 main integration and ad321 final d02 documentation correction — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-319-main-integration-and-ad321-final-d02-documentation-correction--29-november-2026).

<a id="in07-notifications--25-november-2026"></a>

- [in07 notifications — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in07-notifications--25-november-2026).

<a id="in20-pr-312-author-verification--28-november-2026"></a>

- [in20 pr 312 author verification — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in20-pr-312-author-verification--28-november-2026).

<a id="in20-pr-312-independent-review-and-remediation--28-november-2026"></a>

- [in20 pr 312 independent review and remediation — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in20-pr-312-independent-review-and-remediation--28-november-2026).

<a id="in15-full-scope-author-verification--29-november-2026"></a>

- [in15 full scope author verification — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in15-full-scope-author-verification--29-november-2026).

<a id="in15-full-scope-independent-review-and-bounded-remediation--29-november-2026"></a>

- [in15 full scope independent review and bounded remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in15-full-scope-independent-review-and-bounded-remediation--29-november-2026).

<a id="in15-targeted-coderabbit-remediation--29-november-2026"></a>

- [in15 targeted coderabbit remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in15-targeted-coderabbit-remediation--29-november-2026).

<a id="in15-focused-final-micro-delta-independent-review--29-november-2026"></a>

- [in15 focused final micro delta independent review — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in15-focused-final-micro-delta-independent-review--29-november-2026).

<a id="in15-late-coderabbit-dispatch-finding-and-bounded-author-remediation--29-november-2026"></a>

- [in15 late coderabbit dispatch finding and bounded author remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in15-late-coderabbit-dispatch-finding-and-bounded-author-remediation--29-november-2026).

<a id="in08-pr-323-author-verification--29-november-2026"></a>

- [in08 pr 323 author verification — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in08-pr-323-author-verification--29-november-2026).

<a id="in08-pr-323-latest-main-full-scope-independent-review--29-november-2026"></a>

- [in08 pr 323 latest main full scope independent review — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in08-pr-323-latest-main-full-scope-independent-review--29-november-2026).

<a id="in08-pr-323-coderabbit-test-remediation-and-e2e-budget--30-november-2026"></a>

- [in08 pr 323 coderabbit test remediation and e2e budget — 30 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in08-pr-323-coderabbit-test-remediation-and-e2e-budget--30-november-2026).

<a id="dp01-private-health-probe-verification--1-november-2026"></a>

- [dp01 private health probe verification — 1 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-private-health-probe-verification--1-november-2026).

<a id="dp01-minimal-minio-server-qualification--1-november-2026"></a>

- [dp01 minimal minio server qualification — 1 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-minimal-minio-server-qualification--1-november-2026).

<a id="dp01-minio-console-hardening-verification--2-november-2026"></a>

- [dp01 minio console hardening verification — 2 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-minio-console-hardening-verification--2-november-2026).

<a id="dp01-pre-release-security-hardening-verification--2-november-2026"></a>

- [dp01 pre release security hardening verification — 2 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-pre-release-security-hardening-verification--2-november-2026).

<a id="dp01-independent-review-remediation-verification--3-november-2026"></a>

- [dp01 independent review remediation verification — 3 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-independent-review-remediation-verification--3-november-2026).

<a id="dp01-post-merge-security-requalification--3-november-2026"></a>

- [dp01 post merge security requalification — 3 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-post-merge-security-requalification--3-november-2026).

<a id="ct17-r2-executed-mechanism-qualification--10-november-2026"></a>

- [ct17 r2 executed mechanism qualification — 10 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#ct17-r2-executed-mechanism-qualification--10-november-2026).

<a id="q03p6-focused-reproduction--10-november-2026"></a>

- [q03p6 focused reproduction — 10 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#q03p6-focused-reproduction--10-november-2026).

<a id="fe24-ct34-r2-lifecycle-implementation--13-november-2026"></a>

- [fe24 ct34 r2 lifecycle implementation — 13 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#fe24-ct34-r2-lifecycle-implementation--13-november-2026).

<a id="sh07-e2e-ci-first-executions--13-november-2026"></a>

- [sh07 e2e ci first executions — 13 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#sh07-e2e-ci-first-executions--13-november-2026).

<a id="focused-review-remediation--23-november-2026"></a>

- [focused review remediation — 23 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#focused-review-remediation--23-november-2026).

<a id="independent-review-remediation--23-november-2026"></a>

- [independent review remediation — 23 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#independent-review-remediation--23-november-2026).

<a id="phase-4-release-pipeline-verification--23-november-2026"></a>

- [phase 4 release pipeline verification — 23 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#phase-4-release-pipeline-verification--23-november-2026).

<a id="release-admission-redesign-verification--23-november-2026"></a>

- [release admission redesign verification — 23 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#release-admission-redesign-verification--23-november-2026).

<a id="dp01-release-image-security-remediation-verification--23-november-2026"></a>

- [dp01 release image security remediation verification — 23 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#dp01-release-image-security-remediation-verification--23-november-2026).

<a id="latest-authenticated-ci-evaluation-verification--24-november-2026"></a>

- [latest authenticated ci evaluation verification — 24 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#latest-authenticated-ci-evaluation-verification--24-november-2026).

<a id="review-remediation-f1-and-f2--24-november-2026"></a>

- [review remediation f1 and f2 — 24 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#review-remediation-f1-and-f2--24-november-2026).

<a id="second-independent-review-remediation-n1-and-n2--24-november-2026"></a>

- [second independent review remediation n1 and n2 — 24 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#second-independent-review-remediation-n1-and-n2--24-november-2026).

<a id="phase-5-ssh-deployment-verification--23-november-2026"></a>

- [phase 5 ssh deployment verification — 23 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#phase-5-ssh-deployment-verification--23-november-2026).

<a id="ci-package-index-remediation-qualification--25-november-2026"></a>

- [ci package index remediation qualification — 25 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#ci-package-index-remediation-qualification--25-november-2026).

<a id="pr-293-powershell-extraction-order-regression-remediation--26-november-2026"></a>

- [pr 293 powershell extraction order regression remediation — 26 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-293-powershell-extraction-order-regression-remediation--26-november-2026).

<a id="pr-293-host-wrapper-pin-remediation-ir293-sec-01--26-november-2026"></a>

- [pr 293 host wrapper pin remediation ir293 sec 01 — 26 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-293-host-wrapper-pin-remediation-ir293-sec-01--26-november-2026).

<a id="pr-312-backend-resource-lifecycle-remediation--28-november-2026"></a>

- [pr 312 backend resource lifecycle remediation — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-312-backend-resource-lifecycle-remediation--28-november-2026).

<a id="pr-312-targeted-lifecycle-remediation--28-november-2026"></a>

- [pr 312 targeted lifecycle remediation — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-312-targeted-lifecycle-remediation--28-november-2026).

<a id="pr-312-main-integration--28-november-2026"></a>

- [pr 312 main integration — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-312-main-integration--28-november-2026).

<a id="pr-312-integration-after-pr-313--28-november-2026"></a>

- [pr 312 integration after pr 313 — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-312-integration-after-pr-313--28-november-2026).

<a id="pr-312-tinf-fd-01-direct-as08-settlement-remediation--28-november-2026"></a>

- [pr 312 tinf fd 01 direct as08 settlement remediation — 28 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-312-tinf-fd-01-direct-as08-settlement-remediation--28-november-2026).

<a id="pr-312-jdbc-lease-retirement-ci-remediation--29-november-2026"></a>

- [pr 312 jdbc lease retirement ci remediation — 29 november 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#pr-312-jdbc-lease-retirement-ci-remediation--29-november-2026).


## SD05 expanded-v1 author verification — 4 December 2026

Authority: `CT15-SD05-2026-12-04-r1`, [SD05 #341](https://github.com/chi-thanh-nguyen/codemastery/issues/341).
Incoming `main`: `55f0b19321e956634708e403a551df486c6313b8`. OpenAI Codex
performed author verification and focused subagent reviews; no independent
CODEOWNER/QA13 acceptance, protected integration, deployment or release is claimed.

**Baseline and application regressions.** From `backend/`:

```bash
./mvnw -B verify -Dtest=NoSuchUnitTest -Dsurefire.failIfNoSpecifiedTests=false -Dit.test=SampleDataSeedIntegrationTest
./mvnw -B verify -Dtest=NoSuchUnitTest -Dsurefire.failIfNoSpecifiedTests=false -Dit.test=MasteryProgressTransactionIntegrationTest,InteractionAdminIntegrationTest,InteractionReportIntakeIntegrationTest,AuthorizationIntegrationTest,EnrollmentIntegrationTest,FileStorageIntegrationTest
```

Results: 262 seed testcase identities, then 910 application identities; zero
failures/errors/skips, both BUILD SUCCESS. The second run took 4 min 27 s. Existing
five seed files and original `sample-slides.pdf` remain byte-identical to incoming
main. Real migration inputs on this revision are V001–V009. No migration changed.

**Expanded inventory and provisioning.** From the repository root:

```bash
python3 -B sample-data/expanded-v1/test_provision.py -v
python3 sample-data/expanded-v1/provision.py provision --state-dir ../sd05-expanded-v1-final-state
# Same command again for exact rerun.
CODEMASTERY_SD05_TEST_STATE=/absolute/private/state python3 -B sample-data/expanded-v1/test_provision.py --live -v
```

Offline: 12 tests passed, including exact pending-answer reconciliation after a
focused review found that comparing two resumed snapshots could falsely mark an
unsaved answer batch as settled. The correction compares exact Question IDs and
Boolean masks; an unmatched pending write stays unknown and is never replayed.
Live guards: five tests passed (wrong cluster, unattested owned test database,
conflicting row, duplicate identity and first-Attempt membership freeze), each with
unchanged domain counts. Full fresh provisioning passed in **152.338 s** and exact
rerun in **50.621 s**, preserving every actual domain/count group. Credential
generation used the application Spring encoder, `$2b$14$`; cached randomized
hashes were reused. Full normal-path verification preceded the focused pending
branch correction; the corrected branch has explicit offline regression evidence.

Actual SD05 additions: 24 Courses (20 published, four hidden; eight adaptive and
twelve published nonadaptive), 64 Chapters, 168 Lessons (160 published), 168 text,
24 video and 16 protected PDF materials, 100 Skills, 102 DAG edges, 172 mappings,
600 original Questions, 136 Quizzes/928 memberships, 24 Assignments, 60 Learners
and eight Instructors. Real APIs produced 180 memberships, 150 graded Attempts,
30 ZIP submissions (20 graded), 60 discussion messages and ten reports (five
dismissed). One additional Learner was registered through Auth.

Baseline+SD05 fresh totals: 75 Users, 28 Courses, 72 Chapters, 192 Lessons,
234 materials, 120 Skills, 720 Questions, 218 Quizzes, 26 Assignments,
183 memberships, 150 Attempts, 30 submissions, 60 discussion messages, ten reports,
225 actual notifications and nine audit entries. A separate baseline L01 PDF was
uploaded through CT09. All **47** application-produced file objects passed MinIO
stat; protected owner/Learner bytes matched originals, and anonymous/nonmember/
foreign-owner PDF reads were refused. Object payload **2,212,623 bytes**; database
**13,162,163 bytes**. Retained versioned educational assets total **3,164,831 bytes**
in 230 files; the complete dataset directory size is reported by Git inventory.
One observed in-run resource snapshot: backend 487.8 MiB/98.83% CPU, MinIO
210.5 MiB, PostgreSQL 53.14 MiB and frontend 8.449 MiB. These are point samples,
not peak measurements. BCrypt cost and application activity dominate warm runs.

**Content.** Pinned resource and adaptation SHA-256 checks passed. Sixteen actual
CS50 PDFs passed strict parsing, active-content checks, text extraction and first-
page rendered inspection. Twenty-four official video IDs passed oEmbed, privacy-
enhanced embed and player `OK`/`playableInEmbed` checks. No browser playback PASS.
The 160 Lesson topics/Skill mappings were reviewed; thirteen applicable factual
corrections were made only in adaptations, plus four short original gap bridges.
Original pinned bytes remain unchanged. All 600 original answer keys received
separate focused review; selected Python/C17/C++17/Java25/JavaScript/TypeScript
probes passed. C# and DOM items have semantic review only; SQLite checks cover
only overlapping SQL semantics, not PostgreSQL-specific execution. Exact/near-
duplicate review corrected three low-value cross-language variants and one valid
CSS-selector distractor. No educational-effectiveness result is claimed.

**Production browser.** Isolated Chromium checked 18 surfaces/cases: public
Catalogue; Learner home, memberships, actual attributed Lesson, Mastery Map,
notifications and Profile; populated/empty Instructor teaching, grading, content
and Learners; Administrator overview/users/Courses/reports/audit; Learner mobile
390×844. No page errors; mobile horizontal overflow absent. Browser credentials
were read privately in memory, with no storage-state or session artifacts saved.

**Remaining limits.** The optional API verifier acknowledged Course/Chapter/
Lesson/material create/edit/order/publication, graph/mapping operations, cycle and
foreign-Skill refusal, conditional settings 428/412/200 and incomplete-readiness409,
and Question create/update. Its delete probe expected204 while the real controller
returns200; the verifier expectation is corrected. Before readback reconciliation,
the local Docker daemon and owned backend became unavailable; target verification
refused continuation and no identity guard was relaxed. An extra API-created lab
and acknowledged history remain in that retained private target, outside the
versioned 24-Course counts; its final hide and later mastery/fallback/timer/
moderation probes were not reached. The first full trial stack's ownership-aware
cleanup passed; final-target cleanup cannot be claimed while its daemon is
unavailable. No shared Docker restart was performed.

[capabilities.json](../sample-data/expanded-v1/capabilities.json) marks verified,
partial and unrun scenarios individually. Profile editing is unavailable; SMTP
delivery and live deadline reminders are unverified. The full-feature acceptance
criterion therefore remains open despite every mandatory dataset volume passing.
Hosted CI, eligible independent review, integration and operational acceptance
remain separate gates.

Repository checks: authored tooling/docs pass `git diff --cached --check` with the
`sample-data/materials/expanded-v1/` snapshot directory excluded. Imported source
bytes and stable adapted payloads intentionally retain source whitespace; the
full whitespace check reports those resource lines. No snapshot was silently
renormalized after its pinned checksum or runtime readback. All 241 dataset files
were scanned against both runs' generated credential roots, passwords and cached
hashes: no matching sensitive value was found. Total versioned dataset bytes:
4,481,244 before this verification prose; no production dependency was added.


Post-publication findings at initial head `204eb8c`: CodeQL identified redirectable
credential stdout, and Sonar identified three quadratic list-flattening expressions
and duplicate wrong-answer branches. Credential lookup now requires `/dev/tty`,
refuses a missing controlling terminal and emits no secret to stdout/stderr; two
focused regressions cover refusal and checked-terminal delivery. Flattening uses
`itertools.chain.from_iterable`; identical branches are consolidated. No rule or
suppression changed. The resulting 14 offline cases pass. Full runtime cost/count
evidence above remains at the initial content-identical profile; Docker's ongoing
unavailability prevents a fresh complete runtime rerun of this small delta.


## SD05 dataset management modernization — 4 December 2026

Author checks against incoming PR #342 `43e5e81dd4ddb281f74ce35037b37773271347fd`
and `main`/merge base `55f0b19321e956634708e403a551df486c6313b8`, with the
`CT15-SD05-MANAGEMENT-2026-12-04-r1` tooling delta. The backend/frontend trees,
five SQL seeds, original slides, all expanded educational resources and four
canonical JSON manifests are unchanged. Independent QA13/CT36/CODEOWNER acceptance
is not inferred from these results; the PR remains draft.

| Executed check | Actual result |
| --- | --- |
| `python3 -B sample-data/manage.py validate --profile interim-v1` | PASS; two ordered seed files, only two baseline accounts; no Docker/custody |
| Same command with `final-v1` | PASS; five ordered seed files, six baseline accounts |
| Same command with `expanded-v1` | PASS; five baseline files, 251 resource records / 230 distinct retained files, source-snapshot checksums included |
| `python3 -B sample-data/tooling/test_manage.py -v` | 20 tests PASS: profile isolation/order, duplicate JSON keys, nonfinite numbers, source-byte tampering, path/symlink refusal, Course-local references, credential reuse, daemon failure/retry, busy capability verifier and four captured-byte integrity regressions |
| `python3 -B sample-data/expanded-v1/test_provision.py -v` | Existing 14 tests PASS through compatibility entrypoint |
| Incoming/final payload and full load-call equivalence | 242 protected files byte-identical; generated relational JSON 1,925,217 bytes with fixed synthetic test inputs, SHA-256 `43c4fc2ce2d78c84b9f0578cb6a1ea9c37fcb43067c6a82a72a26b7870b3e67f`; all six SQL/input invocations identical, including video rows/quoting |
| `cd backend && ./mvnw -o -B test -Dtest=MasteryCalculatorTest,MasteryStateClassifierTest,AdaptiveDecisionEngineTest` | 51 tests PASS, zero failure/error/skip; initial sandbox attempt could not attach Mockito, same command outside sandbox passed |
| `cd frontend && npm test -- src/shared/components/MarkdownRenderer.test.tsx src/features/catalogue/pages/CourseCataloguePage.test.tsx src/features/learning/pages/learning.test.tsx src/features/mastery/api/masteryApi.test.ts` | 320 tests / four files PASS; existing dependency cache reused; sandbox cache-write restriction required running outside sandbox |
| Relocated `tooling/Credentials.java` on actual backend runtime classpath | Two distinct randomized `$2b$14$` hashes, both actual BCrypt matches; plaintext/hashes captured only in process memory, no emitted secret values |
| `python3 -B sample-data/manage.py provision --state-dir ../sd05-modernization-verification-state` | SAFE REFUSAL: local Unix Docker daemon did not settle within the 20-second command bound; only custody lock exists, no credential root/hash/inventory or target resources created |
| Python syntax and authored diff whitespace | PASS |

The incoming unmatched-custody failure and unchecked `sourceSha256` were reproduced
against the exact incoming source before validating the fixes. The unchanged
business-runtime methods were compared structurally; extraction did not replace
API-generated outcomes with SQL. Validation additionally rejects unrecorded assets,
unknown resource aliases, incomplete license/provenance and foreign Assignments.

**Runtime qualification remains blocked by local Docker availability.** A separate
15-second daemon probe also timed out. No shared Docker restart, resource adoption
or guard relaxation was attempted. Thus fresh/rerun live qualification of all three
shared workflows, live conflict/wrong-target/unknown-mutation probes, real MinIO
readback, full seed/Adaptive integration suites, optional API mastery/fallback/
expiry/moderation scenarios and production browser E2E were NOT_RUN for this delta.
The focused frontend tests above are component/API regressions, not live UI evidence.
Earlier 152.338 s fresh / 50.621 s rerun, 47 objects / 2,212,623 bytes and 18 browser
cases in the preceding SD05 record remain historical incoming author evidence;
they are not refreshed measurements or acceptance of this modernization.

`expanded-v1/capabilities.json` retains revision-bound earlier observations and
explicit incomplete rows; it has not been relabeled as a final-head runtime pass.
Profile editing remains unavailable. SMTP delivery, deadline-reminder live execution
and real provider video playback remain outside verified local showcase behavior.
Run the documented live commands once Docker is healthy; do not mark them complete
from static equivalence or CI. Default CI and infrastructure costs are unchanged.


### SD05 Docker/CI recheck and captured-byte integrity

The follow-up inspection confirmed all 21 PR #342 checks SUCCESS at `521eacdb`,
including all CodeQL analyses/gate and SonarCloud. This is revision-bound CI evidence,
not a live sample-data qualification. Docker still timed out after 20 seconds;
`/_ping` and `/version` on the selected local Unix socket independently timed out
at eight seconds each. No daemon restart or alternate target was attempted.

A post-admission file edit was independently reproduced: the old payload builder
accepted the edited Lesson without checking its pinned checksum again. The fix
hashes the exact captured buffer used for each Lesson payload and PDF upload;
all baseline seed buffers are captured and checked before the first SQL stage.
There is no reopen between verification and consumption. Twenty shared-tooling
and fourteen existing offline tests pass, including late seed/Lesson/PDF drift
refusal and single-read buffer consumption. The same fixed-input full SQL/payload
comparison remains identical to the incoming implementation. Protected content,
seed bytes, schemas and business flows are unchanged. Full live qualification
remains blocked by Docker; the follow-up commit's CI must be assessed separately.

## SD05 targeted technical qualification — 4 December 2026

Active delivery is [PR #347](https://github.com/chi-thanh-nguyen/codemastery/pull/347),
following incoming `32a3c75df2089da27238678def4e429124dd8880` against
`main`/merge base `55f0b19321e956634708e403a551df486c6313b8`.
All four #342→#347 commit pairs independently match in tree, message, original
timestamps and corresponding ancestry; final incoming tree is
`b03989c1fba42fe53a1a9b639c36920feecbad3d`. Attribution changes are not review.
Historical author measurements above retain their original revision boundaries.

This qualification explicitly excludes educational/factual accuracy. Existing
Question masks are fixture inputs for scoring, not independently accepted answers.
Content-only automated findings remain `OUT_OF_SCOPE_EDUCATIONAL_CONTENT` and
unresolved. Structural, resource-byte and rendering-security checks remain in scope.
OpenAI Codex assisted the bounded recovery corrections and regression verification.

| Technical finding | Correction and executed regression obligation |
| --- | --- |
| R01 verifier recovery / stale PASS | Every new response is checked; durable subscenario checkpoints and bounded restored PUT cycles prevent stale reads or duplicate attempts. Faults cover hide/read/restore, mastery transitions and timer hide before its phase checkpoint. Unknown outcomes refuse replay. |
| R02 interrupted Admin role/status | Reconcile only the exact journal-authorized temporary account fields; unrelated drift refuses. Original role/status readback precedes canonical verification. |
| R03 deadline-expiry resume | Completed exact loads retain input identity and full canonical row fingerprints for read-only reruns. Extra baseline graph/Question/published-Lesson/diagnostic and seeded Quiz membership guards remain effective. Incomplete/legacy expired loads and unexecuted expired submissions have explicit fresh-installation boundaries; no deadline rewriting. |
| R04 ambiguous resource creation | Quiesce independently validated known writers while retaining ambiguous resources. One failed writer shutdown does not skip other known writers; no removal until every required shutdown/identity settles. |
| R05 interrupted cleanup | Persist retirement before shutdown; provision, credentials, target verification and mutations refuse retired custody. Status and cleanup remain available; acknowledged exact deletion can reconcile. |
| R06 interrupted initial attestation | Match control-file and SQL cluster identities, require all application tables empty for pending initial attestation, retain intention before ALTER and verify stored readback. Never overwrite conflicts or repair a missing completed attestation. |
| R07 evidence matrix | Correct locked-Learner and eight-language bindings; Course detail, ZIP/PDF/replacement submission and dismissal/hide moderation status now reflect partial historical evidence. Preserve original observations separately. |
| R08/R09 verifier integrity / notifications | Authoring consumes captured checksum-verified buffers. Each reversible publication execution retains its original notification baseline and matches the exact effective producer message. |
| R10 profile-admission drift | Pass the admitted profile into the runtime; changed completed inputs refuse before Admin recovery. |

| Executed command/check | Observed result |
| --- | --- |
| `python3 -B sample-data/manage.py list` | Three composed profiles; no custody/network required |
| `python3 -B sample-data/manage.py validate --profile interim-v1` | VALID, two seed files |
| Same with `final-v1` / `expanded-v1` | VALID, five seeds each; Expanded has 251 resource records |
| `python3 -B sample-data/tooling/test_manage.py -v` | 46 PASS: existing 20 plus lifecycle/loading/admission regressions |
| `python3 -B sample-data/expanded-v1/test_provision.py -v` | 24 PASS: existing 14 plus verifier recovery/evidence regressions |
| `cd backend && ./mvnw -o -B test -Dtest=MasteryCalculatorTest,MasteryStateClassifierTest,AdaptiveDecisionEngineTest` | 51 PASS outside sandbox, 5.612 s; first sandbox execution failed Mockito JVM attachment, not a passing run |
| Actual `Credentials.java` with application runtime classpath | Two unique random `$2b$14$` hashes, both BCrypt matches; secrets captured in memory only |
| Exact incoming content/tree comparisons | 239 explicitly protected files unchanged: five seeds, 231 materials and three catalogue/Question/resource manifests; production/backend/frontend/E2E/infrastructure unchanged |
| Fixed-input fresh SQL comparison | All six mutating SQL/parameter calls byte-identical to incoming. Added snapshot call is read-only. The historical `43c4…` fixture inputs were unavailable, so its specific checksum is not re-asserted. |
| Python in-memory compilation / `git diff --check` | PASS |

Predicate-level negative controls use the emitted selection predicates over small
SQLite fixtures; they verify additional-row detection, not PostgreSQL execution.
Interrupted initial credentials-before-inventory persistence retains a tested
fail-closed manual-reconciliation boundary; original root is preserved, never rotated.
Legacy verifier journals lacking safe subscenario checkpoints are retained and
refused with an explicit fresh-disposable-qualification boundary.

**Runtime qualification remains blocked.** The selected local `desktop-linux`
Unix socket did not answer privileged `docker version`/`docker info` probes within
15 s; a later version probe timed out at 12 s. The actual documented
`python3 -B sample-data/manage.py provision --profile expanded-v1 --state-dir ../qualification-expanded-state`
then refused within its 20-second daemon bound. Custody contains only `lock`:
no credential root/hash/inventory or target resources were created. No daemon
restart, unrelated container stop, global prune or alternate/shared target was used.

Fresh/rerun/authenticated credential/cleanup qualification for **all three profiles**,
full-scale Expanded execution, final runtime counts/size/durations, protected MinIO
bytes, live recovery negatives, optional APIs and production-browser scenarios are
NOT_RUN for this delta. Auth, Course, Assessment, Adaptive, Interaction and Admin
coverage remains historical/partial as recorded in `capabilities.json`. PDF submission
and replacement, complete moderation visibility and per-language detail still need
execution. Profile editing is unavailable; SMTP, live reminders and provider
playback are not claimed. Hosted generic CI does not execute the standalone runner.

The incoming exact head's Frontend rerun passed 3,304 tests (57 files, attempt 2),
after three 5-second timeouts on attempt 1; no unrelated frontend change was made.
All 21 incoming checks passed. Backend logs include 262 seed integration cases and
108 mastery transaction cases within 1,578 integration cases; these are hosted
baseline evidence, not local/final-head runtime qualification. Final pushed-head
CI/review status is maintained on PR #347 and must be checked independently.
The pre-existing medium CodeQL alert #2 in `e2e/fixtures/lifecycle.test.mjs` at
`main` is outside this unchanged SD05 scope and was not dismissed.

Independent technical delta review and CODEOWNER approval are separate from author
tests. Full runtime/QA acceptance, formal approval and protected integration remain
open. The earlier run left PR #342 open under its then-current instruction;
the subsequent focused-final instruction confirms it is closed without merging
and requires it to stay closed and unchanged.
No educational accuracy acceptance, unrestricted feature acceptance or release is
claimed. This execution authorizes no merge or auto-merge. Technical recommendations
are not approval; future protected integration is a separate decision. Only an
authorized human may eventually merge manually after the applicable gates pass.

### SD05 focused final technical follow-up — 4 December 2026

Incoming PR #347 HEAD is `827af2421841b5c897d3c68747b60efd28673813`;
refreshed `main` and merge base are `55f0b19321e956634708e403a551df486c6313b8`.
All 21 incoming checks passed, including Backend, Frontend, four browser jobs/E2E,
VM, CodeQL and SonarCloud. The complete CodeRabbit review `6190274370`, its inline
threads and retained architectural concerns were inspected. Unchanged R01–R10
source/offline evidence above is retained rather than promoted to fresh execution.

| Finding | Disposition and evidence boundary |
| --- | --- |
| R11 date-sensitive fixtures | FIXED_AND_VERIFIED offline: the entire LoadingRecovery class uses a controlled 2035 clock and 2036 deadlines; completed reruns use 2040. An outer 2045 clock still passes. Removing clock control fails fresh admission. Production deadline validation is unchanged. |
| R12 Auth overclaim | FIXED_AND_VERIFIED as an evidence correction: auth.access is partial with all three missing scenario outcomes listed. Adjacent auth.session is partial for unrecorded post-logout refresh denial. Historical claims remain. The runner now explicitly checks Learner-to-Instructor, anonymous protected API and ended-session refresh denial; offline adverse responses refuse. Actual execution remains blocked. |
| R13 captured Lesson buffer | FIXED_AND_VERIFIED offline: the first file open supplies pinned bytes; subsequent opens fail, including asset aliases and text/binary paths. A deliberate verify-then-reopen mutation fails. Educational bytes are unchanged. |
| R14 durable mastery/timer oracle | FIXED_AND_VERIFIED offline: fresh Probe reconstruction reads only the last successful atomic disk journal; prior process memory is discarded while server effects survive. Before/after-save mastery and timer-expiry checkpoints resume; hidden-timer done resumes; unsaved hide acknowledgement retains pending and refuses replay. Omitting durable intention or replaying completed checkpoints fails negative controls. |
| R15 canonical snapshot SQL | FIXED_AND_VERIFIED offline: a SQLite dialect adapter executes emitted selection and full-row projection over actual fixture rows. Seeded/extra Quiz members, unrelated exclusion, non-ID fingerprint changes, missing rows, read-only behavior and existing graph/bank/Lesson/diagnostic guards pass. Removing Quiz closure or projecting IDs alone fails. This is not PostgreSQL execution. |
| R16 backing-service quiescence | FIXED_AND_VERIFIED offline: validated application writers stop first, then positively owned MinIO/PostgreSQL can stop despite a late ambiguous storage-verifier creation. Failed/unresolved application shutdown preserves backing services; failed backing shutdown still attempts the other owned service. Retirement survives interruption and cleanup resumes. Ambiguous/mismatched resources are preserved and deletion stays blocked. |
| R17 endpoint replacement | Source/offline correction verified; live boundary BLOCKED_WITH_EXPLICIT_LIMITATION. Core and optional conditional HTTP use an immutable-ID Docker exec relay, avoiding host-port replacement. Tests cover credential/token stdin confinement, isolated cookies, conditional headers, binary/chunked/error/redirect behavior, missing/unowned backend, truncated/bounded output and no host fallback. Reverting to host HTTP fails. A real disposable host-loopback Bash relay preserves 61,440 binary bytes; this does not establish execution in the Docker image or provisioning performance. |
| R18 educational boundary | FIXED_AND_VERIFIED in the owning CT15 record: earlier applicable content/assessment acceptance requirements remain unresolved; this exclusion neither retires nor satisfies them. Content-only findings remain OUT_OF_SCOPE_EDUCATIONAL_CONTENT and unresolved. |
| R19 integration authority | FIXED_AND_VERIFIED in current documentation: this execution permits no merge, recommendations are not approval, and any future protected integration requires a separate decision and authorized human manual merge. #342 remains closed without merging; #347 remains open. |

Executed follow-up checks: `python3 -B sample-data/tooling/test_manage.py -v`
**54 PASS** and `python3 -B sample-data/expanded-v1/test_provision.py -v`
**26 PASS**; all three offline profile admissions pass. Deliberate negative
controls for R11 and R13–R17 fail for the protected behavior. All **239** protected
seed/material/catalogue/Question/resource files remain byte-identical to incoming;
all six fixed-input fresh mutating SQL/parameter calls are identical
(SHA-256 `5cba7e48a94ef0639543c51eced5e3584a7a22d59b28d3ff69e7c89627f68c36`
for this fixture). Python compilation and `git diff --check` pass. Unchanged
production/backend/frontend/E2E integration is covered by incoming exact-head CI;
no expensive full-suite rerun or educational-example execution was performed.

The container relay uses the existing backend image's `/bin/bash`, `cat`, `head`
and `/usr/bin/timeout`. Request bytes stay on stdin; the pinned daemon executes
against the recorded, positively validated backend ID. A stopped/disappeared
container fails without host fallback. The response and remote process have bounds,
redirects remain disabled and sensitive diagnostics stay withheld. No application
image, production code, public API or business rule changed. Access by an actor
who controls Docker or the backend itself is outside this guarantee; manually
opened browser URLs still depend on their host listener. Container compatibility,
full provisioning latency and runtime fault injection require the unavailable daemon.

**Verdict: TECHNICAL_CLOSURE_BLOCKED.** Outside-sandbox `desktop-linux` checks
confirmed `unix:///Users/nguyenchithanh/.docker/run/docker.sock` exists and belongs
to the operator, but both `docker version` and `docker info` timed out after 20 s.
The initial sandbox probe was permission-denied; the outside-sandbox timeouts are
an independent daemon-availability failure, not invalid GitHub authentication.
No daemon restart/reset, context switch, pruning or unrelated stop was attempted.

For each of `interim-v1`, `final-v1` and `expanded-v1`, fresh provisioning, exact
rerun, private credential retrieval/login, actual counts/size/durations, protected
MinIO readbacks, live recovery and cleanup remain NOT_RUN for this follow-up.
Full-scale Expanded, remaining API feature scenarios and real production-browser
Learner/Instructor/Admin journeys are likewise blocked; historical observations
retain their original revisions. SMTP, live reminders and provider playback are
not claimed. Hosted generic CI does not execute this standalone workflow.

OpenAI Codex assisted these bounded corrections. Author tests and independent
source/offline delta review do not establish formal CODEOWNER acceptance, live
runtime acceptance, educational accuracy, protected integration or deployment.
Final exact-head automated checks/review and independent delta outcome are
reported on PR #347; unresolved runtime acceptance remains required regardless.

### SD05 additional automated-review corrections — 4 December 2026

Review `6190960938` at `1d2b6c8bab0ef12eddfd506dd8a71893ab9305ca`
introduced these bounded follow-up obligations; no educational content was audited.

| Finding | Disposition and evidence |
| --- | --- |
| R20 denied-response oracle | FIXED_AND_VERIFIED offline: Auth 401/403 probes match the actual CT18 safe ProblemDetail fields, exact generic detail/path, media type, no-store and Bearer challenge where required. Expected status with extra protected payload, unsafe detail or wrong path fails without printing the response. |
| R21 ended refresh credential | FIXED_AND_VERIFIED offline: retain the post-rotation cm_refresh value only in RAM, independently assert logout removes the cookie, then present that exact retained value through the owned transport and require safe 401. The real CookieJar/HTTP adapter fixture distinguishes missing credentials from a revoked retained credential; a broken-revocation control fails. No credential is journaled or reported. |
| R22 Learner browser evidence | FIXED_AND_VERIFIED as a record correction: frontend.learner and adjacent Instructor/Admin workspace rows are partial; historical observations remain and unrecorded activity/cohort/pagination, full editor/insight and role-specific responsive checks are listed. No new browser execution is claimed. |
| R23 unresolved temporary Admin recovery | FIXED_AND_VERIFIED offline: a positively observed, journal-authorized temporary role/status whose restoration refuses is durably retired before best-effort shutdown of independently owned frontend/backend IDs. Unknown outcomes, database, objects and journal remain; no HTTP/SQL replay or removal. Frontend failure does not skip backend; mismatched IDs are not stopped. Fresh reconstruction refuses provision/credential/API/optional verification; status/cleanup remain. Exact-original pending readback still settles without retirement. Shutdown failure remains explicit. An abrupt killed process can retain its temporary account until a subsequent recovery/cleanup attempt; no watchdog guarantee is claimed. |
| R24 ID-less creation | DUPLICATE of the documented R04/R16 ownership boundary: pending creation cannot distinguish unsent from applied-with-lost-ID. Retirement/quiescence are available, deletion requires external reconciliation, and no name adoption or automatic create replay is permitted. |
| R25 initial custody pair | DUPLICATE of the tested credentials-before-inventory manual-reconciliation boundary. The original root is retained, never rotated; daemon-unavailable initialization is a separate corrected case. No atomic two-file initialization or automatic partial-custody repair is claimed. |

Executed follow-up: **57 shared + 27 expanded tests PASS**, all three admissions,
three additional negative controls, compilation/whitespace checks, protected-input
byte equivalence and the same six-call fixed-input SQL hash above.

These corrections do not establish live Auth, PostgreSQL/MinIO, browser or recovery
acceptance. The daemon limitation and TECHNICAL_CLOSURE_BLOCKED verdict above remain.
Final revision, focused independent rereview and automated checks are reported on
PR #347; original 1d2b6c8b results remain revision-bound historical evidence.

Hosted `1d2b6c8b` CI completed with 19 successful checks; Chromium and the dependent
E2E aggregate failed. Chromium recorded 99 passes, four skips and a 15-second
new-page timeout at `e2e/tests/adaptive-flow.spec.ts:1497` (FE19 modifier-click);
cleanup succeeded. Those frontend/E2E/application paths are unchanged, and the
standalone SD05 runtime is not invoked by this workflow. No SD05 causal defect is
established and no unrelated frontend/test change or old-head rerun was made.
The corrective follow-up's exact-head results must be assessed separately.

Focused independent follow-up found one additional R20 oracle gap: permissive
JSON parsing discarded earlier duplicate fields. Raw denial parsing now rejects
duplicate keys/non-finite constants, including media parameters containing the
string `application/json`, before comparison. Raw-wire safe/unsafe controls pass;
no current backend disclosure is alleged. The final suite is **58 shared + 27
expanded PASS**; the original 57/27 result remains bound to `8f31a303`.


### SD05 final lifecycle and probe corrections — 4 December 2026

CodeRabbit review `6191344368` at `5d224a6c` exposed the following affected
mechanisms. Independent source models reproduced the uncertain-start and
initially-Hidden publication cases; no broader R01–R10 review was repeated.

| Finding | Correction and verification boundary |
| --- | --- |
| R26 role evidence | Preserve the historical observation text, but qualify Instructor Teaching/Grading/content/Learners populated/empty views and Administrator Overview/Users/Courses/Reports/Audit separately. The mobile observation belongs only to Learner; all three statuses remain partial. |
| R27 frontend shutdown oracle | Assert frontend and backend shutdown in the normal case; injected frontend failure must be attempted, reported unresolved and leave backend independently stopped. |
| R28 recovery Ctrl+C | Positively observed, journal-authorized temporary fields are contained on handled interruption/readback failure, with durable retirement and owned application shutdown before propagating KeyboardInterrupt. Exact-original pending reconciliation remains non-retiring. |
| R29 refresh rotation | Capture the login cookie only in RAM and require a distinct valid post-refresh cookie. A 200 response without cookie replacement fails. |
| R30 bearer revocation | Require refresh PublicUser identity, then use the exact refreshed bearer on the existing enrolled Course Mastery Map and verify courseId/learnerId before logout. Require safe denial for that same bearer afterward. Invalid and wrong-identity positive-read controls fail; no invented current-user endpoint. |
| R31 original Admin failure | Contain refused, unknown and handled-interrupt outcomes during the original temporary role/status cycles, without waiting for rerun. Preserve unknown promotion/restoration journals, no replay/removal; failed final restoration readback also retires. |
| R32 pending Docker start | Persist not_submitted → pending before dispatch → done only after acknowledgement. Pending and absent legacy markers block start replay, backing shutdown and all removal despite a non-running snapshot; independently known applications can still stop. Crash-before-dispatch, lost ack, ack-before-save, delayed start and legacy controls preserve uncertainty. No legacy marker is inferred from current state. |
| R33 publication ownership | Owner-read all Lesson/Quiz originals before any visibility PUT, refuse initially Hidden fixtures, persist originals/target bindings before changes and use them on restart. Active legacy or changed originals refuse. Explicit --ack-exclusive-use is required before custody/API access. Pre-read plus exclusive-use acknowledgement is not atomic CAS; concurrent outside edits remain unsupported and require a separate product/operational decision if needed. |

These are source/offline corrections, not live Docker/PostgreSQL/MinIO or browser
acceptance. The most recent actual guarded command at `5d224a6c`, fresh
`interim-v1` custody, refused unavailable Docker after 20.102 s with exit 2 and
only a private lock file; no credentials, inventory or resources were created.
Shared daemon unavailability made repeating that attempt for Final/Expanded
unnecessary. The later source revision does not promote this into live execution.
Runtime acceptance remains TECHNICAL_CLOSURE_BLOCKED; final checks and independent
affected-delta outcome are recorded on PR #347.

Executed for this delta: **63 shared + 31 expanded tests PASS**; seven new adverse
mutants are rejected, including no frontend stop, uncaught recovery interruption,
missing rotation/positive-bearer checks, deferred original containment, unsettled
start backing shutdown and static publication originals. All three admissions and
six fixed-input fresh SQL calls remain equivalent; protected resource bytes are
unchanged. The prior `5d224a6c` head completed all 21 hosted checks successfully;
its final CodeRabbit review is the source of R26–R33 above. New-head automated
results remain separate.

Independent pre-publication review of `48f123e4` found two further causal gaps:
R34 applied publication capture to unrelated chapter/lesson reorder cycles; R35
let malformed Admin page/row shapes escape retirement via KeyError/TypeError.
Publication capture is now an explicit mode only for the two visibility cycles;
real-helper reorder controls preserve the existing Course readbacks. Admin final
readback validates its page/list/row shape and actual userId/email/role/status,
with malformed/wrong-target results converted to contained refusal. No application
API or educational input changes. The corrected suite is **64 shared + 32 expanded
PASS**; restoring either defect fails its focused regression.

The `36cf44c5` CodeRabbit review `6192181049` identified six further scoped gaps;
its architectural initial-read concern duplicates R37 below. These corrections
supersede the affected R14/R23/R28/R31 source mechanisms, without changing the
earlier revision-bound measurements or runtime limitations.

| Finding | Correction and offline oracle |
| --- | --- |
| R36 mastery fixture owner read | Use the actual publication-capture helper, model owner Quiz GET with its real published boolean, and require that GET before every injected mastery/timer interruption. Bypassing capture fails the fixture. |
| R37 initial recovery read | First SQL read, malformed rows and unrelated drift are inside containment. An unsettled journal triggers retirement/shutdown on read refusal or Ctrl+C; completed history with no observed temporary state does not. Exact-original pending restoration still reconciles without retirement. |
| R38 restore acknowledgement | A readback showing the journaled temporary role/status triggers containment even when restoration is marked done. An acknowledged-but-ineffective restore is never replayed; role/status controls retain the temporary row and stop both owned applications. |
| R39 journal persistence failure | Catch OSError after a temporary Admin change may have been submitted; attempt retirement persistence and each owned application shutdown even if persistence fails. Transient/permanent failures after promotion and restoration are injected. Permanent write failure reports retirement persistence UNVERIFIED and requires manual reconciliation before further commands; durable fencing cannot be guaranteed by an unwritable filesystem. No deletion or mutation replay. |
| R40 interruption oracle | The recovery-read Ctrl+C case now explicitly requires a backend stop attempt and stopped readback, alongside frontend containment. Interrupted shutdown and mismatched ownership retain their separate limitations. |
| R41 post-restore notification resume | Persist observed/restored cycle phases, result and original baseline. Reconstruction resumes only post-restore reads after successful observation/restoration, including delayed genuine notification visibility, with exactly one hide/restore pair. A failed temporary-state observation may open a distinct cycle after acknowledged restoration; unknown writes still refuse. Active legacy cycles lack this proof and require manual reconciliation. |

Executed **67 shared + 32 expanded tests PASS** on this corrective tree. All six
restored-defect mutants fail their targeted regression. The three profile
admissions pass; all 239 protected inputs and the six fixed-input mutating SQL
calls remain identical to incoming. Python compilation and whitespace checks pass.
These are source/offline corrections; real PostgreSQL/Docker/MinIO/application
qualification remains blocked. This does not establish runtime acceptance,
independent CODEOWNER approval, educational acceptance or merge authority.
Independent delta review ran 11 focused checks, rejected six independently built
mutants, and terminated child processes after real atomic observed/restored
checkpoint writes. Disk-only reconstruction retained a nonempty original baseline,
attempt 1 and exactly one hide/publish pair, including a completed rerun. No
reproducible actionable finding remained in this assessed source delta; runtime
acceptance and formal review remain open.

Review `6192535957` on `2a066dfb` added the following bounded follow-up. The
architecture concerns were independently reproduced before correction; they do
not broaden runtime or educational acceptance.

| Finding | Disposition and verification boundary |
| --- | --- |
| R42 unsaved shutdown result | FIXED_AND_VERIFIED offline: track result persistence separately from durable retirement. A failed final save reports unresolved roles before propagating interruption, even if initial retirement was saved. Backend stop failure/Ctrl+C plus final OSError controls inspect the older disk inventory and require the warning. |
| R43 acknowledged restore without readback | FIXED_AND_VERIFIED offline: owner-read Lesson/Quiz publication after restore; actual lab chapter/lesson ordering callbacks read the Course's exact original order. Ineffective 200 and failed GET keep the cycle restored, not done; retries only read the acknowledged restoration. Real lab call-site controls reject bad chapter/lesson restores. Completed historical cycles retain their original evidence boundary. |
| R44 retry before Admin reconciliation | FIXED_AND_VERIFIED offline: an unsettled Admin journal triggers guarded load/reconciliation before prepare_stack can restart listeners; successful preload is not repeated. Target, retained-input, malformed-target, stopped-backend and pending-start refusal controls run the real CLI/load path, preserve all guards, retire and independently stop only positively owned applications. Same-daemon verification is required before any stop; unavailable/changed daemon leaves shutdown unresolved. Pure admission still precedes custody access; invalid source cannot trigger automatic containment and requires an operator cleanup decision. |
| R45 independent resource containment | FIXED_AND_VERIFIED offline: malformed inspection becomes safe Refused, including non-boolean running state. A bad frontend inspect cannot skip the validated backend. Pending-deletion inspection timeout/OSError leaves that resource unresolved, continues other writer shutdown, and preserves backing/removal barriers. No malformed result is interpreted as absence or ownership. |
| R46 definitively rejected optional restore | BLOCKED_WITH_EXPLICIT_LIMITATION: intentional manual-reconciliation boundary. Unlike an unknown outcome, rejection is known, but the optional verifier still does not replay it or open another cycle. Explicit diagnostic/documentation and real disk reconstruction prove zero retry requests; the fixture can remain temporarily hidden until operator reconciliation. No automatic-recovery claim is made. |
| R47 notification baseline oracle | FIXED_AND_VERIFIED offline: seed an older notification with the exact expected message. Disk-only resume must reject that old ID, then accept a delayed matching new ID with no extra publication PUT and the original nonempty baseline. |

The corrective tree passes **72 shared + 35 expanded tests**. All three admissions,
239 protected input files, six fixed-input mutating SQL calls, Python compilation
and whitespace checks remain unchanged/passing. Actual runtime remains blocked.
Seven author mutants and nine independently constructed mutants are rejected.
Independent review passes 11 focused checks plus real CLI/load positive controls:
exact-original pending restoration settles with one preload, SELECT-only SQL and
no HTTP or lifecycle mutation; completed history keeps normal ordering. Additional
malformed-running-state and deletion-OSError controls retain ownership/backing/
removal barriers. No actionable finding remains in the assessed source delta.

Review `6192813021` on `2497d539` added four precise follow-ups:

| Finding | Correction and offline evidence |
| --- | --- |
| R48 first daemon admission | FIXED_AND_VERIFIED: initial provision daemon admission is inside the unsettled-Admin failure boundary. A transient failure or Ctrl+C records retirement and a separately verified containment probe can stop owned apps. Persistent daemon refusal records both shutdowns unresolved and sends no per-ID command. Fresh admission failure still creates no custody pair. |
| R49 restore ACK before verified checkpoint | FIXED_AND_VERIFIED: done restoration alone is insufficient. A separate readback_verified=true checkpoint follows exact canonical account readback or the identity-bound final Admin API readback. Legacy ACKs without proof preflight before startup; pending promotion stays unresolved. Atomic marker-write failure rolls RAM proof back, preserves unverified disk custody and triggers containment. Exact-original pending or done ACKs settle read-only without restore replay. |
| R50 unverified stop oracle | FIXED_AND_VERIFIED: every malformed frontend inspection case requires absence of a frontend stop event, alongside independent backend shutdown and retained removal barriers. |
| R51 active reorder recovery | FIXED_AND_VERIFIED: independently reproduced the bot's initially unverified report. A failed temporary observation plus ineffective restore ACK previously allowed a new reorder. Separate restore_check validates original Course order before any new cycle; wrong order refuses without another PUT. Disk-only repair/resume controls then allow the required new temporary observation. |

The corrective tree passes **74 shared + 36 expanded tests**. Runtime qualification
remains blocked; the new Admin checkpoint changes no educational input, stored
credential, deadline, target guard, SQL insert or production API.
Five author mutants and five independent mutants fail. Independent review passes
10 focused checks, real CLI/load positives for pending, legacy done ACK and proven
done journals, and real child termination immediately after a durable ineffective
ACK. Fresh reconstruction stays unresolved and retires before prepare, without
replay/removal. Literal-True proof and pending-promotion controls pass; no actionable
finding remains in the assessed source delta. This is not live acceptance.
Main subsequently advanced externally to `0f24e666` (PR #340). The feature-branch
sync retains upstream documentation plus the exact prior SD05 inventory sections;
all product/backend/frontend/E2E/infrastructure files match that main revision.
The integrated tree repeats **74 + 36 PASS**, unchanged six-call SQL hash and all
239 protected inputs. Notification destination/type fields are additive; the
retained CT26 producer message is unchanged. Real profile qualification on this
integrated application remains blocked; no upstream product delta is claimed as
newly authored SD05 work or fresh runtime evidence.
Independent integration review confirms 692 indexed product files equal upstream,
exact conflict-section preservation, unchanged verifier AST/runtime/dataset/SQL,
compatible consumed DTO/denial/cookie contracts and additive notification fields.
Its admission/response-shape controls pass; actual migration/runtime and formal
acceptance remain unverified.

### SD05 runtime qualification — 5 December 2026

Incoming PR #347 HEAD is `5b4dbfcfabb7e8011883a81c4633af8c46fa46c6`;
main/merge base remains `0f24e6660c538d8da3eedf5293d8c75b3a691548`.
After the operator restarted Docker, the selected local `desktop-linux` daemon
responded normally (Docker 29.8.1, Linux arm64). Earlier unavailable-daemon
observations remain historical. This pass used new, distinct operator-owned
private custody and disposable networks/containers; no existing stack was adopted.

| New finding | Correction and evidence |
| --- | --- |
| R52 baseline material-count admission | FIXED_AND_VERIFIED: Interim contains four published **and one hidden** seeded material; Final adds twenty text materials and the protected L01 PDF. Expected totals are corrected from 4/25 to **5/26**, without changing a seed or resource. Actual Interim initially refused at its final count check; corrected fresh/rerun and Final fresh/rerun pass. The structural seed-row regression fails before the correction; independent controls reject each old count separately. |
| R53 interrupted network deletion | FIXED_AND_VERIFIED: this Docker daemon reports `Error response from daemon: network <full-ID> not found`. A real acknowledged network deletion followed by injected ACK loss left durable `deleting` custody that the old matcher could not settle. Cleanup now accepts this exact message only for the recorded 64-character lowercase network ID on the pinned daemon. The same live custody then cleans successfully. Wrong-ID, permission and generic-not-found controls refuse; independent container-kind/short-ID/uppercase-ID controls also refuse. No name adoption or additional removal is introduced. |

Both corrections received focused independent source/offline delta review with no
actionable finding. The reviewer ran seven Profile tests and twenty lifecycle
tests plus independent adverse controls. This is technical review evidence, not
formal CODEOWNER/QA acceptance or independently executed runtime evidence.

#### Actual profile workflow

Commands used explicit private `--state-dir` values outside the checkout:

```bash
python3 -B sample-data/manage.py provision --profile <profile> --state-dir <new-private-state>
python3 -B sample-data/manage.py status --profile <profile> --state-dir <same-private-state>
python3 -B sample-data/manage.py credential baseline/instructor --profile <profile> --state-dir <same-private-state>
python3 -B sample-data/manage.py cleanup --profile <profile> --state-dir <same-private-state>
```

The selected credential CLI was captured only through a private ephemeral PTY and
compared in memory, without logging its output. Real logins passed for both
Interim accounts, all six Final accounts and representative Expanded roles.
Backend health and production frontend HTTP readbacks passed. Exact reruns kept
resource identities, credential root/hashes/deadlines, canonical snapshot and
activity counts unchanged. The initial failed Interim installation was retained
for designated fault probes and cleaned; the successful fresh Interim below used
new custody. No retired custody was reset or reused.

| Profile | Fresh / exact rerun wall seconds | Actual relational boundaries | DB bytes after rerun | Active storage objects / bytes |
| --- | --- | --- | ---: | --- |
| interim-v1 | 44.366 / 9.679 | 2 users, 3 Courses, 4 Lessons, 5 materials; no assessment/activity rows | 9,361,075 | 0 / 0 |
| final-v1 | 49.968 / 23.618 | 6 users, 4 Courses, 24 Lessons, 26 materials, 20 Skills, 120 Questions, 82 Quizzes, 2 Assignments, 3 Enrollments; no Attempts/submissions | 9,909,939 | 1 / 676,545 |
| expanded-v1 | 524.320 / 153.443 | Baselines plus the full canonical Expanded inventory and actual application activity below | 13,326,003 | 47 / 2,212,623 |

Expanded additions measured 24 Courses (20 published/4 hidden), 64 Chapters,
168 Lessons (160 published), 168 text/24 video/16 PDF materials, 100 Skills,
600 Questions, 136 Quizzes, 928 memberships and 24 Assignments. Actual business
activity was 180 Enrollments, 150 graded Attempts, 30 submissions (20 graded),
30 discussion roots/30 replies and 10 reports (5 resolved). Combined initial
totals were 75 users, 28 Courses, 192 Lessons, 234 materials, 720 Questions,
218 Quizzes, 183 Enrollments, 255 notifications and 9 audit records. These are
database readbacks, not intended loop counts. All protected material/submission
bytes passed application readback; the baseline PDF is outside the sixteen SD05
PDF additions. Initial fresh DB size was 13,276,851 bytes.

#### Security, recovery and capability evidence

- The actual built backend image supplies Bash/cat/head/timeout. Real application
  login, isolated cookies, refresh/logout, JSON, conditional API and protected
  binary exchanges use the immutable-container relay. A separate container made
  from that same image ran a synthetic wire fixture: JSON, 61,440 exact binary
  bytes, stdin-only synthetic bearer, non-followed redirect, refused invalid JSON,
  truncation/oversize, unowned/stopped target and no replacement-host fallback all
  pass. A slow exchange refuses after 60.385 seconds. Wire faults are synthetic;
  they are not claimed as naturally occurring application responses.
- The production snapshot SQL executed twenty real PostgreSQL read-only snapshot
  queries against a small separate structural fixture: extra graph/Question/Quiz
  membership rows, missing rows and non-ID fingerprints change the snapshot;
  unrelated lab/hidden rows do not. Real Final and post-lab Expanded completed
  loads verify read-only without loader replay. A controlled 2040 process clock
  proves completed-load verification and incomplete-load expiry refusal against
  the real Final DB without changing retained deadlines or the host clock.
- A new minimal PostgreSQL-only fixture proves durable initial-attestation
  interruption, nonempty-pending refusal, single-write resume, wrong-cluster
  refusal and preservation of a conflicting setting. A designated Interim API
  Course creation followed by injected ACK loss retains a durable unknown journal
  and refuses replay. Real interrupted container/network cleanup proves durable
  retirement, independent writer shutdown before backing services, and exact
  absence reconciliation. A restarted backend's changed ephemeral host port was
  refused; no recorded binding was rewritten to continue. Remaining pending-start,
  permanent-write-failure and historical fault permutations retain their prior
  independent/offline evidence and manual-reconciliation boundaries.
- The existing `test_provision.py --live -v` suite, explicitly bound through
  `CODEMASTERY_SD05_TEST_STATE`, passes **5/5** wrong-cluster, unattested-DB,
  conflict/duplicate and Attempt-frozen-membership guards with unchanged counts.
- `verify_api.py --state <owned-state> --execute --ack-exclusive-use` passes
  **153 checks** across all four phases: lab, mastery, content publication and
  moderation. A bounded supplemental pass reaches **210 cumulative checks**:
  all twenty public Course details/eight language tracks; PDF upload, ungraded ZIP
  replacement, protected owner bytes, foreign-Learner refusal and grading;
  Administrator hide of the optional owner-published lab, final Hidden state and
  audit. Real mastery observes Unknown/Mastered/Weak/Learning and actual one-second
  expiry. Generated recommendation history contains continue=4, skip=76 and
  remedial=14; no scores/mastery/notifications/audit history were inserted directly.
- Production Chrome verifies eleven primary Learner routes, real History-to-Quiz
  Result handoff, protected PDF download (209,061 bytes), distinct catalogue pages
  of 20/3 items and no-Enrollment Home/My Courses. Instructor verifies thirteen
  primary/editor routes and three empty-cohort routes. Admin verifies all five
  workspaces, distinct Users pages of 20/20 rows and empty search results. Each
  role has a representative 390px viewport with document width 390px. No mock,
  preview, educational accuracy audit or provider-playback claim was used.

Optional lab/activity is separate from canonical floors: one hidden authoring
Course (four Lessons, two Skills, two Questions, one Quiz/Assignment), one hidden
one-second Quiz, four extra Attempts, one membership, three posts/two reports and
one graded replacement submission. Post-lab canonical readback still matches;
both Admin restoration readback proofs are durable and no Admin probe is
unsettled. Active protected objects become 48 / 2,212,775 bytes; DB size is
13,579,955 bytes. All installations and auxiliary fixtures were ownership-cleaned,
exact owned resource absence confirmed, private custody/images retained, and
temporary browser sessions closed. Existing unrelated containers were not stopped.

#### Test selection and remaining gates

**76 shared tests PASS**, all three pure profile admissions and whitespace checks
pass. All **239 protected inputs** are byte-identical to incoming; loader/payload/
HTTP methods are unchanged, so the prior six-call fixed-input SQL equivalence and
unaffected 36 expanded offline tests remain applicable without another run.
Full local Backend/Frontend/multi-browser/VM matrices and another broad R01–R51
audit are `NOT_NECESSARY_WITH_JUSTIFICATION`: unchanged product/dependencies,
applicable incoming 21/21 hosted checks and new targeted runtime evidence.
Final remote-head CI/automated-review state is recorded on PR #347 separately;
incoming checks are never promoted to a later SHA.

`capabilities.json` now records 45 technically VERIFIED rows, one partial external
video row and five NOT_RUN unavailable/externally unconfigured rows. SMTP delivery,
live reminders, profile editing, unsupported selectors/producers and provider
playback remain outside the established runtime evidence. Permanent filesystem
failure, unknown outcomes, rejected optional restoration (R46) and pending/legacy
starts retain their documented manual boundaries. Educational/assessment-content
accuracy, formal QA/CODEOWNER acceptance, conversation resolution and protected
integration remain separate. No PR merge, auto-merge, production seeding/deployment,
security/ownership bypass or fabricated approval occurred. OpenAI Codex assisted
the corrections, qualification and evidence; independent source review is bounded
as stated above.

### SD05 targeted finding remediation — 5 December 2026

The Leader authorized named, substantiated educational errata and same-cause
occurrences in PR #347. Its initial repository-wide ownership proposal is
superseded by the later sample-data-only instruction. Incoming runtime
baseline: `9a53c9e08db7f70f533d9fffb6b3b96de20d9ac7`; its runtime results above
remain historical. This delta corrects 89 lesson adaptations and four question
wordings, reconciles checksums/bytes and SQL source coordinates, and retains all
600 answer masks/identities. The five open CodeRabbit threads are covered by the
DOM/reference-link fixes. Raw-source-only errors outside selected published
excerpts are disclosed in `resources.json.knownSourceErrata`; pinned references
are preserved. The intended TypeScript spelling correction was already correct;
intentional misspellings in the diagnostic example remain intentional.

Delta verification: `python3 -m unittest discover -s sample-data/expanded-v1 -p
test_provision.py -k Inventory -v` passes **7 tests**, including new MDN/reference
and SGML-location regressions. All three `provision.py --profile <profile>
validate` admissions pass. C array-bound/input, allocation and struct examples,
and C++ failed-input/Point examples compile and execute with AddressSanitizer and
UndefinedBehaviorSanitizer (**11 input cases**); the actual repaired Python
initializers pass both `can_fly` values. TypeScript **7.0.2** strict checking of
the named type/method witnesses reports zero diagnostics. Parsing the 89 changed
Markdown lessons preserves **318 links, 1,309 inline-code spans and 335 fenced
blocks**, without the reported broken raw-host links or empty inline-code spans.
A new local Chrome session passes **18 targeted DOM checks**, including connected
and disconnected comparison, alternative removal/reattachment, reentrant `once`,
cancelable form submission and the actual listener/delegation examples; it is closed.

Preservation checks compare all **68** retained source/Markdown/license/PDF and
baseline-seed files byte-for-byte with the incoming commit, all 600 masks, the
596 unchanged questions, and all non-provenance catalogue fields. The repository-wide
catch-all verified at `04d8426` is historical and superseded. The ownership-only
follow-up restores the pre-`fa060a6` map outside `sample-data/`, with a sole
`/sample-data/ @chi-thanh-nguyen` rule inside it. Validation compares effective
owners for **254 sample-data paths**, **739 other tracked paths** and **112
future-path probes**: PASS. All **87** non-sample rules and their order are
byte-identical to that baseline. GitHub CODEOWNERS syntax is checked after push;
`git diff --check` passes and the completed `sample-data/` tree is unchanged.
No application/runtime tests are repeated for this ownership/documentation delta.
Base-branch review eligibility and branch protection are unchanged.
No full technical review, full runtime installation, PDF/course/bank audit or
C# compiler run is claimed. No C# toolchain is installed; the named corrections
were checked against the retained declarations and official language guidance.
Independent educational/key acceptance and protected human integration remain
separate. Hosted CI/scanner results must be assessed on the pushed delta head;
incoming-head successes do not qualify that new SHA.
