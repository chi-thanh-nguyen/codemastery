# Development setup

Use this guide to configure and run a local checkout. Start with the Compose
workflow for a complete local stack, or run the backend and frontend on the host
against the same local PostgreSQL and MinIO services.

[Testing](testing.md) owns suite selection, isolation, regression obligations and
execution evidence. [Deployment](deployment.md) owns release artifacts, the VM,
production identities, TLS and recovery. [Frontend contract records](decisions/frontend-contracts.md)
own the relocated CT16/CT37 and bounded consumer decisions. Requirements,
architecture and effective ADRs retain their existing authority.

Implementation facts were reviewed at
`490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`. Commands below describe supported procedures; this guide is not a claim that a
particular checkout has passed them. Current package versions, image digests,
variables and migrations remain in their checked-in sources.

- [Prerequisites](#prerequisites)
- [Environment file](#environment-file)
- [Local Docker Compose runtime](#local-docker-compose-runtime)
- [Host backend development](#host-backend-development)
- [Frontend setup and validation](#frontend-setup-and-validation)
- [Configuration reference](#variable-scopes)
- [Troubleshooting and safe recovery](#troubleshooting-and-safe-recovery)
- [Technical records](#technical-records)

## Prerequisites

| Workflow | Required tooling |
| --- | --- |
| Complete local Compose stack | Docker Engine and the modern Docker Compose plugin; registry/package access for uncached build inputs |
| Host backend | Java 25 LTS JDK and the checked-in Maven Wrapper in `backend/`; Docker for integration verification |
| Host frontend | Node.js `^22.12.0 \|\| ^24.0.0` and npm; install the tracked lockfile with `npm ci` |
| Browser/E2E verification | The frontend/E2E npm dependencies, pinned Playwright browsers, local Docker daemon and Python 3 available as `python3` |

The backend uses Spring Boot 4.1.1. No global Maven, PostgreSQL or MinIO
installation is required. Compose image builds do not need host Java or Node.
Exact frontend packages are pinned in [package.json](../frontend/package.json)
and its lockfile; the [Maven Wrapper properties](../backend/.mvn/wrapper/maven-wrapper.properties)
select Maven 3.9.16. No npm engine or exact Docker version is declared.

The complete local stack uses loopback ports 5432, 9000, 9001, 8080 and 5173.
Keep them free, or run only the infrastructure services needed by host processes.
A Compose frontend and a host Vite server cannot both bind port 5173.

The lifecycle-managed E2E runner supports macOS and Linux process identities and
requires a local Unix-socket Docker context, including Docker Desktop's local VM.
It refuses remote `tcp://` and `ssh://` daemons. Its private run inventory lives
outside the checkout under `~/.codemastery-e2e/`; unsupported or uncertain process
ownership is preserved for reconciliation. See [the lifecycle guide](testing.md#browser-harness-and-e2e-suite)
for host qualification, admission and recovery limits.

## Environment file

From the repository root, create an untracked local file:

```bash
cp .env.example .env
```

Edit that file locally. Replace every active placeholder before startup:

1. Set `POSTGRES_DB`, `POSTGRES_USER` and `POSTGRES_PASSWORD` for the local
   PostgreSQL volume's first initialization.
2. Set matching actual values in the separate `DB_NAME`, `DB_USER` and
   `DB_PASSWORD` entries. This matching-identity simplification is local only.
3. Set `MINIO_ROOT_USER` and `MINIO_ROOT_PASSWORD` for administration, then
   separate `STORAGE_ACCESS_KEY` and `STORAGE_SECRET_KEY` for the application.
   The application username must differ from the root username.
4. Set `JWT_SECRET` to exactly 64 hexadecimal characters. The consumed JWT
   lifetime must remain `PT15M`.
5. Set all three `APP_QUIZ_AUTO_SUBMIT_*` and four `APP_DEADLINE_REMINDER_*`
   inputs described below. Both features validate their inputs eagerly, even
   when disabled; enablement is independent.
6. For a host frontend, set public `VITE_API_BASE_URL=http://localhost:8080`
   when using the default local backend address. Compose supplies that value
   as its frontend build argument if it is absent.

Generate random secret material locally, for example:

```bash
openssl rand -hex 32
```

Do not paste generated values into documentation, commits or issue reports.
Keep real environment files, passwords, JWT/storage secrets and real academic
credentials untracked. Never expose them through `VITE_*`.

### Shared Spring / Compose value format

Spring imports the file as Java properties; Compose parses it as dotenv. For
values shared by both, use conservative unquoted ASCII `KEY=value` lines. For
secrets, ASCII letters, digits, `_`, `-` and `.` avoid cross-parser escaping while
retaining the necessary random strength. Backslashes, `$` interpolation,
whitespace, quotes and inline-comment syntax can have different meanings.
Do not use `export` statements or source the file as a shell script.

### Required quiz-expiry inputs

[ADR007 §3.2](decisions/007-batch-03-contract-approvals.md#32-ct38featurequiz-expiry)
and `AppConfig.QuizExpirySettings` require:

| Variable | Accepted value |
| --- | --- |
| `APP_QUIZ_AUTO_SUBMIT_ENABLED` | Exactly `true` or `false` |
| `APP_QUIZ_AUTO_SUBMIT_DELAY_MS` | Decimal integer 1–2147483647, in milliseconds |
| `APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE` | Decimal integer 1–2147483647 |

There are no production defaults. The template contains placeholders, not usable
settings. Choose explicit local values; a disabled local scheduler still needs
valid delay and batch inputs. `SCHEDULING_ENABLED` does not substitute for these
feature inputs. The obsolete `ATTEMPT_AUTO_SUBMIT_DELAY` binding is unsupported.

Enabled passes use fixed delay, do not overlap within one process, discover
candidates by keyset pages and process each candidate in its own write unit.
Course-root locking serializes competing workers. Disabling the scheduler does
not permit late answer saves or submissions. A deployed timed-attempt capability
needs separately qualified enablement, operator tuning and finite database
budgets; local startup does not establish those conditions.

## Local Docker Compose runtime

Run these commands from the repository root after configuring the local file:

```bash
docker compose --env-file .env \
  -f infrastructure/docker-compose.yml config --quiet

docker compose --env-file .env \
  -f infrastructure/docker-compose.yml build

docker compose --env-file .env \
  -f infrastructure/docker-compose.yml up -d

docker compose --env-file .env \
  -f infrastructure/docker-compose.yml ps -a
```

Use `config --quiet`; printing the rendered model can expose secrets. The project
is named `codemastery`. Its five services use the default project network, no
source bind mounts, no fixed container names and no explicit restart policies.
All published ports bind to `127.0.0.1`.

This is the local development model. The VM release uses it only through
`infrastructure/vm/deploy.sh` and the VM override, which replace local builds and
published ports with the release topology and HTTPS ingress. Follow
[deployment.md](deployment.md); do not start that override as a local shortcut.

### Services and local URLs

| Service | Host address | Container address / role |
| --- | --- | --- |
| Frontend | <http://localhost:5173> | Nginx HTTP on 8080; static SPA |
| Backend | <http://localhost:8080> | Spring Boot on 8080; REST operations under `/api` |
| PostgreSQL | `localhost:5432` | `postgres:5432`; relational data and Flyway history |
| MinIO API | <http://localhost:9000> | `minio:9000`; private S3-compatible object storage |
| MinIO Console | <http://localhost:9001> | Local administration using the root identity |

Open the frontend through `http://localhost:5173`, the literal origin Compose
allows for CORS and trusted cookie operations. `http://127.0.0.1:5173` is a
different origin. Browser requests cannot resolve the internal hostname
`backend`; their public API address is `http://localhost:8080`.

The PostgreSQL image is built from
[infrastructure/postgres/Dockerfile](../infrastructure/postgres/Dockerfile),
using PostgreSQL 17.11 on Alpine with the approved `su-exec` replacement.
Compose pins the third-party Community MinIO and MC builds by immutable index
digest. These local choices do not constitute production storage admission.

### Initialization and startup ordering

PostgreSQL initializes `POSTGRES_*` only when its named data volume is empty.
The backend waits for PostgreSQL health and successful completion of the
one-shot `minio-init` service. The frontend starts independently.

The initializer waits for MinIO readiness with a 120-second bound, creates the
bucket idempotently and reconciles/enables the separate application identity.
It attaches `codemastery-local-storage` and refuses unexpected broader or group
policy bindings. It checks bucket access as the application user and removes
its temporary administrative MC configuration on exit. Existing objects are not
deleted. Initializer failure blocks dependent backend startup. Administrative and
application passwords reach MC on stdin, not command arguments; the initializer
rejects control characters and values over 4096 bytes before invoking MC. Use
the shared conservative value format rather than relying on parser escaping.

The policy grants `GetBucketLocation` and `ListBucket` for the configured bucket,
and `GetObject`, `PutObject` and `DeleteObject` for its objects. It grants no
administration, bucket deletion or anonymous access. Backend and initializer
share the resolved `STORAGE_BUCKET` and `STORAGE_REGION` values.

Compose explicitly sets Docker-internal database/storage addresses,
`SERVER_PORT=8080` and `CORS_ALLOWED_ORIGINS=http://localhost:5173`, and forwards
its declared secrets, quiz-expiry and deadline-reminder inputs. Optional root-file settings are
not automatically forwarded to containers; see [variable scopes](#variable-scopes).

Flyway applies the checked-in V001–V009 migrations and validates applied
checksums. Hibernate validates mapped schema with `ddl-auto=validate`;
`open-in-view=false` keeps database access out of response streaming. Startup
creates no synthetic users, courses or object fixtures. Never edit an applied
migration or run repair to conceal a checksum mismatch.

Compose has PostgreSQL and frontend health checks, but no backend health check.
The anonymous nondetailed `/actuator/health` endpoint reports availability, not
feature acceptance; other Actuator paths and generated API documentation remain
denied by the security chain. Inspect local state without rendering configuration:

```bash
docker compose --env-file .env \
  -f infrastructure/docker-compose.yml ps -a

curl -s -o /dev/null -w '%{http_code}\n' \
  http://localhost:8080/api/courses
```

The public catalogue should return 200 once the backend is ready. Examine backend
or initializer logs locally if startup fails, and redact diagnostics before sharing.
Dependency ordering is not an application retry/resilience guarantee.

### Synthetic local data

Follow [sample-data/README.md](../sample-data/README.md) for its current supported
disposable-database loading, validation and credential procedure. The loader and
seed SQL own their inventory and prerequisites; this guide does not duplicate it.
Use only synthetic accounts and the local password corresponding to the hash you
created. Open `/courses`, sign in, and join a published Course to explore
Learner membership. Production screen availability is determined by delivered
route bindings, not by the presence of a preview or an OpenAPI operation.

### Persistence, shutdown, and reset

`postgres-data` retains records and Flyway history. `minio-data` retains objects
and the provisioned storage identity/policy metadata. Ordinary recreation and
`down` preserve both named volumes.

```bash
# Stop containers without removing them.
docker compose --env-file .env \
  -f infrastructure/docker-compose.yml stop

# Remove project containers/network while preserving named-volume data.
docker compose --env-file .env \
  -f infrastructure/docker-compose.yml down
```

`down -v` intentionally deletes both local data volumes, including objects,
users and migration history. Use it only for a deliberate disposable reset after
preserving anything needed; it is not a fix for authentication or migration errors.
The next startup initializes fresh volumes from current inputs. VM state and
recovery follow the separate deployment procedure.

Changing `POSTGRES_*` in the file does not change users/passwords inside an
existing database. Keep the separate matching local `DB_*` entries consistent.

### Existing PostgreSQL volumes

The image accepts an empty volume or a cluster it initialized and marked with
`codemastery-cluster-libc`. An older Bookworm/glibc cluster, or an unmarked older
image volume, is refused with exit 78 and `codemastery-postgres: refusing to start`.
The guard leaves the volume unchanged because musl/glibc collation differences
can make existing indexes unsafe.

Preserve the old volume. Use the exact image that initialized it to obtain a
logical `pg_dump -Fc`, verify the dump inventory, and keep a byte-preserving copy
of the stopped original volume. Restore into a separately initialized compatible
cluster with `pg_restore --no-owner --exit-on-error`, then verify data and indexes
before retiring anything. Do not remove the source volume to make a refused
startup proceed. [ADR003](decisions/003-postgresql-alpine-su-exec-image.md) records
the image boundary; VM migration/recovery is owned by [deployment.md](deployment.md).
Catalogue queries explicitly using `COLLATE "C"` retain that ordering; other
locale-dependent text order can change after logical restore.

## Host backend development

Configure the same local file and run only the infrastructure dependencies:

```bash
docker compose --env-file .env \
  -f infrastructure/docker-compose.yml up -d postgres minio minio-init
```

From `backend/`, use the plugin declared in [pom.xml](../backend/pom.xml):

```bash
./mvnw spring-boot:run
```

A host process uses reachable host values, normally `DB_HOST=localhost`,
`DB_PORT=5432` and `STORAGE_ENDPOINT=http://localhost:9000`. These are application
fallbacks/template examples; Compose overrides its own backend with Docker DNS.
Stop any containerized backend already occupying port 8080 before host startup.

### Backend validation

From `backend/`:

```bash
./mvnw test
./mvnw verify
```

Surefire excludes `integration/`; the unit phase does not need Docker. Failsafe
runs concrete `*IntegrationTest.java` under the approved integration package
and requires Docker. The shared PostgreSQL image/container lifecycle supplies
its own datasource; no real local credentials or Compose stack are needed for it.
`./mvnw verify -DskipITs` retains integration-source compilation while skipping
integration execution and does not replace full verification. See
[testing.md](testing.md) for exact suite placement, isolation and evidence limits.

## Frontend setup and validation

From `frontend/`:

```bash
npm ci
npm run dev
```

Vite loads root environment files through `envDir: '..'`; it does not proxy
`/api`. Use the origin shown by Vite and keep it consistent with backend
`CORS_ALLOWED_ORIGINS`. With the default local contract, use localhost port 5173;
if it is occupied, stop the conflicting local process rather than assuming an
automatically selected port is allowed by CORS/cookie checks.

| Command, from `frontend/` | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript checks without emitted files |
| `npm test` | Vitest/jsdom unit and component suites |
| `npm run build` | Typecheck and production build in `frontend/dist/` |
| `npm run preview` | Serve an already built bundle |
| `npm run test:browser` | Optional presentation browser harness; prerequisites/results in the testing guide |

There is no lint script. Keep the manifest and npm lockfile synchronized.
`node_modules/` and `dist/` are generated local state. Passing unit tests and a
build does not prove real backend/browser integration.

### Current frontend loading behavior

`VITE_API_BASE_URL` is public build-time configuration. The shared HTTP client
accepts an explicit HTTPS origin, an HTTP loopback origin or same-origin `/api`
(with the documented trailing-slash normalization), and rejects other paths,
credentials, query/fragment and namespace escapes. Feature paths are API-root
relative and are decoded by their owning client.

A missing/invalid value allows an independent build but every API request fails
with the safe configuration error; there is no fallback URL. `/api` requires an
actual same-origin proxy, provided by the release target, not local Vite or the
local Nginx target. Standalone Docker builds likewise have no default address;
Compose supplies its local build argument.

Restart Vite after changing environment files. Rebuild production assets/images
when changing the public API base; an environment variable set on the final
Nginx container cannot rewrite an existing bundle. Never pass secrets as Vite
variables or Docker build arguments.

<a id="implemented-capabilities-on-main"></a>

### Delivered production workflows

The actual [route registry](../frontend/src/routes/routePaths.ts) and
[AppRouter composition](../frontend/src/routes/index.tsx) establish activation.
They register Learner learning/Lessons, Quiz intro/exact attempt/history/result,
Assignments and protected Profile; Instructor authoring, Q&A, Skills/mapping/
adaptive settings and grading; and one Administrator group with Courses and
Reports. Administrator starts at `/admin/courses`; Overview, Users and Audit are
unregistered. Notifications admit Learners/Instructors. Preview remains a
separate fixture document. Source presence does not complete independent QA.

FE13 Learner discussion/report slots mount only after FE08 Lesson admission.
Instructor Q&A shares the Course provider/tree/guards. Its `lessonId` query is
screen-owned: absence selects the first canonical Lesson, invalid/duplicate
values select none, and selection participates in history. Reply drafts survive
transient list remounts and clear only on confirmed current success. CT30 text
matches Java whitespace/scalar rules, preserves FEFF verbatim and rejects NUL or
lone surrogates. Changed offset prefixes request explicit refresh; the API does
not offer a cross-request snapshot or polling. The bounded composition decision
is [FE13-DECISIONS-2026-11-29-r1](decisions/frontend-contracts.md#fe13-production-qa-integration--29-november-2026).

FE18 Skills contains Graph, Lesson mapping and Adaptive mode. The Course/session
owner lazily retains Settings after first opening, pairing the exact decoded GET
body/strong ETag and requiring one deliberate conditional PUT plus mandatory GET.
Leaving a child retains sent outcomes/comparison; ordinary unsent edits need
explicit Leave to discard. Graph sequences retain acknowledged/refused/unknown/
unattempted steps, stop unsent steps on departure and show graph-specific results
only in Graph. Mapping stays Saving/Refreshing until its eligible graph read,
including failure recovery/focus. N7 admits only ADR005 §18's closed method/status/
route-specific public text; unspecified errors remain safe generic messages.

FE21 uses server paging/order and verbatim search. Hide owns a fresh confirmation
instance and a synchronous write gate, which survives criteria changes during the
PUT. It reconciles latest criteria by GET, never infers success from disappearance
or replays the mutation. Obsolete-session callbacks cannot affect a replacement.
FE22 uses CT32 status partitions and exact server representations; Hide can resolve
all reports of a target, Dismiss only the selected report. Selection, authoritative
snapshot and nested confirmation lifetime fence callbacks. Every settled current
mutation reconciles, including unknown outcomes and 409. Audit remains backend-only.

Moderation GET/PUT each has a feature-local 30,000 ms total client liveness budget
covering fetch/body/decode. Timeout cannot prove rollback. Current cancellation
exposes read retry or unknown-write feedback/reconciliation. A memory-only
same-generation departure receipt blocks another write until the original deadline,
then invalidates the entry snapshot and triggers one GET. Reload loses the receipt;
background timers and commits beyond that budget remain explicitly uncertain and
can require Refresh. This is neither a server SLA nor a shared transport default.
See the [bounded authority](decisions/frontend-contracts.md#moderation-operation-lifecycle-and-remaining-bound).

FE10 uses `quizId` on result links and `attemptId` on attempt links under the
[delegated G3/G6 selection](decisions/frontend-contracts.md#g3g6-technical-disposition).
Missing attempt identity reads history and never starts. Canonical identity plus
document/session ownership sequences full-set answers; each mounted view must
admit from its own GET. Submit always performs a distinct final save and submits
the same confirmed set after 200. Denial purges private data/timers; server overdue
locks editing and displays zero. Unknown saves/submission require authoritative
read and deliberate comparison, with no replay or browser result polling.
Navigation summaries/hints require current document, user and session generation;
only a cache miss accepts navigation seed. Unload protection includes unconfirmed
sent answers even after local reversion. ADR011 §5's cross-document/full-set and
separate-save/submit limitations remain; no new risk acceptance is supplied.

The shared transport's explicit `json-with-status` mode returns `{body,status}`
after status/media/decode/currentness checks, distinguishing start 200/201.
`AuthContext.sessionSignal` exposes only the existing AbortSignal for immediate
private-state purge. Standalone FE09 diagnostic and FE12 Mastery Map journeys
remain unregistered; `masteryApi.ts` supplies real projection clients but
`useMasteryMap.ts` is empty. Available backend/projection source does not deliver
those excluded UI journeys. No extra environment variable is needed by these UI
features.

### Local authentication behavior

The access token remains in memory. Sign-in also sets the HttpOnly refresh
cookie: `cm_refresh` without Secure only for all-HTTP-loopback trusted origins,
otherwise Secure `__Host-cm_refresh`; both use SameSite=Strict and Path=/.
The configured CORS origins are also the trusted origins for login/refresh/logout.

Reload makes one session check, except in an isolated preview document. Protected
routes wait for restoration. Renewal occurs before access expiry; sign-out clears
the tab and coordinates other tabs, with the existing pending-sign-out recovery
marker if server logout is uncertain. Idle and absolute refresh-session limits
are 24 hours and seven days, respectively. See [ADR014](decisions/014-hybrid-refresh-session-authentication.md)
for rotation, revocation, concurrency and exact limits.

Only public POST login/refresh/logout requests include browser credentials;
other API calls omit cookies. Feature mutations are never automatically replayed.
Profile displays the validated session snapshot, not a separately fetched live
account record. Theme preference under `codemastery.theme` is device presentation
state and is distinct from credentials or private feature data. Its static
first-paint script lives in `frontend/index.html`; recompute its CSP source hash
when editing it. At the reviewed baseline the exact script hash is
`sha256-gyoHhEeXJZ2cyULAqJ8wHhi0sXEzbmvDVoB9FkJ+UYc=`. No CSP is configured by this local setup; the hash is
preparation, not an enforced policy.

<a id="authorized-interim-configuration-targets-implementation-pending"></a>

## Variable scopes

[.env.example](../.env.example), [application.yml](../backend/src/main/resources/application.yml)
and [AppConfig](../backend/src/main/java/com/codemastery/common/config/AppConfig.java)
own the current names/defaults and validation. The
[Compose backend environment](../infrastructure/docker-compose.yml) is an explicit
allowlist. A variable in the root file is not automatically a container input.

| Scope | Variables and consumer |
| --- | --- |
| PostgreSQL initialization | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`; empty-volume initialization only |
| Backend datasource | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_POOL_SIZE`; datasource and Hikari configuration |
| MinIO administration | `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`; server/initializer only |
| Application storage | `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_PATH_STYLE_ACCESS`; SH05 adapter |
| Security | `JWT_SECRET`, `JWT_EXPIRATION`, `CORS_ALLOWED_ORIGINS`; JWT and CORS/cookie-operation checks |
| Optional password recovery | `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `PASSWORD_RESET_EMAIL_FROM`, `PASSWORD_RESET_FRONTEND_ORIGIN`, `PASSWORD_RESET_TOKEN_TTL`; host backend AU07 activation |
| Quiz expiry | `APP_QUIZ_AUTO_SUBMIT_ENABLED`, `APP_QUIZ_AUTO_SUBMIT_DELAY_MS`, `APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE`; mandatory feature configuration |
| Runtime/logging | `SERVER_PORT`, `MAX_UPLOAD_SIZE`, `LOG_LEVEL_ROOT`, `LOG_LEVEL_APP`, `SCHEDULING_ENABLED`; checked-in application bindings |
| Deadline reminders | `APP_DEADLINE_REMINDER_ENABLED`, `APP_DEADLINE_REMINDER_DELAY_MS`, `APP_DEADLINE_REMINDER_LEAD_MINUTES`, `APP_DEADLINE_REMINDER_BATCH_SIZE`; mandatory feature inputs |
| Adaptive settings budgets | `ADAPTIVE_SETTINGS_STATEMENT_TIMEOUT_MS`, `ADAPTIVE_SETTINGS_TRANSACTION_TIMEOUT_MS`; AD08 settings write only |
| Profile selection | `SPRING_PROFILES_ACTIVE`; Spring profile selection, with no explicit active-profile default |
| Frontend | `VITE_API_BASE_URL`; public value embedded by Vite |
| VM migrator only | `SPRING_FLYWAY_URL`, `SPRING_FLYWAY_USER`, `SPRING_FLYWAY_PASSWORD`; VM override/deploy tooling, ignored by local Compose |
| E2E shell only | `E2E_BASE_URL`, `E2E_API_URL`, `E2E_USERNAME`, `E2E_PASSWORD`; lifecycle-managed suite, never loaded from the root file |

Local datasource defaults are localhost:5432, database/user `codemastery` and pool
size 10. Storage defaults are localhost:9000, region `us-east-1`, bucket
`codemastery` and path-style access true. Backend port defaults to 8080;
`MAX_UPLOAD_SIZE` defaults to 20MB; root/application log levels default to INFO.
These are current local configuration, not approved production values.

`DB_PASSWORD`, `JWT_SECRET`, `STORAGE_ACCESS_KEY` and `STORAGE_SECRET_KEY` have
no committed secret defaults. Compose additionally requires its initialization,
identity, quiz-expiry and deadline-reminder inputs. `${...:?}` rejects empty/missing values but does
not recognize every placeholder: replace them yourself. `DB_*` never implicitly
falls back to `POSTGRES_*`; `STORAGE_*` never falls back to `MINIO_ROOT_*`.

### Current backend loading behavior

Spring imports `optional:file:./.env[.properties]` followed by
`optional:file:../.env[.properties]`, relative to the process working directory.
A root-started process finds the root file through the first path; a process in
`backend/` finds it through the second. If both exist, the later import wins for
overlapping file properties. Process environment overrides file values. Optional
imports do not create defaults for required secrets.

Datasource validation checks effective Boot/Hikari inputs without opening a
connection or logging credentials. JWT/CORS/legacy scheduling settings validate
when consumed; quiz-expiry and deadline-reminder inputs validate eagerly. The existing `prod` profile
only adds ECS JSON console logging; it is not a complete production configuration.
The root file is not mounted into service images.

SH01's delegated implementation record selected a fresh server-generated request
UUID, ignoring inbound correlation headers. Its private request attribute carries
that value across REQUEST/ASYNC/ERROR dispatches, with prior MDC restored in
finally; arbitrary executor work has no automatic propagation. This is logging
context, not a public response-header or trust contract.

### Storage configuration and resource ownership

The implemented SH05 adapter validates `codemastery.storage.*` when a consumer
creates its lazy S3 bean; invalid consumed settings fail with input names, not
values. It neither provisions infrastructure nor reads root credentials.

The Project Leader's SH05 instruction of 25 November 2026 explicitly selected
connection/pool acquisition 5 seconds, socket read 30 seconds and API attempt/total
call 60 seconds each, with no retry or new variable. These bound adapter calls;
they do not select deployment upload capacity or a global transaction deadline.
The output confidentiality filter is attached before logging appenders start,
including reconfiguration. Custom/programmatic sinks must attach the same filter
first before starting; removing that boundary is outside the guarantee. The
Leader separately authorized `logback-spring.xml` and its inventory entry in
SH05-R01 round 2. Existing Boot patterns/ECS output remain in use.

Upload input streams belong to callers. An opened `StoredObject` is caller-owned
and must be closed across header preparation and body copying; read/close failures
remain checked `IOException` with safe diagnostics. Consumers own admission,
filename/type/signature/size validation, fresh keys and transaction-outcome cleanup.
Unknown commit outcomes keep both objects; no background orphan deletion is implied.
Download admission/snapshot ends before storage open and synchronous streaming.

`MAX_UPLOAD_SIZE` configures both multipart file and request limits and the
consumer's per-file check, within 1–2147483647 bytes. The 20MB fallback is local
convenience. Deployed values require explicit upload and ingress framing/tmpfs
budgets plus applicable hostile-download qualification/risk disposition. Cross-origin
downloads expose `Content-Disposition`; files pass through authorized backend
operations, never a public storage URL. Submission version tokens retain their
exact timestamp text, including microseconds.

### Optional password recovery

AU07 activates delivery only with valid SMTP host/user/password, a bare sender
address, a trusted lowercase HTTPS frontend origin and TTL exactly `PT30M`.
Missing/placeholder/invalid inputs leave recovery inactive without stopping the
rest of the backend. Requests still return the generic 202 and prove no delivery.
Local Compose and the VM override do not forward these inputs.

SMTP uses authenticated port 587 with mandatory verified STARTTLS, fixed LOGIN/PLAIN
mechanisms and no SASL; no AUTH offer means no message. Wire/auth diagnostics are
suppressed at the existing confidentiality boundary. The bounded single-worker
queue holds up to 128 pending canonical emails; outstanding-token reissue has a
PT1M interval. The generated reset link uses the configured origin and a token
fragment, never request Host/Forwarded. Frontend capture/erasure, no third-party
resources/Referer and no token persistence follow ADR006. Confirmation returns no
JWT; subsequent session invalidation follows ADR014's supersession of the earlier
copied-token reset limitation. Real SMTP delivery, abuse/security qualification
and production bindings remain separate evidence/authority gates.

### Required deadline-reminder inputs

IN08 implements [ADR012 §3.5](decisions/012-batch-07-contract-approvals.md#35-ct38featuredeadline-reminders).
The template, Spring configuration, local Compose, VM release path and E2E fixture
use these exact inputs. All four are required and eagerly validated even disabled:

| Variable | Accepted value |
| --- | --- |
| `APP_DEADLINE_REMINDER_ENABLED` | Exactly `true` or `false` |
| `APP_DEADLINE_REMINDER_DELAY_MS` | Decimal integer 1–2147483647, milliseconds |
| `APP_DEADLINE_REMINDER_LEAD_MINUTES` | Decimal integer 1–2147483647, minutes |
| `APP_DEADLINE_REMINDER_BATCH_SIZE` | Decimal integer 1–2147483647 |

There are no application defaults or selected production values. The obsolete
`DEADLINE_REMINDER_DELAY` and `DEADLINE_REMINDER_LEAD_TIME` bindings are removed.
Reminder and Quiz enablement are independent. Each enabled feature has its own
single-thread scheduler, avoiding cross-feature executor starvation. The E2E
reminder inputs `false` / `1000` / `90` / `2` are disposable test values only;
they do not qualify enabled production reminders, capacity or delivery timeliness.
Do not copy credentials or real environment values into evidence.

### Adaptive settings execution budgets

`ADAPTIVE_SETTINGS_STATEMENT_TIMEOUT_MS` defaults to `2000` and
`ADAPTIVE_SETTINGS_TRANSACTION_TIMEOUT_MS` to `10000`. Both are positive integer
milliseconds and transaction must exceed statement. Compose forwards them. These
bound only AD08's fail-fast Course settings write transaction; they do not provide
a global transaction SLA or default mastery policy. [ADR005 §17](decisions/005-batch-01-contract-approvals.md)
owns compatible outer transactions, PostgreSQL cancellation and pool cleanup.
Changed budgets require workload qualification; timeout failures are not retried.

## Standalone container builds

From the repository root, build local validation images:

```bash
docker build -t codemastery-backend:local ./backend

docker build --build-arg VITE_API_BASE_URL=http://localhost:8080 \
  -t codemastery-frontend:local ./frontend
```

These tags are local examples, not release identities. A successful image build
proves packaging; it does not establish startup, integration, release admission
or deployment. Read exact pins and stages in the Dockerfiles rather than
copying a package inventory into this guide.

### Backend image

The Docker build copies Maven from its digest-pinned official image, verifies
the reviewed distribution tree before executing it in a network-disabled stage,
then resolves project dependencies in a reusable image layer. Packaging runs once
with `-DskipTests`: test sources compile, tests do not execute. A fresh builder
still needs registry access, and project dependencies/plugins need Maven Central.
Resolver's configured 429/503 retries have 15/30/45-second fallback waits and a
60-second maximum requested delay; there is no overall build deadline.

The host Wrapper separately requires exactly one file declaration of each
`distributionSha256Sum` and `distributionTarGzSha256Sum`, both lowercase 64-hex
values, before download or reuse. Pin names/spellings/duplicates and inherited
variables cannot select an unpinned installation. It verifies the selected archive
before extraction; Unix without unzip uses TAR.GZ and needs `sha256sum` or
`shasum`. A mirror must provide identical bytes. Warm installation files remain
user-controlled and are not rehashed on every invocation. Re-download a specifically
identified damaged installation; never bypass pin verification. Maven updates
must synchronize verified Apache provenance, both host pins and Docker tree inputs.

The runtime contains `/app/codemastery-backend.jar`, owned by root and read-only
to the non-root `codemastery` account. `java -jar` is its entrypoint. `EXPOSE 8080`
does not publish a port or override Spring configuration. No profile, secret or
datasource is embedded in the image.

### Frontend image

The builder uses pinned Node 22.23.3, `npm ci` and the typechecking production
build. The default target is local HTTP Nginx on container port 8080; it serves
SPA history fallback while missing `/assets/` files return 404. It provides no
API proxy or TLS. Only assets and server configuration enter this runtime.

The separate `release` target fixes `VITE_API_BASE_URL=/api`, requires the public
`PUBLIC_ORIGIN` build argument and mounted certificates, and adds HTTPS ingress
and its health check. Current Nginx/package updates are encoded in the Dockerfile
and qualified in deployment evidence; a base-image tag alone is not the final
installed-version inventory. Do not substitute release procedures for local startup.

## CI

Backend, Frontend and E2E workflows validate their own suites. The VM workflow
exercises containment, privileges, image-store, ingress and initializer tooling
against disposable containers. Release/Deploy workflows add their separately
scoped tooling and qualification checks; ordinary CI does not deploy.

The E2E workflow uses a 125-minute outer job and 40-minute suite budget,
retaining five configured projects and explicitly enabling disposable Quiz expiry.
Committed FE10 E2E uses pinned Playwright Test page/context; no global CLI or Chrome
installation is required. Firefox local profile-startup failures remain historical
limits, not permission to remove that CI project.

[Testing: CI](testing.md#ci) owns the job/check inventory and evidence boundaries.
[CONTRIBUTING.md](../CONTRIBUTING.md#review-and-merge) describes integration gates;
live rules and checks decide a particular PR. A workflow file is not a passing
execution, and a historical successful rerun does not erase an earlier failure.

## Troubleshooting and safe recovery

| Symptom | Check and safe response |
| --- | --- |
| Compose interpolation fails | Replace required placeholders, including the three quiz-expiry and four reminder inputs; use `config --quiet` |
| Backend exits on configuration | Read the named-input diagnostic; distinguish host-file loading from Compose's allowlist; keep secret values private |
| PostgreSQL login fails after editing the file | Existing volumes keep old initialized users/passwords; reconcile the local identities without deleting the volume |
| PostgreSQL refuses with exit 78 | Preserve the old cluster and use logical migration; never suppress the libc guard |
| Flyway checksum/history or Hibernate validation fails | Compare checked-in migration/mappings with the database state; use authorized new migrations, not edits/repair to conceal drift |
| MinIO initializer fails | Check readiness, distinct app/root identities, bucket/region and unexpected policy/group bindings; do not grant root access to the backend |
| Frontend loads but API calls fail | Check public build-time API address and rebuild; local Vite/Nginx has no `/api` proxy |
| Sign-in/restore is refused from another local URL | Match the exact frontend origin with CORS/trusted-origin configuration; localhost and 127.0.0.1 are distinct |
| Wrapper fails before Maven starts | Check committed URL/pins/newlines and required checksum tooling; do not remove integrity declarations |
| Browser or Docker lifecycle cannot establish ownership | Preserve inventory/resources and follow `npm run stack:down` and the testing recovery protocol; never force a complete record |

One known acceptance discrepancy remains: ADR013 §7.3 specifies CT19 L-N3 fixtures
with bucket `codemastery-e2e` and explicit `MAX_UPLOAD_SIZE=1MB`, while the integrated
shared fixture uses `codemastery` and the application fallback 20MB. Source reconciliation at `490f7bf` confirms both actual values remain unchanged;
no scoped supersession was found. IN08 and FE10 fixture changes supply scheduler
inputs and do not resolve this separate bucket/upload discrepancy. This guide documents the actual local
configuration and does not amend CT19 or claim learner-file E2E acceptance;
fixture/CT19 owners must reconcile that gate.

## Technical records

The relocated [frontend contract reference](decisions/frontend-contracts.md)
contains exact CT16 approval lineage, Profile/routing/Learner-home/Markdown
policies and bounded FE14/FE16/FE17/FE11/FE13/FE18/FE21/FE22/FE10 decisions. Current sessions use
[ADR014](decisions/014-hybrid-refresh-session-authentication.md); conditional
settings use ADR005; file transport/widget use ADR010. These sources distinguish
technical decisions from implementation and acceptance.

Future configuration changes update this guide and `.env.example` with actual
bindings, validation, forwarding and build/runtime scope. API changes remain in
OpenAPI and their owning client/implementation; migrations remain in Flyway and
[data model](data-model.md); new suite/lifecycle requirements belong in
[testing](testing.md). Keep revision-specific author/review reports in the
appropriate evidence record or attributable PR, rather than appending them to
the setup sequence. This is navigation guidance under existing governance,
not a new approval process.

## Compatibility links

These anchors retain links from existing governance and design sources.

<a id="ct16-route-map-learner-home-composition-and-ct37-markdown-policy--8-november-2026"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16-route-map-learner-home-composition-and-ct37-markdown-policy--8-november-2026).

<a id="adr014-hybrid-authentication-session--16-november-2026"></a>

See [the relocated technical record](decisions/014-hybrid-refresh-session-authentication.md).

<a id="ct37markdown--ct37-markdown-2026-11-08-r1--delegated_approved"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct37markdown--ct37-markdown-2026-11-08-r1--delegated_approved).

<a id="ct16-delegated-technical-approval--24-october-2026"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16-delegated-technical-approval--24-october-2026).

<a id="ct16-interim-technical-coverage-certification--24-october-2026"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16-interim-technical-coverage-certification--24-october-2026).

<a id="ct16-consolidation-and-bounded-final-approvals--25-october-2026"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16-consolidation-and-bounded-final-approvals--25-october-2026).

<a id="ct16-bounded-profile-extension--25-october-2026"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16-bounded-profile-extension--25-october-2026).

<a id="ct16routes--ct16-routes-2026-11-08-r1--delegated_approved"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16routes--ct16-routes-2026-11-08-r1--delegated_approved).

<a id="ct16learner-home--ct16-learner-home-2026-11-08-r1--delegated_approved"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16learner-home--ct16-learner-home-2026-11-08-r1--delegated_approved).

<a id="ct16-frontend-contract-proposal--18-october-2026-historical-record"></a>

See [the relocated technical record](decisions/frontend-contracts.md#ct16-frontend-contract-proposal--18-october-2026-historical-record).

<a id="fe11-learner-assignment-completion-and-bounded-composition--27-november-2026"></a>

See [the relocated technical record](decisions/frontend-contracts.md#fe11-learner-assignment-completion-and-bounded-composition--27-november-2026).

<a id="fe13-production-qa-integration--29-november-2026"></a>

See [the owning topic](decisions/frontend-contracts.md#fe13-production-qa-integration--29-november-2026).

<a id="fe21-administrator-course-administration--29-november-2026"></a>

See [the owning topic](decisions/frontend-contracts.md#fe21-administrator-course-administration--29-november-2026).

<a id="fe22-content-moderation-workspace--29-november-2026"></a>

See [the owning topic](setup.md#delivered-production-workflows).

<a id="fe22-independent-review-remediation--29-november-2026"></a>

See [the owning topic](decisions/frontend-contracts.md#fe22-independent-review-remediation--29-november-2026).

<a id="fe22fe21-targeted-follow-up--29-november-2026"></a>

See [the owning topic](decisions/frontend-contracts.md#fe22fe21-targeted-follow-up--29-november-2026).

<a id="ad08-settings-execution-budgets--29-november-2026"></a>

See [the owning topic](setup.md#adaptive-settings-execution-budgets).

<a id="fe18-production-graph-mapping-and-settings--29-november-2026"></a>

See [the owning topic](decisions/frontend-contracts.md#fe18-production-graph-mapping-and-settings--29-november-2026).

<a id="fe18-independent-review-lifecycle-corrections--29-november-2026"></a>

See [the owning topic](setup.md#delivered-production-workflows).

<a id="fe10-quiz-integration-and-delegated-url-decisions--30-november-2026"></a>

See [the owning topic](decisions/frontend-contracts.md#fe10-quiz-integration-and-delegated-url-decisions--30-november-2026).

<a id="g3g6-technical-disposition"></a>

See [the owning topic](decisions/frontend-contracts.md#g3g6-technical-disposition).

<a id="preserved-contracts-and-supporting-seams"></a>

See [the owning topic](decisions/frontend-contracts.md#preserved-contracts-and-supporting-seams).

<a id="upstream-assessment-and-bounded-contribution-register"></a>

See [the owning topic](decisions/frontend-contracts.md#upstream-assessment-and-bounded-contribution-register).

<a id="independent-review-remediation--30-november-2026"></a>

See [the owning topic](setup.md#delivered-production-workflows).

<a id="targeted-coderabbit-delta-remediation--30-november-2026"></a>

See [the owning topic](setup.md#delivered-production-workflows).
