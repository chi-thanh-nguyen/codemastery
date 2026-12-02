# Mastery-based adaptive learning

## Overview

This guide explains the course-scoped adaptive model, its effective algorithms and
the boundaries between implemented foundations and the integrated learning flow.
It is for Adaptive, Assessment, Course and frontend contributors. Public payloads
belong to [OpenAPI](api/openapi.yaml); persistence belongs to the
[data model](data-model.md); execution and acceptance evidence belongs to
[Testing](testing.md). The [decision index](decisions/README.md) owns approval
navigation. This guide changes no contract or approval.

<a id="implementation-boundary"></a>

## Responsibilities and boundaries

Backend implementation baseline: `490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`.
The selected advanced component is rule-based, inside the Spring Boot modular
monolith. It uses no ML model, external AI service or separate Python service.

| Capability | Implementation and remaining scope |
| --- | --- |
| Course-scoped skills, graph validation and mappings | Implemented through `SkillGraph`, `SkillGraphService` and their persistence adapters. |
| Exact mastery arithmetic | `MasteryCalculator` / `MasteryStateClassifier` are used by the submission orchestration; persisted mastery remains categorical. |
| Test-out/remedial/continue and explainable history | The pure engine, Course progress participant and guarded history writer are connected to eligible quiz submission/finalization. |
| Placement offer, practice recommendation and Course guidance | Implemented admitted reads; a placement offer writes no initial mastery. |
| Learner/Instructor Mastery Map, insights, history and Learner Home backend reads | Implemented by PR #313 on `main`, including the CT13 mastery-distribution producer and Course read companions; Admin metrics composition/REST remains separate. |
| Adaptive settings and enablement | Instructor GET/PUT, guarded conditional replacement, readiness and threshold freeze are implemented. FE18 consumes them through the Course editor Settings tab alongside its Skills graph/mapping workflows. |
| Quiz submission → mastery → progress orchestration | AD13 implements the synchronous transaction for manual submission and scheduler finalization; diagnostic initialization uses the same path. |
| Learner and Instructor read presentation | Learner Mastery Map and the bounded S9 diagnostic journey are implemented in [PR #308](https://github.com/chi-thanh-nguyen/codemastery/pull/308), alongside Course/Lesson advisories and quiz results. [Frontend handoff rules](decisions/frontend.md#mastery-map-and-diagnostic-handoffs) govern their composition. FE09 Course/Lesson guidance and Recommended practice are implemented in [PR #326](https://github.com/chi-thanh-nguyen/codemastery/pull/326); independent review and protected integration remain separate. Adaptive Home and Instructor insights UI remain separate. |
| Recommendation/result notification subscriptions | IN15 consumes the four approved producer events after commit, separately from Adaptive's synchronous subscriber. |
| Final evaluation, independent acceptance, release and deployment | Separate obligations; no result follows from the classes, approved contracts or this refactor. |

The implemented backend reads are documented in
[ADR011 §§22–24](decisions/adaptive-learning.md#adr011-ct33-mapping-ancestry-assertion--28-november-2026).
Do not describe a read projection, empty scaffold or preview as a completed learner
journey. Source entry points are under
[`modules/adaptive/`](../backend/src/main/java/com/codemastery/modules/adaptive/).

## Responsibilities and learning flow

The implemented backend flow is enrolment → optional placement diagnostic → lesson →
skill-tagged quiz → Assessment result → mastery update → adaptive decision →
related progress, recommendation history, Mastery Map and in-app notification.
The Learner Quiz and S9 diagnostic routes consume this backend path; the diagnostic
initializes only its captured skills and hands off to the Learner Mastery Map.
Remaining screen delivery, seeded-profile evaluation, independent QA, operational
risk acceptance and release acceptance remain separate.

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
[ADR001](decisions/architecture.md); foreign repositories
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
[ADR005 §§3–5](decisions/adaptive-learning.md#adr005-ct05-graph-behavior).

## Mastery evidence and classification

The four states are `Unknown`, `Weak`, `Learning` and `Mastered`; stored literals
are lowercase. Missing evidence is Unknown, distinct from zero correct responses.
An explicit stored Unknown row is permitted and differs from an absent row for
placement eligibility. No numeric mastery accumulator is persisted.

Production evidence policy is
[CT06.production, ADR005 §6](decisions/adaptive-learning.md#adr005-ct06-production-mastery-policy):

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

Implemented settings GET/PUT use the guarded conditional HTTP contract in
[ADR005 §§13–18](decisions/adaptive-learning.md#adr005-focused-f1f4-amendments--8-november-2026).
GET returns stored intent/policy and a strong state ETag, not a durable readiness
promise. PUT requires matching `If-Match`; successful transformed PUT emits no
validator, so clients GET again for the canonical representation/tag. The ETag is
a state hash, not a monotonic version: A→B→A returns the same tag.

Each PUT includes a valid explicit policy, including disable requests. Every
requested `true`, even a no-op, revalidates readiness under the Course root.
Known insufficient readiness is an explainable 409; corrupt or unavailable providers
fail safely with 500. Conditional checks precede history/readiness effects against the same fresh state. Required
`If-Match` uses strong comparison; optional `If-None-Match` uses weak comparison.
Either failed condition is 412, never a successful write or 304; missing If-Match
is 428, malformed headers are 400, and `If-Match: *` is unsupported. Header lists,
weak tags, quoted commas and repeated-line syntax follow the exact ADR005 rules.
CT03 ownership precedes conditional syntax; ordinary MVC malformed-body rejection
can occur before the controller. All responses are no-store.

Threshold changes, including first policy assignment, require no submitted Course
attempts of any kind or learner, including hidden-Quiz/malformed submitted history,
and no stored mastery for its skills, including explicit Unknown rows or learners
outside current enrolment. These are existence checks; incomplete captured
history cannot silently reopen configuration. Missing history providers fail closed. Equivalent normalized fractions, same-policy
toggles and coverage-minimum edits
remain allowed without consulting the threshold-change history barriers. Disabling
preserves history and earned progress; re-enabling validates readiness without
whole-Course recomputation or catch-up. Later authoring may invalidate readiness
without changing stored intent. Legacy history must not be deleted to bypass the
barrier. Post-history policy repair requires separate authorization.

Settings-only execution bounds are selected by
[ADR005 §17](decisions/adaptive-learning.md#adr005-ad08-bounded-execution-and-explainable-errors--29-november-2026):
2,000 ms per PostgreSQL statement and 10,000 ms per transaction by default,
configurable through the setup guide. They apply only to the settings entry,
including compatible outer completion, and preserve shorter existing limits; a
longer already-running nonzero transaction timer is rejected. Nested entry never
resets the budget. A database installation marker, nonzero LOCAL limits and
monotonic/interruption checks at reuse, callback return and precommit fail closed
if savepoint rollback loses the bounds; lost timers are not reinstalled. Hard
transaction expiry terminates the connection and rolls back/releases locks, so
the pool must retire it. These are engineering failure bounds, not a production
latency/capacity guarantee or proof that HTTP disconnect cancellation was observed.
Unknown commit outcomes require a fresh authorized GET and deliberate reconciliation.

FE18 preserves a paired GET body/strong ETag snapshot separately from its draft,
submits one deliberate PUT and obtains a new pair after acknowledgement. Bounded
public readiness/freeze/busy errors follow [ADR005 §18](decisions/frontend.md#adr005-18-fe18-bounded-public-errors-and-production-settings--29-november-2026); arbitrary diagnostics are
never forwarded. Reclassification, automatic mutation replay and catch-up are absent.

The Final demonstration selects weak `1/2`, mastered `4/5`,
`n=6` under [ADR013 §16.1](decisions/verification-and-evaluation.md#adr013-ct15-f-adaptive-2026-11-15-r2--demonstration-policy-resolves-141),
not application defaults or empirical learning thresholds.

## Lesson routing and explainability

The implemented pure
[`AdaptiveDecisionEngine`](../backend/src/main/java/com/codemastery/modules/adaptive/application/decision/AdaptiveDecisionEngine.java)
follows [ADR011 §§6–9](decisions/adaptive-learning.md#adr011-ct07routing):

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
collation is substituted. Exact templates stay in that implementation and [ADR011 §9](decisions/adaptive-learning.md#adr011-ct07reasons).

## Practice difficulty

Unknown/Weak target Easy, Learning targets Medium and Mastered targets Hard.
Fallback orders are `Easy → Medium → Hard`, `Medium → Easy → Hard`, and
`Hard → Medium → Easy`. Under Leader decision E02,
[ADR013 §19](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#19-leader-decision-e02-and-practice-difficulty-consumption--15-november-2026),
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

The integration in
[ADR011 §§3–5, 24](decisions/adaptive-learning.md#adr011-ct08execution)
is implemented by `MasteryUpdateService` and `QuizSubmittedEventListener`.
Assessment flushes grading/terminal rows, then
publishes `QuizSubmittedEvent` synchronously. Exactly one Adaptive
subscriber runs in the same thread/transaction; Interaction is the separate approved
after-commit subscriber of the same event. No async, after-commit Adaptive
listener, `REQUIRES_NEW`, queue or outbox substitutes for it.

Lock order is Course root → Quiz → Attempt → AttemptAnswers → mastery rows →
Enrollment → LessonProgress → recommendation inserts. The execution reads latest
evidence under that guard and validates its identity, chronology and exact counts
before any mastery write. It classifies only assessed skills, then applies routing,
progress and history only for joined membership with enabled, ready adaptation.
Unconfigured Courses have no Adaptive effect. Disabled/not-ready Courses and
left/absent membership get mastery only under a valid policy; disabled Courses
skip readiness/coverage/routing calls. Malformed policy is failure, not Unknown.
For joined, enabled execution, Course
proves every persisted mapping target's ancestry under the held root before
publication filtering ([ADR011 §24](decisions/adaptive-learning.md#adr011-ad13-execution-mapping-ancestry-and-completion--29-november-2026)). Valid hidden same-Course mappings stay invisible;
foreign or missing targets roll back the whole unit. Disabled, unconfigured and
LEFT/absent-membership cases do not call this readiness assertion.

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
[ADR011 §5](decisions/adaptive-learning.md#adr011-ct08failure)'s operational risk acceptances remain separate from technical approval.

IN15 implements [ADR012 §§8–9](decisions/interaction-and-administration.md#adr012-event-execution-rules-shared-by-9):
`NotificationEventListener` consumes content publication, Assignment grading,
quiz submission and recommendation-created events with AFTER_COMMIT,
REQUIRES_NEW and fallback execution disabled. Adaptive remains the only synchronous
quiz-event subscriber. A rolled-back producer never notifies; failure of the
notification transaction cannot undo committed learning state. This is best-effort
delivery without an outbox, durable retry/backfill or a pool-capacity guarantee.

CT29 creates at most two notifications for an inserted recommendation run: one
visible remedial recommendation and one aggregate for all skips, keyed by the
lowest lowercase skip-recommendation UUID. Continue never notifies. Course
publication is checked at consumption; a remedial or single-skip message also
requires its target Lesson to remain published. Multiple skips use the Course-only
aggregate. Exact derived IDs/messages and other event-specific eligibility remain
in ADR012; [the data model](data-model.md#interaction-and-audit-lifecycle) summarizes
their persistence and transaction boundaries. Independent QA and [ADR011 §5](decisions/adaptive-learning.md#adr011-ct08failure)'s
pending operational-risk acceptance remain separate from implementation.

<a id="18-interim-only-local-calculation-approval"></a>

## Evaluation, limitations and provenance

The academic component must be integrated into the main flow, evaluated against
the same Course's linear path and demonstrated live with at least two learners
receiving different flows/maps. An isolated calculator, static map or single API
call is insufficient. [ADR013 §§5–6](decisions/verification-and-evaluation.md#adr013-ct36f-scenarios)
owns the deterministic `final-v1` oracles: 20 skills, 24 prerequisite edges and one
Lesson per skill. P1 tests out L01–L10 and continues to L11; P2 tests out L01–L07
and receives L08 remedial for weak Loop Control; P3 receives L01 remedial.
Expected divergence is 10/7/0 versus the linear baseline's 0. Routing uses G01–G24,
G′01–G′24 and P2-R; mastery correctness uses M01–M11.

The ≥80% routing-correctness figure is an evaluation target, never a mastery
threshold. Learning gain is a labelled simulation/procedure demonstration, not
real-student evidence; [ADR013 §16.2](decisions/verification-and-evaluation.md#adr013-learning-gain-evaluation--no-real-student-pilot-resolves-142) selects no pilot. The architecture's approximate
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
[Adaptive policy provenance](decisions/adaptive-learning.md).

For future capability work, update its owning topic here, the applicable effective
decision, OpenAPI and source together under existing authorization. Put suite and
acceptance obligations in Testing and revision-specific results in its evidence
catalogue/attributable PR. Preserve separately approved and unimplemented states;
this maintenance guidance introduces no new approval process.
