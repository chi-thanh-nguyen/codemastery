# Credits, license scope and development disclosure

## Overview and scope

This guide records who contributed to CodeMastery, which materials the project
license covers and how the team used AI tools and third-party services. It
preserves the disclosures from the [project README](../README.md). Attribution
alone establishes neither rights clearance nor independent acceptance.

## Academic context and credits

### Project context

CodeMastery is an independently developed academic project for CO3103 –
Programming Integration Project, Semester 261, Software Engineering track, at
Ho Chi Minh City University of Technology (HCMUT). The team develops and runs
it solely for coursework, educational demonstrations, testing and academic
evaluation. The public repository documents the work and the public deployment
lets students and evaluators see the product in use.

The project-operated application is non-commercial and free to access and use.
The team charges no user fees and earns no revenue from subscriptions, paid
access, advertising, paid services, licensing fees or any other form of
monetization. This describes the team's operations. The [MIT License](../LICENSE)
continues to permit commercial use of the work it covers, subject to its terms.

The approved roles are Learner, Instructor and Administrator.

The [course requirements](requirements.md#6-quality-requirements) include
business-logic tests, at least one main end-to-end flow, sample data, reproducible
setup, a lecturer-accessible deployment and disclosure of AI and third-party use.
Reports, grading documentation, the presentation, demo, Q&A and all user-facing
interface text must be in English.

The [advanced component](requirements.md#5-mandatory-advanced-component) requires
an integrated journey, comparative evaluation and a live demonstration. Implemented
calculations and routes alone establish neither completion nor learning gains.
The [approved scope](architecture.md#10-feasibility-and-scope-control) lists
excluded features and the narrow exceptions for transactional email.

### Contributors

See the [contribution history](https://github.com/chi-thanh-nguyen/codemastery/graphs/contributors)
for project contributors. The [course deliverables](requirements.md#8-milestones-and-deliverables)
require evidence of each member’s contribution.

### Design inspiration

**[E-learning Platform — Learning Plan Dashboard](https://dribbble.com/shots/23956256-E-learning-Platform-Learning-Plan-Dashboard)**
by **Bogdan Nikitin for Nixtio** is the sole external UI design inspiration
retained by the Project Leader. The team developed CodeMastery's own
[design system](../DESIGN.md#design-quality-standards), information architecture,
workflows, business logic and implementation. The dashboard supplies no
template or acceptance criteria. The [frontend provenance record](decisions/frontend.md#historical-design-and-development-provenance)
preserves the earlier research and the decision of 12 December 2026.

CodeMastery does not reuse the dashboard’s logo, artwork, illustrations,
avatars, copy or screen composition. Credit implies no affiliation, endorsement, license
or permission to reuse assets. Academic use alone does not establish clearance.

## License scope

### Original project work

The [MIT License](../LICENSE) covers original CodeMastery code and documentation,
copyright 2026 CodeMastery contributors. On 24 November 2026, the Project Leader
confirmed contributor consent and authority to license that work, including the
absence of conflicting university obligations.

The grant excludes [original reference artifacts](references/originals/), the
sample slide deck and third-party content. Their existing terms still apply.

### Third-party assets and notices

- **Fonts.** Bundled fonts retain their notices for
  [Google Sans Flex](../frontend/public/google-sans-flex-OFL.txt),
  [JetBrains Mono](../frontend/public/jetbrains-mono-OFL.txt) and
  [Poppins](../frontend/public/poppins-OFL.txt).
- **Course marks.** The [CourseMark registry](../frontend/src/shared/components/CourseMark.tsx)
  records sources and usage for Python, TypeScript, C, C++, C#, Java and
  JavaScript. Preserve the notices in the bundled SVGs. Copyright licenses
  and trademark permissions are separate. In particular, the project has
  established no separate Oracle trademark license for the Java coffee-cup
  mark. The [SQL identifier](../frontend/src/shared/components/course-logo-sql.svg)
  is original CodeMastery artwork under MIT.
- **Code highlighting.** Local dependencies retain their
  [distributed notices](../frontend/public/code-highlighting-NOTICES.txt).

### Sample learning materials

Nguyen Anh Tai contributed the original [sample slide deck](../sample-data/README.md#permitted-use-and-provenance).
The contributor and Project Leader confirmed permission for project use,
adaptation, teaching demonstrations, testing and academic evaluation in CO3103.
That permission grants no redistribution rights outside the project.

<a id="optional-expanded-sample-catalogue"></a>

The optional [SD05 expanded-v1 catalogue](../sample-data/expanded-v1/README.md)
is for local showcases. Its [resource inventory](../sample-data/expanded-v1/resources.json)
and [third-party notices](../sample-data/expanded-v1/NOTICE.md) identify original
authors, pinned revisions, transformations and licenses. Imported CC BY-SA,
CC BY-NC-SA, CC BY and PostgreSQL-licensed materials remain outside the MIT grant.
The CS50 PDFs are retained for the academic, noncommercial showcase under
CC BY-NC-SA 4.0.

### Distribution obligations

Libraries and container components keep their own licenses. The release
initializer builds a modified MinIO Client. Its
[AGPL obligations](decisions/release-and-deployment.md#minio-client-source-and-distribution-obligations)
include providing Corresponding Source and notices.

## AI and third-party service disclosure

The [adaptive engine](adaptive-learning.md#responsibilities-and-boundaries) is
rule-based and uses no AI or ML service. AI-assisted development included
Interim deployment privileges, sample datasets, their verification and
documentation, and slide revisions. The
[sample-data guide](../sample-data/README.md#content-provenance) records
individual contributions, including Antigravity / Gemini assistance with the
original SD04 questions and SQL.

### OpenAI Codex

Codex assisted with repository documentation, environment contracts, frontend
bootstrap, backend integration tests and CI, containers and Nginx, PostgreSQL
and Flyway, and local Compose setup.

The Project Leader confirms that Codex also assisted the team in writing
frontend components, UI logic, algorithms, custom geometry, SVG generation
and [outline icons](../frontend/src/shared/components/PresentationIcon.tsx).
Examples of project work include the [Canvas Reach path](../DESIGN.md#shell)
and the SQL identifier. The [development history](decisions/frontend.md#historical-design-and-development-provenance)
distinguishes this assistance from Claude Code's November work and records
the documentation reconciliation in PR #348. Libraries, fonts and externally
sourced artwork retain their own attribution.

- **Assignment delivery** ([PR #297](https://github.com/chi-thanh-nguyen/codemastery/pull/297)).
  Source and contract inspection, bounded Auth and Course changes, regression
  tests, runtime privileges and the author audit.
- **Notification subscriptions** ([PR #320](https://github.com/chi-thanh-nguyen/codemastery/pull/320)).
  Integration with main, caller and subscriber guards, PostgreSQL transaction
  and concurrency tests, documentation and the author audit. The contributor
  disclosed Claude assistance for the original listener and unit tests.
- **Instructor insights** ([PR #324](https://github.com/chi-thanh-nguyen/codemastery/pull/324)).
  Integration with main, production routes, runtime decoding, request ownership,
  shared-graph integration, regression tests and the author audit.
- **FE23 reporting** ([PR #328](https://github.com/chi-thanh-nguyen/codemastery/pull/328)).
  Production reporting routes, API integration, request ownership, regression
  tests and same-agent self-audit. A separate Codex session assisted full-scope
  review, reviewer-authored corrections and focused verification. The reviewer’s
  security changes require separate review and closure.
- **IN12 reporting** ([PR #333](https://github.com/chi-thanh-nguyen/codemastery/pull/333)).
  Remediation, bounded owner-query binding, PostgreSQL and security regressions
  and the author audit. The original metrics work used Claude, as disclosed
  in the project record.
- **Administrator user management** ([PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334)).
  Auth and Admin implementation, runtime privileges, PostgreSQL and session
  regressions and the author audit.
- **Transactional Auth email** ([PR #360](https://github.com/chi-thanh-nguyen/codemastery/pull/360)).
  Bounded technical decisions, implementation, isolated verification and
  implementation self-audit.
- **SD05 expanded-v1.** Curation, original assessment authoring, provisioning
  and verification. Source inspection, author verification, independent
  acceptance, integration and deployment remain separate.

### Anthropic Claude Code

- **Deployment.** DP01 HTTPS ingress, MinIO initialization, qualification and
  artifact review. [ADR015](decisions/release-and-deployment.md#adr015-authority-provenance-and-scope)
  records release pipeline assistance and
  [ADR017](decisions/release-and-deployment.md#adr017-authority-provenance-and-scope)
  covers SSH deployment and recovery.
- **Frontend.** [UI/UX specification](../DESIGN.md) revisions r1–r12
  (6–19 November 2026), redesign, typography, logo palette, navigation indicator,
  frontend Alpine pin refresh, preview, browser harness and Playwright E2E
  suite. The [revision history](../DESIGN.md#revision-history) records later
  work, including the r16 navigation and Canvas Reach motion changes.
  Claude Code also assisted with the 19 November image-build and sign-in
  diagnostics and used Impeccable and Playwright CLI locally.
- **Course** ([PR #262](https://github.com/chi-thanh-nguyen/codemastery/pull/262)).
  Content persistence, configuration guards, adaptive settings storage and
  tests.
- **Adaptive** ([PR #263](https://github.com/chi-thanh-nguyen/codemastery/pull/263)).
  Mastery and recommendation history persistence, tests and r8 privileges.
- **Administrative audit** ([PR #276](https://github.com/chi-thanh-nguyen/codemastery/pull/276)).
  Error precedence, flush and date-time corrections, public-name and atomicity
  tests, r10 privileges and test placement.

### Third-party services and infrastructure

- **Auth email.** The Project Leader selected and provisioned Resend for recovery
  and pre-account verification. Learning notifications remain in-app. Local
  tests use an isolated sink without provider delivery. Operators must verify
  SMTP authentication and mailbox delivery separately under the
  [activation and privacy limits](deployment.md#transactional-authentication-email-activation).
- **Storage and hosting.** [Setup](setup.md#services-and-local-urls) identifies
  local PostgreSQL and MinIO images, including Golithus server and client builds.
  Deployment records describe historical Azure VM use.
- **Video.** The opt-in expanded catalogue links to YouTube embeds without
  downloading or rehosting videos. Provider playback and availability require
  separate verification.

### Development tools and libraries

The [backend manifest](../backend/pom.xml), [frontend manifest](../frontend/package.json)
and [lockfile](../frontend/package-lock.json) identify dependencies. Release and
SSH workflows use GitHub Actions, Trivy, Sigstore attestations, OpenSSH, OpenSSL,
optional Azure CLI and acme.sh.

<a id="readme-showcase-work--12-december-2026"></a>

## Documentation and screenshot provenance

OpenAI Codex assisted three stages of [PR #367](https://github.com/chi-thanh-nguyen/codemastery/pull/367)
on 12 December 2026.

- **Original showcase.** Repository inspection, external README benchmarking,
  English documentation, disposable sample-data provisioning, Playwright
  captures, image encoding, attribution checks and author self-review.
- **Editorial refinement.** Information architecture, reconciliation with
  repository sources, rendered logo comparisons, English editing, gallery
  organization and cumulative self-review.
- **Separate review and corrections.** A separate session compared the incoming
  README with upstream projects, repository sources and GitHub rendering,
  checked the local walkthrough and revised the documentation. The follow-up
  reorganized these credits and compared logo sizes. Verification of the
  reviewer's own changes is self-review.

The [showcase gallery](assets/readme/README.md) records the source revision,
synthetic data, routes and capture limits. No production UI or business logic
changed for the captures. They include no generated mockups, third-party
promotional screenshots or design-reference assets. Later edits retained the
original images and source revision.

Visual checks used Chromium, Playwright, offline Pandoc previews with GitHub
styles and native GitHub Markdown rendering. Temporary tools and styles are
outside the repository.

## Maintenance and related references

Record actual tools, services, purposes and content sources in the project
documentation through the [normal pull-request process](../CONTRIBUTING.md).
Keep tool and contributor attribution with the relevant work. [Testing](testing.md)
and its revision-pinned sources retain verification records. AI assistance and
author audits confer no independent approval.
