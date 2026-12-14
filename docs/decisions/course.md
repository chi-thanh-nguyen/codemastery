# Course decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

CT03 r1 predicates remain effective. Batch 1 completes only the named U07/structure/guard/settings boundaries; Batch 2 adds manual progress/resume/authoring; Batch 6 adds actorless atomic participation only under its approved execution guard. Historical pending/U07 prose is governed by those explicit scoped amendments, not by date or file order.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [ADR001 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 3 topic slices; unrelated decisions stay with their owning domain |
| [ADR002 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 3 topic slices; unrelated decisions stay with their owning domain |
| [ADR006 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 6 topic slices; unrelated decisions stay with their owning domain |
| [ADR007 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR005 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 3 topic slices; unrelated decisions stay with their owning domain |
| [ADR011 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr001-12-ct03-access-and-consumer-contract-reconciliation"></a>

## CT03 access predicates and exact consumer bindings

| Record | Authority and scope |
| --- | --- |
| [12. CT03 access and consumer contract reconciliation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L488-L880) | CT03-2026-10-21-r1: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. U07 is subsequently completed only within the Batch 1 amendment scope. |

> **Focused amendment:** [CT03-B1-2026-11-08-r3](adaptive-learning.md#adr005-focused-f1f4-amendments--8-november-2026) adds expected-state settings storage and fail-fast settings admission on the same Course guard, with explicit transaction/cache/rollback acceptance. The r2 U07/structure and seven original assertions remain unchanged; only the named r2 write signature is superseded.

> **8 November 2026 amendment:** [ADR005 §§3/5/7/9](adaptive-learning.md#adr005-amendments-prerequisites-and-compatibility), `CT03-B1-2026-11-08-r2` (DELEGATED_APPROVED), completes the former U07 structural/no-extra-read gate and adds only the named Course structure/guard/settings boundaries. The original r1 text below is preserved; its U07 pending and combined checklist dispositions are historical where replaced by that amendment. All seven assertions, U03/U04, access/error policy and approval provenance remain unchanged. The amendment was pending integration when written; the [9 November integration confirmation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L3-L7) records its later integration. ADR004 retains r1's earlier effectiveness.

### Status, authority and inspected baseline

**CT03-2026-10-21-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED for the CT03-owned scope.** On
2026-10-21 (Asia/Ho_Chi_Minh), Project Leader @chi-thanh-nguyen explicitly
delegated actual technical approval, reaffirmation and justified refinement of
CT01/CT03 in “CodeMastery — Complete CT01/CT03 Technical Approval Under Explicit
Leader Delegation”. Following independent reconciliation, Codex, as delegated
technical approval authority, **approves §§12.3–12.6's CT03 predicates, all seven
assertion signatures, U03 and U04 Course-side bindings, and U07 authorization**.
This resolves the 18 October proposal's technical-approval gate; it is not a
human GitHub review, protected integration or implementation authorization.
At the 21 October recording, new approvals awaited protected integration;
effective ADR002 `CT03.catalogue`
and §11.4's separately approved CT01.identity/U01 retain their own provenance.
Full U07 and the combined CT03 consumer/signature criteria were then
BLOCKED_OR_UNRESOLVED solely for the CT40-owned structural contract; the
[8 November U07 completion](#adr005-31-course-lesson-identities-and-structure) later resolves
only that bounded prerequisite.
No approval of CT40 or another Issue is delegated here.

Sections 12.4–12.6 are the single detailed record of the approved internal CT03
access contract. OpenAPI retains the separately approved REST contracts; its CT03
extension and the data-model note reference this record rather than duplicate it.

### Historical approval and contract reconciliation

| Decision and source | Approved scope; current implementation/consumer evidence and gap | Classification | Disposition |
| --- | --- | --- | --- |
| Foundation: PR #2 `418b8eb`, PR #4 V002, PR #5 `f85628e`; ADR001 §§3–9; current CODEOWNERS/PR #80 | Six modules, Course ownership, existing service locations and scalar references. Foundation/schema and file presence approve no feature query or cross-module callable. | APPROVED_AND_CONSISTENT | REUSE |
| V002; data model §11 | Publication hidden/published; enrolment active/completed/left; one row per learner/course; chapters have no publication state. These are representation facts, not access/mutation policy. | APPROVED_AND_CONSISTENT | REUSE |
| ADR002 CT03.catalogue / PR #73 `729ba60` | Anonymous published metadata; uniform missing/hidden 404; only published lesson headings in public syllabus. Current OpenAPI agrees; CO03/04/05 and FE07/QA02 lack running queries. No defect warrants replacement. | APPROVED_AND_CONSISTENT | REAFFIRM |
| ADR002 CT21.catalogue / PR #73 | Four-field summary and bounded detail, fixed pagination/order; instructorId-only is intentionally partial US-02. Search/filter, display-name REST composition and authoring remain outside approval. | APPROVED_BUT_INCOMPLETE | REUSE bounded DTOs; DEFER extensions to CT21 |
| ADR002 CT18.minimum / PR #73 | Safe ProblemDetail and 400/401/403/404 conventions. PR #78 supplies shared MVC primitives, not Course decisions or security-chain integration. | APPROVED_AND_CONSISTENT | REUSE |
| CO01 / PR #77 `9007494`; Issue #30, 17 October Leader acceptance | Accepted Course records/enums/scalar entities, including explicit two-file scope extension. No authorization, repository queries, JPA cross-module associations or PostgreSQL access evidence follows. | APPROVED_AND_CONSISTENT | REUSE representations |
| SH01 / PR #78 `166484e`; Issue #50, 17 October ratification | Bounded error/page/config/correlation findings ratified; historical bypass is non-retroactive. Independent human review remains outstanding; local MVC tests are not real Course/Auth integration. | APPROVED_BUT_INCOMPLETE | REUSE contracts; DEFER implementation acceptance to SH01 |
| PR #81 `35abfdb`, CourseFixtures | Reviewed structural helpers over CO01 types; construction is unchecked and supplies no access oracle or business policy. | APPROVED_AND_CONSISTENT | REUSE fixtures only with explicit case inputs |
| ADR002 CT01.core / PR #73 | Current Auth-owned status/role validation is approved. This slice does not select a role-inheritance policy; this revision separately approves the explicit CT03 role restrictions below. Auth implementation remains empty. | APPROVED_AND_CONSISTENT | REUSE current-account validation; EXTEND CT03 role policy under current delegation |
| CT01.identity / PR #82 `39748f6`; §11.4; explicit Leader instruction 2026-10-18 recorded in PR #83 | Shape integrated; Course review exists. The historical Leader approval covers read-only identity/U01 only. No Auth/Frontend PR review or implementation/verification is inferred. New CT01 decisions and personal risk acceptance have their separate record, not authority from the earlier merge. | APPROVED_AND_CONSISTENT | REAFFIRM facade; preserve bounded U01 and other-Issue gates |
| CT22 #43; V002 lifecycle facts | Row reuse/history preservation are approved; mutation, repeat-request, progress/resume and atomic execution policies remain unresolved. A read predicate must not supply them. | APPROVED_BUT_INCOMPLETE | CLARIFY separation; DEFER CT22 choices |
| CT40 #46 | Structural Course/lesson lookup, skill tagging and question coverage signatures/placement remain unresolved; CT03 cannot approve them indirectly. | UNRESOLVED | DEFER structural interface; provide CT03 authorization prerequisite |
| CT03.learning-access and U03/U04 Course checks / Issue #22; proposal PR #83 | Architecture supplies required outcomes; this revision approves exact predicates and seven signatures in §§12.4–12.6. U04 now derives ancestry privately from its actual Lesson ID, resolving the former missing-context input. | DELEGATED_APPROVED; integration pending | EXTEND; REFINE the unapproved two-ID U04 proposal, not an effective contract |
| Stale status prose: CONTRIBUTING says OpenAPI empty; data-model §11 says initial representations unimplemented | Actual OpenAPI and accepted CO01 supersede those implementation-status observations, not architecture. Report stale CONTRIBUTING wording; this task does not edit it. | CONFLICTING_OR_OUTDATED | CLARIFY relevant data-model status; DEFER unrelated prose repair |

No CT03 access implementation was found to classify IMPLEMENTED_NOT_APPROVED.
Missing approval/verification is not a demonstrated access-control defect. PR
numbers above refer to `https://github.com/chi-thanh-nguyen/codemastery/pull/<number>`;
Issue #30/#50 contain the bounded current ratifications and retained historical
exceptions, not authority for future review/check bypasses.

### Catalogue reaffirmation and alternatives

Reaffirm ADR002 `CT03.catalogue` unchanged. Anonymous list/detail remain independent
of Auth identity and membership. Apply publication filtering before pagination,
counting and DTO mapping; totalElements must not count hidden courses. Missing
and unpublished detail share the same CT18 404 representation. Public syllabus
contains published lesson headings only, omits chapters without them and preserves
chapter/lesson positions. No chapter publication flag exists. No hidden title,
lesson body/material/storage URL, enrolment/progress or adaptive settings escapes.
Reuse CT21's existing fields, query validation and ordering; no new REST route,
payload field, search/filter option or instructor lookup is needed for this slice.

| Question | Selected solution and reason | Alternatives rejected or left separate |
| --- | --- | --- |
| Public discovery | Retain anonymous published projection and 404 concealment; satisfies approved discovery without Auth coupling. | Mandatory login adds no required protection to public metadata; 403 for hidden public detail discloses existence. |
| Learner membership | Current enrolment ACTIVE or COMPLETED permits learning; LEFT/absent does not. Completion must not revoke study access. | ACTIVE-only denies completed-course learning; any historical row would let departed learners read. |
| Hidden content | Learner requires published Course and selected Lesson/material; owning Instructor may preview drafts. | Enrolment alone would expose hidden content contrary to US-10; published-only Instructor access prevents draft preparation. |
| Callable shape | Named void assertions in existing CourseAccessService; five public methods for identified external consumers, two package-private Course-only methods; derive actor inside Course from CT01 facade. | Boolean mode flags obscure purpose; caller-supplied actor UUID/role is impersonation-prone; exporting Course-only helpers, entity-returning or new interface files adds unnecessary coupling/scope. |
| Consumer data | Course asserts its access/ancestry; consumer owns assessment/post/graph-specific rules. | One universal gate would implicitly approve CT04/CT10/CT12/CT22/CT40 behavior or require their whole completion. |

### Learning-access predicates and failure order

All new protected predicates consume the CT01 §11.4
`UserAccountService.requireCurrentIdentity()` boundary, explicitly signed off by the
Leader on 2026-10-18 as recorded above. No caller-provided actor,
role, enrollment row, request DTO or token claim proves identity. Its approved
active-account check must precede protected work. The identity approval does not
approve the new CT03 predicates: this revision supplies their independent delegated
technical approval, pending protected integration at that 21 October recording.
Catalogue and identity do not
depend on logout selection; the separately authorized CT01 revision records its
own decision and personal risk acceptance. The capability/role restrictions below,
including Administrator exclusion, are now CT03-approved, not attributed to CT01.core.

| Predicate | Permitted actor and Course-owned conditions |
| --- | --- |
| Enrolment eligibility | Learner; published Course. No enrolment is created and no existing ACTIVE/COMPLETED/LEFT row is rejected merely to choose repeat/re-enrolment semantics; CT22 owns the operation. |
| Learner Course access | Learner; published Course; self enrolment ACTIVE or COMPLETED. LEFT/absent denies. |
| Learner Lesson access | Learner Course access plus actual Lesson → Chapter → requested Course ancestry and published Lesson. |
| Course ownership | Instructor with Course.instructorId equal to trusted self UUID; hidden or published Course allowed. No Administrator inheritance. |
| Lesson ownership | Course ownership plus actual Lesson/Chapter ancestry; hidden or published Lesson allowed. |
| General Lesson read | Learner Lesson access OR owning Instructor preview. No other role/capability is granted. |
| Material read | General Lesson read plus actual material → requested Lesson ancestry; Learner also requires published material. Owner preview may include hidden material. Storage delivery remains CT09. |

For valid nonnull identifiers, apply the following precedence to assertions with
an explicit Course ID. The lesson-only general-read assertion has the bounded
concealment rule immediately below.
The first failing stage determines the result; stop the assertion at that result
and issue no further resource queries after denial. Evaluate applicable conditions
against the coherent snapshot described below; this order defines observable
failure precedence, not a requirement for one database round trip per stage.

| Stage | Required decision and failure |
| --- | --- |
| 1. Authentication | Missing/invalid credentials or missing/locked current account → generic 401 under CT01/CT18, regardless of role or resource state. |
| 2. Role | Require the predicate's role from the table above. General Lesson/material reads accept Learner or Instructor; the other predicates have one required role. Unsupported role → 403 before Course/descendant lookup, including when the requested resource is missing or hidden. |
| 3. Course availability/concealment | Missing Course → 404. Hidden Course → 404 for Learners and non-owning Instructors; an owning Instructor admitted by stage 2 may continue. Visibility concealment precedes membership denial. |
| 4. Course authorization | On a published Course, Learner learning-access/read predicates require self membership ACTIVE or COMPLETED; LEFT/absent → 403. Enrolment eligibility does not require membership. An Instructor admitted by stage 2 must own the Course; non-owner on a published Course → 403. |
| 5. Scoped descendants | For predicates accepting Lesson/material IDs, prove actual ancestry within the admitted Course and requested Lesson. Missing/foreign descendant → 404. Learner requires published Lesson and, when selected, material; hidden descendant → 404. Owning Instructor preview/ownership permits hidden descendants. Course-level predicates have no descendant stage. |

All stage-3/5 unavailable outcomes use the same safe 404 representation. Never
look up a foreign descendant independently and reveal its real Course. Required
identity/data-provider failures fail closed with safe 500; they are not missing
resources, authentication denials or permission to continue. An earlier denial
does not require a later provider call.

**Lesson-only general read:** `requireLessonReadAccess(UUID lessonId)` first
applies stages 1–2 (401, then unsupported-role 403 before Course data access).
Course privately resolves Lesson → Chapter → Course and evaluates the general
read predicate in one coherent Course-owned query snapshot. A missing Lesson,
broken ancestry, hidden Course/Lesson for a Learner, absent/LEFT membership or
non-owning Instructor all yield the same safe **404**. An active/completed Learner
member of the published Course with published Lesson, or the owning Instructor
previewing either publication state, passes. Provider failure remains safe 500.
No authoritative Course scope was supplied by this caller, so resource-dependent
denials are concealed rather than exposing Course or Lesson existence through 403.
This intentionally narrower, named rule does not change explicit-Course-ID
precedence above or the CT18 representation. It returns no structural context.

HTTP malformed UUID syntax is CT18 400 after protected authentication admission;
these Java signatures accept only nonnull UUIDs. Null is an internal caller-contract
error (IllegalArgumentException, safe 500 at the HTTP boundary), not a resource
lookup or a new client validation policy. Anonymous catalogue/detail bypass these
protected stages and retain §12.3's existing published-only contract.

Throw existing `ResourceNotFoundException` for unavailable/scoped-mismatch 404,
Spring Security `AccessDeniedException` for 403 and propagate authentication
failure to Auth's security handler. Do not use BusinessRuleException for 403: its
implemented contract allows only 400/409. Do not invent error subclasses/files.
CT18 ProblemDetail uses the same safe detail for indistinguishable 404s, no
resource/owner identifiers or rejected values. Keep 403 separate from 401 so FE03
does not erase a valid session on resource denial.

These are read/admission predicates, not durable capabilities or write locks.
Resolve ancestry and relevant publication/membership conditions from Course-owned
data as one coherent query snapshot per assertion, without a second-module table
join or cross-request allow cache. Protected content reads must also constrain
their actual output query to the same scope/visibility, not use a detached boolean
as permission to fetch arbitrary content. Each fresh Course assertion evaluates
Course visibility/membership against its coherent query snapshot, observing
hide/leave changes visible there. CT01 validates account state/role per new
protected request (§11.3); assertions within that admitted request use its trusted
identity without requiring redundant Auth revalidation. Subsequent protected
requests observe committed account locks; already-admitted work is not promised
cancellation. Perform checks before effects in the caller's approved unit of work.
No transaction propagation, lock protocol, progress mutation or new persistence
semantics is selected; CT21/CT22/CT08 retain those operation-level decisions where consumed.
Never consult mastery, prerequisite completion, adaptive_enabled, lesson position
or previous-lesson completion as a hard access gate. Canonical order is guidance.

### Exact Course-side application surface

All seven approved methods belong to the existing file
`backend/src/main/java/com/codemastery/modules/course/application/service/CourseAccessService.java`,
class `com.codemastery.modules.course.application.service.CourseAccessService`:

```java
public void requireLearnerCourseAccess(UUID courseId);
public void requireLearnerLessonAccess(UUID courseId, UUID lessonId);
public void requireCourseOwnership(UUID courseId);
public void requireLessonOwnership(UUID courseId, UUID lessonId);
public void requireLessonReadAccess(UUID lessonId);
```

These five public methods are the cross-module surface for the consumers in
§12.6. Retain two Course-only assertions with package-private visibility:

```java
void requireEnrolmentEligibility(UUID courseId);
void requireMaterialReadAccess(UUID courseId, UUID lessonId, UUID materialId);
```

Their identified callers, EnrollmentService and LearningMaterialService, already
share `com.codemastery.modules.course.application.service` with CourseAccessService.
No external consumer is selected for either helper; widening visibility would
require a separate concrete consumer contract. All seven purposes remain distinct:
eligibility omits membership, learning access requires it, ownership permits draft
authoring, and general reads also admit owner preview. Eligibility is only a
role/publication prerequisite, not complete CT22 enrolment-operation eligibility.
A stronger Lesson assertion already includes its Course assertion; callers select
one appropriate assertion, not both. These checks address existing resources;
Course creation and exact chapter/material write scoping remain with CT21/CT09
rather than inventing another public assertion here.

Normal void return means only that the named predicate passed for the current
actor/snapshot; denial throws as above and consumers must not swallow it. Only
java.util.UUID crosses this surface; no Course entity/domain record, repository,
Auth principal, membership record, structural projection or new boundary type/file
is exported. Course uses its existing internal repository inventory; this contract
defines capability requirements, not repository signatures or implementation.
Trusted identity/current role is obtained inside Course through Auth's facade;
no method overload permits arbitrary-user or unauthenticated background access.
No two-ID `requireLessonReadAccess` overload is approved. The former proposal's
two-ID version had no effective approval or implementation; replacing that
unapproved selection affects no effective consumer. This smallest refinement
resolves U04's actual schema/context gap without an eighth public method, a new
structural lookup or caller access to Course internals. The five-public/two-package-
private split and all other selected signatures are reaffirmed and approved.

### Consumer bindings, ownership and unresolved prerequisites

| Consumer / existing location | Selected Course call and responsibility | Approval/remaining gate |
| --- | --- | --- |
| U03 Assessment QuizService/AttemptService; AssignmentService/SubmissionService in `modules/assessment/application/service/` | Select exactly one gate: requireLearnerCourseAccess with Assessment's stored Course ID for course-level actions, or requireLearnerLessonAccess with its stored Course/Lesson IDs for a lesson-bound assignment. The latter includes Course access; do not precede it with a redundant Course assertion. Assessment owns publication, deadlines, attempt/submission lifecycle, actor ownership and scoring; UUIDs from an untrusted request alone do not select another assessment resource. | APPROVE complete CT03-owned authorization/context binding; CT04/CT10/CT23 retain Assessment operation approval and real execution. No new Quiz→Lesson field. |
| U03 Assessment authoring at QuestionBankService/QuizService/AssignmentService | Select requireCourseOwnership for Course-only authoring, or requireLessonOwnership when a Lesson is referenced; the latter includes Course ownership. Assessment/CT40 still validate skill/tagging/question Course consistency. | APPROVE CT03-owned authorization only; no implicit CT23/CT40 approval or cross-module query. |
| U04 Interaction DiscussionService/ContentReportService in `modules/interaction/application/service/` | Approved Course gate: requireLessonReadAccess(actualLessonId) before selected Lesson Q&A/report intake. Interaction resolves its own post/report target to the actual Lesson and enforces parent/reply/post visibility, authorship and moderation rules; it cannot trust a mismatched supplied lesson ID. | APPROVE CT03 Course-context solution and Course-side binding: Course derives ancestry internally; §12.4’s lesson-only 404 rule applies. Post/report REST/signatures and CT12 Admin moderation remain separate; this is not an Admin report-queue authorization rule. |
| U07 Adaptive SkillGraphService in `modules/adaptive/application/skillgraph/` | Graph authoring calls requireCourseOwnership; a lesson mapping calls requireLessonOwnership for its Course/Lesson pair before any separately approved CT40 structural read actually needed. Course owns ancestry; Adaptive owns skills, graph and mapping rules. | APPROVE CT03 authorization half. At the 21 October approval, full U07 awaited CT40.lesson-read’s structural/no-extra-read disposition, supplied later by [the bounded U07 completion](#adr005-31-course-lesson-identities-and-structure). This CT03 approval itself selects no structural interface. |
| Course own services/CT21 authoring | CourseManagementService/CourseStructureService use ownership assertions; LearningMaterialService uses appropriate owner/read assertions. | Payloads, endpoints and writes remain CT21/CT09-owned; no new REST operation selected. |
| CT22 EnrollmentService/LessonProgressService | Use eligibility/current-membership/Lesson predicates only where the selected operation consumes them. CT22 defines repeat enrol/leave/re-enrol, progress/resume and atomic participation. | No mutation, status transition, progress formula or propagation approved by CT03. |
| Frontend/QA | FE07/FE08 consume approved REST only, never Java gates. CO03/CO04 implement selected provider capability; QA01/QA02/QA07 verify real security/PG/browser scope later. | Current anonymous catalogue stays independently usable; no Final-only consumer blocks its bounded approval. |

Dependency directions are Assessment/Interaction/Adaptive application → Course
application → Auth public application identity, with all repositories remaining
private. No reverse call to a consumer is needed. In-process gates create no HTTP
endpoint. An explicitly supplied Course UUID is asserted operation scope that Course proves,
not trusted identity or a new persisted field in Assessment/Interaction records;
the consumer's own operation contract must define its context before binding.

**U04 Course-context resolution — approved refinement:** V006 DiscussionPost
supplies lesson_id; a report targets its own DiscussionPost or a Lesson. Neither
stores a Course ID. The selected lesson-only assertion lets Course resolve its
own Lesson/Chapter/Course privately, then apply the strongest general-read
predicate without exporting context. Interaction may read minimal target IDs from
its own records after trusted authentication; it must check that actual Lesson
before returning protected discussion data or accepting effects, then apply its
own parent/reply/visibility/actor rules. A client-supplied Lesson cannot replace
the post's stored Lesson. A successful check on another Lesson grants nothing.
No additional lookup interface, database field, endpoint or Course internal access
is needed. Requiring a new asserted Course input unnecessarily changes Interaction's
context; exporting structural data here duplicates CT40's responsibility. These
alternatives are rejected for U04 authorization. This resolves the Course-owned
U04 gate, not Interaction's complete operations, historical reports or moderation.

**Exact retained U07 prerequisite — CT40.lesson-read:** the CT40 authority must
record producer/consumer, identifiers, output (or an explicit no-structural-data
decision), exact existing application-service location, access/error semantics and
same-Course consistency responsibility. The smallest recommendation is to reuse
`requireLessonOwnership(courseId, lessonId)` alone for ancestry validation when
Adaptive already has both UUIDs; it proves membership in the requested Course
without a redundant projection. CT40 must explicitly confirm whether this meets
its actual structural consumer. If canonical lesson identities/order are also
needed, approve only that bounded Course-owned read in an existing permitted
service, never an Adaptive/Assessment repository join or parallel interface.
This is a recommendation, not CT40 approval. Skill-tag and coverage boundaries
remain CT40/CT05/CT23/CT06-owned. Full U07 stays unresolved until the consumed
CT40 disposition is effective; catalogue/U03/U04 and approved CT03 assertions do
not wait for the whole CT40 family.

No background/scheduler/event actor context is selected; CT04/CT08 and
the relevant lifecycle contract must define it before such callers use an access
gate. Current Course learning admission does not silently determine retention or
historical attempt/submission/result access after leaving/hiding a course.

### Contract examples, findings and integration gates

| Case | Expected contract result |
| --- | --- |
| Anonymous published catalogue/detail | Existing 200 and unchanged DTOs; no identity dependency. |
| Anonymous absent versus hidden detail | Same safe 404; hidden course excluded from count/list. |
| Published Course with hidden lesson / chapter with no published lessons | Public syllabus omits that heading / chapter. |
| Protected call without effective current authentication | 401, no protected work; public catalogue unaffected. |
| Missing/locked authentication plus unsupported role and hidden/missing Course | 401 at stage 1; no Course/descendant lookup. |
| Active Learner calls ownership predicate for a hidden/missing Course | 403 at stage 2; no Course/descendant lookup. |
| Active Administrator calls any approved predicate for a missing resource | 403 at stage 2, not 404; no implicit inheritance. |
| Learner Lesson access: LEFT/absent membership, hidden Course and missing/foreign Lesson | 404 at stage 3; membership/descendant denial does not replace concealment. |
| Learner Lesson access: LEFT/absent membership, published Course and hidden/missing/foreign Lesson | 403 at stage 4; no descendant lookup. With ACTIVE/COMPLETED membership the same descendant produces 404 at stage 5. |
| Non-owner Instructor calls explicit-Course-ID ownership for a hidden versus published Course, both with missing Lesson | Hidden → 404 at stage 3; published → 403 at stage 4; neither probes the Lesson. Lesson-only general read conceals resource-dependent denial with 404. |
| Learner ACTIVE or COMPLETED, published Course/Lesson | Learner Course/Lesson access passes; advanced lesson with unknown mastery also passes. |
| Learner LEFT/absent on published Course | Explicit-Course-ID learning read denied 403; lesson-only read yields 404; eligibility may pass but creates no enrolment. |
| Learner with membership, Course or Lesson hidden | Learning read denied 404, no hidden content; history is not deleted. |
| Material read: active Learner, ACTIVE/COMPLETED membership, published Course/Lesson and hidden material with valid ancestry | 404 at stage 5; enrolment does not expose hidden material. |
| Material read: active owning Instructor previews that same hidden material under the published Course/Lesson, with valid ancestry | Assertion passes; owner preview permits hidden material. Storage delivery remains CT09-owned. |
| Material read: active Learner, ACTIVE/COMPLETED membership, published Course and published material under a hidden Lesson, with valid ancestry | 404 at stage 5; material publication does not bypass hidden-Lesson denial. |
| Explicit-Course-ID ownership: owning Instructor / different Instructor | Owner may preview own hidden Course/Lesson; other Instructor gets 403 for published Course, 404 for hidden Course. Learner-only methods still deny either Instructor with 403. Lesson-only read retains its uniform resource-dependent 404. |
| Administrator invokes these learner/owner/read methods | 403; CT12 must separately define any administrative capability. |
| Valid accessible Course ID, Lesson belonging to another Course | 404; material under another Lesson likewise 404; no foreign identifier exposed. |
| Interaction post target differs from supplied Lesson | Interaction rejects its mismatch; Course approval cannot authorize cross-Lesson posts/reports. |
| Interaction has only its post's actual Lesson ID | Call requireLessonReadAccess(lessonId); Course resolves ancestry internally. Published Learner access or owning Instructor draft preview passes. |
| Lesson-only read: missing Lesson, hidden ancestor/lesson, LEFT/absent membership or non-owner Instructor | Uniform safe 404, no structural output. Authentication failure remains 401; unsupported role remains 403 before lookup; provider failure remains 500. |
| Concurrent leave/hide or account lock | One coherent Course snapshot per assertion; each new protected request revalidates Auth state. Already-admitted effects are not promised cancellation; void success is not durable permission. |
| U07 authorization passes | No structural data returned and no CT40 interface approved; mapping still needs CT40 and valid same-Course skill rules. |
| Provider/query failure | Safe 500 and no allow/effects; callers do not reinterpret failure as missing membership or success. |

These are review oracles, not executed access tests. Use approved Course service
and integration test locations from ADR002 CT14.interim; QA01 covers the real
security chain, QA02 real PostgreSQL predicates/ancestry/hidden filtering and QA07
browser behavior. Doubles/structural fixtures and CI compilation do not prove
authorization, publication filtering, database consistency or concurrency behavior.
Do not create extra test files or routes under this documentation authority.

The remaining combined consumer/signature decision is U07’s CT40 structural
binding (§12.6). U04 context is resolved; independent CT03 approval and the
existing anonymous catalogue do not wait for CT40. CT01.identity's bounded sign-off and retained
gates are recorded in §11.4. CONTRIBUTING's stale empty-OpenAPI statement is
reported outside this file scope; the relevant data-model status is clarified.
No evidenced defect requires superseding approved CT03.catalogue, ADR002, CT21,
CT22 or CT40. No actual unauthorized content disclosure is asserted.

Required technical reviews: Course @TamiaoNguyen; Auth @duyduyit; Assessment
@minhtan29042006; Adaptive @thanhtran0311; Interaction @tihh647-ui; Frontend
@heizseung; Leader @chi-thanh-nguyen. These are requested reviews, not completed
reviews. The three documentation paths have the Leader as sole CODEOWNER. A
Leader-authored PR cannot satisfy its own CODEOWNER approval; obtain an independent
contributor-authored/pushed replacement through the normal workflow if required,
without impersonation, ownership/rules changes or bypass. Required Backend,
Frontend, CodeQL, last-push approval and thread resolution remain in force.

On Issue #22, the catalogue criterion is satisfied by effective ADR002. The
ownership-separation criterion can reflect the existing allocation to CT21/CT22;
new learning-access and identity-dependent criteria remain unchecked until this
revision is effective through protected integration. Combined consumers/signatures
remain unchecked additionally for CT40’s retained U07 structural gate. Reaffirmation
does not replace prior provenance or authorize implementation.
No Issue closure, Project/workflow/native dependency update, application change or
deployment follows. Codex authored this scoped reconciliation under delegated
technical approval authority; this revision, the 2026-10-21 Leader instruction
and the future protected merged revision identify separate approval gates. HTTP concealment is compatible with
[RFC9110 §15.5.4](https://www.rfc-editor.org/rfc/rfc9110.html#name-403-forbidden);
the standard does not supply project policy or approval.

### Delegated determinations and checklist disposition

All new approvals below use **CT03-2026-10-21-r1**, dated **2026-10-21**
(Asia/Ho_Chi_Minh), under the explicit Leader instruction in §12.1. The PR commit
pins the selected bytes. These report labels do not rewrite historical ADR002
statuses. Earlier approvals remain effective; this revision's new approvals
require protected integration. The companion [CT01 PR #91](https://github.com/chi-thanh-nguyen/codemastery/pull/91)
records CT01's distinct approval and personal risk acceptance; integrate it first
to reconcile §11's old pending prose. CT03 consumes the already-effective identity
facade, not an unapproved Auth implementation or the entire CT01 family.

| Decision / consumers | Determination, scope and rationale | Disposition and exclusions |
| --- | --- | --- |
| CT03.catalogue / CO04/CO05, FE07, QA02 | REAFFIRM ADR002's 11 October approval: anonymous published metadata, scoped syllabus and uniform missing/hidden 404. No technical reason to redesign it. | PREVIOUSLY_APPROVED; EFFECTIVE_APPROVAL via PR #73. CT21 REST search/display-name extensions remain separate. |
| CT01.identity/U01 / protected Course services | REAFFIRM existing facade, exact nested types and trusted self/current-role semantics in §11.4; no infrastructure principal or caller actor input. | PREVIOUSLY_APPROVED; EFFECTIVE_APPROVAL recorded in PR #83. Course policy is separately approved here. |
| CT03.learning-access / Course learning, enrolment prerequisite, materials, owner preview | EXTEND and APPROVE §12.4: ACTIVE/COMPLETED membership, LEFT/absent denial, publication/ancestry, strict roles, concealment/error precedence, coherent read snapshots and no mastery hard block. Compatible with V002 and architectural ownership. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. No mutation/transition/transaction propagation, CT09 delivery or operation-level locking approved. |
| Seven CourseAccessService assertions / §12.5 consumers | APPROVE exact existing location, five public/two package-private split and six unchanged signatures. REFINE unapproved general-read signature to the single Lesson ID; privately derived ancestry resolves actual V006 context. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. No extra overload, entity/projection, interface/file or repository signature. |
| U03 Assessment / §12.6 named services | APPROVE complete Course-side context/authorization binding: use stored resource context and exactly the strongest Course/Lesson learner or ownership assertion. Assessment retains its independent rules. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. CT04/CT10/CT23/CT40 operation and structural choices excluded. |
| U04 Interaction / DiscussionService, ContentReportService | APPROVE Course-side lesson-only authorization and private ancestry resolution with uniform resource-dependent 404. No invented Course field, structural export or Course internal access. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. Interaction owns post/report context and policies; no Admin moderation or complete REST workflow approval. |
| U07 Adaptive / SkillGraphService | APPROVE Course/lesson ownership assertions and Course-owned ancestry responsibility. DEFER the exact consumed structural contract/no-extra-read disposition to CT40.lesson-read (§12.6). | CT03 half: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. Full U07: BLOCKED_OR_UNRESOLVED, cross-Issue authority not delegated. |
| CT18/CT21/CT22 and no-hard-block coherence | REUSE effective errors, REST catalogue DTOs, scalar membership lifecycle facts and architectural invariants. CLARIFY that access checks neither mutate lifecycle nor authorize unrelated APIs. | Existing approvals retained; no other-Issue supersession or technical approval. |

| Issue #22 acceptance criterion | Actual disposition / permissible checklist action |
| --- | --- |
| CT03.catalogue | Existing effective approval; keep checked. |
| CT03.learning-access | Technically approved here; propose checked only after this revision's protected integration. |
| CT03.consumers (U03/U04/U07) | U03/U04 and U07 authorization approved; keep unchecked until consumed CT40/U07 structural disposition is also effective. |
| Signatures/context/location and U07/CT40 reconciliation | All seven CT03 signatures approved; keep combined criterion unchecked for the same bounded CT40 gate. |
| Approved identity consumption / anonymous operations independent of Auth | Technically approved here using effective identity/catalogue; propose checked after this revision's protected integration. |
| Keep CT21/CT22 ownership separate | Existing allocation remains effective; keep checked, without approving unresolved CT21/CT22 operations. |

**Original 21 October CT03 verdict: PARTIALLY TECHNICALLY APPROVED as a complete
Issue; all CT03-owned decisions above were technically approved.** Its new approvals
then awaited protected integration and CT40's bounded U07 prerequisite was unresolved.
[Batch 1's later U07 completion](#adr005-31-course-lesson-identities-and-structure) resolves only
that named prerequisite; it does not establish whole-Issue acceptance. No
effective contract is superseded: only PR #83's unapproved two-ID U04 selection
is refined. Its actual consumer schema, alternatives, concealment, compatibility
and authority are documented in §§12.4–12.6. Required owner/CODEOWNER reviews,
Backend/Frontend/CodeQL, security scanning, last-push approval and resolved threads
remain gates, never satisfied by this delegated determination alone. Implementation
authorization and QA01/QA02/QA07 runtime, database, concurrency and browser evidence
are retained; none was performed by this documentation change.

<a id="adr001-14-batch-2-course-contract-supplement--9-november-2026"></a>

## Course ownership supplements

| Record | Authority and scope |
| --- | --- |
| [14. Batch 2 Course contract supplement — 9 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L905-L919) | Delegated supplementary boundaries; substantive contracts follow in this document. |

[ADR006](course.md) records the exact eight-checkpoint
Batch 2 dispositions under Codex's explicit delegated technical authority.
Course owns manual completion, per-Course resume and Instructor relational
authoring; existing CT01 identity, CT03 access predicates and ADR005's Course-root
guard retain their exact audience, shapes and transaction requirements.
Learner writes use private Course persistence on the same root row; the public
configuration callback remains Instructor-only. No new cross-module facade,
Admin mutation, file-storage interface, event/atomic execution or architecture
change is implied. The Leader expressly authorized the reset-only email exception
and bounded resume schema/read in ADR006 §7; CT02's detailed approval is in §9. Implementation, privileges, review and protected integration
remain independent gates.

<a id="adr001-14-batch-3-companion-boundaries--9-november-2026"></a>

## Assessment and expiry companion boundary lineage

Original record: [14. Batch 3 companion boundaries — 9 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L920-L932).

[CT03 Assessment guard](#adr007-31-ct03assessment-guard) and
[Quiz-expiry configuration](assessment.md#adr007-32-ct38featurequiz-expiry)
record the separately delegated **CT03-ASSESSMENT-GUARD-2026-11-09-r1**
Learner/expiry companion entries. Existing assertions and ADR005's Instructor-only
configuration guard are unchanged. [ADR007 §12](adaptive-learning.md#adr007-12-ct08evidence-only)
resolves only the submitted-quiz **payload schema/location** deferral in §9
(**CT08-EVIDENCE-2026-11-09-r1**). At the 9 November 2026 Batch 3 approval,
execution, publication coupling,
replay and atomic mastery/progress participation were outside that approval.
Batch 6 subsequently approved only the named synchronous execution/publication
and failure semantics in [CT08.execution](adaptive-learning.md#adr011-ct08execution)
and [CT08.failure](adaptive-learning.md#adr011-ct08failure), plus
[CT22-ATOMIC-2026-11-12-r1](#adr011-3-ct22atomic--course-participation-and-execution-reads).
No automatic execution retry or replay mechanism is approved. Technical approval does not establish
implementation, real transaction verification, independent review or protected integration.

<a id="adr002-ct03catalogue--delegated_approved"></a>

## CT03.catalogue — DELEGATED_APPROVED

Original record: [CT03.catalogue — DELEGATED_APPROVED](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L82-L93).

Anonymous read-only published Course catalogue and detail are allowed. Filter publication in backend repository/application query. Missing and unpublished course detail return the same404. Public syllabus includes published lesson headings only, excluding chapters without published lessons. Expose no unpublished title, lesson content, protected materials, storage URLs, enrolment/progress or adaptive_settings. Instructor/learner modification and learning-content access are outside this read contract.

Rationale: A public discovery path satisfies the selected workflow without inventing an Auth identity dependency; publication filtering protects hidden data.

Alternatives considered: Requiring identity for public catalogue adds a cross-module Auth gate with little benefit to discoverability. Returning 403 for hidden public resources reveals existence. This selection does not authorize hidden-course management or protected learning reads.

Owner: Course @TamiaoNguyen; Auth/Frontend/Leader reviewers. Consumers: CT03, CO03, CO04, CO05, FE07, QA02. Checkpoints: ['CT03.catalogue', 'CO04 catalogue', 'CO05', 'FE07', 'QA02.I-catalogue'].

Deferred: Protected learning content, enrolment/ownership write policies and Final criteria.

<a id="adr002-ct21catalogue--delegated_approved"></a>

## CT21.catalogue — DELEGATED_APPROVED

Original record: [CT21.catalogue — DELEGATED_APPROVED](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L94-L105).

GET /api/courses?page=0&size=20 returns PageResponse<CourseSummaryResponse>. CourseSummaryResponse={id:UUID,title:string,description:string,instructorId:UUID}. GET /api/courses/{courseId} returns CourseDetailResponse={id,title,description,instructorId,prerequisiteDescription:string|null,syllabus:[{id:UUID,title:string,position:integer,lessons:[{id:UUID,title:string,position:integer}]}]}. List order title ascending with PostgreSQL COLLATE C then UUID ascending tie-break; course order is not learning-path order. Syllabus sorted chapter.position then lesson.position, preserving canonical course sequence. DTO mapping stays in Course; do not join Auth entities/internals. Full human-readable instructor display requires separately approved CT01.identity and is not claimed satisfied by instructorId. Reject unsupported query parameters with400; no selected search/filter/sort parameter in this Interim slice.

Rationale: Small exact DTOs prevent entity leakage. Stable paging/order is interoperable. Keeping instructorId avoids material new identity coupling while preserving an explicit unresolved display criterion.

Alternatives considered: Full search/pagination adds public validation/page defaults and additional tests; a bounded demo-list slice is cheaper but only partial US-02. Returning entities or joining another module internals violates boundaries. Fake instructor names and pretending a UUID is the whole user-facing instructor criterion are unacceptable.

Owner: Course @TamiaoNguyen and Frontend @heizseung; Leader approval. Consumers: CT21, CO03, CO05, FE07, QA02, QA07. Checkpoints: ['CT21.catalogue', 'CO03 catalogue capability', 'CO05', 'FE07', 'QA02/QA07 selected cases'].

Deferred: Instructor displayName lookup and full US-02 acceptance; Final search/filter; physical schema unchanged.

<a id="adr002-fe07-full-implementation--delegated-approval-27-october-2026"></a>

## Catalogue extension and idempotent membership

| Record | Authority and scope |
| --- | --- |
| [FE07 full implementation — delegated approval, 27 October 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L300-L410) | FE07-2026-10-27-r1: LEADER_APPROVED via the bounded effectiveness decision. |

Revision `FE07-2026-10-27-r1`, recorded in PR #101, is
**LEADER_APPROVED**. Authorization: Project Leader
@chi-thanh-nguyen's explicit “PR #101 Full FE07 Completion, Delegated Contract
Approval and Integration” task, sections 2.1–2.4, delegates selection and technical
approval of necessary FE07 dependencies to Codex and authorizes their implementation,
repository documentation, normal push and PR-body update. Codex exercised that
bounded delegation here. This is a new approval, not a reinterpretation of the
historical CT22 DEFERRED inventory above. At the 27 October recording it awaited
main integration; [ADR004's bounded effectiveness](governance.md#adr004-status-and-authority)
later governs this named record. It supplies no manual GitHub review, runtime
acceptance, Issue closure or permission to merge another PR.
Affected owners retain required reviews; no Issue or Project metadata is changed.

### Approved slices and alternatives

- **CT22 #43, membership only:** Course owns GET/PUT/DELETE
  `/api/courses/{courseId}/membership` and GET `/api/me/courses`. A singleton
  membership resource is preferable to the old verb-based `/enroll` candidates:
  PUT/DELETE express idempotent transitions, and `/me` derives identity without
  accepting another learner's ID. All successful responses are JSON 200 (including
  unchanged operations), fitting the existing strict HTTP decoder. No new module,
  public Java boundary, migration, timestamp, completion calculation or progress
  mutation is introduced.
- **CT21 #23, FE07 catalogue extension:** preserve existing fields, published-only
  visibility, page=0, size=20 (1–100), and title COLLATE C then UUID order. Add
  optional `q` (at most 100 UTF-16 units, trimmed, case-insensitive literal substring
  of title or description; percent/underscore have no wildcard meaning) and
  `prerequisites=any|none|described` (default any; null/non-null prerequisite text).
  Search and filter are ANDed before paging and counting. Unknown/duplicate query
  keys and invalid values return 400. This bounded filter uses existing public data;
  new taxonomy, instructor directory and fuzzy search were rejected as unnecessary.
  Add required nullable `instructorDisplayName` to summary/detail, composed through
  the existing CT01.identity bulk lookup over only selected published IDs. Missing
  names render “Instructor name unavailable”; no invented name, email or account
  state. This additive representation revision replaces only the old four/six-field
  closed shapes consumed by FE07; other CT21 authoring remains deferred.
- **CT03 #22 / CT18 #20 protected membership binding:** Auth's existing current
  identity facade and JWT/current-account validation; Learner only, no role
  inheritance. Authentication 401 precedes role 403, which precedes resource
  lookup. Hidden and missing Course yield the same safe 404, including membership
  reads/mutations; malformed UUID/query yields 400 after filter authentication and
  role admission. Existing RFC 9457 errors and 401 session invalidation are reused.
  Membership responses/errors are no-store. CORS adds PUT/DELETE for these selected
  operations; default-deny remains for all other unselected protected REST routes.
- **CT16 #19 FE07 binding / CT14 #27 FE07 tests:** authenticated calls use the existing
  provider-owned, memory-only session transport, required decoders, expected status,
  cancellation/current-generation checks. `/my-courses` is guarded for LEARNER;
  anonymous detail offers sign-in, then explicit My Courses navigation without
  changing the existing Profile return contract. Reuse Vitest/jsdom/React act and
  JUnit/Mockito plus the shared disposable PostgreSQL harness. Necessary test
  locations are documented in repository-structure.md. Real browser evidence uses
  Playwright against actual backend/PostgreSQL where available, separately from
  unit doubles. No new dependency or E2E pipeline is selected.

### Exact membership semantics

One canonical row per learner/Course uses existing V002 statuses `active`,
`completed`, `left`. GET returns `{courseId,status}` with status `none` for no row.
PUT inserts ACTIVE with a new UUID and null resume only when absent; LEFT becomes
ACTIVE on the same row; ACTIVE/COMPLETED are unchanged. DELETE changes ACTIVE or
COMPLETED to LEFT; LEFT remains LEFT; absent remains NONE without insertion.
No row, resume target, LessonProgress, recommendation or other history is deleted
or reset. A completed row that is left and rejoined becomes ACTIVE; this operation
never recalculates completion or mastery. Missing prerequisite mastery never blocks
membership. Course must be published for every operation; hidden memberships are
concealed but retained. An operation admitted before a later account lock retains
CT01's existing in-flight semantics.

Mutations hold a PostgreSQL row lock on the published Course root for the entire
transaction, including membership lookup/write. This serializes same-Course
mutations (including initially absent memberships) and publication changes without
race-prone check-then-insert, lost transitions or unique-violation retries. It is a
simple deliberately coarse lock; per-member advisory locks/new tables were rejected
as unnecessary at this scale. Opposing concurrent operations follow lock acquisition
order; repeated same operations converge. All writes roll back together on failure.
No CT22.atomic mastery/progress transaction propagation is selected.

My Courses accepts page/size above and `status=joined|active|completed|left|all`
(default joined = active or completed). Only the current learner's published
Courses appear, ordered by the same fixed title/UUID order; hidden rows do not
contribute to counts. Content is the extended Course summary plus membership
`status`; no enrolment ID, user ID, invented enrolment date, progress or resume data.
List and count execute within a repeatable-read transaction. Public catalogue/detail
also use repeatable-read assembly to avoid mixing publication/name/syllabus snapshots.

Consumers unlocked: FE07, bounded CO07 membership producer and QA07 membership
verification. CT22.progress/resume/atomic, FE08, CT21 authoring, full CT18/CT16/CT14,
Adaptive and deployment remain excluded/deferred. Approval, implementation and
verification are separate: execution evidence belongs in docs/testing.md.

FE07's actual login dependency also requires binding the already approved
POST `/api/auth/login` response to existing AuthService.authenticate and
JwtTokenProvider.createToken in AuthController, using existing AuthResponse and
LoginRequest locations. This is implementation of effective CT01/core and the
accepted exact login representation (Bearer, expiresIn=900, PublicUser), not a new
JWT/logout decision or bypass of AU05/QA01 review. Strict DTO parsing, costly
verification, no-store and generic 401 are retained. It is included solely because
the inspected main had credential verification/JWT production but no login REST
binding; a browser membership flow could not otherwise authenticate.

CT16 FE07 composition also preserves the original FE01 visual preview at public
`/preview`, independently of the real `/courses` default. It remains labelled
illustrative/local and creates no membership, progress or authentication data.
The existing router's injectable catalogue test seam remains supported. Local
browser verification may use an isolated preview listener at localhost:5174 when
5173 is occupied; its explicitly supplied test-only CORS origin does not change
the committed origin/configuration defaults.

<a id="adr006-1-authority-baseline-and-exact-scope"></a>

## Batch 2 authority and revision map

| Record | Authority and scope |
| --- | --- |
| [1. Authority, baseline and exact scope](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L3-L81) | DELEGATED_TECHNICAL_APPROVAL; exact CP-011–CP-018 scope. Personal Leader exceptions remain separately identified. |

**DELEGATED_TECHNICAL_APPROVAL**, 9 November 2026 (Asia/Ho_Chi_Minh).
Codex independently selects the decisions below under the Project Leader
@chi-thanh-nguyen's explicit instruction **“CodeMastery — Batch 2 | Complete
Contract Approval, Documentation & Project Synchronization”**. This is **Codex's
delegated technical approval under that explicit Project Leader instruction**;
it is not personal Leader review, module-owner review or a GitHub approval.
Only the named Batch 2 scopes are approved. Implementation, migration execution,
deployment, residual-risk acceptance, protection bypass and merge are not authorized.
This record requires independent review, CI and protected integration into `main`.

**Additional explicit Leader decisions in this same task, 9 November 2026:**
the Leader confirmed “Verified Batch 2: CP-011–CP-018 (recommended)”; then
“Authorize reset-only email exception and record”; then “Authorize bounded resume
schema contract and read”. These are personal scope authorizations, not personal
technical review or residual-risk acceptance. §§7.1/7.2 record their exact limits.
Codex's delegated technical selection supplies the detailed contracts below.

The historical `run-20261107/CONTRACT_REVIEW_INDEX.md` groups work into six CR
groups. Its **CR-2 (22 checkpoints) is not Batch 2 of the eight-batch roadmap**:
its CT05 checkpoints moved to Batch 1, its runtime choices to Batch 6 and its
evaluation/data choices to Batch 8. This record follows the same verified
checkpoint register as ADR005: `contract-checkpoint-batching/run-20261108-135024/`
`BATCH-02.md` and `APPROVAL-CHECKPOINT-REGISTER.md`, corrected by
`verification-20261108-151823/APPROVAL-ROADMAP.md`, `registers/revised-plan.json`
and `registers/cr-index-to-register.csv`. These immutable external planning
artifacts identify scope and dependencies; they do not grant approval.
The exact membership is **CP-011–CP-018, eight checkpoints, four Issues**.
No old CR-2/runtime/evaluation checkpoint is newly approved here.

**Present-state integration confirmation — 9 November 2026:** PR #229 merged
as `912d4324263e19e80b87d899eae51c03842d592f` at **14:51:56 ICT**. The
preparation-time pending-integration statements below remain historical. This
confirms documentation presence on main, not independent review, implementation,
SMTP/runtime qualification, residual-risk acceptance or deployment readiness.

### Checkpoint dispositions and approval order

| Order | Checkpoint / Issue | Decision revision | Disposition | Exact scope / dependencies |
| --- | --- | --- | --- | --- |
| CP-011 | `CT22.progress` / [#43](https://github.com/chi-thanh-nguyen/codemastery/issues/43) | `CT22-PROGRESS-2026-11-09-r1` | **DELEGATED_APPROVED** | §3; CT01.identity, CT03 r1, FE07 membership; CT21 overlap reconciled in §5 |
| CP-012 | `CT22.resume` / #43 | `CT22-RESUME-2026-11-09-r1` | **DELEGATED_APPROVED** | §4 per-Course visit/resume plus §7.2 explicitly authorized recency schema/read |
| CP-013 | `CT37.embed` / [#152](https://github.com/chi-thanh-nguyen/codemastery/issues/152) | `CT37-EMBED-2026-11-09-r1` | **DELEGATED_APPROVED** | §6; existing Markdown unchanged; no CT09/widget approval |
| CP-014 | `CT02.delivery` / [#134](https://github.com/chi-thanh-nguyen/codemastery/issues/134) | `CT02-DELIVERY-2026-11-09-r1` | **DELEGATED_APPROVED** | §9; reset-only architecture exception expressly authorized in §7.1 |
| CP-015 | `CT21.authoring` / [#23](https://github.com/chi-thanh-nguyen/codemastery/issues/23) | `CT21-AUTHORING-2026-11-09-r1` | **DELEGATED_APPROVED** | §5 text/video and Course/Chapter/Lesson authoring; consumes §6 for video; files remain CT09 |
| CP-016 | `CT02.workflow` / #134 | `CT02-WORKFLOW-2026-11-09-r1` | **DELEGATED_APPROVED** | §9.1; approved CT02.delivery |
| CP-017 | `CT02.token` / #134 | `CT02-TOKEN-2026-11-09-r1` | **DELEGATED_APPROVED** | §9.2; approved workflow; NEW migration implementation still needs authorization |
| CP-018 | `CT02.rest` / #134 | `CT02-REST-2026-11-09-r1` | **DELEGATED_APPROVED** | §9.3; approved workflow and token contract |

Previously approved, retained: `CT22.membership` (FE07-2026-10-27-r1),
CT21.catalogue including FE07 extensions, CT37-MARKDOWN-2026-11-08-r1,
CT01.core/identity, CT03 r1 plus B1 r2/r3, CT18.minimum and every ADR005 amendment.
CT22.atomic, CT09, CT12, CT26, CT33 and CT37.widget are **outside this batch**.
No new approval is attributed to them. All eight checkpoints are now technically approved in their stated scopes. None
is implemented, independently reviewed or integrated by this documentation task.

The verified order is the table order. CT02 delivery → workflow → token → REST
is HARD (workflow also directly precedes REST). Embed → authoring applies to the
selected video slice. VERIFY-C4's conditional authoring → progress/resume overlap
is resolved by the joint visibility/ordering/locking rules below, before any
consumer relies on those operations. ADR004 resolves the former HC-U20 condition.

<a id="adr006-3-ct22progress"></a>

## CT22.progress

Original record: [3. CT22.progress](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L82-L151).

**Selected contract.** Course owns the calculation and manual completion.
For a published Course and current Learner membership ACTIVE or COMPLETED,
the required set R is **all currently published Lessons**, across its Chapters,
in ascending Chapter.position then Lesson.position. Hidden Lessons are excluded;
Chapter has no visibility flag. Gaps in positions remain valid. No assessment,
material count or mastery threshold is added to the completion denominator.
An absent progress row means incomplete and not skipped. Completed count C counts
only rows in R with completed=true; mastery_skipped=true must imply completed=true.
No extra count is awarded for both flags. A zero-Lesson Course has C=0, total=0,
progressPercentage=0, isComplete=false. Otherwise isComplete means C=|R| and the
percentage is floor(100*C/|R|), using nonoverflowing integer arithmetic.
Course completion does not establish mastery. Canonical nextLessonId is the first
incomplete Lesson in R, or null when there is none. Mastery gaps never exclude R
members or prevent an otherwise admitted visit/manual completion.

`PUT /api/courses/{courseId}/lessons/{lessonId}/completion` accepts only
`{completed:true}`. It idempotently inserts/sets completed=true on the current
learner's existing Enrollment, preserving any true mastery_skipped flag. No false,
learner-supplied skip flag, learner ID or Enrollment ID is accepted. Manual
completion is monotonic; this slice provides no reset/uncomplete operation and
does not call Adaptive. A future approved skip producer must obey the same
representation, but **eligibility and atomic mastery/progress writes remain
CT07/CT08/CT22.atomic-owned and are not approved here**.

The Course-owned mutation locks the Course root first, using the same row as
membership and ADR005 configuration writers, then rechecks CT03 explicit-Course
Learner Lesson access and membership, then locks/updates the Enrollment/progress.
Run at READ COMMITTED; hold all locks until commit. This is private Course
persistence in LessonProgressService, **not** the Instructor-only public
withCourseConfigurationWrite callback. Never pass a Learner through that owner
boundary or extend its audience. Failures roll back the entire Course unit.
Same-Course leave, publication, reorder and completion serialize; read invariant
inputs after obtaining the root. No automatic mutation retry or new timeout.

After an actual manual completion and a change to R, recalculate ACTIVE/COMPLETED
for affected joined Enrollments inside that Course transaction. LEFT rows retain
their history and status. Publishing another incomplete Lesson can change
COMPLETED to ACTIVE; hiding the last incomplete Lesson can complete a nonempty
Course. Hiding every Lesson yields ACTIVE, not vacuous completion. This revisits
Course completion only, never mastery/evidence/recommendations. Existing FE07
join/rejoin remains **exactly** unchanged: LEFT → ACTIVE, no recalculation during
membership PUT, existing COMPLETED stays COMPLETED. Reads expose the stored
membership status separately from isComplete; after rejoining already completed
content these can differ until a qualifying completion/content-set mutation.
Do not silently rewrite that approved membership transition.

`GET /api/courses/{courseId}/progress` returns CourseProgress in OpenAPI, including
published Lesson flags in canonical order. `GET /api/me/course-progress` uses
existing page/size defaults/bounds (0/20, 1..100) and PageResponse semantics.
It returns one progress summary per current learner **ACTIVE**, published Course,
ordered by Course.title COLLATE C then UUID, with no per-Course client fan-out.
It supplies FE33's progress and next-Lesson fields without altering the closed
GET /api/me/courses payload. No cross-course adaptive ranking occurs.
Reads use REPEATABLE READ for coherent list/count/structure/progress assembly;
they never change completion, membership or resume.

Existing CourseProgressResponse, EnrollmentController and LessonProgressService
own the DTO/REST/use-case bindings. Course-only repository/adapter/entity inventory
handles storage; no cross-module repository access. Application entry points are
`progress(UUID courseId)`, `complete(UUID courseId, UUID lessonId)` and
`myCourseProgress(int page,int size)` on existing LessonProgressService; immutable
result records may be nested there and mapped into CourseProgressResponse.
No new public cross-module interface, service or file is approved.

**Rationale:** existing flags, visibility and membership already supply all inputs;
an explicit integer calculation adds no schema, scoring or assessment coupling.
The separate summary read preserves existing client decoders and FE07 semantics.

<a id="adr006-4-ct22resume--per-course-visit-and-resume"></a>

## CT22.resume — per-Course visit and resume

Original record: [4. CT22.resume — per-Course visit and resume](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L152-L181).

A visit is an **explicit successful authenticated PUT**, after the Lesson view has
loaded, to `/api/courses/{courseId}/resume` with only `{lessonId:UUID}`. Merely
reading metadata, prefetching, completing a Lesson, or previewing as Instructor
does not record a visit. Course applies the same Learner Course/Lesson access,
Course-root-first transaction and recheck rules as §3, then replaces that self
Enrollment's resume_lesson_id and records §7.2's server visit time atomically.
Repeating the same visit leaves the pointer unchanged but refreshes its recency;
retrying can therefore affect ordering, and automatic retry is prohibited. Two visits follow
Course-lock acquisition order; the last committed successful write wins. No client
time, cross-Course target or cross-course adaptive ranking is accepted. The sole
new lifecycle column and account-level positional read are expressly authorized in §7.2.
Leave/rejoin retains the stored pointer, as FE07 requires.

`GET /api/courses/{courseId}/resume` is read-only and returns
`{courseId,resumeLessonId,nextLessonId}`. For an admitted Learner, resumeLessonId is
the stored pointer **only if it still resolves to a published Lesson in that Course**;
otherwise null. nextLessonId uses §3. The read never clears retained history or
manufactures a visit. First visit absent → null. A hidden/changed target → null;
the frontend may offer nextLessonId as “Start/continue in course”, but must not
label that fallback the last visited Lesson. No valid next Lesson → null.
PUT returns the same representation after commit. GET uses REPEATABLE READ.
Bindings are `resume(UUID)` and `visit(UUID,UUID)` on existing LessonProgressService,
EnrollmentController and CourseProgressResponse. No independent actorless caller.

The learner-level read and nullable server timestamp are approved in §7.2 under
the Leader's additional bounded schema authorization. Both require a NEW migration,
implementation and privilege qualification before the FE33 Continue tile can activate.

<a id="adr006-5-ct21authoring"></a>

## CT21.authoring

Original record: [5. CT21.authoring](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L182-L249).

Instructor identity comes from unchanged CT01 facade; Course fixes instructorId
from trusted self at creation. No supplied owner/role/adaptive configuration is
accepted. New Course/Lesson/material is hidden. New Course has adaptive_enabled=false
and adaptive_settings=null. Chapters have no publication state. Ownership never
transfers; no Administrator inheritance. No hard delete, reparent, bulk import,
cross-Course move, file upload/object registration or Admin mutation is approved.
Existing anonymous catalogue/detail and CT40 structure DTOs stay byte-shape compatible.

All operations and exact closed JSON DTOs are in OpenAPI under
`/api/instructor/courses`. Owner list/read includes hidden drafts, chapters and
lessons in canonical order and relational text/video materials sorted by UUID
(V002 has **no material position**). No public syllabus or learner response gains
hidden content. File references may be identified by id/title/type/publicationStatus
in owner/learner relational metadata; no object_key, original_filename, download URL
or signed URL is exposed. Actual file payload and delivery remain CT09/CO09 gates.

| Operation family | Selected behavior |
| --- | --- |
| Course POST / collection GET / item GET,PUT | Create from title, description, nullable prerequisiteDescription; edit full metadata only; list self Courses with existing page/size and title/UUID order |
| Chapter POST / item PUT | Create/edit title; create appends after maximum sibling position (1 if empty); chapter parent immutable |
| Lesson POST / item PUT | Create/edit title and nullable contentMarkdown; append position, parent immutable; owner preview includes hidden descendants |
| Chapter/Lesson order PUT | Full sibling UUID array, each current sibling exactly once; set positions 1..N atomically; missing/duplicate/foreign ID → 400/404 as below |
| Course/Lesson publication PUT | Explicit `{publicationStatus:hidden\|published}`; idempotent, no cascade; hidden parent still conceals children |
| Material POST / item PUT / publication PUT | Text or external_video only; exact exclusive payload; type and lesson immutable after create; metadata/content full replacement; visibility explicit |
| Learner Lesson GET | `/api/courses/{courseId}/lessons/{lessonId}` returns title, nullable contentMarkdown and published relational materials only; CT03 explicit-Course Lesson/material read predicates; does not record visit |

Publication has no invented minimum content/material/assessment count: empty
published Course is allowed and §3 defines its progress. Two material types remain
a Final delivery obligation, not a validation rule on every Lesson. Preserve text,
files and external video as approved types; selecting text/video authoring here
does not remove the planned CT09 PDF/file work or approve a concrete video asset.
Course titles/descriptions and child/material titles are trimmed/nonblank;
optional descriptive text is null or nonblank. No new arbitrary length limit.
Markdown/text content is validated as nonblank when present and stored/returned
verbatim, preserving indentation; only descriptive metadata is trimmed. Rendering
still uses CT37.markdown. Invalid video URL/type payload → 400 with safe field errors.

Every existing-Course authoring mutation uses unchanged ADR005
`CourseManagementService.withCourseConfigurationWrite` at READ COMMITTED, root
first, same outer transaction; no lower-level lock or queued write before entry.
Course creation authenticates active Instructor before insertion (new UUID).
Parent/ancestry/owner checks run again under the guard. Reorder atomically defers
existing sibling-position uniqueness then restores it before commit; no migration.
Appending beyond representable positive integer position → 409, no silent wrap.
No last-write validator is invented: metadata PUT is full replacement and
serialized last successful commit wins; clients must not automatically replay a
stale form. ADR005's settings-only If-Match/412/428 contract is not broadened.

Course/Lesson publication/set changes affect §3's required set and must reconcile
joined completion inside the same transaction. Graph mapping and readiness changes
reuse ADR005's guard and exact existing U08/CT40 boundaries. Publishing an unmapped
Lesson does not rewrite adaptive_enabled, synthesize a mapping or alter mastery;
it can make effective readiness false. Disabled/not-ready adaptive effects stay
suspended under ADR005. No history replay or threshold-policy change is introduced.
Publication event/subscription remains CT26; no event payload, recipient policy or
notification failure semantics is selected. Such integration stays gated separately.

Bindings: existing CourseManagementController/CourseStructureController,
CourseRequest/CourseStructureRequests/CourseStructureResponses; application
CourseManagementService (Course metadata/publication), CourseStructureService
(Chapter/Lesson operations), LearningMaterialService (relational material operations).
Their method names mirror OpenAPI operationIds; immutable command/result records
stay nested in these existing files. Existing owning repositories/adapters perform
private persistence. EnrollmentController/LessonProgressService keep learner work.
No duplicate cross-module facade, new production dependency or new file is approved.

<a id="adr006-72-bounded-visit-time-schema-and-learner-level-resume-read"></a>

## Bounded visit-time schema and learner-level resume read

Original record: [7.2 Bounded visit-time schema and learner-level resume read](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L318-L364).

**CT22-RESUME-SCHEMA-2026-11-09-r1 — DELEGATED_APPROVED**, following the Leader's
explicit answer **“Authorize bounded resume schema contract and read”** to the
concrete one-column recommendation in this task. This authorizes the additive
contract below beyond CT22's earlier published no-new-schema scope; it does not
authorize editing/executing a migration, changing privileges or implementation.

V002 has only Enrollment.resume_lesson_id; LessonProgress has no time. Adaptive
recommendations are not visits. Different visit histories produce identical rows,
so title/UUID/recommendation ordering cannot supply truthful global recency.
The necessary, smallest addition is **enrollments.last_visited_at timestamptz NULL**,
Java Instant, no database default or blanket creation/update timestamps. A NEW
versioned Flyway migration adds this column without updating old rows; preserve
V001–V006 and all existing constraints. Legacy NULL means unknown recency, never
a fabricated backfill. No separate visit entity, history log or shared clock bean.

On successful admitted visit, after acquiring the Course root and Enrollment lock,
capture PostgreSQL clock_timestamp() once and atomically persist pointer/time in the
same transaction. The time is server UTC, never a client value; rollback restores
both. Leave/rejoin and manual completion retain pointer/time, as FE07 history requires.
Reading or content prefetch never writes. Cross-Course concurrent visits are ordered
by recorded time, not client click or commit order; equal times use Course UUID
ascending, an explicit deterministic display tie-break with no adaptive meaning.

`GET /api/me/resume` returns `{position:null}` or
`{position:{courseId,lessonId,lastVisitedAt}}`, as defined in OpenAPI. Authenticate
current Learner first; use a REPEATABLE READ snapshot of self ACTIVE Enrollments,
published Courses and accessible published same-Course resume Lessons. Exclude
NULL time/pointer, LEFT/COMPLETED, hidden or foreign targets; select descending
last_visited_at then Course UUID ascending. If the most recent stored target is
inaccessible, select the next valid recorded visit; no valid candidate → null.
Do not replace it with canonical next or change retained pointers. This is positional
recency for CT16.learner-home, not cross-course adaptive ranking. Existing
LessonProgressService.myResume(), EnrollmentController and CourseProgressResponse
own the binding; no per-Course frontend requests or client ranking.

Verification: identical pointers with different visit times select the later one;
ties select lower Course UUID; legacy null and inaccessible/LEFT/COMPLETED rows are
excluded; no candidate returns explicit null; failed visit rolls back pointer/time;
two same-Course visits follow root-lock order. Clock synchronization, NEW migration,
runtime read/write grants and browser/producer delivery remain separately qualified.
The additional schema authorization changes no membership transition or existing DTO.

No unrelated/out-of-batch checkpoint is approved. No previously approved technical
clause is amended outside these two explicitly authorized, bounded exceptions.

<a id="adr006-fe08-task-amendment--ct22-progress-filter-2026-11-29-r1"></a>

## FE08 task amendment — CT22-PROGRESS-FILTER-2026-11-29-r1

Original record: [FE08 task amendment — CT22-PROGRESS-FILTER-2026-11-29-r1](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L812-L827).

Under the Project Leader's explicit PR #286 implementation and contract-correction
delegation, `listMyCourseProgress` additionally accepts optional repeated `courseId`
UUID query values (1–100, unique). It intersects the existing self ACTIVE/published
population before count/order/paging, in the same read-only REPEATABLE READ snapshot.
Malformed/duplicate IDs, duplicate paging keys or unknown keys return 400. Absence
preserves r1 exactly; unrelated/hidden/Left/Completed IDs disclose no row.

Reason: membership and progress pages have different populations, so identical page
indices cannot join S5 correctly. One filtered aggregate read for the visible Active
IDs preserves page limits and avoids per-Course fan-out. Traversing all progress
pages costs unnecessary reads and permits inter-page drift; widening the closed
membership DTO would affect existing consumers. No schema, grants, mutation, resume
or adaptive change. Verify filtered counts/admission, paging validation and legacy
consumers. This task decision claims no independent review or operational acceptance.

<a id="adr007-31-ct03assessment-guard"></a>

## CT03.assessment-guard

Original record: [3.1 CT03.assessment-guard](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L70-L118).

**CT03-ASSESSMENT-GUARD-2026-11-09-r1; DELEGATED_APPROVED**, [CT03 #22](https://github.com/chi-thanh-nguyen/codemastery/issues/22).
This is a new bounded companion boundary, not a replacement for any CT03 assertion
or ADR005 Instructor guard. Existing `withCourseConfigurationWrite` deliberately
excludes Learners/background execution. Calling it as an Instructor, bypassing it
with an Assessment query of Course tables, or weakening its audience is rejected.
A private Assessment-only mutex would miss the first-history/settings race in
ADR005 §13.2. The same existing physical Course root solves that race without DDL.

Add only these public methods to existing Course
`application/service/CourseManagementService.java`:

```java
public <T> T withLearnerAssessmentWrite(UUID courseId, Supplier<T> work);
public <T> T withAssessmentExpiryWrite(UUID courseId, Supplier<T> work);
```

Learner entry authenticates with CT01's trusted current identity, requires the
unchanged CT03 Learner Course predicate before locking and rechecks it after
acquiring Course's private `SELECT ... FOR UPDATE` root. Only Assessment
AttemptService start/save/submit use cases may supply callbacks. They independently
bind attempt.user_id to trusted self; caller-supplied learner/role is never accepted.
A completed member remains eligible; absent/LEFT membership is denied as before.

Expiry entry is **internal only**, callable solely by AttemptService's overdue
finalizer invoked by existing AttemptAutoSubmitScheduler. Assessment first resolves
an actual persisted overdue Attempt and its Quiz Course from its own repositories;
Course locks that existing Course root; Assessment rechecks immutable ancestry,
expiry and unsubmitted state under the lock. Course publication, membership and
current account changes do not cancel an already captured timed obligation. No
security-context impersonation, synthetic user, REST endpoint, external timer
payload or arbitrary actor ID is allowed. A missing Course is integrity failure
(500), never permission to finalize a foreign record. Restrict call sites and test
the absence of public/controller/background callers other than this allowlist.
This entry authorizes no mastery/progress, routing or general background operation.

Both entries use ADR005's same READ COMMITTED write unit, root identity, lock order
and transaction-enforcement checks: root before Quiz/Attempt/Answer locks, no
cross-Course nesting, async callback, REQUIRES_NEW, read-only/incompatible outer
transaction, early commit or swallowed failure. Original Instructor entry and
settings NOWAIT semantics remain unchanged. Null callback/IDs are internal errors.
Failure rolls back the unit; report success only after actual commit. Resource
contention/timeout/provider failure is safe 500, no request retry. Finite wait,
query/transaction deadlines and cancellation qualification remain implementation
acceptance gates under ADR005 §13.3; no framework timeout is accepted implicitly.
Only Course accesses its persistence. Same-Course serialization cost is intentional.
This does not approve CT08.execution or CT22.atomic participation.

<a id="adr005-31-course-lesson-identities-and-structure"></a>

## Course structural projection and U07 completion

| Record | Authority and scope |
| --- | --- |
| [3.1 Course lesson identities and structure](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L95-L132) | CT40-LESSON-READ-2026-11-08-r1: DELEGATED_APPROVED; authority and full Batch 1 revision map in adaptive-learning.md. |

For a mapping with known Course/Lesson UUIDs, **no additional structural lookup is
required**: Adaptive `SkillGraphService` calls the unchanged
`CourseAccessService.requireLessonOwnership(courseId, lessonId)` at its existing
`modules/course/application/service/` location. Course proves actual Lesson →
Chapter → Course ancestry and ownership, including hidden owner content, under
ADR001 §12.4. Normal void return discloses no structure. Adaptive then proves that
the skill belongs to that same Course. This explicitly completes U07's former
no-extra-read gate; it does not make an assertion into a durable write capability.

Canonical identities/order needed by enablement and subsequent structural consumers
use the existing file
`backend/src/main/java/com/codemastery/modules/course/application/service/CourseStructureService.java`:

```java
public StructureSnapshot readStructure(UUID courseId);
public record StructureSnapshot(UUID courseId, List<LessonReference> lessons) {}
public record LessonReference(UUID lessonId, UUID chapterId,
        int chapterPosition, int lessonPosition, boolean published) {}
```

These immutable records are **nested in CourseStructureService**. Course resolves
trusted identity itself: Learner uses `requireLearnerCourseAccess`, Instructor uses
`requireCourseOwnership`; other roles get 403 before resource lookup. Owner sees all
lessons; admitted Learner sees only published lessons. Return exactly one row per
visible lesson, sorted by chapter position then lesson position; gaps are retained.
Each row belongs to the returned Course. No lesson body, title, material, user data,
Course entity or repository crosses the boundary. Empty Course → empty list, not
missing. Provider/inconsistent ancestry → safe 500, never a partial list. CT03's
401/403/404 precedence is preserved. Hidden owner structure is not public metadata.

Permitted consumers: Adaptive settings readiness, graph/mapping assembly and later
CT07/CT33 structural consumers; Assessment may use this approved projection only
where its later CT23 binding selects it. This approves the data boundary, not those
consumers' routing, result, authoring or REST policies. Protected learner structural
reads do not depend on mastery or readiness. Actorless event/background access is
excluded until its owning execution contract approves that distinct context.

<a id="adr005-5-explicit-concurrency-and-ownership-mechanism"></a>

## Course configuration transaction guard

| Record | Authority and scope |
| --- | --- |
| [5. Explicit concurrency and ownership mechanism](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L263-L327) | CT03-B1-2026-11-08-r2/r3 and Batch 1 contracts: original authority in adaptive-learning.md; F3 enforcement below governs. |

> Read with [§13.3](course.md#adr005-133-course-transaction-enforcement-and-contention-f3): the
> Course boundary and default graph-lock behavior remain; settings gain fail-fast
> admission on that same row/transaction and explicit enforcement requirements.

**Selection:** serialize Course configuration/graph/coverage-affecting writes on
the existing **Course row**, acquired by Course using PostgreSQL `SELECT … FOR
UPDATE`, before graph/structure/question/settings reads and writes. Execute at
**READ COMMITTED**, with all invariant inputs read after obtaining the guard.
This is an explicit new technical decision, not an assumption about current code
or framework defaults. Lock lifetime is the outer transaction's commit/rollback.
No migration, advisory-key mapping, global lock or new transaction library is needed.

Existing CourseManagementService at
`backend/src/main/java/com/codemastery/modules/course/application/service/CourseManagementService.java`
owns the public application boundary:

```java
public <T> T withCourseConfigurationWrite(UUID courseId, Supplier<T> work);
```

Only approved owning application use cases may supply the callback: Adaptive graph
commands/settings update, and Course/Assessment authoring changes that affect these
invariants. Course authenticates/admit-checks the owner, privately locks the Course,
then rechecks Course ownership/availability before invoking work. The guard starts a
write transaction or joins the same Course's compatible READ COMMITTED write
transaction; reject incompatible isolation/read-only context, null work or another
Course scope in a nested operation as internal contract error (500). No asynchronous
callback, `REQUIRES_NEW`, swallowed exception or early commit. Return callback value
only when the unit succeeds; when joining an outer transaction, the caller must
still commit before reporting HTTP success. Any error rolls back effects. No actor argument,
Course entity, repository or lock handle is exported. Not a general background or
learner-progress execution API; CT08/CT22 keep their distinct transaction authority.

All skill/edge/mapping mutations use it. Course lesson publication/deletion/ancestry
changes, settings writes, and Assessment question create/delete/retag/validity changes
must participate in the same guard before real readiness is claimed. Their full
feature operations remain with CT21/CT23. Graph reads used for an admission decision
and readiness validation run within the guard; owner display reads use a coherent
read snapshot and convey no durable permission. Existing actors may not bypass it
by calling private repositories from another module. Unsupported/uncoordinated
providers prevent enablement integration; they do not satisfy this contract by DDL.

Proof obligation: concurrent A→B and B→A additions serialize. The first commit can
succeed; the second reads it, detects the cycle and returns 409 with no new edge.
After a rollback the waiter recomputes against committed state. Concurrent coverage
loss and enablement commit in some order: enablement either rejects, or succeeds at
its snapshot and the later loss makes effective readiness false. A stored true flag
never grants an enduring readiness claim. This protocol covers phantom rows only
when **every** affected writer participates. Raw SQL/imports are not qualified writers.

Why selected: a Course already exists, so there is one stable serialization target
even for an empty graph/bank. Edge-only row locks miss absent/reverse edges;
precheck-then-insert without serialization admits write skew; SERIALIZABLE is viable
but adds abort/retry handling across participants. Global/table locks needlessly
serialize unrelated courses. No timeout or retry count/default is selected: aborted
or unavailable transactions fail safely (500), never a success or automatic mutation
retry. A future operational retry policy needs its own approval.

PostgreSQL mechanism references:
[row locks](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS),
[READ COMMITTED snapshots](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED).
These justify feasibility; they do not prove application participation or tests.

<a id="adr005-133-course-transaction-enforcement-and-contention-f3"></a>

## Course transaction enforcement and contention

| Record | Authority and scope |
| --- | --- |
| [13.3 Course transaction enforcement and contention (F3)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L867-L911) | CT03-B1-2026-11-08-r3: DELEGATED_APPROVED under the named focused-corrections instruction. |

Retain Course ownership, READ COMMITTED, one physical database transaction and the
same Course-row lock until outer commit/rollback. Implement both guard entries using
the existing Spring transaction facilities with **explicit programmatic enforcement
in the existing service**, so same-service authoring calls receive the same semantics.
No new transaction library, service/interface file or proxy self-injection is selected.

Implementation acceptance requires real Spring/PostgreSQL evidence that:

- Same-bean/self-invocation and external calls both start a real transaction when
  none exists. A method annotation alone is not proof of interception.
- Joining a compatible outer transaction shares the same physical transaction and
  root lock. Check actual isolation and read-only state **before callback effects**;
  reject read-only, REPEATABLE READ/SERIALIZABLE, wrong-Course nested scopes and
  incompatible contexts as 500. Spring's lenient REQUIRED defaults are insufficient.
- Callback exceptions, rollback-only completion, an outer failure after successful
  callback return, and cancellation/deadlines observed before commit must abort the
  transaction with no committed changes. HTTP success is emitted only after outer
  commit. Do not promise rollback for a cancellation arriving after commit, or a
  connection failure whose commit outcome is unknown. Report safe failure/transport
  loss without an automatic retry, then require a fresh authorized read and user
  reconciliation; a thrown exception alone is not proof of rollback. Tests distinguish
  confirmed rollback from committed or indeterminate response loss. No savepoint rollback releases
  the guard followed by continued work under a stale “held” marker; mark rollback-only.
- Do not trust pre-lock JPA entities, first-level/second-level cache or earlier
  authoring snapshots. After waiting/acquisition, explicitly refresh/reload invariant
  inputs and evict/refresh conflicting managed state **before any flush**; prove a
  queued stale managed update cannot flush over the winner. Never clear away unrelated
  pending changes to make a test pass; reject incompatible pending write contexts.
- Acquire the Course root before graph, Assessment, mastery or progress locks/writes.
  CT08/CT22 must define compatible ordering before integration. A nested different
  Course scope is rejected; this contract approves no cross-Course write unit or
  reverse-order acquisition. Do not join after an outer caller already acquired
  lower-level locks or queued invariant writes; reject before callback effects.
- NOWAIT settings contention with enrollment/graph returns 409 and preserves both
  participants. Waiting graph writers retain the B1-O03 cycle oracle. Verify owner
  denial, lock release after rollback, independent Course concurrency and a waiting
  enrollment observing the committed/rolled-back result. Use barriers, not sleeps.

Mechanism evidence: [Spring self-invocation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html),
[outer transaction joining](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html),
[PostgreSQL NOWAIT](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE).
These are acceptance obligations; specification alone does not establish guard implementation or verification.

<a id="adr011-3-ct22atomic--course-participation-and-execution-reads"></a>

## Atomic Course execution participation

| Record | Authority and scope |
| --- | --- |
| [3. CT22.atomic — Course participation and execution reads](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L84-L128) | CT22-ATOMIC-2026-11-12-r1: DELEGATED_APPROVED; exact Batch 6 authority and execution consumer in adaptive-learning.md. |

Course owns enrollments, progress and Course settings. The following public methods
are added to existing `modules/course/application/service/LessonProgressService.java`,
with nested immutable records; no new file:

```java
public LearnerCourseState readExecutionState(UUID courseId, UUID learnerId);
public LearnerCourseState applyMasterySkips(UUID courseId, UUID learnerId, Set<UUID> lessonIds);
public record LearnerCourseState(UUID courseId, UUID learnerId, UUID enrollmentId,
        String membershipStatus, boolean adaptiveEnabled, Map<String, Object> adaptiveSettings,
        List<LessonState> lessons) {}
public record LessonState(UUID lessonId, UUID chapterId, int chapterPosition,
        int lessonPosition, boolean completed, boolean masterySkipped) {}
```

`membershipStatus` is `active`, `completed`, `left` or `none` (then `enrollmentId`
is null). `adaptiveSettings` is the stored canonical ADR005 §6.2 object, deeply
immutable, or null. `lessons` lists **published** Lessons only in canonical order
(Chapter then Lesson position, gaps kept) with progress flags; an absent row is
`false/false`. Hidden Lessons never appear.

**Caller obligations.** Both methods are actorless and run only inside an active,
read-write READ COMMITTED transaction in which Course's own guard already holds
**this Course's root**, entered through ADR007 §3.1's `withLearnerAssessmentWrite`
or `withAssessmentExpiryWrite`. Course verifies that marker itself; otherwise
`IllegalStateException` (safe 500) before any read or write. The only caller is
Adaptive's execution orchestration (§4); `learnerId` comes from the persisted
Attempt carried by `QuizSubmittedEvent`, never from HTTP. No REST, scheduler or
other module calls these methods; tests must prove that allowlist.

**`applyMasterySkips` guarantees.** Requires membership `active` or `completed`
(else `IllegalStateException`) and that every ID is in the returned published set
(else `IllegalArgumentException`); an empty set is a no-op. Under the held root it
locks the Enrollment row, then progress rows. For each Lesson: absent row → insert
`completed=true, mastery_skipped=true`; `completed=false` → set both true;
`completed=true` → unchanged (a manual completion is never relabelled). It then
recalculates ACTIVE/COMPLETED for that Enrollment exactly as CT22.progress (ADR006
§3) does. It never sets `completed=false`, never clears `mastery_skipped` and never
commits: any exception propagates and the caller's transaction rolls back everything.
It returns the post-write state. Mastery is never consulted by Course.

These participation rules keep ADR006's manual completion, membership and the
Instructor-only configuration guard unchanged; they authorize no learner REST write.

## Related references

[Decision index](README.md) · [Architecture](../architecture.md) · [Implementation and verification](../testing.md)

### Next Lesson title projection — CT22-NEXT-TITLE-2026-12-03-r1

Under the Leader's expanded PR #340 completion instruction (necessary contract additions authorized), CourseProgressSummary now includes nullable nextLessonTitle from the same published canonical Lesson and REPEATABLE READ snapshot as nextLessonId. Null exactly when no next Lesson exists. This is one set-based progress read, with no per-row browser enrichment or adaptive selection. Single-Course CourseProgress and resume shapes remain unchanged. Legacy frontend summaries without the new field retain the generic label; current server emits it. Independent acceptance and protected integration remain separate.

CT22 joinedLearnerIds caller allowlist additionally admits only NotificationEventListener.onAssessmentActivity for the above publication events; no other caller or enrollment behavior changes.
