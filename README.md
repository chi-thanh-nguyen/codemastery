# CodeMastery

Mastery-based programming learning for beginner university students.

CodeMastery is a course-based, self-paced web application for introductory
programming, developed for CO3103 at HCMUT. Its intended difference is skill-level
mastery: learners receive explainable guidance to continue, test out, or revisit
prerequisites, while instructors follow their progress. Integrated capabilities
and remaining delivery boundaries are listed below.

[![Backend](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml) [![Frontend](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml) [![E2E](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml) [![VM](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-vm.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-vm.yml) [![CodeQL](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/github-code-scanning/codeql/badge.svg?branch=main)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/github-code-scanning/codeql) [![MIT License](https://img.shields.io/github/license/chi-thanh-nguyen/codemastery?style=flat)](LICENSE)

[Setup](docs/setup.md#prerequisites) · [Contributing](CONTRIBUTING.md) ·
[Documentation](#documentation-index) · [Security](SECURITY.md)

## What works today

- Learners can register, sign in, restore a session, browse and join published
  courses, read Lessons and protected materials, record completion, and resume
  learning. Password recovery requires the documented delivery configuration.
- Learners can take timed quizzes, save answers, submit and inspect results/history,
  and upload protected Assignment submissions. Instructors can author content,
  questions and assessments, manage skill graphs/settings, grade Assignments,
  and inspect enrolled learners through progress, results, mastery and recommendation history.
- Quiz submission connects rule-based mastery updates, test-out progress and
  explainable recommendations in one backend transaction. The Learner Mastery Map
  and placement-diagnostic screens are implemented; Course/Lesson views and quiz results
  consume adaptive reads, and production routes compose guidance, practice and
  adaptive Home; operational-risk acceptance is pending.
- Lesson Q&A, content reporting, in-app notifications and deadline reminders have
  backend implementations. Production screens support Q&A, notifications,
  Administrator Course hiding, report moderation, per-course metrics and filterable audit.

Adaptive learning runs inside the Java backend without an ML model, external AI
inference or separate Python service. Python Fundamentals is sample course content.
The status and evidence below distinguish implementation from acceptance.

## Quick links

| Resource | Where to start |
| --- | --- |
| Getting started | [Local quick start](#quick-start) and [development setup](docs/setup.md#prerequisites) |
| Documentation | [Documentation index](#documentation-index) and [architecture](docs/architecture.md) |
| Contributing | [Contributor workflow](CONTRIBUTING.md) |
| Testing | [Commands and evidence](docs/testing.md) |
| Policies | [Security reporting](SECURITY.md) and [license scope](#contributing-security-and-license) |

## Current project status

Implementation snapshot: 3 December 2026, including the PR #328 candidate.
The table describes repository source, not protected integration or runtime exposure;
[Testing](docs/testing.md) identifies execution revisions and remaining obligations.
Contract approval, implementation, passing tests, independent acceptance, release
publication and deployment are separate states.

| Area | Implemented | Remaining work or limitation |
| --- | --- | --- |
| Authentication | Pre-account email verification, BCrypt passwords, locked-account rejection, memory-only access JWTs, rotating HttpOnly refresh cookies, logout and password recovery | Transactional email needs operator activation and real-provider verification; local/test mail uses an isolated TLS/AUTH sink. See [Auth decisions](docs/decisions/authentication.md). |
| Course | Catalogue/membership, authoring and publication, protected materials, Course workspace and Lesson reader, progress/resume; Instructor content and skill/settings workflows | Broader product and seeded-profile acceptance remain separate from delivered routes. |
| Assessment | Question-bank/quiz authoring, timed attempts with server-owned deadlines and expiry finalization, results/history, Learner placement-diagnostic entry, protected Assignment submissions and Instructor grading | Independent end-to-end acceptance; guidance/practice composition is implemented. |
| Adaptive | Guarded settings/enablement, graph/mapping validation, exact mastery, quiz-driven progress/history, placement initialization, admitted map/insight/guidance reads, Learner Mastery Map and Instructor insights UI | Comparative evaluation and operational-risk acceptance. |
| Interaction and admin | Lesson Q&A/reporting, after-commit notifications, reminder scheduler, User administration, Course hiding, moderation, transactional audit and platform metrics reporting | Timely notification delivery and pool-capacity qualification. |
| Frontend | Authentication/Profile, catalogue/membership/learning, quiz/Assignment, Learner Map/diagnostic, Instructor authoring/grading/skills/settings/insights, notifications and Administrator Overview/Users/Course/report/audit routes; Light, Dark and System themes | Production adapters and Home composition are integrated; `/preview` keeps sample presentations. Independent acceptance remains separate. |
| Data and storage | Flyway V001–V014, protected MinIO file delivery and Final-v1 synthetic Course/skill/question/learner-profile seeds | Seed loading requires an explicitly disposable target; [sample slides](sample-data/README.md#sample-materials) remain repository-only. |

[OpenAPI](docs/api/openapi.yaml) includes future operations as well as implemented
ones. Confirm controllers, [security route rules](backend/src/main/java/com/codemastery/modules/auth/infrastructure/security/SecurityConfig.java)
and execution evidence before depending on an operation. Detailed boundaries live
in [Setup](docs/setup.md), [Adaptive learning](docs/adaptive-learning.md) and the
[data model](docs/data-model.md).

Learner Up next shows existing deadlines, finalized results and discussion replies
independently of notification state; the Teaching home lists ungraded submissions,
unanswered questions, adaptive readiness and unread task updates. Notifications
link to their resource without granting access or marking themselves read.

### Releases and deployment

`v0.1.0-preview.1` is a published prerelease; `v0.1.0-rc.2` remains a draft without
a publication time in [GitHub Releases](https://github.com/chi-thanh-nguyen/codemastery/releases).
Candidate qualification, admission and draft creation do not establish publication.

The [24 November rc.2 operator record](docs/deployment.md#recorded-rc2-deployment--24-november-2026)
reports a successful Azure VM deployment and separate verification, with an empty
database and capture/TLS-renewal timers disabled. It preserves the deployed source,
tooling revision, image/schema/readiness checks and acceptance limits. This dated
record does not establish deployment of current `main`, current VM health, measured
recovery, independent application acceptance or lecturer acceptance.
See [Release](docs/release.md), [Deployment](docs/deployment.md) and
[Recovery](docs/recovery.md) for their operating procedures and remaining gates.

## Stack and architecture

One Spring Boot modular monolith contains `auth`, `course`, `assessment`,
`adaptive`, `interaction` and `admin`. Cross-module access follows approved public
interfaces, ports and events; [ADR001](docs/decisions/architecture.md)
defines ownership and transaction boundaries.
Shared REST support provides problem details, validated pagination, correlation
IDs and password validation.

| Layer | Technology |
| --- | --- |
| Backend | Java 25 LTS, Spring Boot 4.1.1, Spring Data JPA, Bean Validation, Spring Security/JWT, Actuator and structured logging |
| Frontend | TypeScript, React, Vite, Material UI, React Router; React Flow for skill graph editing and map presentations |
| Data | PostgreSQL and Flyway; MinIO through its S3-compatible API for approved file storage |
| Validation and delivery | JUnit Jupiter 6 (Boot-managed), Mockito, Testcontainers, Vitest, Playwright, Docker Compose and GitHub Actions |

Exact versions and commands live in [the backend build](backend/pom.xml),
[Maven Wrapper configuration](backend/.mvn/wrapper/maven-wrapper.properties),
[frontend manifest](frontend/package.json) and [E2E manifest](e2e/package.json).
See the [architecture](docs/architecture.md) and [data model](docs/data-model.md)
for the approved design. Video uses external embed links; hosting/transcoding is
out of scope.

## Quick start

Follow [Development Setup](docs/setup.md#prerequisites) for prerequisites and
configuration. The [local Compose guide](docs/setup.md#local-docker-compose-runtime)
runs PostgreSQL, MinIO, its initializer, the backend and the frontend.

1. Copy `.env.example` to the ignored `.env` and replace the required placeholders
   using the [environment contract](docs/setup.md#environment-file), including explicit
   quiz-expiry and deadline-reminder inputs even when disabled. Database
   initialization/runtime credentials and MinIO root/application credentials have
   distinct roles. Never put secrets in `VITE_*` variables.
2. From the repository root, validate configuration, build and start:

   ```bash
   docker compose --env-file .env -f infrastructure/docker-compose.yml config --quiet
   docker compose --env-file .env -f infrastructure/docker-compose.yml build
   docker compose --env-file .env -f infrastructure/docker-compose.yml up -d
   docker compose --env-file .env -f infrastructure/docker-compose.yml ps -a
   ```

3. Open [localhost:5173](http://localhost:5173). The fresh database has no accounts
   or courses; follow the [sample-data guide](sample-data/README.md) for synthetic
   demo data and its disposable-target safeguards.

Use `docker compose --env-file .env -f infrastructure/docker-compose.yml down`
to stop the stack while retaining volumes. `down -v` deletes local data.
For host development, use the [contributor commands](CONTRIBUTING.md#testing-guidelines).

## Testing and delivery

[Backend](.github/workflows/ci-backend.yml),
[Frontend](.github/workflows/ci-frontend.yml),
[E2E](.github/workflows/ci-e2e.yml) and [VM](.github/workflows/ci-vm.yml)
workflows validate pull requests and pushes to `main`. Backend unit/PostgreSQL
integration tests, frontend unit/native-browser checks and Playwright journeys
cover different boundaries. E2E uses a disposable Docker stack across five
browser/device projects, with fixture-dependent exclusions for external targets.
CodeQL also scans the repository. Badges show workflow outcomes, not coverage,
security certification or production health.

[Release](.github/workflows/release.yml) builds and qualifies candidates and
performs admission-gated promotion into draft releases. [Deploy](.github/workflows/deploy.yml)
provides manually dispatched SSH operations with production-environment gates.
Their path-filtered PR jobs test the tooling; merging a PR does not deploy it.
Use [Testing](docs/testing.md) for commands, evidence and coverage limits, and
[Release](docs/release.md), [Deployment](docs/deployment.md) and
[Recovery](docs/recovery.md) for qualification, authority and operating procedures.

## Documentation index

| Start here | Reference |
| --- | --- |
| Requirements and authority | [Course brief (PDF)](docs/references/originals/project-requirements.pdf), [requirements](docs/requirements.md), [AGENTS.md](AGENTS.md) |
| System design | [Approved architecture (DOCX)](docs/references/originals/approved-architecture.docx), [architecture](docs/architecture.md), [repository structure](docs/repository-structure.md), [decision index](docs/decisions/README.md) |
| Features and contracts | [OpenAPI](docs/api/openapi.yaml), [data model](docs/data-model.md), [adaptive learning](docs/adaptive-learning.md), [UI/UX design](DESIGN.md) |
| Development and operations | [Setup](docs/setup.md), [environment template](.env.example), [testing](docs/testing.md), [release](docs/release.md), [deployment](docs/deployment.md), [recovery](docs/recovery.md), [sample data](sample-data/README.md) |

README is an entry point. Source precedence and the Blocker Protocol are defined
in AGENTS.md; immutable originals and effective scoped decisions retain their authority.

## Contributing, security and license

Read [CONTRIBUTING.md](CONTRIBUTING.md) before selecting work or opening a pull
request. Report vulnerabilities through the private channel in
[SECURITY.md](SECURITY.md), rather than public Issues.

Original CodeMastery code and documentation are available under the
[MIT License](LICENSE), copyright 2026 CodeMastery contributors. On 24 November
2026, the Project Leader confirmed the contributors' consent and authority to
license that work, including the absence of conflicting university obligations.
The grant excludes the original reference artifacts in `docs/references/originals/`,
the [sample slide deck](sample-data/README.md#permitted-use-and-provenance), and
third-party content. Those retain their existing rights and permissions.

Bundled fonts retain their notices: [Google Sans Flex](frontend/public/google-sans-flex-OFL.txt),
[JetBrains Mono](frontend/public/jetbrains-mono-OFL.txt) and [Poppins](frontend/public/poppins-OFL.txt).
Libraries and container components keep their own licenses, including the
[modified MinIO Client's AGPL and Corresponding Source obligations](docs/decisions/release-and-deployment.md#minio-client-source-and-distribution-obligations).
The MIT grant does not relicense these components or assets.

## Academic context and credits

CodeMastery is developed for CO3103 – Programming Integration Project, Semester
261, Software Engineering track, at Ho Chi Minh City University of Technology
(HCMUT). The approved roles are Learner, Instructor and Administrator. The course
requires business-logic tests, at least one main E2E flow, sample data, reproducible
setup, a lecturer-accessible deployment and disclosure of AI/third-party use.
The advanced component requires an integrated journey, comparative evaluation
and a live demonstration; implemented calculations and routes alone do not
establish completion or evaluated learning improvement.
Reports, grading documentation, presentation, demo and Q&A must be in English;
all user-facing interface text must also be in English.

The approved scope excludes code-execution sandboxes, AI chatbots, certificates,
payments, video hosting, email/SMS/push notifications, real-time chat, native mobile
apps, cross-course adaptation and plagiarism detection. Notifications are in-app
only; configured recovery and pre-account verification email are separate Auth capabilities.

Contributors are credited in the [contribution history](https://github.com/chi-thanh-nguyen/codemastery/graphs/contributors).
The frontend visual reference and its non-reuse boundaries are credited in
[frontend provenance](docs/decisions/frontend.md#historical-design-and-development-provenance); sample material provenance is
recorded in the [sample-data guide](sample-data/README.md#content-provenance).

## AI and third-party service disclosure

The course requires disclosure of actual AI assistance, third-party services and
content sources. These are development tools and infrastructure; the application's
adaptive engine is rule-based and uses no AI/ML service.

<details>
<summary>Development assistance and third-party tools</summary>

For transactional Auth email, OpenAI Codex assisted bounded technical decisions,
implementation, isolated verification and the implementation self-audit
([PR #360](https://github.com/chi-thanh-nguyen/codemastery/pull/360)). Resend was
selected and provisioned by the Leader; actual SMTP authentication and mailbox
delivery require separate operator verification. Its
[activation and privacy limits](docs/deployment.md#transactional-authentication-email-activation)
apply; local tests use an isolated sink, without provider delivery.

**OpenAI Codex** assisted with repository documentation and environment contracts;
frontend bootstrap, backend integration-test/CI, container/Nginx, PostgreSQL/Flyway
and local Compose foundations. AI-assisted development also covered Interim
deployment privileges, sample datasets, their verification/documentation and revised
slides; detailed records retain tool and contributor attribution. For Assignment
delivery Codex assisted source/contract inspection, bounded Auth/Course work,
regressions, runtime privileges and the author audit ([PR #297](https://github.com/chi-thanh-nguyen/codemastery/pull/297)).
For Instructor insights it assisted main integration, production routes, runtime
decoding, request ownership, shared-graph integration, regressions and author audit
([PR #324](https://github.com/chi-thanh-nguyen/codemastery/pull/324)).
For Administrator user management it assisted Auth/Admin implementation, runtime
privileges, PostgreSQL/session regressions and author audit
([PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334)).
For notification subscriptions it assisted main integration, caller/subscriber
guards, PostgreSQL transaction/concurrency tests, documentation and author audit
([PR #320](https://github.com/chi-thanh-nguyen/codemastery/pull/320)); the contributor
disclosed Claude assistance for the original listener/unit-test work. For reporting,
Codex assisted IN12 remediation, bounded owner-query binding, PostgreSQL/security
regressions and the author audit
([PR #333](https://github.com/chi-thanh-nguyen/codemastery/pull/333)); the original
metrics implementation disclosed Claude assistance. FE23 completion used Codex for
production reporting routes, API integration, request ownership, regression tests
and same-agent self-audit ([PR #328](https://github.com/chi-thanh-nguyen/codemastery/pull/328));
a separate Codex session assisted full-scope review, reviewer-authored corrections
and focused verification. Reviewer-authored security changes require separate delta closure.

**Anthropic Claude Code** assisted with DP01 HTTPS ingress, MinIO initialization,
qualification and artifact review; the [UI/UX specification](DESIGN.md) (r1–r6,
6–8 November 2026), redesign, typography, logo palette, navigation, frontend
Alpine pin refresh, preview, browser harness and Playwright E2E suite, including
19 November image-build/sign-in diagnostics, using Impeccable and Playwright CLI
locally. It also assisted Course
content persistence and configuration guards with tests
([PR #262](https://github.com/chi-thanh-nguyen/codemastery/pull/262)); Adaptive
mastery/history persistence, tests and r8 privileges
([PR #263](https://github.com/chi-thanh-nguyen/codemastery/pull/263)); and administrative
audit error precedence, flush/date-time corrections, public-name/atomicity tests,
r10 privileges and test placement
([PR #276](https://github.com/chi-thanh-nguyen/codemastery/pull/276)). Release and SSH
deployment/recovery assistance is recorded in
[ADR015](docs/decisions/release-and-deployment.md) and
[ADR017](docs/decisions/release-and-deployment.md).
Attributable verification records remain in [Testing](docs/testing.md) and its
revision-pinned sources. Author audits and AI assistance are not independent approval.

**Libraries and services.** [Backend dependencies](backend/pom.xml) and
[frontend dependencies](frontend/package.json) and its lockfile identify libraries;
[Setup](docs/setup.md#services-and-local-urls) identifies local PostgreSQL/MinIO
images, including Golithus server/client builds. The release initializer builds a
modified MinIO Client with Corresponding Source and notices. Deployment records
describe historical Azure VM use. Release/SSH tooling uses GitHub Actions, Trivy,
Sigstore attestations, OpenSSH, OpenSSL, optional Azure CLI and acme.sh. No external
video host is identified as already in use. Licensing and content-provenance links
above retain their separate obligations.

Contributors must record further actual tools, services, purposes and content
sources in the project documentation. The normal pull-request process still applies.

</details>


### Optional expanded sample catalogue

[SD05 expanded-v1](sample-data/expanded-v1/README.md) provides a separately opt-in
local showcase catalogue. Its [resource inventory](sample-data/expanded-v1/resources.json)
and [third-party notices](sample-data/expanded-v1/NOTICE.md) identify original
authors, pinned revisions, transformations and licenses. Imported CC BY-SA,
CC BY-NC-SA, CC BY and PostgreSQL-licensed materials are excluded from the project
MIT license. CS50 PDFs are retained for the academic, noncommercial showcase
under CC BY-NC-SA 4.0. OpenAI Codex assisted SD05 curation, original assessment
authoring, provisioning and verification; it is development assistance, not an
AI-based adaptive engine. Source inspection, author verification, independent
acceptance, integration and deployment remain separate.
