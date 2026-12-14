# Assessment decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Quiz, Assignment and profile/read contracts retain their separate revisions. Evidence/event execution and Adaptive orchestration are owned by adaptive-learning.md; storage primitives and binary/multipart server rules by runtime-and-storage.md; acceptance oracles by verification-and-evaluation.md.

Codex authored the Batch 3 decision documentation; Claude Code (Anthropic)
analysed the sources and authored the Batch 5 record. These were development/
documentation assistance; no AI runtime was added.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [ADR007 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 11 topic slices; unrelated decisions stay with their owning domain |
| [ADR010 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 5 topic slices; unrelated decisions stay with their owning domain |
| [ADR012 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR013 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr007-1-authority-baseline-and-provenance"></a>

## Quiz authority and revision map

| Record | Authority and scope |
| --- | --- |
| [1. Authority, baseline and provenance](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L3-L67) | DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED, 9 November 2026; CP-019–CP-028 only. |

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 9 November 2026
(Asia/Ho_Chi_Minh). Project Leader @chi-thanh-nguyen explicitly delegated technical
selection and approval to Codex in **“CodeMastery — Batch 3 | Complete Contract
Approval, Dependency Reconciliation & GitHub Synchronization”**. That instruction
covers all eligible verified Batch 3 checkpoints and strictly necessary compatible
prerequisite slices. It explicitly excludes implementation, architecture replacement,
residual-risk acceptance, deployment, protection bypass and merge. It also reserves
amendments to earlier effective approvals to the Leader. No such amendment is needed.
This is delegated technical approval, not personal Leader or module-owner review.
Independent review, required CI and protected integration remain outstanding.

Planning sources under `~/codemastery-backlog-publication/contract-checkpoint-batching/`:
`run-20261108-135024/BATCH-03.md`, `APPROVAL-CHECKPOINT-REGISTER.md`, and
`verification-20261108-151823/APPROVAL-ROADMAP.md`, `DEPENDENCY-TRACEABILITY.md`,
`registers/revised-plan.json`, `registers/cr-index-to-register.csv`. These identify
the existing corrected eight-batch roadmap, not technical approvals. Historical
**CR-3 is not Batch 3**. CP-001 is ADR004 governance; CP-002–010 are ADR005;
CP-011–018 are ADR006; **only CP-019–028 belong to Batch 3**. Nothing is rebucketed.
The original/revised register agrees on these ten members; corrected conditional
HC-U20 edges are resolved by ADR004, not new upstream approvals.

### Inventory, dependency order and dispositions

All rows are **DELEGATED_APPROVED**, with only the named scopes. Each remaining
decision described in the register is resolved by its normative section below.
Approve the additional prerequisites in §3 first, then the following order.

| CP | Checkpoint / Issue | Decision revision | Normative section | Satisfied prerequisites |
| --- | --- | --- | --- | --- |
| CP-019 | CT23.questions / [#44](https://github.com/chi-thanh-nguyen/codemastery/issues/44) | CT23-QUESTIONS-2026-11-09-r1 | §4 | CT40.skill-tag r1; CT03 ownership; §3 guard |
| CP-020 | CT23.composition / #44 | CT23-COMPOSITION-2026-11-09-r1 | §5 | CP-019; no adaptive difficulty consumed |
| CP-021 | CT23.publication / #44 | CT23-PUBLICATION-2026-11-09-r1 | §6 | CP-020; CT03 r1 |
| CP-022 | CT23.bindings / #44 | CT23-BINDINGS-2026-11-09-r1 | §7 | CP-021; CT40.coverage r1; no Lesson binding |
| CP-023 | CT04.start / [#45](https://github.com/chi-thanh-nguyen/codemastery/issues/45) | CT04-START-2026-11-09-r1 | §8 | CP-020/021; §3 learner guard |
| CP-024 | CT04.submission / #45 | CT04-SUBMISSION-2026-11-09-r1 | §9 | CP-023; existing AS04 valid-input baseline |
| CP-025 | CT04.expiry / #45 | CT04-EXPIRY-2026-11-09-r1 | §10 | CP-024; §3 expiry guard/configuration |
| CP-026 | CT04.results / #45 | CT04-RESULTS-2026-11-09-r1 | §11 | CP-024; CT03/CT01 |
| CP-027 | CT08.evidence / [#49](https://github.com/chi-thanh-nguyen/codemastery/issues/49) | CT08-EVIDENCE-2026-11-09-r1 | §12 | CP-024; CT40.skill-tag r1 (skill IDs carried) |
| CP-028 | CT04.bindings / #45 | CT04-BINDINGS-2026-11-09-r1 | §13 | CP-025/026; CT18.minimum |

CP-019→020→021→022, CP-020/021→023→024, CP-024→025/026/027 and
CP-025/026→028 are the verified HARD edges; CP-003→019 and CP-004→022
come from Batch 1. CP-002→022 is inapplicable: Quiz has Course only, no Lesson FK.
CP-003→027 applies and is satisfied. CT07.difficulty and CT39.binding are
informational here; neither is silently approved. Evidence is approved after
submission and before any future execution consumer. No Batch 2 member is repeated.

<a id="adr007-32-ct38featurequiz-expiry"></a>

## CT38.feature.quiz-expiry

Original record: [3.2 CT38.feature.quiz-expiry](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L119-L146).

**CT38-QUIZ-EXPIRY-2026-11-09-r1; DELEGATED_APPROVED**, [CT38 #21](https://github.com/chi-thanh-nguyen/codemastery/issues/21).
Strictly needed by CP-025; CT38.core supplies no quiz scheduling inputs. Approve
only backend host/container inputs, bound in existing `common/config/AppConfig.java`
and `application.yml`, consumed by the existing Assessment scheduler:

| Environment input | Spring property | Validation |
| --- | --- | --- |
| APP_QUIZ_AUTO_SUBMIT_ENABLED | app.quiz.auto-submit.enabled | Required explicit boolean |
| APP_QUIZ_AUTO_SUBMIT_DELAY_MS | app.quiz.auto-submit.delay-ms | Required integer 1..2147483647 milliseconds |
| APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE | app.quiz.auto-submit.batch-size | Required integer 1..2147483647 |

No production values/defaults are selected. Missing/invalid values fail startup
when this feature configuration is implemented, including an explicitly disabled
scheduler; tests provide explicit case values. Disabled suppresses the scheduler
only, never authorizes late saves/submissions. A deployed timed-quiz capability
requires an enabled qualified scheduler; disabling is no accepted production mode
for that capability. Fixed-delay runs do not overlap in one process; database
locking handles multiple instances. Batch size bounds each discovery query, not
quiz length, attempts per learner, retries or a deadline grace period. Secrets,
frontend VITE variables, CT02, storage and other CT38.feature slices are excluded.
No deployment values are approved by the integer representation bounds above.
Tests supply explicitly named case values; production enablement requires an
operator-recorded choice and qualification. Numeric deployment tuning and timely-finalization qualification remain operator
acceptance, not invented constants or new Leader-reserved architecture choices.
This specification task does not edit runtime configuration or .env.example.

<a id="adr007-4-ct23questions"></a>

## CT23.questions

Original record: [4. CT23.questions](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L147-L180).

Assessment owns questions. Reuse V004 kinds/difficulties, nonblank prompt/options,
ordered options and parallel correctOptions boolean mask; true_false uses exactly
`["True","False"]`; single_choice/true_false has one true key, multiple_choice at
least one. Predict-output uses choice text, never code execution. Unknown/null/
duplicate JSON members or wrong types are 400. No string trimming, new length cap,
new kind, numeric skill threshold or random question selection is introduced.

Every operation authenticates current Instructor and consumes
`CourseAccessService.requireCourseOwnership(courseId)`. Tagging/create/retag uses
unchanged `SkillGraphService.requireSkillInCourse(courseId,skillId)`. Question has
no Course/owner column; for reads/updates/deletes, Assessment restricts queries to
Adaptive's complete `readSkillIds(courseId)` projection, never imports its repository
or resolves a foreign question and reveals its Course. Foreign/missing question or
skill is safe 404 after Course admission. Administrator has no Instructor inheritance.

Create returns a new Question UUID. PUT fully replaces an **unused** definition at
the same ID. Used means referenced by **any AttemptAnswer**, active or submitted:
all definition fields including skill association then become immutable. Used PUT
returns 409 even for a replacement request; explicitly POST a new Question and
replace quiz membership where §5 permits. Do not create hidden replacement IDs as
a side effect of PUT. DELETE permits only questions referenced by neither
QuizQuestion nor AttemptAnswer; otherwise 409. All create/update/delete operations
use ADR005's Instructor Course guard, including reference checks. No retention,
hard-delete of history, revision table, copy engine or cascade is introduced.
Owner reads include answer keys; learner endpoints never expose bank/key fields.

Coverage remains exactly ADR005 §3.3: every valid Question, used or unused, one
count per distinct ID, no publication/difficulty filtering or executable-quiz
promise. Blank/malformed stored masks are integrity failure, not omitted coverage.
Changing/removing an unused Question serializes against enablement; it may affect
fresh effective readiness, never rewrite stored settings/history/mastery.

<a id="adr007-5-ct23composition"></a>

## CT23.composition

Original record: [5. CT23.composition](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L181-L203).

A Quiz belongs to one existing Course; title is nonblank, kind is exactly
`diagnostic|practice|test`, timeLimitSeconds is a positive int. Create hidden, with
an explicit ordered nonduplicate list of Question UUIDs (empty draft allowed).
Membership is the complete supplied list in that order; persist positions 1..N.
Validate each Question belongs to this Course through §4 and valid definitions.
No count cap, randomization, adaptive selection, weights or new persistence field.
Fixed manually composed practice is distinct from CT07/AS07 adaptive difficulty.
Diagnostic authoring is permitted; placement/init/exposure remains CT25 (§8).

PUT completely replaces title/kind/time limit/membership only while Quiz is hidden
and has **no Attempt**, including active attempts. The existence probe and write
run inside the same Course root as start, eliminating check/start races. Any Attempt
freezes these fields and membership permanently; publish/hide remains available.
Return 409 for a published or used Quiz edit. This preserves kind/time/membership
for immutable history without schema snapshots; author a new hidden Quiz when
another version is needed. DELETE only hidden, never-attempted Quizzes, removing
only their own membership rows in the same transaction; otherwise 409. No attempt
limit is introduced. Reject unrepresentable list positions or attempt numbers as
409, not integer wrap. Atomic membership replacement observes the existing
deferrable position uniqueness; no migration change.

<a id="adr007-6-ct23publication"></a>

## CT23.publication

Original record: [6. CT23.publication](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L204-L223).

PUT publication uses the existing closed `PublicationWrite` request:
`{"publicationStatus":"published"}` or `{"publicationStatus":"hidden"}`.
The adapter maps `publicationStatus="published"` to `published=true` and
`publicationStatus="hidden"` to `published=false` for the existing module-local
`QuizService.publish(UUID courseId, UUID quizId, boolean published)` parameter.
Quiz response DTOs retain their existing `published` boolean field. This remains
an idempotent expected-current command under the Instructor root (no ETag rule
is inherited from settings).
Publishing requires nonempty, valid, same-Course membership and positive time limit;
invalid stored definitions are 500; a valid empty draft is 409. It need not cover
every skill or satisfy n; bank readiness is not quiz publication. A hidden Course
can contain a published Quiz, still invisible to Learners. Hiding stops new starts
and learner reads/saves/submissions, but does not cancel or delete existing attempts;
§10 finalization still applies. Republish revalidates. No notification is emitted
by this contract (CT28/CT11 remain separate). A used Quiz cannot change definition
by hiding it first. Current Learner access additionally requires published Course,
ACTIVE/COMPLETED self membership and published Quiz. No mastery gap hard-block.

<a id="adr007-7-ct23bindings-and-authoring-api"></a>

## CT23.bindings and authoring API

Original record: [7. CT23.bindings and authoring API](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L224-L266).

[OpenAPI](../api/openapi.yaml) owns the REST representations. ADR007's
`APPROVED_NOT_IMPLEMENTED` label records the 9 November 2026 approval-time state.
The current [QuestionBankController](../../backend/src/main/java/com/codemastery/modules/assessment/api/controller/QuestionBankController.java)
and [QuizController](../../backend/src/main/java/com/codemastery/modules/assessment/api/controller/QuizController.java)
bind these authoring and listing operations; implementation is not independent acceptance.
Authoring routes are Instructor-only; learner lists
are separately protected. Query page/size uses existing 0/20 defaults and 1..100
size bounds, PageResponse fields and canonical UUID rendering. Questions sort by
UUID ascending; quizzes sort title COLLATE C then UUID. All filtering occurs before
count/pagination; one coherent REPEATABLE READ read-only snapshot includes scope,
rows and count. Quiz owner list/details contain question definitions/keys; learner
list contains only QuizSummary and never bank content/keys. No lesson association,
new REST user directory or AS16/AS17 reporting read is approved.

Use existing QuestionBankController/QuizController, QuestionRequest/QuestionResponse,
QuizRequest/QuizResponses. Nested DTOs/command/record types stay in these existing
files. Authoring service callables in existing application/service files are:

```java
// QuestionBankService: QuestionView is an immutable nested record
QuestionView create(UUID courseId, QuestionInput input);
QuestionView update(UUID courseId, UUID questionId, QuestionInput input);
QuestionView delete(UUID courseId, UUID questionId); // deleted representation
QuestionView read(UUID courseId, UUID questionId);
PageResponse<QuestionView> list(UUID courseId, int page, int size);
// QuizService: QuizView/QuizSummary/QuizInput are nested immutable types
QuizView create(UUID courseId, QuizInput input);
QuizView update(UUID courseId, UUID quizId, QuizInput input);
QuizView delete(UUID courseId, UUID quizId);
QuizView publish(UUID courseId, UUID quizId, boolean published);
QuizView readOwned(UUID courseId, UUID quizId);
PageResponse<QuizView> listOwned(UUID courseId, int page, int size);
PageResponse<QuizSummary> listForLearner(UUID courseId, int page, int size);
```

Input fields and output fields/types match OpenAPI exactly, deep-copied with closed
validation; no API DTO/entity crosses a module. These are module-local application
bindings, not new cross-module APIs. QuestionSelectionService for this slice uses
exact explicit IDs/order only; adaptive port/difficulty selection remains excluded.
Repositories are private to Assessment: scoped pages, atomic writes, Course-wide
Question reference/Quiz attempt existence checks, captured rows and lifecycle row
locks. An Assessment query may join Assessment tables; it may not join Course,
Skill or Auth tables to bypass public boundaries. Existing CT40 coverage and
AttemptService.hasSubmittedAttempts signatures/populations remain unchanged.

<a id="adr007-8-ct04start"></a>

## CT04.start

Original record: [8. CT04.start](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L267-L294).

Self Learner only: CT01 trusted UUID, unchanged CT03 Course access, published Quiz
within admitted Course. No instructor impersonation or body-supplied actor, time,
score, duration, difficulty or question IDs. Diagnostic start returns 409 until
CT25's separately approved diagnostic exposure/binding exists; that future binding
must reuse this captured lifecycle, not silently expose diagnostic initialization.
Normal fixed practice/test starts require no CT07 and do not promise adaptation.

POST start has no request body. Inside §3.1's Learner root, lock the Quiz and
inspect this learner/quiz's attempts. Return an existing unsubmitted, unexpired
attempt with 200; do not reset its timer or allocate another number. If an overdue
unsubmitted attempt exists, return 409 until the finalizer succeeds, never overlap
it. Otherwise allocate max committed attempt_number+1 (first=1) with 201; positive
int overflow is 409. No retake count/cooldown is invented. The root serializes
concurrent first starts; uniqueness is a backstop, not the race strategy.

Use server `java.time.Clock` injected locally into existing AttemptService (no
CT39 API or new production bean/file required; production uses UTC, tests use a
fixed mutable test clock in the existing test inventory). Obtain startedAt after
locks and eligibility, truncate to PostgreSQL microseconds; expiresAt = startedAt
plus this frozen Quiz's timeLimitSeconds. Positive expiry/representable Instant
required; persisted timing/score nullability remains V004. Capture every Question
ID and its QuizQuestion position into AttemptAnswer in one unit, with all-false
masks of matching length and is_correct null. §4/5 locks make definitions stable.
No attempt/partial membership survives capture failure. Return captured prompts,
options, selected masks and timestamps; never correctOptions/isCorrect/score.

<a id="adr007-9-ct04submission-and-saved-answers"></a>

## CT04.submission and saved answers

Original record: [9. CT04.submission and saved answers](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L295-L351).

PUT answers and POST submit accept the same full `{answers:[{questionId,
selectedOptions}]}` closed representation. Include exactly once **every captured
Question**; order of input rows is immaterial and is canonicalized to captured
position. Reject missing/extra/duplicate IDs, nulls/wrong types/lengths or multiple
true choices for single_choice/true_false as 400. All-false is an explicit unanswered
answer. Membership/keys never come from the request. A client that needs partial
editing retains other current masks and sends the complete set.

Every mutation locks root → Quiz → Attempt → captured answers, verifies self and
scope, then captures server now at microsecond precision. Admission is strictly
**now < expiresAt**; equality is expired. Evaluate time after lock acquisition, not
HTTP receipt or browser timer. Reject clock regression now < startedAt as safe
500 with rollback; no client clock/grace period. Save replaces all masks atomically,
returns the current active representation, and invokes no grading/event/mastery.
A terminal or overdue save is 409. Simultaneous saves use serialized last accepted
replacement; no optimistic revision or merging is promised. Clients sequence saves
and do not allow stale responses to replace newer UI state under CT16.

For manual submission before deadline, validate and store supplied masks, grade
**the entire captured nonempty set** against immutable keys using the existing
AS04 equal-weight exact-mask rule, persist each is_correct, score (HALF_UP, 2 decimals),
and submitted_at=now together in one transaction. A failure anywhere rolls back
selections, grading and terminal fields. No partial key match/percentage drives mastery.
A well-formed repeated submit on an already submitted self Attempt returns its
unchanged result with 200, ignoring replacement selections and producing no second
terminal transition or event. The request must still pass authentication, current
visibility and closed-shape validation. An overdue unsubmitted POST is 409 and
accepts no late masks; scheduler later grades the last committed saved masks.
Network/commit uncertainty requires GET before another deliberate action; no
automatic POST retry. Repeating start after a finished Attempt is a new retake.

Approve this **module-local typed binding**, not a change to AS04 mathematics, in
existing QuizGradingService.java:

```java
public Grade grade(List<GradingItem> items);
public record GradingItem(UUID questionId, List<Boolean> selectedOptions,
        List<Boolean> correctOptions) {}
public record GradedItem(UUID questionId, boolean correct) {}
public record Grade(BigDecimal scorePercentage, List<GradedItem> items) {}
```

Nested records defensively copy. AttemptService supplies valid unique, nonempty
items in captured order, validates matching masks/types first, and verifies the
Grade IDs/order/correctness/percentage against that input. Null/invalid internal
input or malformed provider output fails safe 500 before persistence; no invented
empty-quiz score or extension of AS04's accepted domain. Compatible doubles support
local orchestration; only actual AS04 execution proves integrated grading.
Submission does not call a dummy event consumer or claim Adaptive success. Actual
AS12 publication and its coupling to result persistence stay blocked by
CT08.execution/failure and CT22.atomic; exposing an integrated quiz flow remains
gated until those contracts and real participants are qualified. This local
transaction is not a decision that result persistence must precede or follow a
future mastery transaction; a compatible enclosing unit may include it later.

<a id="adr007-10-ct04expiry"></a>

## CT04.expiry

Original record: [10. CT04.expiry](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L352-L385).

Existing `AttemptAutoSubmitScheduler` discovers unsubmitted due attempts in
ascending (expires_at, attempt UUID text), using server UTC and §3.2's explicit
batch size. Page with that full key across each pass; a failed earliest candidate
must not starve later candidates. A fresh pass begins after the configured fixed
delay and rediscovers rolled-back overdue work; this is the specified recovery
path, not a hidden request retry count, in-memory timer or event-delivery guarantee.
Restart loses no deadline: discovery reads existing persisted expires_at. Multiple
workers may discover the same candidate; root/Attempt recheck makes it a no-op
once submitted. One transaction per candidate; no transaction spans discovery,
multiple Courses or the entire scheduler pass.

`AttemptService.finalizeExpired(UUID attemptId)` is an internal scheduler callable,
not an HTTP operation. Derive Course from Assessment-owned Attempt/Quiz, enter
§3.1 expiry guard, recheck ancestry/due/unsubmitted state, and grade **last committed
saved masks** using §9. If not due/already submitted, no-op. Set submitted_at to
**expires_at** (logical auto-submit boundary) even if worker runs later; use no new
observed/event timestamp column. Never accept late answer input. Initially all-false
masks therefore produce explicit incorrect answers, not absent evidence. Commit
all result/answers or none. Continue other candidates after rollback and log a safe
operational failure with internal correlation; never credentials/answers/keys.
Repeated failure leaves overdue state visible as such and requires operator repair;
no fake success, poison-row deletion, retry ledger or risk acceptance.

Save/manual/expiry races serialize on the same root/Attempt. A manual transaction
that obtains the locks and samples now before expiry may commit once; finalizer
then observes terminal state. If the finalizer wins, manual submit returns that
same stored result; a late manual writer cannot overwrite it. Hiding Course/Quiz,
leaving or locking the learner after start never prevents internal overdue cleanup.
Current learner result visibility still follows §11. Scheduler lag is not extra
answer time. Timely feedback, finite transaction duration, restart and multiple
worker behavior require real qualification; no latency SLA is fabricated.

<a id="adr007-11-ct04results"></a>

## CT04.results

Original record: [11. CT04.results](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L386-L411).

Learner GET active attempt includes only captured question IDs/positions/prompts/
options/selected masks and times. Derive display status from nullable submittedAt
and expiresAt versus server time: `active|overdue|submitted`; this is a DTO-only
label, **no persisted state enum**. Result GET before submission → 409, including
overdue pending finalization. GET is read-only and never finalizes or publishes.
Submitted result gives own exact selections, per-question correctness, score and
times; **answer keys remain withheld**. Correct/incorrect feedback satisfies US-05
without disclosing a reusable key through a result endpoint. A future key-release
policy needs its own approval. Owner Instructor result endpoint may read submitted
results of its Course, still without key fields in Result (owner bank holds keys).
No Instructor start/save/submit or Administrator implicit access.

All explicit Course routes perform CT03 admission before scoped Quiz/Attempt lookup;
wrong learner's Attempt is safe 404, never reveal owner. Learner reads require
current published Course/Quiz and self ACTIVE/COMPLETED membership, including for
historical results. LEFT/hidden states retain data but do not grant reads. Instructor
uses unchanged Course ownership and may read hidden Quiz history. Histories list
all own attempts including active/overdue and finished, with nullable score/time,
ordered attempt_number descending (unique within learner/quiz), paginated using
existing defaults/bounds. No foreign learner selector, public score read, aggregate
learning-outcome/AS16 reporting API or retention policy is added. Coherent
REPEATABLE READ read-only snapshot for admission, rows, answers and count;
Cache-Control no-store on all protected success/error responses.

<a id="adr007-13-ct04bindings-errors-and-compatibility"></a>

## CT04.bindings, errors and compatibility

Original record: [13. CT04.bindings, errors and compatibility](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L461-L507).

Use existing QuizAttemptController, SubmitAttemptRequest and AttemptResponses;
answer-save uses a nested request shape in SubmitAttemptRequest (no new file).
AttemptService's nested immutable input/output types mirror OpenAPI exactly:

```java
StartOutcome start(UUID courseId, UUID quizId); // attempt + created boolean
AttemptRead read(UUID courseId, UUID quizId, UUID attemptId); // active or submitted union
AttemptView saveAnswers(UUID courseId, UUID quizId, UUID attemptId, AnswersInput input);
AttemptResult submit(UUID courseId, UUID quizId, UUID attemptId, AnswersInput input);
AttemptResult readResult(UUID courseId, UUID quizId, UUID attemptId);
AttemptResult readOwnedResult(UUID courseId, UUID quizId, UUID attemptId);
PageResponse<AttemptSummary> history(UUID courseId, UUID quizId, int page, int size);
void finalizeExpired(UUID attemptId); // internal scheduler only
```

`AttemptRead` is a nested sealed interface permitting the nested immutable
`AttemptView` and `AttemptResult` records; these correspond to B3Attempt and
B3AttemptResult. StartOutcome contains `(AttemptView attempt, boolean created)`.
`AnswersInput` has the B3AnswersWrite fields; history uses B3AttemptSummary.
No domain enum or top-level type is added. Boundary representation names differ
from OpenAPI schema names only; fields, nullability and invariants are identical.
All actual mutation success follows commit. Same-Course writes use Course-root
then Quiz, Attempt, answers in position order; reference guards make used questions
and quizzes immutable. Repositories support scoped access, current Attempt lookup,
max attempt number, row locks, captured row order, transactional save/grade,
keyset due discovery and submitted existence. No new table/index is required by
approval; query/deadline performance on real data is an implementation gate.
No frontend type/client/controller implementation is changed by specification work.
Future delivery must synchronize them and preserve CT16 session generation, no
automatic mutation replay and no obsolete response restoring private state.

Preserve CT18.minimum: application/problem+json, safe English detail and no rejected
values. 401 invalid/locked current identity; 403 wrong role or CT03 published Course
membership/ownership denial; 404 missing/hidden/foreign scoped resources or another
learner's Attempt; 400 malformed UUID, closed JSON/input/page/mask; 409 valid request
in invalid lifecycle (used definition, empty publication, overdue/manual conflict,
active result, diagnostic exposure gate or representational exhaustion); 500
provider/data/clock/transaction/grading failure with rollback. Authentication and
role precede resource work; Course concealment/membership precedes descendants.
For admitted scoped requests, ordinary shape validation precedes lifecycle decisions.
No new status family, default retries or exception file. Reuse existing exceptions;
BusinessRuleException remains 400/409. Deleted representations use 200 JSON, avoiding
an extension of CT16's five approved 204 call sites. This does not inherit settings
ETag/If-Match, which remain exclusive to that earlier operation.

<a id="adr010-1-authority-baseline-and-provenance"></a>

## Protected-file and Assignment authority and revision map

| Record | Authority and scope |
| --- | --- |
| [1. Authority, baseline and provenance](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L3-L76) | DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED, 12 November 2026. Implementation-start permission is conditional on actual start prerequisites. |

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 12 November 2026
(Asia/Ho_Chi_Minh). Project Leader @chi-thanh-nguyen explicitly delegated technical
evaluation, selection and approval of all eligible Batch 5 and Batch 6 checkpoints,
and strictly necessary compatible prerequisite slices, to Claude Code in
**“CodeMastery — Batch 5 & Batch 6 Contract Approval, Two-PR Delivery & GitHub
Synchronization”**. The instruction excludes implementation, merge, protection
bypass, deployment, spending, resource grants and residual-risk acceptance, and
reserves amendments of effective approvals and Leader-reserved decisions to the
Leader. This record needs no such amendment. It is delegated technical approval,
not personal Leader approval, module-owner review or a GitHub approving review.
Independent review, required CI and protected integration of this record remain.

The same instruction gives the Leader's **implementation-start authorization**:
members responsible for the consuming Issues may begin eligible, properly scoped
work once the applicable contracts and actual start prerequisites are satisfied.
It does not change a contract, waive a gate, accept tests or authorize merge,
deployment or risk. Section 14 lists which start prerequisites remain.

Planning sources under `~/codemastery-backlog-publication/contract-checkpoint-batching/`:
`run-20261108-135024/BATCH-05.md` and `APPROVAL-CHECKPOINT-REGISTER.md`, corrected by
`verification-20261108-151823/APPROVAL-ROADMAP.md`, `DEPENDENCY-TRACEABILITY.md`,
`registers/dependency-traceability.csv` and `registers/revised-plan.json` (resolved
through its `local_ids`, not array order). No newer run exists. Historical **CR-3 is not Batch 5**. The verified membership is
**CP-037–CP-046, ten checkpoints, three Issues**; nothing is rebucketed. The
Leader register (`~/codemastery-handoffs/current/leader-decisions.md`) was read:
LD-07 is handled in §8, LD-09 remains an integration-route question.

### Inventory, dependency order and dispositions

All ten checkpoints are **DELEGATED_APPROVED** with exactly the scopes below.
Approve §3's prerequisites first, then the table order.

| CP | Checkpoint / Issue | Revision | Section | Satisfied prerequisites |
| --- | --- | --- | --- | --- |
| CP-037 | CT09.authorization / [#135](https://github.com/chi-thanh-nguyen/codemastery/issues/135) | `CT09-AUTHORIZATION-2026-11-12-r1` | §4 | CT01 r1, CT03 r1 predicates |
| CP-038 | CT09.lifecycle / #135 | `CT09-LIFECYCLE-2026-11-12-r1` | §5 | V002/V004 object-key columns |
| CP-039 | CT09.config / #135 | `CT09-CONFIG-2026-11-12-r1` | §6 | CT38.core; CP-033 informational |
| CP-040 | CT10.deadline / [#136](https://github.com/chi-thanh-nguyen/codemastery/issues/136) | `CT10-DEADLINE-2026-11-12-r1` | §8 | ADR008 §6 local clock seam |
| CP-041 | CT10.grading / #136 | `CT10-GRADING-2026-11-12-r1` | §9 | V004 grade/feedback constraints |
| CP-042 | CT09.interface / #135 | `CT09-INTERFACE-2026-11-12-r1` | §7 | CP-037 |
| CP-043 | CT10.replacement / #136 | `CT10-REPLACEMENT-2026-11-12-r1` | §10 | CP-040, CP-038 |
| CP-044 | CT09.rest / #135 | `CT09-REST-2026-11-12-r1` | §11 | CP-042, CP-038, CP-037 |
| CP-045 | CT10.rest / #136 | `CT10-REST-2026-11-12-r1` | §12 | CP-043, CP-041, CP-044; §3.1 |
| CP-046 | CT37.widget / [#152](https://github.com/chi-thanh-nguyen/codemastery/issues/152) | `CT37-WIDGET-2026-11-12-r1` | §13 | CP-044 |

These are the eleven verified relationships: ten HARD edges inside Batch 5 and
the INFORMATIONAL CP-033 → CP-039 edge. CP-033 r2 (ADR009) is effective; its
production values bind deployment, not these names. No Batch 1–4 checkpoint is a
HARD predecessor. CT27 (graded event) and CT11.reminders stay in Batch 7.

<a id="adr010-8-ct10deadline"></a>

## CT10.deadline

Original record: [8. CT10.deadline](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L330-L363).

`assignments.deadline_at` is an exclusive end instant. A submission or
replacement is admitted only if **now < deadline_at**; equality is late.
`now` comes from a `java.time.Clock` injected into `SubmissionService` (UTC in
production, fixed in tests), the same local seam ADR008 §6 left to CT10; no shared
clock bean. It is sampled **after** the Assignment row lock is acquired (§10) and
truncated to microseconds, and becomes `submitted_at`. Browser time, request
receipt time and upload duration do not count. After the file part has passed
shape validation and before storing, an unlocked pre-check rejects an already
late or graded submission with 409 so that no object is written; the locked check
is authoritative (§14 gives the precedence).

**Monotonic version token.** `submitted_at` is the submission's version: the
`submittedAt` a grade request carries (§9) must name exactly one stored file. A
replacement is therefore admitted only if the sampled, truncated `now` is
**strictly later** than the existing row's `submitted_at`. `now` equal to or
earlier than it is a non-advancing or regressing clock: safe 500 and rollback,
with the new object deleted as compensation. The server never adjusts, increments
or fabricates a time. Concurrent replacements serialize on §10's locks, so the
second one compares against the first one's committed value. Tests with a fixed
clock must advance it between replacements; a test that does not advance it must
observe the 500.

The owning Instructor may set any representable deadline, including a past one,
and may change it at any time. A change affects only later admissions; accepted
submissions remain valid. REST uses RFC 3339 instants; values with more than
microsecond precision are rejected (400) rather than rounded.

**LD-07 scope note.** This revision approves deadline *evaluation* only. It exposes
no deadline query to another module. Which contract owns the reminder query
(LD-07 options a/b) is decided with CT11.reminders in Batch 7, which must use
these semantics.

<a id="adr010-9-ct10grading"></a>

## CT10.grading

Original record: [9. CT10.grading](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L364-L395).

`grade_percentage` is a decimal from 0 to 100 inclusive with at most two fraction
digits; more precision, strings, NaN or out-of-range values are 400 (never
rounded). Feedback is required with every grade, contains a non-whitespace
character, is stored verbatim and is shown as plain text with line breaks preserved.
`graded_at` is the server instant sampled after locks and truncated to microseconds;
it must not precede `submitted_at` (clock regression → safe 500, rollback).

Grading writes grade, feedback and time together, as V004 requires. The owning
Instructor may **regrade**: a later save replaces all three, with a new time.
There is no ungrade and no grade history. Grading is allowed whether or not the
assignment is published or past its deadline. Each grade request carries the
`submittedAt` the Instructor reviewed; it is compared with the current value under
§10's locks at microsecond precision, and any difference is 409. Because §8 makes
every replacement strictly later, a grade never lands on a replacement file the
Instructor did not see. No separate version column is added.

**Opaque token on the wire.** `submittedAt` is serialized as an RFC 3339 UTC instant
carrying the stored microsecond value (Java `Instant` text, for example
`2026-11-20T09:15:02.123456Z`). Clients treat it as an **opaque string**: the grade
request echoes the exact string received in the Instructor's submission row,
never a value parsed into JavaScript `Date`, a number or any type with millisecond
precision and serialized again. Display formatting may parse a copy. The server
parses the echoed value and compares the instant exactly; a value with nonzero
digits below the microsecond is 400, any other different instant is 409.

A Learner sees grade, feedback and time only on their own graded submission.
Manual grading never publishes `QuizSubmittedEvent`, never calls Adaptive and
never changes mastery or progress. `AssignmentGradedEvent` and its notification
belong to CT27 (Batch 7); no event payload or publication timing is approved here.

<a id="adr010-10-ct10replacement"></a>

## CT10.replacement

Original record: [10. CT10.replacement](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L396-L411).

One current submission per learner and assignment (V004 unique constraint).
Before the deadline and while ungraded, `PUT` replaces the file: new key, new
`original_filename`, a strictly later `submitted_at` (§8), same row ID; the
superseded object is deleted after a confirmed commit (§5). After the deadline: 409. After grading: 409, even
before the deadline. No learner withdrawal or deletion exists.

Every submission, replacement, grading and assignment edit locks the Assignment
row `FOR UPDATE` first, then the Submission row, at READ COMMITTED, and re-reads
publication, deadline and grading state under those locks. This one lock order
serializes concurrent first submissions, replacement versus grading, and deadline
edits versus admission without the Course root guard: assignments do not affect
adaptive invariants, so ADR005/ADR007 guards are neither used nor widened. CT03
admission remains a snapshot, as ADR001 §12.4 allows. No automatic retry.

<a id="adr010-12-ct10rest"></a>

## CT10.rest

Original record: [12. CT10.rest](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L526-L561).

[OpenAPI](../api/openapi.yaml) owns the normative Batch 5 Assessment representations.
`APPROVED_NOT_IMPLEMENTED` describes the 12 November 2026 approval-time state.
The current [AssignmentController](../../backend/src/main/java/com/codemastery/modules/assessment/api/controller/AssignmentController.java),
[AssignmentService](../../backend/src/main/java/com/codemastery/modules/assessment/application/service/AssignmentService.java)
and [SubmissionService](../../backend/src/main/java/com/codemastery/modules/assessment/application/service/SubmissionService.java)
implement the operations below. Independent acceptance and operational qualification remain separate.
Paging uses the existing 0/20 defaults, 1..100 size bounds and `PageResponse`.

| Role | Operations |
| --- | --- |
| Owning Instructor | `POST /api/courses/{courseId}/assignments` (hidden, 201); `GET /owned-assignments` (page) and `/owned-assignments/{id}`; `PUT /owned-assignments/{id}` (full replacement); `PUT .../publication`; `GET .../submissions` (page); `GET .../submissions/{submissionId}/file`; `PUT .../submissions/{submissionId}/grade` |
| Self Learner | `GET /api/courses/{courseId}/assignments` (page) and `/assignments/{id}`; `PUT /assignments/{id}/submission` (multipart, 201 created or 200 replaced); `GET /assignments/{id}/submission/file` |

Assignment fields: title (trimmed, nonblank), instructions (nonblank, stored
verbatim, rendered under CT37.markdown), `deadlineAt`, optional `lessonId`.
Authoring uses CT03 `requireCourseOwnership`, or `requireLessonOwnership` when a
Lesson is referenced (ADR001 §12.6 U03), which proves the Lesson is in that Course;
Course is immutable. No assignment deletion.

Learner visibility: published Course, own ACTIVE/COMPLETED membership and, for a
lesson-bound assignment, a published Lesson (one CT03 gate, §4), plus a published
Assignment. Hidden or foreign assignments are 404. Leaving the Course ends current
access to the learner's own submission and grade, as for quiz results (ADR007 §11);
the records are retained. Learner lists are
ordered by `deadlineAt` then UUID; owner lists by title (`COLLATE "C"`) then UUID;
submission lists by `submittedAt` then UUID. Learner DTOs carry a derived
`open` flag (server now < deadline) and their own submission only; owner
submission rows carry `learnerDisplayName` from §3.1 (null when omitted) and never
an object key. Reads use one REPEATABLE READ read-only snapshot for admission,
rows and counts.

Bindings: existing `AssignmentController`, `AssignmentRequests`,
`AssignmentResponses`, `AssignmentService` (authoring, learner reads),
`SubmissionService` (submit, replace, download, list, grade), `AssignmentRepository`
with `AssignmentRepositoryImpl`, `AssignmentJpaRepository` and
`SubmissionJpaRepository` (private persistence for both tables). Nested immutable
records only; no new file, table, column or migration. All mutation success is
reported after commit.

<a id="adr012-33-ct10reminder-read--ld-07-option-a"></a>

## Assignment reminder discovery and locked admission

| Record | Authority and scope |
| --- | --- |
| [3.3 CT10.reminder-read — LD-07 option (a)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L155-L195) | CT10-REMINDER-READ-2026-11-15-r2: DELEGATED_APPROVED; complete authority and r1→r2 amendment scope in interaction-and-administration.md. |

**`CT10-REMINDER-READ-2026-11-15-r2` — DELEGATED_APPROVED** (r1 → r2, §21), [CT10 #136](https://github.com/chi-thanh-nguyen/codemastery/issues/136).
Assessment owns deadlines (ADR001 producer ownership; ADR010 §8 left this choice to
CT11.reminders). Add to existing
`modules/assessment/application/service/AssignmentService.java`:

```java
public List<ReminderCandidate> findReminderCandidates(Instant now, Instant windowEnd,
        ReminderCursor after, int limit);
public Optional<ReminderCandidate> lockNotificationState(UUID assignmentId);
public record ReminderCandidate(UUID assignmentId, UUID courseId, UUID lessonId,
        String assignmentTitle, Instant deadlineAt, Set<UUID> submittedLearnerIds) {}
public record ReminderCursor(Instant deadlineAt, UUID assignmentId) {}
```

**Discovery.** `findReminderCandidates` returns **published** Assignments with
`now < deadline_at <= windowEnd` (CT10.deadline's exclusive end: an Assignment whose
deadline equals `now` is already late), ordered by (`deadline_at`, `id`) ascending,
strictly after the nullable keyset cursor, at most `limit` rows (1..2147483647).
`submittedLearnerIds` holds every learner with a Submission row of any state.
`lessonId` is the Assignment's nullable bound Lesson. Course and Lesson publication are
not filtered here (§5 checks them). Its rows are an unlocked snapshot used **only** to
choose which Assignment IDs to process and to advance the cursor; no notification
recipient, title, Lesson or deadline may be taken from them.

**Admission read.** `lockNotificationState` requires an active read-write transaction
(`IllegalStateException` otherwise) and locks the Assignment row `FOR SHARE`, the
shared mode of ADR010 §10's lock: every submission, replacement, grading and
Assignment edit takes that row `FOR UPDATE` first, so they and this read serialize.
After the lock it re-reads, with new statements, the Assignment's current Course,
bound Lesson, title, deadline and the learners with a Submission row; it returns empty
when the Assignment does not exist or is not `published`. Until the caller's
transaction ends, no submission, replacement, grade, deadline, title, Lesson or
publication change of that Assignment can commit, and every such change committed
before the lock is visible. It takes no Submission, Course or Lesson lock, and each
caller must make it the first row lock of its transaction (§4.1); because ADR010's
writers also lock the Assignment first, this adds no lock cycle. Callers, exactly: `DeadlineReminderScheduler` (§5) and
`NotificationEventListener` for CT27 (§9.2). Both methods are actorless and have no
REST exposure.

<a id="adr013-193-ct23-practice-profiles-2026-11-15-r1--assessment-read"></a>

## Practice-quiz profile read

| Record | Authority and scope |
| --- | --- |
| [19.3 CT23-PRACTICE-PROFILES-2026-11-15-r1 — Assessment read](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L883-L906) | CT23-PRACTICE-PROFILES-2026-11-15-r1: DELEGATED_APPROVED under Leader E02 option (a) authorization; authority and consumer in adaptive-learning.md. |

**DELEGATED_APPROVED**, [CT23 #44](https://github.com/chi-thanh-nguyen/codemastery/issues/44).
Add to existing `modules/assessment/application/service/QuizService.java`:

```java
public List<PracticeQuizProfile> readPracticeQuizProfiles(UUID courseId, Set<UUID> skillIds);
public record PracticeQuizProfile(UUID quizId, String title, Set<DifficultyLevel> difficulties) {}
```

- **Rows.** Every **published** Quiz of kind `practice` in the Course with at least one
  membership Question whose every membership Question's skill is in `skillIds`.
- **Profile.** `difficulties` is the set of its Questions' V004 difficulty values.
  `DifficultyLevel` is the existing Assessment type that ADR011 §8 already exposes
  to Adaptive.
- **Shape and transaction.** Empty `skillIds` returns an empty list, and the result is
  immutable. It is one set-based query and joins the caller's REPEATABLE READ
  read-only transaction.
- **Excluded data.** No prompt, option, answer key, question ID, attempt or score.
- **Callers, exactly:** Adaptive `RecommendationService` (§19.4), after
  `readLearnerState` has admitted the current Learner in the same transaction.
  Allowlist tests prove that no other caller exists.
- **Scope.** CT23 composition, publication and Learner Quiz reads are unchanged.

## Related references

[Decision index](README.md) · [Architecture](../architecture.md) · [Implementation and verification](../testing.md)

### Teaching attention and publication/task events — CT23-ATTENTION-2026-12-03-r1

The Leader's expanded PR #340 completion instruction authorizes these bounded contract additions and implementation; independent review, protected integration and release remain separate. Existing CT23/CT10 mutation guards, publication idempotence, file compensation, frozen quiz definitions and grading semantics are unchanged.

`AssessmentActivityEvent` is emitted inside the owning successful write transaction for Quiz/Assignment publication transitions and Submission creation/replacement. Interaction alone consumes it after commit under CT11-ACTIVITY-2026-12-03-r1. Existing event types remain unchanged. QuizService's actorless notification read is metadata-only and allowlisted only to that listener.

`GET /api/me/teaching/grading?page=&size=` is Instructor-only. Assessment counts its ungraded Submissions grouped by Course, using only the scalar Course ownership/title join authorized for this read. Hidden owned assignments remain actionable. Positive-count Courses are filtered before count/paging; Course title COLLATE C then UUID order, CT18 bounds/default page 0/default size 5, read-only REPEATABLE READ and no-store. It neither grades nor downloads a submission.

### Existing-resource Up next — CT16-UP-NEXT-RESOURCES-2026-12-03-r1

The Leader's explicit follow-up authorizes Assessment's slice of the [existing-resource Up next contract](frontend.md#existing-resource-up-next--ct16-up-next-resources-2026-12-03-r1), including its two Learner-only reads and scalar Course/Enrollment visibility joins. Independent review, protected integration and release remain separate.

- `GET /api/me/up-next/deadlines`: future published Assignments with no own Submission; any bound Lesson must remain published in the same Course. PostgreSQL transaction `CURRENT_TIMESTAMP` defines future; no reminder window is added. Order due time, kind and UUID ascending.
- `GET /api/me/up-next/results`: latest submitted Attempt by attemptNumber per published Quiz, plus own graded Submissions to visible published Assignments. A newer active Attempt does not hide the latest submitted result. Order result time descending, kind ascending, UUID descending. No finalization, answer-key read or domain write occurs.

The shared protocol defines membership, course filters, paging, DTOs and canonical native destinations. Notification existence, type and read state do not affect either population. Existing target APIs independently reauthorize access.
