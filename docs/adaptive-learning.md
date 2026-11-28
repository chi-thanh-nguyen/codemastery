# Mastery-based adaptive learning

This guide explains the course-scoped adaptive model, its effective algorithms and
the boundaries between implemented foundations and the integrated learning flow.
It is for Adaptive, Assessment, Course and frontend contributors. Public payloads
belong to [OpenAPI](api/openapi.yaml); persistence belongs to the
[data model](data-model.md); execution and acceptance evidence belongs to
[Testing](testing.md). The [decision index](decisions/README.md) owns approval
navigation. This guide changes no contract or approval.

## Implementation boundary

Reviewed implementation baseline: `e14b16832875a44f70fa92b95c0c184858f304cc`.
The selected advanced component is rule-based, inside the Spring Boot modular
monolith. It uses no ML model, external AI service or separate Python service.

| Capability | State at the reviewed baseline |
| --- | --- |
| Course-scoped skills, graph validation and mappings | Implemented through `SkillGraph`, `SkillGraphService` and their persistence adapters. |
| Exact mastery arithmetic | Implemented pure `MasteryCalculator` / `MasteryStateClassifier`; persisted mastery remains categorical. |
| Test-out/remedial/continue decision and fixed reasons | Implemented pure engine and guarded recommendation-history writer; these foundations do not constitute quiz-to-mastery orchestration. |
| Placement offer, practice recommendation and Course guidance | Implemented admitted reads; a placement offer writes no initial mastery. |
| Learner/Instructor Mastery Map, insights, history and Learner Home backend reads | Implemented by PR #313 on `main`, including the CT13 mastery-distribution producer and Course read companions. |
| Adaptive settings endpoints | Approved by ADR005; `AdaptiveSettingsService` and its controller are empty on this baseline. Active PR #314 is separate work. |
| Quiz submission → mastery → progress orchestration (AD13) | `MasteryUpdateService` and `QuizSubmittedEventListener` are empty. Submission does not yet execute the approved integrated path. |
| Production Mastery Map frontend | Presentation components exist; `masteryApi.ts` and `useMasteryMap.ts` are empty. Active PR #308 is separate work. |
| Final evaluation, independent acceptance, release and deployment | Separate obligations; no result follows from the classes, approved contracts or this refactor. |

The implemented backend reads are documented in
[ADR011 §§22–23](decisions/011-batch-06-contract-approvals.md#22-ct33-mapping-ancestry-assertion--28-november-2026).
Do not describe a read projection, empty scaffold or preview as a completed learner
journey. Source entry points are under
[`modules/adaptive/`](../backend/src/main/java/com/codemastery/modules/adaptive/).

## Responsibilities and learning flow

The approved flow is enrolment → optional placement diagnostic → lesson →
skill-tagged quiz → Assessment result → mastery update → adaptive decision →
related progress, recommendation history, Mastery Map and in-app notification.
It is a target integration flow, subject to the implementation boundary above.

| Owner | Responsibility and public integration |
| --- | --- |
| Adaptive | Skills, prerequisites, mappings, mastery, decisions, reasons and recommendation history. |
| Assessment | Questions, quiz membership, captured attempts, grading and authoritative submitted evidence. Publishes `QuizSubmittedEvent` through its approved application seam. |
| Course | Canonical content order, enrolments, completion/resume, stored adaptive intent/settings, admission and the Course-root guard. Adaptive uses its public application services. |
| Interaction | In-app notification creation/delivery. Recommendation notifications have an after-commit boundary. |
| Admin/Reporting | Descriptive learning metrics; never owns adaptive decisions. |

Manual assignment grading contributes assessment information but never directly
updates mastery or `LessonProgress`. Completing content does not prove mastery.
Adaptive does not reorder the Course structure or deny advanced lessons solely
because prerequisite mastery is missing. Cross-module calls follow
[ADR001](decisions/001-modular-monolith-module-boundaries.md); foreign repositories
and entities are not integration seams.

## Skills, prerequisites and mappings

Each skill belongs to one Course. Dependency edges mean **skill → prerequisite**;
a graph display may draw prerequisite → dependent only with that meaning labelled.
The graph must be acyclic, with no self-edge or duplicate edge. Adding S → P is
cyclic exactly when P already reaches S. Full reachability has no fixed depth cap.

[`SkillGraph`](../backend/src/main/java/com/codemastery/modules/adaptive/domain/model/SkillGraph.java)
is an immutable domain representation, not a graph database or an admission token.
Graph snapshots use deterministic UUID ordering, not an implied pedagogical
topological order. Same-Course Lesson ancestry must be proved through Course;
independent database foreign keys do not prove it. Referenced identities cannot
be reparented across Courses in place. Invalid stored graphs/mappings fail as
integrity errors; ordinary incomplete coverage is a readiness failure.

Graph/mapping/coverage-affecting writes serialize on Course's existing row in a
read-write READ COMMITTED transaction. Every participating writer must use the
guard; raw SQL/imports are not qualified writers. Concurrent inverse edges must
serialize so that the second writer observes the cycle. Exact commands, deletion
conflicts and provider obligations are in
[ADR005 §§3–5](decisions/005-batch-01-contract-approvals.md#4-ct05-graph-behavior).

## Mastery evidence and classification

The four states are `Unknown`, `Weak`, `Learning` and `Mastered`; stored literals
are lowercase. Missing evidence is Unknown, distinct from zero correct responses.
An explicit stored Unknown row is permitted and differs from an absent row for
placement eligibility. No numeric mastery accumulator is persisted.

Production evidence policy is
[CT06.production, ADR005 §6](decisions/005-batch-01-contract-approvals.md#6-ct06-production-mastery-policy):

1. Use server-accepted, submitted, fully graded quiz/diagnostic evidence with
   complete captured question membership/order, nonnull authoritative correctness
   and consistent learner, skill, attempt, quiz and Course identities. Manual and
   automatic submissions can qualify. Missing rows, null correctness, malformed or
   cross-Course evidence fail before writes; they are not inferred incorrect/Unknown.
2. For each assessed skill, select the greatest eligible attempt by the ascending
   lexicographic tuple `(submitted_at, started_at, quiz_id, attempt_number)`.
   Instants compare in UTC, quiz IDs as lowercase canonical UUID text and numbers
   numerically. UUID is only an equal-time tie-breaker. Selection is per skill,
   not the globally latest attempt or event-arrival order.
3. Count correct eligible items over all eligible items for that skill in the
   selected attempt, with equal question weight and no decay. Unanswered items
   count incorrect only through Assessment's authoritative grading. Rounded quiz
   percentages, client counts and assignment grades are not substitutes.
4. Classify using exact Course-configured rationals. Unassessed skills retain
   their state. Reordered/duplicate delivery recomputes latest evidence rather
   than adding counts or regressing to old evidence. All evidence-backed state
   transitions are permitted; Mastered is reversible, without hysteresis.

| Evidence rate | State |
| --- | --- |
| No evidence | Unknown |
| `rate < weak` | Weak |
| `weak <= rate < mastered` | Learning |
| `rate >= mastered` | Mastered |

The calculator/classifier accept bounded nonnegative integer counts with
`correctCount <= answeredCount` and positive rational threshold operands. They
compare exact `long` cross-products; invalid/null inputs raise
`IllegalArgumentException`. The production history producer is
[`AttemptService`](../backend/src/main/java/com/codemastery/modules/assessment/application/service/AttemptService.java),
with database candidate ordering in its owning persistence adapter. Immutable
submitted answers and used Question definitions, including skill tags, are replay
prerequisites; foreign keys alone do not establish them.

## Settings and effective readiness

Course owns `adaptive_enabled` and the JSONB `adaptive_settings`; Adaptive owns
policy validation. The closed policy is:

```text
{ weak: { numerator: integer, denominator: integer },
  mastered: { numerator: integer, denominator: integer },
  minimumQuestionsPerSkill: integer }
```

Every key is required. Integers are `1..2147483647`; each numerator is at most
its denominator and exact rationals satisfy `0 < weak < mastered <= 1`.
Reject unknown/duplicate keys, nulls, booleans, numeric strings and fractional
numbers. Reduce rational pairs by GCD for canonical responses/comparison. There
are **no production defaults**. `minimumQuestionsPerSkill` is bank readiness,
not a minimum sample size for an attempt.

Effective routing/Test-out requires stored intent plus a valid explicit policy,
at least one Course skill and published Lesson, a valid same-Course DAG/mappings,
every published Lesson mapped, and at least `n` distinct valid bank Question IDs
for every Course skill. All difficulties/kinds count; a Question reused in several
quizzes counts once. Hidden lessons do not expand the published-Lesson predicate;
skills without published lessons still require coverage. Coverage is not proof
of a published executable quiz. Incomplete/unavailable providers fail closed.

Settings updates use the guarded conditional HTTP contract in
[ADR005 §§13–16](decisions/005-batch-01-contract-approvals.md#13-focused-f1f4-amendments--8-november-2026).
GET returns stored intent/policy and a strong state ETag, not a durable readiness
promise. PUT requires matching `If-Match`; successful transformed PUT emits no
validator, so clients GET again for the canonical representation/tag. The ETag is
a state hash, not a monotonic version: A→B→A returns the same tag.

Threshold changes, including first policy assignment, require no submitted Course
attempts and no stored mastery for its skills. Missing history providers fail
closed. Same-policy toggles and coverage-minimum edits remain allowed. Disabling
preserves history and earned progress; re-enabling validates readiness without
whole-Course recomputation or catch-up. Later authoring may invalidate readiness
without changing stored intent. Legacy history must not be deleted to bypass the
barrier. Post-history policy repair requires separate authorization.

These are approved contracts; the settings service is not implemented on the
reviewed baseline. The Final demonstration selects weak `1/2`, mastered `4/5`,
`n=6` under [ADR013 §16.1](decisions/013-batch-08-contract-approvals.md#161-ct15-f-adaptive-2026-11-15-r2--demonstration-policy-resolves-141),
not application defaults or empirical learning thresholds.

## Lesson routing and explainability

The implemented pure
[`AdaptiveDecisionEngine`](../backend/src/main/java/com/codemastery/modules/adaptive/application/decision/AdaptiveDecisionEngine.java)
follows [ADR011 §§6–9](decisions/011-batch-06-contract-approvals.md#7-ct07routing):

1. In published canonical Lesson order, test out incomplete Lessons with a
   nonempty mapped-skill set whose every skill is Mastered. Treat these as
   completed for the remaining calculation. Emit skip drafts in that order.
2. Order Weak skills by their first mapped published-Lesson index (unmapped last),
   then lowercase UUID. For each, consider only direct prerequisites that are
   not Mastered and have a published Lesson. A prerequisite targets its first
   incomplete mapped Lesson after test-out, otherwise its first mapped Lesson
   for review. Choose by target index, then prerequisite UUID; the first Weak
   skill with a candidate supplies the remedial draft.
3. Otherwise continue to the first incomplete canonical Lesson. If neither a
   remedial candidate nor an incomplete Lesson exists, emit no guidance draft.

Completed Courses can still receive remedial review. Unknown does not itself
trigger remedial but is unmastered as a prerequisite. Unmapped Lessons cannot be
tested out; they can be a continuation target. Hidden lessons cannot be targets.
Warnings contain unmastered direct prerequisites of mapped skills, excluding
prerequisites already mapped to that Lesson, deduplicated in reason-name order.
Warnings never block access.

Reasons are fixed English templates in
[`RecommendationReasonBuilder`](../backend/src/main/java/com/codemastery/modules/adaptive/application/recommendation/RecommendationReasonBuilder.java).
Skill names are inserted verbatim in quotes, sorted by case-sensitive Java
`String.compareTo`, then lowercase UUID for equal names; no normalization or locale
collation is substituted. Exact templates stay in that implementation and ADR011 §9.

## Practice difficulty

Unknown/Weak target Easy, Learning targets Medium and Mastered targets Hard.
Fallback orders are `Easy → Medium → Hard`, `Medium → Easy → Hard`, and
`Hard → Medium → Easy`. Under Leader decision E02,
[ADR013 §19](decisions/013-batch-08-contract-approvals.md#19-leader-decision-e02-and-practice-difficulty-consumption--15-november-2026),
this selects a **whole published practice Quiz**, without filtering captured
questions or changing evidence/grading rules.

For a Lesson, its mapped skill with the easiest target governs; ties use the
reason-name order. Assessment supplies profiles for quizzes whose nonempty skill
set is contained in the Lesson's mapped skills. Only quizzes with exactly one
difficulty qualify. Walk the governing fallback order; at the first available
level, choose title by Java `String.compareTo`, then lowercase UUID. No candidate,
no mappings or disabled adaptation yields no recommendation. The read persists
nothing, starts no Attempt and does not hide other quizzes or block access.
[`PracticeDifficultySelector`](../backend/src/main/java/com/codemastery/modules/adaptive/application/decision/PracticeDifficultySelector.java)
and `RecommendationService` implement this boundary.

## Recommendation history and read models

History preserves type, target Lesson, reason and time per Enrollment. The latest
continue/remedial row is selected before visibility filtering; never fall back to
an older row. Equal greatest guidance timestamps are an integrity failure. A
continue/remedial draft is appended only when type, target or reason differs;
each newly tested-out Lesson produces one skip. A processing run samples one
microsecond-precision instant strictly later than every previous row for that
Enrollment. A non-advancing clock fails and rolls back; it is not repaired by a
fabricated timestamp. `AdaptiveDecisionService.recordAndPublish` requires the
caller transaction and already-applied test-outs; it does not orchestrate AD13.

Admitted reads use one read-only REPEATABLE READ snapshot. Course guidance shows
the latest history row only when adaptation is enabled, its target is currently
published and re-running the engine reproduces the same type/target/reason.
No readiness recalculation or write occurs in these reads. Mapping ancestry is
asserted through Course before hidden targets are filtered. A valid hidden
same-Course mapping is excluded; a foreign/missing target fails integrity.

Learner Home uses page-level graph/mastery/history reads and the same visibility
predicate. It includes ACTIVE published-Course memberships; COMPLETED membership
is omitted even when Course guidance can still admit that learner for remedial
review. An included row without visible guidance has null recommendation/target
title. Historical rows remain available to authorized history consumers.

Mastery Maps include every Course skill and resolve an absent mastery row to
Unknown; their payload does not expose a row-presence flag. Score/time are null
when Assessment has no evidence. Placement separately checks row presence and
is offered only for admitted
joined membership, adaptive intent/settings, a nonempty skill set, no stored
mastery row (even an explicit Unknown suppresses it), and Assessment's server-selected
diagnostic. Skipping is navigation with no write. Owner insights consume Auth's
bounded public names and owning-module projections; projections are not foreign
persistence access. Screens must disclose: “Mastery states reflect the latest
submitted quiz evidence for each skill.”

## Submission transaction and failure semantics

The approved integration in
[ADR011 §§3–5](decisions/011-batch-06-contract-approvals.md#4-ct08execution)
is still an AD13 obligation. Assessment flushes grading/terminal rows, then
publishes `QuizSubmittedEvent` synchronously. Exactly the approved Adaptive
subscriber runs in the same thread/transaction; no async, after-commit Adaptive
listener, `REQUIRES_NEW`, queue or outbox substitutes for it.

Lock order is Course root → Quiz → Attempt → AttemptAnswers → mastery rows →
Enrollment → LessonProgress → recommendation inserts. The execution reads current
latest evidence under that guard, classifies only assessed skills and then applies
routing/progress/history only for joined membership with enabled, ready adaptation.
Unconfigured Courses have no Adaptive effect. Disabled/not-ready Courses and
left/absent membership get mastery only under a valid policy; disabled Courses
skip readiness/coverage/routing calls. Malformed policy is failure, not Unknown.

Quiz result, mastery, related progress and recommendation history must commit or
roll back together. Mastery skips affect missing/incomplete progress only and
never relabel/reverse a completed row. Repeated terminal submission publishes no
new event. An overdue older Attempt cannot regress mastery because latest evidence
is selected again. No automatic mutation retry, replay job or exactly-once ledger
is supplied.

The client must save the complete answer masks successfully before each Submit.
A failed submit rolls its supplied masks back too, retaining the last committed
save. This protects masks M only while another accepted writer has not saved N:
A-save-M, B-save-N, A-submit-M rollback retains N; expiry later grades N if unchanged.
Equal masks guarantee equal grading, not equal subsequent mastery/routing inputs.
After failure/unknown outcome, read the Attempt and reconcile explicitly; do not
automatically resave over another tab.

Transient causes may clear on deliberate resubmission or the ordinary scheduler's
next pass; deterministic corruption keeps failing. Disabling through an approved
settings operation can avoid routing-stage failures only, with unchanged valid
policy; it cannot repair policy/evidence/classification/mastery-write failures.
No manual DB edit, bypass, regrade or new repair capability is authorized here.
ADR011 §5's operational risk acceptances remain separate from technical approval.

The approved CT29 subscription in
[ADR012 §9.4](decisions/012-batch-07-contract-approvals.md#94-ct29--recommendation-created)
creates notifications only after the submission unit commits, in Interaction's own
transaction. Its `NotificationEventListener` is empty at this baseline. Per event,
subject to the contract's current visibility check, at most two notifications are
allowed: one for an inserted remedial row and one aggregate notification for all
inserted skips, keyed by the lowest skip-recommendation UUID. Continue never
notifies. Notification failure cannot roll back committed learning state, and a
rolled-back submission must never notify.

<a id="18-interim-only-local-calculation-approval"></a>

## Evaluation, limitations and provenance

The academic component must be integrated into the main flow, evaluated against
the same Course's linear path and demonstrated live with at least two learners
receiving different flows/maps. An isolated calculator, static map or single API
call is insufficient. [ADR013 §§5–6](decisions/013-batch-08-contract-approvals.md#5-ct36f-scenarios)
owns the deterministic `final-v1` oracles: 20 skills, 24 prerequisite edges and one
Lesson per skill. P1 tests out L01–L10 and continues to L11; P2 tests out L01–L07
and receives L08 remedial for weak Loop Control; P3 receives L01 remedial.
Expected divergence is 10/7/0 versus the linear baseline's 0. Routing uses G01–G24,
G′01–G′24 and P2-R; mastery correctness uses M01–M11.

The ≥80% routing-correctness figure is an evaluation target, never a mastery
threshold. Learning gain is a labelled simulation/procedure demonstration, not
real-student evidence; ADR013 §16.2 selects no pilot. The architecture's approximate
20–25 skills/120 questions are content expectations, not current seed counts or
per-skill readiness. Inspect actual [sample data](../sample-data/README.md).

Leader-accepted academic limitation E02: equal-weight latest-attempt evidence can
classify a skill Mastered after a few correct Easy answers. The bank minimum does
not prevent this. This is not evidence of learning, an empirical threshold
validation or acceptance of unrelated operational/security risks.

The Interim pure prototype remains separately approved by ADR002: absent evidence
→ Unknown; below `1/2` → Weak; `1/2` through below `3/4` → Learning; at least `3/4`
→ Mastered, using explicitly passed validated rationals. It approves no persistence,
event, clock, history, progress or routing effect. Independently reviewed arithmetic
oracles and reproducible execution remain required; prototype values are not Final
defaults. <a id="19-ct06-reconciliation-and-completion-proposal"></a>

The original CT06 proposal, PR #86 discrepancies, its 21-test historical
execution and exact authority/exclusions are retained in
[Adaptive policy provenance](decisions/adaptive-policy-provenance.md).

For future capability work, update its owning topic here, the applicable effective
decision, OpenAPI and source together under existing authorization. Put suite and
acceptance obligations in Testing and revision-specific results in its evidence
catalogue/attributable PR. Preserve separately approved and unimplemented states;
this maintenance guidance introduces no new approval process.
