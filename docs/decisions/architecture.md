# Architecture decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Read module-boundary decisions with their later scope-specific companions. The shared error/configuration records define contracts, not execution results.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [ADR001 original](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/001-modular-monolith-module-boundaries.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR002 original](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR010 original](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/010-batch-05-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR014 original](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/014-hybrid-refresh-session-authentication.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [frontend-contracts original](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/frontend-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr001-1-status-and-scope"></a>

## Modular monolith, ownership and dependency boundaries

| Record | Authority and scope |
| --- | --- |
| [1. Status and Scope](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/001-modular-monolith-module-boundaries.md#L3-L169) | ADR001 §§1–10: Approved architecture; implementation evidence is separate. |

**Status: Approved.** This ADR records the already-approved CodeMastery Modular
Monolith module-boundary decision. It is the project record for these boundaries
and must be read with the approved architecture and repository instructions.
It defines architectural obligations, not evidence that the corresponding
implementation is complete.

### Context

CodeMastery is a course-based programming learning platform developed as a
multi-contributor academic project. Its approved architecture uses one backend
language, a relational database, and object storage, with functional modules
inside a single application. This supports maintainability, debugging, and
parallel development without introducing microservices at the project's current
scale.

Explicit module ownership and layering are necessary to coordinate contributors,
keep business rules in the appropriate module, and integrate learning,
assessment, adaptive decisions, notifications, and reporting consistently.

### Decision

The backend is one deployable Spring Boot application containing six logical
modules. Microservices and independently deployable backend services are outside
the current architecture. Module locations must follow the
[approved repository structure](../repository-structure.md).

| Module | Approved responsibility |
| --- | --- |
| `auth` | Accounts, roles, authentication, API protection, and account status. |
| `course` | Course catalogue and structure, lessons, learning materials, enrolment, and learning progress. |
| `assessment` | Quizzes, assignments, grading, attempts, and assessment results. |
| `adaptive` | Skill graph, mastery updates, adaptive next-lesson and practice-difficulty decisions, and explainable recommendations. |
| `interaction` | Lesson Q&A, creation and delivery of in-app notifications, and content reports. |
| `admin` | User/course administration, content-report handling, reporting metrics, and administrative audit logging. |

These responsibilities remain logically separated within the same deployment.

### Internal Layering

Each module follows the four approved layers:

| Layer | Responsibility |
| --- | --- |
| `api` | REST controllers, request/response DTOs, and API-boundary input validation. |
| `application` | Use cases, application services, orchestration, transaction boundaries, and approved ports/events. |
| `domain` | Domain models, business rules, invariants, and domain abstractions. |
| `infrastructure` | Persistence adapters and technical integrations. |

Business logic belongs in the domain and application layers. Controllers use
DTOs and must not expose persistence entities through REST APIs. Infrastructure
concerns remain in infrastructure, and business invariants are enforced in domain
or application logic. Centralized exception handling is used where applicable,
as required by [the contribution rules](../../CONTRIBUTING.md#backend-guidelines).

### Encapsulation and Dependency Rules

- Module internals are encapsulated. A module must not directly access another
  module's internal implementation.
- Cross-module communication uses an approved public application interface,
  approved port, or approved event mechanism. An undefined interaction requires
  clarification and approval before dependent implementation begins.
- Infrastructure implementation details must not become informal cross-module
  APIs. Persistence adapters and other technical implementations remain subject
  to the same encapsulation rules.
- Backend APIs enforce authorization independently. Frontend route guards do not
  replace backend authorization.

This ADR does not establish additional dependency directions or concrete public
interfaces beyond the approved interactions below.

### Approved Cross-Module Interactions

The [canonical approved architecture](../references/originals/approved-architecture.docx),
section 7, establishes these interactions:

| Interaction | Approved boundary |
| --- | --- |
| Assessment → Adaptive | Submitted-quiz results and answer-level information are communicated through the approved event-driven mechanism. Assessment provides the assessment information; Adaptive owns mastery updates and adaptive decisions. |
| Adaptive → Course/Learning Progress | Adaptive, test-out, and mastery decisions affect the related `LessonProgress` state and learning guidance while preserving canonical course order. |
| Adaptive → Interaction/Notification | Adaptive provides recommendation and reason information through the approved event interaction. Interaction owns creation and delivery of in-app notifications. |
| Adaptive → Admin/Reporting | Reporting consumes mastery/progress information as learning-outcome data. Adaptive retains ownership of adaptive-decision logic. |

The mastery update and related `LessonProgress` update must succeed or fail
together within one database transaction. Partial updates must not leave these
states inconsistent. This is an architectural consistency requirement;
implementation-level transaction propagation and event execution details are
deferred to approved integration contracts.

### Adaptive-Learning Boundary Invariants

- Adaptive Learning is rule-based and runs inside the Spring Boot backend. It is
  not a separate AI, ML, or Python service.
- The course structure retains its canonical lesson order. Adaptive recommends
  next steps and marks related learning-path/progress state without rewriting
  that structure.
- A missing prerequisite mastery state must not, by itself, hard-block access to
  an advanced lesson; the approved behavior provides guidance and a warning.
- Adaptive behavior is scoped to one course.
- Admin/Reporting consumes learning data and does not own adaptive decisions.
- Interaction owns in-app notification creation and delivery.

The full adaptive business-rule and evaluation specification belongs in
[adaptive-learning documentation](../adaptive-learning.md), subject to the
[approved architecture](../architecture.md#6-advanced-component) and
[repository instructions](../../AGENTS.md#critical-domain-invariants).

### Consequences

The decision provides explicit ownership for contributors and limits direct
coupling between module implementations. The approved package and layer
boundaries support parallel work while requiring coordination whenever modules
exchange information.

The backend remains a single deployment unit, preserving the operational
simplicity selected for the current project scale. Cross-module contracts must
be explicitly agreed, and changes must preserve the relevant ownership and
transactional invariants. These are design consequences, not measured benefits
or claims of verified implementation.

### Deferred Decisions

This ADR intentionally leaves the following details to later approved contracts:

| Deferred detail | Required contract before dependent implementation |
| --- | --- |
| Concrete public application interface/port signatures and package APIs | The approved public application or integration contract for the affected modules. |
| Event payload schemas or concrete implementation classes | The approved event contract between the producer and consumers. |
| Listener/execution timing, retry policy, and idempotency behavior | The approved execution and failure-handling contract for the interaction. |
| Detailed transaction propagation and event/transaction execution settings | The approved integration contract, preserving the atomic mastery/progress requirement. |
| REST operations, request/response payloads, and feature-specific DTOs | [The OpenAPI specification](../api/openapi.yaml) and corresponding approved API contracts. |
| Physical database schema | Approved details in [the data-model document](../data-model.md), implemented through Flyway migrations. |

These contracts must be defined and approved before their dependent code is
implemented. Their filenames or scaffold presence do not establish their
contents. Deferral does not relax the boundaries or consistency requirements
recorded in this ADR.

### Compliance Rules and References

Future backend work must preserve this ADR unless an explicit architecture
change is approved. Changes must remain consistent with mandatory requirements,
the canonical approved architecture, and the approved repository structure.
Undefined or conflicting cross-module contracts must follow the Blocker Protocol
in [AGENTS.md](../../AGENTS.md#blocker-protocol) before affected implementation
proceeds.

Use these documents for their respective authority:

- [AGENTS.md](../../AGENTS.md): repository-wide instructions, architectural
  invariants, source precedence, and blocker handling.
- [CONTRIBUTING.md](../../CONTRIBUTING.md): contribution workflow, module
  encapsulation, layering, testing, and documentation synchronization.
- [Canonical approved architecture](../references/originals/approved-architecture.docx),
  especially sections 7–8, and [its Markdown derivative](../architecture.md):
  approved responsibilities, interactions, and architectural rationale.
- [Repository structure](../repository-structure.md): approved module, layer,
  and file locations.
- [Requirements](../requirements.md), with the
  [course requirements PDF](../references/originals/project-requirements.pdf) as
  its canonical source: mandatory project constraints.

The source-of-truth hierarchy remains the one defined in AGENTS.md. This ADR
records the existing approved boundary decision without changing governance
documents or immutable reference artifacts.

<a id="adr002-ct18minimum--delegated_approved"></a>

## CT18.minimum — DELEGATED_APPROVED

Original record: [CT18.minimum — DELEGATED_APPROVED](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/002-interim-delegated-contracts.md#L23-L34).

Use Spring-native RFC9457 ProblemDetail and application/problem+json: type=about:blank; title=standard HTTP reason; status=HTTP status; detail=safe English text; instance=request path without query. Validation extension errors=[{field,code,message}] sorted by field then code; no rejected values, secrets, database details or stack traces. Validation/malformed UUID/body/pagination400; missing/invalid credentials401 with generic authentication failure; authenticated forbidden403; unavailable public resource404; duplicate canonical email409; unexpected500 generic. Framework405/415 retain proper HTTP semantics and safe problem representation. PageResponse<T>={content,page,size,totalElements,totalPages}; zero-based page default0, size default20 range1..100, negatives/invalid bounds400; beyond-last-page200 empty content; totalPages=ceil(totalElements/size), empty=0. No undocumented fields/automatic mutation retries.

Rationale: Native framework support avoids a parallel exception library; explicit envelope stabilizes client integration. Bounded paging controls resource usage without selecting Final search/filter.

Alternatives considered: A bespoke error DTO adds another public shape and may require an unapproved file. Returning 200 for failures or exposing exception/SQL/token details harms interoperability/security. Feature-specific errors and page limits are outside this slice.

Owner: Leader with Auth, Course and Frontend reviewers. Consumers: CT18, SH01, AU05, AU06, CO05, FE03, FE07. Checkpoints: ['CT18.errors', 'CT18.page-validation', 'SH01 selected slices', 'AU05/AU06/CO05/FE03/FE07 consumed bindings'].

Deferred: Final search/filter APIs and unrelated contracts; rate-limiting policy and new production dependencies.

<a id="adr010-32-ct18b5-errors"></a>

## CT18.b5-errors

Original record: [3.2 CT18.b5-errors](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/010-batch-05-contract-approvals.md#L110-L122).

**`CT18-B5-ERRORS-2026-11-12-r1` — DELEGATED_APPROVED**, [CT18 #20](https://github.com/chi-thanh-nguyen/codemastery/issues/20).
CT18.minimum already keeps framework 405/415 with proper HTTP semantics and a safe
problem representation; it has no 413. For Batch 5 file operations only, this
slice adds **413** when a file part exceeds §6's limit (title `Content Too Large`)
and binds the existing framework **415** to one meaning: a multipart operation
receives another request media type, or a JSON operation receives multipart. It
does not narrow framework 415 elsewhere. Both use the shared
RFC 9457 ProblemDetail envelope, safe English detail, no rejected values and
`Cache-Control: no-store`. A non-ProblemDetail 413 from an ingress proxy remains
a generic transport failure for clients. No other status or exception file.

<a id="adr014-10-struct-auth-session-2026-11-16-r1--file-additions"></a>

## `STRUCT-AUTH-SESSION-2026-11-16-r1` — file additions

Original record: [10. `STRUCT-AUTH-SESSION-2026-11-16-r1` — file additions](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/014-hybrid-refresh-session-authentication.md#L278-L290).

Within existing Auth directories and the migration directory, covered by existing
CODEOWNERS rules:

- `backend/src/main/java/com/codemastery/modules/auth/application/service/RefreshSessionService.java`
- `backend/src/main/java/com/codemastery/modules/auth/infrastructure/security/RefreshCookieSecurity.java`
- `backend/src/main/resources/db/migration/V008__create_refresh_sessions.sql`

Persistence methods were added to the existing `UserRepository`/`UserRepositoryImpl`
(the AU07 precedent); no new module, layer, directory, dependency, service or
environment variable. Tests were added to existing test files only.

<a id="sh01-shared-rest-infrastructure-handoff"></a>

## Shared REST configuration and request correlation

| Record | Authority and scope |
| --- | --- |
| [SH01 shared REST infrastructure handoff](https://github.com/chi-thanh-nguyen/codemastery/blob/954731146bebbcaee4328c0ce94e162fcd7e1bfc/docs/decisions/frontend-contracts.md#L1904-L1944) | SH01 delegated implementation choices under explicit Leader instruction; consumes CT18.minimum/CT38.core, no blanket contract approval. |

SH01 consumes the existing CT18.minimum and CT38.core decisions without changing
ADR002. The current Leader implementation instruction separately delegates the
SH01-local correlation and test-organization choices documented here; these are
new delegated implementation decisions, not historical Leader ADR approvals.

- AppConfig validates Boot DataSourceProperties and effective Hikari overrides
  before initialization. Existing
  spring.datasource overrides, including Testcontainers values, remain supported;
  placeholder credentials, malformed PostgreSQL URLs and empty inputs fail. No
  connection is opened by this validation and no datasource credentials are logged.
- JwtSettings, CorsSettings and SchedulingSettings validate only when consumed
  through dependency injection. Their presence does not activate Auth, CORS
  enforcement or scheduling. JWT_SECRET has no fallback, is decoded from64 hex
  characters and is redacted from the settings string representation. Storage,
  reset and business-scheduler integrations remain outside this implementation.
  VITE_API_BASE_URL remains a frontend consumer responsibility.
- GlobalExceptionHandler applies CT18.minimum to MVC failures. The existing
  OpenAPI response schemas remain unchanged; no API operation is implemented here.
  Security filter-chain
  responses remain an Auth handoff. Feature owners must translate only established
  application conflicts; arbitrary database failures are not treated as duplicates.
- PageResponse uses the five approved fields, defaults0/20, size1..100 and
  overflow-safe total-page calculation. Consumers perform queries and pass the
  actual totals/content; the envelope does not implement feature pagination.
- Correlation uses a new server-generated UUID for each request. Inbound correlation
  headers are ignored, including valid UUIDs; no HTTP response header or outbound
  propagation contract is introduced. A private request attribute retains the ID
  across servlet ASYNC/ERROR dispatches. Explicit filter registration covers
  REQUEST, ASYNC and ERROR dispatches. Each dispatch restores its prior MDC
  correlationId in finally. Arbitrary executor tasks are not automatically covered.
  This avoids trusting client-controlled log values or selecting a new public API.

Shared primitives are locally implemented. Real Auth, Course, browser, PostgreSQL
feature and container integration still require the appropriate QA01/QA02/QA07/DP02
verification. No production origin, deployment, secret value or academic submission
is authorized or established by this handoff. Codex assisted this scoped SH01
implementation and validation.

## Related references

[Decision index](README.md) · [Architecture](../architecture.md) · [Implementation and verification](../testing.md)
