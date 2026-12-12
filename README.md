<a id="codemastery"></a>

<p align="center">
  <img src="frontend/public/favicon.svg" alt="" width="128" height="128">
</p>

<h1 align="center">CodeMastery</h1>

<p align="center">
  <strong>Mastery-based programming learning.</strong><br>
  A self-paced platform for beginner university students.
</p>

<p align="center">
  <a href="#quick-start">Run locally</a> ·
  <a href="#why-mastery">Adaptive learning</a> ·
  <a href="#documentation-index">Documentation</a> ·
  <a href="https://github.com/chi-thanh-nguyen/codemastery/releases">Releases</a>
</p>

<p align="center">
  <a href="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml"><img src="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml/badge.svg?branch=main&amp;event=push" alt="Backend"></a>
  <a href="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml"><img src="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml/badge.svg?branch=main&amp;event=push" alt="Frontend"></a>
  <a href="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml"><img src="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml/badge.svg?branch=main&amp;event=push" alt="E2E"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/chi-thanh-nguyen/codemastery?style=flat" alt="MIT License"></a>
</p>

Learn through lessons, quizzes and assignments, with explainable guidance on what
to study next. Instructors shape the skill graph and follow learner progress;
administrators manage access, moderation and reporting.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/learner-home-dark.webp">
  <img src="docs/assets/readme/learner-home.webp" alt="Learner Home with course progress, resume links and explained next-lesson recommendations." width="1280">
</picture>

*The local application with synthetic data.
[Screenshot gallery, source revision and capture provenance](docs/assets/readme/README.md).*

## Why mastery?

Finishing a lesson and understanding a skill are different signals. CodeMastery
tracks both through a course-owned graph of skills and prerequisites:

1. **Find a starting point.** Take an eligible placement diagnostic or begin with
   the ordinary course path.
2. **See what you know.** Quiz evidence updates skills as **Unknown**, **Learning**,
   **Mastered** or **Weak**, visible on the Mastery Map.
3. **Follow an explained next step.** Continue, test out of mastered lessons or
   revisit a prerequisite, then practise and reassess. A mastery gap alone never
   hard-blocks an advanced lesson.

![Learner Mastery Map showing course skills, prerequisite connections and mastery states after real quiz submissions.](docs/assets/readme/mastery-map.webp)

The adaptive engine runs as rule-based Java inside the backend. See
[adaptive learning](docs/adaptive-learning.md) for quiz-driven updates, practice
selection, transaction boundaries and evaluation limits.

## Built for the whole course

<a id="what-works-today"></a>
<a id="read-practise-return"></a>
<a id="keep-the-platform-accountable"></a>

| Workspace | What you can do |
| --- | --- |
| **Learner** · [Reader view](docs/assets/readme/README.md#lesson-reader) | Find and join courses; read Markdown, protected PDFs and external video; complete and resume lessons; take timed quizzes, submit assignments, follow guidance and participate in Q&A. |
| **Instructor** | Author courses and assessments, define skills and prerequisites, configure adaptive policy, grade submissions, answer Q&A and inspect progress, mastery and recommendation history. |
| **Administrator** · [Audit view](docs/assets/readme/README.md#administrator-audit) | Manage users, hide courses, moderate reports and inspect per-course metrics and administrative audit events. |

<a id="design-the-path-understand-the-learner"></a>

![Instructor skill graph with String operations selected and its editing form visible.](docs/assets/readme/instructor-skills.webp)

Shared Light, Dark and System themes support all three workspaces. In-app
notifications and Home guidance link activity back to the relevant course work.

## Quick start

<a id="explore-with-sample-data"></a>
<a id="optional-expanded-sample-catalogue"></a>

Explore the populated local showcase from a checkout with **Java 25, Python 3.9+
and a local Unix-socket Docker daemon**. The checked-in Maven Wrapper is used;
initial builds need package/image network access.

```bash
python3 sample-data/manage.py validate --profile expanded-v1
python3 sample-data/manage.py provision --profile expanded-v1
python3 sample-data/manage.py status --profile expanded-v1
python3 sample-data/manage.py credential user/learner-002 --profile expanded-v1
```

Provisioning builds this checkout, creates an owned disposable stack and prints
its local URLs. Credentials are shown privately on the controlling terminal;
keep them out of logs and screenshots. This workflow never adopts a shared or
production database. Imported teaching materials retain their
[separate licenses and academic/noncommercial restrictions](sample-data/expanded-v1/NOTICE.md).

When finished, remove only the managed installation's owned resources:

```bash
python3 sample-data/manage.py cleanup --profile expanded-v1
```

<a id="start-a-fresh-development-stack"></a>

The [sample-data guide](sample-data/README.md#unified-local-management) covers
Instructor/Admin accounts, other profiles, private custody and recovery.
For an **empty database or host development**, follow [Setup](docs/setup.md#prerequisites),
including its [environment contract](docs/setup.md#environment-file) and
[Compose commands](docs/setup.md#local-docker-compose-runtime). Keep secrets out
of `VITE_*`; volume deletion is destructive. Managed local email uses an isolated
sink; other environments need [Auth email configuration](docs/setup.md#transactional-authentication-email).

## Stack and architecture

```mermaid
flowchart TB
    Web["React + TypeScript<br/>Material UI"] -->|REST / JSON| App["Spring Boot<br/>Modular monolith"]
    App --> DB[(PostgreSQL)]
    App --> Files["MinIO<br/>Protected files"]
```

| Layer | Stack |
| --- | --- |
| Web | React, TypeScript, Vite, Material UI, React Router and React Flow |
| Backend | Java, Spring Boot, Spring Data JPA, Spring Security, JWT and BCrypt |
| Data | PostgreSQL, Flyway and private S3-compatible MinIO storage |
| Delivery and verification | Docker Compose, GitHub Actions, JUnit, Mockito, Testcontainers, Vitest and Playwright |

One deployable backend contains `auth`, `course`, `assessment`, `adaptive`,
`interaction` and `admin`, connected through approved public interfaces, ports and
events. See [architecture](docs/architecture.md#7-high-level-architecture) for
boundaries and responsibilities. Exact versions live in
[backend/pom.xml](backend/pom.xml), [frontend/package.json](frontend/package.json)
and [e2e/package.json](e2e/package.json).

## Current project status

The showcase documents implemented production routes at its
[recorded source revision](docs/assets/readme/README.md#capture-inventory).
`/preview` is presentation-only, and [OpenAPI](docs/api/openapi.yaml) also contains
future operations. Specification, implementation, testing, independent acceptance,
release publication, deployment and current operational health are separate states.

Badges report workflow outcomes. [Testing](docs/testing.md#test-layers-and-evidence)
owns execution evidence and remaining verification/acceptance gates; the
[Release](docs/release.md), [Deployment](docs/deployment.md) and
[Recovery](docs/recovery.md) guides own artifact and operational procedures.
A published release or green CI does not establish current production health.

<a id="releases-and-deployment"></a>
<a id="testing-and-delivery"></a>

## Documentation index

<a id="quick-links"></a>

| I want to… | Start here |
| --- | --- |
| Run or contribute | [Setup](docs/setup.md), [sample data](sample-data/README.md), [contributing](CONTRIBUTING.md) |
| Understand the product | [Requirements](docs/requirements.md), [adaptive learning](docs/adaptive-learning.md), [UI/UX design](DESIGN.md) |
| Understand the system | [Architecture](docs/architecture.md), [data model](docs/data-model.md), [OpenAPI](docs/api/openapi.yaml) |
| Check authority and placement | [AGENTS.md](AGENTS.md), [decision index](docs/decisions/README.md), [repository structure](docs/repository-structure.md) |
| Verify or operate a build | [Testing](docs/testing.md), [release](docs/release.md), [deployment](docs/deployment.md), [recovery](docs/recovery.md) |
| Trace images and attribution | [Showcase gallery and provenance](docs/assets/readme/README.md), [credits and disclosure](docs/credits.md) |

README is an entry point; source precedence and immutable-reference authority
remain defined in [AGENTS.md](AGENTS.md#source-of-truth-map).

## Contributing, security and license

Start with [CONTRIBUTING.md](CONTRIBUTING.md) and an authorized task. Report
vulnerabilities privately through [SECURITY.md](SECURITY.md).

Original CodeMastery code and documentation use the [MIT License](LICENSE),
copyright 2026 CodeMastery contributors. Reference artifacts, teaching materials,
fonts, course marks and other third-party components retain their own rights and
notices; see [license scope and retained credits](docs/credits.md#license-scope).

## Academic context and credits

Developed for **CO3103 – Programming Integration Project, Semester 261, HCMUT**.
[Academic context](docs/credits.md#academic-context-and-credits) retains the
deliverable, language and evaluation obligations;
[contribution history](https://github.com/chi-thanh-nguyen/codemastery/graphs/contributors)
credits the contributors.

**Design inspiration:** [E-learning Platform — Learning Plan Dashboard](https://dribbble.com/shots/23956256-E-learning-Platform-Learning-Plan-Dashboard)
by **Bogdan Nikitin for Nixtio**. CodeMastery's interface is independently
implemented; [design provenance](docs/credits.md#design-inspiration) records the
non-reuse, permission and affiliation boundaries, including the earlier Panze credit.

## AI and third-party service disclosure

[Development disclosure](docs/credits.md#ai-and-third-party-service-disclosure)
records known OpenAI Codex, Anthropic Claude Code and third-party uses, including
this README work. Development assistance is separate from the rule-based adaptive
engine; capture and self-review evidence is recorded in [showcase provenance](docs/assets/readme/README.md).
