# Adaptive learning decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Graph and policy contracts, exact mastery mathematics, settings lifecycle, atomic execution, routing, diagnostics, read models and persistence. The main adaptive guide explains implementation; these records retain binding decisions and their scoped authority.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [001-modular-monolith-module-boundaries.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [002-interim-delegated-contracts.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [005-batch-01-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 18 topic slices; unrelated decisions stay with their owning domain |
| [007-batch-03-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 3 topic slices; unrelated decisions stay with their owning domain |
| [011-batch-06-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 17 topic slices; unrelated decisions stay with their owning domain |
| [013-batch-08-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 4 topic slices; unrelated decisions stay with their owning domain |
| [016-ad06-mastery-history-persistence.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 4 topic slices; unrelated decisions stay with their owning domain |
| [adaptive-learning.md original (adaptive-policy provenance)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/adaptive-learning.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

## Effective revisions and supersession

- CT06 production uses ADR005's latest eligible attempt per assessed skill, exact rational policy and explicit Course configuration. The 19 October proposal (`PROPOSED_NOT_EFFECTIVE`) did not approve production policy; ADR005 resolves its corresponding recommendations only.
- Settings use `CT06-ENABLEMENT-2026-11-08-r2`, N1 and R1 together. The r1 unconditional write and whole-Course/re-enable recomputation are superseded; post-history threshold changes remain unsupported. The final nested input is `WritePreconditions`, retaining If-Match and optional If-None-Match in one guarded decision. `AD08-BOUNDS-2026-11-29-r1` adds settings-only deadlines.
- ADR011's original “exactly one subscriber” means one in-transaction Adaptive subscriber. ADR012 adds exactly one after-commit Interaction subscriber, without weakening quiz/mastery/progress/history atomicity.
- ADR011's pending practice-capture recommendation was resolved by the Leader's E02 option (a) on 15 November: fixed per-difficulty Quiz recommendations, unchanged full Quiz capture and evidence, and no production caller of `PracticeDifficultyProvider`. Only the named academic pedagogical limitation is `LEADER_ACCEPTED`; operational risks in CT08.failure remain `PENDING_LEADER_RISK_ACCEPTANCE`.
- Dated preparation statements such as “empty scaffold”, “not implemented” or “pending integration” identify the linked source baseline. Current implementation and integration are described in the [adaptive guide](../adaptive-learning.md); those observations do not revise contract authority.

<a id="adr005-authority-baseline-and-precedence"></a>

## Authority, baseline and precedence

Original record: [ADR005 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L26-L66).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 8 November 2026
(Asia/Ho_Chi_Minh), independently selected and recorded by **Codex** under the
Project Leader @chi-thanh-nguyen's explicit instruction **“CodeMastery — Batch 1
Complete Contract Approval & Integration Preparation”**. That instruction delegates
technical selection, approval, necessary prerequisite slices and traceable amendments.
It does not represent personal technical review by the Leader or the module owners.
No implementation, deployment, release, residual-risk acceptance, protection bypass
or merge was authorized by that approval. The PR was pending integration at the
8 November preparation; the [9 November confirmation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L3-L7)
records the later integration. Approval still applies only to the named scopes. `DELEGATED_APPROVED` has the meaning in the
[decision index](README.md#approval-status-labels), not GitHub review approval.

Inspected baseline: `main` **b51f03ffe7300b607bcdb6962b07018f6bf69460**; PR
[#227](https://github.com/chi-thanh-nguyen/codemastery/pull/227) is merged.
[ADR004](governance.md) already resolves LD-01 and
`GOV.HC-U20`; its historical records and `LEADER_APPROVED` status remain effective.
This ADR supplies new approval authority rather than extending ADR004 to future records.

Planning provenance: authoritative `APPROVAL-CHECKPOINT-REGISTER.md`, audit
`run-20261108-135024`, as corrected by `verification-20261108-151823`'s
`APPROVAL-ROADMAP.md`, `DEPENDENCY-TRACEABILITY.md` and `registers/revised-plan.json`,
under `~/codemastery-backlog-publication/contract-checkpoint-batching/`.
The verified roadmap has eight batches. CP-002–CP-010 below are its exact nine
Batch 1 contract checkpoints; CP-001 is the separately resolved governance item.
This record does not change that immutable planning evidence or approve other batches.

Sources independently inspected: canonical requirements §4–6/§13 and their derivative;
canonical architecture §5–7 (US-03/06/07/10/11/12) and its derivative; approved tree;
AGENTS/CONTRIBUTING/CODEOWNERS/PR template; ADR001/002/004; current data-model,
adaptive, testing and OpenAPI records; V002–V005; actual Course, Adaptive and
Assessment service/repository/DTO inventories and calculator/classifier source;
live Issues #22/#24/#25/#27/#44/#46/#47/#48/#49/#20 and Project #3 (157/157 items).
The earlier readiness package is preparation evidence, not an approval.

**Precedence is scope-specific:** §§3–8 are the normative Batch 1 contract;
§9 records the exact amendments. They supersede only the pending CT06 proposal's
corresponding choices and the named restrictions/gates in older records. Historical
text remains intact, with forward notices. ADR001 §§1–10, all seven CT03 assertions,
CT06.prototype, immutable migrations, and unrelated approvals/exclusions remain intact.

<a id="adr005-checkpoint-dispositions-and-dependency-order"></a>

## Checkpoint dispositions and dependency order

Original record: [ADR005 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L67-L92).

Each row is independently **DELEGATED_APPROVED**; no approval depends on unapproved
upstream technical policy. Approve in table order (the independent rows may be read
together). The four CT05 rows remain distinct even though approved in one record.

| Register | Checkpoint | Revision | Normative scope | HARD predecessors |
| --- | --- | --- | --- | --- |
| CP-002 | `CT40.lesson-read` | `CT40-LESSON-READ-2026-11-08-r1` | §3.1: U07, ancestry and canonical structural projection | none |
| CP-003 | `CT40.skill-tag` | `CT40-SKILL-TAG-2026-11-08-r1` | §3.2: U05, scoped skill validation | none |
| CP-004 | `CT40.coverage` | `CT40-COVERAGE-2026-11-08-r1` | §3.3: U09, complete distinct-question counts | none |
| CP-005 | `CT05.representation` | `CT05-REPRESENTATION-2026-11-08-r1` | §4.1: immutable graph and consumer projection | none |
| CP-006 | `CT06.production` | `CT06-PRODUCTION-2026-11-08-r1` | §6: evidence, history, classification and policy | none |
| CP-007 | `CT05.mutation` | `CT05-MUTATION-2026-11-08-r1` | §§4.2/5: commands, cycles and concurrency | representation |
| CP-008 | `CT05.mapping` | `CT05-MAPPING-2026-11-08-r1` | §4.3: Course ancestry and mapping consistency | lesson-read |
| CP-009 | `CT06.enablement` | `CT06-ENABLEMENT-2026-11-08-r1` | §7: U08, readiness, suspension and settings changes | coverage |
| CP-010 | `CT05.bindings` | `CT05-BINDINGS-2026-11-08-r1` | §8: application/repository/REST boundaries and errors | mutation, mapping |

The verified HARD edges are representation → mutation → bindings,
lesson-read → mapping → bindings, coverage → enablement. The CT05 intra-Issue
ordering is the verification's **decomposition**, not a newly discovered DG mandate.
Production ↔ enablement is INFORMATIONAL. The former HC-U20 conditional edges are
resolved by ADR004. Existing CT01.identity, CT03 r1 and CT18.minimum are consumed
only in their approved scope. §9 explicitly approves the needed CT24 Final reuse and
bounded CT14 allocation and CT18 feature mappings before their consumers rely on them.

<a id="adr005-adaptive-skill-identity-and-tagging"></a>

## Adaptive skill identity and tagging

Original record: [ADR005 §3.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L134-L156).

Existing file
`backend/src/main/java/com/codemastery/modules/adaptive/application/skillgraph/SkillGraphService.java`:

```java
public void requireSkillInCourse(UUID courseId, UUID skillId);
public List<UUID> readSkillIds(UUID courseId);
```

These authoring/coverage boundaries first consume Course's
`requireCourseOwnership(courseId)`. Missing/foreign skill → the same safe 404 after
Course admission; no foreign Course/skill name is disclosed. `readSkillIds` returns
the complete set for that Course, unique and sorted by lowercase UUID text, empty
when there are no skills. That sort is deterministic presentation, not lesson order.
Null Java identifiers → IllegalArgumentException; provider inconsistency/failure →
safe 500. No entity or graph internals are exported. Assessment QuestionBankService
and QuizService consume them for tagging/scope validation; Adaptive readiness uses
its own complete graph. Assessment owns question→skill binding and validates every
question used with a quiz against that quiz's Course. It cannot access SkillRepository
or infer a Question `course_id`/owner column. U05's **contract** is resolved here;
AS05/AS18 and later CT23 bindings must implement and verify it.

<a id="adr005-assessment-coverage"></a>

## Assessment coverage

Original record: [ADR005 §3.3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L157-L184).

Existing file
`backend/src/main/java/com/codemastery/modules/assessment/application/service/QuestionBankService.java`:

```java
public CoverageSnapshot readCoverage(UUID courseId, Set<UUID> skillIds);
public record CoverageSnapshot(UUID courseId, Map<UUID, Long> questionCounts) {}
```

`CoverageSnapshot` is nested, deeply immutable and contains no answer keys. First
require Course ownership. Assessment validates each requested skill through §3.2,
then counts distinct Question IDs tagged to that skill. All requested skills must
belong to the Course. Return **exactly** the requested keys, including zero counts;
empty input is empty output, not proof of readiness. Counts are nonnegative `long`.
Adaptive obtains the complete Course skill set itself and rejects omitted/extra keys,
wrong Course, null/negative counts or a partial result as provider failure (500).

Population: all existing valid questions for those skills, at every approved difficulty
and kind, under V004 and data-model §11's option/key validity. Question has no
publication flag. An unused question counts; reuse in several quizzes counts once.
A malformed stored definition is integrity failure, not an invented zero or silently
omitted question. No per-difficulty minimum, executable/published-quiz guarantee,
random selection or numeric `n` belongs to this boundary. Assessment reads only its
own question data, using approved Adaptive lookup for scope. Adaptive applies `n`.
For a readiness decision all reads participate in §5's protected transaction.
U09's contract is resolved; real AS18/AD08 provider verification remains outstanding.

<a id="adr005-ct05-graph-behavior"></a>

## CT05 graph behavior

Original record: [ADR005 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L185-L262).

<a id="adr005-41-representation"></a>

### Representation

Existing `modules/adaptive/domain/model/SkillGraph.java` becomes an immutable,
Course-scoped domain container of existing `Skill`, `SkillPrerequisite` and
`LessonSkill` representations (no changes to their schema-backed scalar fields).
Its constructor surface is `(UUID courseId, List<Skill> skills,
List<SkillPrerequisite> prerequisites, List<LessonSkill> mappings)`. Defensively copy
collections; reject nulls, duplicate IDs/pairs, foreign skill references, self-edges
and cycles. Lesson ancestry requires the real Course producer; a pure container
cannot establish it. No I/O occurs during construction.

Cross-module readers use `SkillGraphService.readGraph(UUID courseId) -> GraphSnapshot`
after Course ownership. The nested immutable `GraphSnapshot(UUID courseId,
List<SkillReference> skills, List<PrerequisiteReference> prerequisites,
List<MappingReference> mappings)` uses nested `SkillReference(UUID id, String name,
String description)`, `PrerequisiteReference(UUID skillId, UUID prerequisiteSkillId)`
and `MappingReference(UUID lessonId, UUID skillId)` in that existing service.
Lists sort by ID, then by the pair's first/second ID, using lowercase UUID text;
there is no implied pedagogical topological ordering. Every referenced skill belongs
to the Course; mappings must pass §4.3. Empty graph is a valid draft representation,
but fails enablement. Read malformed persisted graph → 500, never silently repair.

The dependency direction is **skill → its prerequisite**; adding S → P is cyclic
iff P already reaches S along dependency edges (or S=P). UI can draw the inverse
arrow only with the same stated meaning. Pure validation uses full reachability,
not a fixed depth. Choose deterministic depth-first traversal with a visited set;
no traversal depth/weight or graph database is introduced. AD01 schema-backed
representations and FT02 reference-only fixtures remain independently usable;
only fixtures constructing this optional container consume these invariants.

<a id="adr005-42-commands-and-deletion"></a>

### Commands and deletion

All public methods below belong to the existing SkillGraphService, consume
Course ownership and execute under §5. Inputs are nonnull UUIDs; text follows
the existing nonblank data-model rule (optional description null or nonblank).
No length cap or skill-name uniqueness is introduced.

```java
public SkillReference createSkill(UUID courseId, String name, String description);
public SkillReference updateSkill(UUID courseId, UUID skillId, String name, String description);
public void deleteSkill(UUID courseId, UUID skillId);
public void addPrerequisite(UUID courseId, UUID skillId, UUID prerequisiteSkillId);
public void removePrerequisite(UUID courseId, UUID skillId, UUID prerequisiteSkillId);
public void mapLesson(UUID courseId, UUID lessonId, UUID skillId);
public void unmapLesson(UUID courseId, UUID lessonId, UUID skillId);
```

Create allocates a server UUID; names need not be unique. Update cannot change
identity or Course. Add existing identical edge is a no-op; remove absent edge
is a no-op **after validating both scoped endpoints**. Unknown/foreign endpoints
→ 404, self-edge in either edge command → 400, new edge closing any cycle → 409. Full validation precedes
the write and no partial edge appears on failure. A delete of a missing skill →
404; any incident prerequisite, mapping, Question or mastery reference → 409,
no cascade or evidence deletion. User removes allowed graph edges/mappings explicitly.
Private persistence translates known referential/uniqueness conflicts safely;
it must not classify arbitrary SQL/provider failure as a business conflict.
Foreign references may be protected by existing FKs without querying another
module's tables/repositories. Imported corrupt cyclic state fails closed (500).

<a id="adr005-43-lesson-mappings"></a>

### Lesson mappings

Under §5, call the §3.1 ownership/ancestry assertion, then validate the skill in
Adaptive's own Course scope, before inserting/removing the pair. Cross-Course or
missing Lesson/skill → 404; duplicate map/unmap of an absent pair is a no-op once
both endpoints are validated. Many-to-many mappings remain permitted, including
unmapped hidden/draft lessons. Removing a final mapping may make readiness false;
it does not erase the Course flag or authorize continued Test-out (§7).

Structural identities are stable: a referenced Lesson/Chapter/skill cannot be
reparented into another Course in place. Reject such moves (409); use separately
approved create/copy/delete behavior instead. This bounded identity-stability rule
binds future Course authoring and Question tagging without approving their APIs.
Within-Course reordering preserves canonical positions. Existing NO ACTION FKs
continue to protect referenced identities on deletion. Same-Course mapping remains
an application responsibility even though UUIDs/FKs exist.

<a id="adr005-ct06-production-mastery-policy"></a>

## CT06 production mastery policy

Original record: [ADR005 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L328-L404).

<a id="adr005-61-evidence-history-and-educational-decision-ld-b1-1"></a>

### Evidence, history and educational decision LD-B1-1

Approve **latest eligible submitted attempt per assessed skill**, equal question
weight and no decay. This matches US-07's latest-assessment view, permits later
evidence to reveal weakness and keeps explanations reproducible for beginners.
Cumulative lifetime aggregation overweights repeated/old practice; best-score-only
cannot represent regression; time decay/weighted windows require unsupported parameters.
These are selected educational assumptions, not empirically validated learning claims.

Eligible evidence is server-accepted, fully submitted and graded quiz/diagnostic
history with complete captured question membership/order, authoritative nonnull
correctness, learner/attempt/quiz/skill identities and consistent Course references.
Both manual and automatic submission can qualify under the later CT04 lifecycle;
unsubmitted, rejected or partially graded attempts cannot. Every captured eligible
question for the assessed skill contributes one trial; an unanswered question is
incorrect only through Assessment's authoritative grading, never inferred from a
missing row. Malformed, missing or cross-Course evidence fails before any write.
No rounded `score_percentage`, client counts/states or assignment grade substitutes.

Select the maximum attempt for each (learner, Course, skill) by the lexicographic
tuple **(submitted_at, started_at, quiz_id, attempt_number)** ascending; timestamps
are UTC instants, quiz_id compares lowercase canonical UUID text, numbers compare
numerically. Attempt numbering is unique per learner/quiz, so this is total without
a new sequence field. UUID is solely a deterministic equal-time tie-breaker and
implies no pedagogical preference. A timestamp alone is not a total order; arrival
order is unstable under replay. Selection considers only attempts actually assessing
that skill. CT04/CT08 must preserve these fields/semantics in their later evidence
contract; this approves the selection policy, not an event schema or history-read API.

Count correct eligible items / total eligible items in the selected attempt for
that skill. Other skills keep their state; missing evidence is Unknown, distinct
from zero correct answers. A diagnostic initializes only assessed skills and cannot
erase unrelated earlier evidence. Duplicate/reordered delivery recomputes from
authoritative latest evidence, never incrementally accumulates or regresses to an
older attempt. A repeated identical input yields the same state and no extra
mastery/progress effects. Exact side-effect deduplication/replay and producer binding
remain CT08 execution obligations, not claims satisfied by this arithmetic.

History stays in immutable submitted Attempt/AttemptAnswer plus used Question
definitions, including skill association; no retention/deletion/decay of that source
history is approved. Current `LearnerSkillMastery` remains categorical, unique per
learner/skill; absent row means Unknown and explicit Unknown is still allowed.
No numeric accumulator, policy/event ledger or new timestamp column is introduced.
FKs alone do not prove immutability or complete capture. CT04/CT08 implementation
must demonstrate both before replay/integration; CT36 retains independent oracles.
Recommendation history remains unchanged under CT07, separate from raw mastery evidence.

<a id="adr005-62-policy-schema-and-ld-b1-2"></a>

### Policy schema and LD-B1-2

Approve Course-configured values exclusively, **no production defaults or fixed
demonstration values**. The closed JSON object stored in `courses.adaptive_settings` is:

```text
{ weak: { numerator: integer, denominator: integer },
  mastered: { numerator: integer, denominator: integer },
  minimumQuestionsPerSkill: integer }
```

All keys are required; reject unknown keys, nulls, numeric strings, booleans,
fractional numbers and duplicate JSON keys. Every integer is in 1..2147483647;
numerator ≤ denominator; exact rationals satisfy `0 < weak < mastered <= 1`.
Normalize rational pairs by their greatest common divisor for canonical responses
and policy-change comparisons. `minimumQuestionsPerSkill` (`n`) is positive and
governs **bank readiness**, not sample size per submitted attempt. No floating or
rounded comparisons, confidence/minimum-attempt rule, or implicit prototype fallback.

Nonempty evidence: rate < weak → Weak; weak ≤ rate < mastered → Learning;
rate ≥ mastered → Mastered. No evidence → Unknown. All evidence-backed transitions
are allowed; Mastered is reversible; there is no hysteresis or automatic decay.
CT24's existing bounded-int records and exact long cross-products implement this
arithmetic unchanged (§9). Counts outside their domain are rejected, not truncated.
Invalid consumed policy is failure, not Unknown. Configuration is Instructor-owned
per Course under U08; SD03/CT15.F-adaptive must explicitly supply and justify demo
values later. Their absence does not leave this configuration contract undecided.

<a id="adr005-ct06-enablement-and-u08"></a>

## CT06 enablement and U08

Original record: [ADR005 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L405-L490).

> **Original r1 contract, retained as history.** [§13.1–13.2](#adr005-conditional-settings-writes-f1)
> supersede its unconditional write signatures and whole-Course/re-enable
> recomputation requirements. Only the r2 signatures/lifecycle are implementable.

<a id="adr005-71-course-storage-and-adaptive-validation-boundary"></a>

### Course storage and Adaptive validation boundary

Course owns both stored fields. In the existing CourseManagementService approve:

```java
public AdaptiveConfiguration readAdaptiveConfiguration(UUID courseId);
public void writeAdaptiveConfiguration(UUID courseId, boolean adaptiveEnabled,
        Map<String, Object> adaptiveSettings);
public record AdaptiveConfiguration(UUID courseId, boolean adaptiveEnabled,
        Map<String, Object> adaptiveSettings) {}
```

The record is nested and deeply immutable JSON data, never a Course entity.
Reads require Course ownership; absent legacy settings may return null only with
false. Write is permitted **only** from AdaptiveSettingsService's validated callback
inside §5's guard; Course verifies guard/owner and persists its own fields. It
rejects enabled/null and non-object data; Adaptive owns the full closed-schema
validation. No direct Course repository/entity dependency from Adaptive is permitted.

Existing `modules/adaptive/application/mastery/AdaptiveSettingsService.java` owns:

```java
public Configuration read(UUID courseId);
public Configuration update(UUID courseId, boolean adaptiveEnabled, Policy policy);
public record Policy(RationalThreshold weak, RationalThreshold mastered,
        int minimumQuestionsPerSkill) {}
public record Configuration(UUID courseId, boolean adaptiveEnabled, Policy policy) {}
```

Policy and Configuration are nested; RationalThreshold is the existing nested
MasteryStateClassifier type. API DTOs map to these approved application values;
Course storage maps carry exactly §6.2's canonical JSON. `read` may return null
policy for an unconfigured disabled Course; malformed existing object is 500,
never defaulted. Every update requires valid policy, even when disabling; clearing
policy is not an approved operation. Client schema violations → 400 with CT18 field
errors; internal invalid/null application values → IllegalArgumentException/500.
Guarded update writes fields only after validation and any required recomputation.
Provider failure aborts/rolls back, with no successful partial configuration.

<a id="adr005-72-readiness-and-ld-b1-3"></a>

### Readiness and LD-B1-3

`adaptive_enabled` is **stored intent**. Effective routing/Test-out requires that
intent **and** current readiness. Under one §5-guarded view require:

1. Valid explicit §6.2 policy, at least one Course skill and one published Lesson.
2. A valid same-Course acyclic graph and no invalid mapping/reference.
3. Every published Lesson has at least one valid same-Course skill mapping.
4. Every Course skill (including those without a published Lesson) has coverage ≥ n
   from §3.3. Hidden lessons do not expand the published-Lesson predicate.

A requested true failing a known readiness predicate → 409; invalid input → 400;
unavailable/incomplete provider → 500. Disabled updates need valid policy but do
not require sufficient bank/mapping coverage; drafting and repairs remain possible.
`GET` returns intent/configuration, **not a cached readiness promise**. A later
authoring change may invalidate readiness without automatically rewriting Course
intent. Before any new routing/Test-out effect re-evaluate readiness under a
consistent guarded view (later system/learner execution binding remains CT08/CT22).
Unavailable readiness data fails closed. Ordinary authorized learning and canonical
progression remain available; never hard-block advanced content for missing mastery.

Disabled/not-ready: produce no new adaptive routing or mastery-based skip effect;
keep valid-policy quiz-driven categorical mastery updates, ordinary Assessment grading,
stored evidence and earned progress. US-06 is not waived by the flag. Missing/invalid
policy prevents a successful mastery update; never acknowledge a fake successful
update or substitute prototype constants. CT04/CT08 must enforce valid-policy
admission/failure and determine Assessment persistence coupling explicitly before
integrated execution; this record does not choose an event/listener transaction.

Policy threshold changes require deterministic whole-Course recomputation from
retained latest evidence and atomic publication under the new policy, including
coordination of any related progress under CT08/CT22. No mixed-policy results,
numeric inference from stored states, lazy next-learner-only update or automatic
revocation of earned completion. `n`-only changes revalidate readiness without
changing classification. Re-enable revalidates readiness and recomputes any stale
current mastery before effects resume. The §5 guard serializes relevant writes;
later CT08 must also coordinate concurrent submitted-evidence/mastery writes in
that unit. Until real history, CT08/CT22 participation and recomputation are
implemented, changed-policy/re-enable integrated execution is gated. The technical
policy is decided; implementation/integration is not certified or authorized here.

<a id="adr005-exact-inventory-and-rest-contract"></a>

## Exact inventory and REST contract

Original record: [ADR005 §8.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L493-L540).

> **Consumer compatibility:** [§16.2](frontend.md#adr005-162-r2-bounded-ct16-no-content-transport-extension)
> adds the bounded CT16 no-content handoff for the five unchanged 204 operations.

All paths below are existing files under `backend/src/main/java/com/codemastery/`;
no new Java file/interface is authorized. Nested records listed above are explicitly
selected additions to their owning files. Domain repositories are module-private;
new capability requirements do not export JPA repositories/entities.

| Owner | Existing location and responsibility |
| --- | --- |
| Course | `modules/course/application/service/CourseAccessService.java` unchanged predicates; `CourseStructureService.java` minimal structure; `CourseManagementService.java` guard/settings persistence. Their own repository/adapter inventory performs private reads/locking/writes. |
| Adaptive | `modules/adaptive/application/skillgraph/SkillGraphService.java` graph/lookup/commands; `domain/model/SkillGraph.java` pure DAG; `domain/repository/SkillRepository.java` private graph/mapping persistence. Existing Skill/SkillPrerequisite/LessonSkill JPA repositories/entities remain private. |
| Assessment | `modules/assessment/application/service/QuestionBankService.java` coverage, its `domain/repository/QuestionRepository.java` and existing persistence adapters private. |
| Mastery | `modules/adaptive/application/mastery/AdaptiveSettingsService.java` validates/orchestrates U08/U09; `MasteryCalculator.java`/`MasteryStateClassifier.java` pure arithmetic. `MasteryUpdateService.java` later implements history/reclassification under CT08/CT22. |
| API | `modules/adaptive/api/controller/SkillController.java`, `AdaptiveSettingsController.java`; `api/dto/SkillRequests.java`, `SkillResponse.java`, `SkillGraphResponse.java`, `AdaptiveSettingsRequest.java`, `AdaptiveSettingsResponse.java`. |

[OpenAPI](../api/openapi.yaml) owns the normative wire representations.
`APPROVED_NOT_IMPLEMENTED` was the status of the new operations at the 8 November
2026 Batch 1 approval, not a current implementation verdict. The current
[SkillController](../../backend/src/main/java/com/codemastery/modules/adaptive/api/controller/SkillController.java)
and [AdaptiveSettingsController](../../backend/src/main/java/com/codemastery/modules/adaptive/api/controller/AdaptiveSettingsController.java)
bind these operations. Their presence does not establish independent acceptance.
Every selected operation requires current
authentication and **owning Instructor**, including reads. No Administrator
inheritance, anonymous authoring, learner graph-authoring read or answer-key exposure.
Future CT33 owns its distinct learner/instructor mastery view.

| Method and path (all prefixed `/api/courses/{courseId}`) | Success |
| --- | --- |
| GET `/skill-graph` | 200 complete GraphSnapshot wire projection |
| POST `/skills` | 201 created skill with server UUID |
| PUT `/skills/{skillId}` | 200 replaced name/description; identity/Course immutable |
| DELETE `/skills/{skillId}` | 204; referenced skill conflicts |
| PUT / DELETE `/skills/{skillId}/prerequisites/{prerequisiteSkillId}` | 204, idempotent pair operation |
| PUT / DELETE `/lessons/{lessonId}/skills/{skillId}` | 204, idempotent pair operation |
| GET / PUT `/adaptive-settings` | 200 stored intent/policy; PUT validates and commits §7 |

POST/PUT bodies are closed objects; description is optional/null or nonblank,
name required/nonblank. PUT skill replaces omitted description with null. No
client IDs, bulk replace, arbitrary JSON patch, per-item partial success, pagination
or new search/filter contract is introduced. Pair operations have no request body.
Use CT18.minimum's existing RFC9457 ProblemDetail shape, safe English details and
sorted field errors. 401 generic authentication; 403 wrong role/published non-owner;
404 concealed missing/hidden non-owner/scoped foreign descendant; 400 malformed
UUID/body/text/policy or self-edge; 409 cycle/referenced delete/readiness rejection;
500 unavailable/corrupt producer or unexpected transaction failure. Course
admission precedes descendant lookups; no foreign IDs/keys/SQL/stack traces leak.
New graph/policy predicates are feature-specific mappings, not a redesign of CT18.
No automatic client retry; existing FE03 clears sessions on 401, not 403/404/409.

<a id="adr005-amendments-prerequisites-and-compatibility"></a>

## Amendments, prerequisites and compatibility

Original record: [ADR005 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L564-L585).

| Revision and disposition | Prior authority/history preserved | Exact change and reason |
| --- | --- | --- |
| `CT03-B1-2026-11-08-r2` — DELEGATED_APPROVED | CT03-2026-10-21-r1, PR #92, ADR001 §12; confirmed effective by ADR004/PR #227 | Complete CT03.consumers' U07 structural/no-extra-read gate through §3.1, and approve Course-owned structure/guard/settings boundaries §§3.1/5/7.1 only. Additive methods are in existing Course services; all seven access assertions, role/error precedence, U03/U04 and catalogue stay unchanged. This resolves a previously excluded dependency, not a claim it was already approved in r1. |
| `CT24-CALCULATION-2026-11-08-r2` — DELEGATED_APPROVED | ADR002 CT24.calculation, 11 October, PR #73; pure AD09 in PR #86 | Supersede **only** the Interim-only/Final-reuse deferral for the same calculator/classifier signatures, records, exceptions and int/long arithmetic. Permit Final CT06 policy with explicit validated parameters. No default thresholds, I/O, aggregation, decision callable or cross-module calculator API. Reuse avoids a duplicate production calculator. CT06.prototype's illustrative values and scope remain unchanged. |
| `CT14-B1-COVERAGE-2026-11-08-r1` — DELEGATED_APPROVED | ADR002 CT14.interim and CT14-FINAL F1/F2, PR #106; existing inventories in testing.md | Approve only Batch 1 oracle placement in existing graph/settings/pure-mastery and Adaptive integration suites; no new path/framework/runner, whole CT14.coverage or E2E approval. Necessary to hand off real DAG/concurrency/coverage evidence without global testing scope expansion. |
| `CT18-B1-ERRORS-2026-11-08-r1` — DELEGATED_APPROVED | ADR002 CT18.minimum, PR #73; safe shared ProblemDetail and existing 400/409 BusinessRuleException | Approve only §8.1's Batch 1 feature-specific failure mappings and consumers. Preserve the shared envelope, authentication/concealment, session and validation conventions; add no new exception file, pagination policy or whole CT18 approval. This is the bounded absorbed error-policy scope of CT05.bindings/CT06.enablement. |

The old CT06 proposal in adaptive-learning §19 / ADR001 §13 / data-model note was
**never effective**; §§6–7 now supersede its corresponding recommendations and
resolve LD-B1-1/2/3 under the present delegation. Preserve its 19 October baseline
and PR #86 observations as history, with the existing 8 November correction.
No original approval is erased or retrospectively attributed to Codex/Leader review.

Consumers share **these** CT40 artifacts: CT03 uses §3.1 for U07 closure; CT05
mapping consumes §3.1; CT06 uses §§3.1–3.3/5/7; CT23 must consume §§3.2–3.3 and the
Course guard, with its later question/composition rules. This ADR supplies no
competing ports. CT33.map consumes the graph/mapping representation, but its public
learner read/result projection is unapproved. CT07/CT25/CT36/CT15 consume only the
policy/representation actually needed; no other future checkpoint is approved.

<a id="adr005-integration-and-implementation-obligations"></a>

## Integration and implementation obligations

Original record: [ADR005 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L586-L618).

All nine Batch 1 technical dispositions and the four prerequisite revisions above
are approved. There is **no unresolved HARD technical approval prerequisite** for
these declared scopes. That is separate from the following retained gates:

- This PR must be reviewed/integrated through active `main` rules, without Codex
  approval/merge/bypass. Required CODEOWNER review, independent last-push approval,
  resolved threads, current-head Backend/Frontend/CodeQL and six VM checks remain.
  `/docs/` targets are sole-Leader-owned; a PR on the Leader's account cannot
  self-satisfy that review. LD-09's compliant author/review route remains an
  integration decision; PR #227's merge does not authorize another bypass.
- Module owners Course @TamiaoNguyen, Adaptive @thanhtran0311, Assessment
  @minhtan29042006, Frontend @heizseung and relevant QA/Leader reviewers have
  **not** been represented as having reviewed these decisions. Delegated approval
  does not fabricate their confirmation or GitHub review.
- Separate implementation authorization for AD07/AD08/AS05/AS18/CO04/CO14/FE15/FE18
  and other consumers. Most new services/DTOs/graph repositories are empty at the
  inspected baseline; CourseAccessService and pure calculator/classifier have code.
  No new contract operation is implemented by this PR, and no defect in those empty
  scaffolds is disguised as an executed guarantee.
- CT04/CT08 must approve actual qualifying submission capture, evidence payload,
  history-read binding, system actor, replay/failure mechanics and Assessment
  persistence coupling; CT08/CT22 approve actual atomic mastery/progress execution.
  They must satisfy §§6–7 before integrated update/reclassification can run.
  These downstream execution gates do not reverse the verified HARD approval order.
- CT21/CT23 must implement coordinated Course/Question writers; no readiness claim
  until all relevant mutation paths obey §5. Used-question/answer immutability and
  complete Course-consistent evidence require real provider verification.
- Final CT07/CT24.decision/CT25/CT33/CT36/CT15 data, oracles, routing, diagnostic,
  learner reads, evaluation and demo values remain excluded. No deployment,
  production admission, external QA or learning-outcome result is claimed.

<a id="adr005-conditional-settings-writes-f1"></a>

## Conditional settings writes (F1)

Original record: [ADR005 §13.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L675-L785).

> **R1 refinement:** [§16.1](#adr005-r1-one-guarded-http-precondition-decision) replaces
> only the historical expected-tag input/parsing channel and 412 detail below with
> complete guarded tag conditions. The remaining F1/N1 decisions are preserved.

Select **strong state ETag + required If-Match** for the existing settings GET/PUT.
Keep the JSON request/response fields unchanged. GET emits `ETag`; GET and successful
PUT emit `Cache-Control: no-store`. Successful PUT MUST NOT emit validator fields,
including ETag or Last-Modified, because this operation transforms the submitted
representation. Clients must subsequently GET the canonical body and its ETag
before another update ([N1 correction, §15](#adr005-settings-put-validator-correction)).
A tag represents this Course's **configuration**,
not readiness, history, mastery, an audit revision or a lasting authorization.

Use the exact compact UTF-8 JSON response bytes, with keys in this order:
`courseId`, `adaptiveEnabled`, `policy`; policy keys `weak`, `mastered`,
`minimumQuestionsPerSkill`; rational keys `numerator`, `denominator`. Course UUID
is canonical lowercase, booleans/integer numbers use JSON notation, policy may be
null only for a disabled legacy read, rationals are GCD-normalized, no whitespace
or trailing newline. Return identity content encoding for this representation.
The strong ETag is `"sha256-<64 lowercase hexadecimal SHA-256 digits>"` over those
bytes. No extra hash library is required; Java supplies SHA-256. The Course ID
prevents cross-Course reuse. This fixed representation makes the validator strong;
it must not be reused if middleware changes the representation bytes/encoding.

PUT requires a syntactically valid If-Match list of entity-tags. Match if **any
strong** member equals the current tag; weak members never match. A weak-only
list therefore fails 412. This API profile rejects wildcard `*` with 400 because
existence alone does not protect an Instructor's read state. Missing header → 428;
empty/malformed header → 400. No missing/default validator is allowed internally.

After authentication, Course ownership/concealment and ordinary request validation,
acquire the Course guard, **freshly** read configuration and evaluate If-Match
before history/readiness queries or any write. A different current configuration
→ 412, including a repeated request whose original tag is now stale even when its
desired body happens to equal current state. The old tag does not authorize a
write merely because the desired policy is valid. Failure returns no new tag or
current configuration in the error body; the client must GET again. Guard contention
may fail 409 before a fresh comparison can run; it never justifies ignoring the tag.

**ABA limit:** A→B→A with byte-identical canonical configuration yields the same tag.
Such a request can proceed if all **current** lifecycle/readiness checks also pass.
This is deliberately an expected-current-state contract, not “no intervening write”.
No audit/event revision is claimed. History appearing while configuration stays A
does not change the tag, but §13.2 still prohibits threshold changes. Durable revision
columns, PostgreSQL `xmin`/`ctid`, process-local counters or timestamps are not selected:
the schema has no monotonic settings version, and database/system tuple identities
are not stable application revisions. Strict no-intervening-write semantics would
require a separately justified durable revision and migration. For the declared
state-replacement operation, that additional persistence is unnecessary.

Application contracts, all nested types in existing files:

```java
// AdaptiveSettingsService; replaces only update/Configuration in §7.1
public Configuration update(UUID courseId, Set<String> expectedStrongEtags,
        boolean adaptiveEnabled, Policy policy);
public record Configuration(UUID courseId, boolean adaptiveEnabled,
        Policy policy, String etag) {}
// CourseManagementService; replaces only the storage write in §7.1
public void writeAdaptiveConfiguration(UUID courseId, AdaptiveConfiguration expected,
        boolean adaptiveEnabled, Map<String, Object> adaptiveSettings);
```

The HTTP adapter parses the list and passes immutable strong tags (an empty set
from a weak-only list produces a failed match); no arbitrary caller actor is added.
The application compares the freshly derived tag inside the guard. It then passes
the raw Course snapshot it just read as `expected` to Course's write. Course verifies
the same held guard and fresh `(courseId, adaptive_enabled, adaptive_settings)`
expected state with structural JSON equality, not JSON string formatting. An internal
expected-state mismatch aborts as safe 500: it indicates an invalid guarded caller
or provider, not permission to persist stale state. The externally supplied stale
tag has already been handled as 412. `read` returns etag for the same immutable
snapshot/body; `etag` is response metadata, **not** an added JSON property.
The application Configuration type is unchanged; only GET exposes its etag as an
HTTP validator. The PUT adapter must omit validators even if the application result
contains an internally derived tag.

| Settings failure | HTTP and client behavior |
| --- | --- |
| Missing If-Match | 428 Precondition Required; no write; GET and obtain a validator. |
| Malformed/empty If-Match, wildcard or malformed body/policy | 400; no write. |
| No strong tag matches fresh current state | 412 Precondition Failed; preserve local draft, GET latest and require an explicit user reconciliation/resubmission. |
| Thresholds frozen, readiness insufficient, or Course guard busy | 409 Conflict; no write; explain safely and refresh before any deliberate retry. |
| Provider/guard compatibility/deadline/cancellation failure before commit | Safe 500 and complete rollback; no implicit success/retry. An unavailable provider is never “no history”. Commit/response uncertainty is handled explicitly in §13.3. |

401/403/404 retain existing precedence; missing preconditions do not disclose hidden
Course state. 412/428 use the unchanged CT18 ProblemDetail envelope and standard
titles, safe fixed English detail, no old/new values or SQL; responses are no-store.
They are not `BusinessRuleException` statuses (that class remains 400/409). Future
HTTP binding uses Spring's existing native `ErrorResponseException`/MVC handling for
these statuses, with a bounded application rejection mapped by the adapter; no new
top-level exception file/library or unsanitized exception reason is approved.

For a failed application tag comparison, use the explicitly approved nested
`AdaptiveSettingsService.ConfigurationPreconditionFailed` runtime rejection;
the HTTP adapter maps that type to the safe 412 above. The fail-fast Course entry
uses nested `CourseManagementService.ConfigurationBusy` only for the known
PostgreSQL row-lock-not-available outcome (SQLSTATE 55P03), mapped to 409 **after**
rollback. Other SQL/timeout failures remain safe 500. These nested types export no
state/diagnostic payload and add no file. Missing/malformed headers are rejected at
the HTTP boundary; the internal expected-tag set is nonnull (empty means no match).

Alternatives: an expected-state JSON body is feasible but duplicates the settings
payload and comparison convention; an incrementing revision is stronger against ABA
but unnecessary for current-state semantics and needs schema/lifecycle work; separate
toggle/policy endpoints still need stale-write detection and expand the REST surface.
HTTP basis: [RFC9110 If-Match](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1),
[RFC6585 428](https://www.rfc-editor.org/rfc/rfc6585.html#section-3).

<a id="adr005-threshold-lifecycle-and-bounded-settings-work-f2"></a>

## Threshold lifecycle and bounded settings work (F2)

Original record: [ADR005 §13.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L786-L866).

Select **configure thresholds before history; freeze afterwards**. No synchronous
whole-Course history replay, background job, policy ledger, migration, numeric
accumulator or new automatic completion effect is approved by the settings endpoint.

Inside the guard, after the precondition passes, compare normalized weak/mastered
ratios with the current policy (GCD-equivalent fractions are unchanged). A null
legacy policy becoming a valid policy also counts as a threshold change.

| Request | Decision |
| --- | --- |
| Initial configuration or changed thresholds; no submitted attempts and no stored mastery rows in the Course | Permit, subject to explicit valid policy and requested enablement readiness. |
| Changed thresholds (including null→policy repair); any submitted attempt **or any stored mastery row**, even explicit Unknown | Reject 409 with no effects. Disabling in the same request does not bypass the freeze. A separately approved reclassification/repair capability is required; none is silently promised here. |
| Same normalized thresholds; enable/disable or `n` change | Permit with matching tag and valid policy. Every requested true is revalidated for current readiness; false does not require sufficient mapping/bank coverage. No reclassification. |
| Re-enable under unchanged thresholds | Fresh readiness validation only; no whole-Course catch-up. Quiz-driven mastery must have continued while disabled under CT08's eventual execution contract. |
| Stale/corrupt current mastery or missed updates discovered during execution | Fail closed on adaptive effects and use CT08's separately approved recovery path; flag toggling does not repair/recompute history. Evidence and earned progress are preserved. |

The conservative barrier is **any submitted attempt**, not just a producer's claim
of valid qualifying evidence. Malformed/partial submitted history must not be
treated as absence. The necessary bounded prerequisite is Assessment-owned, in the
existing `modules/assessment/application/service/AttemptService.java`:

```java
public boolean hasSubmittedAttempts(UUID courseId);
```

It consumes Course ownership, reads only Assessment's quizzes/attempts and returns
whether any Course quiz has an attempt with nonnull submitted_at. Include hidden
quizzes, all learners and kinds; no answer payload, history export or pagination.
Unavailable/inconsistent provider → 500. Adaptive separately checks existence of
**any** `LearnerSkillMastery` row for its own Course skills. Both are existence
probes, not full history loading, counting or per-learner recomputation. They run
after the Course guard is acquired and only when thresholds change. This read is
approved only as the prerequisite to this lifecycle decision. At the 8 November
approval it did not approve CT04 start/submission/results or actorless evidence APIs;
those require their separately scoped [Batch 3](assessment.md#adr007-1-authority-baseline-and-provenance)
and [Batch 6](#adr011-ct08execution) contracts. No new Question/Course field.

CT04/CT08 must serialize **first submitted evidence and first mastery-row creation**
with this same Course-root mutex, before lower-level writes. If submission commits
first, a threshold edit sees the barrier and rejects. If the edit commits first,
the submission uses the newly current policy. Until that participation is approved,
implemented and verified, real threshold edits concurrent with Assessment execution
are not qualified. Never infer no history from a local double, missing provider,
stale persistence context, a zero answer count or a disabled flag. Enforcing the
barrier is monotonic because submitted history/used definitions cannot be deleted
through this contract; legacy mastery alone is also conservative refusal.

Preserve the same Course guard and enrollment lock identity. For **settings only**,
add an entry in the existing CourseManagementService:

```java
public <T> T tryWithCourseConfigurationWrite(UUID courseId, Supplier<T> work);
```

It has the same ownership/transaction/rollback contract as §5, but acquires the
same Course row with `FOR UPDATE NOWAIT`. Existing graph/default guard behavior and
FE07 enrollment operations are unchanged. A known row-lock-not-available outcome
is a safe 409 after transaction rollback; it is not success, no-history, or automatic
retry. Do not use SKIP LOCKED (which could falsely imply a missing Course). Owner
admission occurs before acquisition; Course state is rechecked once acquired.
This is a fail-fast entry on the existing boundary, not a new transaction mechanism.

The guarded body performs only fresh configuration/predicate reads, necessary graph/
coverage validation and the Course configuration write. No learner loop, external
I/O, callback network call, task waiting, sleep, new transaction or historical replay.
Do not select/mutate Enrollment/Progress rows during a settings request. Enrollment
can still wait briefly behind a settings transaction, and graph/coverage size affects
validation cost: no measured latency guarantee is claimed. NOWAIT bounds the Course
**row-lock** admission, not relation locks, queries or total duration. Implementation
acceptance must demonstrate finite database statement/transaction deadlines and
cancellation, rollback and lock release with explicit test budgets and recorded
configuration; zero/unbounded defaults are not acceptance evidence. No undocumented
timeout number or environment variable is selected by this documentation amendment.

This removes the review's unbounded historical work from the shared critical section.
Unrestricted synchronous replay is rejected for enrollment/pool contention and
missing workload qualification. Versioned staged/asynchronous reclassification is
deferred as unnecessary architecture/persistence complexity. Future reclassification
requires separate approval of publication, work bounds, cancellation, policy provenance
and CT08/CT22 atomic effects before accepting post-history threshold edits.

<a id="adr005-small-sample-limitation-and-ct36-handoff-f4"></a>

## Small-sample limitation and CT36 handoff (F4)

Original record: [ADR005 §13.4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L912-L930).

CT06.production r1's latest eligible attempt per assessed skill, equal question
weight/no decay, exact arithmetic and ordering remain unchanged. One correct
eligible question yields Mastered and a subsequent one-question failure yields Weak
for **every** permitted threshold pair. A large question bank and `n` do not increase
the sample in the selected attempt. These labels are categorical rule outcomes,
not statistical confidence or proof of durable knowledge. Do not silently add a
minimum sample, smoothing, weighting or a rolling window during implementation.

CT36 must include parameterized small-sample and alternating-result scenarios before
Final evaluation acceptance: single correct/incorrect attempts, repeated alternation,
many older successes replaced by one newer failure, unassessed-skill preservation,
equal-time ordering and a larger bank with the **same** one-question evidence. Report
actual states/changes and this sensitivity, without claiming an achieved learning
benefit or inventing a new quantitative target. CT07/Test-out consumers and demo
explanations must disclose the limitation; no routing rule or CT36 Final dataset is
approved here. A minimum-evidence/window policy remains a separate future decision.

<a id="adr005-r1-one-guarded-http-precondition-decision"></a>

## R1: one guarded HTTP precondition decision

Original record: [ADR005 §16.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1190-L1273).

For settings **PUT**, the adapter must convey every applicable parsed condition,
not only the strong members of If-Match. Replace only the §13.1 update signature
with these nested types in the existing `AdaptiveSettingsService.java`:

```java
public Configuration update(UUID courseId, WritePreconditions preconditions,
        boolean adaptiveEnabled, Policy policy);
public record WritePreconditions(Set<String> ifMatchStrongEtags,
        Optional<IfNoneMatch> ifNoneMatch) {}
public record IfNoneMatch(boolean any, Set<String> tags) {}
```

All collections are defensive immutable copies; fields/Optional are nonnull.
`ifMatchStrongEtags` contains the complete quoted strong tags from the required
valid list, as before; weak-only input gives an empty set and fails comparison.
Optional.empty means If-None-Match was absent. For its list form, `tags` contains
quoted tags with any `W/` prefix removed, preserving opaque bytes/case; this
implements **weak comparison**, including weak tags received from clients.
`any=true` represents standalone `*` and requires an empty tags set. An empty list
has `any=false` and an empty set, so matches nothing. Preserve RFC 9110 §5.6.1
list parsing/empty-element tolerance; do not split quoted opaque tags naively on
commas. Multiple field lines form one list. Mixed wildcard/list or malformed
entity-tag syntax is 400, with no state disclosure. The required If-Match profile
(missing 428, malformed/empty or wildcard 400) is unchanged. A valid optional
If-None-Match does not replace mandatory If-Match. Invalid internal record/caller
invariants fail closed before effects; no caller may drop an applicable condition.

After normal authentication, ownership/concealment and request validation, acquire
§13's same fail-fast Course guard and freshly read **one** current configuration.
Derive its canonical tag once. Evaluate in this order, before history/readiness
queries or any side effect, and keep the guard through validation and commit:

1. Evaluate If-Match with strong comparison. No member matches → 412; stop.
2. If present, evaluate If-None-Match with weak comparison against that **same**
   tag. Any matching list member → 412; standalone `*` → 412 because this authorized
   existing Course always has a settings representation, including disabled/null
   policy. Absent or nonmatching list → continue. Stop on failure.
3. Only after both pass, perform the unchanged lifecycle/readiness checks and write
   through Course's existing expected-state storage boundary.

For this PUT profile, ignore If-Unmodified-Since whenever If-Match is present;
missing If-Match still fails the mandatory 428 policy. Ignore If-Modified-Since
because the method is PUT. Ignore Range and If-Range because this target does not
support range updates. These ignored fields must not override tag conditions or
produce spurious 304/412/400 results, including invalid date values. No modification
date or persistence version is introduced. Follow
[RFC 9110 §§13.1–13.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.2.2):
normal early failures retain precedence; guard contention may return 409 before
any snapshot exists. Conditional PUT never returns 304. Do not use the optional
already-applied success exception for a failed condition, even for a no-op body.

A framework/filter check before locking or against a separate read is insufficient.
The binding must pass the complete conditions into the application decision and
must not let automatic MVC/filter response processing reevaluate PUT conditions
against a post-write snapshot and turn a committed success into 412/304. Verify
this at the final HTTP boundary. Preserve N1: successful PUT has canonical body
and no-store, **no ETag/Last-Modified/other validator**, followed by client GET.
GET's body/tag representation is unchanged.

**CT18 mapping:** either failed condition raises the same nested
`ConfigurationPreconditionFailed`, mapped by the adapter through native sanitized
ErrorResponseException handling to 412, title `Precondition Failed`, fixed detail
**“The request preconditions are not satisfied. Fetch the current settings and
review the request conditions before resubmitting.”** It must not assert that
configuration necessarily changed: a matching If-None-Match can fail even without
an intervening write. Keep the unchanged ProblemDetail shape, no-store and absence
of replacement tags/configuration. Malformed applicable tag syntax is safe 400;
missing mandatory If-Match remains 428 with its existing safe wording. Graph
mappings and BusinessRuleException's 400/409 scope are unchanged.

FE18 normally sends only If-Match. On any 412 retain the draft, GET a fresh paired
snapshot and require deliberate review of both draft and request conditions.
Do not automatically replay an unsatisfiable If-None-Match (especially `*`) after
refresh, silently discard caller conditions, or clear Auth. CORS must permit
If-None-Match if the approved-origin caller sends it, in addition to existing
If-Match allowance/ETag exposure; no new origins or credentials are approved.

Alternatives rejected: dropping or ignoring If-None-Match violates HTTP semantics;
a controller-only comparison can race; evaluating after writing cannot undo a
committed effect. A small parsed immutable input preserves all relevant information
inside the existing transaction without another read, endpoint, lock or schema.

<a id="adr005-ad08-bounded-execution-and-explainable-errors--29-november-2026"></a>

## AD08 bounded execution and explainable errors — 29 November 2026

Original record: [ADR005 §17 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1448-L1548).

**DELEGATED_APPROVED; AD08-BOUNDS-2026-11-29-r1.** OpenAI Codex selected this
bounded implementation decision under the Project Leader/Owner's explicit
“PR #314 Full AD08 Implementation Completion, Bounded Upstream Remediation,
Delegated Technical Decisions & Comprehensive Final Audit” instruction. That
instruction authorizes AD08 completion, supporting Course/security/runtime changes,
and the missing technical decisions necessary for them. This is delegated technical
approval, not a personal Leader review, independent review, operational-risk
acceptance, production provisioning, merge or deployment authorization.

<a id="adr005-selection-and-technical-basis"></a>

### Selection and technical basis

Only `tryWithCourseConfigurationWrite` installs PostgreSQL 17 transaction-local
`statement_timeout` and `transaction_timeout`, before Course admission/root SQL.
The default authoring/graph and Assessment entries do not install settings limits.
All providers keep the same physical READ COMMITTED unit and Course-root identity;
joining a compatible outer unit retains the limits until its commit/rollback.
The same transaction also registers a monotonic budget and checks interruption at
entry, callback return and before outer commit. Nested settings entry reuses the
first budget and never resets its clock. Invalid nonpositive budgets, or transaction
budget <= statement budget, fail closed before callback effects.

Select configurable **2,000 ms per statement and 10,000 ms per settings transaction**,
via `ADAPTIVE_SETTINGS_STATEMENT_TIMEOUT_MS` and
`ADAPTIVE_SETTINGS_TRANSACTION_TIMEOUT_MS`. These are engineering failure bounds,
not a measured production latency or capacity promise, and are unrelated to mastery
thresholds. The use case has only local predicate/graph/coverage reads and one
configuration replacement, with no learner loop, history replay or external I/O.
Two seconds permits substantial headroom over the small local qualification's
individual statements while bounding relation/query waits; the ten-second cap
allows several statement windows for the complete multi-query unit while remaining
below the existing twenty-second concurrency-test observation budget. Larger
workloads can fail safely and require operator workload qualification before any
adjustment; no automatic retry or acceptance waiver is introduced. Both host
configuration and Compose forward the same documented inputs.

PostgreSQL's existing nonzero statement timeout is preserved when shorter.
An existing transaction timer <= the settings cap is left running. A longer existing
nonzero transaction timer is an incompatible context and is rejected: PostgreSQL 17's
`assign_transaction_timeout` does not re-arm an already active timer on a nonzero
change. Resetting it could extend an earlier deadline; assuming a shorter GUC value
shortens that timer is incorrect. A zero timer is enabled once for this unit.
A statement timeout cancels the statement and the Spring unit rolls back. A hard
transaction timeout terminates the session and PostgreSQL rolls back/releases locks
even while Java is between statements; the dead connection must be discarded by
the pool. Transaction-local settings revert on normal completion; unrelated later
Course operations retain their previous settings. No global database timeout or
new cancellation executor/library is introduced.

Mechanism evidence: [PostgreSQL 17 client timeouts](https://www.postgresql.org/docs/17/runtime-config-client.html),
[PostgreSQL 17 timer assignment](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/backend/tcop/postgres.c),
and [Spring programmatic transactions](https://docs.spring.io/spring-framework/reference/data-access/transaction/programmatic.html).
NOWAIT alone cannot bound queries; Spring transaction timeout alone is insufficient
for idle Java intervals and compatible outer transactions. A separate watchdog,
connection-abort thread or global role timeout adds resource/lifecycle or unrelated
operation effects; neither is selected. Cooperative interruption cannot prove that
a client disconnect was observed. Cancellation noticed before commit aborts; after
commit or uncertain commit/transport failure, require fresh authorized GET and
explicit reconciliation. Do not promise rollback from an HTTP/connection error.

<a id="adr005-http-and-supporting-scope"></a>

### HTTP and supporting scope

CT03 Course ownership is checked before conditional-header syntax without reading
or validating configuration. Missing If-Match therefore requires no policy/history/
readiness provider query and returns 428 even when the authorized owner's stored
policy is malformed; an ordinary GET still fails closed on that policy. Repeated
wildcards across or within If-None-Match lines are invalid, since multiple lines
form one list and only a standalone wildcard is permitted. No condition semantics,
ETag bytes, N1 validator prohibition or ABA behavior is superseded.

`BusinessRuleException` gains a bounded 400/409 code-owned public-detail factory.
AD08 readiness failures expose only fixed condition labels/counts and configured n;
threshold freeze uses fixed safe text. Untrusted diagnostics, SQL, identifiers,
names, answer keys and rejected input are never copied into ProblemDetail.
This implements Issue #166's explainable refusal criterion without weakening CT18's
sanitization. All other exception mappings retain their behavior.

CO14 supporting extension is estimated at **10–20%** of that Issue's complete
producer/guard/storage scope: only settings-specific deadline installation and
completion checks, with tests. Its authentication, root identity, default lock,
transaction compatibility, stale-state protection and compare-and-set are preserved.
No AD07 or AS18 production extension is needed. AD06's existence projection remains
Adaptive-owned. AD13's absent orchestration is a separate large capability, excluded
by the assignment; tests at AD06's available guarded producer boundary do not claim
AD13 execution or QA04 acceptance.

<a id="adr005-focused-f1f4-amendments--8-november-2026"></a>

## Focused F1–F4 amendments — 8 November 2026

Original record: [ADR005 §13 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L649-L674).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, independently selected by
Codex under the Project Leader's explicit **“CodeMastery — PR #228 Focused Technical
Corrections & Revalidation”** instruction. This is an amendment to the same PR,
not a new batch approval, personal Leader/module review or implementation authority.

Evidence: independent read-only review of `8bc7469d5376ff478b0af821db6db4a6c4406636`,
completed 8 November at 19:07 ICT, review session
`01a1bb00-ad7e-7033-8449-5f9c69825c2a`. Its F1/F2 MEDIUM findings concern stale
replacement and unbounded reclassification; F3 is an implementation acceptance
obligation, F4 an educational limitation. The review is local evidence, not a
submitted GitHub review. Its earlier executed tests are not reruns of this revision.

| Amendment | Exact predecessor and retained scope | Replacement scope |
| --- | --- | --- |
| `CT06-ENABLEMENT-2026-11-08-r2` | `CT06-ENABLEMENT-2026-11-08-r1`; preserve readiness, ownership, configuration schema, disabled-mode mastery and earned progress | [Conditional settings writes](#adr005-conditional-settings-writes-f1) and [threshold lifecycle](#adr005-threshold-lifecycle-and-bounded-settings-work-f2) replace unconditional settings writes and automatic whole-Course threshold/re-enable recomputation. Approve only the necessary Assessment history-presence read below, not CT04 lifecycle or CT08 execution. |
| `CT03-B1-2026-11-08-r3` | `CT03-B1-2026-11-08-r2`; preserve U07, structural projection, all seven assertions and Course-owned guard | Expected-state storage write, fail-fast settings admission on the same guard, and [Course transaction acceptance requirements](course.md#adr005-133-course-transaction-enforcement-and-contention-f3). |
| `CT14-B1-COVERAGE-2026-11-08-r2` | `CT14-B1-COVERAGE-2026-11-08-r1`; preserve existing test paths/harness and B1-O01–O09/O11 | Replace B1-O10 under the [F1–F4 verification obligations](verification-and-evaluation.md#adr005-verification-direct-consumers-and-retained-gates); retain the [F4 small-sample limitation](#adr005-small-sample-limitation-and-ct36-handoff-f4). No new test file, runner or complete CT36/CT14 Final approval. |
| `CT18-B1-ERRORS-2026-11-08-r2` | `CT18-B1-ERRORS-2026-11-08-r1`; preserve graph errors, safe ProblemDetail and authentication/concealment | Settings-only 412/428 and precise 409 lifecycle/busy mappings in [F1](#adr005-conditional-settings-writes-f1). |

The other eight checkpoint revision IDs and `CT24-CALCULATION-2026-11-08-r2`
are unchanged. F4 adds a limitation/verification obligation to CT06.production r1,
not a new evidence rule or minimum sample size. All original IDs remain indexed;
only the replaced clauses above cease to govern. The five HARD edges remain intact.

<a id="adr005-r1r3-independent-review-corrections--9-november-2026"></a>

## R1–R3 independent review corrections — 9 November 2026

Original record: [ADR005 §16 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1164-L1189).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED.** Codex independently
selects these bounded corrections under the Project Leader's explicit
“CodeMastery — Resolve Independent Review Findings in PR #228” instruction.
Review evidence is the independent assessment of
`4d8ac216dc22fdf5fd44182ac88ea4ff1e3a23ec`, completed 9 November 2026, session
`01a1bddd-c749-7f53-9f59-6460e944ca3b`. It is local review evidence, not a
submitted GitHub approval or personal Leader/module review.

| Revision | Exact scope and predecessor |
| --- | --- |
| `CT06-ENABLEMENT-R1-2026-11-09-r1` | Amends only §13.1's `Set<String>` update input, parsing/comparison channel and conditional-failure wording. Both tag conditions reach [one guarded decision](#adr005-r1-one-guarded-http-precondition-decision). Retains `CT06-ENABLEMENT-2026-11-08-r2`, §15's `CT06-ENABLEMENT-N1-2026-11-08-r1`, lifecycle, schema, readiness, ABA semantics and all other clauses. |
| `CT18-B1-ERRORS-2026-11-09-r3` | Amends only `CT18-B1-ERRORS-2026-11-08-r2`'s settings 412 detail and adds explicit optional-header validation; preserves its envelope, native error binding, 428 and all other mappings. |
| `CT16-B1-NO-CONTENT-2026-11-09-r1` | Bounded extension of `CT16-2026-10-24-r1`'s JSON-only transport scope for the five existing §8.1 204 operations. Adds [no-content success mode](frontend.md#adr005-162-r2-bounded-ct16-no-content-transport-extension); preserves JSON callers, Auth/security and error/cancellation semantics. No new REST operation or response status. |
| `CT14-B1-COVERAGE-2026-11-09-r3` | Extends `CT14-B1-COVERAGE-2026-11-08-r2` and N1's B1-O17 with [B1-O18/O19](verification-and-evaluation.md#adr005-ct14-acceptance-oracles-and-direct-consumer-traceability) in existing suites only. No new test location, harness or whole Final approval. |

Original revisions, authority and historical assessments remain intact. These
replacements govern only their named scopes. All nine checkpoint approvals and
four prerequisite approval histories, five HARD edges, CT24 arithmetic, latest-
attempt policy and CT36 small-sample obligation are preserved. CT05.bindings r1
keeps its five 204 outcomes; its direct frontend consumer now requires the bounded
CT16 extension below. No implementation, deployment, release, risk acceptance,
GitHub approval, ruleset change, bypass or merge was authorized by this correction.
PR #228 was pending protected integration during the 9 November correction;
[its subsequent integration confirmation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L3-L7)
updates that historical state without waiving current review or implementation gates.

<a id="adr005-settings-put-validator-correction"></a>

## Settings PUT validator correction

Original record: [ADR005 §15 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1041-L1092).

**CT06-ENABLEMENT-N1-2026-11-08-r1 — DELEGATED_TECHNICAL_APPROVAL;
DELEGATED_APPROVED**, 8 November 2026. Authority is the Project Leader's explicit
instruction to fix N1 in PR #228, retain GET ETags/PUT If-Match, and commit/push only
the minimal contract correction. Codex records this bounded correction under that
instruction; no personal Leader/module review or GitHub approval is asserted.

**Finalization, 9 November 2026:** the existing five-file N1 draft and its
`CT06-ENABLEMENT-N1-2026-11-08-r1` identifier are retained. Codex independently
reviewed and finalized that work under the Leader's current explicit
**“CodeMastery — Fix N1 and Finalize PR #228”** instruction. The draft's 8 November
provenance is not a claim of a new personal Leader review or completed integration.

**Predecessor:** `CT06-ENABLEMENT-2026-11-08-r2`, recorded in §13 at
`f226799a8cd1b8dbdc4621d03fe9c879f155bbb5`. Its original approval, authority and
history remain intact. Only the successful-PUT validator clause and corresponding
frontend/CT14 handoff are corrected. The other eight Batch 1 checkpoint approvals,
CT03/CT14/CT18 prerequisite approval provenance, CT24 reuse, application signatures,
wire fields, failure mappings, history barrier and Course guard remain unchanged.

<a id="adr005-http-basis-and-minimal-correction"></a>

### HTTP basis and minimal correction

[RFC 9110 §9.3.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.3.4)
prohibits a validator in a successful PUT response when the request representation
was transformed. Here GCD normalization can change `2/4` into `1/2`, and the
canonical response includes Course identity absent from the request. Returning the
canonical body does not make a successful-PUT validator compliant.

GET continues to return the canonical representation and its strong ETag.
PUT continues to require If-Match, evaluated on fresh state inside the Course guard.
Its successful 200 still returns the canonical body and no-store, but no ETag,
Last-Modified or other validator field. No route, method, status or wire field is added.
This prohibition applies to the final HTTP response, including applicable filters
and ingress; omitting headers in the controller alone is insufficient evidence.
CT18 r2's 400/401/403/404/409/412/428/500 mappings and safe error behavior are retained;
this correction creates no new failure mapping or exception type.

After successful PUT, the client must obtain another successful authorized GET's
body and ETag as one current-generation snapshot before another update. The GET
may observe a concurrent writer's newer state. A freshly obtained tag may equal
the previous value for unchanged canonical state; it is not a monotonic revision.
The server still checks current If-Match, without a new mechanism to track whether
a particular client performed GET. No PUT is retried automatically. If the
follow-up GET fails, the successful PUT is not reported as rolled back; the client
has no usable write snapshot until a later GET succeeds. Existing session/Course/
generation isolation applies to that refresh and to both halves of the snapshot.

Omitting PUT validators and using the existing GET is the smallest correction.
Making PUT input identical to the stored representation would expand the wire
contract; adding a revision column or endpoint is unnecessary and not authorized.

<a id="adr011-authority-baseline-stacking-and-provenance"></a>

## Authority, baseline, stacking and provenance

Original record: [ADR011 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L3-L48).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 12 November 2026
(Asia/Ho_Chi_Minh), under the same explicit Project Leader instruction as
[ADR010](assessment.md): **“CodeMastery — Batch 5 & Batch 6
Contract Approval, Two-PR Delivery & GitHub Synchronization”**. Claude Code
technically approves the eligible Batch 6 checkpoints and the strictly necessary
compatible slices below. This is not personal Leader approval, module-owner review
or a GitHub approving review. Implementation, merge, protection bypass, deployment,
spending and residual-risk acceptance are excluded; amendments of effective
approvals stay reserved to the Leader (one such recommendation is isolated in §17).
The Leader's implementation-start authorization recorded in ADR010 §1 applies to
the Batch 6 consumers once their contracts and start prerequisites are satisfied.

**Stacked on ADR010.** Starting `origin/main` is
**921801cef9919e5290f5d08f09699b227bc32c6b**. This record is prepared on top of the
open Batch 5 branch (PR #235, head `056cc276df8d7a476424c18664b4c06c6615e849`
at preparation; after #235 was rebased onto `52bdb8d` and corrected, this record was
restacked on its head `19ce6e0` without content change, see §19),
because CT33.insights (§14) names learners through
`CT01-LEARNER-NAMES-2026-11-12-r1`, which ADR010 §3.1 introduces. That is the only
Batch 6 dependency on Batch 5; every other decision here is independent of it.
Until PR #235 is integrated, the learner-name element of CT33.insights is not
effective on `main`, and this record must not be integrated before ADR010.

Planning sources: `run-20261108-135024/BATCH-06.md` and the verified
`verification-20261108-151823/` roadmap, dependency traceability and
`registers/revised-plan.json` (via `local_ids`). Historical **CR-2/CR-6 are not
Batch 6**. Verified membership: **CP-047–CP-063, seventeen checkpoints, six Issues**;
nothing is rebucketed. Leader register items: **LD-11** (CT22.atomic before
CT08.execution, decided jointly) is honoured by ordering both in this one record;
the owners' joint review it asks for remains a review gate. **LD-12(a)** (decision
effects inside the quiz transaction) is decided in §5. **LD-12(e)** is answered only
to the extent that CT33.results serves the map and insights; reporting stays CT13.

Inspected in addition to ADR010's sources: requirements §5.3; architecture §§4.7/6/7,
US-03/04/06/07/14; ADR001 §§6–9/12/14; ADR005 §§3–7/13 (CT40, CT05, CT06, guards,
threshold freeze, small-sample limitation); ADR006 §§3–4/7; ADR007 §§3/8–13 (guards,
attempt lifecycle, evidence schema); ADR008 §§5–6; adaptive-learning §§4–19; the
implemented `MasteryCalculator`, `MasteryStateClassifier`, `MasteryState`,
`RecommendationType`, `PathRecommendation`, `LearnerSkillMastery` and
`DifficultyLevel`; the empty decision/recommendation/listener/query scaffolds,
`PracticeDifficultyProvider`, `LessonProgressService` and frontend mastery and
insight presentation models; V002–V005; live Issues and Project #3. Known AI use:
Claude Code (Anthropic) authored this record; no AI runtime is added.

<a id="adr011-inventory-dependency-order-and-dispositions"></a>

## Inventory, dependency order and dispositions

Original record: [ADR011 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L49-L83).

All seventeen checkpoints are **DELEGATED_APPROVED** in the stated scopes.

| CP | Checkpoint / Issue | Revision | Section | Satisfied prerequisites |
| --- | --- | --- | --- | --- |
| CP-047 | CT07.difficulty / [#48](https://github.com/chi-thanh-nguyen/codemastery/issues/48) | `CT07-DIFFICULTY-2026-11-12-r1` | §8 | V004 difficulty catalogue; CP-051 informational |
| CP-048 | CT25.scope / [#141](https://github.com/chi-thanh-nguyen/codemastery/issues/141) | `CT25-SCOPE-2026-11-12-r1` | §11 | CP-005 informational |
| CP-049 | CT25.skip / #141 | `CT25-SKIP-2026-11-12-r1` | §11 | CT22.progress r1 canonical next |
| CP-050 | CT24.decision / [#25](https://github.com/chi-thanh-nguyen/codemastery/issues/25) | `CT24-DECISION-2026-11-12-r1` | §6 | CP-006 (consumed policy/readiness only) |
| CP-051 | CT07.routing / #48 | `CT07-ROUTING-2026-11-12-r1` | §7 | CP-006 (consumed readiness only) |
| CP-052 | CT22.atomic / [#43](https://github.com/chi-thanh-nguyen/codemastery/issues/43) | `CT22-ATOMIC-2026-11-12-r1` | §3 | CP-011 progress semantics |
| CP-053 | CT25.init / #141 | `CT25-INIT-2026-11-12-r1` | §11 | CP-048, CP-006 |
| CP-054 | CT07.reasons / #48 | `CT07-REASONS-2026-11-12-r1` | §9 | CP-051 |
| CP-055 | CT07.binding-oracles / #48 | `CT07-BINDING-ORACLES-2026-11-12-r1` | §10 | CP-050, CP-051, CP-047; CP-002 compatible |
| CP-056 | CT33.map / [#149](https://github.com/chi-thanh-nguyen/codemastery/issues/149) | `CT33-MAP-2026-11-12-r1` | §13 | CP-005, CP-008; CP-006 informational |
| CP-057 | CT08.execution / [#49](https://github.com/chi-thanh-nguyen/codemastery/issues/49) | `CT08-EXECUTION-2026-11-12-r1` | §4 | CP-027, CP-052, CP-006; CP-050 (applies) |
| CP-058 | CT25.binding / #141 | `CT25-BINDING-2026-11-12-r1` | §11 | CP-053, CP-049; CP-027, CP-024 (both apply) |
| CP-059 | CT33.results / #149 | `CT33-RESULTS-2026-11-12-r1` | §12 | CP-026 |
| CP-060 | CT08.failure / #49 | `CT08-FAILURE-2026-11-12-r1` | §5 | CP-057 |
| CP-061 | CT33.insights / #149 | `CT33-INSIGHTS-2026-11-12-r1` | §14 | CP-059; ADR010 §3.1 (pending integration at the 12 November baseline) |
| CP-062 | CT08.verification-plan / #49 | `CT08-VERIFICATION-PLAN-2026-11-12-r1` | §16 | CP-060 |
| CP-063 | CT33.rest / #149 | `CT33-REST-2026-11-12-r1` | §15 | CP-056, CP-061; CP-054 (applies) |

All thirty verified relationships into Batch 6 (20 HARD, 7 CONDITIONAL, 3
INFORMATIONAL) are covered: their HARD sources in Batches 1–3
(CP-005/006/008/011/026/027) are effective on `main`; the seven conditional edges
apply as marked and are satisfied by Batches 1–3 or by this record. The verified
register has no Batch 5 → Batch 6 edge; the stacking in §1 comes only from the
learner-name prerequisite. CT40.lesson-read
r1 (CP-002) stays compatible: Batch 6 reads canonical identities through §3's
Course states, which carry the same ordering and publication semantics. No HARD
predecessor is pending. CT29 (recommendation notifications), CT36.F evaluation data
and CT13 reporting remain later batches.

<a id="adr011-ct08execution"></a>

## CT08.execution

Original record: [ADR011 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L129-L201).

**Selected mechanism: synchronous, in-transaction event handling.** Inside the
existing guarded unit of `AttemptService.submit` and `AttemptService.finalizeExpired`
(ADR007 §§3.1/9/10), after grading, answers and terminal fields are written and
flushed, Assessment builds the ADR007 §12 `QuizSubmittedEvent` from the persisted
rows and publishes it with Spring's `ApplicationEventPublisher.publishEvent`.
Adaptive's existing `QuizSubmittedEventListener` handles it with a plain
`@EventListener` method: same thread, same transaction. No `@Async`, no
`@TransactionalEventListener`, no `REQUIRES_NEW`, no asynchronous multicaster, queue,
outbox or broker. The publication path (`AttemptService` and `QuizSubmittedEvent`)
imports no Adaptive type and calls no Adaptive service. This does not change
Assessment's existing approved uses of Adaptive's `SkillGraphService` for question
tagging and quiz scope validation (ADR005 §3.2, ADR007 §4), nor the Assessment-owned
port of §8 that Adaptive implements.

**Exactly one subscriber.** This record approves one subscriber of
`QuizSubmittedEvent`: Adaptive's `QuizSubmittedEventListener`. Spring would run any
other plain `@EventListener` for the same event in the same thread and transaction,
so its failure would also fail the submission. No other subscriber, including a
CT28 or other Interaction consumer (Batch 7), may be registered until its own
contract approves its phase (in-transaction, before-commit or after-commit),
transaction participation and failure semantics. Such a contract must not weaken
§5's all-or-nothing unit, must not make a quiz submission depend on that
subscriber unless it says so explicitly, and must not create effects that commit
when this unit rolls back. Tests assert that the event has exactly the approved
subscriber set (B6-V04).

Rejected: after-commit or asynchronous handling (quiz results could commit without
mastery, requiring an outbox or ledger the schema lacks), and a direct Assessment →
Adaptive call (breaks the approved event decoupling). The selected model gives one
PostgreSQL transaction for **quiz result, mastery, Lesson progress and recommendation
history**: all commit or none do. This is a deliberate broader atomicity than the
architecture's minimum, and it couples submission availability to Adaptive
correctness (§5).

**Lock order** (extends ADR005 §13.3): Course root (held by the guard) → Quiz →
Attempt → AttemptAnswers → Adaptive `learner_skill_masteries` rows → Course Enrollment
row → `lesson_progress` rows → `path_recommendations` inserts. Graph, mapping and
question data are stable because their writers take the same root. Same-Course
processing is serialized; different Courses share no rows.

**Orchestration** in `MasteryUpdateService.applySubmittedEvidence(QuizSubmittedEvent)`
and `AdaptiveDecisionService` (existing files):

1. Check an active read-write READ COMMITTED transaction; obtain
   `readExecutionState(courseId, learnerId)` (§3).
2. Null `adaptiveSettings` (unconfigured Course): **no Adaptive effect**; return.
   A malformed stored policy is an integrity failure.
3. Validate that every event skill belongs to the Course (own repositories).
4. Read `AttemptService.readLatestSkillEvidence` (§12) for the assessed skills in
   the same transaction. It sees the just-flushed Attempt and returns, per skill,
   the latest eligible attempt by ADR005 §6.1's tuple.
5. Classify each assessed skill with the existing calculator and classifier under
   the policy; insert or update its mastery row. Unassessed skills are untouched.
6. Effects only when membership is `active`/`completed` **and** the Course is
   effectively adaptive. The stored `adaptiveEnabled` is checked first; only when it
   is true is ADR005 §7.2 readiness re-evaluated now, from §3's published Lessons,
   Adaptive's graph and mappings, and Assessment coverage read by the
   execution-only companion of ADR005 §3.3 in existing `QuestionBankService`:
   `public CoverageSnapshot readCoverageForExecution(UUID courseId, Set<UUID> skillIds)`
   (same semantics, no actor, §12's execution-scope precondition, Adaptive
   execution caller only). A disabled Course therefore runs no readiness,
   coverage, decision, progress or recommendation code.
7. Decide with §6's engine; apply test-out Lessons through `applyMasterySkips`;
   insert recommendation rows (§§7, 9).

Disabled or not-ready Courses still get step 5 (ADR005 §7.2, US-06). A `left` or
`none` membership gets step 5 only. Manual assignment grading never reaches this path.
No notification is created here: CT29 decides any later recommendation event.
Manual and automatic submissions follow the same path; the recommendation time is the
processing instant (§9), while evidence order keeps ADR007's logical `submitted_at`.

<a id="adr011-ct08failure"></a>

## CT08.failure

Original record: [ADR011 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L202-L354).

- **Visibility.** Any exception in steps 1–7 propagates through the publisher; the
  whole unit rolls back, including the quiz result. Manual submission returns the
  existing safe 500 and the Attempt stays active if not yet expired; the learner may
  deliberately resubmit. An overdue Attempt is retried only by ADR007 §10's next
  scheduler pass. Repeated failure stays visible as overdue attempts plus safe logs
  with correlation IDs (no answers, keys or reasons). The failure classes, recovery
  path and risk disposition follow below.
- **Answer durability under rollback.** A manual POST submit writes the supplied
  masks, grading, terminal fields and every Adaptive effect in this one unit
  (ADR007 §9 and §4 above). When the unit rolls back, the masks sent in that POST
  roll back as well, and the Attempt keeps only its **last committed saved masks**:
  those of the latest committed answer save, or the all-false masks captured at
  start. If the learner does not submit successfully before `expiresAt`, ADR007
  §10's finalizer grades those saved masks once the cause is removed. The stored
  result can then be lower than the answers the learner sent. It is immutable
  submitted evidence: mastery is classified from it (for example Weak instead of
  Mastered), the test-out it would have earned does not happen, and remedial or
  continue recommendations follow from it. No regrade or repair operation exists.
- **Mitigation: save before submit** (client obligation on existing operations).
  The quiz-taking client (`useQuizAttempt.ts` and `quizApi.ts`) performs every
  Submit as two steps of one user action: first the approved answer save (ADR007
  §9 `PUT` with the complete current mask set), then, only after that save returned
  200, the POST submit with the same set. Answer saves run no grading, event or
  Adaptive code, so they keep committing while an Adaptive failure blocks
  submission. If the save fails, is rejected or its outcome is unknown, the client
  does not send the POST: it keeps the local answers, reads the Attempt (ADR007 §11
  GET) to show its current state (active, overdue or already submitted) and reports
  the failure before the learner's next deliberate Submit. There is no automatic
  retry. **Conditional guarantee:** a committed save of masks M protects M across
  this POST's rollback only if no intervening accepted writer changes the saved
  masks and no other terminal submission commits. The two HTTP requests are two
  transactions; the Course root does not lock them as a pair. A later finalization
  has the same per-question correctness and score as a successful submit of M only
  while M remains the latest committed saved set until finalization and no other
  submission has already made the Attempt terminal. Grading uses immutable keys;
  finalization records `submitted_at = expiresAt`. This does not promise identical
  mastery, test-out or recommendations: the latest-evidence tuple, other quiz
  evidence, current progress and routing inputs can differ by processing time.

  **Intervening writer:** A saves M (200), B saves N (200), A submits M and Adaptive
  fails: A's POST rolls back to N, not M. If N is still the latest committed set
  when the scheduler finalizes, it grades N. Its score/correctness may differ from
  M, and the committed evidence selected by §4 step 4 drives mastery, test-out and
  recommendations (possibly Weak/no skip/remedial instead of Mastered/skip).
  A later accepted save can change the set again; an independently committed
  terminal submission is retained. A rollback undoes only its own transaction.

  **Limit:** nothing protects a particular tab's save from another accepted writer,
  answers changed after the latest committed save, or a save that failed, timed
  out, was never sent, arrived at or after `expiresAt` (409), or was lost with the
  browser or connection. After failure/unknown outcome the client reads the Attempt
  before another deliberate action; if it shows N, it presents that server state
  without claiming M is durable or automatically resaving M over N. Local unsaved
  answers may be retained for explicit reconciliation while the view/session is
  current. Client-side saving reduces this exposure; it cannot remove it. Periodic
  saves narrow one client's unsaved window but provide no cross-client isolation
  and are not required here. ADR007's last-accepted-save and repeated-submit rules
  remain unchanged; no revision token, optimistic lock or schema change is added.
- **Duplicates.** A committed submission publishes exactly one event inside its
  own transaction; a repeated submit or finalize of a submitted Attempt publishes
  none (ADR007 §9/§10). Processing is idempotent anyway: states are recomputed from
  latest evidence, only incomplete Lessons can be tested out, and an unchanged
  recommendation is not reinserted (§7).
- **Replay and retry.** No automatic retry, outbox, ledger, replay job or endpoint.
  A restored backup contains only committed, mutually consistent states. Re-enabling
  a Course does not catch up routing (ADR005 §13.2); the next submission evaluates
  test-out over all Lessons.
- **Ordering.** An overdue Attempt finalized after a newer submission cannot regress
  a skill: step 4 always selects the newest evidence by the tuple.
- **Consistency.** Readers see either the state before or after the whole unit.
  Reported success always follows commit. A non-advancing or regressing
  recommendation clock (§9) is a safe 500 with rollback.
- **Unconfigured Courses.** With no stored policy, ADR005 §7.2 forbids a mastery
  update, so none is made and none is claimed; the quiz result still commits,
  because quizzes are core scope (§4.4) for non-adaptive Courses too. Under ADR005
  §13.2 a first policy cannot be set once submitted history exists, so an Instructor
  who wants adaptation must configure it before learners submit. This consequence of
  the effective freeze is recorded, not changed.
- **Failure classes.** *Transient* failures (lock or statement deadline,
  connection loss, unavailable database) roll back the unit like any other failure;
  the same Attempt can succeed on the learner's deliberate resubmission or the next
  scheduler pass without any other change. *Deterministic* failures (malformed stored
  policy, corrupt graph or mapping, cross-Course or incomplete evidence, an engine
  invariant violation, a persistent clock fault, a code defect) fail identically on
  every retry. Nothing distinguishes them automatically and nothing assumes
  progress: an unchanged cause yields an unchanged rollback.
- **Identification.** Each failed run logs one safe structured record with the
  correlation ID, Attempt and Course IDs, manual or scheduler trigger, the failing
  orchestration step (1–7 of §4, or the Assessment write before publication) and
  the exception class, never answers, keys, reasons or names. A deterministic failure
  shows up as the same Attempt failing on consecutive scheduler passes, or repeated
  manual 500s in one Course, while other Courses keep committing (ADR007 §10 pages
  past failed candidates). No new metric, alert, threshold or endpoint is approved.
- **Recovery path** (the CT08 path that ADR005 §13.2 anticipated). Because a failed
  run commits nothing, there is no partial effect to undo and no replay to run.
  Recovery means removing the cause through an already approved route, then letting
  the ordinary paths re-execute: (a) a code or configuration defect is fixed by a
  normal reviewed change, CI and an authorized deployment; (b) Course data that an
  approved operation can correct (graph, mapping, question or settings commands
  under ADR005's guard) is corrected by its owner through that operation; (c) a
  failure in step 6 or 7 (readiness or coverage evaluation, the decision engine,
  test-out writes, recommendation inserts or §9's recommendation clock check) stops
  occurring once the owning Instructor disables adaptive mode through the approved
  settings operation (ADR005 §13.1–13.2: GET for the ETag, then PUT with
  `adaptiveEnabled=false` and the unchanged policy). Route (c) exists only while the
  stored policy is valid, because the settings read and every update require one;
  it can meet the settings entry's NOWAIT 409 while submissions hold the root and
  is then repeated deliberately. Because step 6 checks the stored flag first, a
  disabled Course commits submissions with mastery only. This uses an approved
  configuration operation, not a bypass of the unit. Route (c) does **not** avoid
  failures in steps 1–5 (a malformed stored policy, foreign or incomplete
  evidence, classification, mastery writes, a missing execution scope); those need
  route (a) or (b) or have no approved repair. While disabled, learners see no
  current recommendation (§15) and earn no test-out; re-enabling revalidates
  readiness only (ADR005 §13.2), and effects resume at the next submission without
  catch-up. After the cause is removed, the next scheduler pass finalizes overdue
  Attempts and learners resubmit active ones. Recomputation from latest evidence,
  test-out of incomplete Lessons only and §7's de-duplication give exactly one set of effects. **No** manual
  database edit, replay job, skip flag or bypass of the unit is approved. A cause
  that no approved operation can correct (for example a malformed stored policy,
  which ADR005 §7.1 does not allow to be cleared) has **no approved repair path**
  and needs the separately approved repair capability that ADR005 §13.2 already
  names; none is introduced here.
- **Ownership and resumption evidence.** The Adaptive owner diagnoses the run; the
  Course or Assessment owner corrects data in their module; deployment follows its
  own gates; any new repair capability needs a Leader decision. Normal execution is
  considered resumed only when the blocked Attempts actually commit through the
  ordinary paths. A code fix must carry B6-V03's failure-then-recovery case passing
  on the exact revision.
- **Scheduler behavior.** ADR007 §10 is unchanged: one transaction per candidate,
  continue after a rollback, rediscover on the next pass. No backoff, quarantine,
  poison list or retry counter is introduced; a deterministically failing candidate
  costs one guarded transaction per pass until the cause is removed.
- **Trade-off and risk disposition.** The *architectural trade-off*, one atomic
  unit chosen over silent divergence between results and mastery, is a technical
  decision within this delegation. The *operational consequences* are residual
  risk: (1) a deterministic Adaptive failure stops quiz submission in the affected
  Course until the cause is removed; the only in-product relief is route (c), which
  covers step 6–7 failures only and needs a valid stored policy; (2) an Attempt
  that expires while submission is blocked is finalized from its last committed
  saved masks, which may be another tab's accepted set even after this tab received
  a successful save; overwritten or never-committed answers are not protected.
  The resulting immutable evidence drives mastery, test-out and recommendations;
  the save-before-submit obligation reduces unsaved-answer exposure but gives no
  cross-client isolation. Both are
  **PENDING_LEADER_RISK_ACCEPTANCE** before integrated quiz/adaptive behavior is
  exposed to users. The Leader's decision required: accept these risks, or
  authorize a separately approved mitigation (for example a submission degraded
  mode, a repair or regrade capability, or mandatory periodic answer saving). No
  acceptance is recorded or implied here.

<a id="adr011-ct24decision"></a>

## CT24.decision

Original record: [ADR011 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L355-L385).

The decision callable is pure (no I/O, clock or persistence) in existing
`modules/adaptive/application/decision/AdaptiveDecisionEngine.java`; its output is
the existing domain file `modules/adaptive/domain/model/AdaptiveDecision.java`:

```java
public AdaptiveDecision decide(DecisionContext context);
public record DecisionContext(UUID courseId, UUID learnerId, List<LessonInput> lessons,
        Map<UUID, MasteryState> masteryBySkill, List<PrerequisiteInput> prerequisites,
        Map<UUID, String> skillNames) {}
public record LessonInput(UUID lessonId, boolean completed, Set<UUID> skillIds) {}
public record PrerequisiteInput(UUID skillId, UUID prerequisiteSkillId) {}

public record AdaptiveDecision(List<UUID> testOutLessonIds, List<Recommendation> recommendations) {
    public record Recommendation(RecommendationType type, UUID targetLessonId, String reason) {}
}
```

`DecisionContext`, `LessonInput` and `PrerequisiteInput` are nested in the engine.
Inputs are non-null and deep-copied: `lessons` are the published Lessons in canonical
order with unique IDs; `masteryBySkill` holds **every** Course skill (absent rows are
`UNKNOWN`); every referenced skill exists in it and in `skillNames`. Invalid input →
`IllegalArgumentException`. Output: test-out IDs in canonical order; recommendations
are the `SKIP` drafts in that order followed by at most one `REMEDIAL` or `CONTINUE`
draft. `NextLessonResolver` and `RecommendationReasonBuilder` hold the engine's pure
helpers; `PracticeDifficultySelector` is §8. In execution the engine is called only
when §4 step 6 holds; §15's learner reads also call it, read-only, to test whether
the current row is still valid. Doubles conforming to these records may support local tests; integrated
behavior needs the real engine.

<a id="adr011-ct07routing"></a>

## CT07.routing

Original record: [ADR011 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L386-L434).

For one learner and Course, with Λ the published Lessons in canonical order, M(l)
the skills mapped to Lesson l, state(s) the stored state (absent → Unknown) and
pre(s) the direct prerequisites of s (edge s → p):

1. **Test-out.** T = Lessons l in Λ with completed(l) false, M(l) non-empty and every
   s in M(l) `Mastered`. Apply T (§3) and record one `skip` per Lesson. Λ′ is Λ with
   T completed.
2. **Remedial.** Order the `Weak` skills by (the smallest canonical index of a Lesson
   in Λ mapped to the skill, or last if none; then lowercase UUID). For each Weak s in
   that order, its candidates are prerequisites p with state(p) ≠ `Mastered` that
   have at least one Lesson in Λ. The target of p is the first Lesson in Λ′ mapped to
   p that is incomplete, else the first Lesson in Λ mapped to p (review). Order
   candidates by (target index, lowercase UUID). The first s with a candidate gives
   `remedial` to that candidate's target. Only direct prerequisites are used.
3. **Continue.** Otherwise, if N, the first incomplete Lesson in Λ′, exists:
   `continue` to N.
4. Otherwise no `continue`/`remedial` row (nothing remains and nothing is Weak with
   a mapped unmastered prerequisite).

Completion alone does not suppress step 2: even if every published Lesson is
completed, a Weak skill with a mapped unmastered prerequisite still selects a
completed remedial review target. Only all-completed **and no remedial candidate**
yields no draft. This preserves the distinction between progress and mastery.

The current recommendation of an Enrollment is its `continue`/`remedial` row with
the greatest `recommended_at`. §9 makes every processing run's instant strictly
later than all earlier rows of that Enrollment, and a run inserts at most one
`continue`/`remedial` row, so this row is unique and never chosen by a random UUID.
Finding two such rows with the same greatest instant is an integrity failure (500),
not a tie to break. A new `continue` or
`remedial` draft is inserted only if no current recommendation exists or it differs
in type, target or reason. `skip` rows are always inserted for newly tested-out Lessons.
The current row is history's latest guidance, not a promise that it still applies:
learners see it only through §15's validity rule.

**Prerequisite warning** (US-06): for Lesson l, the warning skills are the
prerequisites p of any s in M(l) with state(p) ≠ `Mastered` and p not in M(l),
in §9's name order. They are guidance only.

**Invariants and missing inputs.** Canonical order is never rewritten; no access is
ever blocked by mastery; Unknown never triggers remedial and counts as unmastered;
unmapped Lessons are never tested out but can be N; skills or prerequisites without
published Lessons cannot be targets; hidden Lessons never appear. Effects require
§4 step 6; otherwise no rows are written. Corrupt persisted graph or mappings are
integrity failures (ADR005 §4.1), while an unmet readiness predicate means no effects.
Rule-based only, scoped to one Course, no numeric threshold beyond ADR005's policy.

<a id="adr011-ct07difficulty"></a>

## CT07.difficulty

Original record: [ADR011 §8 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L435-L478).

Categorical mapping, in existing `PracticeDifficultySelector.java`:
`UNKNOWN → EASY`, `WEAK → EASY`, `LEARNING → MEDIUM`, `MASTERED → HARD`. Unknown starts
like a beginner (US-03 skip semantics); the three evidence-backed states rise with
competence. No numeric threshold is added.

**U06 binding.** Existing Assessment port `modules/assessment/application/port/PracticeDifficultyProvider.java`:

```java
public interface PracticeDifficultyProvider {
    DifficultyLevel targetDifficulty(UUID courseId, UUID skillId);
}
```

Assessment owns the port and `DifficultyLevel`; Adaptive's `PracticeDifficultySelector`
is the only implementation. The port takes **no learner argument**: it answers only
for the trusted current Learner, so no caller can read another learner's mastery
through it. Before any read the implementation requires, in order: an actual
read-write READ COMMITTED transaction (it runs inside a Learner attempt-start unit),
otherwise `IllegalStateException`; the CT01 `requireCurrentIdentity()` with role
Learner and CT03 `requireLearnerCourseAccess(courseId)`, propagating their
401/403/404 outcomes; and that the skill belongs to the Course (own repository),
otherwise `IllegalArgumentException`. It then reads only that learner's own row
(absent → `UNKNOWN`). The port reads no Assessment data, and the scheduler path,
which has no current identity, can never use it. **Caller allowlist:** there is no
approved production caller until the Leader-reserved amendment below is decided; if
it is approved, the only caller is `QuestionSelectionService` inside
`AttemptService.start`'s Learner guard. Allowlist tests prove that no other code
calls the port.

**Selection rule** for a future practice consumer in existing `QuestionSelectionService`:
input is the candidate Questions (ID, skill, difficulty, membership position) and the
target per skill; output, per skill, the candidates at the target difficulty, falling
back in the order EASY→MEDIUM→HARD for EASY, MEDIUM→EASY→HARD for MEDIUM and
HARD→MEDIUM→EASY for HARD; membership order kept; no randomness or count cap.

**Consumption boundary.** ADR007's CT04.start captures **every** membership Question
and CT08.evidence verifies complete membership, so applying this selection at attempt
start would amend two effective approvals. That amendment is Leader-reserved and is
recommended in §17. Until then AS07 may publish the port and implement the pure rule
with tests; adaptive question capture stays blocked. Next-lesson adaptation (§7)
already satisfies §5.3's “difficulty **or** next lesson” requirement.

<a id="adr011-ct07reasons"></a>

## CT07.reasons

Original record: [ADR011 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L479-L515).

Each persisted row keeps type, target Lesson, reason and time (V005). Reasons are
fixed English templates, so every row traces to exactly one §7 rule; skill names are
inserted verbatim in double quotes, multiple names in name order and joined with
“, ”. Names are snapshots: later renames do not change history.

**Name order** (reasons here and §7's warnings). Skills are compared by their stored
name with Java `String.compareTo`: lexicographic order of UTF-16 code units,
case-sensitive (`"Z"` before `"a"`), with no Unicode normalization (`"é"` as one code
point and `"e"` plus a combining accent are different strings), no trimming, no
locale and no database collation. Equal names are ordered by lowercase canonical
UUID text, again with `String.compareTo`. The order is computed in the application,
never by SQL `ORDER BY`, so it does not depend on PostgreSQL collation or the host
locale.

| Rule | Type | Reason template |
| --- | --- | --- |
| §7.1 | `skip` | `Tested out: you have mastered every skill in this lesson ({names}).` |
| §7.2 | `remedial` | `Review this lesson first: your skill "{weak}" is Weak and its prerequisite "{prerequisite}" is not yet Mastered.` |
| §7.3 | `continue` | `Continue with the next lesson in the course order.` |

`recommended_at` is one server instant per processing run from a `Clock` injected into
`AdaptiveDecisionService` (UTC; tests fixed; no shared bean, ADR008 §6), truncated to
microseconds and sampled after the root is held. When a run inserts any row for an
Enrollment, that instant must be **strictly later** than the Enrollment's latest
existing `recommended_at`; equal or earlier is a non-advancing or regressing clock:
safe 500 and rollback of the whole unit (§5). The server never adjusts or fabricates
a time. Same-Course runs serialize on the root, so each compares against the
previous committed run. Tests with a fixed clock must advance it between runs that
insert rows. All rows of one run share its instant; history therefore orders by
`recommended_at` descending, then `continue`/`remedial` before `skip`, then target
Lesson lowercase UUID ascending. This is deterministic and needs no column. Rows are
created only by §4. Reads present reasons verbatim. Because ADR005 §13.4's latest-attempt
policy reacts to small samples, learner and Instructor screens must state:
“Mastery states reflect the latest submitted quiz evidence for each skill.”

<a id="adr011-ct25--placement-diagnostic"></a>

## CT25 — placement diagnostic

Original record: [ADR011 §11 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L547-L599).

- **CT25.scope.** The scope of a diagnostic Quiz is the set of skills of its captured
  Questions. Instructors define it through CT23 composition; no full-coverage rule.
- **CT25.init.** Diagnostic evidence is ordinary eligible evidence (ADR005 §6.1).
  §4 classifies every in-scope skill (each has at least one question) to `Weak`,
  `Learning` or `Mastered`; out-of-scope skills keep their state (Unknown when no row).
  Only the four approved states exist. Routing then runs as §7, so the Mastery Map
  shows the result as soon as the submission commits. A Course with null policy
  initializes nothing.
- **CT25.skip.** Skipping is a client navigation, not a server write: the learner
  starts on the canonical path (CT22.progress `nextLessonId`). No mastery, progress or
  recommendation row is written, so states stay Unknown. Because the offer condition
  still holds, the offer reappears on later visits until mastery data exists, as US-03
  states; the client may hide it for the current view only.
- **CT25.binding.** Start uses CT04 unchanged except the gate ADR007 §8 reserved for
  CT25: in `AttemptService.start`, a `diagnostic` Quiz is 409 if the learner has any
  attempt on another diagnostic Quiz of the Course or a submitted attempt on this
  one; an active attempt on this one resumes (200). The receiver is the same
  `QuizSubmittedEvent` path (§4; U35), with no extra REST (U19).

  **Exposure.** The server, not the client, names the Quiz to offer, so that an
  offer never leads to a 409 that the snapshot already predicts. Assessment adds, in
  existing `AttemptService.java`:

  ```java
  public UUID readMyPlacementQuizId(UUID courseId);
  ```

  It applies CT03 `requireLearnerCourseAccess(courseId)`, reads only the trusted
  current Learner, joins the caller's REPEATABLE READ read-only transaction, samples
  server time once and returns, applying exactly the start gate above to that
  snapshot:

  1. if the learner has any attempt on a diagnostic Quiz of the Course (the gate
     keeps them all on one Quiz): that Quiz's ID only when it has no submitted
     attempt, exactly one unsubmitted attempt with now < `expiresAt`, and the Quiz is
     currently published (start then resumes it with 200); otherwise `null`
     (overdue pending finalization, already submitted, or hidden);
  2. otherwise the first currently published diagnostic Quiz in CT23's learner
     list order (title `COLLATE "C"`, then UUID); `null` when there is none.

  Its only caller is Adaptive's existing `PlacementDiagnosticService`, composing
  §15's guidance. Guidance returns `placementQuizId` and `placementOffered`, which is
  true exactly when membership is active/completed, the stored `adaptiveEnabled` is
  true, a policy is stored, the Course has at least one skill, the learner has no
  mastery row for any Course skill **and** `placementQuizId` is non-null; otherwise
  `placementQuizId` is null. The client offers only that Quiz and starts it through
  CT04; it applies no selection of its own. A state change between the read and the
  start (expiry, hiding, another tab) still yields start's normal 409 or 404, and
  the client then reloads guidance. The one-time diagnostic invariant and the
  attempt lifecycle are unchanged.

<a id="adr011-ct33results"></a>

## CT33.results

Original record: [ADR011 §12 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L600-L672).

Assessment-owned reads in existing `AttemptService.java`, nested records:

```java
public LatestSkillEvidence readLatestSkillEvidence(UUID courseId, UUID learnerId, Set<UUID> skillIds);
public record LatestSkillEvidence(UUID courseId, UUID learnerId, Map<UUID, SkillEvidence> bySkill) {}
public record SkillEvidence(UUID skillId, UUID attemptId, UUID quizId, int attemptNumber,
        Instant startedAt, Instant submittedAt, int correctCount, int totalCount,
        BigDecimal scorePercentage) {}
public LatestSkillEvidence readMyLatestSkillEvidence(UUID courseId, Set<UUID> skillIds);
public LatestSkillEvidence readOwnedLatestSkillEvidence(UUID courseId, UUID learnerId, Set<UUID> skillIds);

public PageResponse<LearnerAttemptSummary> listLearnerAttemptsForOwner(UUID courseId, UUID learnerId,
        int page, int size);
public record LearnerAttemptSummary(UUID attemptId, UUID quizId, String quizTitle, String quizKind,
        int attemptNumber, Instant submittedAt, BigDecimal scorePercentage) {}
```

`readLatestSkillEvidence`: for each requested skill, the learner's latest submitted
attempt on a Course Quiz that captured a Question of that skill, by ADR005 §6.1's
tuple; counts from captured `is_correct`; percentage = correct/total × 100, HALF_UP,
two decimals (consistent with AS04). Skills without evidence are absent. A submitted
attempt with missing or null correctness is an integrity failure.

**Access boundary.** The three evidence reads share that semantics but not their
admission, so none is a general read of an arbitrary learner:

- `readLatestSkillEvidence` is **execution-only and actorless**. Its only caller is
  Adaptive's `MasteryUpdateService` in §4 step 4. It first verifies the
  execution-scope precondition below, otherwise `IllegalStateException` (safe 500)
  before any query. `learnerId` comes from the event's persisted Attempt.
- `readMyLatestSkillEvidence` applies CT03 `requireLearnerCourseAccess(courseId)`
  and reads only the trusted current Learner from CT01 `requireCurrentIdentity()`;
  no learner ID is accepted. Its caller is §13's learner map.
- `readOwnedLatestSkillEvidence` applies CT03 `requireCourseOwnership(courseId)`.
  Its callers are §§13–14's owner reads, which must first obtain
  `readOwnedLearnerState` (active/completed Enrollment, else 404) in the same
  transaction, exactly as for `listLearnerAttemptsForOwner`.

**Execution-scope precondition** (`readLatestSkillEvidence` and §4's
`QuestionBankService.readCoverageForExecution`, both in Assessment's
`application/service` package). Assessment cannot inspect Course's lock, and Course
exports no lock handle (ADR005 §5), so Assessment proves the held root through its
own position in the call chain. `AttemptService.submit` and `finalizeExpired` pass
their work to Course's guard as a callback (ADR007 §3.1), and Course invokes that
callback only after it holds this Course's root with `FOR UPDATE` and has rechecked
admission; the lock lasts until the transaction ends. As the callback's first
action, `AttemptService` binds an Assessment-private marker naming that Course ID to
the current thread and transaction (Spring
`TransactionSynchronizationManager.bindResource` under a key held by a
package-private nested type of `AttemptService`), and unbinds it in a `finally`
block before the callback returns; a transaction-completion synchronization unbinds
it as a backstop. Each guarded read requires, before any query: an actual
read-write transaction at READ COMMITTED, and the marker bound for exactly the
requested `courseId`. A bound marker therefore implies that the caller runs inside
that callback on that thread, with the root held. It cannot leak to another thread
(the binding is thread-local), to a later transaction (unbound before the callback
returns) or to another Course (the ID must match). `start`, answer saves and every
other path never bind it. Course adds no method, and Assessment reads no Course
lock, marker or internal type. The marker grants nothing by itself: only code
running inside the callback, that is the publication → listener path, can observe
it, and the caller allowlist tests still apply.

Both admitted reads join the caller's REPEATABLE READ read-only transaction. No
controller, scheduler, other module or other Adaptive service may call any of them;
tests prove that allowlist and the negative cases of B6-V09. `listLearnerAttemptsForOwner` applies CT03
`requireCourseOwnership`, lists submitted attempts of that learner on the Course's
Quizzes (hidden Quizzes included), ordered by `submittedAt` descending then attempt
UUID, with existing paging; callers verify membership first (§14). Neither read
exposes answer keys. Learning-outcome reporting (CT13) may consume them only under its
own contract.

<a id="adr011-ct33map"></a>

## CT33.map

Original record: [ADR011 §13 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L673-L698).

The Mastery Map read lists **every** Course skill ordered by lowercase UUID, each
with name, nullable description, state (`unknown|learning|mastered|weak`, absent row →
unknown), direct `prerequisiteSkillIds` (sorted; arrow meaning skill → prerequisite,
ADR005 §4.1), `relatedLessonIds` (published Lessons mapped to the skill, canonical
order), `latestScore` and `latestAssessedAt` from §12 (null without evidence). It
reflects the latest committed states (US-07). Progress labels come from CT22.progress
reads; the map adds no Lesson titles or answer data.

Course provides the learner states, in existing `LessonProgressService.java`:

```java
public LearnerCourseState readLearnerState(UUID courseId);
public LearnerCourseState readOwnedLearnerState(UUID courseId, UUID learnerId);
```

`readLearnerState` applies CT03 `requireLearnerCourseAccess` for the current Learner;
`readOwnedLearnerState` applies `requireCourseOwnership` and then requires that the
learner holds an `active`/`completed` Enrollment (else safe 404). Both return §3's
record for read-only use and join the caller's REPEATABLE READ read-only transaction.
Adaptive's existing `MasteryQueryService` composes the map from these, its own graph,
mappings and mastery rows, and §12's admitted evidence read
(`readMyLatestSkillEvidence` for the learner map, `readOwnedLatestSkillEvidence`
for the owner map), in one snapshot.

<a id="adr011-ct33insights"></a>

## CT33.insights

Original record: [ADR011 §14 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L699-L723).

Owning Instructors see only learners with an `active` or `completed` Enrollment in
their Course (US-14); `left`, absent or foreign learners are a safe 404, Administrator
403, published non-owner 403, hidden non-owner 404. Course provides, in existing
`EnrollmentService.java`:

```java
public PageResponse<CourseLearner> listJoinedLearners(UUID courseId, int page, int size);
public CourseLearner readJoinedLearner(UUID courseId, UUID learnerId);
public record CourseLearner(UUID learnerId, String displayName, String membershipStatus,
        UUID enrollmentId, int completedLessons, int totalLessons, int progressPercentage) {}
```

Both apply `requireCourseOwnership`; progress uses CT22.progress's exact calculation;
`displayName` comes from `UserAccountService.learnerDisplayNames`
(`CT01-LEARNER-NAMES-2026-11-12-r1`, ADR010 §3.1; null if omitted); the list is ordered
by learner UUID with existing paging. Adaptive's existing `LearnerInsightsService`
adds, per learner, counts of the four states over all Course skills and the latest
recorded `continue`/`remedial` row's type and time (§7's current row, shown to the
owner unfiltered as an audit marker, unlike §15's learner visibility rule); the
detail adds §13's map, the recommendation history (every row in §9's order, paged)
and §12's attempts.
No other learner data, no export and no cross-Course aggregation.

<a id="adr011-ct33rest"></a>

## CT33.rest

Original record: [ADR011 §15 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L724-L803).

[OpenAPI](../api/openapi.yaml) owns the normative Batch 6 representations.
`APPROVED_NOT_IMPLEMENTED` describes their 12 November 2026 approval-time state.
The current [MasteryController](../../backend/src/main/java/com/codemastery/modules/adaptive/api/controller/MasteryController.java),
[RecommendationController](../../backend/src/main/java/com/codemastery/modules/adaptive/api/controller/RecommendationController.java)
and [LearnerInsightsController](../../backend/src/main/java/com/codemastery/modules/adaptive/api/controller/LearnerInsightsController.java)
bind the reads below; implementation and independent acceptance remain separate.
All are authenticated GETs in one REPEATABLE READ read-only snapshot with `Cache-Control:
no-store`, existing paging defaults and bounds, and CT18.minimum errors (400 malformed
UUID or page, 401, 403, 404, 500). Bindings: existing `MasteryController`,
`RecommendationController`, `LearnerInsightsController` and their DTO files
`MasteryResponses`, `RecommendationResponse`, `LearnerInsightResponses`.

| Path | Actor and result |
| --- | --- |
| `GET /api/courses/{courseId}/mastery-map` | Self Learner: §13 map |
| `GET /api/courses/{courseId}/adaptive-guidance` | Self Learner: `adaptiveEnabled`, `placementOffered` and `placementQuizId` (§11), the **visible current recommendation** below (or null), and per published Lesson its warning skills (§7; empty when `adaptiveEnabled` is false) |
| `GET /api/me/recommendations` | Self Learner: one row per ACTIVE membership of a published Course, ordered like `/api/me/course-progress`, each with `courseTitle`, the **visible current recommendation** below (or null) and its `targetLessonTitle` (null exactly when the recommendation is null) |
| `GET /api/instructor/courses/{courseId}/learners` | Owner: §14 list |
| `GET .../learners/{learnerId}` | Owner: one §14 row |
| `GET .../learners/{learnerId}/mastery-map` | Owner: §13 map of that learner |
| `GET .../learners/{learnerId}/recommendations` | Owner: paged history |
| `GET .../learners/{learnerId}/attempts` | Owner: §12 attempt summaries |

For `/api/me/recommendations`, Course adds to `LessonProgressService`:

```java
public PageResponse<LearnerCourseRef> listMyAdaptiveEnrollments(int page, int size);
public record LearnerCourseRef(UUID courseId, String courseTitle, UUID enrollmentId,
        boolean adaptiveEnabled, List<LessonState> lessons, Map<UUID, String> lessonTitles) {}
```

It uses the same population, order and paging as `myCourseProgress`; `lessons` are
§3's published Lessons in canonical order with their flags, and `lessonTitles` maps
exactly those Lesson IDs to their stored titles (Course-owned data; no hidden Lesson
appears). Adaptive bulk-loads the graph, mappings and the learner's mastery rows for
the page's Courses; there is no per-Course request. The row carries the Course title
and the visible target's title, so Learner Home renders CT16.learner-home §3's entry
("type, target lesson, the backend reason verbatim, time … labelled with its course")
without client fan-out or cross-Course ranking. `/adaptive-guidance` needs no title:
its client is on the Course page, whose existing syllabus read lists every published
Lesson, and a visible target is always published. Recommendations are shown verbatim.

**Visible current recommendation** (one rule for both learner reads). History keeps
every row; a learner is shown only guidance that still holds. Adaptive takes §7's
current row R for the Enrollment and returns it only if, in the same snapshot:

1. the Course's stored `adaptiveEnabled` is true;
2. R's target Lesson is a currently published Lesson of the Course
   (`LearnerCourseRef.lessons`, or §3's `lessons` for `/adaptive-guidance`); and
3. **R is still valid**: evaluating §7 steps 1–4 with §6's engine, read-only, on the
   snapshot's current inputs (published Lessons in canonical order with their
   completion flags, the learner's stored mastery rows with absent as Unknown,
   Adaptive's graph and mappings, and current skill names) yields a
   `continue`/`remedial` draft whose type, target Lesson and reason equal R's byte
   for byte.

Otherwise it returns null. The evaluation applies no test-out, writes nothing and
does not re-evaluate readiness. It reproduces the run's own draft whenever the
inputs are unchanged since R was inserted, because a run applies its test-out
before deciding. It hides a completed `continue` target, a disappeared or changed
selected draft (including a rename that changes its reason), a disabled Course or
a hidden target. An unrelated rename or other input change that leaves the draft
identical does not hide it. All Lessons completed yields no draft only when no
remedial candidate remains; a still-selected completed remedial review stays
visible with `targetCompleted=true`. Manual completion changes progress, not
mastery (ADR006 §3). It never falls back to an older row, deletes history or
synthesizes or persists a recommendation. A learner without visible guidance still
has CT22's canonical `nextLessonId`. `targetCompleted` can be true only for a
`remedial` review target (§7.2).

The predicate is identical across endpoints; admission/population is not widened.
`/adaptive-guidance` admits ACTIVE/COMPLETED membership. `/api/me/recommendations`
includes only ACTIVE published-Course memberships: COMPLETED/LEFT/absent memberships
or hidden Courses produce no Course row, not a synthetic row with null guidance.
An included ACTIVE row with no visible recommendation has both recommendation and
targetLessonTitle null. Keep stored membership distinct from calculated completion:
ADR006's retained rejoin behavior can yield ACTIVE membership with all Lessons
completed; evaluate the same predicate there, without a client filter. This
implements CT16-LEARNER-HOME-2026-11-08-r1 §3
(no entry for a Course without adaptive mode or a current recommendation, shown
unaltered otherwise). Clients display the response as is and add no visibility
filter of their own. Owner insight reads stay unfiltered audit history (§14).

<a id="adr011-compatibility-exceptions-and-retained-gates"></a>

## Compatibility, exceptions and retained gates

Original record: [ADR011 §17 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L845-L884).

No effective approval is amended. ADR005 policy, guards and freeze, ADR006 progress,
resume and manual completion, ADR007 lifecycle, guards and evidence, and ADR008
placement are reused unchanged; ADR007 §8's diagnostic gate and ADR005 §3.1's
actorless-context exclusion are completed exactly as those records anticipated. No
schema, migration, dependency or architecture change. The new Course, Assessment and
Auth-consuming methods are bounded, allowlisted and documented above.

**Leader-reserved recommendation — adaptive practice capture (not approved).**
Existing: `CT04-START-2026-11-09-r1` (capture every membership Question) and
`CT08-EVIDENCE-2026-11-09-r1` (producer verifies complete membership). Gap: §8's
selection cannot shape practice attempts without changing both. Recommended bounded
amendment: for `practice` Quizzes in an effectively adaptive Course, capture the §8
selection per skill instead of full membership, and verify evidence against the
captured selection. Alternatives: fixed per-difficulty practice Quizzes (no amendment,
more content) or next-lesson adaptation only (already satisfies §5.3). Affected: AS07,
AS08, AS12, FE10, QA03. **Smallest Leader decision:** authorize, revise or decline
that amendment. AS07's selection wiring stays blocked until then.

*Review recommendation, not a Leader decision:* defer this amendment beyond Final.
Next-lesson adaptation already satisfies §5.3, the amendment would change two
effective approvals, and CT06.production weighs every captured question equally:
evidence drawn mostly from EASY questions for Weak learners, or HARD ones for
Mastered learners, would bias the classification it feeds. Adopting it later would
also need a decision on that bias. CT04-START and CT08-EVIDENCE stay unchanged.

**Retained gates.** Independent CODEOWNER and module review (Adaptive @thanhtran0311,
Course @TamiaoNguyen, Assessment @minhtan29042006, Frontend @heizseung, QA), required
CI and protected integration — first of ADR010, then this record — are start
prerequisites for consumers. Still required: AD10/AD11/AD13/AD14/AD16, AS07 (port and
rule only), AS12, AS16, CO15, FE09/FE12/FE19/FE33 implementation and tests; the
B6-V cases and client oracle B6-C01; the save-before-submit sequence in the
quiz-taking client (§5); finite transaction and statement deadlines (ADR005 §13.3);
runtime grants; CT29 notifications; CT36.F evaluation data and results. LD-11's joint
Course, Assessment and Adaptive owner review of §§3–5 stays open until it actually
takes place. §5's operational risks (blocked submission and answers graded from
the last committed save) are PENDING_LEADER_RISK_ACCEPTANCE. No deployment,
evaluation result or risk acceptance is implied.

<a id="adr011-ct33-mapping-ancestry-assertion--28-november-2026"></a>

## CT33 mapping ancestry assertion — 28 November 2026

Original record: [ADR011 §22 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L973-L1027).

**CT33-MAPPING-ANCESTRY-2026-11-28-r1; DELEGATED_APPROVED.** The Project Leader's
"Targeted Remediation — AD10-IR-01 & AD10-IR-02, Course Mapping Integrity and
Contract Consistency" instruction explicitly authorizes this smallest necessary
compatible extension for PR #304. OpenAI Codex selected and implemented it as
remediation author; this is not independent finding closure or GitHub approval.

AD10-IR-01 reproduced a foreign-Course persisted Lesson mapping returning 200 from
guidance. ADR005 §§4.1/4.3 and §7 above require integrity failure. The existing
learner projections deliberately expose published Lessons only, so absence there
cannot distinguish a valid hidden same-Course target from a foreign or missing one.
Changing `readStructure` or `LearnerCourseState` to expose hidden identities would
widen a settled read boundary. Instructor impersonation and cross-module repository
access remain prohibited.

Add only this assertion in the existing Course application `CourseStructureService`:

```java
public void requireLearnerMappedLessonsInCourse(UUID courseId, Set<UUID> lessonIds);
```

Its only production caller is `MasteryQueryService.readAdaptiveGuidance`, after
`readLearnerState` admission and validation of Adaptive's stored mappings, and
**before** filtering their targets to published Lessons. IDs come from Adaptive's
Course-scoped persisted mappings, never a REST selector. The assertion first
requires the caller's actual read-only REPEATABLE READ transaction (MANDATORY,
explicit guard; no new transaction), then applies unchanged CT03 current-Learner
Course admission, including for an empty target set. It internally proves every
requested Lesson → Chapter → Course path, regardless of publication. Missing or
foreign ancestry is an integrity failure (safe 500); valid hidden same-Course
mappings succeed but remain excluded by the caller's published projection.
Null identifiers are internal argument errors. The method returns no data, hidden
identity, body, title, role or permission capability; no arbitrary actor is accepted.
Existing owner/learner projections and their audiences are unchanged.

Reuse Course's existing internal scalar `findLessonCourseId` query; all reads join
the admitted snapshot and take no write lock. Existing CT17 SELECT on `lessons`
and `chapters` covers its `lessons.id/chapter_id` and `chapters.id/course_id` columns.
No repository interface, schema, migration, grant, default privilege, event or
runtime configuration change is needed. This is one integrity assertion, not
additional AD08/AD13 or unfinished AD16 functionality.

Verification obligations: foreign published and hidden targets both fail safely;
valid hidden same-Course targets are accepted without appearing in guidance;
missing targets, absent/incompatible transactions and unauthorized actors are
refused; a committed corrupt ancestry change is invisible to an established
snapshot and fails a fresh read; the restricted-role guidance composition and
AST caller allowlist remain valid. Source-baseline negative controls must fail.
Executed evidence is recorded separately in `docs/testing.md`.

CT25.init/AD13, frontend and QA03/QA04 acceptance, eligible Course/Adaptive and
infrastructure CODEOWNER review, protected checks, actual runtime grants and
deployment remain separate. This extension accepts no operational risk.

<a id="adr011-ad16-completion-handoffs--28-november-2026"></a>

## AD16 completion handoffs — 28 November 2026

Original record: [ADR011 §23 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L1028-L1108).

**Authority:** the Project Leader's explicit “AD16 Full Implementation Completion,
CO15 and Course Module Completion” assignment for PR #313 delegates necessary
technical decisions, narrowly justified contract corrections, implementation,
tests and publication. OpenAI Codex selects the following compatible extensions
as remediation author. This is `DELEGATED_APPROVED`, not independent human review,
acceptance, CODEOWNER approval, integration, operational acceptance or deployment.
All unaffected contracts and the historical rationale above remain effective.

<a id="adr011-231-ct33-admitted-mapping-2026-11-28-r1"></a>

### CT33-ADMITTED-MAPPING-2026-11-28-r1

Section 22's Learner-only assertion is sound for guidance and remains unchanged.
The two Mastery Maps and page-level Home composition also require proof of every
persisted Lesson mapping before publication filtering. A published-only projection
cannot distinguish valid hidden same-Course mappings from missing/foreign targets.
An owner cannot reuse a Learner-only assertion. Alternatives rejected: expose
hidden identities; impersonate a Learner; read Course tables from Adaptive; or
repeat one ancestry query per Lesson/Course.

Add `CourseStructureService.requireAdmittedMappedLessonsInCourses(Map<UUID,
Set<UUID>> mappedLessons)`, an assertion-only, actorless MANDATORY participant.
Its only production caller is `MasteryQueryService`, specifically after
`readLearnerState`, `readOwnedLearnerState` or `listMyAdaptiveEnrollments` admits
the selected learner/Courses in the same actual read-only REPEATABLE READ snapshot.
Only Adaptive's persisted Course-scoped mappings supply these IDs; no HTTP actor
or arbitrary selector is accepted by this participant. It returns no data and
confers no admission. Course proves Lesson → Chapter → Course ancestry in one
set-based query over all targets, regardless of publication; missing or foreign
ancestry is an integrity failure (safe 500). Hidden same-Course mappings remain
excluded from published outputs. Empty targets do no SQL. Course owns the new
internal bulk query; existing SELECT grants suffice. No schema/grant change.
The consumer obligation is enforced by syntax-aware caller tests, admission-order
unit tests and real owner/learner, corruption, snapshot and restricted-role tests.

<a id="adr011-232-ad16-execution-history-2026-11-28-r1"></a>

### AD16-EXECUTION-HISTORY-2026-11-28-r1

AD14 `AdaptiveDecisionService.recordAndPublish` requires the previous current
guidance and greatest history instant across **all** types, including skip-only
runs. Reporting `findCurrentGuidance` correctly requires read-only REPEATABLE READ;
weakening that precondition would conflate two incompatible transaction contracts.

Add `RecommendationService.readExecutionHistory(UUID courseId, UUID learnerId)`
returning immutable `ExecutionHistory(Optional<PathRecommendation> currentGuidance,
Optional<Instant> latestHistoryInstant)`. Only future AD13 execution orchestration
may consume it, with persisted event/Attempt IDs under the Course root. It first
calls `LessonProgressService.readExecutionState`, which independently verifies this
Course's held root and actual read-write READ COMMITTED transaction, then requires
ACTIVE/COMPLETED membership and takes the returned Enrollment ID. This narrowly
extends §3's caller set to RecommendationService for this read-only execution
handoff; `applyMasterySkips` callers and lock/write order remain unchanged.

The two new Adaptive-owned repository reads are MANDATORY read-write READ COMMITTED
participants, called only by this handoff: `findExecutionCurrentGuidance(UUID)`
and `findLatestHistoryInstant(UUID)`. The former uses the same uniqueness rule as
the reporting read; the latter uses `max(recommended_at)` across every history type.
No clock, append, retry, commit, role impersonation or orchestration is introduced.
The root serializes the two statements against legitimate same-Course producers.
AD13 remains responsible for calling this handoff, applying updates and invoking
AD14 in the approved transaction. No REST or scheduler may call it.

Bulk reporting guidance now returns every row at the greatest guidance instant
per Enrollment and rejects ties, like the single read; neither read selects by
random UUID. Skip-only later rows affect execution time, never current guidance.
Home loads skills, prerequisites, mappings, mastery and history with page-level
set-based reads; its visibility and guidance share one predicate implementation.

<a id="adr011-233-course-and-verification-scope"></a>

### Course and verification scope

The retained Course inventory is CO01/03/04/05/06/07/08/09/12/14/15/16 (live Issue
inventory checked for this assignment). `EnrollmentService.joinedLearnerIds(UUID)`
completes the existing ADR012 §3.2 actorless MANDATORY producer using Course's
set-based membership query; its consumer set stays exactly the r2 allowlist.
CO15's working participant and its lock order remain intact. CO06's additional
Administrator-context admission companion is already implemented in active PR #312;
PR #313 does not duplicate it or import that PR's unrelated code/harness changes.
AD08, AD13, Admin reporting orchestration, notification consumers, frontend screens,
whole-flow QA and independent acceptance remain separate. Two Windows caller tests
normalize separators only; their exact allowlists are preserved (with the explicit
execution handoff extension above in the participant test).

<a id="adr011-ad13-execution-mapping-ancestry-and-completion--29-november-2026"></a>

## AD13 execution mapping ancestry and completion — 29 November 2026

Original record: [ADR011 §24 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L1109-L1204).

**CT08-EXECUTION-MAPPING-ANCESTRY-2026-11-29-r1; DELEGATED_APPROVED.** The Project
Leader/Owner's explicit "PR #321 — Full AD13 & Adaptive Module Implementation
Completion, AD10 Diagnostic Initialization, Bounded Upstream Remediation, Delegated
Contract Decisions & Comprehensive Final Audit" assignment delegates the technical
decisions and narrowly justified contract corrections needed to complete AD13.
The pre-existing local remediation was recorded as Claude Code (Anthropic)-assisted.
OpenAI Codex inspected and incorporated it in an isolated worktree, completed the
verification and test gaps, and owns this author-side audit under the same delegation.
It is delegated technical approval, not personal Leader review, independent
finding closure, CODEOWNER approval, QA acceptance, integration or deployment.

**Deficiency (AD13-IR-01).** §4 step 6 and §7 require readiness from Adaptive's
graph and mappings and make corrupt persisted mappings integrity failures (ADR005
§§4.1, 4.3, 7.2(2)). `SkillGraph` cannot prove Lesson ancestry (ADR005 §4.1), and
§3's `lessons` list only published Lessons. PR #321's first revision (`b3504c4`)
therefore discarded a persisted mapping to a foreign-Course Lesson exactly like a
valid hidden same-Course mapping. Reproduced on real PostgreSQL: a submission with
a committed foreign mapping returned 200 and committed mastery, test-out progress
and history, while AD08 enablement (owner structure) and AD16 guidance (§22) both
treat the same row as corruption. §§22 and 23.1 cannot be reused: both require the
caller's read-only REPEATABLE READ snapshot, and §22 applies current-Learner
admission, whereas execution is actorless, read-write READ COMMITTED and admitted
by the held Course root (§3).

**Decision.** Add to existing `LessonProgressService` (Course; no new file):

```java
public void requireExecutionMappedLessonsInCourse(UUID courseId, Set<UUID> lessonIds);
```

It is assertion-only and actorless. Before any read it requires non-null
identifiers and the same held-root proof as §3 (actual read-write transaction,
PostgreSQL-recorded READ COMMITTED, this Course's held root marker). An empty set
still verifies the held root but does no ancestry query. Otherwise one set-based read through Course's existing internal
`CourseContentRepository.findLessonCourseIds` proves every Lesson → Chapter →
Course path regardless of publication; a missing or foreign target is
`IllegalStateException` (safe 500, whole unit rolled back, §5). It returns nothing,
takes no lock, writes nothing and confers no admission. Its only production caller
is `MasteryUpdateService.applySubmittedEvidence`, in step 6 only after membership
and the stored `adaptiveEnabled` flag hold, with the Lesson IDs of Adaptive's
persisted Course-scoped mappings, **before** filtering them to §3's published
Lessons. Valid hidden same-Course mappings succeed and stay excluded from routing,
test-out and history. Disabled, LEFT/absent-membership and unconfigured Courses
never run it (§4: no readiness code). This extends §3's Course caller set by one
read-only assertion; `readExecutionState`/`applyMasterySkips` callers, the lock
order and every write path are unchanged.

Rejected: reusing §22/§23.1 (incompatible transaction and admission contracts);
exposing hidden identities in `LearnerCourseState` (widens a settled projection);
Adaptive reading Course tables (ADR001); a cross-table schema constraint or
trigger (migration and ownership change for an application responsibility, ADR005
§4.3); placing the method in `CourseStructureService` (it would need a second copy
of §3's held-root guard). Existing CT17 SELECT on `lessons(id, chapter_id)` and
`chapters(id, course_id)` covers the query (as in §22); no grant, schema, migration,
event, REST, dependency or configuration change is introduced.

**Owning upstream scope.** This is a bounded extension of CO15.participant
([#178](https://github.com/chi-thanh-nguyen/codemastery/issues/178)), estimated at
10–15% of that Issue's complete behavior and implementation complexity. CO15
already owns execution-state assembly, Course-root admission, Enrollment/progress
locking, monotonic progress writes and completion reconciliation. This extension
adds only an assertion using that same admission and an existing Course-owned
ancestry query; it adds no read projection, write behavior, lock policy, role,
transport or schema. The estimate is behavioral, not a changed-line ratio. The
CO06 ancestry query is reused unchanged. No large non-AD upstream capability is
required or concealed.

**Supersession and retained clauses.** This additive revision completes §4 step 6's
proof of ADR005 §7.2(2); it supersedes any interpretation of §3's published-only
projection as sufficient ancestry evidence. It changes none of §§22–23's reporting
transaction requirements or caller allowlists, none of §3's existing participant
semantics, and none of §§4–5's disabled-mode, lock-order, atomicity or recovery
obligations. No canonical original or mandatory acceptance criterion changes.

**Conformance (not a contract change).** AD13 also verifies the §12 evidence
identity it consumes (Attempt, Quiz, positive attempt number, `startedAt` ≤
`submittedAt`, counts) before any mastery write (AD13-IR-02); classification still
uses exact captured counts, never `scorePercentage`.

**Test placement.** §16 names QA04's `MasteryProgressTransactionIntegrationTest`
for atomicity. That file is the subject of another contributor's open PR #299, so
the AD13/AD10 real-PostgreSQL cases are added as a nested class in QA03's existing
`AdaptiveLearningFlowIntegrationTest` (no new file). They are author evidence for
AD13/AD10 and do not claim QA03/QA04 acceptance; QA04 may consolidate them.

**Verification obligations.** Unit tests for refusal before any read, same-Course
acceptance, empty-set and foreign/missing failures and the exact allowlist; AD13
unit tests proving the call precedes publication filtering, coverage and effects;
real PostgreSQL proving foreign-target rollback, hidden-target success, disabled
bypass and held-root admission; a runtime-role HTTP case; and a source-baseline
negative control that fails. Executed evidence is recorded in `docs/testing.md`.
§5's operational risks remain **PENDING_LEADER_RISK_ACCEPTANCE**; LD-11's joint
owner review, independent and CODEOWNER review, CI, protected integration, QA03,
QA04, QA05 and deployment remain separate.

<a id="adr013-authority-and-provenance"></a>

## Authority and provenance

Original record: [ADR013 §19.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L836-L863).

In **“CodeMastery — Final Leader Authorization for Remaining Technical Decisions”**
(15 November 2026, Asia/Ho_Chi_Minh), Project Leader @chi-thanh-nguyen explicitly:

- **decided E02 as option (a)** of §18.4: mastery-based recommendation among fixed,
  per-difficulty practice Quizzes. CT04-START, CT08-EVIDENCE and the atomic
  submission unit are preserved, CT07.difficulty's mapping and fallback are reused,
  and only bounded Assessment, Adaptive, Frontend and sample-data contracts are added
  so that the Final design satisfies architecture §§4.7 and 6.
  **LEADER_APPROVED (decision).**
- **accepted a pedagogical limitation for the academic Final.** The existing
  latest-attempt, equally weighted mastery model can classify a learner as Mastered
  after a small number of correct Easy answers. Mastery mathematics must not change,
  and the limitation must not be presented as empirically validated learning.
  **LEADER_ACCEPTED**, limited to that pedagogical limitation.
- **authorized Claude Code** to verify option (a) and to finalize the directly
  related technical contracts. Those contracts are **DELEGATED_APPROVED** under that
  authorization; they are not personal Leader approval.

The authorization covers E02 and its directly related decisions only. It accepts no
security, deployment, operational or release risk and replaces no human or CODEOWNER
review.

**Consequences for ADR011 §17.** Its option (b), the amendment of CT04-START and
CT08-EVIDENCE, is **not adopted, by this Leader decision**. Option (c), a scope
deviation, is not needed. ADR011 itself is not edited.

<a id="adr013-independent-compatibility-and-completeness-check"></a>

## Independent compatibility and completeness check

Original record: [ADR013 §19.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L864-L882).

| Check | Result |
| --- | --- |
| Quiz capture and evidence | Unchanged. The learner starts whichever Quiz they choose through CT04.start, which captures its full membership; CT08.evidence verifies full membership; the submission unit, `QuizSubmittedEvent` path and ADR011 lock order are untouched |
| Mastery mathematics | Unchanged (ADR005 §6, CT06.production): per-difficulty Quizzes are ordinary practice evidence |
| CT07.difficulty reuse | The state → difficulty mapping of `PracticeDifficultySelector` and its fallback orders (EASY→MEDIUM→HARD, MEDIUM→EASY→HARD, HARD→MEDIUM→EASY) are reused verbatim at Quiz level |
| Port allowlist | `PracticeDifficultyProvider` keeps **no production caller** (ADR011 §8): the recommendation runs in Adaptive and uses the selector's pure mapping, never the port. AS07.port stays published; question-level selection in `QuestionSelectionService` (AS07.select) has no consumer in Final |
| Module boundaries | Adaptive → Course (existing CT33 `readLearnerState`) and Adaptive → Assessment (one new allowlisted read, §19.3) are already-approved directions. Exactly one new REST operation (`GET /api/courses/{courseId}/lessons/{lessonId}/practice-recommendation`, §19.4) is added; no new frontend route, module, file, table, column, migration or dependency |
| Architecture §4.7 | “Choose practice-quiz difficulty from current mastery”: §19.4 chooses the practice Quiz's difficulty from the learner's current state |
| Architecture §6 | “Learning → continue canonical next lesson, with practice quiz at selected difficulty”: the guidance for the continue (or remedial) target shows the selected practice Quiz (§19.5). Canonical order is unchanged and no access is blocked or reordered |
| Explainability and traceability | Every recommendation carries a fixed English reason naming the governing skill and its state. It is a deterministic function of persisted mastery rows, the published Quiz bank and the graph, recomputed on read. It is not persisted: V005 types are the three path decisions, and the practice attempt itself is persisted as an Attempt |
| Determinism | Total orders throughout: CT07.reasons name order, then Quiz title with Java `String.compareTo`, then lowercase UUID; no randomness, clock or attempt-history input |
| Requirements §5.3 | Both halves are now covered: next lesson (ADR011 §7) and difficulty (this section) |

No incompatibility was found. Directly related ambiguities are resolved in
§§19.3–19.7: candidate Quizzes, multi-skill Lessons, ties, non-adaptive Courses,
failure behavior, UI placement and E2E evidence.

<a id="adr013-ct07-practice-recommendation-2026-11-15-r1--rule-and-rest"></a>

## CT07-PRACTICE-RECOMMENDATION-2026-11-15-r1 — rule and REST

Original record: [ADR013 §19.4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L907-L961).

**DELEGATED_APPROVED**, [CT07 #48](https://github.com/chi-thanh-nguyen/codemastery/issues/48).

**Bindings.** Existing `RecommendationController`, `RecommendationResponse` and
`RecommendationService`, plus a pure, side-effect-free mapping and fallback method on
the existing `PracticeDifficultySelector`. The port method, its admission checks and its
empty production-caller allowlist are unchanged.

**Operation.** `GET /api/courses/{courseId}/lessons/{lessonId}/practice-recommendation`
(OpenAPI `b8ReadPracticeRecommendation`, `B8PracticeRecommendation`). It is a
read-only REPEATABLE READ snapshot with `Cache-Control: no-store` and CT18.minimum
errors:

| Order | Check | Failure |
| --- | --- | --- |
| 1 | Authenticated | 401 |
| 2 | UUIDs well formed | 400 |
| 3 | Role Learner | 403 |
| 4 | CT33 `LessonProgressService.readLearnerState(courseId)`: CT03 Learner Course access, ACTIVE/COMPLETED, exactly as `/adaptive-guidance` | CT03's outcomes |
| 5 | `lessonId` is one of that state's currently published Lessons | 404 (`B8Unavailable`) |
| 6 | Provider or integrity failure | 500 |

**Rule.** For Lesson L with mapped skills M(L) (Adaptive's mappings) and state(s)
the learner's stored state (absent → Unknown):

1. **Null result.** `recommendation = null` if the Course's stored `adaptiveEnabled`
   (`LearnerCourseState.adaptiveEnabled`, the same snapshot) is false or M(L) is empty. Readiness is not re-evaluated, as for §15 guidance in
   ADR011.
2. **Target per skill.** target(s) is CT07.difficulty's mapping: Unknown and Weak →
   EASY, Learning → MEDIUM, Mastered → HARD.
3. **Governing skill g.** The skill of M(L) with the easiest target (EASY < MEDIUM <
   HARD); ties are broken by CT07.reasons name order. The weakest skill decides
   because practice should not be harder than the learner's weakest skill in that
   Lesson.
4. **Candidates.** The profiles from `readPracticeQuizProfiles(courseId, M(L))` whose
   `difficulties` has exactly one element, which is the Quiz's level. Mixed-difficulty
   practice Quizzes are never recommended but stay available.
5. **Level.** Walk CT07.difficulty's fallback order for target(g) and choose the first
   level that has a candidate. If none exists, `recommendation = null`.
6. **Quiz.** At that level, order candidates by title (Java `String.compareTo`), then
   lowercase quiz UUID; the first is recommended. `fallback = (level ≠ target(g))`.

**Fixed English reason templates.** `{Level}` and `{Target}` are `Easy`, `Medium` or
`Hard`; `{state}` is `not yet assessed`, `Weak`, `Learning` or `Mastered`; the skill
name is inserted verbatim:
- `Recommended practice: {Level}, because your skill "{skill}" is {state}.`
- with fallback:
  `Recommended practice: {Level}, because your skill "{skill}" is {state} and no {Target} practice quiz is available for this lesson.`

**Guarantees.** The response is a function of the snapshot only. It writes nothing,
publishes no event, never blocks or reorders access, never hides another Quiz and
never starts an attempt. Learners other than the caller and Instructor views are out
of scope.

<a id="adr013-accepted-pedagogical-limitation-and-its-disclosure"></a>

## Accepted pedagogical limitation and its disclosure

Original record: [ADR013 §19.9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L1044-L1059).

- **The accepted limitation.** Because evidence is the latest attempt with equal
  question weight (ADR005 §6), a Weak learner who answers both questions of an Easy
  practice Quiz correctly becomes Mastered, and may then be tested out of a Lesson
  by ADR011 §7.
- **Leader acceptance.** The Leader accepted this for the academic Final (§19.1).
- **Disclosure duties.**
  - Learner screens keep ADR011 §9's statement.
  - The Final report (DO03) and the CT36 evaluation report state the limitation
    plainly.
  - Neither may claim that difficulty-targeted practice improves or validly measures
    learning. §6's learning gain stays a simulated procedure demonstration.
- **No compensating change.** No threshold, weighting or evidence rule is changed to
  offset the limitation.

<a id="adr016-authority-provenance-and-scope"></a>

## Authority, provenance and scope

Original record: [ADR016 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md#L3-L26).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 23 November 2026
(Asia/Ho_Chi_Minh). The Project Leader and repository Owner @chi-thanh-nguyen gave the
explicit instruction **“CodeMastery — PR #263 Full AD06 Completion, Comprehensive Technical
Audit, Remediation & Git Attribution”**. It authorizes completing AD06
([#42](https://github.com/chi-thanh-nguyen/codemastery/issues/42)) on
[PR #263](https://github.com/chi-thanh-nguyen/codemastery/pull/263) and delegates the selection
and recording of the AD06-specific decisions that no effective contract makes: the write
mechanism (D1), the CT14 test placement (D2), the CT17-P6 runtime-privilege revision within the
approved ceiling (D3) and any small supporting documentation decision (D4).

Claude Code (Anthropic) made every selection below **under that delegation**. The Leader did not
review any individual selection. The delegation covers AD06 only. It does not grant personal
Leader review, CODEOWNER approval, acceptance of any residual risk, provisioning of any real
database, deployment, a waiver of a course requirement, or approval of any other Issue or contract.

These revisions become effective on `main` only through PR #263's compliant integration.
Technical approval is not review, integration, QA acceptance or deployment; §7 keeps them apart.

Known AI use: Claude Code (Anthropic) analysed the repository and PostgreSQL behaviour, selected
the design, and wrote the implementation, tests and this record. No AI service is added to the
application.

<a id="adr016-gap-and-consumed-contracts"></a>

## Gap and consumed contracts

Original record: [ADR016 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md#L27-L43).

Issue #42 states that V005 approves uniqueness per learner and skill and categorical storage but
“does not select upsert, concurrency, retry or update algorithms”, and ADR008 §5 lists no
standalone Adaptive repository test placement. No effective record closes either gap. The
selections below consume, without changing them:

| Contract (effective record, integration on `main`) | What AD06 must preserve |
| --- | --- |
| V005 (`backend/src/main/resources/db/migration/`) | `uq_learner_skill_masteries_user_skill` (not deferrable), the state and type checks, nonblank reason, NOT NULL columns, foreign keys; application-supplied UUIDs and timestamps |
| ADR005 §6.1, CT06 (DELEGATED_APPROVED, `81806fc`) | Categorical state only; one row per learner and skill; an absent row means Unknown and an explicit Unknown is allowed |
| ADR011 §4, CT08.execution (DELEGATED_APPROVED, `c80fda9`) | Step 5 inserts or updates the row of an assessed skill only; one synchronous transaction; lock order Course root → … → mastery rows → Enrollment → `lesson_progress` → `path_recommendations` inserts |
| ADR011 §5, CT08.failure | Any failure propagates and the whole unit rolls back; no retry |
| ADR011 §§7 and 9, CT07.routing and CT07.reasons | Whether to insert a row, the reason text and one microsecond-truncated, strictly-later instant per run are the caller's; history is append-only and never collapsed |
| ADR008 §5, CT14.coverage (DELEGATED_APPROVED, `b6fa24b`) | `AbstractIntegrationTest`; rolled-back or committed-and-cleaned isolation; no sleeps; absent placements need a bounded structural decision |
| ADR012 §19.2, `CT17-P6-PLAN-2026-11-15-r2` (DELEGATED_APPROVED, `093c659`) | Ceiling `learner_skill_masteries` SELECT, INSERT, UPDATE (state); `path_recommendations` SELECT, INSERT; each consumer adds a dated matrix revision with its script and CI change |

<a id="adr016-d1--ad06-persistence-2026-11-23-r1-write-mechanism"></a>

## D1 — `AD06-PERSISTENCE-2026-11-23-r1`: write mechanism

Original record: [ADR016 §3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md#L44-L115).

<a id="adr016-31-findings-that-drive-the-selection"></a>

### Findings that drive the selection

The first PR revision used Spring Data `save()` with an assigned UUID. Spring Data treats a
non-null identifier as not new and calls `EntityManager.merge`. Running the new real-PostgreSQL
suite against that revision showed, on Hibernate 7.4.5 and PostgreSQL 17.11:

1. `append` of an existing identifier silently overwrote the committed history row through a
   full-row `UPDATE`. This violates ADR011 §9.
2. Both writes stayed pending in the persistence context. JDBC readers in the same transaction
   did not see them; Course's progress code is such a reader. They executed only at the commit
   flush, after the caller's later Enrollment and `lesson_progress` writes, which inverts
   ADR011 §4's lock order. Constraint failures surfaced at commit, not at the call.
3. Outside any transaction, `storeState` ran without error instead of being refused, so the
   adapter did not enforce the caller-owned transaction its contract states.
4. Each write issued an extra `SELECT` by identifier, which needs `SELECT (id)`.

<a id="adr016-32-selected-mechanism"></a>

### Selected mechanism

**Mastery (`storeState`).** One native statement, executed at the call:

```sql
INSERT INTO public.learner_skill_masteries (id, user_id, skill_id, state)
VALUES (:candidateId, :userId, :skillId, :state)
ON CONFLICT (user_id, skill_id) DO UPDATE SET state = EXCLUDED.state
```

- An existing row keeps its identifier, learner and skill. Only `state` changes, so no full-row
  update exists. The random candidate identifier is used only for a new row.
- A concurrent first write of the same pair waits for the other writer's uncommitted key and then
  updates, instead of failing with 23505. ADR011 already serializes same-Course runs on the root,
  so this is defence in depth, not a new concurrency policy. No retry is added.
- The statement bypasses the persistence context. AD06 never loads mastery entities, so it leaves
  none stale. `flushAutomatically` first flushes the caller's pending changes, so the statement
  runs in the caller's order.

**History (`append`).** One native plain `INSERT` of the six columns, executed at the call. A
reused identifier fails with the `pk_path_recommendations` violation (23505) and never changes the
stored row. No update, delete, de-duplication or comparison exists.

**Inputs.** `storeState` rejects null arguments. `append` rejects a null recommendation or field
(the V005 NOT NULL columns, checked earlier with the same meaning). It also rejects an instant
finer than one microsecond: PostgreSQL would round it, and ADR011 §9 forbids the server from
adjusting a supplied time. Both are rejected before any SQL. Blank reasons, codes, keys and foreign
keys stay enforced by V005; violations surface as Spring `DataIntegrityViolationException`s with
the PostgreSQL SQLSTATE.

**Transaction participation.** Both adapter methods are
`@Transactional(propagation = MANDATORY)`. With an active transaction they join it, and nothing
else changes. Without one they throw `IllegalTransactionStateException` and execute nothing.
MANDATORY never starts, suspends, commits or narrows a transaction, so ADR011 §§4–5's unit is
neither narrowed nor widened. Failures propagate unchanged.

**Mapping.** `MasteryMapper` and `RecommendationMapper` are injected beans with instance methods.
They map the exact V005 codes and reject any other spelling, and they apply no default or clock.

<a id="adr016-33-alternatives-rejected"></a>

### Alternatives rejected

| Alternative | Reason rejected |
| --- | --- |
| Keep `save()` with an assigned UUID | Merge path: history rewrite, deferred writes, extra `SELECT` (§3.1) |
| Targeted `UPDATE`, then `EntityManager.persist` and flush when no row matched | Two statements. A concurrent first write fails with 23505 and the unit rolls back. A flush of the whole context is also needed to keep the lock order |
| `UPDATE`, then a native `INSERT` | Same race as the row above, with no benefit over one statement |
| `persist` and flush for history | Equivalent rows, but it keeps entities managed and flushes unrelated caller state. A native INSERT keeps the SQL exactly as the privilege matrix states |
| `REQUIRES_NEW`, adapter-owned `REQUIRED`, or retry | Would commit or retry outside the ADR011 unit |
| `ON CONFLICT DO NOTHING` for history | Would hide a reused identifier, which is an integrity defect in the caller |

The Course `markCompleted` upsert is a precedent for the technique. It was not the reason for
choosing it: the reasons are V005's non-deferrable key, single-statement atomicity and the
column ceiling.

<a id="adr016-exclusions-reconciliation-and-remaining-gates"></a>

## Exclusions, reconciliation and remaining gates

Original record: [ADR016 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md#L151-L166).

- **Not AD06.** Calculation, classification, routing, reasons, the clock and the strictly-later
  instant check, readiness, diagnostics, notifications, reads and REST endpoints, and the
  orchestration of ADR011 §4 (AD13 and the consumers named in #42). This record does not claim
  calculator, event-flow or atomic mastery/progress verification.
- **AD16 reconciliation.** AD16 adds read methods to the same interfaces and Spring Data
  repositories, together with its own CT17-P6 revision, which adds the ceiling's table-level
  SELECT. A read that loads mastery entities must not rely on a managed instance after a
  `storeState` in the same transaction, because the upsert bypasses the persistence context.
- **AD13 obligations.** Call the adapters inside the ADR011 unit in its lock order; supply
  microsecond-truncated instants; add the real-backend runtime-privilege case for quiz
  submission; and verify end-to-end commit and rollback in its integration suites.
- **Gates.** Owning-module (@thanhtran0311), infrastructure (@tihh647-ui) and independent Leader
  CODEOWNER review; required CI on the final head; protected integration; provisioning of r8 on any
  real database (Leader-reserved); QA03/QA04 independent verification.

<a id="adr001-13-ct06-settings-and-coverage-boundary-reconciliation--proposal"></a>

## CT06 settings and coverage boundary reconciliation — proposal

Original record: [ADR001 §13](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L881-L904).

> **Historical proposal, superseded within Batch 1 scope on 8 November 2026.** [ADR005](adaptive-learning.md) is the normative delegated approval for CT40, CT05 and CT06.production/enablement, including U08/U09 and exact existing locations. The text below is an adapted summary of the original proposal, kept as history; the linked original governs its exact wording. Its unresolved bindings are replaced by ADR005, whose PR integration and implementation remain separate.

The detailed [CT06 reconciliation and proposal](../adaptive-learning.md#19-ct06-reconciliation-and-completion-proposal)
records Codex's scoped technical selection, prepared/revalidated 2026-10-19
under selection/proposal delegation. Its new clauses then required owner review,
explicit Leader sign-off and protected integration; [Batch 1](#adr005-amendments-prerequisites-and-compatibility)
later resolved only the named U08/U09 and production/readiness contracts. Effective ADR002 CT06.prototype/CT24.calculation remain unchanged.

Course owns `adaptive_enabled`, `adaptive_settings`, content publication and
Instructor ownership; Adaptive owns skills, mappings, graph/mastery validation;
Assessment owns questions, tagged evidence and the coverage population. U08
Course-settings read/write and U09 CT40.coverage were unresolved concrete
bindings in that proposal; their later approved scope is in the
[Course configuration guard](course.md#course-configuration-transaction-guard) and [Assessment coverage](#adr005-assessment-coverage). Existing `AdaptiveSettingsService.java` supplies location/responsibility,
not permission to call Course/Assessment repositories, entities or internal
adapters. That proposal selected no new Java interface/signature, structural lookup, event,
transaction propagation or persistence field. CT40 retains its structural/skill/
coverage boundaries, CT24 callable shapes, CT08 execution and CT22 Course progress
participation. Consumed CT01 identity and CT03 ownership assertions do not approve
these missing data or mutation boundaries. Independently approved pure local
calculation requires none of them; integrated execution must preserve atomic
mastery/progress and the no-hard-block invariant.

<a id="adr001-16-batch-6-execution-boundaries--12-november-2026"></a>

## Batch 6 execution boundaries — 12 November 2026

Original record: [ADR001 §16](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L946-L960).

[ADR011](adaptive-learning.md) resolves this record's §9 deferrals for
the submitted-quiz flow: the event is handled synchronously in the same transaction
(no asynchronous listener, retry or replay; Adaptive's listener is the only approved
subscriber, and any other needs its own contract), and the mastery update, related
`LessonProgress` update, recommendation history and the quiz result succeed or fail
together. Course participation is actorless only under its own guard already held for
that Course; Assessment adds evidence and execution coverage reads; Adaptive reaches
Course and Assessment only through the bounded methods named there. The publication
path (`AttemptService` and the event) imports no Adaptive type; Assessment's existing
approved `SkillGraphService` uses and the Assessment-owned difficulty port are
unchanged, and Admin/Interaction ownership is unchanged. Review,
integration, implementation and real transaction verification remain gates.

<a id="adr002-ct06prototype--delegated_approved"></a>

## CT06.prototype — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L106-L117).

INTERIM_ONLY_DELEGATED_APPROVAL. Pure local one-course/one-skill snapshot of synthetic, already classified evidence: courseId and skillId UUIDs; correctCount and answeredCount integers0..2147483647 with correctCount<=answeredCount. No grading, aggregation or persistence implied. answeredCount=0 yields Unknown; otherwise exact rational rate correctCount/answeredCount. Configurable explicit rational thresholds weak=1/2 and mastered=3/4 for Interim demonstration; require0<weak<mastered<=1. rate<weak→Weak; weak<=rate<mastered→Learning; rate>=mastered→Mastered. Equality is explicit; compare with long cross products, not floating rounding. Invalid inputs/policy raise IllegalArgumentException and cause no side effect. Evidence absence is different from zero successes. Examples0/0 Unknown,0/1 Weak,1/2 Learning,2/3 Learning,3/4 Mastered,1/1 Mastered. Values are illustrative delegated prototype choices, not empirically validated learning thresholds or the routing evaluation target.

Rationale: An exact count ratio provides transparent independent arithmetic and deterministic boundaries; rational thresholds avoid float ambiguity. Compared with weighted history/decay it introduces fewer unsupported assumptions and no schema/event dependency. It is not a production mastery or quiz-grading algorithm.

Alternatives considered: A fabricated weighted average, latest-attempt rule or threshold would invent educational behavior. Pulling production settings persistence/AD08 into local calculation increases unresolved scope; mocking outputs is not calculation evidence.

Owner: Adaptive @thanhtran0311; Leader and relevant data reviewers. Consumers: CT06, AD09, QA14. Checkpoints: ['CT06.prototype', 'AD09 selected local implementation'].

Deferred: Final mastery policy, settings JSON/persistence, attempt aggregation/weighting/decay, events, lesson progress, routing, map and cross-module effects.

<a id="adr002-ct24calculation--delegated_approved"></a>

## CT24.calculation — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L118-L131).

> **Scope amendment, 8 November 2026:** [CT24-CALCULATION-2026-11-08-r2](adaptive-learning.md#adr005-amendments-prerequisites-and-compatibility) approves Final CT06 reuse of these same pure signatures, records, validation and arithmetic with explicit policy. Only the Interim-only/Final-reuse restriction is superseded. This original approval and CT06.prototype values remain unchanged; decision/orchestration/event APIs stay excluded. The amendment was integrated via PR #228 on 9 November 2026.

INTERIM_ONLY_DELEGATED_APPROVAL. Existing adaptive/application/mastery/MasteryCalculator.java: calculate(SkillEvidence)->MasteryEvidenceRate, with immutable nested records SkillEvidence(UUID courseId,UUID skillId,int correctCount,int answeredCount) and MasteryEvidenceRate carrying those validated IDs/counts and isUnknown(). Existing MasteryStateClassifier.java: classify(MasteryCalculator.MasteryEvidenceRate,ClassificationThresholds)->MasteryState; nested immutable RationalThreshold(int numerator,int denominator) and ClassificationThresholds(weak,mastered). Use existing domain mastery domain/model/MasteryState categorical enum. Null/invalid IDs, counts or policies raise IllegalArgumentException. Records validate the same constraints, and classifier compares exact counts/thresholds. Callers pass explicit policy; no hidden clock, repository, settings lookup or AD08 persistence requirement. No new top-level files/interfaces or cross-module calls.

Rationale: Pure functions in approved existing files provide locally testable contracts with transparent state and no new structural boundary. long products of bounded positive int operands cannot overflow signed long.

Alternatives considered: Exposing a premature public cross-module calculator API fixes unapproved behavior; injecting repository/settings services into the classifier couples the local prototype to production. Conforming doubles may support local orchestration but cannot prove actual computation.

Owner: Adaptive @thanhtran0311; Leader and applicable consumers review. Consumers: CT24, AD09, QA14. Checkpoints: ['CT24.calculation', 'AD09 consumed types'].

Deferred: Final policy reuse, AD08 persisted settings types and integrated consumers; dependent AD03 actual enum artifact still needed.

<a id="adr007-12-ct08evidence-only"></a>

## CT08.evidence only

Original record: [ADR007 §12](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L412-L460).

Existing location: `modules/assessment/application/event/QuizSubmittedEvent.java`.
Approve this immutable typed schema, with nested AnswerEvidence, **not a REST body**:

```java
public record QuizSubmittedEvent(UUID attemptId, UUID learnerId, UUID courseId,
        UUID quizId, String quizKind, int attemptNumber, Instant startedAt,
        Instant expiresAt, Instant submittedAt, List<AnswerEvidence> answers) {
    public record AnswerEvidence(UUID questionId, int position,
            UUID skillId, boolean correct) {}
}
```

IDs/times/list/items nonnull; positive attemptNumber/positions; distinct Question
IDs and positions, nonempty list in captured position order; expiresAt > startedAt,
startedAt <= submittedAt <= expiresAt, quizKind exactly V004 literals. Deep defensive
copy; public constructors enforce these shape invariants. Gaps in original positions
are preserved. Primitive correctness comes only from nonnull authoritative persisted
grading, never unboxing missing data as false. Producer builds exactly every captured
row and verifies complete membership against frozen Quiz membership, Question→Skill
Course consistency and immutable definitions. Captured Question IDs, positions and
correctness suffice; no key, email, entity, client counts, rounded score, mastery
state, event UUID or duplicated timestamp column is needed. Course/quizKind are
derived from frozen Quiz; skill from frozen used Question. No diagnostic binding
is approved by carrying its existing kind literal.

Manual and automatic fully graded submissions qualify equally. Active, overdue
unsubmitted, rejected, missing-answer, null-correctness or cross-Course records do
not. Constructor validation cannot prove database completeness; AS12 must prove
that producer obligation. Adaptive treats Assessment as grading/evidence authority,
never regrades or imports its entities. CT06's immutable history and maximum tuple
**(submittedAt, startedAt, quizId lowercase UUID text, attemptNumber)** remain exact.
Only skills present in complete evidence are assessed; other skills remain unchanged.
Late auto-finalization uses logical expiry time in that tuple, not delivery order.
An event alone is not authoritative latest-history proof; the actual history/read,
duplicate/replay orchestration stays a Batch 6 execution obligation.

The 9 November 2026 evidence-only approval unlocked evidence-shape authoring and
conforming doubles for AS12/AD13. It did not approve listener phase, execution,
propagation, publication coupling, delivery guarantees, replay, Course progress
callables, notification subscription or diagnostic initialization. The later
[Batch 6 execution](#adr011-ct08execution), [failure](#adr011-ct08failure),
[verification-plan](verification-and-evaluation.md#adr011-ct08verification-plan)
and [CT22.atomic](course.md#adr011-3-ct22atomic--course-participation-and-execution-reads)
approvals resolve only their named scopes; Batch 7 separately governs
[Interaction subscriptions](interaction-and-administration.md#adr012-notification-events-and-subscriptions).
The payload contract itself grants none of those approvals and supplies no replay
mechanism. AS12 production, AD13 orchestration, CO15 participation and QA04 real
rollback proof remain distinct. Mastery and related LessonProgress must succeed
or fail together; a schema or mocked callback cannot establish that guarantee.
Other ADR001 §9 deferrals remain effective unless explicitly superseded.

<a id="adr007-16-as08-ancestry-assertion-companion--26-november-2026"></a>

## AS08 ancestry assertion companion — 26 November 2026

Original record: [ADR007 §16](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L575-L618).

**AS08-ANCESTRY-2026-11-26-r1; DELEGATED_APPROVED.** The Project Leader's
“AS08 — Full Implementation Completion, Bounded Upstream Remediation, and Final
Self-Audit of PR #296” explicitly delegates bounded necessary technical decisions
and supporting public bindings. Author: Codex, AI-assisted follow-up work under
that instruction. This companion changes no earlier owner-only method, fixed
Quiz capture, evidence schema, grading, execution marker or authorization predicate.

Gap established against main `cc6cb54`: ADR005 §3.2's `readSkillIds` and
`requireSkillInCourse` both require Instructor ownership. Reusing them from
Learner attempts or actorless expiry fails 403/401, as reproduced by the real
AS08 PostgreSQL tests. ADR007 §12 and ADR011 §12 still require Course ancestry
validation, and Assessment cannot query Adaptive persistence.

Add exactly one public assertion to existing `SkillGraphService`:

```java
public void requireAssessmentSkillsInCourse(UUID courseId, Set<UUID> skillIds);
```

Only `AttemptService` calls it. It exports no Skill, name, graph, boolean lookup
or arbitrary learner data. Inputs are immutable IDs from Assessment-owned frozen
Quiz definitions, never an HTTP selector. The caller has already admitted the
Course in its read-only REPEATABLE READ snapshot, or runs inside its actual
Course-root READ COMMITTED write callback. The assertion checks the active
transaction/isolation/read-only combination before reading its own skill
repository, and requires every supplied skill to belong to the Course. A foreign
or inconsistent stored reference is an integrity failure (safe 500). Caller
allowlist tests enforce the boundary; this method does not export or inspect
Course's root marker. Course guard and CT03 remain the caller's responsibility.

Alternatives: weakening the existing owner-only projection would change a settled
boundary; actor impersonation and cross-module SQL violate the architecture;
skipping ancestry would accept corrupt evidence; a general actorless graph read
would disclose unnecessary data. This assertion preserves existing interfaces
and reuses AD07's scoped repository query. Its scope is one metadata check plus
focused tests, approximately 3–5% of AD07's full graph CRUD, DAG validation,
mapping, concurrency, persistence, authorization and REST implementation.
No new module, file, table, column, dependency or production configuration is
introduced. It authorizes no AS12/AD13 wiring, deployment, review approval,
operational acceptance or broader read audience. Independent CODEOWNER review
and protected integration remain required.

<a id="adr007-17-as18-execution-coverage-ancestry-caller--28-november-2026"></a>

## AS18 execution-coverage ancestry caller — 28 November 2026

Original record: [ADR007 §17](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L619-L661).

**AS18-EXEC-COVERAGE-2026-11-28-r1; DELEGATED_APPROVED.** The Project Leader's
“AS18 Full Implementation Completion, Bounded Upstream Remediation, and Final
Self-Audit of PR #307” explicitly delegates bounded technical decisions necessary
for AS18 (#164). Author: Claude Code, AI-assisted work under that instruction.
This amendment refines only §16's caller set and input provenance; §16's
signature, transaction check, data returned and integrity semantics, ADR005 §3.3,
ADR011 §§4/12 and every owner-only CT40 method are unchanged.

Gap established against main `4ae384b`: ADR011 §4 step 6 requires
`QuestionBankService.readCoverageForExecution` to apply ADR005 §3.3's semantics,
including that every requested skill belongs to the Course, with no actor. ADR005
§3.2's `readSkillIds`/`requireSkillInCourse` require Instructor ownership, and
§16 allows only `AttemptService` with IDs from frozen Quiz definitions. Readiness
asks for every Course skill, including skills no submitted Quiz captured, so §16's
provenance does not cover it. Routing the call through an `AttemptService` helper
would satisfy a file-name allowlist without changing what is actually authorized.

`QuestionBankService.readCoverageForExecution` becomes the second and last direct
caller of `SkillGraphService.requireAssessmentSkillsInCourse`. It calls the
assertion only after `AttemptService.requireExecutionScope(courseId)` succeeds,
that is inside submission's or expiry's Course-root READ COMMITTED callback with
the Assessment-private marker bound for that Course, and only for a nonempty
requested set. Inputs are the skill IDs Adaptive's execution orchestration
supplies from its own Course graph (ADR011 §4 step 6), never an HTTP selector. A
foreign or inconsistent skill is an integrity failure (safe 500); no concealment
applies because no HTTP caller exists. The assertion still exports no Skill, name,
graph or boolean lookup, and `readCoverage` keeps §3.2's owner-only scope.

Alternatives: an `AttemptService` intermediary (rejected: circumvents the caller
restriction and adds an Assessment service cycle); trusting Adaptive's set without
ancestry (rejected: a foreign skill would become a silent zero); a new actorless
SkillGraphService lookup (rejected: duplicates this assertion and widens the public
surface); Instructor impersonation or cross-module SQL (rejected by ADR001).

Scope: one caller, a Javadoc line in `SkillGraphService` and allowlist tests,
about 1% of AD07's full scope. No new file, method, table, migration, dependency,
configuration or runtime privilege. Verification obligations: allowlist tests
(`AttemptServiceTest`) name exactly `AttemptService` and `QuestionBankService` as
callers, and real PostgreSQL tests prove the execution-scope refusals of ADR011
B6-V09 and cross-Course rejection. It authorizes no AD08/AD13 wiring, review
approval, protected integration, deployment or broader read audience.

<a id="ct06-historical-proposal"></a>

## CT06 proposal and prototype provenance

The 19 October 2026 CT06 proposal was **PROPOSED_NOT_EFFECTIVE**, prepared by OpenAI Codex under a Leader delegation for investigation/selection and proposal preparation only. Baseline `754b6511e85bc8a70ef6a4b8fb7b1210c6cbd6b4`; PR #86 then at `d51930ba76718100cc3332d47afa6ea901bba421` was an unpublished implementation proposal. Its 21 passing tests exercised incompatible record/exception shapes and did not establish CT24 conformance or independent oracle acceptance. The 8 November correction records PR #86 merged as `0b29672`, with the approved nested callable shapes and `IllegalArgumentException` behavior present on inspected main `5a83a00`.

The proposal recommended latest per-skill equal-weight evidence, readiness, replay and reclassification without approving their production bindings or concrete values. ADR005 later approved the corresponding production/readiness choices under a new delegation; its r2 lifecycle rejects post-history threshold replacement and catch-up replay. The prototype's illustrative thresholds never become defaults. CT14 placement, CT36 independent arithmetic review, CT08 execution, CT22 atomicity, real producer completeness, educational assumptions and operational acceptance remain separate.

Full original rationale, alternatives, source-by-source reconciliation and dated handoffs: [19 October proposal and 8 November correction](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/adaptive-learning.md). This relocation creates no approval, does not erase an original limitation and does not treat a historical failed/partial implementation as current behavior.

## Related records

[Current guides](../adaptive-learning.md) · [Decision index](README.md)

### Read-only Teaching readiness — CT06-READINESS-2026-12-03-r1

The Leader's expanded PR #340 completion instruction authorizes the bounded addition `GET /api/me/teaching/readiness?page=&size=` (Instructor-only; default page 0, size 5; maximum 5). Adaptive consumes CourseManagementService.listOwnedCourses solely to enumerate the caller's owned page, then reuses its existing enablement-readiness calculation and approved structure/skill/coverage reads in a read-only REPEATABLE READ snapshot. Rows retain the Course page order and include ready Courses with empty problems. Missing policy returns a configure-policy problem; no threshold is invented. No settings write, enablement, mastery evaluation or mutation replay occurs. Existing enablement admission and write guards are unchanged. Independent review and integration remain separate.
