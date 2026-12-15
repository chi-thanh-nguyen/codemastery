# Interaction and administration decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Notification, Q&A, moderation, audited administration and descriptive reporting. Owning modules expose only the allowlisted application boundaries recorded here; approval does not establish independent QA or deployed behavior.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [data-model.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/data-model.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [001-modular-monolith-module-boundaries.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [012-batch-07-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 24 topic slices; unrelated decisions stay with their owning domain |
| [testing.md original (testing contracts)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [CT40 moderation batch](#ct40-moderation-batch) | `CT40-NOTIFICATION-CONTEXT-2026-12-15-r2` — LEADER_APPROVED | Adds one Course read for the admitted CT32 queue only. |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr012-authority-baseline-and-provenance"></a>

## Authority, baseline and provenance

Original record: [ADR012 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L3-L61).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 15 November 2026
(Asia/Ho_Chi_Minh). Project Leader @chi-thanh-nguyen explicitly delegated the
investigation, selection and technical approval of every eligible Batch 7 and
Batch 8 checkpoint, the strictly necessary compatible prerequisite slices and
other eligible residual technical contracts to Claude Code in **“CodeMastery —
Final Contract Approval Campaign: Batch 7, Batch 8 & Remaining Technical
Contracts”** (15 November 2026). The instruction excludes merge, protection
bypass, deployment, spending, credential access, residual-risk acceptance and
changes to the approved architecture, and reserves amendments of effective
Leader-reserved contracts to the Leader. This record needs no such amendment. It is
delegated technical approval, not personal Leader approval, module-owner review or a
GitHub approving review. Independent review, required CI and protected integration
of this record remain.

The same instruction confirms that the members responsible for eligible Issues may
begin implementation **once all applicable start prerequisites are actually
satisfied** (as ADR010 §1 did for Batches 5–6). That confirmation changes no
contract, waives no gate and authorizes no merge, deployment or risk acceptance.
Section 17 lists the start prerequisites that remain.

**Baseline.** Starting `origin/main` is
**30f9a6c16443a4a0ad5eee93075df29d69adfc3b**. [PR #235](https://github.com/chi-thanh-nguyen/codemastery/pull/235)
merged ADR010 as `c9d1427` and [PR #236](https://github.com/chi-thanh-nguyen/codemastery/pull/236)
merged ADR011 as `c80fda9` on 13 November 2026; neither PR has an approving GitHub
review (re-checked 15 November 2026). ADR001–ADR011 are integrated documents; their
recorded module-owner reviews and risk acceptances remain outstanding where they say
so. Open PRs #240/#241 (E2E lifecycle and SH07 workflow) touch no file of this record.

**Planning sources** under `~/codemastery-backlog-publication/contract-checkpoint-batching/`:
`run-20261108-135024/BATCH-07.md` and `APPROVAL-CHECKPOINT-REGISTER.md`, corrected by
`verification-20261108-151823/APPROVAL-ROADMAP.md`, `DEPENDENCY-TRACEABILITY.md`,
`registers/dependency-traceability.csv` and `registers/revised-plan.json`, resolved
through `local_ids`. No newer batching run exists. Historical **CR-3/CR-4 are not
Batch 7**. Verified membership: **CP-064–CP-090, twenty-seven checkpoints, ten
Issues**; nothing is rebucketed. The verification's review groups 7A–7F were used as
review order only.

**Leader register** (`~/codemastery-handoffs/current/leader-decisions.md`):
**LD-07** (owner of the reminder deadline query) is decided here as its recommended
option (a), producer-owned (§3.3); **LD-12(e)** (learning-outcome basis) and
**LD-12(f)** (CT28 event choice) are decided with their checkpoints (§§13, 9.3), as
LD-12 directs. **LD-02** (all notification triggers or a recorded scope-down) is
**not** decided: contracts are approved for every architecture-listed trigger, so
either answer stays possible; a scope-down would leave an approved contract
unimplemented, not invalid. *(Superseded by §19.4 on 15 November 2026: LD-02 is resolved as option (a).)* LD-09 (review route) remains an integration question.

Inspected: root CLAUDE/AGENTS, the context guide, CONTRIBUTING, CODEOWNERS, the PR
template; requirements §§4.5–4.6, 6, 8.4; architecture §§4.5–4.6, 7, 9, US-08/09/13/15/16/17;
repository structure (Interaction, Admin, event and scheduler files); ADR001 §§5–12/15–16;
ADR002 CT18.minimum/CT38.core; ADR005 §§3/6/13; ADR006 §§3/5; ADR007 §§3/11/12;
ADR008 §§5/6; ADR010 §§3/8–10/14; ADR011 §§3–9/15/17/19–21; data-model §§8/11/12 and
the CT11 field record; deployment CT17-P6 matrix; V001–V007; the Interaction and Admin
representations merged in `ea9c960` and `30f9a6c`; the empty Interaction/Admin service,
listener, scheduler and repository scaffolds; live Contract Issues and all 157
Project #3 items. Known AI use: Claude Code (Anthropic) analysed sources and authored
this record; no AI runtime is added to the application.

<a id="adr012-inventory-dependency-order-and-dispositions"></a>

## Inventory, dependency order and dispositions

Original record: [ADR012 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L62-L106).

All twenty-seven checkpoints are **DELEGATED_APPROVED** in exactly the scopes below.
Approve §3's prerequisite slices first, then the table order.

| CP | Checkpoint / Issue | Revision | Section | Satisfied prerequisites |
| --- | --- | --- | --- | --- |
| CP-064 | CT11.create / [#137](https://github.com/chi-thanh-nguyen/codemastery/issues/137) | `CT11-CREATE-2026-11-15-r2` | §4.1 | CT11-READ-FIELDS r1 |
| CP-065 | CT11.read / #137 | `CT11-READ-2026-11-15-r1` | §4.2 | CT11-READ-FIELDS r1 (field set retained) |
| CP-066 | CT30.access / [#146](https://github.com/chi-thanh-nguyen/codemastery/issues/146) | `CT30-ACCESS-2026-11-15-r1` | §6.1 | CT03-2026-10-21-r1 U04 |
| CP-067 | CT31.actions / [#147](https://github.com/chi-thanh-nguyen/codemastery/issues/147) | `CT31-ACTIONS-2026-11-15-r1` | §7.1 | V006 `audit_logs` |
| CP-068 | CT31.consistency / #147 | `CT31-CONSISTENCY-2026-11-15-r1` | §7.2 | ADR005 Course-root guard |
| CP-069 | CT27.event / [#143](https://github.com/chi-thanh-nguyen/codemastery/issues/143) | `CT27-EVENT-2026-11-15-r1` | §9.2 | CP-041 CT10.grading r1 (ADR010, on `main`) |
| CP-070 | CT30.posts / #146 | `CT30-POSTS-2026-11-15-r1` | §6.2 | CP-066 |
| CP-071 | CT30.reports / #146 | `CT30-REPORTS-2026-11-15-r1` | §6.3 | CP-066 |
| CP-072 | CT31.read / #147 | `CT31-READ-2026-11-15-r1` | §7.3 | CP-067; §3.4 |
| CP-073 | CT12.user / [#138](https://github.com/chi-thanh-nguyen/codemastery/issues/138) | `CT12-USER-2026-11-15-r2`; r3 amendment in §10.1 | §10.1 | CP-067, CP-068; CT01 r1 |
| CP-074 | CT13.metrics / [#139](https://github.com/chi-thanh-nguyen/codemastery/issues/139) | `CT13-METRICS-2026-11-15-r1` | §13.1 | CP-011 CT22.progress r1 |
| CP-075 | CT26.event / [#142](https://github.com/chi-thanh-nguyen/codemastery/issues/142) | `CT26-EVENT-2026-11-15-r1` | §9.1 | CP-015 CT21.authoring r1 |
| CP-076 | CT27.subscription / #143 | `CT27-SUBSCRIPTION-2026-11-15-r2` | §9.2 | CP-069, CP-064; §§3.2, 3.3 |
| CP-077 | CT30.notify / #146 | `CT30-NOTIFY-2026-11-15-r1` | §6.4 | CP-070, CP-064 |
| CP-078 | CT12.course / #138 | `CT12-COURSE-2026-11-15-r2` | §10.2 | CP-067, CP-068; CP-015 (applies: reuses publication semantics); §3.4 |
| CP-079 | CT32.queue / [#148](https://github.com/chi-thanh-nguyen/codemastery/issues/148) | `CT32-QUEUE-2026-11-15-r1` | §11.1 | CP-071 |
| CP-080 | CT26.subscription / #142 | `CT26-SUBSCRIPTION-2026-11-15-r1` | §9.1 | CP-075, CP-064 |
| CP-081 | CT29.event / [#145](https://github.com/chi-thanh-nguyen/codemastery/issues/145) | `CT29-EVENT-2026-11-15-r1` | §9.4 | CP-054 CT07.reasons r1 (ADR011, on `main`) |
| CP-082 | CT30.rest / #146 | `CT30-REST-2026-11-15-r1` | §6.5 | CP-070, CP-071, CP-077 |
| CP-083 | CT12.rest / #138 | `CT12-REST-2026-11-15-r1` | §10.3 | CP-073, CP-078 |
| CP-084 | CT32.hide / #148 | `CT32-HIDE-2026-11-15-r1` | §11.2 | CP-079, CP-067 |
| CP-085 | CT29.subscription / #145 | `CT29-SUBSCRIPTION-2026-11-15-r1` | §9.4 | CP-081, CP-064 |
| CP-086 | CT32.rest / #148 | `CT32-REST-2026-11-15-r1` | §11.3 | CP-084 |
| CP-087 | CT11.reminders / #137 | `CT11-REMINDERS-2026-11-15-r2` | §5 | CP-064, CP-040 CT10.deadline r1; §§3.2, 3.3, 3.5 |
| CP-088 | CT28.subscription / [#144](https://github.com/chi-thanh-nguyen/codemastery/issues/144) | `CT28-SUBSCRIPTION-2026-11-15-r1` | §9.3 | CP-064; CP-027 CT08.evidence r1 (applies, option A) |
| CP-089 | CT13.reads / #139 | `CT13-READS-2026-11-15-r1` | §13.2 | CP-074; CP-026 and CP-006 (both apply) |
| CP-090 | CT13.rest / #139 | `CT13-REST-2026-11-15-r1` | §13.3 | CP-089 |

These cover all forty relationships into Batch 7 in the verified revised plan
(33 HARD, 7 CONDITIONAL): the HARD sources outside the batch (CP-011, CP-015,
CP-040, CP-041, CP-054 in Batches 2, 5 and 6) are effective on `main`, the HARD
edges inside the batch follow the table order, and the conditional edges apply as
marked. The VERIFY-C1 edge GOV.HC-U20 → CP-066 no longer applies because LD-01
ruled the consumed CT03 record effective (ADR004). CP-025 → CP-087 does **not** apply:
Quizzes have no calendar deadline (V004 has only a per-attempt time limit), so
quiz windows are not reminded (LD-07 option c is declined). CP-026 → CP-088 does
not apply because option A is selected. No HARD predecessor is pending.

<a id="adr012-ct40notification-context"></a>

## CT40.notification-context

Original record: [ADR012 §3.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L114-L139).

**`CT40-NOTIFICATION-CONTEXT-2026-11-15-r1` — DELEGATED_APPROVED**, [CT40 #46](https://github.com/chi-thanh-nguyen/codemastery/issues/46).
Interaction messages and the Admin moderation queue name Courses and Lessons, and
no approved read returns titles without an actor. Add to existing
`modules/course/application/service/CourseCatalogueService.java`:

```java
public Optional<CourseContext> readCourseContext(UUID courseId, Set<UUID> lessonIds);
public Optional<LessonContext> readLessonContext(UUID lessonId);
public record CourseContext(UUID courseId, String courseTitle, String coursePublicationStatus,
        Map<UUID, LessonName> lessons) {}
public record LessonName(UUID lessonId, String title, String publicationStatus) {}
public record LessonContext(UUID courseId, String courseTitle, String coursePublicationStatus,
        UUID lessonId, String lessonTitle, String lessonPublicationStatus) {}
```

Actorless; empty when the Course or Lesson does not exist; `lessons` holds only the
requested Lessons that actually belong to that Course (others are omitted); at most
100 Lesson IDs per call (`IllegalArgumentException` above); callers needing more split
the set into calls of at most 100. Publication values are
the V002 literals. No membership, owner, body, material or progress data. Callers:
Interaction `NotificationEventListener`, `DeadlineReminderScheduler`,
`DiscussionService` and `ContentReportService`, and Admin `ContentModerationService`.
Each caller has either admitted its actor first or is an approved system path.

<a id="ct40-moderation-batch"></a>

### CT40 moderation batch — 15 December 2026

**`CT40-NOTIFICATION-CONTEXT-2026-12-15-r2` — LEADER_APPROVED.** The Project
Leader's explicit instruction “CodeMastery — Complete BE-F008 Remediation and
Bounded CT40 Amendment” (15 December 2026) approved this addition and authorized
implementation on [PR #372](https://github.com/chi-thanh-nguyen/codemastery/pull/372),
leaving the exact binding to the implementer. ADR012 §3.1 r1 and its caller
restrictions remain effective for both existing reads.

[CT32.queue](#adr012-111-ct32queue) returns Lesson IDs without Course IDs.
Using r1 required a separate lookup per distinct Lesson. Course adds one
actorless method to `CourseCatalogueService` using the existing r1 record.

```java
public Map<UUID, LessonContext> readLessonContexts(Set<UUID> lessonIds);
```

- Only Admin `ContentModerationService.list`, through its private `enrich` step
  after active Administrator admission, may call it. Supply only distinct Lesson
  IDs from that page's Lesson and post targets. No new system path, Interaction
  caller, moderation decision or REST operation is authorized.
- Accept 0–100 distinct UUIDs, the r1 limit and maximum CT32 page size. Reject
  larger sets with `IllegalArgumentException` and null sets or members with
  `NullPointerException` before lookup. Empty input returns an empty map without
  a query. A nonempty page uses one call and one parameterized Course query.
- Course resolves Lesson → Chapter → Course across Courses. Return an immutable
  map keyed by requested Lesson ID with only the two IDs, titles and independent
  V002 `hidden`/`published` values. No owner, membership, body, material or
  progress data. Missing contexts are omitted. Admin retains the report and
  Lesson ID with null context fields. Map order has no meaning.
- Apply the [shared transaction rule](#batch7-prerequisite-transaction-rule).
  Join the queue's read-only REPEATABLE READ snapshot (otherwise read-only
  READ COMMITTED). Provider failures, extra IDs and inconsistent contexts fail
  the read under §12. Preserve report order, status, pagination and totals.

Verify the caller restriction and admission order, input limits, missing and
inconsistent results, mixed publication states across Courses, one query for
multiple IDs, and CT32 page and snapshot fidelity. Independent review, protected
integration and release acceptance remain separate.

<a id="adr012-ct22active-learners"></a>

## CT22.active-learners

Original record: [ADR012 §3.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L140-L154).

**`CT22-ACTIVE-LEARNERS-2026-11-15-r2` — DELEGATED_APPROVED** (r1 → r2, §21), [CT22 #43](https://github.com/chi-thanh-nguyen/codemastery/issues/43).
Add to existing `modules/course/application/service/EnrollmentService.java`:

```java
public Set<UUID> joinedLearnerIds(UUID courseId);
```

Immutable set of learners whose Enrollment status is `active` or `completed`
(the CT03 learning-access population); empty for a missing Course. Actorless,
unlocked: a statement snapshot inside the caller's transaction. Callers, exactly:
Interaction `DeadlineReminderScheduler` (§5) and `NotificationEventListener` for the
CT27 subscription only (§9.2, recipient eligibility).

<a id="adr012-ct38featuredeadline-reminders"></a>

## CT38.feature.deadline-reminders

Original record: [ADR012 §3.5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L224-L245).

**`CT38-DEADLINE-REMINDERS-2026-11-15-r1` — DELEGATED_APPROVED**, [CT38 #21](https://github.com/chi-thanh-nguyen/codemastery/issues/21).
Backend host/container inputs only, bound in existing `common/config/AppConfig.java`
and `application.yml`, consumed by the existing Interaction scheduler, following the
CT38-QUIZ-EXPIRY r1 pattern:

| Environment input | Spring property | Validation |
| --- | --- | --- |
| APP_DEADLINE_REMINDER_ENABLED | app.deadline-reminder.enabled | Required explicit boolean |
| APP_DEADLINE_REMINDER_DELAY_MS | app.deadline-reminder.delay-ms | Required integer 1..2147483647 milliseconds |
| APP_DEADLINE_REMINDER_LEAD_MINUTES | app.deadline-reminder.lead-minutes | Required integer 1..2147483647 minutes |
| APP_DEADLINE_REMINDER_BATCH_SIZE | app.deadline-reminder.batch-size | Required integer 1..2147483647 |

No production values or defaults are selected; the integer bounds are
representation limits, not approved values. Missing or invalid values fail startup
once the feature configuration is implemented, including when disabled; tests supply
explicitly named case values. Disabled suppresses reminders only. A deployed reminder
capability requires an operator-recorded lead time, delay and batch size. Secrets,
`VITE_*` variables and other CT38 slices are excluded; this record does not edit
runtime configuration or `.env.example`.

<a id="adr012-ct11-notification-core"></a>

## CT11 notification core

Original record: [ADR012 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L246-L325).

### CT11 destinations — 3 December 2026

**`CT11-DESTINATIONS-2026-12-03-r1` — Leader-authorized amendment.** The Leader's
explicit [PR #340](https://github.com/chi-thanh-nguyen/codemastery/pull/340)
instruction authorizes structured notification destinations, the persistence and
API changes they need and reconciliation of the restrictions below. Independent
review, protected integration and runtime acceptance remain separate.

It supersedes only CT11-READ-FIELDS-2026-11-08-r1's no-source/no-link field set,
ADR012 §4.1's three-field `NewNotification`, §4.2's four-field response and the
matching CT16/FE28 and DESIGN S15/F10 presentation restrictions. Messages remain
plain text and are never parsed for destinations.

Interaction owns an optional `destination` descriptor: `kind`, `courseId`,
`resourceId`, plus `quizId` only for `QUIZ_RESULT`. Kinds are `COURSE`, `LESSON`,
`ASSIGNMENT`, `QUIZ_RESULT` and `DISCUSSION`, plus `QUIZ` and `GRADING` from
[CT11-ACTIVITY](#typed-activity-and-complete-assessment-producers--ct11-activity-2026-12-03-r1).
Identifiers are canonical UUIDs; only `COURSE` has a null resource. Trusted
producers supply the values from the same event or locked state as the message;
there is no REST creation or caller-supplied URL. V010 adds three nullable columns,
V011 the nullable Quiz context with a closed-shape check, and V012 corrects its
null-kind branch. Validation is atomic, with no target foreign key or backfill;
legacy rows keep no destination. Mark-read never changes metadata.

| Producer | Recipient | Descriptor and canonical destination |
| --- | --- | --- |
| CT26 Lesson publication | Learner | `LESSON` → `/courses/:courseId/lessons/:lessonId` |
| CT27 grade/regrade | Learner | `ASSIGNMENT` → `/courses/:courseId/assignments/:assignmentId` |
| CT28 quiz submission | Learner | `QUIZ_RESULT` → `/courses/:courseId/attempts/:attemptId?quizId=:quizId` |
| CT29 remedial or single Test-out | Learner | `LESSON` → the target Lesson (historical advice, not the current recommendation) |
| CT29 aggregate Test-out | Learner | `COURSE` → `/courses/:courseId/learn` |
| CT11 deadline reminder | Learner | `ASSIGNMENT` → that Assignment |
| CT30 reply | Learner or owning Instructor | `DISCUSSION` → Lesson `#discussion`, or `/teach/courses/:courseId/qa?lessonId=:lessonId` |

Navigation never starts an Attempt, performs a domain write, searches for a
target or redirects externally. Routes come from CT16's registry; a role mismatch
suppresses the link. Every target independently re-admits the current actor, and
removed, hidden or foreign resources use that screen's refusal state.

The API omits `destination` for legacy rows and returns the exact three-key object
(four for `QUIZ_RESULT`) otherwise. Malformed metadata is a protocol failure, never
a link. Older four-key clients reject extended rows, so the backend and frontend
are deployed together after V010–V013 and open tabs reload. The current client
accepts both shapes. Read state, recipients, IDs, deduplication, after-commit
delivery and pagination are unchanged; native links support modified activation
and opening one never marks it read.

<a id="adr012-41-ct11create"></a>

### CT11.create

Interaction-internal creation operation in existing
`modules/interaction/application/service/NotificationService.java`:

```java
public int create(Collection<NewNotification> notifications);
public static UUID derivedId(String purpose, String... parts);
public record NewNotification(UUID id, UUID recipientId, String message,
        NotificationDestination destination, NotificationType type) {
    public NewNotification(UUID id, UUID recipientId, String message) { /* legacy, untyped */ }
}
```

- **Audience.** Only Interaction components call it: `NotificationEventListener`
  (§9), `DeadlineReminderScheduler` (§5) and `DiscussionService` (§6.4). Other modules
  never call it; they publish their approved events (ADR001 §6). No REST creation.
- **Transaction.** Requires an active read-write transaction owned by the Interaction
  caller (`IllegalStateException` otherwise). One call is all-or-nothing.
- **Identity and idempotence.** Every notification ID is derived, never random:
  `derivedId` returns `UUID.nameUUIDFromBytes` (MD5 name-based, version-3 bits, no
namespace UUID) of the UTF-8 string
  `codemastery/notification/{purpose}/{part1}/{part2}…`; instants are written with
  `Instant.toString()` of the microsecond-truncated value and UUIDs in lowercase.
  Rows are inserted with `INSERT … ON CONFLICT (id) DO NOTHING`, so a repeated
  request creates nothing; the return value is the number of new rows. Duplicate IDs
  inside one call are collapsed first, and the rows are then inserted in ascending
  `id` order (r2), so two transactions creating overlapping ID sets (for example two
  application instances reminding the same Assignment) wait on the first common key
  instead of deadlocking on unique-index checks; the later one then inserts nothing
  for those keys. The identity schema is unchanged: the V006 primary key is the
  de-duplication key. Predictable IDs disclose nothing because every read and
  mark-read is owner-scoped (§4.2).
- **Row values.** `user_id` = recipient, `message` = the caller's fixed English
  template output, `is_read = false`, `created_at` = one instant per call from a
  `java.time.Clock` injected into `NotificationService` (UTC; fixed in tests; the
  ADR008 §6 local seam, no shared bean), truncated to microseconds.
- **Message rules.** Messages contain a non-whitespace character (V006 check), are
  plain text, name the Course, Lesson or Assignment by title in double quotes where
  useful, and contain no URL, ID, email, score, feedback or post content. Titles are
  inserted verbatim as stored. The frontend renders them as plain text
  (CT11-READ-FIELDS r1). CT11 destinations r1 adds structured metadata through V010/V011, with V012 enforcing the same closed shape;
  it supersedes the predecessor no-source/no-migration restriction only.
- **Recipients.** A missing recipient violates the foreign key and fails the call. A
  locked recipient still receives the row and sees it after unlocking.
- **Visibility precondition and admission point** (r2). Every creator reads §3.1's
  context in the same transaction as its insert and creates nothing (counted, logged
  at debug level) unless the Course is `published` and, when the message names a
  Lesson, that Lesson is `published`; Assignment-based creators additionally admit
  only on `lockNotificationState` ([§3.3](assessment.md#adr012-33-ct10reminder-read--ld-07-option-a)), which must be the first row lock of their
  transaction. The guarantee is exactly this: **Assessment-owned Assignment state**
  (publication, bound Lesson, title, deadline, submissions) is the state at the
  locked admission read and cannot change before the insert commits; **Course and
  Lesson publication and membership** are statement snapshots read in that
  transaction and are not locked, so a hide or leave that commits between the read
  and the insert's commit can still be followed by a notification naming that
  content. No creator takes the Course root: that would make quiz submission,
  authoring and progress wait on notification jobs (ADR005 §13.3). This is the
  contract's defined visibility guarantee, not an accepted risk; it adds no exposure
  class beyond the existing rule that rows created earlier stay when content is
  hidden later (§11.2). Under CT11 destinations r1 a link never grants access;
  the target independently rechecks current visibility, membership and ownership.

<a id="adr012-42-ct11read"></a>

### CT11.read

The original four fields (identifier, message, read state, creation time) are
retained. CT11 destinations r1 adds the optional strict destination object specified
above; legacy responses omit it. Operations, all for any authenticated active account and
only on the caller's own rows (`NotificationController` → `NotificationService`):

| Operation | Behavior |
| --- | --- |
| `GET /api/me/notifications?unreadOnly=&page=&size=` | Page of own notifications, newest first (`created_at` desc, then `id` desc). `unreadOnly` defaults to false. Existing paging 0/20, 1..100. |
| `GET /api/me/notifications/unread-count` | `{unreadCount}` of own unread rows. |
| `PUT /api/me/notifications/{notificationId}/read` | Sets `is_read = true` on an own row; idempotent; returns the row. Missing or foreign ID → 404 (indistinguishable). |
| `PUT /api/me/notifications/read-all` | Marks every own unread row read in one statement; returns `{markedCount}`. |

There is no mark-unread, deletion or retention policy (none is invented). Reads run
read-only at REPEATABLE READ; responses are `Cache-Control: no-store`. Mutations
need no body; a body is ignored. **Client refresh:** no polling interval, push,
WebSocket or server-sent events are approved (real-time channels are non-goals).
FE28 reloads the count on route change and the list when the bell or page opens.
Exact shapes are in OpenAPI (`B7Notification*`).

<a id="adr012-ct11reminders"></a>

## CT11.reminders

Original record: [ADR012 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L326-L377).

`DeadlineReminderScheduler` (existing file) runs with a fixed delay of
`app.deadline-reminder.delay-ms` when `app.deadline-reminder.enabled` is true (§3.5).
Fixed-delay runs do not overlap in one process; multiple instances are safe because
creation is idempotent (§4.1). Each run:

1. Samples `now` from the scheduler's injected UTC `Clock` (truncated to microseconds)
   and sets `windowEnd = now + lead-minutes`.
2. Pages through `findReminderCandidates(now, windowEnd, cursor, batch-size)` ([§3.3](assessment.md#adr012-33-ct10reminder-read--ld-07-option-a))
   with the keyset cursor until a page is shorter than the batch size. Batch size
   bounds each query, not the run.
3. For each candidate's `assignmentId`, in its **own** read-write READ COMMITTED
   transaction (r2), in this order:
   1. **Admission:** `lockNotificationState(assignmentId)` ([§3.3](assessment.md#adr012-33-ct10reminder-read--ld-07-option-a)) as the first row
      lock; skip on empty (no longer published). Every later step uses
      only this locked state, never the discovery row.
   2. Sample `checkedAt = clock.instant()` (truncated to microseconds) **after** the
      lock returns; skip unless `checkedAt < deadlineAt <= windowEnd` (a deadline
      edited out of the window, or passed meanwhile, is skipped; a later run handles
      a deadline moved later).
   3. Read §3.1's context with the **locked** `lessonId` when present; skip unless the
      Course is published and, for a Lesson-bound Assignment, that Lesson is published
      (CT03 U03 conceals it otherwise).
   4. Recipients = §3.2's joined learners minus the **locked**
      `submittedLearnerIds`; call CT11.create with ID
      `derivedId("deadline-reminder", assignmentId, learnerId, deadlineAt)` (locked
      deadline) and message
      `Reminder: the assignment "{assignmentTitle}" in "{courseTitle}" is due soon. Open the assignment to see its deadline.`
      (locked title); commit, which releases the lock.
4. A failing candidate is logged (IDs only) and the run continues; the next run
   retries it and the derived ID prevents duplicates.

**Semantics.** One reminder per learner, Assignment and deadline value. Changing the
deadline produces a new reminder if the new deadline enters the window; a deadline
that already passed is never reminded (no catch-up after downtime). The message
carries no time, so no time-zone conversion is needed; the Assignment page shows the
deadline. Lessons, Quizzes and attempt time limits are not reminded. Assessment
exposes facts only; Interaction owns the reminder policy.

**Concurrency (r2).** The linearization point for Assignment state is the locked
admission read: a hide, Lesson rebinding, title or deadline edit, or a submission
that commits before it is honoured; one that arrives later waits until the reminder
transaction commits, and the reminder then correctly reflects the earlier state (a
learner who submits right after it was still unsubmitted at that point). The
remaining, stated races are those of §4.1: Course and Lesson hiding and membership
changes are unlocked snapshots, so a learner who leaves, or content hidden, after the
§3.1/§3.2 reads but before commit can still receive that one reminder. Submissions,
grading and edits of the same Assignment wait for the per-candidate transaction (one
context read, one membership read and one insert statement); no other writer is
delayed. The reminder never holds the lock across candidates or pages.

<a id="adr012-ct30-lesson-qa-and-reports"></a>

## CT30 lesson Q&A and reports

Original record: [ADR012 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L378-L445).

<a id="adr012-61-ct30access"></a>

### CT30.access

Every Q&A and report-intake operation addresses a Lesson by ID and first calls
CT03 `CourseAccessService.requireLessonReadAccess(lessonId)` (ADR001 §12.4–12.6, U04)
with the Lesson actually stored on the target: active/completed Learner members of
the published Course reading a published Lesson, or the owning Instructor
(including hidden-Lesson preview), pass; everyone else gets CT03's 401, 403
(unsupported role, including **Administrator**) or concealed 404. A supplied
`postId` or `parentPostId` must belong to that Lesson and be visible, else 404; it
never selects another Lesson. Administrators act on reports only through CT32.

<a id="adr012-62-ct30posts"></a>

### CT30.posts

- A **question** has `parent_post_id = null`; a **reply** names a visible question on
  the same Lesson. Depth is exactly one: naming a reply as parent is 400 (field
  `parentPostId`). A hidden, missing or foreign parent is 404.
- `content` is required, must contain a non-whitespace character, is stored
  verbatim (not trimmed) and is displayed as plain text with line breaks preserved;
  no Markdown, HTML or auto-linking. No new length limit is invented (CT21
  precedent). `author_id` is the trusted actor, `created_at` comes from an injected
  `Clock` truncated to microseconds, `is_hidden = false`.
- Authors cannot edit or delete posts in Final; correction is a new reply. Removal
  is only moderation hiding (CT32). Hidden questions conceal all their replies.
- Reply creation reads the parent `FOR SHARE`; moderation hiding locks it
  `FOR UPDATE`, so a reply never lands on a question hidden by a committed decision.
- **Read model.** Questions newest first (`created_at` desc, `id` desc), paged with
  existing defaults; each embeds all its visible replies oldest first (`created_at`,
  `id` asc). Each post shows `authorDisplayName` and `authorRole` from [§3.4](authentication.md#adr012-34-ct01user-summaries) (null if
  the user is missing; the role is mapped to the API vocabulary `Learner`,
  `Instructor`, `Administrator` as in §10.1), `mine`, content and time. Hidden posts never appear in any
  Q&A read, for any role.

<a id="adr012-63-ct30reports"></a>

### CT30.reports

A report targets either one visible post of the addressed Lesson or the Lesson
itself (V006 exclusive target). `reason` is required, non-whitespace, stored verbatim.
`status = open`, `created_at` from the injected `Clock`, `resolved_at = null`.
Duplicate reports by the same or other users are allowed (no unique constraint is
added); CT32 resolves them together. The response is a receipt (id, status,
createdAt); reporters have no report-history read in Final. Reports never hide
anything by themselves.

<a id="adr012-64-ct30notify"></a>

### CT30.notify

Inside the reply's own transaction, after the reply insert, `DiscussionService`
creates one notification for the question's author when that author is not the
replier, with ID `derivedId("discussion-reply", replyId)` and message
`New reply to your question in "{lessonTitle}".` (§3.1 context; skipped unless the
Course and Lesson are published, §4.1). Interaction owns both rows, so they commit
together; a database failure fails the reply. No notification goes to other
repliers, Instructors or for new questions.

<a id="adr012-65-ct30rest"></a>

### CT30.rest

| Operation | Result |
| --- | --- |
| `GET /api/lessons/{lessonId}/discussion?page=&size=` | `B7DiscussionPage` |
| `POST /api/lessons/{lessonId}/discussion` | 201 `B7DiscussionPost` (question or reply) |
| `POST /api/lessons/{lessonId}/reports` | 201 `B7ContentReportReceipt` (Lesson target) |
| `POST /api/lessons/{lessonId}/discussion/{postId}/reports` | 201 `B7ContentReportReceipt` (post target) |

JSON only (415 otherwise), strict closed DTOs, `Cache-Control: no-store`. Writes run
at READ COMMITTED; reads read-only at REPEATABLE READ. Bindings: existing
`DiscussionController`, `ContentReportController`, `InteractionRequests`,
`InteractionResponses`, `DiscussionService`, `ContentReportService`.

<a id="adr012-ct31-audit"></a>

## CT31 audit

Original record: [ADR012 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L446-L495).

<a id="adr012-71-ct31actions"></a>

### CT31.actions

Closed catalogue, persisted as `audit_logs.action` codes and mapped by the Admin
domain enum `AuditAction` (existing file):

| Action code | `target_type` | `target_reference` | Produced by |
| --- | --- | --- | --- |
| `user_role_set_learner`, `user_role_set_instructor`, `user_role_set_admin` | `user` | user UUID | CT12.user role change |
| `user_locked`, `user_unlocked` | `user` | user UUID | CT12.user status change |
| `course_hidden` | `course` | Course UUID | CT12.course |
| `report_post_hidden`, `report_lesson_hidden` | `content_report` | report UUID | CT32.hide (one row per resolved report) |
| `report_dismissed` | `content_report` | report UUID | CT32 dismissal |

`actor_id` is the authenticated Administrator; `target_reference` is lowercase
canonical UUID text; `occurred_at` comes from a `Clock` injected into
`AuditLogService` (UTC, microseconds). Only **actual changes** are audited: a no-op
request (same role, same status, already hidden) writes nothing. Reads, denied or
failed attempts, Instructor/Learner actions and system jobs are not audited. Rows
are append-only: no update or delete operation exists, and the CT17-P6 matrix
already prohibits UPDATE/DELETE on `audit_logs` permanently. The role code records
the new role; the old role is derivable from earlier rows. No detail column or
migration is added.

<a id="adr012-72-ct31consistency"></a>

### CT31.consistency

**Same transaction.** Every audited action runs in one read-write READ COMMITTED
transaction started by the Admin application service. It calls the owning module's
public mutation (which participates; owning methods must not start `REQUIRES_NEW`)
and then inserts its audit row(s) through `AuditLogService`. Any failure rolls back
both; there is no action-only or audit-only outcome, asynchronous audit, retry or
outbox. Lock order: Course root first for Course changes (ADR005 §13.3: nothing is
locked or written before the root), then the changed content row (Lesson or post),
then **all** open report rows of that target in one `ORDER BY id FOR UPDATE`
statement, then the audit insert. User changes lock Auth rows (§10.1) before the
audit insert. Two decisions on the same target therefore serialize on the content row
and cannot deadlock on report rows.

<a id="adr012-73-ct31read"></a>

### CT31.read

`GET /api/admin/audit-logs` (Administrator only) with optional AND filters `actorId`
(UUID), `action` (catalogue code), `targetType` (`user`, `course`, `content_report`),
`targetReference` (UUID text), `occurredFrom` (inclusive) and `occurredTo`
(exclusive; RFC 3339, at most microsecond precision, `occurredFrom < occurredTo`
when both are given), plus existing paging. Order `occurred_at` desc, then `id` desc.
Rows carry `actorDisplayName` from [§3.4](authentication.md#adr012-34-ct01user-summaries). Invalid filter values are 400. Read-only
REPEATABLE READ; no export. Bindings: existing `AdminReportingController`,
`ReportingResponses`, `AuditLogService`, `AuditLogRepository`.

<a id="adr012-event-execution-rules-shared-by-9"></a>

## Event execution rules (shared by §9)

Original record: [ADR012 §8 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L496-L552).

**Scope (corrected, §21 R01).** These rules govern Interaction's **notification**
subscriptions only. They do not govern Adaptive's existing `QuizSubmittedEventListener`,
which ADR011 §§4–5 approves as a plain `@EventListener` inside the submission unit and
which this record leaves unchanged. The two `QuizSubmittedEvent` subscribers therefore
behave differently by design:

| Subscriber | Phase and transaction | Failure effect |
| --- | --- | --- |
| Adaptive `QuizSubmittedEventListener` (ADR011) | Plain `@EventListener`: same thread, **inside** the producer's transaction, invoked synchronously by `publishEvent` | Mandatory: any exception in ADR011 §4 steps 1–7 propagates out of `publishEvent` and rolls back the whole unit (quiz result, mastery, progress, recommendations), ADR011 §5 |
| Interaction `NotificationEventListener` (this record) | `@TransactionalEventListener(AFTER_COMMIT)` + admitted `REQUIRES_NEW`: runs only after that unit **committed**, in its own transaction | Best effort: its failure never rolls back or fails the committed unit |

Spring's default multicaster (no executor is configured or approved) invokes
listeners synchronously. For a plain listener, an exception propagates to the
`publishEvent` caller. For a transactional listener, `publishEvent` only registers a
transaction synchronization and returns; the method runs from the completion
callback after commit (and not at all after rollback, nor without a transaction,
because `fallbackExecution = false`), and an exception there is logged by Spring,
not rethrown to the producer. (Inspected in the locally resolved spring-tx 7.0.9 jar: the
listener synchronization implements only `beforeCommit` and `afterCompletion`, runs the
AFTER_COMMIT phase from `afterCompletion` on `STATUS_COMMITTED`, and
`TransactionSynchronizationUtils.invokeAfterCompletion` logs, not rethrows, its
exceptions.)

**Approved mechanism: after-commit subscription.** `CT11-DELIVERY-ADMISSION-2026-12-04-r1`,
under the Leader's [PR #340](https://github.com/chi-thanh-nguyen/codemastery/pull/340)
review/remediation delegation, refines only connection admission. Each subscription
keeps `@TransactionalEventListener(phase = AFTER_COMMIT)` with
`fallbackExecution = false`; after non-waiting admission, a `TransactionTemplate`
opens the independent `REQUIRES_NEW` transaction:

- It runs only after the producer's transaction **committed**, so a rolled-back
  publication, grade, submission or recommendation never notifies.
- It writes in its own transaction; its failure, which Spring reports from the
  completion callback without rethrowing, never rolls back or fails the producer.
  The listener additionally catches and logs failures (event type and IDs only).
- Delivery is at most once: no retry, outbox, broker, queue or replay is added; a
  crash between the producer commit and the listener can lose a notification. The
  derived IDs make an accidental second delivery harmless.
- Producers publish only inside an active transaction, with
  `ApplicationEventPublisher.publishEvent`, after their rows are flushed. Registering
  the Interaction subscription adds no failure path to publishing and cannot change
  the producer's outcome. For `ContentPublishedEvent`, `AssignmentGradedEvent`, `AssessmentActivityEvent` and
  `RecommendationCreatedEvent`, Interaction's after-commit method is the **only**
  subscriber, so publishing them cannot throw because of a subscriber. For
  `QuizSubmittedEvent`, `publishEvent` still runs Adaptive's in-transaction listener
  and propagates its exceptions exactly as ADR011 §5 requires; this record neither
  catches nor weakens that. **No additional plain `@EventListener`** may subscribe to
  any of these events: it would join the producer transaction and could fail it.
- Delivery still needs a second pooled connection while the producer's is held.
  Across all notification subscriptions, at most `Hikari maximumPoolSize - 1`
  deliveries may acquire or use it concurrently. Excess callbacks skip immediately;
  a one-connection pool skips all delivery. This breaks the pool-only producer wait
  cycle without selecting a larger pool, executor or queue. Admission is released
  after success, acquisition failure or rollback; acquisition and commit failures
  share the identifier-only failure handler. Skipped notifications are not retried.
  Runtime qualification must still record pool capacity and request/scheduler load:
  slow delivery, other database work and database faults can delay producers, and
  overload can lose notifications. This is no latency or delivery guarantee.

<a id="adr012-notification-events-and-subscriptions"></a>

## Notification events and subscriptions

Original record: [ADR012 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L553-L671).

<a id="adr012-91-ct26--published-content"></a>

### CT26 — published content

**CT26.event.** Existing `modules/course/application/event/ContentPublishedEvent.java`:

```java
public record ContentPublishedEvent(UUID courseId, UUID lessonId, Instant publishedAt,
        List<UUID> recipientLearnerIds) {}
```

Published by CT21.authoring's Lesson publication operation inside its guarded
transaction, after the Lesson update and CT22's completion reconciliation are
flushed, **only** on an actual `hidden → published` transition of a Lesson whose
Course is `published` at that moment. `publishedAt` is that operation's injected
`Clock` instant (microseconds; not persisted). `recipientLearnerIds` are the joined
(`active`/`completed`) learners after reconciliation, ascending and distinct; when
empty, no event is published. Idempotent PUTs, Course publication, material,
Chapter, reorder and content edits publish nothing. Administrator hiding never
publishes.

**CT26.subscription.** One notification per recipient, ID
`derivedId("content-published", lessonId, publishedAt, recipientId)`, message
`New lesson in "{courseTitle}": "{lessonTitle}".`, under §4.1's visibility check.
A notification failure never rolls back publication (§8).

<a id="adr012-92-ct27--graded-assignment"></a>

### CT27 — graded assignment

**CT27.event.** Existing `modules/assessment/application/event/AssignmentGradedEvent.java`:

```java
public record AssignmentGradedEvent(UUID submissionId, UUID assignmentId, UUID courseId,
        UUID lessonId, UUID learnerId, String assignmentTitle, boolean assignmentPublished,
        boolean regrade, Instant gradedAt) {}
```

Published by CT10.grading's grade operation inside its locked transaction after the
grade, feedback and `graded_at` are written and flushed, for every successful save
(`regrade = true` when a grade already existed). No grade, feedback or file data is
carried. It is not `QuizSubmittedEvent` and never reaches Adaptive (ADR010 §9).

**CT27.subscription (r2).** The event's `assignmentPublished`, `lessonId` and
`assignmentTitle` are producer-time facts (kept for logs and tests); the subscription
never uses them for admission or message text, because the Assignment can be hidden,
renamed or rebound between the grade commit and the listener. In the listener's own
`REQUIRES_NEW` transaction, in this order: (1) `lockNotificationState(assignmentId)`
([§3.3](assessment.md#adr012-33-ct10reminder-read--ld-07-option-a)) as the first row lock; skip on empty (not published); (2) skip unless the event's
`learnerId` is in the locked `submittedLearnerIds` (the Submission still exists, as it
always does: no deletion is approved); (3) read §3.1's context with the **locked**
`lessonId`; skip unless the Course is published and, when bound, that Lesson is
published; (4) skip unless `learnerId` is in §3.2's `joinedLearnerIds` (a learner who
left has no current access to the Assignment or grade, ADR010 §12); (5) create one
notification for `learnerId` with ID `derivedId("assignment-graded", submissionId, gradedAt)`
and, using the **locked** title, the message
`Your submission for "{assignmentTitle}" in "{courseTitle}" has been graded.` or,
for a regrade, `The grade for your submission to "{assignmentTitle}" in "{courseTitle}" was updated.`
A later regrade waits for this transaction and then publishes its own event with its
own `gradedAt`. §4.1's stated Course/Lesson/membership race applies. A notification
failure never rolls back grading.

<a id="adr012-93-ct28--quiz-result-ld-12f-reuse-quizsubmittedevent"></a>

### CT28 — quiz result (LD-12(f): reuse `QuizSubmittedEvent`)

**Option A selected:** Interaction subscribes to the existing ADR007 §12
`QuizSubmittedEvent`; no new result event or file is introduced (option B would add
an Assessment file outside the approved structure and duplicate the payload). This
is the subscriber contract that ADR011 §4 requires: phase **after commit**, its own
transaction, failure isolated; it adds no effect that can commit when the submission
unit rolls back and makes no submission depend on it. The approved subscriber set of
`QuizSubmittedEvent` is therefore exactly {Adaptive `QuizSubmittedEventListener`
(plain, in-transaction, ADR011), Interaction `NotificationEventListener` (after
commit)}; B6-V04 asserts this two-member set. ADR011's single in-transaction
subscriber rule is unchanged: Adaptive stays the only in-transaction subscriber, its
failures still propagate through `publishEvent` and roll back the submission unit
(ADR011 §5), and §8's after-commit rules apply to the Interaction member only
(clarified, §21 R01; B7-O14).

Recipient: `learnerId`, for every qualifying event (manual and automatic
submissions alike), when the Course is published. ID
`derivedId("quiz-result", attemptId)`. Message
`Your {kind} result in "{courseTitle}" is ready (attempt {attemptNumber}).`, where
`{kind}` is `placement quiz`, `practice quiz` or `test` for `diagnostic`, `practice`
or `test`. No score or answer data. A notification failure never rolls back the
attempt.

<a id="adr012-94-ct29--recommendation-created"></a>

### CT29 — recommendation created

**CT29.event.** Existing `modules/adaptive/application/event/RecommendationCreatedEvent.java`:

```java
public record RecommendationCreatedEvent(UUID courseId, UUID learnerId, UUID enrollmentId,
        Instant recommendedAt, List<CreatedRecommendation> recommendations) {
    public record CreatedRecommendation(UUID recommendationId, String type,
            UUID targetLessonId, String reason) {}
}
```

Published by `AdaptiveDecisionService` once per processing run that inserted at
least one `path_recommendations` row (ADR011 §4 step 7), after the inserts are
flushed, inside the submission unit; `recommendations` lists exactly the rows
inserted by that run (V005 `type` literals, CT07.reasons text verbatim), and
`recommendedAt` is the run's instant (ADR011 §9). Runs that insert nothing publish
nothing. This completes ADR011 §4's “CT29 decides any later recommendation event”
without changing its unit: publishing registers an after-commit callback only.

**CT29.subscription — not every recommendation notifies.** Per event, at most two
notifications, each under §4.1's visibility check:

- for an inserted `remedial` row: ID `derivedId("recommendation", recommendationId)`,
  message `New review recommendation in "{courseTitle}": "{lessonTitle}". {reason}`
  (target Lesson must be published);
- for inserted `skip` rows: ID `derivedId("test-out", lowestSkipRecommendationId)`
  (the lowest UUID among the run's inserted `skip` rows),
  message `You tested out of the lesson "{lessonTitle}" in "{courseTitle}".` for one
  row, or `You tested out of {count} lessons in "{courseTitle}".` for several;
- `continue` rows never notify: routine canonical progression is already shown on
  guidance and Learner Home (ADR011 §15).

A notification failure never rolls back the recommendation or the quiz unit.

<a id="adr012-ct12-administrator-mutations"></a>

## CT12 Administrator mutations

Original record: [ADR012 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L672-L787).

<a id="adr012-101-ct12user"></a>

### CT12.user

Auth exposes Administrator-only operations in existing `UserAccountService.java`;
the only caller is Admin `UserManagementService`:

```java
public PageResponse<AdminUserView> searchUsers(String query, String role,
        String accountStatus, int page, int size);
public UserChange changeRole(UUID userId, String newRole);
public UserChange changeAccountStatus(UUID userId, String newStatus);
public void requireUserForAdministration(UUID userId);
public record AdminUserView(UUID userId, String email, String displayName, String role,
        String accountStatus) {}
public record UserChange(AdminUserView user, boolean changed) {}
```

**Effective amendment: `CT12-USER-2026-12-02-r3`.** Under the Project Leader's
explicit full-scope implementation and contract-correction delegation for
[PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334), r3 adds a
transaction-scoped PostgreSQL advisory mutex, `pg_advisory_xact_lock(1129136468, 12)`,
exclusive to Auth CT12.user mutations. Acquire it before discovering Administrator
rows; issue the ordered row-lock SELECT as a **separate statement after mutex
admission**, so READ COMMITTED observes promotions/demotions committed while waiting.
The mutex remains held through account/session changes, audit insertion and commit
or rollback. No session writer, read operation or other module acquires it.
Administrator row locks can delay unrelated Administrator session issuance until
the mutation finishes; CT12 defines no lock-wait deadline. Production availability
qualification and any residual-risk acceptance remain separate operational gates.

R2's row locks alone admit a membership cycle: a queued mutation's SELECT snapshots
the old admin set; a lower-ID user is promoted before it resumes; a third mutation
locks that new admin and waits on an old admin held by the queued mutation, which
then waits on its newly promoted target. The PostgreSQL regression in PR #334
reproduces the deadlock. Merely re-reading membership after the old locks would
still acquire the new lower-ID row out of order. The mutex stabilizes membership
before row-lock discovery without a schema change, broader privileges, stronger
row locks, table-wide exclusion of ordinary Auth writes or application retries.
It preserves r2's FOR NO KEY UPDATE protocol and every REST shape/protection;
no residual deadlock risk is accepted. This supersedes only r2's sufficiency claim
for changing admin membership; its remaining decisions and approval history stay.

The same delegation adds `requireUserForAdministration`: an Administrator-only,
credential-free existence check through Auth for stage-3 resource admission before
body validation (§12). It takes no mutation locks; mutation still revalidates the
target and actor under the locked protocol. IN11 JSON bodies use strict UTF-8: an
explicit non-UTF-8 or unsupported charset is 415 at stage 2; malformed UTF-8 is 400
at stage 4. This follows the existing streaming-parser convention without a new
payload-size policy. Independent acceptance, protected integration and production
operations remain outside this delegation.

**`CT12-SESSION-2026-12-02-r1` — DELEGATED_TECHNICAL_APPROVAL;
DELEGATED_APPROVED.** The Project Leader's explicit ADV-05 and all-IN completion
instruction for [PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334)
authorizes this narrow credential-recovery amendment. The three IN11 operations
retain their existing admission. Only `changeRole` and `changeAccountStatus`
add a protected session decision: after r3's mutex, ordered Administrator rows,
target lock and fresh actor role/status check, Auth reads the originating session
in a fresh READ COMMITTED statement. Its ID comes exclusively from the validated
JWT principal, bound to that actor; CT01.identity's public shape is unchanged.
Missing context, a missing/mismatched/revoked session or `expires_at <=` the fresh
application time yields the generic CT18 401 with `WWW-Authenticate: Bearer` and
`no-store`, before protections, no-op return, writes or audit. Actor demotion or
locking still takes precedence here as 403; ordinary admission/body precedence
is unchanged. Provider failures are safe 500 with rollback.

Password reset's User `FOR UPDATE` and the mutation's actor `FOR NO KEY UPDATE`
serialize: a reset committed before this decision is observed and refuses the
queued mutation; a mutation holding its actor lock first may finish (including
audit/commit) before reset revokes the old sessions. No extra session lock, schema,
privilege, retry or independent transaction is needed. Same-account sign-in
replacement and session-cap enforcement also serialize through the actor User lock.
Session-only logout, replay, cross-account replacement and purge remain concurrent:
their changes visible to the session-read statement are observed, but a later revocation may commit before this mutation
commits. This is not a global cancellation guarantee. Session expiry is sampled
at that protected decision; later expiry does not cancel the unit. Access-JWT
expiry remains checked at initial admission only; refresh-token idle expiry is
not a second access-JWT admission rule. Valid no-ops require the same session
check and never audit. Other business endpoints are unchanged. Independent
acceptance, protected integration and residual-risk acceptance remain separate.

**Account-lock recovery — `CT02-LOCK-RECOVERY-2026-12-02-r1`
(LEADER_APPROVED).** The Project Leader's combined closure/recovery instruction
for [PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334) amends only
actual `active → locked` effects. After existing admission, r3 mutex, ordered
Administrator/target locks, fresh actor/session decisions and protections, Auth
updates status, retires the target's outstanding reset capability, then revokes
sessions; Admin appends the existing `user_locked` audit in that same physical
transaction. Any storage/completion failure rolls back the entire unit. Retirement
uses a bound user-ID DELETE inside Auth, with no extra read/lock/privilege or
capability data exposed to Admin. Reset User `FOR UPDATE` conflicts with the
existing `FOR NO KEY UPDATE`, preserving User-first order; no token/session writer
acquires User afterwards. Valid no-ops, role changes and unlock retain their effects.
Unlock cannot restore an old capability; newly eligible issuance is allowed.
The [CT02 owning decision](authentication.md#capability-storage-and-confirmation-transaction)
defines queued-request/delayed-email and PT1M-history limits. This newly selected
policy supersedes no other r3/CT12-SESSION rule and claims no independent acceptance,
operational risk acceptance or protection against arbitrary shared-runtime SQL.

- **Authorization.** Each method first requires the current identity to be an
  active `admin` through CT01.identity; Admin's controller and service check it too.
- **Search.** `query` is optional and trimmed; a nonblank value matches a
  case-insensitive substring of the email or display name, with `%`, `_` and `\`
  escaped. `role` and `accountStatus` are optional exact V001 literals. Order email
  `COLLATE "C"`, then `id`; existing paging. No password hash or reset data appears.
- **Role change.** Any of `learner`, `instructor`, `admin` (Auth literals). REST uses
  the existing API role vocabulary of `PublicUser` (ADR001 §11.3): `Learner`,
  `Instructor`, `Administrator`, mapped one to one; storage literals stay internal and
  in audit codes. **Status change.** `active` or `locked`. Same value → `changed = false`, nothing audited.
- **Protections (r3; r2 row-lock semantics retained).** An Administrator cannot change their own role or status
  (409). Under concurrency, each mutation first acquires the r3 mutex and then, before any other row lock or write, locks
  every `admin` user row in `id` order and then the target row with
  **`FOR NO KEY UPDATE`** (one native statement each, as the existing
  `UserRepositoryImpl` locks; never `FOR UPDATE`), then, with new statements issued
  after all locks are held, re-checks that the actor is still an active Administrator
  (else 403) and rejects any result leaving no active Administrator (409); then it
  updates only `role` or `account_status` and inserts the audit row. `FOR NO KEY
  UPDATE` conflicts with itself, `FOR UPDATE` and `FOR SHARE`, so two mutations still
  serialize on the lowest-`id` common admin row and two Administrators demoting each
  other cannot both succeed. It does **not** conflict with the `FOR KEY SHARE` locks
  that PostgreSQL's foreign-key checks take when another transaction inserts a row
  referencing a user (posts, notifications, reports, audit rows, enrollments,
  attempts), so those inserts never wait for an Administrator mutation and cannot
  close a lock cycle with it. The updated columns carry no unique index usable by a
  foreign key (V001 has only `pk_users` and `uq_users_email`), so PostgreSQL's own
  row lock for that `UPDATE` is also `FOR NO KEY UPDATE`; the mode never escalates.
  The row-locking clause needs UPDATE on at least one column, which the
  `users` UPDATE (role, account_status) ceiling supplies (§19.2).
- **Effects.** No cascade: Courses keep their `instructor_id`, Enrollments,
  submissions, posts and history stay. CT01 re-validates account state and role on
  every request (ADR001 §11.3), so a lock or role change takes effect on the user's
  next request; an issued token cannot continue past it. Locked accounts never
  authenticate (CT01). There is no user creation, deletion, email or password edit
  by Administrators.

<a id="adr012-102-ct12course"></a>

### CT12.course

Course exposes Administrator-only operations in existing
`CourseManagementService.java`; the only caller is Admin `AdminCourseService`
(CT32 also uses the Lesson method, §11.2):

```java
public PageResponse<AdminCourseView> listCoursesForAdministration(String query,
        String publicationStatus, int page, int size);
public CourseChange hideCourseAsAdministrator(UUID courseId);
public LessonChange hideLessonAsAdministrator(UUID lessonId);
public record AdminCourseView(UUID courseId, String title, String publicationStatus,
        UUID instructorId) {}
public record CourseChange(AdminCourseView course, boolean changed) {}
public record LessonChange(UUID courseId, UUID lessonId, String publicationStatus,
        boolean changed) {}
```

- Each method requires an active `admin` through CT01.identity. The list includes
  hidden and published Courses; `query` matches a case-insensitive title substring;
  order title `COLLATE "C"`, then `id`.
- **Instructor names (r2).** Course returns only `instructorId` and never calls
  CT01.identity's `instructorDisplayNames` for this list: that method's effective
  scope (ADR001 §11) is IDs from published-course results, and this page includes
  hidden Courses. Admin `AdminCourseService`, after its own active-`admin` check,
  collects the distinct `instructorId` values of the page (at most 100) and calls
  [§3.4's](authentication.md#adr012-34-ct01user-summaries) `userSummaries` once; `instructorDisplayName` in the REST row is the
  returned `displayName`, or null when the account is missing. A former Instructor
  whose role later changed keeps their name (rows are owned Courses, not a role
  directory). The hide response's single row (`CourseChange.course`) is named the
  same way, with one ID. The REST shape `B7AdminCourse` is unchanged; Course's published
  catalogue and its use of `instructorDisplayNames` are unchanged.
- **Hiding** has exactly the effects of CT21.authoring's `hidden` publication change
  (no cascade; CT22 reconciliation for a Lesson). It is **not** run through the
  Instructor-only `withCourseConfigurationWrite` callback, whose audience is not
  widened: Course takes the same Course-root row lock first through its private
  persistence, then re-reads state, as CT22 learner writes do. It is a root-lock
  participant bound by ADR005 §13.3 (READ COMMITTED read-write check, root first,
  re-read after the lock, no earlier lock or write), so it serializes with readiness,
  coverage, authoring and progress writers of that Course. Already hidden →
  `changed = false`.
- **Selected Administrator Course actions: list and hide only.** No publish,
  unhide, edit, delete, ownership transfer or content change. The owning Instructor
  may republish through CT21; without a schema change there is no takedown lock, so
  repeated republication is handled by user management. This limitation is recorded,
  not accepted as a security risk.

<a id="adr012-103-ct12rest"></a>

### CT12.rest

| Operation | Result |
| --- | --- |
| `GET /api/admin/users?query=&role=&accountStatus=&page=&size=` | `B7AdminUserPage` |
| `PUT /api/admin/users/{userId}/role` `{role}` | `B7AdminUserChange` |
| `PUT /api/admin/users/{userId}/account-status` `{accountStatus}` | `B7AdminUserChange` |
| `GET /api/admin/courses?query=&publicationStatus=&page=&size=` | `B7AdminCoursePage` |
| `PUT /api/admin/courses/{courseId}/publication` `{publicationStatus: "hidden"}` | `B7AdminCourseChange`; `published` is 400 |

Administrator only. Errors: 400 malformed input or values; 401; 403 non-Administrator
or an actor who lost the role; 404 missing user or Course; 409 self-change or
last-Administrator protection; 415; 500. Audit per §7. Bindings: existing
`AdminUserController`, `AdminCourseController`, `AdminRequests`, `AdminResponses`,
`UserManagementService`, `AdminCourseService`.

<a id="adr012-ct32-moderation"></a>

## CT32 moderation

Original record: [ADR012 §11 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L788-L845).

<a id="adr012-111-ct32queue"></a>

### CT32.queue

V006 statuses only: `open → resolved` (content hidden) or `open → dismissed`; both
terminal, set `resolved_at` to the decision instant, never reopen. Interaction's
existing `ContentReportService` exposes Administrator-only methods (callers: Admin
`ContentModerationService`), each requiring an active `admin` through CT01.identity:

```java
public PageResponse<ModerationReport> listReportsForModeration(String status, int page, int size);
public ModerationDecision hidePostForReport(UUID reportId);
public ModerationDecision resolveLessonReports(UUID reportId, UUID lessonId);
public ModerationDecision dismissReport(UUID reportId);
public record ModerationReport(UUID reportId, String status, String reason, Instant createdAt,
        Instant resolvedAt, UUID reporterId, String targetType, UUID postId, String postContent,
        UUID postAuthorId, boolean postHidden, UUID lessonId) {}
public record ModerationDecision(String decision, List<UUID> resolvedReportIds,
        String status, Instant resolvedAt) {}
```

The queue filters by one status (default `open`), ordered `created_at` ascending,
then `id`, with existing paging. Admin adds reporter and author names ([§3.4](authentication.md#adr012-34-ct01user-summaries)) and
Course/Lesson titles (§3.1; for post targets through the post's Lesson). Post content
is shown verbatim as plain text; hidden posts stay visible here only.

<a id="adr012-112-ct32hide"></a>

### CT32.hide

Decisions on an **open** report (a non-open report is 409):

- **hide, post target:** read the selected report's target, lock the post
  `FOR UPDATE`, then lock all open reports on that post in one `ORDER BY id FOR UPDATE`
  statement and re-check that the selected report is still open; set
  `is_hidden = true` (already hidden is allowed); mark **every** locked open report
  `resolved`; one `report_post_hidden` audit row per resolved report.
- **hide, Lesson target:** read the Lesson's Course through §3.1, call
  `hideLessonAsAdministrator` first (Course root lock, §10.2), then lock all open
  reports on that Lesson in one `ORDER BY id FOR UPDATE` statement, re-check the
  selected report, mark them `resolved` through `resolveLessonReports`,
  and write one `report_lesson_hidden` row per resolved report.
- **dismiss:** lock only the selected report `FOR UPDATE`, re-check it is open, set
  `dismissed`; one `report_dismissed` row. A dismissal racing a hide of the same
  target waits on that report row and then sees it resolved (409).

All within §7.2's single transaction; status is re-read under lock. Hidden content is
not deleted. There is no unhide of posts in Final; a hidden Lesson may be republished
by its owner (§10.2). Existing notifications stay; they never contain post text.

<a id="adr012-113-ct32rest"></a>

### CT32.rest

| Operation | Result |
| --- | --- |
| `GET /api/admin/content-reports?status=&page=&size=` | `B7ModerationReportPage` |
| `PUT /api/admin/content-reports/{reportId}/decision` `{decision: "hide" \| "dismiss"}` | `B7ModerationDecision` |

Administrator only; 400/401/403/404 (missing report)/409 (not open)/415/500.
Bindings: existing `AdminContentReportController`, `ContentModerationService`.

<a id="adr012-errors-precedence-and-representation"></a>

## Errors, precedence and representation

Original record: [ADR012 §12 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L846-L859).

CT18.minimum's ProblemDetail envelope, safe English details and
`Cache-Control: no-store` apply; no new status, exception class or error file. 409
uses the existing `BusinessRuleException` (400/409 only); 403 uses
`AccessDeniedException`; 404 uses `ResourceNotFoundException`. For every Batch 7
operation the first failing stage decides: (1) 401 authentication; (2) 415 request
media type and 400 malformed path or query values; (3) 403 role, then CT03 Lesson
admission or resource lookup (404 concealed or missing); (4) 400 body shape and
field rules; (5) 409 lifecycle or protection rules under lock; (6) 500 provider,
integrity, clock or transaction failure with rollback. Under-lock exceptions at stage 5 (§10.1) are the existing actor-role/status 403,
then the originating-session 401 of `CT12-SESSION-2026-12-02-r1`, before lifecycle
or protection decisions. Transaction acquisition follows decidable syntax and
role admission. Moderation's non-locking report admission and deferred body
validation precede mutation acquisition; that lookup may require its own read
transaction, and its provider failure cannot be deferred past the lookup.
Read-only REPEATABLE READ list operations reject an incompatible existing caller
transaction rather than silently inherit its isolation or write mode.

<a id="adr012-ct13-reporting"></a>

## CT13 reporting

Original record: [ADR012 §13 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L860-L919).

<a id="adr012-131-ct13metrics-ld-12e-both-bases"></a>

### CT13.metrics (LD-12(e): both bases)

US-17 needs both quiz outcomes (DG U13) and mastery (U14). Per Course, for **all**
Courses (hidden and published), at read time, with **joined learners** = Enrollments
whose status is `active` or `completed`:

| Metric | Definition |
| --- | --- |
| `activeEnrollments`, `completedEnrollments`, `leftEnrollments` | Counts of stored Enrollment statuses |
| `joinedLearners` | `activeEnrollments + completedEnrollments` |
| `completedLearners` | Joined learners whose CT22.progress `isComplete` would be true, computed with the same formula for hidden and published Courses (R = currently published Lessons; a zero-Lesson Course completes nobody). For a hidden Course this is a reporting-only extension of ADR006 §3, which defines learner-facing progress for published Courses |
| `completionRatePercent` | `floor(100 × completedLearners / joinedLearners)`; null when `joinedLearners = 0` |
| `scoredLearnerQuizPairs` | Number of (joined learner, Quiz) pairs with a submitted attempt, over all `practice` and `test` Quizzes of the Course whether currently published or hidden (diagnostics measure prior knowledge and are excluded) |
| `averageQuizScore` | Exact mean of `score_percentage` of each pair's **latest** submitted attempt by ADR005 §6.1's tuple, rounded half-up to two fraction digits; null when no pair |
| `masteryDistribution` | Per Course skill (CT07.reasons name order): counts of joined learners in `Unknown` (no row or explicit Unknown), `Learning`, `Mastered`, `Weak` |

Left learners are excluded from every rate. Metrics are descriptive snapshots: no
history, trend, threshold, cross-Course aggregate or adaptive decision uses them.

<a id="adr012-132-ct13reads"></a>

### CT13.reads

Admin's existing `PlatformMetricsService` requires an active `admin` through
CT01.identity and composes, in **one** read-only REPEATABLE READ transaction, these
actorless owning-module reads (only caller: `PlatformMetricsService`):

```java
// Course — existing EnrollmentService.java
public PageResponse<CourseEnrollmentMetrics> readEnrollmentMetrics(int page, int size);
public Optional<CourseEnrollmentMetrics> readEnrollmentMetrics(UUID courseId);
public record CourseEnrollmentMetrics(UUID courseId, String title, String publicationStatus,
        long activeEnrollments, long completedEnrollments, long leftEnrollments,
        long completedLearners, Set<UUID> joinedLearnerIds) {}
// Assessment — existing AttemptService.java
public QuizOutcome readQuizOutcome(UUID courseId, Set<UUID> learnerIds);
public record QuizOutcome(UUID courseId, long scoredLearnerQuizPairs, BigDecimal averageQuizScore) {}
// Adaptive — existing MasteryQueryService.java
public List<SkillMasteryCount> readMasteryDistribution(UUID courseId, Set<UUID> learnerIds);
public record SkillMasteryCount(UUID skillId, String skillName, long unknown, long learning,
        long mastered, long weak) {}
```

The Course page is ordered title `COLLATE "C"`, then `id`, with existing paging;
`joinedLearnerIds` never leaves the backend. Admin owns only orchestration and the
REST shape; it never reads another module's tables. Admin's existing
`ReportingQueryRepository` must not query Course, Assessment or Adaptive tables (no
such use is approved). Each owning module computes its own figures with set-based
queries over its own data.

<a id="adr012-133-ct13rest"></a>

### CT13.rest

| Operation | Result |
| --- | --- |
| `GET /api/admin/metrics/courses?page=&size=` | `B7CourseMetricsPage`: per-Course enrollment, completion and quiz figures |
| `GET /api/admin/metrics/courses/{courseId}` | `B7CourseMetricsDetail`: the same figures plus `masteryDistribution` |

Administrator only; 400/401/403/404/500; no-store. Bindings: existing
`AdminReportingController`, `ReportingResponses`, `PlatformMetricsService`.

<a id="adr012-module-boundaries"></a>

## Module boundaries

Original record: [ADR012 §14 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L920-L933).

Call directions added by this record: Admin → {Auth, Course, Interaction, Assessment,
Adaptive} public application methods; Interaction → {Course, Auth, Assessment}
public methods, plus compile-time use of the Course, Assessment and Adaptive event
types it subscribes to. Existing approved directions are unchanged, including the
mutual Assessment ↔ Adaptive calls (Assessment uses `SkillGraphService`, ADR005 §3.2;
Adaptive reads Assessment evidence and coverage, ADR011 §§4, 12), Assessment → Course,
Adaptive → Course and Course → Auth. No new cycle is introduced: Course, Assessment
and Adaptive reach Interaction only through §9's events, Interaction never calls
Admin, and nothing calls Admin. No repository, entity or table of another module is accessed. The new
methods are the bounded, allowlisted surface listed in §§3, 10, 11 and 13. No new
module, service, dependency, file, migration or architecture change is introduced.

<a id="adr012-compatibility-and-alternatives"></a>

## Compatibility and alternatives

Original record: [ADR012 §16 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L964-L980).

At ADR012’s original approval, no effective approval was amended or superseded
(the bounded CT11 destinations r1 amendment above now supersedes its field restriction).
The original compatibility check for the §21 corrections stated: ADR001's `instructorDisplayNames` scope is now respected rather than widened, ADR010 §10's writer lock order is joined by a compatible shared reader, ADR006 CT22.resume is enabled by the ceiling, and ADR011 §§4–5 are restated, not changed. CT11-READ-FIELDS r1 is completed
without change; CT03 U04 is consumed as approved; CT21 publication semantics, CT22
reconciliation and ADR005's lock order are reused; ADR010 grading and
ADR011's unit, single in-transaction subscriber and recommendation rules are unchanged
(§9.3 is the subscriber contract ADR011 §4 anticipated). ADR005's guard callback is
not reused for Administrator hiding; that path is a root-lock participant under ADR005
§13.3 (§10.2). Rejected: random notification
IDs with a new de-duplication table (migration without benefit); in-transaction
notification listeners (would make producers fail with notifications, violating every
CT26–CT29 criterion); an outbox or broker (new infrastructure, non-goal scale); a
separate quiz-result event (structure change, duplicate payload); notifying every
`continue` recommendation (noise); a Course `type`/`link` column (rejected by CT11 r1);
Admin SQL over other modules' tables (ADR001); Administrator publish/unhide powers
(overrides Instructor ownership without a takedown model).

<a id="adr012-retained-gates"></a>

## Retained gates

Original record: [ADR012 §17 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L981-L1000).

**Start prerequisites for consumers:** independent CODEOWNER and module review of
this record — Interaction and Admin @tihh647-ui, Course @TamiaoNguyen, Assessment
@minhtan29042006, Adaptive @thanhtran0311, Auth @duyduyit, Frontend @heizseung
(each together with the Leader CODEOWNER) — required CI, and protected integration
on `main`. Then the Leader's implementation-start confirmation (§1) applies within each
Issue's scope.

**Consumer gates at the 15 November 2026 baseline:** IN06/IN07/IN08/IN10/IN11/IN12/IN15/IN20/IN21, CO06 (admin slice),
CO12, CO16, AS09 (event), AS12 (unchanged), AS17, AD14 (event), AD16 (reporting),
FE13/FE20–FE23/FE28 implementation and tests; QA06 execution of [§15](verification-and-evaluation.md#adr012-acceptance-oracles--specified-not_run) (including B7-O14–O18, §21); runtime database
grants within the §19.2 ceiling, added per consumer as dated CT17-P6 matrix
revisions: the four deferred Interaction/Admin tables, `users` UPDATE (role,
account_status) for CT12.user (r2 denied both at that baseline), `courses`/`lessons`
UPDATE (publication_status) for Administrator hiding and the cross-module SELECTs
the reminder and CT13 reads need; operator-recorded reminder inputs (§3.5); pool
sizing for after-commit listeners (§8); the two integration suites of §19.3. LD-09 stays open; LD-02 is resolved (§19.4). No implementation,
deployment, migration execution or risk acceptance is implied.

IN11's implementation and runtime-column extension are recorded in PR #334 and
CT17-P6 r20; independent acceptance and protected integration remain separate gates.
All unaffected consumer and operational gates above are retained.

<a id="adr012-ld-02--notification-scope"></a>

## LD-02 — notification scope

Original record: [ADR012 §19.4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1103-L1111).

The approved architecture (§4.5, US-09) already lists new content, upcoming deadlines,
results and Q&A replies, and §§4–9 approve a contract for each. The technically correct
disposition is therefore **all architecture-listed triggers are Final contract scope**
(LD-02 option a); no scope-down is selected, because a scope-down would deviate from the
approved architecture and remains the Leader's prerogative. Requirement §4.5's minimum
(at least one trigger) is exceeded. Delivery order is a planning matter, not a contract.

<a id="adr012-event-delivery-and-reminder-configuration--confirmation"></a>

## Event delivery and reminder configuration — confirmation

Original record: [ADR012 §19.5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1112-L1119).

Delivery is **best effort, at most once** (§8): a crash between the producer commit and
the listener loses that notification; no retry exists, so retries cannot duplicate,
and derived IDs make an accidental re-delivery harmless. No document may describe
notifications as guaranteed. Reminder inputs stay operator values (§3.5); no number is
selected, because the window is an operational choice with no technical optimum.

<a id="adr012-in20-course-admission-refinement--28-november-2026"></a>

## IN20 Course admission refinement — 28 November 2026

Original record: [ADR012 §22 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1227-L1283).

**`CT12-COURSE-ADMISSION-2026-11-28-r1` — DELEGATED_APPROVED.** Authority:
Project Leader @chi-thanh-nguyen's explicit instruction **“CodeMastery — PR #312:
IN20 Full Implementation Completion, Bounded Upstream Remediation and Comprehensive
Final Self-Audit”** (28 November 2026, Asia/Ho_Chi_Minh) delegates investigation,
selection, documentation and implementation of the smallest necessary compatible
technical decisions, and upstream additions below approximately 30% of their Issue.
This is that delegated selection, not independent owner review or protected integration.

Section 12 requires a missing Course's 404 before body 400. The existing §10.2
mutation cannot be used for admission: it would hide a Course before validating the
body. Add exactly one public method in existing `CourseManagementService.java`:

```java
public void requireCourseForAdministration(UUID courseId);
```

Only caller: `AdminCourseService.requireCourseForHiding`. Both services require the
request's authenticated Administrator through CT01.identity. Course owns the plain
existence read and the missing 404; no entity, persistence handle or extra data crosses
the boundary. It acquires no row lock and makes no write. It participates in an existing
transaction, or performs a read-only snapshot when called alone. After successful
admission, the controller validates the body. The actual hide still starts Admin's
READ COMMITTED read-write unit, locks the root first and re-reads authoritative state.
A concurrent change or disappearance between admission and mutation is checked again;
admission is no promise of later mutation success.

Alternatives rejected: mutating to discover existence (invalid requests would write),
Admin persistence access (boundary violation), and parsing the body first (the known
400/404 precedence defect). This is one read-side responsibility within CO06.admin,
well below 30% of CO06's authoring, publication, structure and REST responsibilities.
It leaves `CT12-COURSE-2026-11-15-r2`, CT12.rest r1, §3.4, CT31, CT21, CT22 and
ADR005 §13.3 semantics effective. No general callback, new endpoint, publish/unhide
power, architecture change, migration or runtime privilege expansion is approved.

IN20 also uses the existing strict Jackson parsing pattern with duplicate detection
and trailing-token refusal; ordinary JSON escapes remain valid. Exact authenticated
GET-list and PUT-publication Security matchers leave stage-3 role checks to Admin.
The same exact operations bypass pre-security form decoding and receive no-store
headers on success and failure. These implement §§10.3/12 without changing them.
Test placement is recorded as `CT14-IN20-PLACEMENT-2026-11-28-r1` in the repository
structure record. Author-side tests do not constitute independent QA06 or owner review.

**Independent IN20 review, 28 November 2026.** Under the Project Leader's later
“PR #312: Comprehensive Independent Review” delegation, Codex independently
checked this admission/placement decision against incoming `3e914119` and the
effective contracts, retaining the exact scope and exclusions above. No additional
public seam, production capability, privilege or structural placement is selected.
The admission's sole production caller is now enforced at method level by an AST
regression, and real PostgreSQL contention proves the read succeeds while the
Course root is held elsewhere. The actual hide rechecks disappearance after
admission. Test-isolation/oracle findings and their self-verified fixes are recorded
in `docs/testing.md`; independent technical review of an incoming revision and
self-verification of this review's fixes do not confer human/CODEOWNER acceptance,
protected integration, whole QA06 acceptance or deployment authority.

<a id="adr012-in21-exact-report-lookup--29-november-2026"></a>

## IN21 exact report lookup — 29 November 2026

Original record: [ADR012 §23 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1284-L1311).

**`CT32-REPORT-LOOKUP-2026-11-29-r1` — DELEGATED_APPROVED.** The Project Leader's
“CodeMastery — PR #316: Comprehensive IN21 Completion, Bounded Upstream Remediation,
Contract Reconciliation and Final Self-Audit” §§3.2–3.3/5.1 explicitly delegates this
bounded contract supplement to Codex. §11.1's four methods omit the exact report
admission/dispatch read needed by §11.2. Paging mutable status partitions cannot
reliably locate an ID at READ COMMITTED. Supplement §11.1, without changing its
existing methods, with this Interaction-owned application binding:

```java
public Optional<ModerationTarget> findReportForModeration(UUID reportId);
public record ModerationTarget(UUID reportId, String status, String targetType,
        UUID postId, UUID lessonId) {}
```

Only Admin `ContentModerationService` consumes it after trusted active-Administrator
admission, repeated by Interaction. Exact primary-key read; empty for a missing
report; no row lock, write, queue scan or REST operation. REQUIRED joins the caller's
transaction, otherwise read-only READ COMMITTED. `targetType` is exactly
`discussion_post` (non-null `postId`, Lesson from the immutable post ancestry) or
`lesson` (null `postId`, report's Lesson); inconsistent target/ancestry fails safely.
No reason, reporter or persistence entity is exposed. Status is advisory: §11.2's
locked mutation revalidates it. Course context/hide still uses §§3.1/10.2, with the
Course root first; §7.2 atomicity, §12 precedence and §19.2 privileges are unchanged.
This supplements the lookup omission only; no independent review, personal Leader
approval, protected integration or runtime acceptance is asserted.

<a id="adr012-in08-implementation-decisions--29-november-2026"></a>

## IN08 implementation decisions — 29 November 2026

Original record: [ADR012 §24 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1312-L1334).

**Authority.** The Project Leader's explicit task, “CodeMastery — PR #323 Full-Scope
IN08 Implementation Completion, Bounded Upstream Remediation, Delegated Technical
Decisions and Post-Implementation Audit”, authorizes implementation, necessary
supporting files, upstream slices below approximately 30% of the owning Issue,
local verification, and publication on the existing PR. These are author-side
implementation decisions, not an independent review, approval of the author's
changes, protected integration, deployment, or operational risk acceptance.
Sections 3–5 and 21 remain effective; no contract is superseded.

| Decision | Evidence and selected implementation | Alternatives and scope |
| --- | --- | --- |
| IN08-D01: scheduling isolation | Spring Framework 7.0.9's default scheduler fallback can serialize unrelated jobs. Give the reminder and quiz-expiry tasks explicit, separately named Spring-managed `ThreadPoolTaskScheduler` executors, each with one thread. Each feature creates its executor and task only when enabled. Keep fixed-delay full passes and the framework-managed shutdown/cancellation lifecycle. | A shared single thread delays quiz expiry during a blocked reminder; a shared multi-thread pool does not reserve a worker for either feature. No arbitrary run budget, page skipping, production tuning value, or shared Clock is introduced. AS08 #159's annotation-only routing correction is below 5% of its lifecycle/assessment scope. |
| IN08-D02: single-statement fan-out | The IN07 adapter issued one INSERT per recipient despite §5's one-statement lock-duration description. Use one fixed-size `INSERT SELECT` over four bound PostgreSQL arrays, with `ORDER BY id` and `ON CONFLICT (id) DO NOTHING`. Preserve the service's first-wins duplicate collapse, exact inserted count, one timestamp per call, and caller-owned transaction. Flush pending JPA changes first, preserving the former adapter's explicit automatic flush. | A generated VALUES list grows SQL/parameter count with the audience; independent batches/commits break atomicity and admission lifetime. Bound arrays keep SQL length and parameter count constant without truncating the audience. This is an IN07 #182 persistence slice estimated at 10–15% of its complete create/read/paging/mark-read/REST scope, not an implementation of the whole Issue. No new grant is needed. |
| IN08-D03: context identity | Independently verify that the bound Lesson projection names the locked Assignment's Course and Lesson; reject a mismatched projection. V004's independent Course/Lesson FKs alone cannot enforce ancestry. | Merely checking publication could name a published foreign Course after a corrupt binding. Skip that candidate without exposing titles; retain unlocked Course/Lesson/membership snapshots and never take a Course-root lock. No new interface or schema. |
| IN08-D04: discovery isolation | §3 specifies READ COMMITTED for the actorless prerequisite reads outside an existing caller transaction. AS09's discovery annotation used REPEATABLE READ. Narrow only `findReminderCandidates` to read-only READ COMMITTED, leaving caller participation, keyset SQL, shared admission locks and every authoring/submission operation intact. | Weakening §3 is unnecessary. This is below 2% of AS09 #160's authoring, submission/storage, grading/event and REST scope. The candidate remains a separate read-write READ COMMITTED unit. |

Verification and the requirement-to-code/test matrix are recorded in the
[IN08 author verification ledger](../testing.md#in08-pr-323-author-verification--29-november-2026).
The admission oracle observes real PostgreSQL locks and independent committed reads;
the scheduling oracle blocks a reminder while quiz passes continue. These records
preserve QA06's broader independent acceptance ownership.

<a id="adr012-authority"></a>

## Authority

Original record: [ADR012 §19.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1011-L1023).

The Project Leader's later explicit instruction of 15 November 2026, **“CodeMastery —
Final Contract Resolution & Comprehensive Independent Re-Audit of PR #244 and #245”**,
expands this record's delegation to bounded technical decisions that earlier records
left for Leader selection, and authorizes corrections of verified findings in this PR.
It excludes merge, deployment, credential or privilege changes on any live system,
human review and residual-risk acceptance, and it does not permit silent amendment of
earlier effective Leader-reserved approvals. Every decision below is
**DELEGATED_APPROVED** under that instruction unless stated otherwise; none is personal
Leader approval. Corrections of findings from the adversarial re-audit are listed in
§20; earlier sections were edited in place only where §20 says so.

<a id="testing-in06-implementation-and-transaction-boundaries"></a>

## IN06 implementation and transaction boundaries

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L13653-L13679).

No new product/API/module contract was selected. Bounded implementation decisions
under the task delegation are recorded as `IN06-IMPLEMENTATION-2026-11-27-r1`:

- Preserve ADR012 §12 by reading strict UTF-8 JSON through a deferred supplier after
  CT03 and path-target admission. Reject duplicate fields and trailing values; for
  a usable body-supplied parent, conceal/admit that parent before other body field
  rules. Framework `@RequestBody Map` could not preserve those stages.
- Use database `LIMIT/OFFSET` with a long offset and a separate snapshot count for
  question/queue pages; JPA's integer first-result API cannot represent every valid
  CT18 page. SQL fixes both timestamp and UUID tie ordering.
- CT32 mutations use MANDATORY propagation and reject read-only/explicit non-READ-COMMITTED
  callers, so Interaction cannot commit before Admin's required hide/audit transaction.
  Locked entities are refreshed to prevent pre-lock JPA identity-map state from reopening
  a terminal report. Course-root/lesson hiding and audit rows are IN21's caller obligations.
- Extend the existing BusinessRuleException with an optional code-owned field identifier
  for CT18 errors (`parentPostId`, `content`, `reason`); legacy constructors and response
  behavior remain unchanged. No new exception file/status, diagnostic disclosure or
  rejected value is introduced.
- `CT14-IN06-COMPLETION-PLACEMENT-2026-11-27-r1`: add
  `modules/interaction/application/service/DiscussionServiceTest.java`, extend the
  existing `CourseServiceTest` and `InteractionReportIntakeIntegrationTest` for focused
  provider/Q&A/CT32/PostgreSQL cases. The latter reuses the original PR's committed
  fixtures, real filter chain and shared AbstractIntegrationTest lifecycle. Existing
  InteractionAdminIntegrationTest remains intact and is rerun for audit transaction
  compatibility. This additive placement avoids restructuring existing suites.
- CT17-P6 r17 ships only the ADR012 §19.2 discussion/report ceiling rows with script,
  matrix-contract, containment and real-backend consumer probes; no deployed grant.

<a id="adr001-17-batch-7-interaction-and-administration-boundaries--15-november-2026"></a>

## Batch 7 interaction and administration boundaries — 15 November 2026

Original record: [ADR001 §17](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L961-L976).

[ADR012](interaction-and-administration.md) records the delegated Batch 7
decisions. Course, Assessment and Adaptive reach Interaction only through the
approved events (`ContentPublishedEvent`, `AssignmentGradedEvent`,
`QuizSubmittedEvent`, `RecommendationCreatedEvent`), each consumed by Interaction's
`NotificationEventListener` **after commit** in its own transaction, so a
notification can neither roll back nor outlive its producer's unit. ADR011's single
in-transaction subscriber of `QuizSubmittedEvent` is unchanged; the after-commit
Interaction subscriber is the separate contract §16 above anticipated. Interaction
calls bounded Course, Auth and Assessment reads (titles and publication state,
joined learners, author names, reminder candidates); Admin calls Auth, Course,
Interaction, Assessment and Adaptive public methods and writes its audit row in the
same transaction as the audited action. Nothing calls Admin, no module reads another
module's tables, and Admin/Reporting owns no adaptive decision. Review, integration,
runtime grants and implementation remain gates.

<a id="notification-field-authority"></a>

## Notification fields — `CT11.read` (field set only) — CT11-READ-FIELDS-2026-11-08-r1 — DELEGATED_PARTIALLY_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Predecessor decision (8 November 2026).** CT11 destinations r1 supersedes only
this record’s no-source/no-link field restriction; its historical partial approval
and alternatives remain attributable. The original decision kept the V006 baseline: message, read state and creation time (with the identifier that CT11.read selects). No `type` and no `link`/source field are added, and no migration is required. Messages are plain text written by the creating module through CT11.create and name the course or lesson in words where useful. The frontend renders them as plain text and never infers a type or link from the text.

**Effect on DESIGN r6 S15.** Final notification rows are message-only with one neutral glyph and the unread indicator; the per-type tint circles and source links stay Preview.

**Alternatives considered.** A `type` enum column (rejected now: migration for presentation only); `type` plus a stored internal link (rejected now: migration and an open-redirect validation surface); deriving the type in the UI from the text (rejected: fragile, invented semantics). Either column may be proposed later as a CT11 amendment with its migration.

**Still pending in CT11.** List, paging and mark-read operations (rest of CT11.read), CT11.create and CT11.reminders. **Owners for review.** Interaction, frontend lane, Leader. **Unlocks.** FE28 presentation; IN07 representation.

This field-set-only decision preserves its 8 November status and pending list. ADR012 later supplies CT11.create/read/reminders without adding type/link columns or retroactively changing that earlier disposition.

<a id="batch7-r2-authority"></a>

## Batch 7 r2 amendment authority

Original record: [bounded authority](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1154-L1168).

The Project Leader's explicit instruction of 15 November 2026, **“CodeMastery —
Independent Review Findings Verification & Direct Remediation on Existing PR
#244/#245”**, provided a separate read-only technical review of this PR at
`3ef9bc09ff4c2c3bc2a97a0124c113852ffbf460` (findings R01–R05 here, R06 and E01–E02 in
ADR013) and authorized verification, bounded technical decisions, contract amendments
and oracle corrections on this PR. It excludes overriding Leader-reserved decisions,
weakening the approved architecture, accepting residual risk and bypassing review.
Each finding was treated as a falsifiable claim and re-derived from the sources
(V001/V006, ADR001 §11, ADR006 CT22.resume, ADR010 §10, ADR011 §§4–5, the CT17-P6
matrix, PostgreSQL row-lock conflict rules and Spring's event dispatch). This is
delegated technical approval, not personal Leader approval, a GitHub or CODEOWNER
review, or a test result.


<a id="batch7-prerequisite-transaction-rule"></a>

## Shared prerequisite transaction rule

ADR012 §3 approves only the smallest prerequisite slice each checkpoint needs. No existing approved method changes. Callers are allowlisted, and tests must prove each allowlist. All prerequisite methods are read-only unless stated, participate in the caller's transaction when one is active and otherwise run read-only at READ COMMITTED. Assignment notification-state admission retains its separately specified read-write transaction and first row lock; the rule does not override it.

## Related records

[Current guides](../deployment.md) · [Decision index](README.md)

### Typed activity and complete assessment producers — CT11-ACTIVITY-2026-12-03-r1

Authorized by the Leader's PR #340 completion instruction of 3 December 2026,
including the necessary contract additions; independent review and protected
integration remain pending. It extends CT11 destinations r1 with Quiz/Assignment
publication and Instructor grading-task notifications. Existing CT11 creation,
mark-read, isolation, idempotence, visibility, failure-isolation and privacy rules
remain effective.

- **Type.** Optional `type`: `CONTENT`, `DEADLINE`, `RESULT`, `REPLY`,
  `RECOMMENDATION` or `GRADING`, supplied explicitly by producers. Legacy rows keep
  no type and are never parsed or backfilled. V013 adds nullable
  `notification_type` and checks type/destination pairs. `QUIZ` and `GRADING`
  destinations use the Quiz and Assignment as `resourceId` and open the learner
  quiz introduction and `/teach/grading?courseId=&assignmentId=` respectively.
- **Activity read.** `GET /api/me/notifications/activity?page=&size=` returns the
  CT18 page of the caller's own **unread** `CONTENT`, `DEADLINE`, `RESULT`, `REPLY`
  and `GRADING` rows, newest `createdAt` then `id` first, in one read-only
  REPEATABLE READ snapshot. `RECOMMENDATION` and untyped rows are omitted. Unknown
  or duplicate query keys are invalid. No read mutation, cache, polling or target
  lookup.
- **Producers.** Assessment publishes `AssessmentActivityEvent` (event UUID, kind,
  Course and resource UUIDs) inside the successful write transaction for actual
  hidden→published Quiz/Assignment transitions and for Submission creation or
  replacement; idempotent publication or rollback creates nothing. Interaction
  consumes it AFTER_COMMIT in REQUIRES_NEW, logs only identifiers and the exception
  class on failure and never fails the producer. IDs derive from event and
  recipient, so redelivery is harmless. Publication notices go to current joined
  Learners of the still-published Course with a visible resource and bound Lesson;
  submission notices go only to the current owning Instructor. They are historical
  task updates; current pending counts are separate.
- **Allowlists.** Only `NotificationEventListener` may call
  `QuizService.readPublishedQuizTitle` (title of a published same-Course Quiz) and
  `CourseCatalogueService.readNotificationInstructor` (scalar current owner).
  Assignment admission keeps `lockNotificationState` as the first row lock. No
  Course-root lock, event store, retry queue or delivery guarantee is added.
- **Teaching questions.** `GET /api/me/teaching/questions` counts visible root
  questions by someone other than the current Instructor with no visible reply from
  that Instructor, using a scalar Course/Chapter/Lesson ownership join approved only
  for this read. Hidden posts and replies do not count.

The subscriptions keep READ COMMITTED statement-snapshot admission, not a
linearizable permission fence; target APIs reauthorize independently.

### Existing-resource Up next — CT16-UP-NEXT-RESOURCES-2026-12-03-r1

Interaction's slice of the [existing-resource Up next contract](frontend.md#existing-resource-up-next--ct16-up-next-resources-2026-12-03-r1):
the Learner-only `GET /api/me/up-next/replies` returns visible replies by someone
else to the current Learner's own visible root question in a published Lesson and
Course, with current active or completed membership, newest first. The body is
plain text and the action opens the Lesson discussion. Notification state does not
affect admission and no write occurs.


### Notification inbox presentation — CT11-PRESENTATION-2026-12-06-r1

**DELEGATED_APPROVED** under the Leader's explicit PR #344 F–J continuation of
6 December 2026. [DESIGN D18-5](../../DESIGN.md#design-decisions-of-r18-6-december-2026)
selects category icons/labels from existing authoritative `type`, normal-weight
plain messages, explicit read-state text (refined by r2 below) and separate contextual destination/read
actions. It supersedes only the earlier neutral-bell, bold-unread and whole-message
link presentation. Destinations still come exclusively from the decoded descriptor,
CT16 route registry and current role; no body parsing, extra target requests, API,
persistence, recipient, producer, read-state or security-policy change is authorized.
All/Unread filters, day grouping, paging, counters, cancellation/session ownership
and explicit Mark as read / Mark all as read remain. Navigation never acknowledges
read. Legacy/unreachable rows stay readable without invented destinations. Preview
uses its own explicit fixture kind for categories and creates no production links.
Independent review, protected integration and release remain separate.

**CT11-PRESENTATION-2026-12-09-r2 — DELEGATED_APPROVED.** The Leader's
explicit PR #359 F16–F26 delegation narrowly refines r1 acknowledgement
presentation through [DESIGN D25-4](../../DESIGN.md#design-decisions-of-r25-9-december-2026):
unread has a visible solid dot and category emphasis; read has neither the dot
nor a redundant caption. Explicit Read/Unread text remains programmatically
available. Presence/absence survives forced colours; hidden text is not the
visible cue. This bounded acknowledgement-state exception changes no
authorization, error, mastery or other domain-state disclosure. All r1
metadata, message, destination, recipient, read/write, grouping/filter/paging,
session and protected-acceptance constraints remain.
