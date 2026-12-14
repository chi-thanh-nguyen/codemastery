<p align="center">
  <a href="https://codemastery.app/"><img src="frontend/public/favicon.svg" alt="CodeMastery website" width="144" height="144"></a>
</p>

<h1 align="center">CodeMastery</h1>

<p align="center">
  <strong>Learn programming, skill by skill.</strong><br>
  Quiz results show what you’ve mastered, what to review and why.
</p>

<p align="center">
  <a href="https://codemastery.app/">Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#documentation-index">Docs</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/learner-home-dark.webp">
  <img src="docs/assets/readme/learner-home.webp" alt="Learner Home shows 6 of 9 C++ lessons complete and recommends reviewing References and binding." width="1280">
</picture>

*Learner Home with synthetic data. [Gallery and capture details](docs/assets/readme/README.md).*

## Why mastery?

CodeMastery helps university students learn programming at their own pace.
In introductory courses, it tracks **lesson completion** and **skill mastery**
separately.

In the C++ example, the learner has already completed *References and binding*.
The Mastery Map recommends revisiting it because **String operations** is weak
and the learner hasn’t yet mastered a prerequisite, **Reference semantics**.

![The C++ Mastery Map marks Reference semantics as Learning and String operations as Weak.](docs/assets/readme/mastery-map.webp)

In an adaptive course, start with a placement quiz when offered or follow the
course in order. The map shows **Unknown** for skills without evidence. Quiz
results update assessed skills to **Weak**, **Learning** or **Mastered**.
You can continue, test out of lessons whose skills you’ve mastered or review
a prerequisite. A skill gap alone never locks a lesson.

The Java backend uses [rule-based adaptive learning](docs/adaptive-learning.md).
Quiz results, mastery updates, related lesson progress and recommendations
are saved in one transaction.

## Quick start

<a id="explore-with-sample-data"></a>
<a id="optional-expanded-sample-catalogue"></a>

Run the **local showcase** from the repository root in a private terminal.
You’ll need Python 3.9+, JDK 25 and a local Docker daemon on a Unix socket
with the **Docker Compose plugin**. The first build uses the included Maven
Wrapper and needs network access for packages and images.

```bash
python3 sample-data/manage.py validate --profile expanded-v1
python3 sample-data/manage.py provision --profile expanded-v1
python3 sample-data/manage.py status --profile expanded-v1
python3 sample-data/manage.py credential user/learner-002 --profile expanded-v1
```

Once the status is `ready`, open the **`frontend` URL** printed by the script.
Select **Sign in** and use the email and password from the last command.
Under **Your courses**, select **C++ Programming Fundamentals** → **Open course**
→ **Mastery Map** to see the recommendation above. Keep credentials out of
logs and screenshots.

The script creates a disposable stack with an isolated email sink. Never load
sample data into a shared or production database. Imported materials have
[separate licenses](sample-data/expanded-v1/NOTICE.md), including academic,
noncommercial restrictions for CS50 PDFs.

When finished, remove the managed containers and network from the same checkout.

```bash
python3 sample-data/manage.py cleanup --profile expanded-v1
```

Cleanup retires the installation and keeps its private state. For another
fresh run, choose a new directory outside the checkout and pass it to each
command with `--state-dir`. See
[local management](sample-data/README.md#unified-local-management) for other
accounts, profiles and recovery.

<a id="start-a-fresh-development-stack"></a>

For an **empty database or host development**, follow [Setup](docs/setup.md#prerequisites),
including the [environment file](docs/setup.md#environment-file),
[Compose commands](docs/setup.md#local-docker-compose-runtime) and
[Auth email settings](docs/setup.md#transactional-authentication-email).
Keep secrets out of `VITE_*`. Deleting volumes destroys local data.

## Built for the whole course

<a id="what-works-today"></a>
<a id="read-practise-return"></a>

**Learners** join courses, [read lessons](docs/assets/readme/README.md#lesson-reader),
watch embedded videos, open protected PDFs and resume where they left off.
They can take timed quizzes, submit assignments and ask questions.

<a id="design-the-path-understand-the-learner"></a>

**Instructors** author courses and assessments, grade submissions, answer
questions and track progress, mastery and recommendations. They configure
adaptive settings and [connect skills to prerequisites](docs/assets/readme/README.md#instructor-skills).

<a id="keep-the-platform-accountable"></a>

**Administrators** manage users, hide courses, moderate reports and inspect
course metrics and the [audit log](docs/assets/readme/README.md#administrator-audit).

All three workspaces support Light, Dark and System themes. Learners and
instructors receive in-app notifications with links to related work.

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
boundaries and responsibilities. For application and test dependencies, see
[backend/pom.xml](backend/pom.xml), [frontend/package.json](frontend/package.json)
and [e2e/package.json](e2e/package.json).

## Current project status

The [showcase](docs/assets/readme/README.md#capture-inventory) uses production
routes in a local build. `/preview` contains sample screens, and
[OpenAPI](docs/api/openapi.yaml) includes some planned operations.

<a id="testing-and-delivery"></a>

<p align="center">
  <a href="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml"><img src="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-backend.yml/badge.svg?branch=main&amp;event=push" alt="Backend CI on main"></a>
  <a href="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml"><img src="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-frontend.yml/badge.svg?branch=main&amp;event=push" alt="Frontend CI on main"></a>
  <a href="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml"><img src="https://github.com/chi-thanh-nguyen/codemastery/actions/workflows/ci-e2e.yml/badge.svg?branch=main&amp;event=push" alt="End-to-end CI on main"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/chi-thanh-nguyen/codemastery?style=flat" alt="MIT License"></a>
</p>

The CI badges track pushes to `main`. [Testing](docs/testing.md#test-layers-and-evidence)
describes what each suite verifies and which acceptance checks remain.

<a id="releases-and-deployment"></a>

[GitHub Releases](https://github.com/chi-thanh-nguyen/codemastery/releases)
lists published versions. Publication and passing checks alone do not establish
deployment, current service health or independent acceptance.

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

[AGENTS.md](AGENTS.md#source-of-truth-map) defines source precedence and the
authority of the original reference documents.

## Contributing, security and license

Start with [CONTRIBUTING.md](CONTRIBUTING.md) and an authorized task. Report
vulnerabilities privately through [SECURITY.md](SECURITY.md).

Original CodeMastery code and documentation use the [MIT License](LICENSE),
copyright 2026 CodeMastery contributors. Reference artifacts, teaching materials,
fonts, course marks and other third-party components retain their own rights and
notices. See [license scope and retained credits](docs/credits.md#license-scope).

## Academic context and credits

The [CodeMastery contributors](https://github.com/chi-thanh-nguyen/codemastery/graphs/contributors)
developed CodeMastery independently for **CO3103 – Programming Integration
Project, Semester 261** at Ho Chi Minh City University of Technology (HCMUT).
The application is free to use. The team operates it solely for
[non-commercial academic purposes](docs/credits.md#project-context),
with no change to the MIT license.

**Design inspiration** · The team built its own [design system](DESIGN.md).
The sole retained external UI inspiration is [E-learning Platform — Learning Plan Dashboard](https://dribbble.com/shots/23956256-E-learning-Platform-Learning-Plan-Dashboard)
by **Bogdan Nikitin for Nixtio**. This [acknowledgment](docs/credits.md#design-inspiration)
implies no affiliation, endorsement, license or permission to reuse assets.

## AI and third-party service disclosure

[Development disclosure](docs/credits.md#ai-and-third-party-service-disclosure)
records known OpenAI Codex, Anthropic Claude Code and third-party uses, including
this README work. Development assistance is separate from the rule-based adaptive
engine. See [showcase provenance](docs/assets/readme/README.md) for capture
methods and verification limits.
