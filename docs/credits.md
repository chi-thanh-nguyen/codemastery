# Credits, license scope and development disclosure

This page preserves the detailed academic, contributor and tool provenance
previously recorded in the root README. It records known uses, not a claim
of independent review, rights clearance or product acceptance.

## License scope

Original CodeMastery code and documentation are available under the
[MIT License](../LICENSE), copyright 2026 CodeMastery contributors. On 24 November
2026, the Project Leader confirmed the contributors' consent and authority to
license that work, including the absence of conflicting university obligations.
The grant excludes the original reference artifacts in `docs/references/originals/`,
the [sample slide deck](../sample-data/README.md#permitted-use-and-provenance), and
third-party content. Those retain their existing rights and permissions.

Bundled fonts retain their notices: [Google Sans Flex](../frontend/public/google-sans-flex-OFL.txt),
[JetBrains Mono](../frontend/public/jetbrains-mono-OFL.txt) and [Poppins](../frontend/public/poppins-OFL.txt).
Libraries and container components keep their own licenses, including the
[modified MinIO Client's AGPL and Corresponding Source obligations](../docs/decisions/release-and-deployment.md#minio-client-source-and-distribution-obligations).
The MIT grant does not relicense these components or assets.

Course-mark artwork retains its source-specific notices and use terms in
[the CourseMark registry](../frontend/src/shared/components/CourseMark.tsx)
and the adjacent C/C++ SVGs. Local code-highlighting dependencies retain
[their distributed notices](../frontend/public/code-highlighting-NOTICES.txt).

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
[frontend provenance](../docs/decisions/frontend.md#historical-design-and-development-provenance); sample material provenance is
recorded in the [sample-data guide](../sample-data/README.md#content-provenance).

### Design inspiration

**[E-learning Platform — Learning Plan Dashboard](https://dribbble.com/shots/23956256-E-learning-Platform-Learning-Plan-Dashboard)**
by **Bogdan Nikitin for Nixtio** is the primary visual-language reference,
as recorded in [DESIGN.md](../DESIGN.md) and the frontend provenance record. The public
source was checked directly on 12 December 2026. CodeMastery does not reuse
its logo, artwork, illustrations, avatars, copy or screen composition.
Credit implies no affiliation, endorsement, license or permission to reuse
assets, and cannot replace permission when required. The earlier Rakibul
Ism / Panze reference remains in the linked provenance record.

## AI and third-party service disclosure

The course requires disclosure of actual AI assistance, third-party services and
content sources. These are development tools and infrastructure; the application's
adaptive engine is rule-based and uses no AI/ML service.

For transactional Auth email, OpenAI Codex assisted bounded technical decisions,
implementation, isolated verification and the implementation self-audit
([PR #360](https://github.com/chi-thanh-nguyen/codemastery/pull/360)). Resend was
selected and provisioned by the Leader; actual SMTP authentication and mailbox
delivery require separate operator verification. Its
[activation and privacy limits](../docs/deployment.md#transactional-authentication-email-activation)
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
qualification and artifact review; the [UI/UX specification](../DESIGN.md) (r1–r6,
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
[ADR015](../docs/decisions/release-and-deployment.md) and
[ADR017](../docs/decisions/release-and-deployment.md).
Attributable verification records remain in [Testing](../docs/testing.md) and its
revision-pinned sources. Author audits and AI assistance are not independent approval.

**Libraries and services.** [Backend dependencies](../backend/pom.xml) and
[frontend dependencies](../frontend/package.json) and its lockfile identify libraries;
[Setup](../docs/setup.md#services-and-local-urls) identifies local PostgreSQL/MinIO
images, including Golithus server/client builds. The release initializer builds a
modified MinIO Client with Corresponding Source and notices. Deployment records
describe historical Azure VM use. Release/SSH tooling uses GitHub Actions, Trivy,
Sigstore attestations, OpenSSH, OpenSSL, optional Azure CLI and acme.sh. The opt-in
expanded dataset links YouTube embeds; videos are not downloaded or rehosted, and
provider playback/availability remains separately qualified. Licensing and
content-provenance links above retain their separate obligations.

Contributors must record further actual tools, services, purposes and content
sources in the project documentation. The normal pull-request process still applies.

### Optional expanded sample catalogue

[SD05 expanded-v1](../sample-data/expanded-v1/README.md) provides a separately opt-in
local showcase catalogue. Its [resource inventory](../sample-data/expanded-v1/resources.json)
and [third-party notices](../sample-data/expanded-v1/NOTICE.md) identify original
authors, pinned revisions, transformations and licenses. Imported CC BY-SA,
CC BY-NC-SA, CC BY and PostgreSQL-licensed materials are excluded from the project
MIT license. CS50 PDFs are retained for the academic, noncommercial showcase
under CC BY-NC-SA 4.0. OpenAI Codex assisted SD05 curation, original assessment
authoring, provisioning and verification; it is development assistance, not an
AI-based adaptive engine. Source inspection, author verification, independent
acceptance, integration and deployment remain separate.

## README showcase work — 12 December 2026

OpenAI Codex assisted repository/source inspection, external README
benchmarking, English documentation writing, provisioning the existing
disposable sample-data workflow, authentic Playwright captures, image
encoding, attribution checks and documentation verification/self-review.
No production UI or business logic was changed to produce the images.
No generated mockup, third-party promotional screenshot or design-reference
asset is included. [Showcase provenance](assets/readme/README.md) records
the source revision, synthetic data, route bindings and capture limits.
This author self-review is not independent acceptance.

The authorized final-refinement continuation used OpenAI Codex for information
architecture, repository/documentation reconciliation, comparison of rendered
logo sizes, English editorial refinement, screenshot-gallery organization and
cumulative documentation self-review. Existing screenshots and their source
revision were preserved. GitHub GFM rendering, Chromium/Playwright, local
GitHub-style CSS previews and subsequent native GitHub checks supported visual
verification; external scratch tools/styles were not distributed in the project.
This work introduces no runtime AI service or independent acceptance claim.

A separate OpenAI Codex session reviewed the incoming README against upstream
projects, repository sources and native GitHub rendering. It used Playwright
and offline Pandoc previews to compare layouts, checked the local showcase
workflow and revised the documentation. Verification of those edits is
self-review. See [PR #367](https://github.com/chi-thanh-nguyen/codemastery/pull/367)
for the scope and results. No screenshot was regenerated.
