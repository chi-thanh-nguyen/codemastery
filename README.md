<p align="center">
  <img src="frontend/public/favicon.svg" alt="" width="72" height="72">
</p>

<h1 align="center">CodeMastery</h1>

<p align="center"><strong>A learning path shaped by what you know.</strong></p>
<p align="center">Mastery-based programming learning for beginner university students.</p>

<p align="center">
  <a href="#quick-start">Run locally</a> ·
  <a href="#why-mastery">Explore adaptive learning</a> ·
  <a href="#documentation-index">Documentation</a> ·
  <a href="https://github.com/chi-thanh-nguyen/codemastery/releases">Releases</a>
</p>

[![Backend](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml) [![Frontend](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml) [![E2E](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml) [![VM](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-vm.yml/badge.svg?branch=main&event=push)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-vm.yml) [![CodeQL](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/github-code-scanning/codeql/badge.svg?branch=main)](https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/github-code-scanning/codeql) [![MIT License](https://img.shields.io/github/license/chi-thanh-nguyen/codemastery?style=flat)](LICENSE)

CodeMastery brings lessons, quizzes, assignments and skill-level guidance into
one course workspace. Learners can revisit a weak prerequisite or test out of
mastered material; instructors can see the reasoning behind that path.
Built for introductory university programming, with dedicated Learner,
Instructor and Administrator workspaces.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/learner-home-dark.webp">
  <img src="docs/assets/readme/learner-home.webp" alt="Learner Home with course progress, resume links and explained next-lesson recommendations." width="1280">
</picture>

*The running application, using synthetic local data. All showcase images come
from production routes at source `687c5d93`, not `/preview`.
[Capture provenance and full-size images](docs/assets/readme/README.md).*

## Why mastery?

Finishing a lesson and understanding a skill are different signals. CodeMastery
tracks both, using a course-owned graph of skills and prerequisites to explain
what to study next.

| From evidence to a next step | How it works |
| --- | --- |
| **Start where you are** | An eligible placement diagnostic can initialize mastery; learners can also begin with the ordinary course path. |
| **Make knowledge visible** | Quiz results update skills as **Unknown**, **Learning**, **Mastered** or **Weak**. |
| **Choose an explained path** | Continue in course order, test out of mastered lessons, or revisit a prerequisite with a recorded reason. Missing mastery alone never hard-blocks an advanced lesson. |
| **Practise and reassess** | Recommended practice selects an available quiz at the supported difficulty; instructors inspect mastery and recommendation history. |

![Learner Mastery Map showing course skills, prerequisite connections and mastery states after real quiz submissions.](docs/assets/readme/mastery-map.webp)

The adaptive engine is **rule-based Java inside the backend**. It uses no ML
model, AI inference service or separate Python runtime. Quiz-driven mastery,
test-out progress and recommendation history participate in one backend
transaction; manual assignment grading does not directly update mastery.
See [adaptive learning](docs/adaptive-learning.md) for policy, readiness,
transaction boundaries and evaluation limits. Screenshots demonstrate application
state, not measured learning improvement.

## Built for the whole course

<a id="what-works-today"></a>

| Workspace | Delivered capabilities |
| --- | --- |
| **Learner** | Search and join published courses; read Markdown, protected PDFs and external video; complete and resume lessons; take timed quizzes and inspect results; submit assignment files; follow adaptive guidance and participate in lesson Q&A. |
| **Instructor** | Author and publish courses, lessons and assessments; map questions and lessons to skills; edit prerequisite graphs and adaptive settings; grade submissions; answer Q&A; inspect learner progress, mastery and recommendation history. |
| **Administrator** | Search and manage users, hide courses, moderate content reports, inspect per-course metrics and filter administrative audit events. |

### Read, practise, return

![Production Lesson reader with original programming content, code examples and course navigation.](docs/assets/readme/lesson-reader.webp)

Learning stays connected: course progress, resume links, quiz feedback, lesson Q&A
and in-app notifications lead back to the relevant work. Learner **Up next** and
Instructor **Teaching attention** surface existing activity independently of
whether a notification has been read. Light, Dark and System themes are shared
across the application.

### Design the path, understand the learner

![Instructor course workspace with the editable skill graph and prerequisite connections.](docs/assets/readme/instructor-skills.webp)

Skills belong to a single course. Instructors define prerequisites, map learning
content and assessments, and configure adaptive policy. The backend rejects
cycles and enforces ownership; a visual graph is only one part of that workflow.

### Keep the platform accountable

![Administrator audit workspace displaying application-generated events and filters.](docs/assets/readme/admin-audit.webp)

Administrative actions leave attributable audit records. Reporting, content
moderation and role-based access have dedicated production routes; backend
authorization remains the security boundary.

## Quick start

Choose a populated disposable showcase or a fresh development stack.

### Explore with sample data

From a checkout, with **local Docker, Python 3.9+ and Java 25** available:

```bash
python3 sample-data/manage.py validate --profile expanded-v1
python3 sample-data/manage.py provision --profile expanded-v1
python3 sample-data/manage.py status --profile expanded-v1
python3 sample-data/manage.py credential user/learner-001 --profile expanded-v1
```

Provisioning builds this checkout, creates an owned isolated stack and prints its
local URLs. It loads synthetic accounts, a multi-language course catalogue, real
protected materials and API-generated learning activity. The credential command
shows one account privately on the controlling terminal; do not publish it.
The [sample-data guide](sample-data/README.md#unified-local-management) covers
Instructor/Admin account keys, other profiles, custody and recovery. Imported
learning materials retain their [separate licenses](sample-data/expanded-v1/NOTICE.md),
including noncommercial academic-use restrictions.

```bash
# Remove only this managed installation's owned resources; private custody remains.
python3 sample-data/manage.py cleanup --profile expanded-v1
```

### Start a fresh development stack

Follow [Setup prerequisites](docs/setup.md#prerequisites). Copy `.env.example` to
the ignored `.env` and replace its required placeholders using the
[environment contract](docs/setup.md#environment-file), including explicit
scheduler inputs even when disabled. Then, from the repository root:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml config --quiet
docker compose --env-file .env -f infrastructure/docker-compose.yml build
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d
docker compose --env-file .env -f infrastructure/docker-compose.yml ps -a
```

Open [localhost:5173](http://localhost:5173). This database starts empty.
Database initialization/runtime credentials and MinIO root/application credentials
have distinct roles; never put secrets in `VITE_*` variables. Registration and
recovery email need the documented delivery configuration; the managed showcase
uses a private SMTP sink. Normal Compose startup never loads demo data.
Stop with `docker compose --env-file .env -f infrastructure/docker-compose.yml down`
to retain volumes. `down -v` deletes local data.
For host development, see [contributor commands](CONTRIBUTING.md#testing-guidelines).

## Stack and architecture

```mermaid
flowchart LR
    Browser["React + TypeScript · Material UI"] -->|REST / JSON| Backend
    subgraph Backend["One Spring Boot application · Java 25"]
        Modules["auth · course · assessment<br/>adaptive · interaction · admin"]
    end
    Backend --> DB[(PostgreSQL)]
    Backend --> Files["MinIO · protected files"]
```

| Layer | Technology and responsibility |
| --- | --- |
| Web | React, TypeScript, Vite, Material UI and React Router; React Flow for skill graphs and Mastery Maps |
| Backend | Java 25 LTS, Spring Boot 4.1.1, Spring Data JPA, Bean Validation, Spring Security, JWT and BCrypt |
| Data | PostgreSQL, Flyway V001–V014 and private S3-compatible MinIO storage |
| API and operations | REST/JSON, OpenAPI/springdoc, Actuator, structured logging, Docker Compose and GitHub Actions |
| Verification | JUnit Jupiter 6 (Boot-managed), Mockito, Testcontainers, Vitest and Playwright |

The six modules form a **modular monolith**, using approved public interfaces,
ports and events across boundaries. Video uses external embeds; hosting and
transcoding are outside scope. Exact versions live in
[backend/pom.xml](backend/pom.xml), [frontend/package.json](frontend/package.json)
and [e2e/package.json](e2e/package.json). The
[architecture](docs/architecture.md), [module boundaries](docs/decisions/architecture.md)
and [data model](docs/data-model.md) provide the detail.

## Current project status

Source snapshot: **12 December 2026**, `main` at
[`687c5d93`](https://github.com/chi-thanh-nguyen/codemastery/commit/687c5d93751d6f25bb7569ec4e119a13c3569809).
The capabilities above are implemented in that source; the
[showcase record](docs/assets/readme/README.md) identifies what was exercised for
these images. `/preview` remains presentation-only, and
[OpenAPI](docs/api/openapi.yaml) also contains future operations.

Specification, implementation, testing, independent acceptance, release publication
and deployment are separate states. Broader application acceptance, comparative
adaptive evaluation, operational-risk acceptance, notification timeliness and
capacity qualification must be assessed from their owning
[verification records](docs/testing.md), not from this README or green badges.
Configured Auth email additionally needs operator activation and actual provider
and mailbox verification.

### Releases and deployment

[`v1.0.1`](https://github.com/chi-thanh-nguyen/codemastery/releases/tag/v1.0.1)
was published on **12 December 2026 (UTC+7)** for source `687c5d93`.
Publication does not establish deployment of that revision or current service
health. Historical deployment observations retain their dates and limits in
[Deployment](docs/deployment.md#recorded-rc2-deployment--24-november-2026).
Use [Release](docs/release.md), [Deployment](docs/deployment.md) and
[Recovery](docs/recovery.md) for artifact verification, authority and operations.

## Testing and delivery

Backend, Frontend, E2E, VM and CodeQL checks cover different boundaries. E2E uses
a disposable stack across five browser/device projects, with documented
fixture-dependent exclusions for external targets. Badges show workflow outcomes;
they do not certify coverage, security or production health.

[Testing](docs/testing.md) owns commands, execution revisions and remaining gates.
The [Release workflow](.github/workflows/release.yml) qualifies candidates and
supports admission-gated promotion; [Deploy](.github/workflows/deploy.yml) uses
manual dispatch and production-environment gates. A merged PR does not deploy.

## Documentation index

<a id="quick-links"></a>

| I want to… | Start here |
| --- | --- |
| Run or develop CodeMastery | [Setup](docs/setup.md), [sample data](sample-data/README.md), [contributing](CONTRIBUTING.md) |
| Understand the product | [Requirements](docs/requirements.md), [adaptive learning](docs/adaptive-learning.md), [UI/UX design](DESIGN.md) |
| Understand the system | [Architecture](docs/architecture.md), [data model](docs/data-model.md), [OpenAPI](docs/api/openapi.yaml) |
| Check authority and placement | [AGENTS.md](AGENTS.md), [decision index](docs/decisions/README.md), [repository structure](docs/repository-structure.md) |
| Verify or operate a build | [Testing](docs/testing.md), [release](docs/release.md), [deployment](docs/deployment.md), [recovery](docs/recovery.md) |
| Trace images and attribution | [Showcase provenance](docs/assets/readme/README.md), [credits and disclosure](docs/credits.md) |

README is an entry point. Immutable [course requirements](docs/references/originals/project-requirements.pdf),
[approved architecture](docs/references/originals/approved-architecture.docx) and
effective scoped decisions retain their authority under AGENTS.md.

## Contributing, security and license

Start with [CONTRIBUTING.md](CONTRIBUTING.md) and an authorized task. Report
vulnerabilities privately through [SECURITY.md](SECURITY.md).

Original CodeMastery code and documentation use the [MIT License](LICENSE),
copyright 2026 CodeMastery contributors. Original reference artifacts, the sample
slide deck, imported teaching materials, fonts, course marks and third-party
components retain their own rights, notices and permissions. The MIT grant does
not relicense them. See [license scope and retained notices](docs/credits.md#license-scope).

## Academic context and credits

Developed for **CO3103 – Programming Integration Project, Semester 261, HCMUT**.
The academic deliverables and language, attribution, evaluation and live-demo
obligations remain in [academic context](docs/credits.md#academic-context-and-credits).
Contributors are credited in the
[contribution history](https://github.com/chi-thanh-nguyen/codemastery/graphs/contributors).

**Design inspiration:** [E-learning Platform — Learning Plan Dashboard](https://dribbble.com/shots/23956256-E-learning-Platform-Learning-Plan-Dashboard)
by **Bogdan Nikitin for Nixtio**. CodeMastery studied its visual language and
implements its own interface; the reference's artwork, assets, copy and screen
composition are not reused. This credit implies no affiliation, endorsement or
asset license, and does not replace permission where required. The earlier
Rakibul Ism / Panze reference and development provenance remain in
[frontend provenance](docs/decisions/frontend.md#historical-design-and-development-provenance).

## AI and third-party service disclosure

OpenAI Codex and Anthropic Claude Code have assisted development; the detailed,
attributable [AI and third-party disclosure](docs/credits.md#ai-and-third-party-service-disclosure)
preserves their actual uses, services and content sources. For this README work,
Codex assisted research, writing, real-application capture and documentation
verification/self-review. No generated interface mockups are used. These are
development activities; the adaptive engine remains rule-based.
