# Data model and persistence

## Overview

This reference is for contributors changing domain persistence, module integration
or migrations. It separates the approved conceptual model from the physical schema
and application-enforced behavior. [Architecture](architecture.md) owns the system
design; [OpenAPI](api/openapi.yaml) owns public representations;
[Adaptive learning](adaptive-learning.md) owns mastery/routing explanation;
[Testing](testing.md) owns verification. Effective decision slices remain in the
[decision index](decisions/README.md).

The migration inventory, including the bounded [PR #360](https://github.com/chi-thanh-nguyen/codemastery/pull/360)
Auth extension, is **V001–V014, 29 application tables**: the initial 23 tables,
one password-reset table, two refresh-session tables and three Auth email tables.
Flyway's history table is not a domain table.
A table, scalar entity or repository does not establish an integrated capability.
Adaptive settings and the quiz-to-mastery/progress/history transaction now have
production consumers. Their implementation and verification boundaries are
described in the adaptive guide; no schema addition was needed.

<a id="storage-and-module-ownership"></a>

## Responsibilities and boundaries

PostgreSQL stores relational domain data. MinIO through the approved S3 abstraction
stores file bytes; PostgreSQL keeps opaque object keys and original filenames.
External video is an embed URL; hosting/transcoding is outside scope. Bucket,
endpoint and application credentials are configuration, not columns or public DTOs.

The approved conceptual entities and their physical responsibilities are:

| Module | Entities and relationships |
| --- | --- |
| Auth | `User`: one account role/status; Instructor → Courses; Learner → Enrollments, Attempts and Submissions. Password-reset and refresh state are technical Auth tables, not new conceptual actors. |
| Course | `Course → Chapter → Lesson → LearningMaterial`; learner/course through `Enrollment`; Enrollment → `LessonProgress`. Course owns canonical order, publication, intent/settings and resume. |
| Assessment | `Quiz ↔ Question` through quiz membership; User/Quiz → `Attempt → AttemptAnswer`; Course with optional Lesson → `Assignment → Submission`. A Question is tagged with one Skill and difficulty. |
| Adaptive | Course → `Skill`; directed `SkillPrerequisite`; Lesson ↔ Skill through mappings; User/Skill → `LearnerSkillMastery`; Enrollment/target Lesson → `PathRecommendation`. |
| Interaction | Lesson/User → `DiscussionPost`, self-reference for replies; User → `Notification`; reporting User → `ContentReport` targeting one Lesson or post. |
| Admin | acting User → `AuditLog`; opaque target reference has no target FK. Reporting consumes owning-module projections, not a new stored entity. |

These are conceptual one-to-many/many-to-many relationships. They do not select
minimum participation, cascade behavior or a cross-module repository dependency.
`LessonSkill` and `quiz_questions` associations are not additional conceptual
entities. The architecture's Assignment `Course/Lesson` relationship is implemented
as required Course and optional Lesson. Learner, Instructor and Administrator are
User roles, not separate persistent entities; stored role literals are
`learner`, `instructor`, `admin`.

<a id="10-physical-schema-and-migration-policy"></a>

## Schema conventions and evolution

The Leader approved Batch 7A.1 A1–G3 and complete table specifications for Batch
7A.2, confirming before population that V001–V006 had never been applied to a
persistent project database. The stored administrative role was explicitly amended
to `admin`; `administrator` is invalid. This historical approval remains unchanged.

- PostgreSQL `public` schema, unquoted snake_case; native UUID identifiers and
  scalar Java UUID references preserve module boundaries. Initial IDs were
  application-generated UUID v4; later CT11 notification de-duplication uses the
  expressly approved derived-ID exception, not a new database default.
- Text codes use named CHECK constraints rather than PostgreSQL ENUMs/lookup tables.
  JPA mappings use explicit codes, never enum ordinals. Instants use `timestamptz`
  / Java `Instant`; numeric assessment percentages use `numeric(5,2)`.
- Migrations supply no ID, timestamp, state or boolean defaults, seed data,
  business triggers/functions, views or grants. Hibernate validates rather than
  generates schema. Lifecycle timestamps are selective, not blanket audit columns.
- FKs use NO ACTION on update/delete and are not deferrable. Referenced history
  is not implicitly cascaded away. Chapter/Lesson/QuizQuestion position uniqueness
  is DEFERRABLE INITIALLY IMMEDIATE; other unique constraints are not deferrable.
- Flyway owns versioned migrations in
  [`db/migration/`](../backend/src/main/resources/db/migration/). Never edit an
  applied or possibly applied migration; use a separately authorized additive
  migration. Keep mappings, constraints, repositories and this reference in sync.
  Seed SQL/materials remain under [`sample-data/`](../sample-data/README.md).

| Migration | Owning scope | Physical effect / authority |
| --- | --- | --- |
| V001 | Auth | Account representation. |
| V002 | Course | Content, membership, progress and Course JSONB intent/settings. |
| V003 | Adaptive | Skills, course-qualified prerequisite FKs and Lesson mappings. |
| V004 | Assessment | Questions, quiz membership/captured answers, attempts, assignments/submissions. |
| V005 | Adaptive | Categorical mastery and recommendation history. |
| V006 | Interaction/Admin | Discussion, notification, reports and audit. |
| V007 | Auth | One SHA-256 reset capability per User; CT02-TOKEN r1, [ADR006 §9.2](decisions/authentication.md#adr006-9-ct02-recovery-chain--approved-after-the-explicit-exception). No grants. |
| V008 | Auth | Refresh sessions/rotating token digests; AUTH-SESSION-2026-11-16-r1, [ADR014 §4](decisions/authentication.md#adr014-4-refresh-tokens-sessions-and-schema-v008). No grants. |
| V009 | Course | Nullable `enrollments.last_visited_at timestamptz`, no default/backfill; CT22-RESUME-SCHEMA-2026-11-09-r1, [ADR006 §7.2](decisions/course.md#adr006-72-bounded-visit-time-schema-and-learner-level-resume-read). No grants. |
| V010 | Interaction | Nullable structured notification destination identity, closed-shape CHECK; CT11-DESTINATIONS-2026-12-03-r1. No historical backfill or target FK. |
| V011 | Interaction | Quiz UUID required only for `QUIZ_RESULT`, supporting the existing CT04 result query; no new table or historical backfill. |
| V012 | Interaction | Null-safe correction of the Quiz-context CHECK: a null destination kind cannot carry a Quiz UUID. Atomic validation refuses existing invalid metadata without inferring or discarding it. |
| V013 | Interaction | Nullable `notification_type`, `QUIZ`/`GRADING` destination kinds, closed type/destination pairs and a partial unread typed-activity index; CT11-ACTIVITY-2026-12-03-r1. Legacy rows stay untyped. |
| V014 | Auth | Pre-account OTP challenges, cumulative abuse windows and durable submission budgets; AUTH-EMAIL-2026-12-07-r1. No grants, account backfill or plaintext proof. |

<a id="11-approved-initial-postgresql-physical-baseline"></a>

## Physical column reference

The following compact inventory records the reviewed schema; exact constraint
names, SQL expressions and indexes are maintained in the linked migration files,
not duplicated as SQL here. `NN` means NOT NULL, `NULL` means nullable; `id` is each
table's named primary key.

| Migration | Module | Table | Columns (PostgreSQL type, nullability) |
| --- | --- | --- | --- |
| V001 | auth | `users` | `id` uuid NN; `email` text NN; `password_hash` text NN; `display_name` text NN; `role` text NN; `account_status` text NN |
| V002 | course | `courses` | `id` uuid NN; `instructor_id` uuid NN; `title` text NN; `description` text NN; `prerequisite_description` text NULL; `publication_status` text NN; `adaptive_enabled` boolean NN; `adaptive_settings` jsonb NULL |
| V002 | course | `chapters` | `id` uuid NN; `course_id` uuid NN; `title` text NN; `position` integer NN |
| V002 | course | `lessons` | `id` uuid NN; `chapter_id` uuid NN; `title` text NN; `content_markdown` text NULL; `position` integer NN; `publication_status` text NN |
| V002 | course | `learning_materials` | `id` uuid NN; `lesson_id` uuid NN; `title` text NN; `material_type` text NN; `publication_status` text NN; `text_content` text NULL; `object_key` text NULL; `original_filename` text NULL; `external_video_url` text NULL |
| V002, V009 | course | `enrollments` | `id` uuid NN; `user_id` uuid NN; `course_id` uuid NN; `status` text NN; `resume_lesson_id` uuid NULL; `last_visited_at` timestamptz NULL (added by V009) |
| V002 | course | `lesson_progress` | `id` uuid NN; `enrollment_id` uuid NN; `lesson_id` uuid NN; `completed` boolean NN; `mastery_skipped` boolean NN |
| V003 | adaptive | `skills` | `id` uuid NN; `course_id` uuid NN; `name` text NN; `description` text NULL |
| V003 | adaptive | `skill_prerequisites` | `id` uuid NN; `course_id` uuid NN; `skill_id` uuid NN; `prerequisite_skill_id` uuid NN |
| V003 | adaptive | `lesson_skills` | `id` uuid NN; `lesson_id` uuid NN; `skill_id` uuid NN |
| V004 | assessment | `quizzes` | `id` uuid NN; `course_id` uuid NN; `title` text NN; `kind` text NN; `time_limit_seconds` integer NN; `publication_status` text NN |
| V004 | assessment | `questions` | `id` uuid NN; `skill_id` uuid NN; `prompt` text NN; `kind` text NN; `difficulty` text NN; `options` text[] NN; `correct_options` boolean[] NN |
| V004 | assessment | `quiz_questions` | `id` uuid NN; `quiz_id` uuid NN; `question_id` uuid NN; `position` integer NN |
| V004 | assessment | `attempts` | `id` uuid NN; `user_id` uuid NN; `quiz_id` uuid NN; `attempt_number` integer NN; `started_at` timestamptz NN; `expires_at` timestamptz NN; `submitted_at` timestamptz NULL; `score_percentage` numeric(5,2) NULL |
| V004 | assessment | `attempt_answers` | `id` uuid NN; `attempt_id` uuid NN; `question_id` uuid NN; `position` integer NN; `selected_options` boolean[] NN; `is_correct` boolean NULL |
| V004 | assessment | `assignments` | `id` uuid NN; `course_id` uuid NN; `lesson_id` uuid NULL; `title` text NN; `instructions` text NN; `deadline_at` timestamptz NN; `publication_status` text NN |
| V004 | assessment | `submissions` | `id` uuid NN; `assignment_id` uuid NN; `user_id` uuid NN; `object_key` text NN; `original_filename` text NN; `submitted_at` timestamptz NN; `grade_percentage` numeric(5,2) NULL; `feedback` text NULL; `graded_at` timestamptz NULL |
| V005 | adaptive | `learner_skill_masteries` | `id` uuid NN; `user_id` uuid NN; `skill_id` uuid NN; `state` text NN |
| V005 | adaptive | `path_recommendations` | `id` uuid NN; `enrollment_id` uuid NN; `lesson_id` uuid NN; `recommendation_type` text NN; `reason` text NN; `recommended_at` timestamptz NN |
| V006 | interaction | `discussion_posts` | `id` uuid NN; `lesson_id` uuid NN; `author_id` uuid NN; `parent_post_id` uuid NULL; `content` text NN; `created_at` timestamptz NN; `is_hidden` boolean NN |
| V006, V010–V013 | interaction | `notifications` | `id` uuid NN; `user_id` uuid NN; `message` text NN; `is_read` boolean NN; `created_at` timestamptz NN; V010 adds nullable `destination_kind` varchar(32), `destination_course_id` uuid, `destination_resource_id` uuid; V011 adds nullable `destination_quiz_id` uuid; V013 adds nullable `notification_type` varchar(32) |
| V006 | interaction | `content_reports` | `id` uuid NN; `reporter_id` uuid NN; `discussion_post_id` uuid NULL; `lesson_id` uuid NULL; `reason` text NN; `status` text NN; `created_at` timestamptz NN; `resolved_at` timestamptz NULL |
| V006 | admin | `audit_logs` | `id` uuid NN; `actor_id` uuid NN; `action` text NN; `target_type` text NN; `target_reference` text NN; `occurred_at` timestamptz NN |
| V007 | auth | `password_reset_tokens` | `id` uuid NN; `user_id` uuid NN; `token_digest` bytea NN; `issued_at`, `expires_at` timestamptz NN |
| V008 | auth | `refresh_sessions` | `id`, `user_id` uuid NN; `created_at`, `expires_at` timestamptz NN; `revoked_at` timestamptz NULL |
| V008 | auth | `refresh_tokens` | `id`, `session_id` uuid NN; `token_digest` bytea NN; `issued_at`, `expires_at` timestamptz NN; `consumed_at` timestamptz NULL |
| V014 | auth | `registration_challenges` | PK `handle_digest` bytea NN (32 bytes); `email` text NN; `code_digest` bytea NN (32-byte keyed HMAC); `created_at`, `issued_at`, `expires_at`, `deadline_at` timestamptz NN; `sends`, `failures` integer NN |
| V014 | auth | `auth_email_limits` | PK (`key_digest` bytea NN of 32 bytes, `window_at` timestamptz NN); `uses` integer NN, nonnegative |
| V014 | auth | `auth_email_budgets` | PK `day` date NN (UTC); `recovery`, `registration` integer NN, nonnegative |

## Database integrity and application invariants

SQL constraints prove row-local validity and referenced identity, not complete
business eligibility. Important distinctions are:

| Topic | Database-enforced | Application-enforced / effective contract |
| --- | --- | --- |
| Accounts | Canonical lowercase whitespace-free ASCII email, unique email, allowed role/status, nonblank fields. | Trim/lowercase with locale-independent handling, full email validation, BCrypt, registration role/status, committed current-state authorization and locking. ADR001 CT01 and ADR014 govern current identity/session behavior. |
| Ordering | Positive 1-based sibling positions; unique Chapter/Course, Lesson/Chapter and QuizQuestion/Quiz positions; gaps allowed. | Course ordering and immutable ancestry; material display UUID order because materials have no position. |
| Membership/progress | Unique User/Course and Enrollment/Lesson; `mastery_skipped` implies `completed`; independent resume/progress FKs. | Same-Course ancestry, admission, true-only completion, Course-root synchronization. Leave preserves history; rejoin reuses the row as active without recalculating completion in membership PUT. ADR006 CT22 governs later reconciliation; its FE08 filtered progress read intersects self ACTIVE/published Courses before count/order/paging, without a schema change. |
| Skills | Course-qualified prerequisite endpoint FKs, unique edge, no self-edge; unique Lesson/Skill pair. | Arbitrary cycle rejection under shared Course-root guard; Lesson mapping same-Course ancestry; stable referenced identities. SQL has no DAG trigger. |
| Policy | NULL or JSON object, non-NULL object required when enabled. | Implemented closed schema/rational validation, readiness, guarded conditional writes and pre-history threshold barrier: [ADR005 §§6–7, 13–18](decisions/adaptive-learning.md#adr005-ct06-production-mastery-policy). DDL supplies no keys/defaults/readiness guarantee. |
| Questions | Finite kind/difficulty; one-dimensional arrays with lower bound 1, equal lengths ≥2, no null elements; key cardinality; exact True/False labels. | Nonblank option labels; same-Course skills/membership; immutable used Question definitions including skill tags. No Question publication column exists. |
| Attempts/answers | Positive unique learner/quiz attempt number; captured positive unique positions/Question IDs; valid mask shape; expiry after start; submitted time/score both absent or present; score range. | Complete immutable capture, mask/Question compatibility, expiry/deadline admission, terminal immutability and authoritative exact-mask grading. A boolean answer may be NULL before grading; incomplete submitted evidence fails integrity. |
| Assignments/submissions | Required Course/optional Lesson; one current Submission per assignment/User; grade/feedback/time all absent or present, range and temporal checks. | Same-Course Lesson, exclusive deadline under row lock, ungraded replacement, opaque `submitted_at` grading precondition, atomic grade/feedback/time and file lifecycle. No submission-history table. ADR010. |
| Mastery/history | Unique User/Skill categorical row; history type/target/reason/time and FK existence, without history-collapsing uniqueness. | Latest eligible evidence, exact classification, same-Course context, atomic progress, monotonically advancing processing-run instant and duplicate-current-row integrity checks. ADR005/ADR011. |
| Discussion/reports | No direct self-reference; one post-or-Lesson report target; valid report lifecycle/time. | One-level same-Lesson root replies, descendant visibility, content-first locking, terminal moderation and joins to the caller transaction. ADR012 CT30/CT32. |
| Notifications/audit | Notification ID PK, nonblank message and closed destination shape/Quiz-context checks; audit actor FK and nonblank action/target/reference. | Deterministic purpose/source notification ID, insert-on-conflict de-duplication and false→true read state; closed CT31 action catalogue, lowercase UUID target reference and same-transaction audit. DDL itself accepts any nonblank audit code. |

The stored finite catalogues are role `learner/instructor/admin`, account
`active/locked`, publication `hidden/published`, membership
`active/completed/left`, material `text/file/external_video`, quiz
`diagnostic/practice/test`, Question `single_choice/multiple_choice/true_false`,
difficulty `easy/medium/hard`, mastery `unknown/weak/learning/mastered`,
recommendation `continue/skip/remedial`, and report `open/resolved/dismissed`.
API membership `none` means absence; it is never a stored status.

### Assessment and transaction semantics

Quiz grading uses equal-weight exact selected-mask equality, zero for wrong or
unanswered, no partial credit, percentage 0–100 rounded half-up to two decimals.
It is not the mastery formula. Captured Question membership/order is fixed at
start; used definitions and submitted answers must remain immutable. Automatic
submission uses logical expiry as `submitted_at`; DTO overdue/status values do
not add database enums. See [ADR007](decisions/assessment.md).

Manual completion preserves an earned mastery skip and never writes mastery.
Required Lessons are current published Lessons in canonical order; missing
progress is incomplete. Empty Courses have 0% and are not complete; otherwise
progress is `floor(100 * completed / required)` without overflow. Content-set and
completion changes reconcile joined status; LEFT history remains intact.
Explicit admitted visits atomically write resume pointer and one server
`clock_timestamp()` under the required locks. GET/prefetch never writes; an
inaccessible retained pointer reads null without deleting history. Learner-level
resume orders accessible ACTIVE visits by time descending, Course UUID ascending;
legacy null time is unknown, not a manufactured visit.

Approved quiz submission atomicity covers result, mastery, related progress and
recommendation history. Course owns its writes through public participants;
no cross-module entity association, FK or trigger substitutes for orchestration.
The [adaptive guide](adaptive-learning.md#submission-transaction-and-failure-semantics)
explains the implemented AD13 path, conditional effects and remaining QA/operational
acceptance obligations.

### Authentication state and schema additions

V014 adds [AUTH-EMAIL-2026-12-07-r1](decisions/authentication.md#transactional-authentication-email--7-december-2026)
state before account creation. Challenges have `sends` 1..3, `failures` 0..5 and
`created_at <= issued_at < expires_at <= deadline_at`, with email/deadline indexes.
No plaintext code/password or pre-account User is stored. Abuse keys use
purpose-separated SHA-256 and cumulative fixed windows. Submission reservations
remain charged after failed/unknown SMTP acceptance.

Creation and deletion of all that email's challenges share one transaction;
wrong guesses commit before rejection. Expired proofs never authorize.
Bounded opportunistic cleanup and exact runtime r21 grants follow the owning
decision and [Deployment](deployment.md). Existing accounts gain no inferred
email-verification label.

V007 stores one reset row per User with unique 32-byte digest; no plaintext token,
email copy, consumed-history field or default. An active request replaces the
capability; successful confirmation updates the BCrypt hash and consumes it in
one User-first transaction. The opaque 32-byte random token uses unpadded
Base64url; only SHA-256 persists. The selected TTL is PT30M. Its explicit Leader
approvals are `AU07-IMPL-2026-11-13-r1` and
`CT17-P6-PRIVILEGES-2026-11-13-r2`,
[ADR006 §10.2](decisions/authentication.md#adr006-10-au07-implementation-record-and-gate-status--1213-november-2026).
Delivery and public exposure retain their separate configuration/review gates.

V008 is [ADR014](decisions/authentication.md)'s
`AUTH-SESSION-2026-11-16-r1` delegated approval under the Leader's explicit
16 November instruction. User → zero or more sessions → one or more token rows
is technical Auth state. Session expiry is at most seven days; tokens expire
24 hours after issue capped by session expiry. Rotation consumes a token and
inserts the successor under the session lock. The unique partial index on
`refresh_tokens(session_id) WHERE consumed_at IS NULL` prevents two current
unconsumed tokens; unique digests and 32-byte checks protect token representation.
Expiry/revocation/consumption checks retain temporal ordering. Session/user and
token/session FKs are NO ACTION and nondeferrable. Indexes cover session user,
expiry and token session; SQL files retain exact names.

Logout, replay, password reset and the ten-active-session cap revoke the session
family. The current account filter denies locked accounts; refresh also revokes
their session. [ADR014 §6](decisions/authentication.md#adr014-6-lifecycle-interactions-errors-and-abuse-controls) binds future CT12.user locking to revoking all sessions,
but the Admin lock application/controller remains an empty scaffold at this
baseline. Expired sessions/tokens are purged after sign-in, at most 100
sessions per sign-in. ADR014 supersedes the earlier CT01 stateless-token reset/
local-logout limitations only in its stated scope; the historical CT01 personal
risk acceptance is not a current revocation guarantee or a new risk acceptance.
No other module reads/writes these tables or exposes them in REST representations.

### Object references and commit outcomes

Material payloads are exclusive: text only; file key plus original filename only;
or external video URL only. Protected file keys are backend-generated
`materials/{uuid}` or `submissions/{uuid}`, never client filenames or public DTO
fields. Media type/size/checksum are validated or re-derived, not persisted.
Material uploads are PDF; Submission uploads are PDF/ZIP under ADR010's exact
signature/size checks. Bucket stays configuration.

Store a new object before committing its reference. Delete the replaced object
only after confirmed commit, and the new object only when noncommit is proved.
Unknown commit outcome retains both; orphans are tolerated but never served.
No new retention policy or global orphan cleanup is implied. Manual grading
writes grade, nonblank feedback and time together; regrading replaces the triple,
without ungrade/history or real-time mastery effects.

### Interaction and audit lifecycle

IN06 consumes V006 without schema changes. Visible root questions page newest
first; visible replies are oldest first. Hiding a root conceals its descendants.
Reply insertion holds the root's FOR SHARE lock and inserts its derived-ID
notification in the same transaction. Moderation locks content first, then open
reports in UUID order, and writes only `is_hidden` or `status,resolved_at`.
Resolved/dismissed reports never reopen; resolving hides the target and resolves
all open reports on that target. Discussion content and report reasons preserve
representable Unicode verbatim; NUL and unpaired surrogates fail field validation
after admission. Streaming parsing does not introduce a text-length policy.

Admin now composes IN20 Course hiding and IN21 moderation through owning-module
application services. Course hide takes the root first, reconciles joined progress
and records `course_hidden` only for an actual change; already hidden is a no-op
without audit. Plain resource admission before body validation takes no lock and
cannot promise later mutation success. Moderation uses an exact nonlocking report
lookup ([ADR012 §23](decisions/interaction-and-administration.md#adr012-in21-exact-report-lookup--29-november-2026)); its advisory status is revalidated by the locked mutation.
Hiding a Lesson takes the Course root before report locks. Hide resolves all open
reports on the target and audits each; dismiss changes/audits only the selected
report. Action, content and audit rows share Admin's read-write READ COMMITTED
transaction and roll back together. Lists/enrichment use one read-only REPEATABLE
READ snapshot; source ownership remains Course/Interaction/Auth respectively.

Notifications remain message-only plain text, without inferred type/link.
Creation uses one fixed-size `INSERT SELECT` over bound arrays, ordered by UUID,
with `ON CONFLICT (id) DO NOTHING` after flushing pending JPA changes. It joins the
caller's transaction, retains first-wins duplicate collapse and one timestamp per
call; it neither batches into independent commits nor truncates the audience.
Read state moves false→true; rows are not deleted.

IN15's four subscribers run AFTER_COMMIT in REQUIRES_NEW with fallback disabled.
Content publication uses captured recipients and current published Course/Lesson;
its de-duplication key includes Lesson, publication instant and recipient. Grading
locks current published Assignment state first, requires an existing Submission,
current published Course/bound Lesson and joined learner; its ID uses Submission
and grade instant. Quiz results require published Course context and use Attempt
identity. CT29 produces one remedial and one aggregate skip notification at most;
continue produces none. The skip ID uses the lowest inserted skip-recommendation
UUID, and visibility differs for a single named Lesson versus a multi-skip aggregate.
Notification failure affects only the new notification transaction; no durable
retry/outbox, exactly-once delivery or crash-recovery promise is supplied.

IN08 reminders use keyset discovery in `(runNow, runNow + lead]`, then one
REQUIRES_NEW read-write READ COMMITTED transaction per Assignment. Its first row
lock is Assessment's FOR SHARE admission. After waiting, it re-reads title, binding,
deadline and submitters and samples `checkedAt` again; only
`checkedAt < deadline <= fixedWindowEnd` qualifies. Published Course/bound Lesson
ancestry and joined membership are unlocked snapshots. Recipients are current
joined learners minus locked submitters. IDs include learner, Assignment and the
microsecond deadline, so retries/multiple instances de-duplicate while a changed
deadline creates a new purpose key. Candidate failure rolls back that candidate,
continues the pass and is eligible again next pass. Separate Spring-managed
one-thread reminder/quiz-expiry schedulers avoid cross-feature starvation;
fixed-delay passes do not overlap per process. Required configuration and disabled
mode validation belong to [Setup](setup.md); timely production delivery and pool
capacity require separate qualification.

Audit codes are `user_role_set_*`, `user_locked`, `user_unlocked`, `course_hidden`,
`report_post_hidden`, `report_lesson_hidden`, `report_dismissed`; target types are
`user`, `course`, `content_report`. The user-action codes are approved future CT12
scope, not implemented user-administration endpoints. Audit inserts join the action's
transaction and are never updated/deleted. Reporting computes at read time.
Exact code suffixes, event IDs/messages, admission and errors belong to ADR012,
not the DDL catalogue.

## Runtime privileges and capability boundaries

Migrations grant nothing. Runtime SQL privileges are separately versioned in
[runtime and storage decisions](decisions/runtime-and-storage.md) and the
[CI-compatible CT17-P6 matrix](deployment.md#ct17-runtime-database-privileges-and-operation-gates--28-october-2026), through r21 for Auth email on this baseline.
AD08 adds UPDATE only on `courses.adaptive_enabled` and `courses.adaptive_settings`
to the prior Course row; AD13, IN15 and IN08 reuse the existing matrix. Actual
grants remain a separate operator action.

Database owner/migrator/runtime identities remain distinct for the VM contract;
local Compose's explicitly matched initialization/runtime credentials are only a
local simplification. The runtime matrix includes technical relations as well as
domain tables, so its relation count is not the application-table count above.
No shared/production migration, grant or data mutation is authorized by this guide.

Graph validation, mastery reads, Course/Assessment/Interaction persistence and
Auth sessions have executable consumers, but complete product/seeded-profile
evaluation, new schema capabilities and operational acceptance must be verified
separately. Administrator Course hiding and report
moderation are implemented; user administration and platform metrics composition
remain separate incomplete capabilities.
Numeric mastery, policy/event ledgers, submission history, additional profile or
storage metadata, new indexes and retention changes need separately authorized
contracts/migrations. No scaffold or existing JSONB column supplies that approval.

## Decision provenance

The CT01/CT03 completion scopes and approval provenance remain in
[ADR001 §§11–12](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#11-ct01-completion-proposal--pending-authoritative-integration),
including the bounded 18 October identity-only sign-off, 21 October completion
and personal risk acceptance. Later CT22, Assessment, file, Adaptive, Interaction
and refresh-session contracts are ADR006/007/010/011/012/014 respectively; their
original dated implementation reports do not replace the current source baseline.

<a id="ct06-production-and-enablement-proposal--no-physical-change"></a>

The historical CT06 production/enablement proposal introduced no schema change.
Its original scope and predecessor chain are retained in
[Adaptive policy provenance](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/adaptive-learning.md#19-ct06-reconciliation-and-completion-proposal).
ADR005 supersedes its policy/readiness recommendations in the expressly approved
scope; V002/V003/V004/V005 ownership and categorical persistence remain intact.

Notification field-set authority and its exact partial approval are owned by
[Interaction decisions](decisions/interaction-and-administration.md#notification-field-authority).
The dated pending list is historical. [CT11 destinations r1](decisions/interaction-and-administration.md#ct11-destinations--3-december-2026)
supersedes only the no-source field restriction: `COURSE` has a Course UUID and a
null resource; every other kind requires both UUIDs, and only `QUIZ_RESULT` carries
`destination_quiz_id`. [CT11-ACTIVITY](decisions/interaction-and-administration.md#typed-activity-and-complete-assessment-producers--ct11-activity-2026-12-03-r1)
adds the optional `notification_type` and its allowed destination kinds. Legacy rows
keep every destination and type column null. Targets may disappear independently;
read mutations update only `is_read`.
