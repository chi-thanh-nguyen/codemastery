# Verification and evaluation decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Test placement and isolation, deterministic oracles, evidence boundaries, datasets, browser fixtures, CI allocation and academic evaluation. The testing guide owns commands; a specified case is not an executed or independently accepted result.

Within retained original slices, `specified, NOT_RUN` labels and scaffold
observations describe the linked source baseline, not current suite results.
[Testing](../testing.md) owns later revision-bound execution evidence. Unresolved
approval, acceptance and operational gates remain effective unless an explicit
scoped successor resolves them.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [002-interim-delegated-contracts.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 5 topic slices; unrelated decisions stay with their owning domain |
| [005-batch-01-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 5 topic slices; unrelated decisions stay with their owning domain |
| [006-batch-02-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [007-batch-03-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [008-batch-04-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 9 topic slices; unrelated decisions stay with their owning domain |
| [010-batch-05-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 5 topic slices; unrelated decisions stay with their owning domain |
| [011-batch-06-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [012-batch-07-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [013-batch-08-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 23 topic slices; unrelated decisions stay with their owning domain |
| [014-hybrid-refresh-session-authentication.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [016-ad06-mastery-history-persistence.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [testing.md original (testing contracts)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 16 topic slices; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

## Effective revisions and evidence boundaries

- The 9 November ADR008 CP-033/034 `PENDING_LEADER_INPUT` rows are historical. ADR009 r2 later approves both technical checkpoints under expanded explicit authority; runtime, recovery, financial and exposure execution gates remain separate.
- CT14's original broad proposal is not effective wholesale. The separately approved Interim, F1/F2, Profile/Auth, Batch 1 and batch-specific placements apply only within their recorded scopes.
- `CT34-FIXTURES-2026-11-10-r2` amends exclusive checkout/output ownership and persistent recovery only; runner, per-test isolation and other CP revisions remain unchanged. Its historical “current commands are not r2 conformant” language describes the dated selection baseline, not present implementation.
- `CT34-CI-2026-12-02-r2/r3` supersede only CP-035's named CI topology, installation, regression scheduling and aggregate read-permission selections under the scoped Leader instructions recorded in [CT34.ci](#adr008-ct34ci); coverage, ownership, required-check identity and release obligations remain.
- The original Batch 1 B1-O10 whole-Course recomputation oracle is superseded by threshold-freeze/no-reclassification obligations. B1-O01–O09/O11 and later O12–O19 remain, with N1 validator-free successful PUT and the full guarded conditional decision.
- `CT14-SESSION-2026-11-16-r1` supersedes older zero-cookie/signed-out-reload expectations: exactly the HttpOnly refresh cookie, anonymous refresh session check and session restoration are expected. Auth, browser, storage, PostgreSQL and external evidence remain separate.
- All 100 roadmap checkpoints have technical decision records; dated open-PR/count snapshots below are provenance, not current GitHub readiness. LD-09, LD-11, residual security/operational risks, QA and real runtime/recovery acceptance remain separate.

<a id="adr005-b1-o17-verification-cases-and-ct14-handoff"></a>

## B1-O17 verification cases and CT14 handoff

Original record: [ADR005 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1093-L1111).

These are required future implementation oracles in the existing suites allocated
in docs/testing.md, supplemented by current documentation/model checks only:

| Case | Required result |
| --- | --- |
| N1-01 canonicalized fraction | An authorized, matching-tag pre-history PUT with valid fixture weak `2/4` and mastered `4/5` stores/returns weak `1/2`. Its 200 contains no ETag/Last-Modified and retains no-store. Fixture values are not production defaults. |
| N1-02 successful PUT variants | Reduced/equivalent fractions, ordinary JSON formatting and same-policy/no-op requests also return no validator. JSON response fields and success status remain unchanged. |
| N1-03 subsequent GET | Following PUT, GET returns one canonical body with the matching strong SHA-256 ETag. Only this pair becomes the next write snapshot; an unchanged state can return the same tag. |
| N1-04 stale If-Match | Two tabs read the same state; one changes/disables it. The other sends the old tag and receives 412/no effects. The mandatory follow-up GET never automatically replays the stale form. Existing missing/weak/malformed header cases remain unchanged. |
| N1-05 intervening writer | Another writer commits between successful PUT and follow-up GET. The client uses the GET body/tag together, not its earlier PUT body. A further intervening configuration change causes the next stale-tag PUT to fail 412. |
| N1-06 failed refresh | A failed/cancelled or obsolete follow-up GET supplies no write validator. Preserve the confirmed PUT outcome, require a later successful GET before updating, and do not replay PUT or infer rollback. |

The correction and §14's verdict concern documentation readiness only. Real HTTP,
Spring/PostgreSQL concurrency, CORS/browser and provider qualification remain
implementation gates. Required CI and eligible protected review remain separate;
no implementation, merge, bypass, release, deployment or risk acceptance is authorized.

<a id="adr005-required-oracles-specification-not-executed-tests"></a>

## Required oracles (specification, not executed tests)

Original record: [ADR005 §8.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L541-L563).

| ID | Deterministic case and required result |
| --- | --- |
| B1-O01 | Owner maps same-Course Lesson/skill → one pair; duplicate → unchanged. Foreign Lesson/skill → 404/no pair. Learner/Admin → 403 before lookup. Anonymous → 401. |
| B1-O02 | Add A→B, B→C then C→A → 409; no C→A. Self-edge → 400. Duplicate edge unchanged; missing endpoint 404. Arbitrarily long path still rejects a closing edge. |
| B1-O03 | Two real PostgreSQL transactions race A→B/B→A behind a barrier. At most one commits; waiter observes committed winner and returns cycle 409; final graph acyclic. Winner rollback permits waiter to recompute/succeed. |
| B1-O04 | Independent Course graphs do not share the guard. Concurrent same-Course mapping/publication/question change and enablement use one guard; no admission from a mixture of inputs. Fault a provider inside callback → rollback graph/settings changes. |
| B1-O05 | One Question used in two quizzes counts once; unused valid Question counts; explicit requested skill without questions returns zero. Partial/wrong-Course/negative/null provider output fails, never enables. |
| B1-O06 | Symbolic valid policy: no evidence → Unknown; zero successes/nonempty → Weak; exact weak → Learning; exact mastered → Mastered. Maximum-int counts/thresholds stay exact; invalid policy rejected. Test fractions are explicit local fixtures, never production defaults. |
| B1-O07 | Newer eligible attempt assesses A only: A may move Mastered→Weak; B unchanged. Replay older/duplicate attempt cannot regress/double-count. Equal timestamps resolve by §6.1's complete tuple; missing answer/null correctness fails with no writes. |
| B1-O08 | Empty Course/graph, unmapped published Lesson or any skill below configured n prevents enable (409). Hidden unmapped Lesson alone does not. Distinguish provider error (500) from insufficient count. |
| B1-O09 | Disable preserves history/progress; new valid-policy quiz still updates assessed mastery. Not-ready or disabled produces no new routing/Test-out. No-policy update fails; canonical Lesson access still uses CT03. |
| B1-O10 (original r1; threshold-change part superseded by ADR005 F1/F2) | Equivalent reduced rational policy is unchanged. Threshold change recomputes all affected evidence under one policy or rolls back entirely; n-only change does not reclassify. Re-enable requires fresh coverage. No completion revocation is inferred. |
| B1-O11 | Delete skill referenced by edge/mapping/Question/mastery → 409/no cascade. CT40 structure exposes canonical identities/positions only; Learner excludes hidden lessons; owner sees drafts. Provider failure never returns an incomplete graph/structure. |

The original B1-O10 recomputation branch is historical. Effective threshold-change
verification follows [the settings freeze and conditional-write amendments](adaptive-learning.md#adr005-conditional-settings-writes-f1); no reclassification is authorized.

CT14 bounded placement (§9) allocates these obligations in existing suites; actual
PostgreSQL/concurrency/security tests and independent CT36 arithmetic review remain
required when implemented. Doubles verify local consumption only. This documentation
approval has executed no new graph/settings/provider/integration implementation.
Existing pure-calculator regression results are reported in §12, separately from
the new production and integrated oracle obligations.

<a id="adr005-verification-direct-consumers-and-retained-gates"></a>

## Verification, direct consumers and retained gates

Original record: [ADR005 §13.5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L931-L983).

**B1-O10 is superseded**: equivalent ratios are unchanged; pre-history threshold
edits succeed; post-submission or any stored-mastery threshold change returns 409
with no effects; n-only and same-policy toggles never reclassify; re-enable checks
readiness only. The former whole-Course recomputation oracle is historical.

| New oracle | Required result before implementation acceptance |
| --- | --- |
| B1-O12 conditional replacement | Two tabs read P; first disables/changes configuration; second PUT with old tag → 412, unchanged newer state. Same-current-state ABA is explicitly allowed, subject to fresh lifecycle/readiness validation. Missing→428; malformed/wildcard→400; weak-only/nonmatching/foreign-Course tag→412. |
| B1-O13 history race | A matching tag with submitted history or any mastery row blocks threshold change. Race first submission/first mastery creation versus edit under the common root; whichever commits first determines the permitted policy. Provider failure→500/no write; no direct foreign repository access. |
| B1-O14 transaction reality | Self-invocation, compatible/incompatible outer contexts, callback/outer/commit failures, rollback-only and stale managed state satisfy §13.3 on real PostgreSQL. Verify committed state and actual transaction/lock lifetime, not mocked callbacks. |
| B1-O15 contention and duration | Enrollment holds root: settings NOWAIT→409/no change. Settings holds root: enrollment proceeds after commit/rollback; cancellation/deadline releases locks. Finite statement/transaction budgets are recorded; no history-sized loop, unbounded wait or connection-pool exhaustion is accepted. |
| B1-O16 sample sensitivity | For explicit valid fixture policies, one correct→Mastered, next one incorrect→Weak; alternation and older larger samples behave exactly as latest-attempt policy. Changing bank n does not change the evidence ratio. CT36 must review these limitations independently. |
| B1-O17 canonicalizing PUT | Apply §15's N1 cases: fraction normalization, successful PUT without any validator, subsequent GET body/tag pairing, stale If-Match refusal and intervening-writer/failed-refresh behavior. No endpoint execution is claimed here. |

CT14 uses existing `AdaptiveSettingsServiceTest.java` for local conditional/lifecycle
cases, `AdaptiveLearningFlowIntegrationTest.java` for O12–O15 real providers/guard/
enrollment races, and `MasteryProgressTransactionIntegrationTest.java` for CT08/CT22
first-evidence/outer-rollback ordering when their contracts exist. O16 belongs in
existing `AdaptiveProfileScenarioTest.java` under CT36's later scenario acceptance;
pure calculator/classifier suites retain their current scope. No new test path.

AD08/CO14 implement the amended exact signatures; the existing AttemptService is the
only new producer location. FE18's `skillGraphApi.ts`, `useSkillGraph.ts` and
`AdaptiveSettingsPanel.tsx` must keep body+ETag together, supply If-Match on **every**
settings write and retain local drafts on 412/409. GET latest and require deliberate
reconciliation; never replace the tag and automatically retry an old full body.
After successful PUT, invalidate the client's previous write validator and GET again
before permitting another update. Pair only that GET's body and ETag; never combine
the PUT response body with a later GET's tag. A failed follow-up GET does not undo
the committed PUT and does not authorize automatic PUT replay.
Apply the owning feature's Course/request-generation checks to body and ETag together;
an older response cannot replace either half of a newer snapshot.
Do not clear Auth on 412/428/409 or show disabled stale switches as authoritative.
Persist no credentials/ETag-based authorization; the tag is not an access capability.

The current shared HTTP client accepts request headers but returns decoded body
only and lacks 412/428 ProblemDetail titles. Its later authorized implementation
needs a bounded, additive way to observe the successful GET response's ETag (only after
status/decoding/current-session checks), preserving existing body-returning callers,
cancellation and generation isolation. Cross-origin consumers require explicit ETag
exposure and If-Match allowance in the existing CORS configuration; localhost
browser/production-origin proof remains separate. This consumer requirement does
not certify current transport/UI support or approve a new frontend store/framework.

No checkboxes asserting executed providers, owner review, CT36 Final approval or
implementation completeness may be ticked by this amendment. Existing nine Batch 1
approvals remain technical approvals; protected review/integration and separate
implementation authorization remain required. No new HARD approval edge to a future
batch is introduced: bounded owner-only history presence is approved here; actual
submission/progress/system-actor integration remains CT04/CT08/CT22-owned.

<a id="adr005-ct14-acceptance-oracles-and-direct-consumer-traceability"></a>

## CT14 acceptance oracles and direct-consumer traceability

Original record: [ADR005 §16.3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1342-L1362).

These are required implementation tests, **not executed endpoint/client changes**.
Keep all existing B1-O01–O17 and F3 lock/rollback/deadline obligations.

| Oracle | Required observable result and existing allocation |
| --- | --- |
| B1-O18a combined conditions | `AdaptiveSettingsServiceTest.java`: matching If-Match plus matching strong/weak If-None-Match, mixed list containing current tag, or `*` → 412/no history/readiness/write. Nonmatching/empty optional list → normal lifecycle; failed If-Match stops before If-None-Match. Missing If-Match + valid optional header → 428; malformed tag syntax/mixed wildcard → 400; weak-only If-Match → 412. Same-body no-op does not bypass either condition. |
| B1-O18b atomic HTTP decision | `integration/AdaptiveLearningFlowIntegrationTest.java`: real adapter/application/PostgreSQL, barriers/independent transactions. Another writer changes A→B before guard acquisition; submit If-Match list {A,B} and If-None-Match B: the strong match passes but the fresh exclusion fails 412 with no effects. Reverse exclusion to A: both pass against B if lifecycle/readiness permits. Prove a pre-lock read cannot decide either check and no post-write framework check changes an admitted success to a failed response. Verify final stored state, no callback/provider effects on 412, and N1 validator absence on success. |
| B1-O18c precedence/errors | Same existing integration suite: ignored date/range headers never change PUT results; combined conditions never yield 304. Auth/role/concealed Course and ordinary malformed request errors retain precedence; busy root 409 remains possible before evaluation. 412 uses the exact safe generic detail above without old/new values, no-store and no replacement validator. Pairing/refresh and ABA remain unchanged. |
| B1-O19a transport modes | `frontend/src/shared/api/httpClient.test.ts`: parameterize PUT/DELETE no-content 204 with absent or incidental Content-Type; Promise<void>/undefined, no body reader/decoder calls. Non-204 success fails; invalid mode/status/decoder options fail before fetch. Default JSON callers still reject 204 and malformed/empty/non-JSON successes and require decoders. Test overloads/type inference in the existing file/toolchain, including compile-time negative cases. |
| B1-O19b errors/isolation | Same shared suite: no-content errors 400/401/403/404/409/412/428/5xx retain actual status with valid or malformed/HTML/empty ProblemDetail; only a current authenticated 401 invalidates its session. Test absent/expired session, caller abort, logout, replacement/expiry and superseded operation while fetch settles and immediately before return; no obsolete success/error/private state, no retries. Preserve namespace, credential/header, redirect and JSON regression checks. |
| B1-O19c consumers/wire | FE18 consumer review exercises all five operation IDs, void success followed by canonical graph refresh, failed/obsolete refresh, Course switch and cancellation/uncertain server completion. Use the existing approved browser/QA route and test allocation when feature execution is separately approved; no new test path is selected here. Real endpoint/final-ingress checks in the existing Adaptive integration allocation verify bodyless 204 framing. Mock fetch cannot prove server framing or browser integration. |

Producer/consumer chain: HTTP adapter → Adaptive conditions + fresh guarded Course
configuration → unchanged Course expected-state write; native CT18 mapping → shared
safe error transport → FE18 reconciliation. Graph endpoints → CT16 no-content mode
→ existing FE18 API/hook/page → canonical graph GET. CT14 owns the above allocation;
CT03's guard/signature and CT40/Assessment providers are unchanged. Downstream
CT08/CT22/CT23/CT36 gates remain exactly as recorded in §13.

<a id="adr005-verification-obligations-and-retained-gates"></a>

## Verification obligations and retained gates

Original record: [ADR005 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md#L1535-L1548).

Use the existing `AdaptiveSettingsServiceTest`, `AdaptiveLearningFlowIntegrationTest`
and `AdaptivePersistenceIntegrationTest` locations. Verify real SQLSTATE 57014
statement cancellation, hard transaction termination during a barrier, committed
state from another connection, released locks, pool replacement/usability, no LOCAL
setting leakage, interruption before outer commit versus response loss after commit,
compatible/incompatible outer contexts, both history/settings orderings, both
readiness/settings orderings, stale combined conditions, and runtime-role writes.
CT17-P6 r19 is recorded in deployment.md and adds only the two exercised columns
inside ADR012 §19.2's ceiling. See testing.md for actual command outcomes, including
failed runs and remaining operational qualification. Independent review, required CI,
protected integration, AD13/QA04 and release/deployment gates remain separate.

<a id="adr008-authority-baseline-and-provenance"></a>

## Authority, baseline and provenance

Original record: [ADR008 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L8-L58).

Recorded **9 November 2026 (Asia/Ho_Chi_Minh)** under the Project Leader
@chi-thanh-nguyen's instruction **“CodeMastery — Batch 4 | Complete Contract
Approval, Dependency Reconciliation & GitHub Synchronization”**. This is
**Codex's delegated technical approval under this explicit Project Leader
instruction**, not personal Leader approval, module-owner review or a GitHub
APPROVE review. Only the six decisions marked **DELEGATED_APPROVED** below are
approved by this 9 November record. At that date two CT17 checkpoints were
**PENDING_LEADER_INPUT**, so Batch 4 was **partially approved**. The subsequent
[CT17 r2 disposition](release-and-deployment.md#adr009-authority-and-exact-revised-disposition)
completes only CP-033/034's named technical scope; resource provisioning,
measurement, risk acceptance and operations remain separate. No prior effective
contract is amended by this earlier record.

The instruction authorizes technical selection, compatible necessary prerequisites,
documentation and bounded Issue/Project synchronization, and one open PR. It excludes
implementation, new architecture/structure, residual-risk acceptance, deployment,
protection changes/bypass and merge. Independent review, exact-head required checks
and protected integration of this record remain gates. No implementation acceptance
or retrospective review is inferred from existing merged code.

Starting freshly fetched `origin/main`: **3eeacc8f5b3244c6d3db403d3e7f476f9caeb554**.
PRs [#227](https://github.com/chi-thanh-nguyen/codemastery/pull/227),
[#228](https://github.com/chi-thanh-nguyen/codemastery/pull/228),
[#229](https://github.com/chi-thanh-nguyen/codemastery/pull/229) and
[#230](https://github.com/chi-thanh-nguyen/codemastery/pull/230) are merged;
ADR004–ADR007 are present on that main. PR #230 merged as the starting SHA on
9 November 2026 at 20:31:42 ICT. Historical integration-pending statements in
those documents/Issues retain their dated provenance; the merge establishes
document presence, not a counted independent approval or runtime result.

Planning sources are under the external, immutable
`~/codemastery-backlog-publication/contract-checkpoint-batching/`:

- `run-20261108-135024/`: README, DG reconciliation/change proposals, checkpoint
  register, roadmap and `BATCH-04.md`;
- `verification-20261108-151823/`: README, pre-approval verification,
  Leader-decision inventory, roadmap, dependency traceability,
  `registers/revised-plan.json` and `registers/cr-index-to-register.csv`.

Directory discovery found no newer applicable run/verification. Use the verification's
corrected relationships and `local_ids` mapping, **not array order in the JSON**.
They preserve CP-029–036 membership. The old CR-5/CR-6 review groups are not this
eight-checkpoint batch. DG B11/B13/B14, E110.1/E110.2, F19/L10/L11/L15/I16 and
DG-U18 are planning traceability, not additional approvals or new dependencies.
DG-U18 is a deployment binding; it does not block independent test contracts.

The handoff Leader register still lists LD-05 production facts as pending.
ADR004 resolves HC-U20/LD-01 for the consumed CT14/CT17 records; that condition
does not require reapproval. LD-12's ordinary runner/coverage/clock selections
are exercised under the present delegation. LD-09's protected review route is
not waived. Neither Batch 2's reset-only email/visit-time exceptions nor Batch 3's
assessment guard/quiz-expiry approvals authorize broader work here.

<a id="adr008-inventory-and-dependency-disposition"></a>

## Inventory and dependency disposition

Original record: [ADR008 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L59-L79).

This is the original 9 November inventory. The pending CP-033/034 rows describe
that date; the [r2 successors](release-and-deployment.md#adr009-authority-and-exact-revised-disposition)
replace those whole-checkpoint dispositions, while CP-030 has its own
[fixture r2 amendment](#adr008-f1f2-fixture-amendment--10-november-2026).

| CP | Slice / owning Issue | Exact revision | Disposition and scope |
| --- | --- | --- | --- |
| CP-029 | CT34.runner / [#150](https://github.com/chi-thanh-nguyen/codemastery/issues/150) | `CT34-RUNNER-2026-11-09-r1` | **DELEGATED_APPROVED**, §3; adopt existing runner, not all PR #209 work/cases |
| CP-030 | CT34.fixtures / #150 | `CT34-FIXTURES-2026-11-09-r1` | **DELEGATED_APPROVED**, §4; disposable environment and isolation interface |
| CP-031 | CT14.coverage / [#27](https://github.com/chi-thanh-nguyen/codemastery/issues/27) | `CT14-COVERAGE-2026-11-09-r1` | **DELEGATED_APPROVED**, §5; placement/coverage-gap map; feature configuration remains conditional |
| CP-032 | CT39.binding / [#153](https://github.com/chi-thanh-nguyen/codemastery/issues/153) | `CT39-BINDING-2026-11-09-r1` | **DELEGATED_APPROVED**, §6; negative selection: no shared Clock bean |
| CP-033 | CT17.F-runtime / [#70](https://github.com/chi-thanh-nguyen/codemastery/issues/70) | No approved revision; §8 disposition only | **PENDING_LEADER_INPUT**, actual resource/custody/exposure facts |
| CP-034 | CT17.F-recovery / #70 | No approved revision; §8 disposition only | **PENDING_LEADER_INPUT**, recovery objectives/custody/authority and separate technical evidence |
| CP-035 | CT34.ci / #150 | `CT34-CI-2026-11-09-r1` | **DELEGATED_APPROVED**, §7; future SH07 job contract, no workflow implementation |
| CP-036 | CT39.consumers / #153 | `CT39-CONSUMERS-2026-11-09-r1` | **DELEGATED_APPROVED**, §6; empty shared-binding consumer set; local alternatives/gates retained |

Read in this verified order. CP-035 has HARD sign-off dependencies on CP-029 and
CP-030, supplied by §§3–4. CP-036 has the HARD dependency on CP-032, supplied
by §6's negative selection. Neither is contingent on the blocked CT17 rows.
There are no cross-batch HARD sign-off prerequisites. CT14's per-feature oracle
rows are CONDITIONAL on their owning effective contracts, not complete feature
implementation. Runtime/QA and deployment dependencies stay separate.
No additional prerequisite slice is necessary or approved.

<a id="adr008-ct34runner"></a>

## CT34.runner

Original record: [ADR008 §3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L80-L129).

**Adopt the runner configuration already on starting main**, including the
infrastructure introduced by merged [PR #209](https://github.com/chi-thanh-nguyen/codemastery/pull/209)
(merge `882751e0d16556e665cc4cf53dda22ebf9dc7ba6`, 7 November 2026).
The dated Issue assertion that #209 is open is stale. This approval covers only
the runner/fixture scope enumerated here and in §4, not that PR's UI changes,
selected learner journeys, Adaptive cases or historical result claims.

Use `@playwright/test` **1.63.0**, `@types/node` **22.20.5**, and the existing
`e2e/package-lock.json`; no version range, upgrade or parallel browser library.
These are development dependencies. Node must satisfy the existing manifest
`^22.12.0 || ^24.0.0`; the native TypeScript lifecycle-test command additionally
needs Node 22.18+ or 24 as documented. Java 25/Spring Boot 4.1.1 and Boot-managed
JUnit Jupiter 6/Mockito remain unchanged. Use Playwright's matching browser
revisions; a system browser or another Playwright version is not equivalent evidence.

Preserve these exact projects in `e2e/playwright.config.ts`:

| Project | Device/viewport |
| --- | --- |
| `chromium-desktop` | Desktop Chrome, 1280 × 900 |
| `firefox-desktop` | Desktop Firefox, 1280 × 900 |
| `webkit-desktop` | Desktop Safari, 1280 × 900 |
| `chromium-mobile` | Pixel 7 descriptor from the pinned package |
| `webkit-mobile` | iPhone 14 descriptor from the pinned package |

Preserve existing testDir/globalSetup/output paths; `locale: en-US`, timezone UTC,
60-second test timeout, 10-second assertion timeout, no retries, `fullyParallel`,
three local workers unless explicitly overridden, and CI `forbidOnly`. These
are explicit runner selections from inspected configuration, not production
timeouts, policy defaults or performance acceptance thresholds. Reporter outputs
are list, JSON `test-results/results.json`, HTML `test-results/html` and failure
artifacts under `test-results/artifacts`; video off, screenshots only on failure,
traces retained on failure. Reports may contain synthetic credentials/session
material and must be handled under §7 before sharing.

Existing callable commands from `e2e/`: `npm ci`, `npm test`,
`npm run test:chromium`, `npm run stack:down`, `npm run report` and the documented
`node --test fixtures/*.test.mjs`. Install absent browser revisions explicitly
with the documented `npx playwright install chromium firefox webkit`; CI adds
supported OS dependencies as in §7. These are reproduction instructions, not
claims of execution here. The optional frontend browser harness remains distinct.

Acceptance: a reviewer resolves the manifest/lock to the stated versions,
discovers exactly these five projects and records every attempted project's
pass/fail/skip/launch status. A browser launch failure is blocked/failed evidence,
never PASS or permission to silently reduce coverage. CT19/CT35/CT20.F still own
which cases represent Final acceptance; adopting the runner approves none of them.

<a id="adr008-ct34fixtures"></a>

## CT34.fixtures

Original record: [ADR008 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L130-L209).

**Select a disposable stack per test run**, reusing the existing
`e2e/fixtures/local-stack.ts`, `auth-fixture.ts`, `catalogue-fixture.sql` and
`stack-down.mjs`. Prefer this over shared developer/demo seed databases: destructive
role setup, parallel account writes and cleanup must stay inside a known disposable
target. No global sample-data loader, new seed, schema or production endpoint is
introduced. The catalogue fixture's 21 published courses, hidden course/lessons
and empty chapter are a runner fixture, not Final educational/evaluation data.

<a id="adr008-setup-outputs-and-resource-ownership"></a>

### Setup, outputs and resource ownership

Input is this checkout plus installed locked frontend/E2E dependencies and Docker.
Default setup builds backend/PostgreSQL images from existing Dockerfiles, runs
the exact resulting IDs, and uses a run-owned private network/database. Existing
`E2E_BACKEND_IMAGE`/`E2E_POSTGRES_IMAGE` overrides require explicitly recorded
immutable image IDs tied to the tested source; mutable tags alone cannot establish
which artifact ran. Shared build tags are layer caches, not container identity.
No service/image admission to production follows.

Generate ephemeral DB/JWT/storage/account values per run. Pass secrets through
the environment/stdin, not argv or committed files. Use the actual two distinct
loopback ports selected by setup; there is no fixed E2E origin. Build frontend
against that backend origin; configure backend CORS with that frontend origin.
No wildcard CORS or security bypass is selected. Output to worker environments:
`E2E_STACK=disposable`, actual `E2E_BASE_URL`/`E2E_API_URL`, generated synthetic
Instructor `E2E_USERNAME`/`E2E_PASSWORD`, and `E2E_FIXTURE` identity. Never expose
secrets through frontend `VITE_*` inputs.

Readiness requires the temporary frontend's run marker while its process lives,
healthy current backend, and successful fixture provisioning. Port collision,
process exit, timeout, failed migration/registration/promotion or fixture load
fails setup; tests must not fall back to another server or seed. Preserve inspected
readiness limits: PostgreSQL 90 s, preview 60 s, backend 180 s, final preview
recheck 10 s. They bound test setup only. Capture state and a redacted bounded
backend log tail before cleanup on failure; health alone does not prove a feature.

Instructor creation uses real registration followed by direct role promotion in
**this run's disposable PostgreSQL only**. It is test provisioning, not an Admin
feature or production permission. SQL uses `ON_ERROR_STOP`; partial setup fails
and the whole run's resources are discarded. Existing fixture identities are
reused only inside that isolated DB. Flyway applies the actual versioned schema;
never disable constraints or edit V001–V006 to suit tests.

<a id="adr008-per-test-isolation-and-failure-handling"></a>

### Per-test isolation and failure handling

Playwright gives each test its own browser context. `learner` generates a fresh
synthetic account through the real registration API; no shared Learner token or
dependent test ordering. Shared catalogue rows are read-only. A case mutating
shared Instructor/catalogue data needs its owning case contract and isolated
records or explicit serialization; `fullyParallel` is not permission for racing
shared writes. DB effects are not rolled back by browser-context teardown.
Default run teardown owns the full disposable DB, not individual test rollback.

Normal/failing teardown stops its preview and removes only its containers,
attached disposable volumes, network and temporary build directory. It must
not remove project/developer volumes, shared image caches or another live run.
Interrupted-run `stack:down` relies on existing run/PID labels; keep and report
resources with a live or unreadable owner and report removal failures. Cleanup
failure is not successful isolation; record leftovers and use the bounded
recovery command after the owner exits. Starting a fresh isolated run is safe;
automatically replaying a partially executed case against the old DB is not.

Explicit external mode (`E2E_BASE_URL`, optionally `E2E_API_URL`) is restricted
to an authorized disposable/local test environment with synthetic accounts. It
does not seed, own or remove that environment; cases can still register users and
change memberships. It requires a separate cleanup/permission record and cannot
stand in for fixture-specific assertions, which must be listed as skipped.
Never use production, lecturer accounts, real users or personal browser profiles.
No external environment is contacted by this decision task.

Acceptance: FE24/QA08 verify two concurrent runs retain their own image IDs,
ports, marker, accounts and resources; wrong-server/readiness/fixture failures
abort; failures capture redacted evidence; normal/interrupted cleanup preserves
other runs. Existing stub lifecycle tests prove only stub scenarios, not Docker
or browser integration. Future CT19/CT35 fixtures reuse this lifecycle, but must
separately approve their data IDs, validity, expected outcomes and cleanup.
Storage-backed cases additionally need CT09 and its real isolated configuration;
dummy storage env values here prove no MinIO integration.

<a id="adr008-ct14coverage"></a>

## CT14.coverage

Original record: [ADR008 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L210-L256).

Approve **placement and the explicit coverage-gap inventory**, with per-feature
oracle rows bound to their own effective revisions. This does not activate the
whole historical CT14 proposal. Preserve CT14.interim, all three 24–25 October
records recognized by ADR004, and **CT14-B1-COVERAGE-2026-11-09-r3** in ADR005
§16 (including retained r2/N1 obligations). Do not fall back to r1's superseded
whole-Course reclassification oracle. ADR006/ADR007 provide their exact approved
behaviors, not implementation proof.

All backend paths below are relative to `backend/src/test/java/com/codemastery/`.
They already exist in the approved inventory. Unit paths run through Surefire;
integration paths use `*IntegrationTest.java` and Failsafe. No test file, production
API, fixture dataset or dependency is created/authorized for implementation here.

| Behavior and owning contract | Existing placement | Evidence responsibility and remaining gate |
| --- | --- | --- |
| Course progress/resume and authoring, ADR006 | `modules/course/LessonProgressServiceTest.java`; `modules/course/application/service/EnrollmentServiceTest.java` only for its membership responsibility; `integration/EnrollmentIntegrationTest.java`, `integration/CourseCatalogueIntegrationTest.java`, `integration/repository/CourseRepositoryIntegrationTest.java` for their matching read/mapping/constraint responsibilities | Course/QA02: authorization, ordering, hidden/missing equivalence, idempotency and real persistence/races. Do not put unrelated authoring tests in Enrollment suites. Dedicated authoring unit placement is a recorded gap if these responsibilities cannot contain it. |
| CT23 question/quiz authoring and publication; CT04 start/save/submit/results, ADR007 | `modules/assessment/AttemptServiceTest.java`, `modules/assessment/QuizGradingServiceTest.java`; `integration/AuthorizationIntegrationTest.java` for real endpoint authorization/no denied effects; `integration/AdaptiveLearningFlowIntegrationTest.java` for Assessment participation in the actual adaptive flow | Assessment owns B3-O01–O13 and reviewed grading values. QA01/QA03 record real security/PG/flow evidence. The 9 November dedicated authoring-unit gaps are refined only by the later [AS05 placement](#as05-question-bank-unit-placement) and [AS06 allocation](#as06-compositionpublication-placement-confirmation). No unrelated submission suite absorbs these responsibilities, and no general standalone Assessment suite is approved by this row. |
| File submission/deadline/replacement/manual grading, CT10 | `modules/assessment/SubmissionServiceTest.java`; real access-denial cases in `integration/AuthorizationIntegrationTest.java` | Assessment/QA10; the 9 November allocation awaited CT09/CT10 and dedicated storage placement. [Batch 5](#adr010-14-errors-acceptance-obligations-and-retained-gates) supplies the bounded policy/oracles; [the later integration allocation](#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites) approves the exact storage suite. Real isolated configuration/qualification remain required. Manual grading never triggers real-time mastery. |
| Graph/settings/pure mastery, ADR005 including §§13/15/16 | `modules/adaptive/skillgraph/SkillGraphTest.java`; `modules/adaptive/mastery/AdaptiveSettingsServiceTest.java`, `MasteryCalculatorTest.java`, `MasteryStateClassifierTest.java`; existing two Adaptive integration suites for actual guard/locking/HTTP/transaction obligations | Adaptive/QA03/QA04 preserve B1-O01–O19 and N1-01–06, exact rational policy, DAG isolation, threshold-history race, conditional HTTP and no-content framing. Pure arithmetic does not establish production aggregation or concurrency. |
| Production evidence update/atomic execution, CT08/CT22.atomic | `modules/adaptive/mastery/MasteryUpdateServiceTest.java`; `modules/adaptive/listener/QuizSubmittedEventListenerTest.java`; `integration/AdaptiveLearningFlowIntegrationTest.java`, `integration/MasteryProgressTransactionIntegrationTest.java` | QA03/QA04: real successful commit and induced rollback on either side under the later [CT08 execution/failure contracts](adaptive-learning.md#adr011-ct08execution), with their no-automatic-replay boundary. CT08.evidence alone supplies neither execution/failure nor Course atomic participation. |
| Diagnostic/routing/difficulty/reasons, CT25/CT07/CT24.decision | `modules/adaptive/mastery/PlacementDiagnosticServiceTest.java`; `modules/adaptive/decision/AdaptiveDecisionEngineTest.java`, `NextLessonResolverTest.java`, `PracticeDifficultySelectorTest.java`; existing Adaptive flow integration suite | Adaptive/QA03: the 9 November allocation awaited owning callables/oracles; [Batch 6](adaptive-learning.md#adr011-inventory-dependency-order-and-dispositions) later supplies their exact revisions. Preserve canonical order, no prerequisite hard block and course isolation. This placement approves no threshold or decision policy. |
| Notifications/reminders, CT11/CT26–CT30; Admin users, CT12/CT31 | `modules/interaction/DeadlineReminderSchedulerTest.java`, `NotificationEventListenerTest.java`; `modules/admin/UserManagementServiceTest.java`; real authorization cases in `integration/AuthorizationIntegrationTest.java` | Interaction/Admin/QA06: actual event creation/delivery, deadline boundaries, authorization and audit cardinality need their owning contracts. Dedicated Q&A/reporting/audit placement gaps in this 9 November inventory require their own scoped additions; the later [Interaction/Admin integration allocation](#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites) resolves only its named suite/cases. No broad reassignment into a misleading existing suite. |
| Deterministic profiles and evaluation, CT15/CT36 | `modules/adaptive/evaluation/AdaptiveProfileScenarioTest.java`; existing `support/ScenarioLoader.java`, `support/fixtures/SkillGraphFixtures.java`; versioned existing `backend/src/test/resources/adaptive-scenarios/` locations | Adaptive/QA05: two contrasting profiles and independent measures after CT36/CT07/runtime approvals. Helpers/scaffold names are not approved datasets or oracles; do not infer a passed target. |
| Frontend and actual learner/adaptive journeys | Existing feature/component suites in the approved structure; `e2e/tests/learner-flow.spec.ts`, `e2e/tests/adaptive-flow.spec.ts` | Frontend/QA08; CT34 owns runner/lifecycle. The 9 November allocation awaited [CT19 cases/data](#adr013-ct19--learner-e2e-suite-f20), [CT35](#adr013-ct35--adaptive-e2e-suite-f21) and [CT20.F](#adr013-ct20f--final-coverage-allocation-u33u34), whose later records define their approved scopes. Presentation doubles do not prove REST/PG/security. New feature test locations still require explicit structural approval. |

Retain `AbstractIntegrationTest`'s shared per-JVM disposable PostgreSQL container,
dynamic datasource, Flyway/validate, no persistent reuse and scheduler-disabled
test profile. Synchronous rollback covers only work actually joining that
transaction. Commit/HTTP/concurrency/thread tests join work before cleanup, track
their own IDs and clean in committed FK-safe transactions; no truncation,
test-order dependency, broad `@DirtiesContext` reset or parallel shared-DB mutation.
Real commit/rollback assertions query independent committed state. Bind time
locally under §6, without sleeps. Use ephemeral JWT values only in consumers
needing them; CT09 still owns real storage configuration. No global permissive
Auth stub or universal JWT/storage requirement is approved.

QA12 owns the coverage ledger: requirement/story and exact contract revision,
case/oracle ID, approved path/layer/owner, fixture/configuration needs, observed
run/revision/environment and explicit unimplemented/blocked/skipped gaps. Feature
owners supply rows as each contract is approved; QA03/04/05/06/10/08 independently
validate their actual boundaries. An absent suitable path is reported and sent
for narrowly scoped structural approval, never silently invented or hidden.
No percentage/latency/load threshold is introduced. Acceptance of CP-031 is this
complete placement/gap map, not a claim all Final coverage is executable or ready.

<a id="adr008-ct39binding-and-ct39consumers"></a>

## CT39.binding and CT39.consumers

Original record: [ADR008 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L257-L290).

**Select no global production Clock bean and no shared Clock consumer API.**
The optional SH04 shared binding is not selected for implementation. This is a
delegated negative technical selection, not Issue closure, a new `retired` status,
or removal of an approved repository path. `support/TestClockConfig.java` remains
an unused scaffold; no bean/signature is silently invented for it or AppConfig.

Reason: ADR007 §8 already approves a constructor-injected, service-local
`java.time.Clock` in existing AttemptService, with UTC production time and fixed/
mutable test time in existing test inventory. ADR006 recovery is also locally
testable without CT39. An extra shared bean adds lifecycle/coupling without a
current missing callable requirement. Keep that compatible alternative instead
of changing effective Auth/JWT/reset/quiz policies or introducing a time service.

The **shared-binding consumer set is empty**. AS08 uses ADR007's approved local
seam, including time sampling after locks, microsecond truncation and regression
failure. AS09 and IN08 may not adopt a shared bean on this approval: deadline and
reminder semantics/seams still require CT10/CT11 approval. Their future local time
inputs can be decided there without making the optional SH04 a mandatory blocker.
No new AS09/IN08 callable or behavior is approved here. Existing JWT policy/time
validation is unchanged; this decision is not permission to mock away security.

Acceptance for the approved AS08 alternative: arrange explicit UTC instants in
AttemptServiceTest and applicable existing integration suites; verify before,
equal-to and after expiry, time captured after contention, and ADR007 clock-regression
failure/rollback without wall-clock sleeps. Reset TTL tests follow ADR006 exactly.
Test time changes are local to each test and cannot affect parallel tests or
production; no HTTP clock-control route, system-clock mutation, global static
mutable clock or externally configurable fake time. AS09/IN08 assertions wait
for their own approved predicates; no default deadline/reminder window is selected.
The JDK Clock supports pluggable/fixed clocks; it does not guarantee monotonicity.
This preserves ADR007's explicit regression handling rather than replacing it.

<a id="adr008-ct34ci"></a>

## CT34.ci

**Current scoped amendment — `CT34-CI-2026-12-02-r3` (CP-035),
DELEGATED_APPROVED; protected integration and qualification remain separate.**
The Project Leader's 2 December 2026 follow-up instruction for PR #339 explicitly
authorizes topology optimization from hosted logs and a scoped CT34 amendment.
r3 supersedes only r2's WebKit engine grouping and three-job concurrency cap.
[r2's original authority and selections](https://github.com/chi-thanh-nguyen/codemastery/blob/fd0c55b3b7fb7bd3bdc96f599a67e0f6d5162cea/docs/decisions/verification-and-evaluation.md#adr008-ct34ci)
remain effective otherwise, including its bounded supersession of r1:

- Discover the complete current Playwright inventory through the lifecycle
  coordinator. Group Chromium and Firefox projects by engine; give each WebKit
  project its own partition. The five required projects form four disjoint
  partitions, with at most four jobs running concurrently.
- Each browser job uses one worker, its own hosted runner, checkout, outputs and
  lifecycle-owned disposable stack; install only its pinned engine and required
  OS dependencies. Run infrastructure regressions once before matrix admission.
- Bind each job's fresh full discovery to the plan digest, then require exact
  partition/engine/selector agreement, exact test identities, one result per test, authored skip applicability,
  substantive passes per project and completed disposable ownership/cleanup.
- Retain the workflow identity, events, trusted producer and sole required `E2E`
  name. Its `always()` aggregate requires successful planning and every matrix
  expansion; failed, cancelled, skipped, missing or incomplete prerequisites fail
  closed. No raw report or artifact crosses jobs; only partition IDs, engine/project
  selectors and an inventory digest are job outputs.
- Under the Leader's scoped PR #339 safety-review delegation, the aggregate alone
  additionally uses repository-scoped `actions: read` to authenticate individual job
  records; this is the sole exception to r1's `contents: read` permission selection.
  Its API step receives the token; the checkout does not persist credentials and the
  verifier receives only job metadata. No write or deployment permission is granted.

The existing 55-minute suite and 140-minute browser-job bounds, per-test limits,
zero retries, source-free cache identity, confidentiality, independent recovery,
CT34.runner/fixtures r2 and CT19/CT35/CT20.F obligations remain. The planner has
bounded discovery/recovery before admission. This selects no production change,
repository-rule change, hosted performance guarantee or independent acceptance.
The following r1 clauses retain their original provenance; r2/r3 govern only the
named superseded selections.

Original record: [ADR008 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L291-L344).

Approve the future **SH07 executable E2E job contract**, after §§3–4, separately
from implementation and from making any check required by branch protection.
The current workflow has no E2E job. Add none in this PR. Preserve all existing
Backend, Frontend, VM and managed CodeQL responsibilities/check names unchanged.

- Trigger on the existing PR-to-main, push-to-main and manual-dispatch events.
  Test the exact checked-out commit (record PR head and tested merge SHA where
  different); never substitute old-head results or pull mutable application images.
- Use the existing `ubuntu-24.04` hosted-runner family with Docker and Node **24**
  (satisfies manifest and native lifecycle-test requirements); backend image builds
  retain their approved Java 25/Spring Boot stack. Existing jobs retain their own
  Node/Java choices. Workflow permissions stay `contents: read`; no repository/
  Project/deployment write credentials, environment secrets or real `.env`.
- Install locked frontend dependencies from `frontend/` with `npm ci` and locked
  E2E dependencies from `e2e/` with `npm ci`. Install the pinned browsers/OS needs
  from `e2e/` using Playwright's documented
  `npx playwright install --with-deps chromium firefox webkit`.
- From `e2e/`, run existing `node --test fixtures/*.test.mjs`, then
  `E2E_WORKERS=1 npm test`. One CI worker is explicitly selected for deterministic
  resource use, not a business concurrency limit. Clear external-target and image
  override variables before setup; run the default owned disposable stack.
  All five projects are selected. No auto-retry, `continue-on-error` or silent
  browser removal. Missing packages/browser, setup, assertion or cleanup failures
  must fail the job. Browser/case skips must be enumerated, never called coverage.
- Capture tested source, lock/package/browser versions, actual image IDs, command,
  environment, test/project totals and failures/skips. Keep list/JSON/HTML and
  failure evidence. In an `always` cleanup step use the existing bounded
  `npm run stack:down` after the test process ends; record cleanup failure/leftovers
  even when tests failed. Do not prune Docker globally or touch live-owner runs.
- Artifact publication must exclude real/generated credentials, authorization
  values, request bodies containing passwords and reusable browser storage. Inspect
  failure traces/reports, which can contain synthetic session material. Publish only
  sanitized evidence; when safe sanitization is unavailable, omit sensitive raw
  artifacts, record that limit and keep safe counts/diagnostics. No arbitrary new
  artifact-retention commitment or public report hosting is selected. Any new action
  version/dependency and artifact-retention configuration need the normal inspected
  implementation decision before a workflow change.

CT34 does not select CT19/CT35 journeys or Final release allocation. SH07 can
implement infrastructure against the inspected existing suite after separate task
authorization, labelling it unaccepted for Final coverage. It cannot claim the
mandatory Final main-flow gate satisfied until CT19/CT35/CT20.F and actual execution
evidence supply the required selected scope. A green job with missing required
cases, zero tests or unexplained skips is insufficient acceptance. QA08 owns actual
browser/case coverage; QA12 owns the exact-revision CI evidence handoff to DO04.

Acceptance of later SH07 implementation: all five projects are discoverable/run,
the owned stack/cleanup match §4, deliberately failed setup/assertions produce
failure, artifacts respect the credential boundary, and other required jobs remain
unchanged. Enforcing this job as a required check remains a separate Leader decision;
this contract changes no protections and grants no CI/risk/QA acceptance.

<a id="adr008-compatibility-handoffs-and-verification-responsibilities"></a>

## Compatibility, handoffs and verification responsibilities

Original record: [ADR008 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L375-L412).

No public REST endpoint/payload, database mapping/migration, application module,
event schema or runtime configuration changes. OpenAPI, data-model and architecture
therefore need no new normative API/schema definitions. Preserve ADR005's exact
accepted corrections, ADR006's bounded exceptions and ADR007's local Clock,
Course guard, expiry and evidence-only boundaries. The two negative CT39 selections
introduce no new cross-module API and do not close SH04.

Feature/test owners retain the existing CODEOWNERS assignments. FE24 implements/
reconciles only the approved runner/lifecycle after separate authorization;
FE25/CT19 and FE26/CT35 select cases/data separately. SH07 implements §7;
SH04's shared binding is not selected. QA03/04/05/06/10/12 use §5's precise
allocations/gaps; QA08 independently executes the selected browser coverage.
No owner confirmation, test result, implementation completion or readiness promotion
is inferred from these handoffs. Issue checklists requiring personal Leader or
module-owner review stay unchecked without that evidence.

Technical alternatives considered: reuse the existing locked runner versus replacing
it (unnecessary dependency/churn); disposable per-run DB versus shared demo seeds
(shared data/cleanup risk); explicit placement/gap map versus new unauthorized paths;
local Clock versus shared bean (existing contract suffices). No prior contract needs
amendment, no residual risk is accepted, and no additional prerequisite is approved.

Documentation checks cover checkpoint identity/order, links, approved source/lock/
project alignment, previous-definition preservation and diff scope. They do not prove
the future CI job, business tests, Docker/browser stack, operational recovery or
Final academic acceptance. Exact checks actually run are reported in the PR.

Implementation guidance was checked against primary documentation:
[Playwright projects](https://playwright.dev/docs/test-projects),
[fixtures](https://playwright.dev/docs/test-fixtures),
[CI](https://playwright.dev/docs/ci-intro) and
[Java 25 Clock](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Clock.html).
Those documents explain tool capability, not project approval or current runtime proof.
Known AI assistance: OpenAI Codex inspected sources and authored these contract
decisions/documentation under the explicit delegation; no AI runtime is introduced.

<a id="adr008-f1f2-fixture-amendment--10-november-2026"></a>

## F1/F2 fixture amendment — 10 November 2026

Original record: [ADR008 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md#L413-L623).

<a id="adr008-101-authority-revision-and-bounded-supersession"></a>

### Authority, revision and bounded supersession

**DELEGATED_APPROVED — `CT34-FIXTURES-2026-11-10-r2` (CP-030).** On 10 November
2026 (Asia/Ho_Chi_Minh), Project Leader @chi-thanh-nguyen explicitly instructed
Codex, **“CodeMastery — PR #231 | Remediate Independent Technical Review Findings”**,
to select and record the smallest documentation-only correction of F1/F2 in this
existing PR, with scoped Issue/Project synchronization, commit and push. This is
delegated technical selection under that instruction, not a claim of personal
Leader review, implementation authorization or runtime verification.

The complete independent review was read. Both findings were rechecked against
PR HEAD `235bc237bcc1a55f7e6015f715d283991b307f76`: Playwright config lines 20–21
share artifact/JSON/HTML paths; local-stack lines 176–187 retain preview/temp
ownership only in memory; stack-down lines 44–49 enumerate Docker resources only.
No newer CP-030 amendment was found in this PR, the current decision index or
CT34 #150. These are specification defects, not a reason to replace the stack.

r2 supersedes **only** §4's incomplete cross-invocation isolation and interrupted
recovery interface, together with the corresponding acceptance claims. Its
disposable DB, catalogue, account, image-ID, origin/CORS, readiness, external-mode,
storage and per-test rules remain. §§3/5/6 remain unchanged; CP-029/031/032/036 keep
their exact revisions. CP-035 keeps `CT34-CI-2026-11-09-r1`, consumes **§4 as amended
by r2**, and receives only the nonessential M1 guidance in §10.5. The existing
CP-029/030→035 and CP-032→036 dependencies remain; no prerequisite slice is added.
ADR001–ADR007 and §8's historical CP-033/034 disposition are not amended.

<a id="adr008-102-f1-exclusive-checkout-and-output-ownership-before-runner-entry"></a>

### F1: exclusive checkout and output ownership before runner entry

Keep CP-029's three output paths. **One active Playwright invocation owns the
canonical `e2e/` directory and all three output roots**, across projects, worker
counts, browser subsets and disposable/external modes. Browser contexts isolate
tests, not reporter files. All output-producing invocations must enter through a
future lifecycle launcher **before starting the Playwright CLI**, including its
output cleanup, discovery/report generation when configured to write, and setup.
A globalSetup check is too late and does not satisfy this boundary.

Select a host-local, same-OS-user coordinator with an exclusive nonblocking POSIX
advisory file lock. Store its stable lock file and run inventory in a private
`~/.codemastery-e2e/` registry, outside the checkout, test-results and disposable
build tree. This is generated local tooling state, not a new tracked repository
path, service or production configuration. Resolve `~` from the effective UID's
OS account home, not a caller's HOME override; all invocations use this one registry.
Require owner UID, directory mode 0700, record/lock mode 0600, no symlink
traversal and a local filesystem with verified
locking semantics. Reject unsupported/network-shared state or output filesystems.
The inspected macOS host provides Python 3's standard-library `fcntl`; Ubuntu
supports the same OS facility. Qualify the launcher binding on each supported host;
this decision selects no new package, Node built-in flock API or Linux-only CLI.

Key the lock by the canonical directory's device/inode identity; record its real
path and the resolved output roots. Path aliases to the same directory contend
for the same lock. Output roots must be ordinary directories/files below that
checkout, with no symlink/bind-mount sharing with another checkout. Reject an
overlap or an identity/ownership check that cannot be established. Separately
isolated checkouts may run concurrently with independent outputs and inventories.

Acquire the lock atomically before reading/changing active ownership, then persist
the new run record before runner entry. Each key has one current-inventory record;
a nonterminal record cannot be displaced by another run. Keep the same lock inode
permanently:
never unlink/replace it, steal it by age, or release it between runner execution,
teardown and final report completion. Do not inherit its descriptor into children.
A lock conflict exits nonzero, reporting only the non-secret lock key;
it must not start Playwright, truncate outputs, signal an owner or clean resources.

The supervisor retains the lock through success/failure cleanup and reporting.
Its death releases the OS lock, **not** the recorded ownership obligation. After
acquiring a released lock, a launcher finding a nonterminal inventory refuses a
new run until serialized recovery verifies completion under §10.3. Timestamps or
PID absence alone never permit stale-record deletion. Missing/corrupt ownership
records with evidence of a previous incomplete run block automatic reuse. A
verified completed record can be archived without deleting outputs or resources;
only the next admitted invocation performs normal Playwright output cleanup.

<a id="adr008-103-f2-persistent-inventory-and-safe-recovery"></a>

### F2: persistent inventory and safe recovery

Use one bounded, versioned inventory per fresh, collision-checked run ID in that
registry. Under the exclusive lock, atomically write and flush the initial record
before creating resources;
write each creation intent before the action and persist its observed identity
before proceeding. Updates use a same-directory atomic replacement and durable
file/directory flush. A crash leaves either the old or new valid record; an
unresolved intent remains pending, never assumed absent. No journal is kept only
in memory, in Playwright output, or in the temporary build being removed.

Allowlist only non-secret fields: revision/run ID, owner UID, host/boot and PID
namespace identity, supervisor/runner/preview PID **plus OS process-birth identity**,
canonical checkout/output identities, exact temporary directory identity and run
marker, private local control-channel reference, Docker endpoint/context and daemon
ID, immutable container/network IDs, volume IDs and their creating-container/mount
association, creation intents, and per-resource pending/removed/absent/preserved/
failed observations. Do not store credentials, environment dumps, account tokens,
request bodies or arbitrary executable cleanup commands. Bound record cardinality
to resources intended or created by this run and reject malformed/oversized records.

Only the trusted same-UID launcher writes inventories. Validate registry/record
ownership, permissions, schema and path ancestry before using any field. Record
the real preview process, not merely an `npx` wrapper; all processes that can keep
writing outputs/builds must be accounted for. Use platform process-birth data
(Linux process start ticks with boot/PID-namespace identity; macOS native process
start time with boot identity), not a PID or rounded display timestamp alone.
If that identity cannot be obtained reliably, automatic process recovery is
unsupported and the run remains preserved/incomplete.

Recovery and normal cleanup use the **same lock and inventory protocol**. A
conflicting live coordinator is preserved. With the lock acquired, classify each
recorded process as exact/live, verified exited, unreadable, or ambiguous. A PID
now belonging to another birth identity is unrelated: never signal it; resolve
the recorded process as exited only when the same host/boot/namespace and reliable
OS birth data prove replacement. Failure to inspect
is not proof of exit. Different host/boot/namespace requires explicit reconciliation,
not a local `kill(pid, 0)` verdict. Never kill by port, name pattern or process group
inferred from an old PID.

For a live orphan preview, select **cooperative self-termination over a private
run-scoped Unix-domain control channel**, protected by the registry's same-UID
filesystem boundary. The preview process itself must acknowledge its run/birth
identity and close its own server; a stale or mismatching endpoint is refused.
The existing Node local-socket facility and pinned Vite preview API support this
without a production HTTP route or new dependency. A recovered numeric PID is
never a signal target. If the channel is unavailable/unresponsive, preserve the
process and build, report incomplete recovery and require explicit local operator
reconciliation; no automatic PID-based fallback is authorized. Normal supervision
may use an owned process handle with a qualified lifetime guarantee; a JavaScript
ChildProcess object alone is not proof against PID reuse after exit. Confirm all
runner/build/preview writers have exited before removing their build or admitting
another invocation. A hard kill cannot be promised automatic full recovery.

For Docker, pin the endpoint/context **and daemon ID** throughout setup/cleanup;
support only a daemon local to the recorded client host (including its local
Docker Desktop VM). Reject remote/shared-client contexts for automatic lifecycle
management. A context name is not daemon identity. Context/daemon drift or unknown
client-host ownership preserves resources and fails cleanup; never enumerate and
delete every resource carrying the generic disposable label. Recovery targets the
selected inventory's IDs, corroborated by exact run/owner labels and creation
intents. Other runs, shared image caches and developer volumes are untouched.

After a crash between create and ID recording, reconcile the exact run-labelled
creation intent on that daemon; no or multiple inconsistent matches are unresolved
until absence/ownership can be proven. Discover anonymous PostgreSQL volumes from
the owned container's mounts and durably record their IDs/association **before
removing that container**. Remove only volumes created exclusively by this run;
reject bind mounts/pre-existing volumes. If the container vanished before its
volume association was recorded, report an unaccounted volume intent rather than
searching/pruning unrelated volumes or declaring full success.

Stop verified writers first. Validate the recorded temporary directory's parent,
owner, device/inode and run marker without following replacement symlinks; delete
only that directory. Remove verified run containers, their exclusive volumes and
then their network. Inspect every target again after each action: distinguish
confirmed absence from permission errors, daemon errors and timeouts. Persist
partial results, continue independent safe cleanup within its budget, return
nonzero for unresolved/failed resources, and retain the inventory for retry.
An uncertain process/path/container/volume is preserved, never guessed disposable.

Completion requires verified absence of every owned process, temporary build,
container, volume and network; all creation intents resolved; no remaining writer;
and final safe evidence emitted. An acknowledged stop or successful Docker command
alone is insufficient. Mark complete durably before releasing exclusivity. Keep
ordinary reporter output until the next admitted run. An incomplete record blocks
that checkout's reuse, but not an independently isolated checkout. Missing legacy
inventories/PID-only labels cannot establish ownership for destructive recovery;
report them for explicit operator reconciliation without automatic removal.

<a id="adr008-104-acceptance-and-implementation-boundary"></a>

### Acceptance and implementation boundary

These are future acceptance obligations, **not executed tests**:

| Case | Required observation |
| --- | --- |
| Same checkout, simultaneous invocations including path aliases/browser subsets | Exactly one is admitted before any Playwright output access; loser exits nonzero; existing output sentinels and winner resources remain intact. |
| Independent checkouts, concurrent runs | Both proceed; image IDs, outputs, ports, markers, identities and cleanup remain distinct. |
| Normal success, setup failure, assertion failure, graceful interruption | Writers exit; every resource is verified cleaned; results and cleanup failures remain distinguishable; only a complete record permits reuse. |
| Owner lost before teardown, including before ID persistence | Lock can be acquired but journal blocks new execution; intents reconcile; cooperating preview exits through its verified channel; inventory survives and accounts for build and Docker resources. |
| PID reuse, forged/replaced path, unreadable process, corrupt record, unavailable preview channel | Unrelated PID/path is untouched; uncertain resources are preserved, reported and block completion. |
| Foreign host/namespace, changed daemon/context, live other run, legacy PID-only resources | No foreign/live/unverifiable resource is removed; recovery fails closed without global prune. |
| Removal timeout/failure or volume not yet inventoried | Persist leftovers and nonzero result; bounded retry of the same run is idempotent; never report Docker-only cleanup as full recovery. |

FE24 implements/reconciles this protocol only after a separate authorized task;
QA08 independently verifies it. Existing `npm test`/`test:chromium` call Playwright
directly, and current `stack:down` has no r2 inventory/control-channel behavior.
They are historical callable commands, **not r2-conformant entrypoints today**.
No launcher command, new tracked file, OS binding implementation, test or workflow
is added/claimed here. Future scoped implementation must route the existing
commands through pre-entry exclusivity and reconcile the existing lifecycle paths;
new tracked paths/dependencies still need their normal authorization. This is not
retrospective acceptance of PID-only cleanup or swallowed teardown errors.

<a id="adr008-105-m1-downstream-ci-execution-budget-guidance"></a>

### M1: downstream CI execution-budget guidance

Retain CP-035 r1. Record M1 as a **downstream implementation consideration**, not
an additional CP-035 approval/acceptance gate or a new numeric timeout selection.
Recommend finite setup/build, browser execution, teardown and evidence budgets,
with their sum and termination overhead below the outer job timeout. Reserve
cleanup/report time before admitting setup/testing work; account for subprocess
and readiness-probe deadlines, since a polling timeout cannot bound a probe that
never resolves. On timeout the existing failure/ownership rules still apply:
stop only verified owned work, retain nonzero outcome and use r2 recovery. Safe
partial counts can replace unfinished reports. An `always` step is best effort,
not a guarantee after forced runner loss. Choose/justify actual budgets and test
the failure paths using measured host/suite evidence in the separately authorized
implementation task. CP-035's trigger, platform, browser/worker/retry policies,
artifact boundary and existing acceptance obligations are unchanged.

Facility references: [Python's Unix flock interface](https://docs.python.org/3/library/fcntl.html#fcntl.flock),
[Node local IPC](https://nodejs.org/api/net.html#ipc-support), and
[Vite preview API](https://vite.dev/guide/api-javascript#preview). The pinned local
Vite declarations expose `preview()` and `PreviewServer.close()`; capability does
not establish an implemented or qualified recovery protocol.

<a id="adr011-ct07binding-oracles"></a>

## CT07.binding-oracles

Original record: [ADR011 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L516-L546).

Consumed shapes: §6's engine, CT06's calculator/classifier with explicit policy, §3's
Course states, §12's Assessment evidence and ADR005 §3.3's coverage. These
deterministic **rule oracles** are specified, NOT_RUN, for `AdaptiveDecisionEngineTest`,
`NextLessonResolverTest`, `PracticeDifficultySelectorTest` and
`MasteryUpdateServiceTest` (Lessons L1–L3 map to S1–S3; S2 → S1 and S3 → S2):

| Oracle | Input → required result |
| --- | --- |
| B6-R01 | S1, S2 Mastered, S3 Unknown, nothing completed → T = {L1, L2}, two `skip` rows, `continue` L3 |
| B6-R02 | S1 Unknown, S2 Weak → no T, `remedial` L1 naming S2 and S1 |
| B6-R03 | S1 Mastered, S2 Weak → T = {L1}, no candidate, `continue` L2 |
| B6-R04 | S2 and S3 Weak with unmastered prerequisites → S2 is examined first (smaller Lesson index) |
| B6-R05 | Two unmastered prerequisites → the one whose target comes first in canonical order wins |
| B6-R06 | A prerequisite without a published Lesson is never a target; hidden Lessons never appear |
| B6-R07 | An unmapped Lesson is never tested out but can be the `continue` target |
| B6-R08 | All Lessons complete, no Weak candidate → no `continue`/`remedial` row |
| B6-R09 | Same type, target and reason as the current recommendation → no new row; any change → one row. With an advanced fixed clock the newest row is current regardless of UUID values; a run that would insert with an unadvanced clock fails with rollback; history order follows §9 exactly |
| B6-R10 | Disabled, not ready, `left` or `none` → mastery rows only; null policy → nothing |
| B6-R11 | Mapping UNKNOWN/WEAK→EASY, LEARNING→MEDIUM, MASTERED→HARD; fallback orders of §8 |
| B6-R12 | Reason strings equal §9's templates byte for byte, no IDs in text. Name order: skills named `"beta"`, `"Alpha"`, `"Zeta"`, `"Ärger"` and two named `"alpha"` order as `"Alpha"`, `"Zeta"`, `"alpha"` (smaller UUID), `"alpha"` (larger UUID), `"beta"`, `"Ärger"`, identically under any JVM default locale; a precomposed and a decomposed `"é"` are distinct names |
| B6-R13 | §15 validity: return R exactly when the enabled/published-target checks hold and the current engine draft equals R in type, target and reason. Unchanged inputs → visible. A completed continue target → null. For a sole remedial candidate, changing its Weak skill to Learning, mastering its prerequisite, or removing its only edge/target mapping makes that draft differ or disappear → null. Hidden target or disabled Course → null. No fallback to history and no writes; R14–R16 specify completion, rename and population cases |
| B6-R14 | Two-Lesson fixture only: L1 maps S1, L2 maps S2, S2 requires S1; S1 Unknown, S2 Weak, L1 completed, L2 incomplete, stored R = remedial L1. Manually complete L2: all Lessons completed, but the same remedial L1 is still selected and visible with targetCompleted=true in course guidance. Change S2 to Learning: no remedial candidate and no incomplete Lesson → no draft, null. This is R08's no-Weak-candidate condition, not an all-completed suppression rule |
| B6-R15 | Rename the selected Weak skill or prerequisite in a remedial reason → reason differs, R hidden until an execution run records the new draft. Rename an unrelated skill without changing the selected draft, or rename skills while a continue draft is unchanged → R remains visible. Equality of the selected type/target/reason, not any rename or input change by itself, decides visibility |
| B6-R16 | Same visibility predicate for both learner reads, with their approved populations: an ACTIVE published-Course row with valid R includes R and its title in Home; with invalid/no R it includes recommendation=null and targetLessonTitle=null. COMPLETED membership omits that Course row from Home, while course guidance still admits the learner and may show R14's valid review. LEFT/absent membership or hidden Course grants no course guidance and no Home row. A hidden target in an otherwise admitted ACTIVE Course yields null, not a hidden title. Owner history retains every row |

Evaluation oracles (P1/P2/P3 path divergence, routing correctness against the ≥80%
target, mastery-update correctness) belong to CT36.F in Batch 8 and must use these
rules; the routing target is an evaluation target, never a routing threshold.

<a id="adr011-ct08verification-plan"></a>

## CT08.verification-plan

Original record: [ADR011 §16 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md#L804-L844).

The following real-PostgreSQL cases are **specified, NOT_RUN**. QA04 owns atomicity in
`integration/MasteryProgressTransactionIntegrationTest.java`; QA03 owns flows in
`integration/AdaptiveLearningFlowIntegrationTest.java`; AD13/AS12/CO15 cover local
behavior with conforming doubles in `MasteryUpdateServiceTest`,
`QuizSubmittedEventListenerTest`, `AttemptServiceTest` and `LessonProgressServiceTest`.

| Case | Required observable outcome |
| --- | --- |
| B6-V01 | Manual submit in a ready Course commits result, mastery, skip progress and recommendation rows together |
| B6-V02 | Fault injected after mastery writes, inside Course participation and in recommendation insert: the failing transaction commits nothing; with no other terminal writer the Attempt remains unsubmitted; HTTP 500. The failed POST's masks roll back to the latest committed saved set. They equal POST masks M only if M was saved first and no intervening accepted writer changes that set; V12 covers another tab. An independent committed read checks result/mastery/progress/recommendation rollback |
| B6-V03 | Scheduler finalization follows the same path; a failure leaves the Attempt overdue and the next pass retries. A deterministic fault (test-scoped bean override) fails the same Attempt on two consecutive passes with nothing committed while another Course's candidate commits; after the override is removed (a simulated released fix) the next pass commits exactly one set of effects, and a manual resubmission of an active Attempt behaves the same. Answer durability: with M saved before the blocked manual submit, no other terminal writer and no accepted save changing M through finalization, expiry/fix stores M's deterministic correctness and score with `submitted_at` = `expires_at`. Without that condition, finalization grades the latest committed saved set (possibly another tab's N, V12). Mastery uses the latest-evidence tuple and routing uses current inputs; equal masks/score alone do not guarantee identical effects to an earlier manual submit. Residual exposure is observed, not prevented |
| B6-V04 | Duplicate submit and repeated finalize publish no second event and add no rows; the application context has exactly the approved `QuizSubmittedEvent` subscriber set (§4) |
| B6-V05 | Overdue older Attempt finalized after a newer submission does not regress any state |
| B6-V06 | Disabled or not-ready Course: mastery committed, no new progress or recommendation; disabled executes no readiness/coverage read. Null policy: no Adaptive rows. Where the Course row remains in the ACTIVE published population, disabling, hiding the target or completing a continue target makes guidance's currentRecommendation and Home's included recommendation/target title null. Apply R14: all Lessons complete with a still-valid remedial review remains visible in course guidance; no remedial candidate → null. On stored membership becoming COMPLETED, Home omits the Course row; ACTIVE rejoin with the same completed Lessons includes it and uses the identical validity predicate. R15's selected-name change hides R, unrelated rename leaves it visible. Reads write nothing, current titles come from Course, and owner history retains R in every case |
| B6-V07 | `left` learner finalized after leaving: mastery only |
| B6-V08 | Concurrent same-Course submissions serialize on the root; first submission versus threshold edit follows ADR005 §13.2 |
| B6-V09 | Calls to §3 methods, `readLatestSkillEvidence` or `readCoverageForExecution` without the held root, from another thread, for another Course ID than the bound marker, after the guard callback returned, or in a read-only/REPEATABLE READ transaction fail before any query or effect; a call from `start` or an answer save (no marker) fails the same way. `PracticeDifficultyProvider` outside a read-write transaction, for a non-Learner or a non-member, or with a foreign skill fails before reading mastery, and has no production caller. `readMyLatestSkillEvidence` returns only the current Learner and denies another Course, LEFT or absent membership and non-Learners; `readOwnedLatestSkillEvidence` denies non-owners and Administrators; allowlist tests find no other caller (§12) |
| B6-V10 | Diagnostic gate of §11 and init of in-scope skills only. `placementQuizId`: no diagnostic attempt → first published diagnostic Quiz; active attempt on D2 → D2 even when D1 sorts first; overdue or submitted diagnostic attempt, or an active attempt whose Quiz is now hidden → null and no offer; starting the returned Quiz never yields 409 or 404 in the same state |
| B6-V11 | Route (c): a deterministic fault injected in step 6 or 7 blocks submissions; the owner disables adaptive mode through the settings operation with the current ETag; the next submission commits result and mastery only, while a fault injected in steps 1–5 still fails after disabling |
| B6-V12 | Deterministic two-client schedule on one Attempt: A saves M and receives 200; a barrier allows B to save distinct N and receive 200 before A POSTs M. Inject an Adaptive fault: A gets 500; independent committed reads show N, unsubmitted state and no effects from A's POST. With no further writer, advance the test clock to expiry, remove the fault, finalize: correctness/score are grading(N), submittedAt=expiresAt, mastery is selected from committed evidence and skips/recommendations follow current routing. Choose M/N with different reviewed scores to detect accidental preservation of M; repeated finalize adds no effects. A second case saves N after A's rollback but before expiry, proving the conditional guarantee extends through finalization |

Client oracle B6-C01, in the existing `frontend/src/features/assessment/components/assessment.test.tsx`:
Submit captures one mask set M for the user action and sends its save, then its
POST only after 200, with that identical set. No POST follows a failed, rejected
(including 409), unknown or aborted save. A failed/rejected/unknown save or submit
reads the Attempt before another deliberate Submit is enabled; nothing is retried
automatically. Simulate another tab's accepted N between A's successful save and
failed POST: GET returns N (or another writer's terminal result), the client shows
that server state, retains any still-current local M only for explicit reconciliation,
and neither claims M was preserved nor automatically writes M over N. This client
oracle checks transport/UI behavior; V12 proves the database/event consequences.

Fixtures use `AbstractIntegrationTest`'s disposable container with Flyway; each test
owns its records, commits real transactions and cleans them FK-safely (ADR008 §5).
Faults come from test-scoped bean overrides only; no production failure hook.
Outcomes are checked through independent committed reads, and concurrency through
barriers, never sleeps. Evidence must record revision, command, environment and results.
Passing doubles never substitutes for these cases.

<a id="adr012-acceptance-oracles--specified-not_run"></a>

## Acceptance oracles — specified, NOT_RUN

Original record: [ADR012 §15 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L934-L963).

Placement follows ADR008 §5: existing `NotificationEventListenerTest`,
`DeadlineReminderSchedulerTest`, `UserManagementServiceTest`,
`AuthorizationIntegrationTest` and the owning modules' existing suites, plus the
real-PostgreSQL suite `InteractionAdminIntegrationTest` approved in §19.3 (which also
carries B7-O14–O17). B7-O18 belongs to the implementing consumer's CT17-P6 runtime-role
privilege test under the extension procedure.

| Oracle | Required result |
| --- | --- |
| B7-O01 | Derived IDs: the same request twice creates one row; `create` returns 0 the second time; two reminder runs over the same window create one reminder per learner, Assignment and deadline; two concurrent `create` calls with the same IDs supplied in opposite orders both finish without `40P01` and leave each row once (§21 post-fix check). |
| B7-O02 | A rolled-back publication, grade, submission or recommendation unit creates no notification; a forced **Interaction** listener failure leaves the producer committed and returns its normal response. The only plain `@EventListener` for any of the four events is Adaptive's `QuizSubmittedEventListener`; `ContentPublishedEvent`, `AssignmentGradedEvent` and `RecommendationCreatedEvent` have exactly one subscriber (Interaction, after commit) and `QuizSubmittedEvent` exactly the two approved subscribers (B6-V04). (Corrected, §21 R01.) |
| B7-O03 | Reminder window: deadline = now is not reminded, now + lead is; submitted, left and non-member learners get none; a changed deadline inside the window gives a second reminder; a hidden Course, or a hidden bound Lesson, gives none (also for graded notifications); a deadline passing during the run is not reminded; a graded notification is not created for a learner who left or for an Assignment hidden after grading. |
| B7-O04 | Notification reads and mark-read are owner-scoped: a foreign ID is 404 like a missing one; `read-all` changes only own rows; ordering and paging as §4.2. |
| B7-O05 | Q&A admission follows CT03 for Learner active/completed/left/absent, owning and non-owning Instructor and Administrator (403); hidden posts and replies of hidden questions never appear; a reply to a reply is 400; a mismatched Lesson is 404. |
| B7-O06 | A reply notifies the question author once, never the replier, and commits with the reply. |
| B7-O07 | Every audited action writes exactly its catalogue row(s) in the same transaction; an injected audit-insert failure rolls back the action; no-ops write nothing. |
| B7-O08 | Self role/status change and last-Administrator removal are 409; two concurrent mutual demotions leave at least one active Administrator; CT12.user r3's promotion/queued-old-set/new-admin schedule finishes without deadlock and revalidates the demoted actor; a locked user's next request is 401. |
| B7-O09 | Course and Lesson hiding by an Administrator take the Course root lock first and produce CT21's effects; a hide racing a readiness, coverage or progress writer of the same Course serializes on the root (barrier test); `published` is 400; hide of an already hidden Course audits nothing. |
| B7-O10 | Moderation: hide resolves every open report on the same target; dismiss changes only the selected report; a decided report is 409; statuses never reopen; two concurrent hides through different reports of one post, and a dismissal racing a hide, finish without deadlock (content row first, reports `ORDER BY id`). |
| B7-O11 | Metrics match hand-computed fixtures: zero joined learners give null rates; latest-attempt selection follows ADR005's tuple; diagnostics are excluded; Unknown counts joined learners without rows; left learners are excluded. |
| B7-O12 | OpenAPI shapes, 401/403/404 precedence and no-store headers for every Batch 7 operation; REST role values use the API vocabulary; frontend renders every message and post as plain text. |
| B7-O13 | With the test pool limited so that every connection is held by a producer, the producer still commits and responds (after the acquisition timeout) and the lost notification is logged; with a pool larger than the producer threads, notifications are created. |
| B7-O14 | Two listener paths of `QuizSubmittedEvent` (§21 R01), real PostgreSQL: (a) with a test-scoped fault in Adaptive's in-transaction processing, the submission returns the safe 500, no Attempt result, mastery, progress or recommendation row commits, the Attempt stays active, and Interaction's after-commit method is never invoked (no quiz-result or recommendation notification); (b) with a test-scoped fault in Interaction's method only, the submission returns 200 and the quiz result, mastery, progress and recommendations are committed (independent committed read), with the failure logged and no notification; (c) without faults, the notification exists only after the submission's commit is visible. |
| B7-O15 | Assignment admission under concurrency (§21 R02), barriers on two connections: (a) discovery returns an Assignment, the Instructor hides it and commits, then the per-candidate transaction creates no reminder; (b) the per-candidate transaction holds `lockNotificationState`, a concurrent hide, deadline edit, Lesson rebinding or submission blocks until it commits, and the reminder reflects the pre-change state; (c) a deadline edited out of the window before admission gives no reminder, one moved inside gives a reminder keyed by the new deadline; (d) a learner whose submission commits before admission gets no reminder; (e) an Assignment hidden, renamed or rebound to a hidden Lesson between the grade commit and the CT27 listener gives no notification (hidden) or the locked current title (renamed); (f) no deadlock occurs between reminders, submissions, grading and edits (ADR010 §10 lock order). |
| B7-O16 | Foreign-key lock cycle (§21 R03), real PostgreSQL with barriers: Learner A, the author of a question, has since been promoted to Administrator; transaction R inserts Learner B's reply (FK `KEY SHARE` on B) and pauses; transaction M, an Administrator locking B, takes every admin row (including A) and B with `FOR NO KEY UPDATE` and updates B's `account_status`; R then inserts the notification for A (FK `KEY SHARE` on A). Both commit within the test timeout, no `40P01` occurs, B is locked and the reply and notification exist. The same schedule with `FOR UPDATE` is the recorded counterexample and must not be the implementation. B7-O08's mutual demotions still leave an active Administrator. |
| B7-O17 | Administrator Course names (§21 R04): a hidden Course's row shows its Instructor's name from `userSummaries`; a missing account gives null; a demoted former Instructor keeps the name; `instructorDisplayNames` is never called from the Administrator list or hide path and only with published-course IDs (allowlist test); `userSummaries` receives at most the page's distinct `instructorId` values; a non-Administrator gets 403 before any lookup. |
| B7-O18 | Runtime-role ceiling (§19.2 r2), once the CT22.resume migration exists: under the runtime role a visit updates `resume_lesson_id` and `last_visited_at` together; a fault after the update rolls both back; an update of `enrollments.user_id` or `enrollments.course_id` fails with `42501`; a CT23 composition replacement that updates `quiz_questions.position` succeeds and an update of `quiz_id` or `question_id` fails with `42501`. |

<a id="adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites"></a>

## CT14-INTEGRATION-PLACEMENT-2026-11-15-r1 — Interaction/Admin and storage suites

Original record: [ADR012 §19.3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1079-L1102).

ADR008 §5 left dedicated Interaction/Admin and storage integration placements as gaps
needing a bounded structural decision; ADR010 §14 approved no MinIO test container.
Investigated: the existing integration suites under
`backend/src/test/java/com/codemastery/integration/` all extend `AbstractIntegrationTest`
(one disposable DP01-hardened PostgreSQL per JVM, Flyway, scheduler disabled), and
`testcontainers-junit-jupiter` already provides `GenericContainer`; no new dependency is
needed. Selected, exactly two new files and no other structure change:

| File | Responsibility |
| --- | --- |
| `backend/src/test/java/com/codemastery/integration/InteractionAdminIntegrationTest.java` | Real-PostgreSQL B7-O01–O03 and O06–O11: after-commit isolation and rollback silence for the four events, derived-ID idempotence, reminder window, reply notification atomicity, audit atomicity and no-op behaviour, last-Administrator concurrency, Administrator hide lock order, moderation resolution and metrics. Extends `AbstractIntegrationTest`; uses barriers, independent committed reads and committed FK-safe cleanup per ADR008 §5. |
| `backend/src/test/java/com/codemastery/integration/FileStorageIntegrationTest.java` | Real MinIO plus PostgreSQL B5-O05 (a)–(f), B5-O10 and B5-O14. Starts a `GenericContainer` from the **same pinned MinIO image digest** used by `infrastructure/docker-compose.yml`, with ephemeral credentials and bucket, never shared or production storage; extends `AbstractIntegrationTest`. |

Authorization matrices stay in `AuthorizationIntegrationTest` (B7-O04/O05/O12) and
unit rules in the existing Interaction/Admin unit tests; nothing is duplicated.
Alternatives rejected: one suite per module (every Batch 7 case crosses modules and
would duplicate fixtures); folding the cases into `AdaptiveLearningFlowIntegrationTest`
(misleading scope); a MinIO Testcontainers module (new dependency without benefit).
The structure record in `docs/repository-structure.md` is updated additively. Image
admission of MinIO for production is unaffected; the test container is not a release
artifact.

<a id="adr013-authority-stacking-and-provenance"></a>

## Authority, stacking and provenance

Original record: [ADR013 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L3-L40).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED** (one checkpoint first
**DELEGATED_PARTIALLY_APPROVED**, completed by r2 in §16.1), 15 November 2026 (Asia/Ho_Chi_Minh), under the
same explicit Project Leader instruction as [ADR012](interaction-and-administration.md):
**“CodeMastery — Final Contract Approval Campaign: Batch 7, Batch 8 & Remaining
Technical Contracts”**. Claude Code technically approves the eligible Batch 8
checkpoints and records the final reconciliation of all 100 roadmap checkpoints and
of residual contract obligations. This is not personal Leader approval, module-owner
review or a GitHub approving review. Merge, deployment, spending, credential access,
residual-risk acceptance and amendment of effective Leader-reserved contracts are
excluded. ADR012 §1's implementation-start confirmation applies to the Batch 8
consumers once their start prerequisites (§13) are satisfied.

**Stacked on ADR012.** Starting `origin/main` is
**30f9a6c16443a4a0ad5eee93075df29d69adfc3b**; this record is prepared on the open
Batch 7 branch (PR #244, `docs/batch-07-contract-approvals`). That stacking is the
**only** Batch 7 dependency: two of the learner E2E cases selected in §7 exercise
ADR012's graded-assignment notification and lesson Q&A contracts, and §11's release
allocation refers to them. Until PR #244 is integrated, those two cases are not
start-ready and this record must not be integrated before ADR012. Every other
decision here depends only on contracts already effective on `main`.

Planning sources: `run-20261108-135024/BATCH-08.md`, corrected by
`verification-20261108-151823/APPROVAL-ROADMAP.md` and `registers/revised-plan.json`
(via `local_ids`). Historical CR groups are not Batch 8. Verified membership:
**CP-091–CP-100, ten checkpoints, five Issues**; nothing is rebucketed. Leader
register: **LD-12(d)** (adopt the merged PR #209 learner E2E cases) is decided in
§7; **D-17** and **D-19** are these checkpoints and are decided here within the
delegation, except the items in §14. LD-05 was resolved by ADR009 r2. Additional
sources: requirements §§5–6, 8.4, 10.7; architecture §6, US-01–US-09; ADR002
CT15.I-data, CT15-SD r3, CT20.I and CT36.I-results; ADR005 §§6/13.4; ADR008
§§3–7; ADR009 §§9–11; ADR011 §§7–11/15–16; `sample-data/README.md`; the merged
`e2e/` suite, configuration and fixtures; the empty `adaptive-flow.spec.ts`, seed
files 03–05 and scenario JSON placeholders; open PRs #240/#241 (FE24/SH07
implementation, not inspected for approval). Known AI use: Claude Code (Anthropic)
authored this record; no AI runtime is added.

<a id="adr013-inventory-dependency-order-and-dispositions"></a>

## Inventory, dependency order and dispositions

Original record: [ADR013 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L41-L68).

| CP | Checkpoint / Issue | Revision | Disposition | Section |
| --- | --- | --- | --- | --- |
| CP-091 | CT15.F-admin-account / [#28](https://github.com/chi-thanh-nguyen/codemastery/issues/28) | `CT15-F-ADMIN-ACCOUNT-2026-11-15-r1` | DELEGATED_APPROVED | §3 |
| CP-092 | CT36.F-scenarios / [#26](https://github.com/chi-thanh-nguyen/codemastery/issues/26) | `CT36-F-SCENARIOS-2026-11-15-r1` | DELEGATED_APPROVED | §5 |
| CP-093 | CT15.F-assessment / #28 | `CT15-F-ASSESSMENT-2026-11-15-r2` (r1 → r2, §19) | DELEGATED_APPROVED | §§4.3, 19.6 |
| CP-094 | CT36.F-measures / #26 | `CT36-F-MEASURES-2026-11-15-r1` | DELEGATED_APPROVED | §6 |
| CP-095 | CT15.F-adaptive / #28 | `CT15-F-ADAPTIVE-2026-11-15-r1`, completed by `CT15-F-ADAPTIVE-2026-11-15-r2` | r1 DELEGATED_PARTIALLY_APPROVED (policy values pending); **r2 DELEGATED_APPROVED** under the second instruction (§16.1) | §§4.2, 16.1 |
| CP-096 | CT19.cases / [#140](https://github.com/chi-thanh-nguyen/codemastery/issues/140) | `CT19-CASES-2026-11-15-r2` (r1 → r2, §18) | DELEGATED_APPROVED | §§7.1, 18 |
| CP-097 | CT19.fixtures / #140 | `CT19-FIXTURES-2026-11-15-r2` (r1 → r2, §18) | DELEGATED_APPROVED | §§7.2–7.3, 18 |
| CP-098 | CT35.cases / [#151](https://github.com/chi-thanh-nguyen/codemastery/issues/151) | `CT35-CASES-2026-11-15-r2` (r1 → r2, §19) | DELEGATED_APPROVED | §§8.1, 19.7 |
| CP-099 | CT35.fixtures / #151 | `CT35-FIXTURES-2026-11-15-r2` (r1 → r2, §19) | DELEGATED_APPROVED | §§8.2, 19.7 |
| CP-100 | CT20.F / [#17](https://github.com/chi-thanh-nguyen/codemastery/issues/17) | `CT20-F-2026-11-15-r2` (r1 → r2, §19) | DELEGATED_APPROVED | §§11, 19.7 |

The revised plan has **25 relationships** into Batch 8 (15 HARD, 10 CONDITIONAL).
HARD sources outside the batch are effective on `main`: CP-006 CT06.production,
CP-009 CT06.enablement (ADR005), CP-050 CT24.decision and CP-051 CT07.routing
(ADR011), CP-030 CT34.fixtures r2 (ADR008) and CP-033 CT17.F-runtime r2 (ADR009).
Conditional edges: CP-019 CT23.questions → CP-093 and CP-008 CT05.mapping → CP-095
apply (the dataset obeys their validity rules); CP-011 → CP-096 and CP-026 → CP-096
apply (L-N1 and L-N2 exercise progress and quiz results); CP-057 → CP-098 applies
(the adaptive case exercises quiz-driven mastery); CP-041 → CP-093 does **not**
apply (no submission or grade rows are seeded); CP-095 → CP-099 does **not** apply
(E2E data are built per run, §8.2, not loaded from SD03); the three VERIFY-C1 edges
from GOV.HC-U20 (CP-091, CP-093, CP-095) no longer apply because LD-01 ruled
CT15-SD r3 effective (ADR004).

<a id="adr013-ct15f-admin-account--trial-accounts-per-role"></a>

## CT15.F-admin-account — trial accounts per role

Original record: [ADR013 §3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L69-L99).

Requirement §8.4 asks for trial accounts for each role; §10.7 for credentials in a
secure location. Selected:

- **Dataset accounts.** `final-v1` **reuses** the existing `interim-v1` rows
  `user/instructor` (`1eacfb14-…`, `instructor@example.test`) and `user/learner`
  (`6ae6a0b2-…`, `learner@example.test`) unchanged, because V001's unique email and the
  SD01 conflict rule forbid a second row with the same email. It adds only new UUIDv5
  accounts: `user/admin` → `admin@example.test`, “Administrator Demo”, `admin`, and the
  three profile learners of §4.2. All `active`, all in existing `01-users.sql` (SD01
  extension), loaded with the same insert-only, no-overwrite, attested-target rules
  as `interim-v1`. *(Corrected 15 November 2026, F8-01.)*
- **Passwords.** Never committed. A distinct password per account is chosen at load
  time; its BCrypt `$2b$` cost-14 hash is produced by the documented Step 3 procedure
  (15 characters to 72 UTF-8 bytes) and passed through environment variables, never
  argv, files, logs or `VITE_*` inputs. The seed rejects a missing or malformed hash.
- **Deployed trial accounts.** On the deployment target the operator loads the same
  accounts only after the Leader authorizes demonstration seeding there (this record
  does not; the [execution limit](#adr013-demonstration-seeding-limitation) below also
  applies), generates fresh high-entropy passwords on a trusted machine and hands
  them to the lecturer only through a Leader-controlled secure location. Credentials
  never enter the repository, Issues, PRs, CI logs, reports or screenshots.
- **Administrator provisioning.** The first Administrator exists only through
  seeding; there is no admin self-registration. Further Administrators are created only
  by an active Administrator through ADR012 CT12.user (audited). CT34's direct role
  promotion stays limited to the disposable E2E database. *(Corrected, F8-04.)*

<a id="adr013-demonstration-seeding-limitation"></a>

**Deployment-target execution limit.** The conditional deployment-target intention
in original ADR013 §§3/4.1 does not supersede the
[T1 disposable-target guard](#adr002-t1--ct15target-guard-trusted-disposable-target-verification)
or define another loader. The existing SQL requires the cluster-bound
`disposable:<system identifier>` attestation; T1 forbids setting it on a shared,
staging or production database. Leader permission to seed a non-disposable target
alone cannot make that load executable. Such a load remains blocked pending a
separately authorized compatible procedure; do not bypass T1 or describe it as an
available deployment step. Credential custody and demonstration-seeding permission
remain separate Leader/operator gates. *(Consolidation clarification, not an ADR013
decision: derived from the unchanged T1 guard and seed SQL; it grants no approval.)*
The bounded [academic demonstration transfer exception](#ct15-demo-transfer)
(5 December 2026) adds a separately gated portable-package import procedure; it
leaves this limit, T1 and the seed SQL unchanged.

Excluded: actual credential values, their custody and rotation/lock after grading
(operator and Leader actions), production seeding authorization and any new loader
or script.

<a id="adr013-final-datasets"></a>

## Final datasets

Original record: [ADR013 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L100-L189).

<a id="adr013-41-common-rules"></a>

### Common rules

Dataset key `final-v1`. Every ID is a UUIDv5 in the standard URL namespace for
`https://codemastery.test/final-v1/<logical-key>`, like `interim-v1`. Seeds are
insert-only and idempotent for identical rows, stop on any conflicting row, run only
against an attested disposable or Leader-authorized target (the existing SQL executes
only against an attested disposable target; see the
[execution limit](#adr013-demonstration-seeding-limitation)), contain no credential,
mastery, attempt, progress or recommendation row, and keep demo data out of Flyway
migrations. Content is original English text written by the team; the only external
file is the already-licensed `sample-data/materials/sample-slides.pdf`. Values that
are load-time inputs are named below; nothing else varies.
The original Leader-authorized-target option is subject to the
[deployment-target execution limit](#adr013-demonstration-seeding-limitation);
permission alone supplies no non-disposable loading procedure.

<a id="adr013-42-ct15f-adaptive-sd03--partially-approved"></a>

### CT15.F-adaptive (SD03) — partially approved

**Course.** `course/python` “Python Fundamentals”, published, owned by the reused
`interim-v1` `user/instructor`, in existing `02-course-python-fundamentals.sql` alongside the
unchanged `interim-v1` rows. Six Chapters and twenty Lessons in canonical order
L01–L20, all published, each with one published text material; L01 also gets the
PDF file material, provisioned through the CT09 upload operation after loading (no
direct object-store write). No external video URL is selected.

**Skills and graph** (existing `03-skill-graph-and-lesson-mapping.sql`). Edge
`s → p` means p is a direct prerequisite of s. Every Lesson Lk maps exactly skill Sk.

| Chapter | Lesson / skill | Prerequisites |
| --- | --- | --- |
| 1 Basics | S01 Program Output | — |
| | S02 Variables and Assignment | S01 |
| | S03 Numbers and Arithmetic | S02 |
| | S04 Strings | S02 |
| | S05 Input and Type Conversion | S03, S04 |
| 2 Decisions | S06 Booleans and Comparisons | S03 |
| | S07 Conditionals | S06 |
| 3 Loops | S08 While Loops | S07 |
| | S09 For Loops | S07 |
| | S10 Loop Control | S08, S09 |
| 4 Collections | S11 Lists | S09 |
| | S12 List Iteration Patterns | S09, S11 |
| | S13 Tuples and Sets | S11 |
| | S14 Dictionaries | S11 |
| 5 Functions | S15 Functions | S07 |
| | S16 Parameters and Return Values | S15 |
| | S17 Variable Scope | S16 |
| 6 Text, errors and files | S18 String Methods and Formatting | S04, S09 |
| | S19 Exceptions | S15 |
| | S20 File Input and Output | S09, S19 |

Twenty skills and twenty-four edges, all pointing to an earlier skill, so the graph is
acyclic by construction (ADR005 CT05 validity). Skill names are unique and stored
verbatim; they appear in reasons (CT07.reasons).

**Profiles** (existing `05-learner-profiles.sql`): `user/p1` `p1@example.test`
“Profile P1 Strong Foundation”, `user/p2` “Profile P2 Loops Gap”, `user/p3`
“Profile P3 Complete Beginner”, each with an `active` Enrollment in `course/python`
and nothing else. Their mastery, progress and recommendations are produced only by
taking the quizzes through the application (UI or REST) according to §5's scripts.

**Adaptive settings.** `adaptive_enabled = true` with a policy supplied as three
load-time inputs validated against ADR005 §6.2 (`weak`, `mastered`,
`minimumQuestionsPerSkill`). The seed carries **no** numeric value. The concrete
demonstration values are `PENDING_LEADER_APPROVAL` (§14.1); until approved, SD03 may
be authored and tested with explicitly named test values, but the demonstration
course must not be loaded with invented values. *(Resolved by r2, §16.1: `weak 1/2`,
`mastered 4/5`, `minimumQuestionsPerSkill 6`, still supplied as load-time inputs.)*

<a id="adr013-43-ct15f-assessment-sd04"></a>

### CT15.F-assessment (SD04)

Existing `04-questions-quizzes-assignments.sql`, CT23 validity rules unchanged:

- **Questions:** six per skill (two `easy`, two `medium`, two `hard`), 120 in total,
  each tagged with exactly one Course skill and one difficulty; kinds mixed among
  `single_choice`, `multiple_choice` and `true_false`; English, original, with
  unambiguous answer keys reviewed by Assessment and Adaptive owners.
- **Quizzes (published):** `quiz/placement` (`diagnostic`): the first `easy` and
  first `medium` question of S01–S10 (20 questions) — CT25 scope is therefore
  S01–S10; `quiz/practice/Sk` (`practice`), one per skill with all six of its
  questions (20 quizzes); `quiz/final-test` (`test`): the first `hard` question of
  every skill (20 questions). Time limits are content values chosen by the SD04
  author and reviewed in the SD04 PR; they have no policy meaning.
- **Assignments (published):** `assignment/loops` bound to L10 and
  `assignment/files` bound to L20, PDF or ZIP submissions (CT09). Their deadlines are
  two load-time inputs that must be in the future at load; no submission or grade row
  is seeded.

*r2 (§19.6) adds sixty per-difficulty practice Quizzes; the bank and the rules above are unchanged.*

Readiness: with six questions per skill, the Course is adaptive-ready for any
approved `minimumQuestionsPerSkill` ≤ 6.

<a id="adr013-ct36f-scenarios"></a>

## CT36.F-scenarios

Original record: [ADR013 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L190-L247).

**Baseline.** The fixed linear path of the same Course: L01–L20 in canonical order,
no test-out and no remedial step (path length 20).

**Policy independence.** Scripts use only all-correct (rate 1) and all-incorrect
(rate 0) answers for a skill. Because every valid policy has `0 < weak < mastered ≤ 1`
(ADR005 §6.2), rate 1 is always `Mastered` and rate 0 always `Weak`, so the expected
states and routes below hold for any valid thresholds, provided
`minimumQuestionsPerSkill ≤ 6` so that the Course is ready (ADR005 §7.2 item 4).
Unassessed skills stay Unknown. *(Qualifier added, F8-05.)*

| Profile | Script (placement quiz, CT25) | Expected after processing (ADR011 §7) |
| --- | --- | --- |
| P1 strong foundation | All 20 answers correct | S01–S10 Mastered; `skip` L01–L10; `continue` L11 (“Continue with the next lesson in the course order.”) |
| P2 Loops gap | S01–S07 correct; S08–S10 incorrect | S01–S07 Mastered, S08–S10 Weak; `skip` L01–L07; `remedial` L08 with reason `Review this lesson first: your skill "Loop Control" is Weak and its prerequisite "While Loops" is not yet Mastered.` |
| P3 complete beginner | All 20 answers incorrect | S01–S10 Weak; no `skip`; `remedial` L01 with reason `Review this lesson first: your skill "Variables and Assignment" is Weak and its prerequisite "Program Output" is not yet Mastered.` |

Derivation for P2: Weak skills in Lesson order are S08, S09, S10; S08 and S09 have
only the Mastered prerequisite S07 (no candidate); S10's candidates S08 and S09 have
targets L08 and L09, so L08 wins by target index. P1 and P2 therefore receive
different next recommendations (US-06), and all three Mastery Maps differ (US-07).

**Prerequisite-gap scenarios G01–G24.** One per graph edge `s → p`, numbered in the
§4.2 table order (skill, then prerequisite as listed: G01 S02 → S01, G02 S03 → S02, …,
G10 S10 → S08, G14 S12 → S11, G24 S20 → S19). In each, every skill is
Mastered except s and p, which are Weak. Expected: `remedial` to L(p) (p comes first
in Lesson order but has no unmastered prerequisite; s's only candidate is p, whose
Lesson is incomplete because it was not tested out). The reason names s and p.

**Discriminating variants G′01–G′24 and P2-R** *(added, F8-07)*. In G01–G24 and in
P2/P3 the remedial target is also the first incomplete Lesson of Λ′, so a plain
`continue` would name the same Lesson and these cases alone cannot tell remedial
routing from linear progression. Each G′ case repeats its G case after L(p) was
completed manually: expected `remedial` to the completed review Lesson L(p), while
`continue` would name L(s) (re-derived for all 24). P2-R repeats P2 after L08 was
completed manually: expected `remedial` L08 (review) while `continue` would name L09.

**Mastery-update cases M01–M11** (ADR005 §13.4 handoff): M01 all-correct → Mastered;
M02 all-incorrect → Weak; M03 one-question attempt correct → Mastered; M04
one-question attempt incorrect → Weak; M05 alternation Mastered → Weak → Mastered
follows the latest attempt; M06 an older 6/6 result replaced by a newer 0/1 → Weak;
M07 a skill not assessed by an attempt keeps its state; M08 the placement quiz
initializes only S01–S10; M09 (policy-dependent) the smallest k with
`weak ≤ k/6 < mastered` on a six-question attempt gives Learning, reported N/A when
no such k exists; M10 adding questions to the bank without a new attempt changes no
state; M11 (ADR005 §13.4 equal-time ordering) two attempts with equal `submitted_at`
under a fixed clock are ordered by (`started_at`, `quiz_id`, `attempt_number`) and the
later tuple decides the state. *(M11 added, F8-06.)*

**Oracle rule.** Expected outcomes are derived by hand and by an independent
re-implementation of ADR011 §7 from this dataset, reviewed by the Adaptive owner, who must not be the oracle's author (CT36.I-results
rule; another reviewer otherwise), **before** the system is run, and stored in the existing scenario files
`backend/src/test/resources/adaptive-scenarios/p1-strong-foundation.json`,
`p2-loops-gap.json` and `p3-complete-beginner.json` (with G and M cases in the
existing evaluation test). Outputs never redefine an expectation. The ≥80% routing
target (§6) is an evaluation target, never a mastery threshold.

<a id="adr013-ct36f-measures"></a>

## CT36.F-measures

Original record: [ADR013 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L248-L264).

All measures run against an exact commit on a disposable PostgreSQL instance with
`final-v1` and the recorded policy values.

| Measure | Procedure | Reporting |
| --- | --- | --- |
| Path divergence | Per profile after its script, against the baseline (architecture §6: Lessons skipped or inserted): skipped = number of `skip` rows; inserted = number of `remedial` recommendations whose target differs from the first incomplete Lesson of Λ′ (the step a linear continuation would take); divergence = skipped + inserted. Expected P1 10 (10 + 0), P2 7 (7 + 0), P3 0 (0 + 0); P2-R adds one inserted review. *(Redefined, F8-07.)* | Table per profile with rows and reasons; recommendation rows reported separately |
| Routing correctness | G01–G24 and G′01–G′24 at rule level (`AdaptiveDecisionEngine.decide` with the scenario's states) **and** at integrated level for P2, P3, P2-R, G10/G14/G24 and G′10/G′14/G′24 (edges S10 → S08, S12 → S11, S20 → S19) by real quiz submissions. Correct = current recommendation is `remedial` to the expected Lesson; the G′ and P2-R results are reported separately because only they discriminate remedial routing from linear progression. | Percentage per level with numerator/denominator; target ≥ 80% (architecture), reported, not assumed |
| Mastery-update correctness | M01–M11 by real submissions through the quiz-to-mastery unit (ADR011 B6-V cases may be reused). | Passed / applicable cases; N/A cases listed |
| Learning gain | Simulated only: after the placement, P2 takes `quiz/practice/S10` with a scripted all-incorrect set (pre-score), completes L08 and L10, then takes the same quiz again with a scripted all-correct set (post-score); gain = post − pre. Because both answer sets are scripted, the result only demonstrates that the measurement pipeline works; no baseline comparison is made (it would be circular) and it is **not** evidence of learning. *(Redefined, F8-08.)* | Pre, post and difference with the explicit limitation |

Every report records the commit SHA, dataset key, policy values, command, date,
pass/fail/N/A per case and any deviation; failures are reported, not hidden or
re-baselined. A pilot with real students is **not selected**: it would process real
personal learning data and needs consent and a Leader decision (§14.2).

<a id="adr013-ct19--learner-e2e-suite-f20"></a>

## CT19 — learner E2E suite (F20)

Original record: [ADR013 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L265-L361).

<a id="adr013-71-ct19cases-ld-12d-adopt-the-merged-learner-cases"></a>

### CT19.cases (LD-12(d): adopt the merged learner cases)

The fourteen tests of the merged `e2e/tests/learner-flow.spec.ts` (PR #209, adopted
as runner infrastructure by ADR008) are **adopted as selected cases** without
retroactively accepting their historical results:

| Case | Existing group | Story |
| --- | --- | --- |
| L-A1 | catalogue and course detail (anonymous), 3 tests | US-02 |
| L-A2 | public landing and Learner start, 3 tests | US-02, CT16 |
| L-A3 | accounts and sessions, 5 tests | US-01 |
| L-A4 | membership, 2 tests | US-02 |
| L-A5 | REST contract smoke, 1 test | US-01/02 validation |

New cases to implement in the same file (FE25):

| Case | Journey | Story / contracts |
| --- | --- | --- |
| L-N1 | Enrolled learner opens a Lesson, marks it complete, sees the progress percentage change; Resume opens the last visited Lesson | US-04; CT22.progress/resume |
| L-N2 | Learner starts a timed quiz, answers, submits, sees per-question correctness and the attempt in history | US-05; CT04 |
| L-N3 | Learner submits a PDF before the deadline; the run's Instructor grades it through REST; the learner sees grade, feedback and a notification | US-08/US-13; CT09, CT10, CT27 (**ADR012**) |
| L-N4 | Learner asks a question on a Lesson; the Instructor replies through REST; the learner sees the reply and a notification; the learner reports a post and gets a receipt | US-09; CT30, CT11 (**ADR012**) |

Password recovery is excluded (CT02 is verified by its own suites; no mailbox in
E2E). Each **new** case states its story in its title; the adopted tests keep their
titles, and only the L-A1, L-A4 and L-A5 count assertions change as §7.2 states (L-A5 added by r2, §18 R06). L-N3 also downloads the submitted file through the Instructor's REST operation and compares its bytes with the generated PDF, so it proves a real storage round trip (§7.3). L-N3/L-N4 become start-ready only
after ADR012 is integrated.

<a id="adr013-72-ct19fixtures"></a>

### CT19.fixtures

Reuse CT34.fixtures r2 unchanged except for the additive storage component of §7.3 (r2): one disposable stack per run, the catalogue fixture
for L-A1, per-test synthetic accounts through the existing `auth-fixture.ts` helpers,
and the run's synthetic Instructor (`E2E_USERNAME`/`E2E_PASSWORD`). Course content
for L-N1–L-N4 is created per test through the approved Instructor REST operations
(CT05 skills, CT21, CT23, CT10, and CT30/CT11 reads for L-N4) as **isolated records**:
each journey Course title starts with `~E2E Journey ` plus the test ID, so in the
catalogue's title order (`COLLATE "C"`) every journey Course sorts after every
catalogue-fixture title. Journey Courses must be published for enrolment and therefore
appear in the one shared public catalogue of the run, so the adopted L-A1 and L-A4
assertions become fixture-relative: page 1 shows exactly the first twenty fixture
Courses, the hidden fixture Course never appears, the total is at least the fixture's
21 and page 2 starts with the remaining fixture Course. No shared fixture row is
mutated (ADR008 §4).

**Catalogue-dependent assertions (r2, §18 R06).** Every adopted assertion that
depends on the shared public catalogue is fixture-relative, so a correct application
passes in any execution order and with any number of concurrently published journey
Courses:

| Test | Exact assertions kept | Assertions that become fixture-relative |
| --- | --- | --- |
| L-A1 catalogue | page 1 lists exactly 20 items, all fixture Courses, in fixture title order; the hidden fixture Course never appears; `foundations` search returns exactly the primary fixture Course (`1 course`); `Prerequisites described` lists exactly the primary fixture Course; page 2's first item is the 100-character fixture title | each page's course count and range use that page's response total N; page 1's N ≥ 21; page 2's N must be at least page 1's N and page 2 has at least one item |
| L-A4 membership | own memberships of the test's fresh account | page-1 fixture assumptions as L-A1 |
| L-A5 REST smoke | far page `page=107374183&size=20`: `content` is `[]`, `page` is `107374183`, `size` is `20`; hidden fixture 404; validation statuses | `totalElements ≥ 21` and `totalPages = ceil(totalElements / 20)` from the **same** response (one snapshot); never a fixed 21/2 |

**Scoped Leader amendment — 3 December 2026, PR #338.** The Project Leader
expressly approved the L-A1 wording: each page's course count and range use that
page's response total N; page 2's N must be at least page 1's N. This supersedes
only the cross-request “same N” assertion, reconciling PR #266's D-02 with the
existing parallel-publication fixture. Exact order, identities, search/filter
and hidden-resource assertions, fixture isolation, the five browser projects and
all other CT19/CT34 obligations remain unchanged. It grants no independent QA
acceptance, release or deployment authority.

These hold only if journey Courses cannot match the fixture's search and filter
cases, so every Course created by CT19 or CT35 **must** have a title starting with
`~E2E Journey `, a description and title that do not contain `foundations` in any
letter case, and **no** prerequisite description (null). Adaptive-flow and later
suites follow the same rule. No assertion may depend on the exact number or order of
journey Courses. *(Corrected, F8-02: the earlier claim that parallel workers share
no mutable data was false.)* The PDF is generated in the test (bytes starting with `%PDF-`);
deadlines are explicit case values relative to the test clock. No shared demo seed,
direct SQL (other than CT34's existing catalogue load and role promotion), new
fixture file or cleanup step is used; the disposable database is discarded with the
stack.

<a id="adr013-73-ct19-storage-fixture-r2-18-e01"></a>

### CT19 storage fixture (r2, §18 E01)

ADR008 §4 states that storage-backed cases need CT09's real isolated configuration and
that CT34's dummy storage values prove no MinIO integration; the current
`local-stack.ts` passes only generated `STORAGE_ACCESS_KEY`/`STORAGE_SECRET_KEY` and
starts no object store, so L-N3 had no storage. This bounded supplement to
CT34.fixtures r2 (ADR008 §§4, 10) adds one per-run object store; it changes none of
CT34's runner, readiness, labelling, inventory, recovery or ownership rules and is
implemented in the existing `e2e/fixtures/local-stack.ts` (FE25 with the FE24 owner's
review; no new file, script, dependency or top-level structure):

| Aspect | Rule |
| --- | --- |
| Images | Exactly the digests pinned in `infrastructure/docker-compose.yml` for `minio` and `minio-init` (the same approved local-development builds; no tag-only reference, no other image). Test use is not a release admission |
| Identity and isolation | Containers `<runId>-minio` and `<runId>-minio-init` on the run's private network with the run labels, so normal teardown, `stack:down`, the r2 inventory and recovery own and remove them exactly like the run's PostgreSQL. No host port is published; only the backend reaches `http://minio:9000` over that network, so concurrent runs cannot collide |
| Credentials | Per run: a generated MinIO root user and password and the existing generated application `STORAGE_ACCESS_KEY`/`STORAGE_SECRET_KEY`, which must differ from the root user (the initializer rejects equality). Passed only through the environment or stdin, never argv or files; added to the redaction list of backend log capture |
| Bucket and region | Explicit E2E case values `STORAGE_BUCKET=codemastery-e2e`, `STORAGE_REGION=us-east-1`, `STORAGE_PATH_STYLE_ACCESS=true`; not production values |
| Provisioning | The `minio-init` container runs the Compose `minio-init` command unchanged, obtained from `infrastructure/docker-compose.yml` at run time (for example through `docker compose config` with the generated inputs), never a divergent copy: identity-separation and input checks, bucket creation and the bucket-scoped Get/Put/Delete/List/Location policy for the application identity (CT09.config). The backend never uses root credentials |
| Readiness | The initializer's own `mc ready` wait (its existing 120 s limit) establishes MinIO readiness; setup waits for the initializer to exit 0, bounded by CT34's existing 180 s backend limit, and a non-zero exit or timeout aborts setup with redacted evidence (ADR008 §4). The backend starts only after that, and its readiness rule is unchanged |
| Backend inputs | The existing CT09.config names: `STORAGE_ENDPOINT=http://minio:9000`, the bucket, region, path-style and application keys above, and an explicit `MAX_UPLOAD_SIZE=1MB` case value (the in-test PDF is far smaller); no `VITE_*` input |
| Cleanup | `docker rm -f -v` of both containers removes MinIO's anonymous data volume with the run, on success, failure or interruption, through the existing teardown and recovery paths; leftovers are reported, never reused |
| Case use | Only L-N3 uploads and downloads (learner `PUT` multipart PDF, Instructor `GET` file, byte comparison); other cases ignore storage. External mode (`E2E_BASE_URL`) skips L-N3 unless that environment is an authorized disposable one with its own storage record |

Verification (QA08, specified, NOT_RUN): two concurrent runs each reach their own
object store and bucket; a stopped MinIO or failed initializer aborts setup before
tests; teardown and interrupted-run recovery leave no MinIO container or volume of
either run; a backend log tail contains no generated storage secret.

<a id="adr013-ct35--adaptive-e2e-suite-f21"></a>

## CT35 — adaptive E2E suite (F21)

Original record: [ADR013 §8 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L362-L399).

<a id="adr013-81-ct35cases"></a>

### CT35.cases

In existing `e2e/tests/adaptive-flow.spec.ts`, on a small Course mirroring the SD03
loops sub-graph: K1 Conditionals; K2 While Loops → K1; K3 For Loops → K1; K4 Loop
Control → K2, K3; K5 Lists → K3; Lessons E1–E5 map K1–K5 one to one; the placement
quiz has two questions for each of K1–K4.

| Case | Journey | Expected (policy-independent, ADR011 §7) |
| --- | --- | --- |
| A-1 contrasting profiles | Learner A answers the placement quiz all correct; Learner B answers K1 correctly and K2–K4 incorrectly | A: E1–E4 tested out and labelled Mastered, guidance `continue` E5. B: E1 tested out, guidance `remedial` E2 with reason `Review this lesson first: your skill "Loop Control" is Weak and its prerequisite "While Loops" is not yet Mastered.` Mastery Maps differ (US-03, US-04, US-06, US-07). |
| A-2 no hard block | Learner B opens E5 | A prerequisite warning names "For Loops" and the Lesson opens (US-06). |
| A-3 skipped placement | Learner C skips the placement offer | No mastery row is written and the default path starts at E1 (US-03, CT25.skip). |
| A-4 practice difficulty (r2, §19.7) | Learners A and B open E2; Learner B opens E5; Learner D answers one K1 placement question correctly and one incorrectly, then opens E1 | A: Hard practice for "While Loops" (Mastered); B: Easy practice for "While Loops" (Weak) and Easy for "Lists" on E5 (not yet assessed); D: K1 Learning, target Medium, no Medium Quiz, so Easy with `fallback = true`. Each with §19.4's reason, no access blocked (architecture §§4.7, 6). |

At least two contrasting profiles (A and B) are selected, satisfying the CT35
criterion. Quiz-driven mastery runs through the real submission unit (CP-057).

<a id="adr013-82-ct35fixtures"></a>

### CT35.fixtures

Per run and per test, inside CT34's disposable stack: the run's Instructor builds the
Course, skills, edges, mappings, questions, placement quiz and adaptive settings
through approved REST operations, then enables adaptive mode; learners register
through the API. Each of K1–K5 has exactly two bank questions (the placement uses those
of K1–K4), so readiness holds for a test policy with `minimumQuestionsPerSkill ≤ 2`; the
thresholds are an explicitly named test value and any valid thresholds give the same
results. Course titles follow §7.2's `~E2E Journey ` rule. *(Corrected, F8-03.)* SD03 is not loaded in E2E, and no profile data are shared between
tests or runs.

*r2 (§19.7):* of each skill's two bank questions, one is `easy` and one is `hard`, and
the Course also has two published `practice` Quizzes per skill, `E2E practice Kn easy`
(the easy question) and `E2E practice Kn hard` (the hard question), so there is no
Medium Quiz and A-4 exercises the fallback. The test policy is fixed to the explicit
test values `weak 1/2`, `mastered 4/5`, `minimumQuestionsPerSkill 2`; A-1–A-3 stay
policy-independent, and A-4's Learner D depends on `weak ≤ 1/2 < mastered`, which these
values satisfy.

<a id="adr013-responsibilities-unlocked"></a>

## Responsibilities unlocked

Original record: [ADR013 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L400-L407).

After ADR012 and this record are integrated and reviewed: SD01 (admin account
extension), SD03, SD04, QA05 (evaluation execution and report), FE25 (L-N3/L-N4 also
consume ADR012),
FE26, QA08 (execution and evidence), DO03 (Final report allocation). Each still needs
its implementation, execution and the reviews in §13.

<a id="adr013-verification-data-obligations"></a>

## Verification data obligations

Original record: [ADR013 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L408-L415).

`AdaptiveProfileScenarioTest` (existing) holds the rule-level P, G and M cases; the
existing `AdaptiveLearningFlowIntegrationTest` holds the integrated P1–P3, G10/G14/G24
and M cases on real PostgreSQL; `ScenarioLoader`, `CourseFixtures` and
`SkillGraphFixtures` (existing) build the `final-v1` graph for tests. The Leader's
5 December 2026 [PR #351](https://github.com/chi-thanh-nguyen/codemastery/pull/351)
focused QA05 review/remediation instruction explicitly authorizes this
bounded placement: retain P2-R, G′10/G′14/G′24, simulated learning gain and their
seed-lifecycle regressions in `AdaptiveLearningFlowIntegrationTest`, alongside
P1–P3, G10/G14/G24 and M01–M11. This reconciles QA05's historical five-file scope
for these cases only; mandatory real-PostgreSQL execution and substantive CT36
oracles/measures are unchanged. No new file, dependency, acceptance or execution
result is claimed by this placement decision.

<a id="adr013-ct20f--final-coverage-allocation-u33u34"></a>

## CT20.F — Final coverage allocation (U33/U34)

Original record: [ADR013 §11 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L416-L434).

| Final obligation | Evidence that represents it | Release-blocking? |
| --- | --- | --- |
| Core functions (requirements §4) | Backend unit and real-PostgreSQL integration suites at ADR008 §5 placements; CT14 F1 authorization regression; OpenAPI conformance of implemented operations | Yes, for implemented operations |
| Security (requirements §6) | `AuthorizationIntegrationTest`, password hashing and token tests, secret scans, DP01/ADR003 admission evidence | Yes, plus the Leader decisions in §14 |
| **E2E, main flow (U33)** | CT19 L-A3, L-A4, L-N1 and L-N2 pass on `chromium-desktop` **and** `chromium-mobile` | **Yes** |
| **Adaptive E2E (U34)** | CT35 A-1 and A-4 (r2, §19.7) pass on `chromium-desktop` | **Yes** (advanced component in the main flow) |
| Other selected E2E cases and projects | Remaining CT19/CT35 cases on all five CT34 projects | Attempted and reported with failures, skips and launch blocks; not release-blocking |
| Adaptive evaluation | CT36.F-measures report (QA05) | Yes: the report must exist; the ≥80% target is reported, not a gate on release |
| Deployment | CT17.F-runtime/recovery r2 qualification, smoke checks of the deployed URL and one sign-in per trial role; the Leader's decision on ADR011 §5 operational risks before integrated quiz/adaptive exposure, and on the other exposure risks of §16.5 | Yes |
| Sample data | Disposable load and login of SD01–SD04 (QA13) | Yes |
| CI | CT14 F2 jobs and CT34.ci SH07 on the release commit | Yes |

Release evidence is collected on one exact commit and recorded with commands, dates,
browsers and results. Both E2E suites are therefore required at release, but only for
the named cases and projects; neither empty suite is required by default. CT20.I is
unchanged.

<a id="adr013-retained-gates"></a>

## Retained gates

Original record: [ADR013 §13 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L478-L491).

**Start prerequisites:** independent CODEOWNER and module review of this record —
Adaptive and scenarios @thanhtran0311, Assessment @minhtan29042006, Course
@TamiaoNguyen, Auth/SD01 @duyduyit, Frontend/E2E @heizseung, together with the Leader
CODEOWNER — required CI and protected integration **after** ADR012. Then the
implementation-start confirmation (ADR012 §1) applies within each Issue's scope.

**Still required:** authoring SD01 (admin extension)/SD03/SD04 and their disposable
load evidence; loading the demonstration Course with the §16.1 values; FE25/FE26 implementation and FE24/SH07 (#240/#241) review;
QA05/QA08 execution; deployment admission, demonstration seeding authorization and
credential handover on the target; implementation and tests of §19's practice recommendation (AD11, AS07, FE09/LessonPage, SD04, FE26); FE25's implementation of the §7.3 storage fixture together with FE24 (#240); every item of §12. No result, deployment,
credential handling or risk acceptance is implied.

<a id="adr013-ct15-f-adaptive-2026-11-15-r2--demonstration-policy-resolves-141"></a>

## CT15-F-ADAPTIVE-2026-11-15-r2 — demonstration policy (resolves §14.1)

Original record: [ADR013 §16.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L543-L568).

`course/python` uses `weak = 1/2`, `mastered = 4/5`, `minimumQuestionsPerSkill = 6`.
These are **demonstration-course data** (Instructor-owned Course configuration under
ADR005 §6.2, which expressly left demo values to CT15.F-adaptive), not a system default
or production threshold; any other Course still sets its own policy. Verified:

- **Schema validity (ADR005 §6.2):** integers in range, `0 < 1/2 < 4/5 ≤ 1`; canonical
  pairs are already reduced.
- **Readiness (ADR005 §7.2 item 4, §3.3):** `n` counts distinct bank Questions tagged to
  each Course skill; SD04 supplies exactly six per skill, so every one of the twenty
  skills reaches coverage 6 and the Course is ready. `n` governs bank readiness only, so
  the two-question placement quiz is compatible (ADR005 §6.2: not a sample size). Trade-off
  recorded: deleting any unused question of a skill makes readiness false and suspends
  routing effects (fail-closed, ADR005 §7.2), which is acceptable for a fixed demo
  dataset and makes incomplete loading visible.
- **Classification:** on a six-question practice quiz 0–2 correct is Weak, 3–4
  Learning, 5–6 Mastered; on the two placement questions of a skill 0, 1 and 2 correct
  give Weak, Learning and Mastered. M09's smallest Learning k is 3.
- **Scenarios:** §5's scripts use rates 0 and 1 only, so their outcomes are unchanged.

The values are chosen from that partition, not from the separate ≥80% routing target.
r2 replaces only r1's pending policy clause; every other r1 clause is unchanged. CP-095
is now **DELEGATED_APPROVED**. The seed still takes the three values as load-time inputs
(§4.2), now with these approved values.

<a id="adr013-learning-gain-evaluation--no-real-student-pilot-resolves-142"></a>

## Learning-gain evaluation — no real-student pilot (resolves §14.2)

Original record: [ADR013 §16.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L569-L579).

Requirement §5.3 requires modelling skills and prerequisites, adapting difficulty **or**
the next lesson, a Mastery Map and a flow change across at least two profiles; §5 asks
for supporting data or test scenarios, evaluation criteria and a live demonstration.
None requires real learners. Decision: **no real-student pilot for Final**; learning
gain is reported only as the simulated procedure of §6 with its stated limitation, and
the Final report must not present it as evidence of learning. No personal student data
is collected. A later pilot would need consent, anonymization and a Leader data
decision.

<a id="adr013-ld-09-ld-11-and-review-routes"></a>

## LD-09, LD-11 and review routes

Original record: [ADR013 §16.4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L602-L624).

- **LD-09 (technical part):** the live `main-quality-gates` ruleset requires one approving
  review, CODEOWNER review, approval after the last push, resolved threads and the
  required checks, with **no bypass actor**; `/docs/decisions/` has only the Leader as
  CODEOWNER and these PRs are pushed from the Leader's account, so no reviewer can
  satisfy the CODEOWNER rule. Evidence required before any merge of #244/#245: approving
  reviews from the affected module owners given after the last push, green required
  checks and resolved threads. How the CODEOWNER rule is then met (a CODEOWNERS change,
  a ruleset bypass entry or another route) is a repository-rule decision that this
  delegation excludes: **PENDING_LEADER_APPROVAL**.
- **Integration of ADR005–ADR011 without approving reviews:** #228, #229, #230, #231,
  #233, #235 and #236 were merged by the Leader with no approving review while
  `main-quality-gates` requires one. Their content is integrated and their delegated
  approvals stand, but no record states that the Leader accepts that integration route
  (ADR004 covered only the earlier records). Recording that acceptance is the Leader's
  own act: **PENDING_LEADER_APPROVAL**, together with LD-09.
- **LD-11:** a human joint review by the Course, Assessment and Adaptive owners of
  ADR011 §§3–5 cannot be performed by this record. Its checklist: lock order (ADR011 §4),
  actorless allowlists (§3), rollback visibility and recovery route (§5), B6-V01–V12
  and the two-member `QuizSubmittedEvent` subscriber set (ADR012 §9.3). Status: open
  review gate.

<a id="adr013-security-and-operational-risk-register"></a>

## Security and operational risk register

Original record: [ADR013 §16.5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L625-L639).

This is the 15 November risk-register snapshot. ADR014 later supersedes the AU07 pre-reset-token assertion by revoking password-reset sessions; use the [authentication decisions](authentication.md) for the effective session contract. The pedagogical E02 acceptance and unresolved security/operational risks remain separately scoped.



| Item | Control | Status |
| --- | --- | --- |
| ADR010 hostile submission content | PDF/ZIP signature validation, attachment disposition, `nosniff`, owner-only download (ADR010 §§5, 11) | MITIGATION_SPECIFIED_NOT_IMPLEMENTED; no content scanning, so delivering hostile files to graders stays PENDING_PERSONAL_RISK_ACCEPTANCE before exposure |
| ADR011 §5 blocked submission on deterministic Adaptive failure; answers graded from last committed save | Disable-adaptive recovery route, save-before-submit client rule | MITIGATION_SPECIFIED_NOT_IMPLEMENTED; residual PENDING_PERSONAL_RISK_ACCEPTANCE |
| ADR012 notification loss after commit | Best-effort at-most-once, derived IDs (ADR012 §§8, 19.5) | Design property, disclosed; no acceptance needed because nothing claims delivery guarantees |
| AU07 reset does not revoke issued tokens (≤ PT15M) | Per-request account check; short lifetime | PENDING_PERSONAL_RISK_ACCEPTANCE. A verifiable mitigation (a password-hash fingerprint claim checked per request) would amend the Leader-approved CT01-2026-10-21-r1 token contract and is therefore not selected here |
| ADR003 glibc/musl collation of pre-existing data | None for existing data | PENDING_PERSONAL_RISK_ACCEPTANCE (not applicable to a fresh database) |
| DP01 F1, F4, F5, F6, F10, F11, image admissions, tmpfs/memory budgets | Qualified controls recorded in the deployment record | PENDING_VERIFICATION / PENDING_PERSONAL_RISK_ACCEPTANCE (licensing, signing trust, CVE acceptance and admission are Leader decisions) |
| CT17 runtime/recovery admission | ADR009 r2 qualification protocol | PENDING_VERIFICATION (actual VM execution and acceptance) |
| CT17-P6 runtime grants | ADR012 §19.2 ceiling | MITIGATION_SPECIFIED_NOT_IMPLEMENTED (per-consumer matrix revisions) |

No risk is accepted and no exposure or deployment is approved by this record.

<a id="adr013-other-residual-rows-of-12"></a>

## Other residual rows of §12

Original record: [ADR013 §16.6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L640-L654).

- CT14 Interaction/Admin and storage integration placement: **resolved** by
  `CT14-INTEGRATION-PLACEMENT-2026-11-15-r1` (ADR012 §19.3).
- CT17-P6 runtime grants: `CT17-P6-PLAN-2026-11-15-r1` ceiling, revised to r2 by ADR012 §21 (ADR012 §19.2); matrix
  revisions per implemented consumer; real provisioning Leader-reserved.
- LD-02: **resolved** as option (a) (ADR012 §19.4).
- §12's labels `ALREADY_EFFECTIVELY_APPROVED`, `ELIGIBLE_FOR_NEW_DELEGATED_APPROVAL`,
  `IMPLEMENTATION_OR_VERIFICATION_GATE_ONLY` and similar are analysis labels describing
  evidence, not approval statuses (decision index, “Analysis labels”).
- Stale history noted, not rewritten: ADR008 §§1–2/8 still call CP-033/034 pending
  (resolved by ADR009 r2); ADR009's header says “awaits PR #233” (merged); ADR010 §2
  counts eleven relationships where the register has fourteen (the three extra are
  VERIFY-C1 edges resolved by LD-01). None changes an approval.

<a id="adr013-updated-reconciliation"></a>

## Updated reconciliation

Original record: [ADR013 §16.7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L655-L663).

The 15 November 2026 §16.1 reconciliation recorded technical approval for all
100 roadmap checkpoints: CP-001–063 were integrated on `main` (ADR004–ADR011),
CP-064–090 were in then-open PR #244 and CP-091–100 in then-open PR #245.
Its count of 37 unintegrated checkpoints is historical. Technical approval alone
establishes no implementation, test, deployment or risk acceptance;
the practice-difficulty consumption decision reopened by §18.4 was subsequently
decided by the Leader and specified in §19 (outside the 100). The original report's
missing-review observation also belongs to that snapshot.
Current review and integration require exact-revision evidence.

<a id="adr013-ct15-f-assessment-2026-11-15-r2--sd04-per-difficulty-practice-quizzes"></a>

## CT15-F-ASSESSMENT-2026-11-15-r2 — SD04 per-difficulty practice Quizzes

Original record: [ADR013 §19.6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L982-L1010).

r1 is unchanged. In addition, `04-questions-quizzes-assignments.sql` adds, for every
skill Sk, three published `practice` Quizzes:

- `quiz/practice/Sk/easy`, `quiz/practice/Sk/medium` and `quiz/practice/Sk/hard`;
- each contains exactly the two existing questions of Sk at that difficulty;
- sixty Quizzes in total, reusing the bank (no new question).

Titles follow `{skill name} practice (Easy|Medium|Hard)`; time limits are SD04
content values. The twenty mixed `quiz/practice/Sk` Quizzes stay, unchanged, for
general practice and for §6's learning-gain procedure.

Readiness, P1–P3, G, G′, P2-R and M expectations are unchanged: their scripts use
only the placement and `quiz/practice/S10`.

Expected demonstration outputs, policy-independent unless noted (rule-level oracles
in §19.8):

| Learner | Lesson | Governing skill and state | Recommended practice |
| --- | --- | --- | --- |
| P1 | L05 | Mastered | Hard: `Input and Type Conversion practice (Hard)` |
| P1 | L11 | not yet assessed | Easy |
| P2 | L08 | Weak | Easy: `While Loops practice (Easy)` |
| P3 | L01 | Weak | Easy |

A Learning case, with the demonstration policy `weak 1/2`, `mastered 4/5`, is a
learner with 3 or 4 of 6 correct on `quiz/practice/Sk`; it gives Medium.

<a id="adr013-e2e-ct35-casesfixtures-2026-11-15-r2-and-ct20-f-2026-11-15-r2"></a>

## E2E: CT35-CASES/FIXTURES-2026-11-15-r2 and CT20-F-2026-11-15-r2

Original record: [ADR013 §19.7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L1011-L1021).

- **CT35-CASES r2** adds A-4 (§8.1). **CT35-FIXTURES r2** adds the question
  difficulties, the per-difficulty E2E practice Quizzes and the named test policy
  (§8.2).
- **CT20-F r2** makes A-4 release-required on `chromium-desktop` together with A-1
  (§11). It is the only end-to-end evidence of the architecture's practice-difficulty
  step; nothing else in CT20.F changes.
- FE26 implements A-4 in the existing `adaptive-flow.spec.ts`; journey-Course rules
  (§7.2) apply.

<a id="adr013-verification-oracles--specified-not_run"></a>

## Verification oracles — specified, NOT_RUN

Original record: [ADR013 §19.8 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L1022-L1043).

Placement: the existing `PracticeDifficultySelectorTest` (rule), the Adaptive and
Assessment service unit tests, `AuthorizationIntegrationTest` (admission),
`AdaptiveLearningFlowIntegrationTest` (real PostgreSQL), and frontend tests beside
`learningApi.test.ts`.

| Oracle | Required result |
| --- | --- |
| B8-P01 | Mapping: Unknown/Weak → EASY, Learning → MEDIUM, Mastered → HARD; reasons use `not yet assessed` for Unknown |
| B8-P02 | Governing skill: in a multi-skill Lesson the easiest target wins; ties follow CT07.reasons name order, including case-sensitive names and equal names by UUID |
| B8-P03 | Candidates: hidden, `test`, `diagnostic`, mixed-difficulty, empty and foreign-skill Quizzes are excluded; a Quiz covering a subset of M(L) is included |
| B8-P04 | Fallback for each target, with `fallback` and the second template exactly when the level differs; no candidate at any level → null |
| B8-P05 | Ties at one level: title by `String.compareTo`, then UUID |
| B8-P06 | Null when `adaptiveEnabled` is false or M(L) is empty; no readiness evaluation |
| B8-P07 | Admission: 401; malformed UUID 400; Instructor and Administrator 403; LEFT/absent/hidden-Course outcomes as `/adaptive-guidance`; hidden, missing or foreign Lesson 404 |
| B8-P08 | Read-only and isolation: no row written; the port has no production caller (allowlist); starting and submitting a recommended Quiz captures its full membership and produces the same evidence and mastery as any practice Quiz (CT04-START/CT08-EVIDENCE unchanged) |
| B8-P09 | `readPracticeQuizProfiles` allowlist and data minimality (no answer data); one query per call |
| B8-P10 | Dataset: SD04 r2 has sixty uniform practice Quizzes; §19.6's table holds for P1–P3 after their scripts; the Learning case holds with the demonstration policy |
| B8-P11 | Frontend: the entry appears for the guidance target and the open Lesson, shows the reason verbatim and the mastery statement, renders nothing for null, and links to the existing quiz route; every Quiz remains listed |
| A-4 | E2E per §8.1 |

<a id="adr013-handoffs"></a>

## Handoffs

Original record: [ADR013 §19.10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L1060-L1077).

The responsible members confirm scope in their Issues; Issue file lists are planning
records and do not limit these contracts.

| Contract | Responsible Issues |
| --- | --- |
| Rule, selector method and REST (§19.4) | AD11 (#168) |
| Profile read (§19.3) | AS07 (#158), Assessment owner. AS07.select's question-level wiring is not used in Final |
| Frontend (§19.5) | FE09 (#194) and the Lesson page's owner |
| Dataset (§19.6) | SD04 |
| A-4 E2E case | FE26 |
| Evaluation and evidence | QA05/QA08 |
| Limitation disclosure | DO03 |

**Start prerequisites** are those of §13: review, CI and protected integration of
ADR012 and then this record.

<a id="adr013-final-residual-decision-delegation"></a>

## Final residual-decision delegation

Original record: [ADR013 §16 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L531-L542).

**Authority.** The Project Leader's later explicit instruction of 15 November 2026,
**“CodeMastery — Final Contract Resolution & Comprehensive Independent Re-Audit of PR
#244 and #245”**, delegates bounded technical decisions that §14 had left for Leader
selection and authorizes corrections in this PR. It does not delegate merge,
deployment, credential or live-privilege changes, human review, residual-risk
acceptance or silent amendment of effective Leader-reserved approvals. Decisions
below are **DELEGATED_APPROVED** under it unless stated otherwise; none is personal
Leader approval. Shared decisions consumed here (CT17-P6 plan, CT14 placement, LD-02,
delivery semantics) are recorded in [ADR012 §19](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#19-continuation-decisions--15-november-2026-second-instruction).

<a id="adr016-d2--ct14-ad06-placement-2026-11-23-r1-test-placement"></a>

## D2 — `CT14-AD06-PLACEMENT-2026-11-23-r1`: test placement

Original record: [ADR016 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md#L116-L132).

Exactly two test files are added inside existing directories (recorded in
[repository structure](../repository-structure.md#ad06-test-placement--23-november-2026)):

| File | Responsibility |
| --- | --- |
| `backend/src/test/java/com/codemastery/modules/adaptive/AdaptivePersistenceMapperTest.java` | Unit (Surefire): exact four and three V005 codes, field-for-field round trips, rejection of other spellings, null behaviour |
| `backend/src/test/java/com/codemastery/integration/repository/AdaptivePersistenceIntegrationTest.java` | Real PostgreSQL (Failsafe), extends `AbstractIntegrationTest`: both write branches, row identity, no default rows, exact SQL issued, V005 constraints, duplicate identifier, concurrent first write, transaction participation and rollback, refusal outside a transaction, and execution under a transaction-scoped role holding exactly the r8 rows |

Alternatives rejected: adding cases to `AdaptiveLearningFlowIntegrationTest` or
`MasteryProgressTransactionIntegrationTest`, whose scope is the AD13 flow and atomicity (misleading
scope); H2 or mocks, which cannot show PostgreSQL upsert, locking or privilege behaviour; a new
directory, which would be a structural change without benefit. CODEOWNERS is unchanged: the
existing Adaptive test rule covers the unit test, and like the other `integration/repository/`
suites the integration test matches no rule.

<a id="testing-authorized-interim-verification-contracts"></a>

## Authorized Interim verification contracts

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3185-L3195).

> **Dated records.** This section and those after it keep the wording of their
> date. Statements in them such as "scaffolds remain empty" or "CI runs install
> and build only" describe that date. The current state is in the sections above.

[ADR002](governance.md) remains authoritative for
`CT14.interim`, `CT36.I-results` and `NC-EVIDENCE-MODE`. The detailed placement,
isolation and evidence proposal below extends those bounded decisions without
redefining their behavior or claiming execution. Test authoring, actual execution,
independent verification and external deployment remain separate obligations.

<a id="testing-sh01-delegated-verification-organization"></a>

## SH01 delegated verification organization

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3197-L3222).

The current SH01 implementation instruction delegates this local test placement
within existing directories. It does not amend CT14 for other contributors or add
a framework, dependency, test runner, coverage threshold or production endpoint.

| Existing directory | New SH01 test | Verification boundary |
| --- | --- | --- |
| support | PageResponseTest | Defaults, invalid bounds, immutable content and total-page arithmetic |
| support | AppConfigTest | Consumed settings, lazy optional bindings, YAML defaults and Boot datasource initialization validation |
| support | CorrelationIdFilterTest | Untrusted headers, server IDs, dispatch propagation, failure cleanup and MDC restoration |
| integration | SharedRestInfrastructureIntegrationTest | MVC dispatch, validation, ProblemDetail JSON, statuses/headers and test-only page endpoints |

Run `./mvnw test` and `./mvnw verify` from `backend/`. Surefire executes the three
shared tests; Failsafe executes the MVC integration test. These tests need no
Docker, real database or runtime credentials. Test JWT keys are generated
ephemerally. The MVC fixture creates no feature APIs and intentionally includes
no Auth SecurityFilterChain. Its security-exception check only establishes that
MVC advice leaves Auth ownership intact; it does not verify authentication.

Configuration tests include both accepted and deliberately rejected contexts.
Expected context-initialization warnings are negative-test evidence, not successful
application startup. Check Surefire/Failsafe XML for exact counts and outcomes.
No PostgreSQL feature integration, browser flow, container feature runtime,
production deployment or remote CI result is implied. Focused review and the
applicable downstream QA checkpoints remain necessary.

<a id="testing-approved-au03-persistence-regression-test-placement"></a>

## Approved AU03 persistence regression-test placement

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3224-L3293).

**Leader technical approval, 2026-10-22 (Asia/Ho_Chi_Minh); protected integration
pending.** In the instruction “CodeMastery — AU03 B2: Approve and Record Bounded
Test Placement”, Project Leader and repository Owner @chi-thanh-nguyen explicitly
approved exactly one additional test filename, subject to consistency verification,
and delegated that verification and this two-document record to Codex. Verification
against `main` at `37c33a4056975f42c65a6704ec69c272d4a1f6e1` found the placement
consistent with the approved architecture, Auth ownership, existing test stack and
Maven lifecycle. This records the Leader's approval, not an independent GitHub
Approve review or completed protected integration.

The exact approved addition is
`backend/src/test/java/com/codemastery/modules/auth/UserPersistenceTest.java`.
It is a bounded exception to the finalized file inventory, recorded in
[the repository structure](../repository-structure.md#bounded-auth-test-inventory-addition).
The initial placement-only record did not implement the file. Its only
responsibilities are unit tests of `UserMapper` and mocked-adapter tests of
`UserRepositoryImpl` for the effective `AU03.mapping` and `AU03.operations` checkpoints in
[AU03 #40](https://github.com/chi-thanh-nguyen/codemastery/issues/40), addressing
the B2 regression-coverage finding for
[PR #94](https://github.com/chi-thanh-nguyen/codemastery/pull/94).

Permitted regression cases are:

- Bidirectional preservation of all six User fields: UUID, canonical email,
  encoded password hash, display name, role and account status; valid round trips.
- Explicit stored-code conversion for roles `learner`, `instructor`, `admin`
  and statuses `active`, `locked`, including invalid and null stored-code rejection.
- Present and absent `findById`/`findByEmail` results, exact lookup delegation,
  `save` delegation and mapping of the entity returned by persistence.
- Relevant failure propagation without invented normalization, hashing,
  account-state policy or repository-level HTTP error translation.

Use the existing Boot-managed JUnit Jupiter 6 and Mockito infrastructure in the
existing Auth test package. The `*Test.java` filename follows the current Surefire
selection outside `integration`; no new framework, dependency, directory,
configuration, production change, coverage threshold or unrelated testing policy
is approved. The decision adds a local regression location to ADR002's effective
`CT14.interim` baseline. It resolves only this bounded placement under
[CT14 #27](https://github.com/chi-thanh-nguyen/codemastery/issues/27), not the
remaining `CT14.coverage` proposals below. PR #87's merge does not activate
clauses still marked `PROPOSED_NOT_EFFECTIVE`. Existing valid decisions,
historical evidence and unrelated pending gates retain their dispositions.

Unit conversion and mocked persistence assertions do not verify Spring Data
query execution, transactions, PostgreSQL round trips or physical constraints,
authentication, authorization or browser integration. `AU03.database-verification`
remains an outstanding integration gate under AU03's Definition of Done; this
placement neither executes nor waives it and adds no standalone integration-test
filename. The initial placement-only approval required separate explicit
implementation/file-scope authorization before authoring this test, followed by
actual validation and review. The placement approval alone does not resolve B2,
complete AU03, establish PR #94 approval
readiness or retrospectively authorize earlier AU03 implementation.

**Prospective B2 implementation authorization, 2026-10-22 (Asia/Ho_Chi_Minh).**
In “CodeMastery — PR #94: Implement Approved B2 Remediation Directly”, Leader/Owner
@chi-thanh-nguyen reaffirmed this single-file placement and expressly authorized
its focused tests, these two documentation records, and the PR #94 description
update directly on the existing PR branch. This supplies the separate authorization
required by the initial placement-only record above. Auth ownership remains
@duyduyit and @chi-thanh-nguyen under the existing CODEOWNERS rule; documentation
ownership remains @chi-thanh-nguyen. The test uses a real `UserMapper` and mocked
`UserJpaRepository`, with separate mapper and adapter groups and no Spring context
or PostgreSQL. Record actual commands, results and coverage evidence in the PR
handoff. Protected review/integration and fresh independent assessment remain
required; this prospective grant does not establish the original implementation's
authorization provenance. All unrelated pending CT14 proposals and the outstanding
`AU03.database-verification` gate remain unchanged.

<a id="testing-approved-au04-password-validation-regression-test-placement"></a>

## Approved AU04 password-validation regression-test placement

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3295-L3338).

**Explicit Leader technical approval and prospective implementation authorization,
2026-10-22 (Asia/Ho_Chi_Minh).** In “CodeMastery — PR #95: Direct B2
Regression-Test Remediation”, Project Leader and repository Owner
@chi-thanh-nguyen approved exactly
`backend/src/test/java/com/codemastery/modules/auth/StrongPasswordTest.java`
and authorized its implementation and these two documentation updates directly
on PR #95's existing `feature/password-validation` branch. This instruction is
the approval provenance; it does not retrospectively establish authorization for
the original AU04 production implementation or waive protected review/integration.
Auth test ownership remains @duyduyit and @chi-thanh-nguyen under CODEOWNERS;
these documentation files remain Leader-owned.

This is a bounded AU04 extension of ADR002's effective `CT14.interim` placement
for [AU04 #51](https://github.com/chi-thanh-nguyen/codemastery/issues/51), recorded
as [one structural exception](../repository-structure.md#bounded-au04-test-inventory-addition).
`AuthServiceTest.java` retains application-orchestration responsibilities;
the independently executable constraint needs regression protection before AU06
is implemented. The new file covers only:

- The effective `CT01.core` predicate: minimum 15 Unicode code points, maximum
  72 UTF-8 bytes, without trimming, normalization or character-class rules.
- Independent Unicode/byte boundary oracles, whitespace, null and compatible
  `CharSequence` inputs; malformed/unpaired surrogate policy remains unspecified.
- Actual Jakarta Bean Validation discovery and `@NotNull @StrongPassword`
  composition, including null acceptance by the standalone constraint and safe
  default violation messages, using fixtures local to this test file.

Use existing Boot-managed JUnit Jupiter 6 parameterized tests and the existing
Bean Validation provider, without a Spring context, PostgreSQL, new dependency
or configuration. Surefire selects this `*Test.java` outside `integration`.
Run `./mvnw test` and `./mvnw verify` from `backend/`; report actual Surefire,
Failsafe and JaCoCo evidence separately from downstream integration.

This approval resolves only AU04's dedicated placement and prospective B2 work.
It does not approve unrelated `CT14.coverage` or `PROPOSED_NOT_EFFECTIVE` clauses,
change ADR001/ADR002, or authorize other files or production functionality.
Existing AU03 decisions and all other pending proposals retain their dispositions.
AU06 #53 retains registration DTO requiredness, service/API validation and
consumer handoff verification; QA01 #61 retains real BCrypt/security/repository
integration acceptance. These local tests neither execute nor waive those gates,
complete AU04 acceptance, nor establish PR approval readiness. The PR description
remains Leader-maintained and is not changed by this remediation.

<a id="testing-approved-interim-fe03fe07-verification-contract--24-october-2026"></a>

## Approved Interim FE03/FE07 verification contract — 24 October 2026

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3514-L3649).

<a id="testing-authority-exact-revision-and-pending-dependencies"></a>

### Authority, exact revision and pending dependencies

**CT14-INTERIM-FE03-FE07-2026-10-24-r1: DELEGATED_TECHNICAL_APPROVAL;
[LEADER_APPROVED](README.md#approval-status-labels).** The Project Leader explicitly delegates
actual Interim CT14 technical selection/approval in **“CodeMastery — Complete
Interim Technical Contract Approvals (CT16, CT17, CT14)”**, supplied 24 October 2026
(ICT). Codex, as the delegated technical decision-maker, **approves the exact six
paths, ownership, case allocation, tooling reuse and isolation below**, including
the six-file inventory exception in [repository structure](../repository-structure.md#bounded-interim-fe03fe07-test-inventory).
This is approval of the test contract, not permission to create or execute tests.

Fresh main is
[`0b2967226fcab946e0145160b1a18e21c30613d8`](https://github.com/chi-thanh-nguyen/codemastery/commit/0b2967226fcab946e0145160b1a18e21c30613d8),
including AD09 #86. Current frontend has Vitest 5.0.5/jsdom 27.4.0, React/ReactDOM
19.3.0, the existing npm test script and FE01 act/createRoot examples. No six-file
implementation exists on inspected main. Preserve FE01 D1–D4, Boot-managed
JUnit/Mockito, ADR002 CT14.interim/NC-EVIDENCE-MODE and all existing approved paths.
No whole CT14.coverage/Final approval or activation of the entire #87 proposal.

At the 24 October approval, behavior depended on **CT16-2026-10-24-r1** in
then-unmerged [Draft PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102),
exact **802ee19e38f22b35267bb51dfe04c8ee56b64acb**, including its catalogue path
correction. That original integration dependency is historical; [ADR004](governance.md#adr004-status-and-authority)
later governs the exact named merged records. CT16 completeness supplies no new
behavioral prerequisite or implementation authority. Actual consumer compatibility
and exact-head review remain separate. Existing consumed
CT01 protected-integration provenance is retained, not waived by this test contract.

<a id="testing-exact-six-file-inventory-and-nonduplicated-case-allocation"></a>

### Exact six-file inventory and nonduplicated case allocation

All paths are repository-relative. Under current CODEOWNERS every path has
**@heizseung and @chi-thanh-nguyen** ownership; Frontend authors under a separate
task, Auth @duyduyit and Course @TamiaoNguyen review their consumed behavior.
QA07 reviews the boundary between DOM and real integration evidence.

| Approved new path | Required observable behavior and boundary |
| --- | --- |
| frontend/src/shared/api/httpClient.test.ts | Generic base/path/query normalization and namespace escape rejection; bearer only for current authenticated API requests, none for public calls; credentials omitted/redirects rejected; expected status/media type and required decoder; malformed/HTML/empty bodies; HTTP status retained on invalid ProblemDetail; safe typed HTTP/network/protocol/cancel errors; no retries and no effect from cancelled/superseded work. Mock fetch, not the client under test. |
| frontend/src/app/providers/AuthProvider.test.tsx | Real provider/useAuth with controllable transport: latest login attempt, failed replacement preserves current session, logout-before-login completion, old/public 401 versus current authenticated 401, 403/network/5xx preservation, exact expiry/resume/pre-send behavior, no persistent token/private state, cancellation and StrictMode cleanup. Mount existing Auth forms/pages within this file for selected registration/login payload/validation/error handoff, no-auto-login and exact password preservation; include supplementary Unicode and UTF-8 boundaries from CT01. No extra Auth form test file is needed. |
| frontend/src/routes/index.test.tsx | Real selected route composition with BrowserRouter/guard and controlled approved provider state: root redirect, login/register/catalogue/detail, URL/back-forward transitions, invalid return destination rejection, unauthenticated/forbidden reusable guard behavior, unknown-route state, cleanup and FE01 layout compatibility. Test-only guarded child content is a UI fixture, never a new protected API/product route. DOM route tests do not prove Nginx deep-link serving. |
| frontend/src/features/catalogue/api/catalogueApi.test.ts | Real catalogue client with transport seam: exact public list/detail method/path/query and expected status; defaults/bounds from CT21/CT18; required DTO/page/UUID/type decoding and rejection of invalid shapes; required-nullable prerequisiteDescription; no hidden content/settings/storage/membership or invented display-name fields. Item/DTO decoding belongs here rather than duplicating generic fetch tests. |
| frontend/src/features/catalogue/pages/CourseCataloguePage.test.tsx | Page plus real useCourseCatalogue/CourseCard, controllable API results: loading/success/empty/error, approved page/size/beyond-last behavior, server totals/order preservation, detail navigation, current-request identity, rapid query replacement, cancellation and unmount cleanup. Exercise hook behavior here instead of adding a redundant useCourseCatalogue.test.tsx. |
| frontend/src/features/catalogue/pages/CourseDetailPage.test.tsx | Exact approved detail/prerequisite/syllabus rendering, canonical order supplied by server, missing/hidden indistinguishable unavailable state, loading/error/retry of current reads, route-ID changes and stale detail suppression. No enrolment/leave/My Courses or membership button/API is part of this contract. |

All six are justified: generic transport, provider/Auth composition, routing,
feature DTO client, list page and detail page have different public behavioral
boundaries. Fewer files would mix those responsibilities; extra hook/form/guard
files would duplicate the allocated cases without current need. No generic helper,
fixture/setup file, new directory, additional backend test path or tooling package
is approved by this inventory exception.

<a id="testing-tools-deterministic-isolation-and-permitted-seams"></a>

### Tools, deterministic isolation and permitted seams

Reuse existing **Vitest/jsdom**, React **act/createRoot**, existing app theme/layouts,
native DOM events and existing TypeScript configuration; use per-file jsdom
annotation when DOM is required. Keep manifest/lockfile/scripts/Node baseline
unchanged. React Router tests consume the exact dependency already technically
selected by CT16 only after separate installation/file authority; no data/framework
router, new renderer, testing-library, request mock server or E2E runner is added.

- Use explicit synthetic CT01/CT21-conforming inputs and deterministic fixture
  timestamps/UUIDs. A fabricated JWT payload used for UI expiry scheduling cannot
  prove signature/account validation or authenticate a real backend. Never use
  production/lecturer credentials, persist real secrets or print tokens/passwords.
- Use controlled promises and fake system time/timers where relevant; test just
  before, at and after the approved expiry. Do not wait real time, use random
  sleeps, change production expiry, or introduce a production Clock/CT39 API.
- Each test owns fresh provider state, DOM root, request identifiers, promise and
  AbortController state, fetch spy and history fixture. Restore URL/history,
  mocks/globals/environment/timers/listeners and module callback subscriptions;
  unmount inside act and settle or cancel owned work even on failure. No late
  completion may contaminate another test. Do not run shared-global DOM/history
  cases concurrently in one environment.
- Provider-global 401 callbacks must be unset on cleanup; abort alone is not a
  generation check. Verify public/stale/cancelled requests cannot clear another
  session or publish private state after logout.
- Assert observable requests, UI, navigation and denied effects; do not duplicate
  implementation internals or freeze incidental export signatures/layout snapshots.
  DOM tests cannot assert real browser navigation/TLS/network guarantees.

Future execution uses existing npm test from frontend/ with the approved file
filters; no command is executed by this documentation task. At the 24 October contract-selection baseline, CI built/typechecked frontend
without npm test; the later FE03 implementation added npm test to CI (see below). No new CI job, coverage percentage,
pass count, browser installation or success result is invented here.

<a id="testing-existing-interim-backend-and-independent-evidence-contracts"></a>

### Existing Interim backend and independent evidence contracts

No further backend test-file approval is required for this selected Minimum:
ADR002 CT14.interim already places AuthServiceTest/JwtTokenProviderTest and
AuthorizationIntegrationTest, the two bounded Course additions and the two local
mastery tests. Keep actual module ownership and the existing singleton
AbstractIntegrationTest PostgreSQL lifecycle, test-profile scheduler=false and
Surefire/Failsafe selection. Dynamic test datasource inputs stay disposable;
production privilege configuration is not copied into the shared test harness.

For those consumed Interim tests, explicitly approve the narrow isolation detail:
rollback only work that actually joins the test transaction; force flush/commit
where a constraint/commit is claimed; record owned fixture IDs for separate
transactions/HTTP/concurrent work, await completion, then cleanup in fresh
committed FK-safe transactions even on failure. If deterministic cleanup is not
available, stop execution; no truncation/FK disabling/Flyway reset/container reuse.
Generate ephemeral consumed JWT test secrets; retain exact CT01 claims/lifetime
and current-account checks. No other Final fixture/configuration/clock selection.
This refines only existing CT14.interim isolation, not the full #87 proposal.

| Evidence layer | Required separate execution; never replaced by these six files |
| --- | --- |
| Configured backend security / QA01 | Actual configured security chain and approved operations/roles, account lock/state, password storage and PostgreSQL uniqueness; no fake security-probe endpoint |
| Persistence / QA02 | Real PostgreSQL/Flyway queries, publication/count/order/hidden cases, mapped data and transactional isolation |
| Browser integration / QA07 | Actual browser → approved Auth/Course REST → PostgreSQL, English/responsive interaction, session/reload/race behavior; labels manual observations and automation separately |
| External deployment / DP03 | Approved real HTTPS origin reachable outside developer network, correct proxy/deep links/private infrastructure and usable secure lecturer handoff |
| Local mastery / CT36, QA14 | Independently checked exact oracles and reproduction of merged AD09; not self-authored expectations, DOM results or cross-module integration claims |

Existing independent manual browser evidence mode remains sufficient for Interim;
mandatory Final Playwright obligations remain. No empty e2e scaffold supplies a
runner command. Required tests for a yet-unapproved protected operation await its
own binding; anonymous catalogue checks alone cannot prove authorization.

<a id="testing-readiness-exclusions-and-protection"></a>

### Readiness, exclusions and protection

**CT14_INTERIM_TECHNICAL_SCOPE_COMPLETE** means the existing Interim contract plus
this exact frontend extension and consumed isolation detail covers the selected
Minimum's testing decisions. It does not certify executed coverage or approve
all CT14, CT19/CT34/CT35, Final evaluation or deployment. No source/test/dependency
is created or executed, and no implementation is authorized.

At the 24 October inspection, #98/#101 lacked corresponding automated behavior
suites. That missing evidence did not weaken CT01/CT16 or authorize their scope
discrepancies. CT22 remained outside this test-contract approval. Every new determination
stays LEADER_APPROVED, with #102's dependency explicit.
The sole-Leader-CODEOWNER PR-authorship conflict, eligible independent human
review, last-push approval, checks and exact-revision integration remain unresolved;
non-owner review or another contributor's push alone cannot substitute. Issue #27
checkboxes/whole-Issue completion remain unchanged.

<a id="testing-enrollment-unit-test-placement-amendment--29-october-2026"></a>

## Enrollment unit-test placement amendment — 29 October 2026

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3651-L3661).

During PR #114 review/remediation, the Project Leader explicitly authorized
retaining the existing relocation and synchronizing documentation. The canonical
file is now `backend/src/test/java/com/codemastery/modules/course/application/service/EnrollmentServiceTest.java`,
matching its existing `com.codemastery.modules.course.application.service` package.
[ADR002](verification-and-evaluation.md#adr002-ct14interim--delegated_approved)
records the exact authority and bounded location supersession. Existing test
contents/responsibilities, package-private access and Course CODEOWNERS remain
unchanged. This is placement approval, not approval of new CT22 behavior or an
executed test result; only one canonical test class is retained.

<a id="testing-ct14-consolidation-and-bounded-final-approvals--25-october-2026"></a>

## CT14 consolidation and bounded Final approvals — 25 October 2026

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3663-L3789).

<a id="testing-authority-predecessor-and-canonical-scope"></a>

### Authority, predecessor and canonical scope

**CT14-FINAL-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED.** Under the Leader's explicit
**“CodeMastery — Consolidate Contract Approval PRs and Complete Eligible Final
Technical Approvals”**, supplied 25 October 2026 (ICT), Codex acts as delegated
technical decision-maker and **approves F1/F2 below only**. This does not authorize
test creation/execution, workflow edits or implementation.

Fresh main is **0b2967226fcab946e0145160b1a18e21c30613d8**. Canonical
[PR #106](https://github.com/chi-thanh-nguyen/codemastery/pull/106) preserves its
original **39673f162afe5749eb21e1831c183834c9473d0a** testing record and exact
six-path repository-structure exception. Existing FE01 D1–D4, backend decisions,
CT14-INTERIM-FE03-FE07-2026-10-24-r1 and CT14_INTERIM_TECHNICAL_SCOPE_COMPLETE
remain intact. No new path or repository-structure exception is needed for F1/F2.
The CT16 dependency is canonical #102 after consolidation, retaining original
802ee19/5bf70b4 provenance; its pending approval is not effective on main.

<a id="testing-f1--approved-course-access-regression-specification-for-final-consumers"></a>

### F1 — approved Course access regression specification for Final consumers

**Checkpoint CT14.final-course-access-regression: APPROVE** the test allocation
below, derived from ADR001 §12's approved CT03-owned predicates and failure order.
It extends coverage beyond the Interim public catalogue without approving a
Course mutation, Assessment/Interaction operation, CT40 projection or complete U07.
Existing case/test grants are E, not approved again; F1 newly approves the Final
regression allocation/evidence boundary only. These are already approved test
locations, not new inventory or permission to edit them. Current #96 at **9c6238c39b5a96bf41ece29f4716c1901feac22e** demonstrates
feasible boundaries, not authority or retrospective approval of its implementation.

| Exact repository-relative path | Layer, responsibility, owner and acceptance |
| --- | --- |
| backend/src/test/java/com/codemastery/modules/course/application/service/CourseServiceTest.java | Unit; Course @TamiaoNguyen and Leader CODEOWNERS. Cover all five public/two package-private approved assertions in their owning package context. The path matches the declared `com.codemastery.modules.course.application.service` package under the [Leader-authorized 26 October placement amendment](verification-and-evaluation.md#adr002-ct14interim--delegated_approved); the former directory/package mismatch allowance is superseded for this file. Trusted-identity seams are labelled doubles, never security integration. |
| backend/src/test/java/com/codemastery/modules/course/CourseRepositoryImplTest.java | Unit adapter; same Course/Leader ownership. Check parameter/fact mapping and failure propagation at the existing private Course boundary; mocks cannot establish SQL, isolation or coherent PostgreSQL behavior. No new public repository interface is authorized. |
| backend/src/test/java/com/codemastery/integration/CourseCatalogueIntegrationTest.java | Real PostgreSQL/Flyway; the earlier bounded addition already permits repository/access/pagination coverage. Course is responsible and Leader coordinates integration review under ADR002; this exact file currently has **no matching CODEOWNERS rule**, which is not silently changed or reported as an assigned CODEOWNER. Preserve catalogue cases and add only distinct coherent-read/ancestry/publication/membership evidence; no duplicated mock assertions or fictitious REST endpoint. |

Required matrix: Learner ACTIVE/COMPLETED membership versus LEFT/absent;
Instructor own/other Course including approved hidden owner preview; no implicit
Administrator inheritance; Lesson/Chapter/Course and Material ancestry; unavailable
versus disclosed-denied resources with exact CT03 401/403/404 precedence; single-
Lesson read concealment; trusted-identity infrastructure failure propagated safely;
no hard block based solely on mastery/prerequisite absence. Enrolment eligibility
creates no row and does not decide repeat/leave/re-enrolment policy.

For coherence claims, exercise the actual PostgreSQL adapter and demonstrate that
the returned Course-owned facts correspond to a coherent permitted read context;
where interleaving is tested use controlled transaction barriers and joined worker
completion, not sleeps. Do not select a new lock/isolation/propagation policy or
claim whole-operation linearizability. Keep snapshots internal to Course. Use the
approved singleton, explicit owned fixture IDs and committed FK-safe cleanup for
non-rollback work. Test actual database outcomes, not only invocation counts.

No cross-module consumer reaches Course entities/repositories. Actual production
identity binding still needs the implemented approved Auth facade; #96's fail-closed
placeholder is not authentication. Full security-chain verification remains in
AuthorizationIntegrationTest and real selected operations; real consumer E2E/atomic
work waits for its owning contract. No new data fields, seeds, schema, permissions,
threshold or result is selected by this test specification.

Alternatives: a new access suite duplicates an already approved service location;
putting these assertions in enrolment/progress tests would imply unapproved mutation
semantics. Existing scoped files preserve layering and require no new dependency.
CT03 owner/consumer and Auth reviews accompany Leader/test review. All test edits,
actual execution, target-service coverage and QA acceptance remain separate tasks.

<a id="testing-f2--existing-tool-ci-regression-and-exact-head-evidence-contract"></a>

### F2 — existing-tool CI regression and exact-head evidence contract

**Checkpoint CT14.final-ci-regression: APPROVE** future execution of the already
selected backend/frontend local regressions in existing CI jobs after separate
workflow/file authorization. Backend retains Maven Wrapper **./mvnw verify** from
backend/ with the current JUnit/Mockito, Surefire/Failsafe and PostgreSQL harness;
claiming persistence coverage requires Docker and actual database cases, not
skipITs. Frontend uses existing **npm ci**, **npm test**, **npm run build** from
frontend/. npm test is the existing Vitest script; this is not selection of CT34's
Playwright runner, a new script/library or optional browser-harness dependencies.

The 25 October approval selected frontend test execution in the existing CI job;
its `ci.yml` install/build-only observation describes that date. The current
[frontend workflow](../../.github/workflows/ci-frontend.yml) executes `npm test`
before `npm run build`. Workflow implementation and exact-head CI results remain
separate from this technical approval.
Preserve Backend/Frontend/CodeQL required contexts and security protections. Do
not make a skipped, empty, failed or wrong-head suite green by ignoring its exit
status. Record the resolved implementation head and actual checked-out revision;
PR merge-ref runs must identify both rather than mislabel a different commit.

Evidence includes invoked commands/environment, named cases and failures/skips,
Surefire/Failsafe XML, relevant target-service JaCoCo reports where applicable,
frontend Vitest output and run URL. Existing Maven report locations and Action
logs suffice; no new tracked report file/helper, artifact service, numeric coverage
threshold or retention commitment. Reports separate mocked unit, DOM, actual PG,
configured security, browser/E2E and external checks. Unit/build success cannot
certify an unexercised target. Reruns after changed heads need new evidence.

Alternatives: build-only frontend CI misses the already implemented/approved
regressions; another runner duplicates the selected toolchain. Select existing
jobs/tools with honest layer-specific evidence. Test owners maintain their cases;
workflow implementation remains Leader-owned. No CI job or test is executed locally
by this documentation task; automatic platform checks are reported separately.

<a id="testing-entire-retained-final-decision-inventory"></a>

### Entire retained Final decision inventory

| Subject | Classification | Exact remaining prerequisite or disposition |
| --- | --- | --- |
| Approved Interim Auth/catalogue/mastery, FE01 and six frontend paths/tools/isolation | E — ALREADY APPROVED | Preserve their exact scopes; no duplicate approval or promotion of prototype oracles into Final Adaptive policy |
| CT03-owned access regression and existing-tool CI execution/evidence | A — READY FOR DELEGATED TECHNICAL APPROVAL | F1/F2 approved above; no new paths, production operations or runner |
| Enrolment/progress/resume tests | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT22 transitions, errors/concurrency and actual interfaces/oracles; existing EnrollmentServiceTest/LessonProgressServiceTest names supply no behavior |
| Assessment attempts/publication, graph, production mastery/settings/recommendation | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT04/CT23/CT05/CT06/CT07/CT24/CT40 approved policies, callables and expected results |
| Submitted-quiz/atomic mastery-progress and failure/replay tests | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT08/CT22 transaction/event/duplicate semantics and real producers; existing AdaptiveLearningFlowIntegrationTest/MasteryProgressTransactionIntegrationTest are not speculative authority |
| Other frontend feature test paths and API contract scenarios | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | Owning feature request/response/access contracts and exact inventory review; do not duplicate the approved six suites |
| Storage-specific harness/configuration and recovery testing | B — REQUIRES ADDITIONAL TECHNICAL EVIDENCE | CT09 transport/storage semantics, qualified storage build/configuration and safe fixture isolation; no new MinIO testcontainer approved |
| Playwright runner/fixtures and particular E2E journeys | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT34 runner/configuration, CT19/CT35 cases and effective feature interfaces; mandatory Final E2E still required, not waived or auto-assigned to both empty suites |
| P1/P2/P3 profiles, routing/learning metrics and independent evaluation | D — DEFER UNTIL CONSUMER OR INTEGRATION READINESS | CT36.final, CT06/CT07/CT24 rules and reviewed baseline/oracles; preserve the separately approved evaluation target without turning it into a mastery threshold |
| Performance/load/reliability numeric acceptance | B — REQUIRES ADDITIONAL TECHNICAL EVIDENCE | Actual workload, deployed capacity, feature timing/consistency obligations and measured baseline before choosing justified limits; no invented percentage/latency/concurrency |
| Access to real environment/accounts and material risk exception | C — LEADER-RESERVED DECISION | Actual access/custody/exposure grants; ordinary test placement is not personal Leader risk authority |

**CT14_FINAL_TECHNICAL_SCOPE_PARTIALLY_APPROVED.** The current Final test-contract
scope gains only F1/F2; independent assessment of every remaining subject does not
turn missing APIs/oracles/runner authority into an approval. Mandatory Final tests,
security, integrated advanced demonstration, evaluation and reproducibility remain.
No whole #87 proposal, other testing contract or Issue is approved by this record.

Evidence sources are ADR001 §12, ADR002 CT14, current #96 diff, exact approved test
inventory, backend pom.xml/AbstractIntegrationTest, frontend package/FE01 examples
and ci.yml. Actual code/results support feasibility only. No implementation, test
run, deployment, review submission or merge is authorized. Required eligible
CODEOWNER/last-push review, exact-head checks, resolved threads and protected
integration remain mandatory; sole-Leader documentation ownership cannot be
self-approved or satisfied by an unrelated non-owner review/push alone.

<a id="testing-ct14-profile-and-auth-ui-verification-extension--25-october-2026"></a>

## CT14 Profile and Auth UI verification extension — 25 October 2026

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3791-L3933).

<a id="testing-authority-revision-and-behavioral-dependency"></a>

### Authority, revision and behavioral dependency

**CT14-PROFILE-AUTH-2026-10-25-r1: DELEGATED_TECHNICAL_APPROVAL;
LEADER_APPROVED.** Under the Leader's explicit
**“CodeMastery — Complete Additional CT16, CT17 and CT14 Technical Approvals in
Existing PRs”**, supplied 25 October 2026 (ICT), Codex acts as delegated technical
decision-maker and **approves the specification below only**. Test creation/run,
application/workflow/tooling changes and QA acceptance are not authorized.

Inspected main is
[e2128919fe0d47c0f24989166343e1d5ecf50483](https://github.com/chi-thanh-nguyen/codemastery/commit/e2128919fe0d47c0f24989166343e1d5ecf50483);
[PR #106](https://github.com/chi-thanh-nguyen/codemastery/pull/106) starts at
a35059cd254db7a087b97a069028eefe71479b26. Its @TamiaoNguyen APPROVED review
covers that old head, not the new extension. Preserve active re-review rules.
CT14-INTERIM-FE03-FE07-2026-10-24-r1, its six-path inventory exception, existing
FE01/backend grants and CT14-FINAL-2026-10-25-r1 F1/F2 are unchanged.

The exact producer contract is **CT16-PROFILE-2026-10-25-r1**, checkpoints
profile-routing/profile-data/profile-lifecycle in canonical
[PR #102](https://github.com/chi-thanh-nguyen/codemastery/pull/102), plus existing
CT16 HTTP/Auth/F2 and ADR001 §11/ADR002 CT01/CT18/CT38. These pending decisions
must validly integrate before dependent implementation. Main's UserResponse and
OpenAPI PublicUser/LoginResponse agree on id/displayName/role; a real login HTTP
producer and frontend implementation are still missing. Synthetic provider/HTTP
results below are labelled doubles, never proof of authentication/security.

<a id="testing-v1--profile-allocation-without-new-inventory"></a>

### V1 — Profile allocation without new inventory

**Checkpoint CT14.profile-verification: APPROVE** cases in exactly the following
two already approved suites. The other four suites retain their existing cases.

| Existing approved path | Layer and nonduplicated responsibility |
| --- | --- |
| frontend/src/app/providers/AuthProvider.test.tsx | Real provider/useAuth with controlled approved login transport and session observation: atomically install the three-field snapshot; invalid response cannot install partial state; registration never authenticates; failed replacement preserves valid A; successful B removes A; same-UUID replacement still invalidates A callbacks; logout-before-login completion, exact expiry/resume and current/stale/public 401 rules; private-state/storage/log leakage and StrictMode listener cleanup. |
| frontend/src/routes/index.test.tsx | Mount the real existing ProfilePage with the real declarative route/guard/provider composition. Cover signed-in access for all three roles and navigation visibility; anonymous /profile redirect without even transient personal rendering; no external/query/history-payload return target; one-use memory-only /profile return, cleared on explicit logout without automatic re-arming; root fallback; deep-link entry, reload simulation, back/forward and unknown-route behavior; logout/expiry removes active Profile; session replacement never displays A in B; exact fields/English labels/plain-text hostile displayName; leaving/unmounting Profile cleans owned work but preserves a valid provider session. Assert no Profile lookup/API call, edit controls or invented fields/permissions. |

Observe requests through the existing transport/fetch seam; only explicit approved
login/register or unrelated approved reads initiated by the scenario are allowed.
Profile entry/render/resume must issue **zero additional data requests**, including
/api/profile, /api/users/me or a user-directory request. Never render actual token
or fixtures' email/secret sentinel values. Test current state and intermediate
commits/publications, not only the eventual redirect screen after effects settle.
Use controlled promises/fake time rather than sleeps for stale/race boundaries.
Reload simulation creates a fresh provider at /profile; it cannot establish real
HTTP deep-link delivery. Simulated popstate/history transitions cannot establish
browser bfcache behavior. Those remain V2/QA07 browser obligations.

**No ProfilePage.test.tsx is selected.** Profile is a three-field session projection;
its meaningful behavior is guard/provider composition, already exercised with the
real page in routes/index.test.tsx. A third suite would duplicate those boundaries.
The canonical component location is features/auth/pages/ProfilePage.tsx; this fact
does not approve a new test sibling. No repository-structure exception, helper,
fixture/setup file, dependency, runner or directory is needed.

<a id="testing-v2--auth-ui-regression-and-evidence-boundary"></a>

### V2 — Auth UI regression and evidence boundary

**Checkpoint CT14.auth-ui-regression: APPROVE** the following explicit regression
allocation. Existing password/session cases remain previously approved; this
extension adds observable UI integration/accessible-state/focus obligations and
Profile composition without duplicating the earlier generic HTTP matrix.

In **AuthProvider.test.tsx**, mount the existing LoginPage, RegisterForm and
RegisterPage with the real AuthProvider; the route suite owns navigation/focus-on-route cases:

- Registration: 14 versus 15 Unicode code points; supplementary-plane characters
  count once, combining sequences count by code point, not grapheme/UTF-16 length.
  Independently constructed 71/72/73 UTF-8-byte cases also satisfy the minimum
  point count, so each boundary has an unambiguous oracle. Display name is trimmed
  first, nonblank, at most 100 points and has no control characters; cover 100/101
  after trimming. Do not silently truncate/normalize passwords or reuse JS length
  or HTML minlength/maxlength as the authoritative Unicode predicate.
- Exact password preservation: leading/trailing spaces and canonically equivalent
  but byte-distinct strings reach the request unchanged. Email uses the existing
  canonical ASCII contract. Login does not apply registration complexity rules:
  syntactically valid login requests with unsuitable credentials take the approved
  generic failure path; over-72-byte candidates are not truncated or assigned a
  fabricated client registration error. Backend costly/dummy BCrypt remains backend
  evidence, never a DOM assertion.
- Controlled pending/success/400/401/409/network/5xx results exercise applicable
  login versus registration outcomes, loading/status/error rendering, safe known
  field associations/general fallback, no registration auto-login and no hidden
  automatic mutation retry. A public login failure cannot erase valid Profile A.
- Assert semantic names, labels, role/status/error associations, focusable controls
  and intended programmatic invalid-field/error-summary focus. No raw problem HTML,
  rejected password, token, sensitive diagnostic or unapproved account field may
  appear in DOM/log/storage. Synthetic keyboard events exercise explicit handlers;
  jsdom does not simulate actual Tab traversal, default browser actions, assistive
  announcements or visual focus visibility.
- Reuse the controlled logout/expiry/replacement/late-login cases from V1/earlier
  CT14; each responsibility has one owning case rather than duplicated fixtures.
  In routes/index.test.tsx verify intended heading focus after approved navigation
  and no focus theft by ordinary delayed updates. DOM focus assertions establish
  wiring only, not correct focus behavior in a real browser.

Reuse the exact approved Vitest/jsdom/React act/createRoot toolchain, per-file DOM
environment, current scripts and six-path isolation rules. Each scenario owns
fresh provider/DOM/history, fetch/promise/abort state, fake time and listeners;
unmount/settle or cancel owned work and restore spies/globals/storage/history even
on failure. StrictMode double setup/cleanup leaves no duplicate subscriptions,
late updates or cross-test state. No concurrent shared-global DOM scenarios.
A route remount with the same live provider differs from a fresh-document reload.

**QA07 independent browser allocation:** verify actual keyboard Tab/Shift+Tab and
activation, visible focus, route/error/dialog focus, announced pending/error states,
English labels and desktop/mobile layout with real viewport/zoom. Record actual
browser/viewport/zoom and observations; reuse FE01's approved responsive design,
not a new numerical breakpoint or conformance claim. Check direct /profile load,
refresh/back/forward/pageshow, no stale personal content, and the absence of Profile
requests in real browser traffic. Inspect only redacted storage/log/network evidence;
do not publish credentials/tokens. Nginx/TLS/deep-link serving, browser-to-real-REST/
PostgreSQL, configured backend authorization and lecturer access require actual
producers/environment and separate evidence. No jsdom/CI result substitutes for
them. Preserve existing Interim manual browser mode and Final Playwright obligations;
no runner configuration, new E2E path or WCAG certification is selected.

<a id="testing-owners-acceptance-and-retained-gates"></a>

### Owners, acceptance and retained gates

Frontend @heizseung and Leader remain the two suites' actual CODEOWNERS; Auth
@duyduyit reviews DTO/credential/session expectations, QA07 @heizseung conducts
independent browser verification under its existing responsibility, and Leader
coordinates evidence review. This is responsibility allocation, not a fabricated
independent person/result. Test authorship and independent verification must be
identified separately in actual evidence.

Accept the specification only with traceability from V1/V2 to the exact CT16
Profile revision, CT01 validation/session and CT16 F2; no contradictory expected
permissions, private fields, endpoint or refresh/revocation behavior. Record actual
head/commands/named cases/failures/skips and distinguish mocks/DOM/browser/security/
PostgreSQL. The six-file inventory is unchanged. Missing implementation/execution
is not a failing executed test and is not acceptance. CT20.I remains unchanged:
Profile is additional capability, not a new Interim completion prerequisite.

**Additional bounded Profile/Auth test specification: technically approved;
LEADER_APPROVED.** Whole CT14/Final remains partially
approved. CT16/CT01 integration, separately authorized implementation, actual
producers, current-head checks, eligible independent CODEOWNER/last-push review
and real QA evidence remain required. No unrelated Final testing contract is
expanded and no tests are created or run by this decision record.

Tool evidence: [jsdom unimplemented navigation/layout](https://github.com/jsdom/jsdom#unimplemented-parts-of-the-web-platform)
confirms why DOM results cannot replace independent real-browser evidence.

<a id="testing-sd01sd03-final-dataset-completion-and-author-self-audit--28-november-2026"></a>

## SD01–SD03 Final dataset completion and author self-audit — 28 November 2026

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L4366-L4415).

Scope: SD01 #59, SD02 #60 and SD03 #190 in PR #310, under the Project Leader's
“Comprehensive Implementation Completion and Remediation Audit — PR #310”
instruction, which authorizes completing SD01–SD03 in full and delegates bounded
technical decisions. Implemented and audited with AI assistance (Claude Code). This
is an author self-audit, not independent CODEOWNER review, QA13 acceptance or Issue
closure. Incoming PR HEAD `f2e8ede` (contributor commit kept unchanged), based on
`main` `e76b375`, which was still current; no integration was needed.

**Effective contracts.** `CT15-F-ADMIN-ACCOUNT-2026-11-15-r1` (ADR013 §3),
`CT15-F-ADAPTIVE-2026-11-15-r1` completed by r2 (ADR013 §§4.1–4.2, §16.1), ADR002
CT15.I-data and `CT15-SD-2026-10-30-r3` (T1–T3, M1, M2, V1) for `interim-v1`, ADR005
§6.2 (policy schema), ADR010 §§4, 11 (CT09 authorization and REST), CT36.F-scenarios
(ADR013 §5) as the rule-level oracle, and CT01 hashing (`$2b$`, cost 14).


<a id="testing-delegated-decision-sd-f-dataset-selector-2026-11-28-r1"></a>

### Delegated decision `SD-F-DATASET-SELECTOR-2026-11-28-r1`

`01` and `02` take one optional input, `seed_dataset` /
`CODEMASTERY_SEED_DATASET`. Unset or `interim-v1`: exactly the ADR002 inputs and
rows, unchanged. `final-v1`: additionally the four hashes
(`CODEMASTERY_SEED_ADMIN_PASSWORD_HASH`, `..._P1_...`, `..._P2_...`, `..._P3_...`)
and the three policy inputs are required. Any other value is rejected, and so is any
`final-v1` input supplied without the selector, so a forgotten selector cannot
silently load only `interim-v1`. `final-v1` also rejects a hash reused for two
accounts (ADR013 §3: a distinct password per account). The selection is a literal
comparison before the transaction; it reads no table and takes no lock, and the
T1 guard order (READ COMMITTED, guard, locks, writes) is unchanged.

Alternatives: always requiring the Final inputs (IN-01, breaks ADR002 T2); inferring
the dataset from which inputs are present (a forgotten input silently loads
`interim-v1`); separate Final files (ADR013 places the rows in the existing files and
excludes new loaders). Authority: the Leader's delegation for SD01/SD02 inputs; it
changes no schema, API, ADR or application behavior. `03` and `05` are
`final-v1`-only and unchanged except `05`'s message naming the SD01 selector.

<a id="testing-uiux-r1-implementation-verification--6-november-2026"></a>

## UI/UX r1 implementation verification — 6 November 2026

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L5294-L5321).

<a id="testing-authority-and-scope"></a>

### Authority and scope

On 6 November 2026 (Asia/Ho_Chi_Minh) the Project Leader/Owner instructed
“CodeMastery — Complete Frontend Redesign & Implementation” and then
“CodeMastery — Finalize UI/UX Implementation, Verification & Local Commit”. The
second instruction approves, for this UI/UX task only: documentation and
repository-structure synchronization, the `frontend/src/app/preview/` structure,
frontend component/test/fixture changes, removal of verified-obsolete assets,
replacement of the browser harness, Playwright configuration and E2E
infrastructure with justified dependencies, and local commits. It excludes changes
to API endpoints or contracts, backend logic, schema, JWT/session policy, security
or authorization rules, deferred contracts, and any push, PR, merge, release or
deployment. The design source is the local, untracked root `DESIGN.md`, revision
`DESIGN-2026-11-06-r1`. These approvals are prospective from that date; no earlier
approval is implied.

<a id="testing-decisions-applied-under-that-authority"></a>

### Decisions applied under that authority

| ID | Decision | Rationale |
| --- | --- | --- |
| UX-R1-T1 | `@playwright/test` 1.63.0 and `@types/node` 22.20.5 as `e2e/` dev dependencies, with a regenerated `e2e/package-lock.json` | One Playwright for E2E and the harness; 1.63.0 matches the browser builds already used by earlier recorded runs (Chromium 153.0.8010.12); `npm audit`: 0 vulnerabilities. No frontend or backend dependency changed. |
| UX-R1-T2 | Disposable local stack in Playwright global setup, deterministic `fixtures/catalogue-fixture.sql`, Instructor created through the API and promoted only in the disposable database | Reruns never depend on a developer database; generated secrets stay out of argv, logs and the repository. |
| UX-R1-T3 | `presentation.browser.cjs` rewritten for the new UI; FE01-only modes retired | The FE01 preview it targeted no longer exists. |
| UX-R1-T4 | `plus-jakarta-sans-latin-wght.woff2` and `public/plus-jakarta-sans-OFL.txt` deleted | No source, test, script or workflow referenced them after the switch to Figtree. Sample-material PDFs that embed Plus Jakarta Sans are unrelated and unchanged. |
| UX-R1-T5 | Design deviations closed in code: My courses tile overflow menu (Leave course / Re-enroll, reusing the approved CT22.membership calls); full-screen confirmation sheet below 600 px; 1.2 s skeleton shimmer, static with reduced motion; Mastery Map nodes 220 × 72 px with a fit-when-readable initial viewport (0.85 floor, a preselected node pulled into view at no less than 0.75); preview navigation per role as specified | Bring the implementation to the specification rather than amend it. |
| UX-R1-T6 | Keyboard focus ring restored on every MUI `ButtonBase` (the global ring lost to ButtonBase's `outline: 0`), with the light ring on the ink header, drawer footer and quiz header | Found by the new harness: contained buttons had no visible focus indicator. |

<a id="testing-fe01-bounded-regression-placement"></a>

## FE01 bounded regression placement

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L2875-L2889).

**Authority and timing.** Project Leader/Owner @chi-thanh-nguyen explicitly
delegated D1–D4 in “CodeMastery — Authorized FE01 Remediation and Professional
Dashboard UI/UX Implementation”, supplied on 2026-10-23 (Asia/Ho_Chi_Minh;
source SHA-256 `8a24e52a354dfaa333f48f8c614b3a8a3d31661f19a6f627a1a921e079b5ee5b`).
The implementing agent selected the following bounded decisions under that
delegation. [PR #99](https://github.com/chi-thanh-nguyen/codemastery/pull/99)
delivered them at merge `89998c6e0be1764ed5ec8fcf101124a369a984f2` on
2026-10-24 at 00:06:34 ICT. The Leader's subsequent instruction “CodeMastery —
Post-Merge FE01 Documentation, Governance and Completion Review”, supplied on
2026-10-24, authorizes this documentation reconciliation. This is a post-merge
correction of synchronization debt, not retrospective satisfaction of the
same-logical-change documentation requirement or retrospective approval of PR #74.
Independent CODEOWNER review and protected integration of this correction remain
required. This existing-document record adds no ADR and leaves ADR001/ADR002,
unrelated CT14 proposals and the remaining CT37 family unchanged.

<a id="testing-fe01-test-tooling-and-historical-harness-replacement"></a>

## FE01 test tooling and historical harness replacement

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L2913-L2954).

**D3 — Bounded verification.** Vitest/jsdom with real React DOM, `act` and controlled
timers avoids a second renderer and keeps production dependencies unchanged. These
versions retain the manifest's `^22.12.0 || ^24.0.0` Node range. The exact additions,
also recorded in [the inventory](../repository-structure.md#bounded-fe01-inventory-additions),
are:

| File under `frontend/` | Coverage |
| --- | --- |
| `src/shared/utils/format.test.ts` | Explicit locale/timezone/precision/rounding, invalid dates, duration boundaries and reconstruction. |
| `src/shared/hooks/useDebounce.test.tsx` | Function identity, Strict Mode, timing/rescheduling, rapid updates and unmount cleanup. |
| `src/shared/components/presentation.test.tsx` | Controlled navigation/current state, zero badges, named loaders, status content, callbacks and confirmation semantics. |
| `src/shared/components/presentation.browser.cjs` | Optional Chromium checks, screenshots, accessibility tree, computed contrast, focus, dialogs, drawers, overflow and reduced motion. Its contents were replaced on 6 November 2026 ([current interface](../testing.md#browser-harness-and-e2e-suite)). |

**Superseded harness interface (6 November 2026).** The paragraph after the
timezone commands records the FE01 harness as it was. That harness and its modes
(`--standalone`, `--test-catalogue-filter`, `--test-auth-focus`, `--test-api-errors`,
`--test-chart-escape`) targeted the retired FE01 preview; the UI/UX r1 record below
replaces them and maps their retained checks.

To reproduce host-timezone checks from `frontend/`, run
`TZ=UTC npm test -- src/shared/utils/format.test.ts` and
`TZ=America/Los_Angeles npm test -- src/shared/utils/format.test.ts`.
The browser script requires a separately available compatible Playwright Node
module and its installed Chromium browser. Neither `npm ci` nor this harness
installs Playwright or downloads browsers. The empty `e2e/` package/configuration
defines no installation or execution command. Build and start `npm run preview`
(or use `npm run dev`); in another terminal, from `frontend/`, substitute actual
paths and the URL printed by Vite:

```bash
npm run test:browser -- "<installed-playwright-module>" "<evidence-directory>" "<preview-url>"
```

Supply the URL explicitly: the harness fallback `http://127.0.0.1:5173/` need not
match Vite's chosen port. It writes screenshots, `browser-report.json` and
`studio-accessibility-tree.yml` to the supplied evidence directory. Retain those
outside tracked source together with the exact revision, environment, commands
and outcomes. The harness covers desktop 1440×900, tablet 1024×768, mobile
390×844/320px and relevant breakpoint boundaries. DOM semantics, Chromium
accessibility output and keyboard checks do not establish actual screen-reader
announcements, full WCAG certification, backend integration or Final E2E delivery.
Report unavailable checks explicitly; successful build/CI is not a substitute.

<a id="testing-ct14-proposal-authority-and-bounded-scope"></a>

## CT14 proposal authority and bounded scope

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3340-L3356).

<a id="testing-authority-and-historical-reconciliation"></a>

### Authority and historical reconciliation

**New selections: PROPOSED_NOT_EFFECTIVE.** On 2026-10-18 (Asia/Ho_Chi_Minh),
the Leader delegated CT14 investigation and technical selection to Codex, with
edits limited to this file and [setup](../setup.md). This is proposal provenance,
not a separate manual Leader review, implementation authorization or test result.
Revalidated on 2026-10-19 against the same live `main` revision and PR #86 head.
New clauses require affected-owner review, explicit Leader approval and protected
integration; effective bounded approvals below remain unchanged.

Inspected baseline: `main` at `754b6511e85bc8a70ef6a4b8fb7b1210c6cbd6b4`;
[CT14 #27](https://github.com/chi-thanh-nguyen/codemastery/issues/27), actual
Maven/test/profile/CI files, approved requirements §6/§8.3, architecture testing
strategy and repository inventory. PRs below link to their actual historical
changes; merge, technical authority and independently verified behavior are
separate facts.

<a id="testing-ct14coverage--placement-ownership-and-prerequisites"></a>

## CT14.coverage — placement, ownership and prerequisites

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3374-L3427).

Paths below are relative to `backend/src/test/java/com/codemastery/`. All named
existing Java paths were inventoried; the two **approved additions** are absent on
this baseline and were selected by ADR002 B5, not newly authorized here. Creating
or editing any test still needs its separate implementation/file authorization.

| Capability and owner | Exact approved location / layer | Oracle, fixtures, prerequisites and independent handoff |
| --- | --- | --- |
| Auth orchestration/password; Auth | `modules/auth/AuthServiceTest.java`; unit | CT01.core canonical email, learner-only registration, unchanged password input, Unicode/code-point and UTF-8 byte bounds, real BCrypt verification and safe failures. Mockito can isolate repositories, but cannot prove uniqueness races or persistence. Generate synthetic test secrets/password inputs locally; QA01 checks actual encoded storage and no disclosure. Internal password helper is initially covered through Auth behavior; no extra utility test file selected. |
| JWT; Auth | `modules/auth/JwtTokenProviderTest.java`; unit | Effective CT01/CT38 fixed algorithm/issuer/audience/claims/expiry and malformed/missing/invalid inputs, including exact expiry boundary. Use explicit instants/inputs through approved callable shapes; do not add a clock API or weaken validation to make tests pass. Current-account lock/role enforcement additionally needs actual Auth data/security integration. |
| Backend security and registration persistence; QA01/Auth | `integration/AuthorizationIntegrationTest.java`; integration | Real configured Auth security components and PostgreSQL, approved selected endpoints and role/resource rules, unauthenticated 401 versus role 403 versus concealed 404, locked or removed account, registration canonical-email conflict including concurrent inserts. Check CT18 safe problems and 401 headers. Prove no denied side effect. Mocked identity/security alone cannot establish this handoff. |
| Catalogue service; Course | `modules/course/application/service/CourseServiceTest.java`; unit, **approved addition** | Effective CT03.catalogue/CT21.catalogue DTO/privacy and syllabus mapping/order, missing/hidden detail equivalence and validated pagination. Isolated repository doubles establish orchestration only; no Auth dependency is required for anonymous catalogue. |
| Catalogue REST/query composition; Course/QA02 | `integration/CourseCatalogueIntegrationTest.java`; integration, **approved addition** | Real PostgreSQL publication filtering before pagination/count, stable title/UUID order and canonical syllabus order, empty/beyond-last page, invalid/default/boundary sizes, unsupported parameters, safe 404 and no hidden fields/content/storage/settings. Exercise actual Course API/advice for REST claims; a repository-only test cannot prove serialization. |
| Course mappings/constraints; QA02/Course | `integration/repository/CourseRepositoryIntegrationTest.java`; integration | V002/accepted scalar mappings, real FK/uniqueness/nullability and approved query predicates. Flush/clear or otherwise force database evaluation before claiming a round trip/constraint; setup and assertions must not merely return cached/in-memory representations. Coordinate catalogue assertions with the preceding row without duplicating identical tests. |
| Local mastery; AD09 with independent CT36/QA14 reviewer | `modules/adaptive/mastery/MasteryCalculatorTest.java`, `modules/adaptive/mastery/MasteryStateClassifierTest.java`; unit | Only effective CT06.prototype/CT24.calculation and exact CT36.I-results table, including unknown versus zero successes, equality, alternate rational policy, invalid/null inputs and maximum-int multiplication. Pure in-memory evidence; no Spring, DB, clock, events, grading or production aggregation prerequisite. Reviewer independently checks arithmetic before accepting results; CT14 creates no new threshold/oracle. |
| Shared infrastructure; SH01 | `support/PageResponseTest.java`, `support/AppConfigTest.java`, `support/CorrelationIdFilterTest.java`; local tests; `integration/SharedRestInfrastructureIntegrationTest.java`; MVC integration | Preserve current delegated tests and their limited boundary above. Real feature security/PG assertions belong to owning integration suites, not invented shared endpoints. Existing `CourseFixturesTest.java` in `modules/course/` establishes structural fixture behavior only. |
| Browser Auth/catalogue and UI; Frontend/QA07 | Existing Auth/catalogue clients/pages, read-only browser protocol; no new test file | NC-EVIDENCE-MODE requires actual browser → REST → PostgreSQL plus redacted query evidence and hidden-course contrast, memory-only session/reload/401/403 behavior under effective policies, safe English validation/errors and responsive presentation. Actual FE03/FE07, AU06/CO05 and consumed configuration are execution prerequisites; doubles allow preparation only. Record localhost integration separately from DP03 external access. |
| Final/selected Stretch; owning modules and QA | Existing files listed below; unit/integration and conditional E2E | Map required behavior to these inventories now; behavior, fixtures and expected outcomes must first be approved by their owning contracts. Unimplemented and unselected cases remain explicit coverage gaps; they do not block independently approved Interim units. |

The remaining approved inventory is preserved, without selecting new behavior:

- Course enrolment/progress: `modules/course/application/service/EnrollmentServiceTest.java` and
  `modules/course/LessonProgressServiceTest.java`; CT22 owns mutation/resume semantics.
- Assessment: `modules/assessment/AttemptServiceTest.java`,
  `modules/assessment/QuizGradingServiceTest.java`,
  `modules/assessment/SubmissionServiceTest.java`; consumed lifecycle,
  exact-mask grading and manual-submission policies precede assertions.
- Adaptive graph/settings/routing/listener/scenarios:
  `modules/adaptive/skillgraph/SkillGraphTest.java`,
  `modules/adaptive/mastery/AdaptiveSettingsServiceTest.java`,
  `modules/adaptive/mastery/MasteryUpdateServiceTest.java`,
  `modules/adaptive/mastery/PlacementDiagnosticServiceTest.java`,
  `modules/adaptive/decision/AdaptiveDecisionEngineTest.java`,
  `modules/adaptive/decision/NextLessonResolverTest.java`,
  `modules/adaptive/decision/PracticeDifficultySelectorTest.java`,
  `modules/adaptive/listener/QuizSubmittedEventListenerTest.java`, and
  `modules/adaptive/evaluation/AdaptiveProfileScenarioTest.java`.
  CT05/CT06/CT07/CT08/CT24/CT36/CT40 supply their consumed policies and interfaces.
- Integrated Adaptive/atomic progress: `integration/AdaptiveLearningFlowIntegrationTest.java`
  and `integration/MasteryProgressTransactionIntegrationTest.java`; QA03/QA04 verify actual
  cross-module effects and commit/rollback, with CT08/CT22 authorization.
- Interaction/Admin: `modules/interaction/DeadlineReminderSchedulerTest.java`,
  `modules/interaction/NotificationEventListenerTest.java`,
  `modules/admin/UserManagementServiceTest.java`;
  feature policy, time/event inputs and approved access rules precede execution.
- Playwright locations remain `e2e/playwright.config.ts`,
  `e2e/fixtures/auth-fixture.ts`, `e2e/tests/learner-flow.spec.ts`, and
  `e2e/tests/adaptive-flow.spec.ts`, relative to the repository root. CT34 owns runner/fixtures;
  CT19/CT35 own selected cases, FE24–FE26 their implementation and QA08 actual
  execution. Existing empty package/config files supply no command. Frontend
  automated unit/component-test placement and framework outside the
  [bounded FE01 grant](verification-and-evaluation.md#fe01-bounded-regression-placement) remain
  unapproved by this proposal.

<a id="testing-isolation-and-feature-configuration-selections"></a>

## Isolation and feature configuration selections

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3429-L3472).

Retain the existing singleton and profile unchanged. Prefer per-test Spring
rollback for synchronous persistence work that actually joins the test-managed
transaction; this is simpler than global truncation or a fresh container per
class. Force the relevant flush/commit boundary when the assertion depends on
constraints or commit behavior. Do not claim rollback of a test transaction
proved a successful commit, an asynchronous effect or a production transaction.

For real HTTP, separate transactions, concurrent inserts or asynchronous work,
the test owner must explicitly track created IDs, wait for work to finish, and
clean up owned records in fresh committed transactions in FK-safe order, including
failure paths. Do not leave late work mutating the shared database after cleanup.
If deterministic cleanup cannot be demonstrated, stop that suite until separately
authorized isolation is available; do not truncate shared tables, disable FKs or
reset Flyway. Thread-bound transactions do not roll back work on other threads;
avoid preemptive timeouts that move such tests outside their transaction.

Tests must arrange their own synthetic inputs and not require test-class order,
pre-existing developer data or another test's success. Keep the current execution
configuration; database-mutating tests sharing the singleton must not be made
parallel without an explicit isolation decision. A fresh JVM has a fresh
container, not a fresh database per test. Context caching is not database cleanup;
`@DirtiesContext` neither replaces cleanup nor owns container shutdown.

Reuse `CourseFixtures` for explicit representations; it supplies neither valid
business defaults nor database loading/reset. Use ADR002 CT15.I-data only when
that selected versioned dataset is actually consumed and reviewed; never run its
loader implicitly in every test or write seed data into migrations. Pure mastery
counts/policy require no DB dataset. Final scenario JSON remains governed by
CT15/CT36, not an assumed approved oracle merely because a filename exists.

Keep `application-test.yml` scheduler suppression and dynamic datasource values.
Feature tests that actually consume JWT settings generate a fresh 32-byte key,
encode it as 64 hex characters and apply effective CT01/CT38 validation; malformed
config cases use synthetic rejected values without leaking them. Do not globally
require JWT/storage configuration for unused features or replace real security
with permissive stubs in claimed authorization tests. No storage configuration,
MinIO testcontainer, new credentials policy or feature mock is approved here:
unit doubles must be labelled, and real storage evidence requires CT09 policy,
existing abstraction and separately approved test configuration/placement. That
storage-specific gate does not block independent Auth/catalogue/mastery tests.
Listening-server HTTP configuration is also a separately authorized test-specific
choice; the unchanged shared base uses MOCK and does not start a server.

<a id="testing-evidence-alternatives-and-consumer-gates"></a>

## Evidence, alternatives and consumer gates

Original record: [TESTING clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#L3474-L3512).

Select layer-specific evidence instead of a single large mocked suite: mocks
cannot prove PostgreSQL constraints, MVC dispatch cannot prove browser networking,
and browser screenshots cannot prove every server denial. Preserve manual
independent Interim browser verification instead of introducing a runner now;
Playwright and mandatory automated Final E2E remain obligations. Retain exact
existing test locations rather than duplicate suites or extra frameworks. No
coverage percentage, fixed timeout or new script is selected.

| Relationship | Exact consumed prerequisite and retained owner |
| --- | --- |
| CT06 ↔ CT14 | CT14 places and isolates tests; CT06 owns mastery/enablement policy. The parallel CT06 proposal is not an effective oracle. Production/settings tests wait for their specific approved policy and CT40 boundary, not closure of prototype testing. |
| CT24 ↔ CT36 ↔ AD09 | CT24 owns callable types; CT36 owns independently reviewed oracles; AD09 owns its two tests. QA14 reproduces actual reviewed results and limitations rather than authoring duplicate tests. |
| CT40 / CT07 / CT08 / CT22 | Structural lookup, routing and events/atomic mutation remain their owners' decisions. Test through approved producer/consumer boundaries; do not authorize internal cross-module imports for convenience. |
| QA01 / QA02 / QA07 | Each owns its actual security, persistence or browser verification. CT14 coverage approval is a plan, not verification or authorization to edit their files. |
| CT20.I / NC-EVIDENCE-MODE / DP03 | Independent local arithmetic, actual Auth/catalogue integration and independent external access are separate evidence items. Local Compose health, compilation and CI alone satisfy none of the missing feature claims. |
| CT34 / CT19 / CT35 / CT39 | Runner/fixtures, selected E2E cases and optional clock behavior stay deferred to their owners. This proposal adds no dependency or interface to resolve them. |

Each reported case must identify effective contract/oracle revision, implementation
commit, test name or manual step, exact command, runtime/browser/OS and applicable
DB/image/configuration, synthetic input provenance, expected and observed result,
execution time/tester, adverse cases and failures. Retain redacted Surefire/Failsafe
XML and relevant logs; never attach credentials, bearer tokens, unredacted account
records or full secret-bearing configuration. Independent CT36 arithmetic review
and reproduction require someone other than the implementation/oracle author,
with reviewer identity/time recorded. Reports label unexecuted, blocked, failed,
passed-local and independently verified separately; no result is claimed here.

Require Leader/shared-harness, Auth, Course, Adaptive and Frontend/QA review for
consumed placements and evidence; Assessment/Interaction/Admin owners review
applicable Final handoffs. Existing CODEOWNERS and required checks/last-push review
remain in force. Where PR author is the sole documentation CODEOWNER, use a
compliant independent contributor-authored/pushed review path; no bypass is
approved. This documentation proposal changes no code, test, dependency, migration,
runner, configuration, test result or academic evaluation evidence.

Framework references: [Spring test-managed transactions](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/tx.html)
and [Testcontainers singleton lifecycle](https://java.testcontainers.org/test_framework_integration/manual_lifecycle_control/).

<a id="adr002-ct15i-data--delegated_approved"></a>

## CT15.I-data — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L132-L143).

Use a versioned English synthetic dataset interim-v1. UUIDv5 using standard URL namespace and name https://codemastery.test/interim-v1/<logical-key>. Identities: user/instructor, instructor@example.test, Instructor Demo, instructor/active; user/learner, learner@example.test, Learner Demo, learner/active. No seeded Administrator or real person. Courses course/intro=Introduction to Programming and course/practice=Programming Practice published; course/draft=Instructor Draft unpublished, all owned by synthetic instructor. Set adaptive_enabled=false and adaptive_settings=NULL; draft publication_status=hidden; published lesson publication_status=published. Each published course has fully course-qualified keys <course-key>/chapter/1 Getting Started and <course-key>/chapter/1/lesson/1 Concepts, <course-key>/chapter/1/lesson/2 Practice, positions1/2; course descriptions Demo course for the Interim catalogue, prerequisiteDescription No prerequisites. Other required lifecycle fields/timestamps are supplied explicitly by the versioned seed generator, fixed2026-10-11T00:00:00Z where schema consumes timestamps. Use existing sample-data/seed files, not migrations; generate password hashes locally from operator-supplied synthetic runtime password satisfying CT01. No committed plaintext/hashes/real credentials. Explicit transaction loader skips exact matching rows and stops on conflicting IDs/content; no reset/truncate/overwrite. Pure mastery fixtures are independent in-memory approved counts/policies, not learner DB records.

Rationale: Deterministic IDs and hidden/published contrast enable repeatability and privacy checks; reserved .test names prevent contact with real accounts. Runtime credentials avoid a public fixed demo secret.

Alternatives considered: Large sample packs and file materials introduce licensing/storage scope. Checked-in known passwords or opaque unknown hash generation harms access/security. Auto-loading production seeds from migrations changes schema/data ownership.

Owner: Auth @duyduyit; Course @TamiaoNguyen; Leader coordinates data/QA. Consumers: CT15, SD01, SD02, QA13, QA01, QA02, QA07, QA14. Checkpoints: ['SD01.I-min', 'SD02.I-min', 'QA13.I-data if selected', 'QA01/QA02/QA07 consumed fixtures'].

Deferred: Actual dataset/generator/loader implementation and independent fixture review; protected materials/Final samples and real external accounts.

<a id="adr002-ct14interim--delegated_approved"></a>

## CT14.interim — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L144-L181).

Retain Boot-managed JUnit Jupiter6/Mockito, Maven Wrapper, existing disposable PostgreSQL test harness, rollback/explicit cleanup for committed HTTP/thread work. Auth unit tests in existing AuthServiceTest.java and JwtTokenProviderTest.java; extracted internal password utility covered through Auth service behavior initially, separate test files require approved path decision. Course service unit tests in backend/src/test/java/com/codemastery/modules/course/application/service/CourseServiceTest.java and repository/access/pagination PostgreSQL integration in backend/src/test/java/com/codemastery/integration/CourseCatalogueIntegrationTest.java; these two precise test-file additions within existing approved test subtrees are approved as B5 placement decisions for a later separately authorized implementation task; backend authorization in existing integration/AuthorizationIntegrationTest.java. Pure mastery tests in existing mastery/MasteryCalculatorTest.java and MasteryStateClassifierTest.java, no DB/event/clock. Existing feature unit tests plus approved integration harness support catalogue; do not put unrelated tests into EnrollmentServiceTest. QA07 independent browser protocol proves browser→REST→real PG and hidden course filtering; unit tests alone do not. Cover password15-codepoint/72-byte boundaries, Unicode, canonical-email races, invalid JWT claims/expiry/locked account, no token persistence,401/403, pagination1/100/invalid/end, hidden404, DTO privacy and exact mastery boundaries. No new framework, threshold coverage percentage or invented script.

**Placement amendment — 2026-10-26 (Asia/Ho_Chi_Minh).** The Project Leader
manually relocated `CourseServiceTest.java` from
`backend/src/test/java/com/codemastery/modules/course/CourseServiceTest.java` to
`backend/src/test/java/com/codemastery/modules/course/application/service/CourseServiceTest.java`
and explicitly instructed Codex to verify the new location and update the
corresponding documentation. This instruction supersedes only the original
CT14.interim location for this file and the directory/package mismatch allowance
in the CT14 Final coverage record in [testing.md](../testing.md#f1--approved-course-access-regression-specification-for-final-consumers).
The source path now matches its declared
`com.codemastery.modules.course.application.service` package, preserving direct
access to the two package-private Course assertions. The test contents are
unchanged. Existing test responsibilities, production visibility, CODEOWNERS,
other contract dispositions and protected review requirements remain unchanged;
this placement correction establishes no test result or broader approval.

**Enrollment test placement amendment — 2026-10-29 (Asia/Ho_Chi_Minh).** During
“CodeMastery — Comprehensive Review, Remediation and Direct Update of PR #114”,
the Project Leader explicitly instructed: “Retain the relocation; I authorize
this bounded placement correction and matching documentation”. This authorizes
`backend/src/test/java/com/codemastery/modules/course/application/service/EnrollmentServiceTest.java`
in place of `backend/src/test/java/com/codemastery/modules/course/EnrollmentServiceTest.java`.
Only this test's placement is superseded; its existing application-service package,
package-private access, test responsibilities and Course CODEOWNERS are preserved.
This approval grants no new enrolment policy, production visibility, dependency,
verification result or waiver of protected review.

Rationale: Layered evidence matches the approved test strategy and distinguishes local arithmetic from persistence/browser/deployment behavior. Test scope follows consumed capabilities, not whole-Issue blocking.

Alternatives considered: Mocks do not prove PG constraints; browser screenshots do not prove every API denial. A new frontend runner adds dependency/scope approval; fabricating commands for currently empty E2E files is misleading.

Owner: Leader, feature test owners, Frontend and Adaptive reviewers. Consumers: CT14, SH01, AU03, AU04, CO04, CO05, FE03, FE07, QA01, QA02, QA07, QA14. Checkpoints: ['CT14.interim', 'CT14.coverage', 'selected local-complete', 'QA01/QA02/QA07/QA14 selected plans'].

Deferred: No other new test locations approved; actual test runs/feature implementation and independent review remain gates.

<a id="adr002-ct36i-results--delegated_approved"></a>

## CT36.I-results — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L182-L193).

INTERIM_ONLY_DELEGATED_APPROVAL for prototype oracle. Record explicit inputs/policy/expected state for0/0 Unknown;0/1 Weak;1/2 Learning;49/100 Weak;50/100 Learning;74/100 Learning;75/100 Mastered;100/100 Mastered. Alternate policy weak1/3/mastered2/3:1/3 Learning,2/3 Mastered. Reject negative counts, successes>answers, zero/negative threshold denominator, unordered/equal/out-of-range thresholds, nulls. Counts2147483647/2147483647→Mastered exercise overflow boundary. Expected outcomes are self-authored arithmetic, not independently verified. Before accepted Interim results: reviewer other than implementation/oracle author checks arithmetic and boundary table, actual test execution records command/revision/environment/stdout/result, reviewer signs identity/time and reproduces independently. Preserve adverse cases and failures. No claimed implementation run in this contract task.

Rationale: An explicit oracle enables independent reproduction and catches boundary errors; separating authorship/review avoids circular verification.

Alternatives considered: Golden values copied from the calculator are circular; quiz grades are not mastery oracles. Full integrated adaptive evaluation is stronger but belongs to selected Stretch/Final, not a prerequisite for preparing independent local cases.

Owner: Adaptive @thanhtran0311, Leader and scenario reviewers. Consumers: CT36, AD09, QA14, DO03. Checkpoints: ['CT36.I-results', 'AD09 selected tests', 'QA14.I-minimum', 'DO03 advanced-evidence'].

Deferred: Actual independent reviewer, actual executed implementation results, full Final adaptive metrics/datasets/baselines.

<a id="adr002-nc-evidence-mode--delegated_approved"></a>

## NC-EVIDENCE-MODE — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L194-L205).

Minimum evidence uses backend automated unit/PG tests plus an independently performed manual browser protocol for real Auth and catalogue; record browser/OS/revision/API and redacted PG query evidence with timestamps and outcomes. Local mastery requires independently reviewed expected outputs and actual execution. External access is a separate independently verified gate. Playwright remains approved Final E2E framework; this selection is not a waiver of required testing or Final E2E delivery.

Rationale: Executable targeted evidence avoids pretending an empty E2E skeleton is a complete test suite. Independent manual checks supplement, rather than replace, automated backend tests.

Alternatives considered: Mocked UI, CI green alone or localhost health cannot prove the selected integrated flow. Requiring every Final E2E journey blocks a valid bounded Interim; omitting all browser verification leaves the real integration claim unsupported.

Owner: Frontend @heizseung, QA capability owners and Leader. Consumers: CT20, CT14, QA07, QA14, DO03. Checkpoints: ['QA07.selected.plan', 'QA14.I-minimum', 'DO03 verification evidence'].

Deferred: Actual tester/contributions/results; automated frontend/E2E setup and Final strategy remain.

<a id="adr002-sd01sd02-sample-data-completion--delegated-approval-30-october-2026"></a>

## SD01/SD02 sample data completion — delegated approval, 30 October 2026

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L411-L652).

Revision `CT15-SD-2026-10-30-r3` is **LEADER_APPROVED**.
Authorization: Project Leader @chi-thanh-nguyen's explicit “CodeMastery — Complete
SD01 and SD02 Implementation with Delegated Technical Authority” task, 30 October
2026 (ICT), delegates selection and technical approval of the decisions directly
necessary to complete SD01 #59 and SD02 #60, including their CT15, CT09, CT14 and
CT01 blockers, and authorizes their implementation and documentation. The
delegated technical authority was exercised through AI-assisted development. This
is a new approval: no clause below was
effective earlier, and no CT15, CT09 or CT14 family is approved as a whole. It is
not a CODEOWNER review, QA13 acceptance, Issue closure or protected merge. The
Leader withheld production seeding (forbidden), real credentials, deployment,
repository-protection changes and merge.

**Revision history.** r1 was published on PR #116 at `dca2d11` on 30 October 2026.
r2, the same day, follows the Leader's “Final SD01/SD02 Remediation and Direct PR
#116 Update” instruction, which confirms permission to use and modify the sample
slides. r2 replaces the M2 slide decision only; T1–T3, M1 and V1 are unchanged.
r3, the same day, remediates an independent review of r2 (head `f79ff6f`): T1 adds
the explicit READ COMMITTED requirement, and M2 corrects the slides' identifier
explanation. T2, T3, M1 and V1 are unchanged; V1's file gains regression cases at
its approved path.

<a id="adr002-preserved-baseline-and-clarifications"></a>

### Preserved baseline and clarifications

CT15.I-data above is unchanged and remains the authority for the Users, Courses,
Chapters and Lessons. Its unspecified fields are fixed as follows; these are
clarifications, not changes:

- The Course description and prerequisite text apply to all three Courses,
  including the hidden draft, because V002 requires a description.
- Only the two published Courses have the Chapter/Lesson structure. The hidden
  draft has none.
- Lesson `content_markdown` is NULL. Text materials carry the instructional text;
  data-model.md already allows Markdown to be absent when materials supply content.
- No V001/V002 column stores a timestamp, so the fixed-timestamp clause has no
  consumer.
- The committed SQL is the versioned generator output. IDs are precomputed UUIDv5
  literals, because PostgreSQL computes SHA-1 UUIDv5 only through an extension and
  none is added. The verification test re-derives every ID independently.

`sample-data/seed/02-course-python-fundamentals.sql` is the approved inventory
location; it does not rename the approved Courses. A Final Python Fundamentals
Course coupled to SD03 skill mapping remains CT15.final scope.

The unmerged `feature/course-sample-data` draft (`590836a`, no PR) was evaluated
and not adopted. Its content is Vietnamese, its IDs are not CT15 UUIDv5 values, it
skips conflicts silently with `ON CONFLICT DO NOTHING`, and its file row stores a
repository path as an object key. Only its slide bytes are adopted (M2).

<a id="adr002-t1--ct15target-guard-trusted-disposable-target-verification"></a>

### T1 — CT15.target-guard: trusted disposable-target verification

**Selected.** Each seed checks two independent factors inside its transaction,
before any lock, temporary table or write:

1. **Expected cluster identity.** The operator supplies
   `seed_target_system_identifier`, read out-of-band from the target server's
   control file with `pg_controldata`, not over the seed's SQL connection. The seed
   compares it with `pg_control_system().system_identifier` of the server it
   reached. The 64-bit identifier is generated at cluster initialization and cannot
   be set through SQL. A tunnel, stale `PGHOST`, wrong port or another developer's
   database therefore mismatches.
2. **Disposable-target attestation.** The database must store the database-wide
   setting `codemastery.seed_target = 'disposable:<system identifier>'`, created
   deliberately by its owner or a superuser when the disposable database is set
   up. The seed reads `pg_db_role_setting` for the current database and role 0.
   It does not read `current_setting()`, so `PGOPTIONS`, session or role-scoped
   values cannot impersonate the attestation. Binding the identifier invalidates a
   copied setting or a dump restored into another cluster.

A missing, malformed, unavailable or mismatched identity, or a missing or
mismatched attestation, stops psql with status 3 before the seed locks any table.
The transaction never commits.

**Transaction isolation (r3).** Each seed begins with `BEGIN ISOLATION LEVEL READ
COMMITTED`. The guard runs the transaction's first query before the serialization
lock. Under an inherited `REPEATABLE READ` or `SERIALIZABLE` default, that query
fixed the snapshot, so a loader that waited on the lock kept reading pre-commit
data and failed with a duplicate key or serialization error, although the other
loader had committed identical rows. Under READ COMMITTED, every statement after
the lock sees committed rows. The guard still precedes every lock and write, and no
database, role or session default is changed. Later seed files must keep this order:
explicit READ COMMITTED, then the guard, then locks, then reads and writes.

**Operational prerequisites.** psql 15 or later (`\getenv`); local administrator
access to read `pg_controldata` and run `ALTER DATABASE` on the disposable
database. A shared, staging or production database must never receive the
attestation; attesting one is a prohibited act, not a configuration choice. The
CT17 deployment flow never creates it.

**Alternatives rejected.** Database names, hosts, ports and environment labels are
coincidental or spoofable; an SSH tunnel makes a remote server look local. An
operator confirmation flag is an unsupported assertion. The system identifier alone
identifies the cluster but does not show that it is disposable. The attestation
alone shows disposability but not that the connection reached the intended server.
A marker table or schema adds a relation that the CT17 drift checks would reject
and that Flyway does not own. An application-side guard does not apply, because the
seeds run through psql.

**Residual risk.** A privileged operator who deliberately attests a non-disposable
database defeats the control. The guard prevents accidental targeting, not
intentional misuse by an administrator.

<a id="adr002-t2--ct15inputs-input-delivery"></a>

### T2 — CT15.inputs: input delivery

The PR #112 psql-variable inputs remain valid. When a variable is unset, `\getenv`
reads `CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER`,
`CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH` or
`CODEMASTERY_SEED_LEARNER_PASSWORD_HASH`. The environment is the documented path:
its values do not appear in process argument lists, and `docker compose exec -e
NAME` forwards a value without a command-line copy. These are per-invocation
operator inputs, not runtime configuration, so `.env.example` is unchanged.

<a id="adr002-t3--ct01-provisioning-hash-generation"></a>

### T3 — CT01 provisioning: hash generation

Hashes are generated with the backend's own Spring Security
`BCryptPasswordEncoder($2B, 14)`, the library and version used by AuthService. The
generator runs in JDK `jshell` on the backend runtime classpath, which the Maven
Wrapper resolves into ignored `backend/target/`. The password is read without
echo, passed through the environment and limited to CT01's 15 code points and
72 UTF-8 bytes. No dependency, script file or committed secret is added.
Alternatives: `htpasswd` emits `$2y$`; Python `bcrypt` adds a tool dependency;
`pgcrypto` needs an extension, emits `$2a$` and sends the plaintext through SQL.

<a id="adr002-m1--ct15sd02-materials-relational-text-materials"></a>

### M1 — CT15.SD02-materials: relational text materials

Additive text LearningMaterial rows use logical keys `<lesson-key>/material/<n>`
in the same `interim-v1` namespace:

| Logical key | ID | Title | Visibility |
| --- | --- | --- | --- |
| `course/intro/chapter/1/lesson/1/material/1` | `a1bb3d63-1519-5ab6-87dc-8a4468f82022` | What a Program Is | published |
| `course/intro/chapter/1/lesson/2/material/1` | `7ca42bd5-0c62-53d6-9cb2-d614cb4a8a59` | Practice: Variables and Output | published |
| `course/practice/chapter/1/lesson/1/material/1` | `8e74fd91-2b8e-5f74-ae12-32cb310de9c5` | Breaking a Problem into Steps | published |
| `course/practice/chapter/1/lesson/2/material/1` | `05368d30-9616-575e-b680-9e1614e22566` | Practice: Trace and Fix Short Programs | published |
| `course/practice/chapter/1/lesson/2/material/2` | `500fddc5-eed2-588c-b39a-f82adc3d24ca` | Instructor Notes | hidden |

They need no storage. Their English text is original synthetic content written for
this dataset with AI assistance under this delegation; it contains no third-party
text. The hidden row under a published Lesson provides CT03 material-read
concealment contrast. Materials have no position column; consumers must not infer
an order beyond Lesson ancestry. The same exact-match, conflict-stop and
no-overwrite loader rules as CT15.I-data apply.

<a id="adr002-m2--ct15sd02-slides-and-the-ct09-file-material-boundary"></a>

### M2 — CT15.SD02-slides and the CT09 file-material boundary

**Permission.** On 30 October 2026 the Project Leader and the contributing team
member confirmed that the sample slides were prepared for CodeMastery with AI
assistance, and that using and modifying them is authorized for project use,
adaptation, teaching demonstrations, testing and academic evaluation. No
open-source licence, public-domain status or unrestricted third-party
redistribution right is claimed.

**r1, superseded.** r1 adopted the exact bytes of `348d2c2` (git author Nguyen Anh
Tai, 24 October 2026; SHA-256 `d0a31377…6f7d8f`; 11 pages) without edits, and left
the licensing statement and the title-slide instructor attribution open.

**r2 decision: replace the PDF with a corrected revision.** A page-by-page review
found these defects, which the confirmed permission allows the team to correct:

- Both knowledge-check answer pages highlighted the wrong option: `user-profile-id`,
  an invalid identifier, instead of `max_connection_timeout`, and `40` instead of
  `15`.
- The title slide named an instructor (“Mr Dam Vinh Hung”) and a course code
  (“PY101”) without a verified basis.
- Slide 3 described chained assignment as binding names to “the same immutable
  object”, which contradicts the mutable-list example on slide 5. The quoted
  unpacking error message did not match Python 3.12, and slide 2 said that
  reassignment “creates a new object”.
- A stray “SL” prefix appeared in four headers, the 11 pages carried “Slide n of 7”
  numbering, and the footers were inconsistent.

The revision, version 2026.2, keeps the contributor's lesson structure, titles,
examples and visual design. It corrects the defects above, adds an explained answer
page for each question and a suggested fix for the exercise, and attributes the
material to the “CodeMastery Project Team” with an AI-assistance statement. Every
Python claim was executed; the keyword count and error message were checked on
Python 3.12.

The r2 result had SHA-256
`f9827139bf01b136430f727bc79773298414647df1a5ac49cb4e2e31710f381f`.

**r3 correction.** Slide 4 listed the ASCII letters a–z and A–Z as Python's
mandatory identifier characters. Python 3 identifiers also accept non-ASCII Unicode
letters (PEP 3131). Version 2026.3 states the actual rule, with `café` and `naïve`
as valid names, and moves the ASCII-only practice into the recommendations, citing
PEP 8's requirement of ASCII identifiers in the standard library. Both examples and
the leading-digit rule were checked on Python 3.12.16. Only slides 1 (the version
label) and 4 changed; the other ten pages are pixel-identical to r2 at 90 dpi.

Result: 12 pages of 960 × 540 pt, PDF 1.4, not encrypted, no forms or JavaScript,
SHA-256 `c4b05622b87a9b45e46563a87fba220e27c7da6a89340cd0c3f409bcadb9935d`,
document author “CodeMastery Project Team”. It embeds only Plus Jakarta Sans (SIL
Open Font License 1.1, already used by the frontend) and PT Mono (ParaType Free
Font License, which permits embedding in documents). It contains no third-party
images, logos or text beyond the two cited Python Software Foundation references.
The original contribution remains available in git history at `348d2c2` and its
cherry-pick `4499ca8`.

**No file-material row is seeded.** CT09 is deferred, the backend `FileStorage` and
`S3FileStorage` are empty scaffolds, and the CT17 runtime matrix denies the
learning-material payload columns. A row would therefore be an inaccessible
reference even if the object were uploaded. The future row's identity is reserved:
`course/intro/chapter/1/lesson/1/material/2` =
`045fe941-10fd-5916-98ad-04f06a6edfc7`, type `file`, original filename
`sample-slides.pdf`. Approved ordering rule: upload the object and verify its
SHA-256 against the committed file first, then add the relational row in a later
seed revision, never the reverse. Object-key format, bucket layout, access,
lifecycle and delivery remain CT09 decisions.

No external-video row is seeded. No approved URL exists: a `.test` URL would be a
dangling reference, and a real third-party URL needs its own provenance and
availability approval.

<a id="adr002-v1--ct14-placement-seed-verification-test"></a>

### V1 — CT14 placement: seed verification test

Approved addition:
`backend/src/test/java/com/codemastery/integration/SampleDataSeedIntegrationTest.java`.
It runs under Failsafe and the CI Backend job through the existing
`AbstractIntegrationTest` harness. It executes the committed seeds with the real
psql inside the Testcontainers PostgreSQL container, in fresh Flyway-migrated
databases, and reads the result back through the Auth and catalogue REST consumers
on the harness database, removing its rows afterwards. For this file only, it
supersedes QA13's note that no dedicated seed verification test exists in the
approved inventory. No CODEOWNERS rule matches the path, as for
`CourseCatalogueIntegrationTest` and `EnrollmentIntegrationTest`; CODEOWNERS is
not changed here.

<a id="adr002-consumers-unchanged-scope-and-remaining-gates"></a>

### Consumers, unchanged scope and remaining gates

Consumers: SD01, SD02, QA13 (QA13.I-data), QA01/QA02/QA07 where their approved
plans select this dataset, and DO01 guides. Unchanged: V001–V006, application code,
CT01 policy, the CT17 privilege matrix, CODEOWNERS, `.env.example`, CT15.final
(skills, questions, profiles, Final Course content) and every other disposition.

Remaining gates: the CT09 file-material slice and actual MinIO provisioning; QA13
execution on the team's verification environment; CODEOWNER reviews and protected
merge.
Execution evidence is recorded in
[testing.md](../testing.md#sd01sd02-seed-verification--30-october-2026) and the
operator procedure in [sample-data/README.md](../../sample-data/README.md).

<a id="adr006-8-shared-errors-acceptance-oracles-and-remaining-gates"></a>

## Shared errors, acceptance oracles and remaining gates

Original record: [ADR006 §8](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L365-L417).

All new operations reuse CT18.minimum ProblemDetail and PageResponse, JSON DTOs,
safe no-store protected responses and CT16 shared transport. Protected identity
admission precedes malformed UUID/body validation; preserve CT03's exact role,
hidden-resource, owner/membership and descendant precedence. 401 invalid/current
locked account; 403 wrong role or published non-owner/missing membership; 404 safe
missing/hidden/foreign scoped resource; 400 malformed/unknown/duplicate input or
invalid order permutation/payload; 409 representable-position exhaustion; safe 500
provider/transaction/invariant failure. Null internal arguments are caller errors,
not HTTP resource absence. No new exception class or status family; use existing
ResourceNotFoundException, AccessDeniedException and BusinessRuleException(400/409).
Public CT02 errors and enumeration/locked behavior follow §9, not the protected
resource 401/403/404 table. No 204 operation is introduced, avoiding any extension of B1's five-operation
no-content approval. These operations return their JSON representation after commit.

The following are **specified deterministic oracles, NOT_RUN against implementation**.
They are downstream requirements, not execution evidence or new CT14 placement approval.

**CT37.embed r2 amendment — 6 December 2026.** The Leader's PR #344 delegation
supersedes only B2-O10's explicit activation/no-pre-play-request clause under the
[owning embed decision](frontend.md#native-lazy-player--ct37-embed-2026-12-06-r2).
Other B2 oracles and retained URL, accessibility, viewport, fallback and Markdown
security checks remain effective.

| Oracle | Input / required outcome |
| --- | --- |
| B2-O01 | Published Lessons A/B/C and hidden D; A completed, B mastery-skipped+completed → C=2,total=3,66%,next=C; D never counted. Zero published → 0/0,0%,false,null. All three → 100%,true,null. |
| B2-O02 | Missing row versus false/false both incomplete; manual true repeated produces one row and preserves skip=true. Manual false/skip/foreign user fields → 400, no write/mastery call. |
| B2-O03 | Complete last Lesson then publish incomplete Lesson → ACTIVE; hide that Lesson → COMPLETED; hide all → ACTIVE; LEFT unchanged. Leave/rejoin still returns ACTIVE without recomputation. |
| B2-O04 | Barrier-based completion/leave and completion/publication races serialize on Course root; failure after write rolls back flags/status; another Course proceeds independently. No sleeps as ordering proof. |
| B2-O05 | First resume null; visit B then A → A; invalid foreign/hidden visit denied and pointer unchanged; later hiding A returns null pointer plus canonical next, without deleting stored A. Reads/prefetch/Instructor preview never write. |
| B2-O06 | Self ACTIVE/published paginated summary has exact counts and title/UUID order under a coherent snapshot; no foreign/LEFT/hidden/COMPLETED rows or N+1 frontend calls; existing My Courses payload unchanged. |
| B2-O07 | Owner creates hidden Course/Chapter/Lesson/text/video; published non-owner 403, hidden non-owner 404, Administrator 403, locked 401. Foreign child 404 without foreign IDs. Learner sees only published Lesson/material, never file payload. |
| B2-O08 | Full reorder swaps occupied positions atomically; duplicate/missing UUID 400, foreign child 404; append overflow 409; failure restores original order. Identity/parents and CT40 projection shape remain unchanged. |
| B2-O09 | Publishing unmapped Lesson shares B1 guard, can invalidate effective readiness and cannot change stored settings/history/mastery. Settings NOWAIT versus authoring respects B1 409/no-partial-write semantics. |
| B2-O10 | Accepted canonical nocookie URL; reject subdomain suffix/userinfo/ports/%/backslashes/query/fragment/script/raw iframe. Under CT37.embed r2, a native lazy iframe may make necessary pre-play provider requests, without autoplay or protected application data. Accessible native controls, minimum viewport and provider-error/watch-link fallback remain; Markdown raw HTML stays literal. |
| B2-O11 | Global resume filters/ranks only recorded valid ACTIVE visits under §7.2; time/pointer rollback is atomic. CT02 oracles B2-O12–O16 below remain separate from existing Auth tests. |

Tests belong in already approved inventories only: Course service/progress unit
tests and existing Course/Enrollment integration suites where their approved scope
permits, plus frontend tests in existing owning suites. Any necessary new file or
expanded CT14 allocation needs separate approval; none is smuggled into this batch.
Real PostgreSQL constraints/locks/rollback, current Auth, browser transport/rendering,
provider playback, runtime database privileges and independent owner/QA review must
be verified before implementation acceptance. In particular CT17's current runtime
matrix does not grant these new Course writes: a later authorized privilege scope
is a deployment gate, not permission to run against a live database now.

Project Approval is checkpoint completeness, Readiness is slice eligibility, and
Status is workflow. The original 9 November Batch 2 handoff kept its records
pending protected integration; the [Batch 2 authority record](course.md#adr006-1-authority-baseline-and-exact-scope)
identifies the scope and later integration context. A defined local implementation
slice can be Bounded while whole-Issue Admin/file/event/atomic
or producer gates remain blocked; no consumer is made Ready merely by this record.
All original Issue content is retained except evidenced checkbox completion and
dated appended history. Codex authored these decisions and documentation with AI
assistance; no AI service is added to the application. Validation results are
reported in the PR; no implementation/integration results are claimed here.

<a id="adr007-14-deterministic-acceptance-obligations-and-retained-gates"></a>

## Deterministic acceptance obligations and retained gates

Original record: [ADR007 §14](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L508-L559).

At the 9 November 2026 approval, these oracles were **specified, NOT_RUN**.
Actual later execution must be established from revision-bound [testing evidence](../testing.md),
not inferred from this oracle inventory. Existing approved
Assessment AttemptServiceTest/QuizGradingServiceTest and integration suites may be
used within their authorized scopes; no new test file, CT14 global allocation,
CT34 runner, E2E case or framework is approved here. Additional placement expansion
requires its own scoped approval. QA04's transaction suite remains CT08-owned.

| Oracle | Required result |
| --- | --- |
| B3-O01 | Wrong role/locked/missing membership/hidden or foreign Course, Question, Quiz and Attempt obey §13 precedence; no key or foreign identifier leakage. |
| B3-O02 | Validate all V004 question kinds, true/false labels, blank options and masks; cross-Course tag 404; used retag/option edit/delete 409; explicit replacement preserves old evidence. |
| B3-O03 | Explicit question order is captured; duplicates/foreign IDs rejected; empty hidden draft allowed but publish 409; no n/random/difficulty selection. |
| B3-O04 | Barrier-based author/edit/start/reference-delete races share Course root; one consistent outcome, no phantom permission; other Courses proceed. Fault injection restores membership and all prior data. |
| B3-O05 | Concurrent first start yields one captured Attempt, responses 201/200; repeated active start preserves timer; next number after submission; int exhaustion 409; UTC microsecond expiry exact. |
| B3-O06 | Complete answer replacement, explicit all-false, duplicate/missing/foreign IDs, wrong length/type and single-choice multi-selection; invalid input causes no writes. |
| B3-O07 | At expiry minus one microsecond accept; at equality reject save/late manual; browser receipt time irrelevant; clock regression fails; no grace. |
| B3-O08 | AS04 exact match, partial/extra/unanswered zero; 1/3=33.33 and 2/3=66.67; rollback injected after one answer write leaves no partial selections/results. |
| B3-O09 | Duplicate submit preserves every terminal byte; manual/save/expiry races yield one result and no second terminal transition. GET remains read-only. |
| B3-O10 | Restart/multiple workers, hidden/LEFT/locked after start, failed earliest due candidate and multi-page passes preserve expiry grading and allow later candidates; config missing/invalid fails startup, disabled cannot accept late answers. |
| B3-O11 | Own result/history and owner Instructor result; current membership/visibility enforced; no key on active/result/history paths; count/order/filter agree under concurrent writes. |
| B3-O12 | Event rejects malformed constructors; producer detects omitted row/null correctness/foreign skill; complete auto/manual evidence preserves CT06 total ordering and unassessed skills. No claim that schema tests prove replay/atomic mastery. |
| B3-O13 | First submission versus settings threshold change shares same Course root; threshold writer either precedes evidence or sees the barrier and rejects. Expiry never uses Instructor credentials. This 9 November Batch 3 oracle neither approved nor executed CT08/CT22 effects; later [Batch 6 verification](#adr011-ct08verification-plan) governs their exact obligations. |

No previously effective approval is amended or superseded. ADR005 threshold
freeze, validator semantics, evidence policy, coverage and owner guard are retained;
ADR006 progress/resume, authoring and its **reset-only email / bounded visit-time
schema/read exceptions** keep exactly their scope and outstanding gates. No new
architecture exception, schema/material structural change, dependency, risk
acceptance or recommendation policy is selected. Immutable originals and applied
migrations remain untouched. Alternatives requiring snapshots/version columns,
actor impersonation, direct cross-module tables, random/adaptive composition,
process-local expiry timers or full event execution are rejected as unnecessary or
outside scope. No proposal to reopen earlier approvals is justified.

All ten technical checkpoint decisions are complete in this record. CT23/CT04
whole-Issue independent boundary review is not established by this record.
The Batch 3 CT08 approval was **partial at Issue level**, evidence only; the later
[execution and failure approvals](adaptive-learning.md#adr011-ct08execution)
retain their separate authority and verification gates. Original consumer approvals, AS01/AS04 artifacts,
actual bank/lifecycle/graded producers, configuration values, scheduler/deadline/
privilege qualification, deterministic and PostgreSQL tests, frontend delivery,
CT08/CT22 atomic integration, protected review/CI/main integration and separate
implementation authorization remain gates. No release/exposure/deployment readiness
or operator residual-risk acceptance is implied. Approval/Readiness/Status are
independent Project fields; a contract may be fully technically decided while a
consumer remains blocked on callable artifacts and integration.

Mechanism references (feasibility, not project execution evidence): PostgreSQL
[17 row locks](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS),
[READ COMMITTED / REPEATABLE READ](https://www.postgresql.org/docs/17/transaction-iso.html),
and Spring's [fixed-delay scheduling](https://docs.spring.io/spring-framework/reference/integration/scheduling.html).
The project retains PostgreSQL 17 and existing Spring dependencies; no upgrade is selected.

<a id="adr007-15-preparation-validation--9-november-2026"></a>

## Preparation validation — 9 November 2026

Original record: [ADR007 §15](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md#L560-L574).

The 9 November preparation checked documentation and specification structure;
it executed no Batch 3 application, database, scheduler, browser or atomic-event
verification and supplied no independent approval. The complete dated check
results remain at the original above. Clock alignment and real-instance scheduler
and transaction timing remain qualification gates.

<a id="adr010-14-errors-acceptance-obligations-and-retained-gates"></a>

## Errors, acceptance obligations and retained gates

Original record: [ADR010 §14](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L597-L682).

Errors follow CT18.minimum plus §3.2: 401 authentication; 403 role, published
non-owner or missing membership; 404 hidden, missing or foreign scope; 400 malformed
UUID/JSON/page, multipart parts, filename, type, signature, grade, precision or
deadline; 413 size; 415 media type; 409 lifecycle (late, graded, stale grade
precondition); 500 storage, integrity, clock or transaction failure, with rollback
or, after the commit phase began, an unknown outcome handled by §5.
Authentication and role precede resource work; Course concealment precedes
descendants; shape validation precedes lifecycle decisions.

**Deterministic precedence.** For every Batch 5 operation the first failing stage
decides the response, and later stages do not run:

1. **401** authentication (CT01). The filter chain decides only authentication for
   these paths (§11, `authenticated()`).
2. Request-level checks that involve no resource lookup and no body part:
   **415** request media type and **400** malformed path UUID or page parameter.
3. Admission (§4): CT03 stages 2–5 (**403** role, **404** Course concealment,
   **403** membership or ownership, **404** descendants), then this record's
   resource scope (file-type material, Assignment visible to the Learner, Assignment
   and Submission in scope) → **404**. Nothing is read from the body before this stage.
4. Body shape: JSON **400**; for multipart, **413** when a part exceeds the limit
   while it is parsed (the other part checks cannot run), then **400** for parts,
   title, filename, extension, zero bytes and signature.
5. Unlocked lifecycle pre-check (submission `PUT` only, before storage): **409**
   late or graded; no object is written.
6. Storage write: **500** on failure; no row changes; one best-effort delete of
   the unreferenced fresh key (§5).
7. Locked authoritative checks (ADR005's guard for file materials, §11; the
   Assignment and Submission locks, §10): **403/404** when the re-checked
   ownership, ancestry or Assignment publication no longer holds, **409** late,
   graded or stale grade precondition, **500** clock, integrity or transaction
   failure. Every failure at this stage happens before the commit phase, so the new
   object is deleted (§5, confirmed not committed).
8. Commit: confirmed commit → success, superseded object deleted; unknown outcome
   → **500**, both objects kept (§5).

So a late request with an invalid file is 400, a late request with a valid file
is 409 without a storage write, and a request that becomes late while uploading
is 409 at stage 7.

The following oracles are **specified, NOT_RUN**. Placement follows ADR008 §5:
`SubmissionServiceTest`, `AuthorizationIntegrationTest` and existing Course suites;
the dedicated storage success/rollback placement was then a gap, later resolved
only for the exact [approved integration suites](#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites).
Real storage qualification and execution evidence remain separate.

| Oracle | Required result |
| --- | --- |
| B5-O01 | Every operation in §4's table rejects wrong role, non-owner, missing membership, hidden Course/Lesson/material/assignment and foreign IDs before reading the part or calling storage. |
| B5-O02 | Keys match §5 and are fresh per store; no key appears in any response, log or URL. |
| B5-O03 | Type table: correct extension with wrong signature, wrong extension, zero bytes, path separators, control characters and 256-byte names are 400; client `Content-Type` is ignored. Precedence follows §14 stage by stage: an unauthorized request with a bad or oversized file gets its admission status, a late request with an invalid file gets 400, a late request with a valid file gets 409 with no storage call. |
| B5-O04 | Above the configured limit → 413 ProblemDetail; at or below the limit minus framing → accepted. |
| B5-O05 | Store-then-commit, with faults from test-scoped bean overrides only: (a) a failure before the commit phase (re-check, lock, clock, statement, flush) leaves the row unchanged and deletes the new object; (b) a confirmed commit of a replacement deletes the superseded object; (c) a COMMIT that the database executes but whose acknowledgement is lost (a connection proxy that runs the commit and then throws) returns 500, deletes **neither** object, and the next read serves the new file; (d) a commit-phase exception after which the database did not commit returns 500, deletes neither object, keeps the old row and file, and leaves the new object as an orphan; (e) a failed `store` leaves no row change and attempts one delete of the fresh key; (f) a failed delete leaves an orphan that is never served; (g) a file operation called inside an existing transaction fails 500 before storage. |
| B5-O06 | Deadline: now = deadline − 1 µs accepted, now = deadline rejected; the time is sampled after the lock. A replacement with now equal to or earlier than the stored `submitted_at` (fixed clock not advanced, or regression) is 500 with rollback and the new object deleted; an advanced clock gives a strictly later `submitted_at`. |
| B5-O07 | Barriers: concurrent first submissions give one row; replacement versus grading and deadline edit versus submission serialize on the Assignment row. |
| B5-O08 | Grade 0, 100, 99.99 accepted; 100.01, −0.01, 1.234 and strings rejected; blank feedback rejected; stale `submittedAt` → 409, including a grade that names the value before a replacement committed between the Instructor's read and the grade; regrade replaces all three fields. For a stored `submittedAt` with nonzero microseconds (`…T09:15:02.123456Z`), the exact echoed string is accepted, the millisecond-truncated `…T09:15:02.123Z` is 409 and a value with nonzero sub-microsecond digits is 400. |
| B5-O09 | A graded or late submission cannot be replaced; no endpoint deletes files. |
| B5-O10 | Download headers match §11; disposition is always attachment. A download whose snapshot names a key superseded and deleted by a committed replacement re-admits once and serves the current file; a missing object whose row still names it is 500; no second retry occurs. A provider failure from `open` (5xx, timeout, `AccessDenied`, `NoSuchBucket`) is 500 with **no** re-read, and only `NoSuchKey` raises `ObjectNotFoundException` in the adapter. |
| B5-O11 | Grading publishes no quiz event and changes no mastery or progress row. |
| B5-O12 | Widget: accessible states, confirmation before replacement, no retry, Blob download without a token in any URL; a network failure or 500 on upload reloads the resource before another upload is offered; the grade request body carries the received `submittedAt` string byte for byte, microsecond digits included. |
| B5-O13 | Multipart binding: a body whose parts cannot be parsed (malformed boundary) or whose file part exceeds the limit returns the admission status (401/403/404) for an unauthorized or out-of-scope caller, and 400/413 only for an admitted one; a Learner on an Instructor upload path with a wrong request media type gets 415, not 403; a test multipart resolver that records part access observes no access before stage 3. A controller using `@RequestPart`, `MultipartFile` or a `hasRole` URL rule fails these cases. |
| B5-O14 | Downloads hold no transaction and no pooled connection while the body is written: with the test pool limited to one connection and a download paused mid-body by the test client, another request that needs the database completes; phase 1 runs read-only at REPEATABLE READ. |
| B5-O15 | Compile the complete §7 interface, including imports and nested types, with Java 25. A close-tracking InputStream is closed on successful copy, header-preparation failure, copy failure and client disconnect; close IOException propagates as checked, never as ObjectNotFoundException. If copy and close both fail, copy is primary and close is suppressed. Closure never deletes an object; failure before/after response commitment follows §7. Use applicable existing backend suites; real storage integration retains the placement gap above. |
| B5-O16 | All three upload operations use a raw file property and an Encoding Object for application/octet-stream, with no textual encoding. Serialize a browser FormData File, and a Blob with an explicit original filename, containing PDF/ZIP leading bytes plus NUL and non-UTF-8 bytes: the parsed part has exactly the original bytes and filename. A string append, base64/JSON/text conversion, or Blob without the required filename fails the client oracle; a server part without a filename is 400. The title remains a text part. Raw download responses preserve the same bytes. Verify the transport in existing httpClient.test.ts and widget suites; this does not replace real Tomcat/MinIO qualification. |

No previously effective approval is amended or superseded. ADR005's guard, ADR006
CT21 shapes and exclusions, ADR007's Assessment guards and ADR008's placement map
are reused unchanged. Alternatives rejected: pre-signed URLs (exposure, URL
capabilities, no re-check), an any-type submission policy (hostile content with no
benefit for the course), overwrite-in-place keys (partial-write and rollback risk),
an automatic orphan sweeper (deletion risk without quiescence) and a public
upload-policy endpoint (unnecessary surface).

**Retained gates.** Independent CODEOWNER and module review (Course @TamiaoNguyen,
Assessment @minhtan29042006, Auth @duyduyit, Frontend @heizseung, storage
@chi-thanh-nguyen), required CI and protected integration of this record are
**start prerequisites** for the consuming implementation, after which the Leader's
implementation-start authorization applies. Still required: SH05/CO09/AS09/FE
implementation and tests; qualified isolated MinIO test configuration; lazy
multipart and CORS configuration; runtime grants; ingress body limit and tmpfs
budget; an operator-recorded upload limit; and CT27 for the graded event.
Delivering hostile file content to a downloading user is not scanned for; that
residual risk is **PENDING_LEADER_RISK_ACCEPTANCE** before submission downloads are
publicly exposed. No deployment, exposure or risk acceptance is implied.

<a id="adr010-15-preparation-validation--12-november-2026"></a>

## Preparation validation — 12 November 2026

Original record: [ADR010 §15](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L683-L690).

The 12 November preparation checked documentation and specification structure.
It supplied no runtime, storage-qualification or independent-review evidence;
complete execution details remain at the original above.

<a id="adr010-16-independent-review-corrections--12-november-2026"></a>

## Independent review corrections — 12 November 2026

Original record: [ADR010 §16](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L691-L708).

Under the Leader's explicit PR #235/#236 remediation instruction, the
12 November corrections were incorporated before integration within the same
r1 revisions. No effective approval, checkpoint membership or unrelated scope
changed. The owning clauses retain the timestamp, staged-error and download-race
corrections and required oracles; their specification was not execution evidence.
The original above preserves the reviewed revision and finding history.

<a id="adr010-17-final-technical-review-remediation--13-november-2026"></a>

## Final technical review remediation — 13 November 2026

Original record: [ADR010 §17](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L709-L730).

The Leader's “CodeMastery — Batch 5 & 6 Final Technical Findings Remediation”
instruction authorized the 13 November pre-integration corrections within the
same r1 revisions. The owning clauses retain unknown-commit object custody,
NoSuchKey-only recovery, opaque timestamp tokens, transaction-free streaming and
lazy multipart admission. Their oracles were specified, not executed application
verification. The original above preserves the exact reviewed revision and
finding history; checkpoint membership and unrelated contracts are unchanged.

<a id="adr010-18-comprehensive-independent-review-remediation--13-november-2026"></a>

## Comprehensive independent review remediation — 13 November 2026

Original record: [ADR010 §18](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L731-L755).

The Leader's “CodeMastery — Execute All Independent Review Findings Remediation”
instruction authorized the 13 November pre-integration N-B5-01/N-B5-02 corrections
within existing r1 revisions. The complete Java/close contract and raw multipart
and download representations remain in their owning clauses and B5-O15/O16.
The original above preserves isolated compilation/serialization probes, which do
not establish application, Tomcat or MinIO qualification. No effective upstream
contract, storage type, authorization or residual-risk acceptance changed.

<a id="adr014-9-ct14-session-2026-11-16-r1--verification-obligations"></a>

## `CT14-SESSION-2026-11-16-r1` — verification obligations

Original record: [ADR014 §9](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L245-L277).

Required automated evidence (all at existing or §10-approved locations):

- **Backend (JUnit/Mockito, PostgreSQL via Testcontainers):** cookie issuance and
  attributes, digest-only storage, session-bound access JWT; rotation; grace-window
  reuse without revocation; replay revoking the family and its access JWTs; six
  concurrent refreshes producing exactly one rotation; logout; malformed, unknown,
  duplicate, expired-token and expired-session cookies; locked account; role change;
  login replacement and the 10-session cap; untrusted Origin, `null` Origin,
  cross-site Fetch Metadata and navigation mode; credentialed CORS only on cookie
  paths; password reset revoking sessions; `sid` claim validation; cookie-mode
  selection; existing JWT and authorization regressions.
- **Frontend (Vitest):** restore (also StrictMode, single request), refused restore,
  preview without restore, in-place renewal versus replacement, refused and transient
  renewal, late renewal after logout, logout with pending-sign-out retry, sign-in
  during restore, cross-tab messages, Web Lock usage, wake-up restore, no mutation
  replay, credential scoping and 204 handling, protected-route waiting.
- **Ingress:** stub-backend scoping of Cookie/Fetch Metadata to the three paths and
  `Set-Cookie` pass-through; real backend through HTTPS ingress (issue, rotate, CSRF
  rejections, logout revocation).
- **Database privileges:** containment probes for the r3 grants and denials; the real
  backend's sign-in, rotation, logout and reset revocation under the runtime role.
- **E2E (Playwright, real browser → API → PostgreSQL):** HttpOnly/SameSite cookie, no
  token in storage, reload restoration, second-tab adoption and cross-tab sign-out,
  renewal before expiry, cross-site refresh/logout refused, session-ended notice on a
  refused refresh, sign-out deleting the cookie.

The executed commands and results are recorded in
[testing.md](../testing.md#adr014-hybrid-authentication-verification--16-november-2026).
Self-authored tests are implementation evidence, not QA01/QA07 independent
verification.

<a id="ct19-storage-discrepancy"></a>

## CT19 storage-fixture discrepancy

The effective `CT19-FIXTURES-2026-11-15-r2` explicitly selects `STORAGE_BUCKET=codemastery-e2e` and `MAX_UPLOAD_SIZE=1MB` for the disposable browser fixture. A fixture using `codemastery` and the application's `20MB` fallback does not satisfy those exact choices. Preserve the contract; current-source reconciliation and acceptance remain separate. This documentation consolidation changes no fixture, environment input or effective decision and records no waiver.

<a id="ct19-r2-authority"></a>

## CT19 r2 fixture and case amendment authority

Original record: [bounded authority](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md#L693-L708).

The Project Leader's explicit instruction of 15 November 2026, **“CodeMastery —
Independent Review Findings Verification & Direct Remediation on Existing PR
#244/#245”**, provided a separate read-only review of this PR at
`2806b926dec5cf49104191211bb397eb90534025` (R06, E01, E02 here; R01–R05 in
[ADR012 §21](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#21-independent-review-remediation--15-november-2026-third-instruction))
and authorized verification, bounded technical decisions and corrections in this PR.
It excludes overriding Leader-reserved decisions, weakening the approved architecture,
accepting residual risk and bypassing review. Findings were re-derived from the
sources (the merged `learner-flow.spec.ts`, `auth-fixture.ts`, `catalogue-fixture.sql`
and `local-stack.ts`; ADR002 CT21's catalogue search; ADR008 §§4, 10; ADR010 §6;
the Compose MinIO services; requirements §5.3; architecture §§4.7, 6, 10; ADR005 §6;
ADR007 §§5, 8; ADR011 §§8, 17). This is delegated technical approval, not personal
Leader approval or a GitHub, CODEOWNER or human review.


<a id="historical-allocation-traceability"></a>

## Historical allocation traceability

The original Batch 1 allocation in the original `testing.md` is consolidated into the exact B1-O01–O19/N1 oracle clauses and amendment provenance here. No new path or runner is introduced. The hybrid-authentication allocation is consolidated with `CT14-SESSION-2026-11-16-r1`; it supersedes only the old session/cookie/reload expectations, and the [original full layer allocation](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#adr014-hybrid-authentication-verification--16-november-2026) remains the precise inventory for existing suites, E2E, ingress and runtime-role probes.

The IN06 implementation decisions and test placement derive from the Leader's “Comprehensive IN06 Completion, Bounded Upstream Implementation, Technical Decision Reconciliation and Post-Implementation Audit on Existing PR #303” instruction. OpenAI Codex performed the follow-up implementation and author-side verification; this is not independent acceptance. Task-specific Git metadata `tihh647-ui <tihh647@gmail.com>` and authenticated GitHub login `chi-thanh-nguyen` are provenance fields, not proof of personal execution or legal identity. The [original baselines and attribution record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md#in06-complete-code-scope-and-implementation-side-audit--27-november-2026) is retained at its exact revision.

## Session verification allocation

| Record | Authority and scope |
| --- | --- |
| [ADR014 allocation](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6123-L6152) | CT14-SESSION-2026-11-16-r1, DELEGATED_APPROVED; existing files only, exact layer boundaries. Later scoped session corrections remain effective. |

`CT14-SESSION-2026-11-16-r1` (**DELEGATED_APPROVED**,
[ADR014 §9](#adr014-9-ct14-session-2026-11-16-r1--verification-obligations))
replaces the earlier session expectations: E2E no longer expects zero cookies or a
signed-out reload. It expects exactly the HttpOnly refresh cookie, no token in Web
Storage or `document.cookie`, and restoration on reload. The landing page no longer
expects zero API requests. It expects exactly one bearer-less `POST /api/auth/refresh`
session check. The earlier records above keep their dated wording.

**Test locations (existing files only).**

| Area | Location | Coverage |
|---|---|---|
| Backend unit | `modules/auth/JwtTokenProviderTest` | required canonical `sid` claim (missing, mistyped, upper-case, list, null); revoked/expired/foreign session rejects a valid token without a business effect; refresh/logout never read a bearer and need a trusted Origin; cookie mode selection (`__Host-` whenever any configured origin is not HTTP loopback, including non-loopback HTTP; `cm_refresh` only when every origin is HTTP loopback), exact Set-Cookie/clear strings, duplicate cookies unusable |
| Backend unit | `modules/auth/AuthServiceTest` | controller and security-slice wiring with the new collaborators |
| Backend integration (PostgreSQL) | `integration/AuthorizationIntegrationTest$RefreshSessions` | issuance, attributes, digest-only storage and `sid` binding; rotation; reuse within 30 s without revocation; replay after 30 s revoking the family and its access JWTs; six concurrent refreshes → exactly one 200; logout (also without or with unknown cookie); malformed/unknown/duplicate/expired-token/expired-session cookies; locked account; role change; login replacement and the 10-session cap; untrusted/`null` Origin, cross-site Fetch Metadata and navigation mode; credentialed CORS only on cookie paths |
| Backend integration | `AuthorizationIntegrationTest` (reset test) | a session-bound bearer issued before a password reset is rejected afterwards and its session is revoked (supersedes the ADR006 §9.4 residual assertion) |
| Backend integration | `CourseCatalogueIntegrationTest`, `EnrollmentIntegrationTest`, `SampleDataSeedIntegrationTest` | fixtures bind tokens to sessions and clean session rows; no behavior change |
| Frontend | `app/providers/AuthProvider.test.tsx` | restore (StrictMode, one request, nothing stored), refused restore, preview without restore, in-place renewal versus replacement, refused and transient renewal, late renewal after sign-out, sign-out with pending-sign-out retry, sign-in during restore, cross-tab messages, Web Lock use, wake-up restore, no mutation replay |
| Frontend | `shared/components/presentation.browser.cjs` (optional harness) | landing sends only the anonymous session check |
| Frontend | `shared/api/httpClient.test.ts`, `routes/index.test.tsx` | credentials only for the three cookie operations (keepalive for logout), 204 handling, refused refresh not invalidating; protected reload waits and then renders, refused restore redirects without the session-ended notice |
| E2E | `e2e/tests/learner-flow.spec.ts` | cookie attributes and no stored token; reload restoration; second tab adopts the session and follows sign-out; renewal before expiry (Playwright clock) with a private request afterwards; cross-site (`localhost` versus `127.0.0.1`) refresh/logout refused with 403 and the session survives; session-ended notice after a refused refresh; sign-out deletes the cookie; landing page sends only the anonymous session check |
| Ingress | `infrastructure/vm/tests/test-ingress-stub-backend.sh`, `test-ingress-real-backend.sh` | Cookie and Fetch Metadata only on the three exact locations; Set-Cookie pass-through; `;` rejection; real backend: issue, rotation, CSRF rejections, logout revocation through HTTPS |
| Privileges | `test-deploy-privilege-matrix-contract.sh`, `test-postgres-privilege-matrix-containment.sh`, `test-runtime-real-backend-privileges.sh` | r3 rows pinned to the record (27 relations); grants and denials on V001–V008; sign-in, rotation, logout and reset revocation under the runtime role |

## AS05 question-bank unit placement

Source: [AS05 authority and placement, lines6830–6854](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L6830-L6854). The Project Leader authorized the bounded `SecurityConfig` change and placement on 20 November 2026 for PR #259. `backend/src/test/java/com/codemastery/modules/assessment/QuestionBankServiceTest.java` is the specific bounded placement exception closing ADR008’s dedicated question-bank unit-suite gap for this PR; it does not approve broad CT14, new integration paths or QA acceptance. Existing integration allocation is `backend/src/test/java/com/codemastery/integration/AuthorizationIntegrationTest.java` and `backend/src/test/java/com/codemastery/integration/repository/AssessmentPersistenceIntegrationTest.java`. The original says recording the placement in repository-structure.md requires separate governance authorization; the current Leader-authorized repository-wide documentation synchronization supplies permission to record the existing decision, not new implementation authority.

## AS06 composition/publication placement confirmation

Source: [AS06 placement, lines7564–7568](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L7564-L7568). The Project Leader confirmed on 21 November 2026 for this remediation that unit cases use existing `backend/src/test/java/com/codemastery/modules/assessment/AttemptServiceTest.java`; real endpoint cases use existing `backend/src/test/java/com/codemastery/integration/AuthorizationIntegrationTest.java`, following ADR008 §5. No new test file is approved. The 22 November producer-integration extension [lines7615–7618](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L7615-L7618) keeps integrated HTTP effects there and allocates cross-module flow/Course-root races to existing `backend/src/test/java/com/codemastery/integration/AdaptiveLearningFlowIntegrationTest.java` as Assessment participation in the adaptive flow.

## AS07 bounded unit placements

Source: [AS07 PR #287 placement, lines8967–8971](https://github.com/chi-thanh-nguyen/codemastery/blob/e14b16832875a44f70fa92b95c0c184858f304cc/docs/testing.md#L8967-L8971), within the 25 November 2026 implementation record. The two bounded unit-test placements authorized on PR #287 are `backend/src/test/java/com/codemastery/modules/assessment/QuestionSelectionServiceTest.java` and `backend/src/test/java/com/codemastery/modules/assessment/PracticeQuizProfilesTest.java`. Existing `backend/src/test/java/com/codemastery/integration/repository/AssessmentPersistenceIntegrationTest.java` owns real PostgreSQL persistence, query-count, snapshot and privilege assertions. The original requires a separate repository-structure governance update to record the two new unit filenames; current documentation-only authorization permits synchronization, without inventing a broad CT14 approval. AS07 port and question-level selection retain zero production callers under Leader E02; the profile read is the bounded Final consumer. Original executions are author/remediation evidence, not independent QA/CODEOWNER/release acceptance.

## Related records

[Current guides](../testing.md) · [Decision index](README.md)


## CT15 SD05 expanded catalogue and local provisioning — 4 December 2026

Revision `CT15-SD05-2026-12-04-r1`, `LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION`.
The Project Leader's instruction “CodeMastery — SD05 Catalogue-First Multi-Language
Dataset Expansion, Curated Online Learning Content & Full-Feature Showcase”
explicitly authorizes dataset-specific decisions, structure, governance records,
curation, credentials, implementation, verification, Issue/Project synchronization,
commit/push and exactly one open implementation PR. Codex records and implements
these bounded decisions under that instruction; this is not personal CODEOWNER
review, independent acceptance, protected integration, deployment or release.
The instruction prohibits every PR merge, auto-merge and production seeding.

**Scope.** `expanded-v1` is opt-in and additive, with standard URL-namespace UUIDv5
names `https://codemastery.test/expanded-v1/<logical-key>`. Existing `interim-v1`,
`final-v1`, their SQL bytes, IDs, credentials, Python Fundamentals and CT36 P1–P3
oracles remain unchanged. Historical SD05 learner profiles remain part of SD03;
the new SD05 is a separately authorized catalogue expansion, not a replacement.
The curriculum uses only Python, C, C++, Java, JavaScript, TypeScript, C# and SQL.
Delivery floors are 20 published/4 hidden Courses, 8 adaptive/12 published
non-adaptive Courses, 60 Chapters, 160 complete published Lessons/text materials,
24 verified videos, 16 valid PDFs, 100 Skills, 600 original Questions, 100 Quizzes,
20 Assignments, 60 Learners, 6 Instructors, 180 Enrollments, 150 graded Attempts,
30 submissions, 60 discussion messages and 10 reports. Preferred larger targets
in the authorizing instruction are optional. Actual counts and unavailable flows
must be reported truthfully; counts never substitute for feature coverage.

**Dataset policy and credentials.** Expanded adaptive Courses explicitly select
weak `1/2`, mastered `4/5`, minimum Questions per Skill `6`, validated against
current readiness. These are dataset inputs, not production defaults. Generate
unique high-entropy synthetic `example.test` account passwords automatically;
use the application's BCrypt `$2b$`, cost 14 and actual password validation.
Local custody is explicitly authorized in an operator-owned directory outside the
tracked repository: directory mode 0700, files 0600, no symlinks, atomic writes,
no credential output except an explicit selected-account lookup. Retain original
random salts/hashes and per-run deadlines for exact reruns; detect conflicts.
Fresh lifecycle-owned targets may also prepare existing baseline load-time inputs;
existing targets require matching original custody and must preserve credentials.
No new Administrator is added beyond the existing `final-v1` account.

**Provisioning boundary.** Create only positively identified local lifecycle-owned
disposable resources. Verify Docker daemon/resource identities, out-of-band
PostgreSQL control-file identity and stored database attestation before seed locks
or writes; verify application and MinIO identities before application mutations.
Keep READ COMMITTED → trusted guard → locks → conflict checks → inserts semantics.
Never attest an arbitrary or merely named database. No update/reset/truncate of
baseline seeds. Author content relationally; produce enrollments, progress, scores,
mastery, recommendations, notifications, moderation and audit through existing
business APIs or approved test seams. Upload PDF and submission bytes through real
protected storage flows. Unknown mutation outcomes require reconciliation, not
blind replay. Cleanup requires recorded ownership and confirmed quiescence.

**Content.** Import only exact resources with verified redistribution terms;
preserve notices and provenance, pin revisions/checksums, sanitize unsupported or
unsafe markup. Third-party content retains its own license. Videos use the current
approved privacy-enhanced embed format and are never downloaded. Unverified
media do not count. No new production dependencies, migration, public API,
production behavior, deployment or security-policy change is authorized.

**Authorized inventory and ownership.** Existing documents:
`sample-data/README.md`, `docs/decisions/verification-and-evaluation.md`,
`docs/repository-structure.md`, `docs/setup.md`, `docs/testing.md`, `README.md`.
New paths: `sample-data/expanded-v1/README.md`, `catalogue.json`, `questions.json`,
`resources.json`, `capabilities.json`, `provision.py`, `load.sql`, `Credentials.java`,
`test_provision.py`, `NOTICE.md` (all relative to `sample-data/expanded-v1/`).
Versioned imported content, PDFs and license notices belong under
`sample-data/materials/expanded-v1/`; `resources.json` must enumerate their exact
paths before dependent loading and records source ownership, permission, revision,
retrieval date, transformation and SHA-256. Amend this same record and SD05 Issue
before adding any further implementation path. Existing CODEOWNERS rules remain
unchanged: materials retain @TamiaoNguyen with @chi-thanh-nguyen; documentation
retains its current owners. New expanded-v1 tooling/manifests have no matching
CODEOWNERS rule; the Leader coordinates their review with Auth, Course, Assessment,
Adaptive and Infrastructure owners. Assignment does not transfer ownership or
satisfy review. Do not represent an uncovered path as CODEOWNER-approved.

**Verification.** Execute baseline regressions; validate content/licensing and
assessment keys independently; full selected dataset fresh/rerun/conflict/wrong
target/interruption/storage checks; API readbacks and production UI Learner,
Instructor and Admin scenarios; capability matrix with expected/observed outcomes,
explicit limitations and measured time/storage cost. Author/subagent checks are
not formal independent acceptance. Keep SD05 open until human integration and
required acceptance; publish exactly one open PR targeting `main`.


### SD05 inventory refinement — curated lesson adaptations

Before importing lesson adaptations, authorize exact manifest-enumerated Markdown
paths under `sample-data/materials/expanded-v1/lessons/`. Each Lesson records a
repository-relative `content_path`; `resources.json` records its source line ranges,
original revision, authors, CC BY-SA 3.0 obligations, adaptation notice and hash.
This keeps substantive reused source and visibly attributed adaptations auditable.
No evaluation baseline or production renderer behavior changes.


### SD05 verification entrypoint inventory refinement — 4 December 2026

Before dependent authoring verification, add
`sample-data/expanded-v1/verify_api.py` to the authorized inventory. This explicit
opt-in verifier consumes only the existing lifecycle-owned target and private
journal, exercises existing authoring/conditional/Adaptive/moderation APIs, and
retains a meaningful hidden API-created authoring lab plus bounded timing/history
examples separately from versioned catalogue counts. No schema or product behavior
is added. Each mutation intention is recorded first; unknown outcomes stop rather
than replay. Seeded transient visibility changes must be restored. Verification
results remain author evidence, not independent CODEOWNER acceptance.


### SD05 selected credential retrieval hardening — 4 December 2026

The same bounded local-custody authorization permits explicit selected-account
retrieval only to a verified interactive controlling terminal (`/dev/tty`).
Redirected stdout/stderr never receive passwords; a missing terminal fails closed.
This corrects CodeQL's confirmed stdout-exposure finding without a suppression or
security-gate change. Ordinary provisioning remains noninteractive.


### CT15 SD05 dataset management modernization — 4 December 2026

Revision `CT15-SD05-MANAGEMENT-2026-12-04-r1`,
`LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION`. The Project Leader's instruction
“Evidence-Driven Dataset Architecture Modernization, Storage Rationalization &
Unified Provisioning” authorizes bounded dataset decisions, structural amendments,
implementation and commit/push directly in existing PR #342. It supersedes only
the earlier tooling location and uncovered-tooling disposition above; baseline
bytes, identities, evaluation oracles, stronger security controls, content scope,
independent acceptance and the absolute non-merge boundary remain effective.

Selected boundary: repository-local authored datasets and checksum-pinned offline
resources; explicit composition `interim-v1` → `final-v1` → `expanded-v1`;
shared private disposable provisioning with independently selectable profiles.
Retain all five seed SQL files and all educational resources at their current
paths, byte-for-byte. Generate transport payloads, credentials and runtime outcomes
only when needed; no external artifact publication, new infrastructure or dependency.
[Architecture and research](../../sample-data/ARCHITECTURE.md) owns the rationale.

Before dependent changes, authorize this exact new inventory:
`sample-data/manage.py`, `sample-data/profiles.json`, `sample-data/ARCHITECTURE.md`,
`sample-data/tooling/dataset.py`, `sample-data/tooling/runtime.py`,
`sample-data/tooling/test_manage.py`. Relocate the existing `Credentials.java` to
`sample-data/tooling/Credentials.java`; keep the old expanded Python command as a
compatibility entrypoint, with one implementation of runtime behavior. Existing
expanded manifests, SQL loader, verifier, tests, notices and guides retain their
responsibilities; relevant existing docs and `.github/CODEOWNERS` may be amended.
No protected baseline inventory or production code is relocated or converted.

The shared runner selects only the profile's approved accounts and ordered SQL;
Final adds its protected L01 PDF, while only Expanded drives showcase activity.
Custody binds checkout, operator, daemon, resources and selected profile. Existing
SD05 custody with no profile field means `expanded-v1`; profile switching on the
same custody is refused. The original expanded default state path remains valid.
Initial daemon failure must not leave an unmatched credential file. Validate
profile/content before creating custody or contacting Docker. No change to
cluster-bound attestation, guard-before-lock/write, BCrypt or unknown-mutation rules.

Extend CODEOWNERS by responsibility, retaining every existing rule: shared tooling
and profile orchestration receive the existing Auth, Course, Assessment, Adaptive,
Infrastructure and Leader reviewers; expanded content definitions retain relevant
Course/Assessment/Adaptive owners. This assigns review routing, not approval and
not an exception to latest-push or self-approval restrictions. SD01–SD04 Issue
history and QA13/CT36 acceptance remain independent; keep #341 and #342 open.

### SD05 targeted technical qualification — 4 December 2026

The Project Leader's “PR #347 Targeted Runtime Qualification, Automated Review
Remediation & Final Independent Technical Review” instruction authorizes bounded
technical recovery, verification, tooling and documentation corrections in the
existing inventory, with normal commits/pushes only to PR #347. It supersedes
the earlier active-destination reference to #342; the original transfer and
source evidence remain historical. Close #342 without merging only after full
runtime qualification and independent technical closure; otherwise leave it open.

Preserve educational content, stored answer keys, resource bytes, baseline seeds,
identities and CT36 oracles. Educational/factual accuracy review is explicitly
excluded from this qualification; structural integrity, captured-byte checks,
rendering security and application scoring against stored masks remain required.
Prior revision-pinned observations remain historical evidence. Earlier applicable
content-review and independent assessment-key requirements remain unresolved
unless separately satisfied; this technical exclusion neither supersedes, retires
nor satisfies them. No educational accuracy acceptance is claimed here.
Recovery must retain exact-match drift detection, positively owned target
identity, durable teardown intention and unknown-mutation refusal. Neither
offline regressions nor hosted generic CI establish sample-data runtime execution.
Independent subagent review is technical evidence only; CODEOWNER approval,
protected integration and human manual merge remain separate. No merge,
auto-merge, production seeding or deployment is authorized.

The subsequent “PR #347 Focused Final Runtime Qualification, Recovery & Technical
Closure” instruction preserves this technical boundary and authorizes the bounded
R11–R19 follow-up in the existing inventory. It supersedes only the earlier #342
lifecycle condition: #342 is already closed without merging and must stay closed
and unchanged; #347 remains the sole open delivery PR. This execution authorizes
no merge, and technical recommendations are not approval. Future protected
integration is a separate decision: only an authorized human may eventually
merge manually after the applicable acceptance, review and protection gates pass.

The same focused-final authorization permits durable per-container start intentions
and refuses pending/legacy-unknown start replay or removal. Missing start metadata
is retained for manual reconciliation, never backfilled from a stopped snapshot.
The optional verifier requires an explicit exclusive-use acknowledgement for its
owned disposable stack, including recovery; concurrent browser/API/Docker edits are
outside that qualification. Capture publication originals before changes and retain
target bindings. This is an operator precondition, not a new publication CAS/ETag
contract or authority to overwrite an intervening external decision.
Checkpoint successful temporary-state observation and restoration separately so
post-restore notification retries remain read-only against the original baseline.
An unsettled temporary Admin journal requires containment even if the first
recovery read fails; actual temporary readback overrides a completed restore ACK.
If custody persistence fails, attempt both positively owned application shutdowns
and report durability as unverified; permanent filesystem failure requires manual
reconciliation before further commands and provides no durable-fencing guarantee.
For an unsettled Admin probe, run guarded reconciliation before restarting the
stack; refusal may contain only same-daemon, positively owned applications.
Keep per-resource inspection/deletion uncertainty without skipping other known
writers. Confirm actual restored publication/order before new verifier cycle
completion; known rejected optional restorations require manual reconciliation.
Persist verified Admin restoration readback separately from HTTP acknowledgement;
missing legacy proof cannot authorize startup. Keep initial daemon refusal inside
containment without permitting per-ID commands on an unverified daemon.

The subsequent “Targeted Finding Remediation & CODEOWNERS Consolidation” instruction
(5 December 2026) supersedes the educational exclusion only for substantiated named
findings and occurrences with the same cause. It authorizes corrected adaptations,
four question-wording fixes with all 600 stored masks/identities unchanged, checksum
and source-coordinate reconciliation, verified thread resolution and normal pushes
to #347. Retained sources, licenses, PDFs and baseline seeds stay immutable. This is
not a whole-course/question/PDF audit or independent educational/key acceptance.
Earlier exact-byte observations remain revision-pinned to their recorded input tree;
they are not claims that corrected adaptations were already runtime-qualified.
The separate [sample-data CODEOWNER decision](governance.md#sample-data-codeowner--5-december-2026)
supersedes the earlier repository-wide consolidation: only `sample-data/` is
exclusive to the Leader; all other ownership is restored from before `fa060a6`.
The content corrections in `04d8426` remain unchanged. No merge, auto-merge,
protection change, fabricated approval, deployment or full runtime repetition
is authorized.

<a id="ct15-demo-transfer"></a>

### CT15 academic demonstration data transfer exception — 5 December 2026

Revision `CT15-DEMO-TRANSFER-2026-12-05-r1`, `LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION`.
The Project Leader's instruction “CodeMastery — One-time Academic Demo Data
Materialization, Portable VM Transfer & Automation Toolkit Synchronization”
(5 December 2026) authorizes this bounded operational exception for the
non-commercial academic demonstration of CO3103. Claude Code records it under
that instruction; this is not CODEOWNER review, independent acceptance,
protected integration, QA13/CT36 acceptance, deployment or release authorization.
No PR merge, auto-merge or production seeding policy change is authorized.

**Local materialization.** The canonical `expanded-v1` dataset, as produced by
the unchanged managed lifecycle of
[CT15-SD05-MANAGEMENT-2026-12-04-r1](#ct15-sd05-dataset-management-modernization--4-december-2026)
at a qualified revision, may replace the synthetic test data of the operator's
**normal local Compose application** (project `codemastery` of the operator's
checkout, on a positively identified local Unix-socket Docker daemon). Only the
two normal project volumes `codemastery_postgres-data` and `codemastery_minio-data`
may be replaced, after verified identity and ownership, writer quiescence and a
verified cold backup retained for restoration. The backup's content digests are
recorded and rechecked before it is restored, and the destructive step is recorded
durably before anything is removed. No other container, volume,
network, image, configuration or credential is in scope. Repeated local
materialization on the same target is permitted during the exception's term.

**Portable transfer mechanism.** Data move only as a logical package: one
REPEATABLE READ snapshot of every classified application table (PostgreSQL COPY
text, primary-key order, self-referencing rows by depth, parents before children)
plus the referenced MinIO objects with their keys, bytes, media types and user
metadata, and a manifest of format, source revision/provenance, schema/table
fingerprints, row counts, object lengths and SHA-256. The manifest's source Flyway
history is compatibility metadata compared with the target; it is never imported.
Export holds the source application's writers quiescent from before the snapshot
until object capture completes; if a referenced object is missing, the export is
refused and no package is written. A package is published only after it verifies
completely.
Raw volumes, schema, Flyway history, roles, ACLs, MinIO IAM, disposable-target
attestation, `.env`/JWT/storage secrets, custody and mutation journals are never
transferred. `refresh_sessions`,
`refresh_tokens` and `password_reset_tokens` are excluded; password hashes are
replaced by a non-credential placeholder. Before each import, every account
receives a new distinct high-entropy credential generated on the trusted operator
machine and hashed with the application's existing BCrypt helper (`$2b$`, cost 14);
plaintext exists only in private operator custody. New credentials replace the
active custody only after the import has committed and been verified; until then
they are kept as a staged rotation for reconciliation. Canonical authored rows
(UUIDv5) and application-produced activity are distinguished in the manifest;
`audit_logs` travel only as synthetic history consistent with the transferred
rows. Timestamps, deadlines and history are transferred unchanged, never shifted.
Packages remain in private custody (directories 0700, files 0600); they are never
committed or uploaded to GitHub, CI artifacts, Issues or PRs.

**Import boundary.** An import requires an already migrated target whose Flyway
history and schema fingerprint equal the package, with every application table
empty and no bucket object outside the package. Objects are written first with
the application storage identity and verified by readback; all rows are then
inserted by the table-owning migrator identity in one transaction whose commit is
the cutover point. Schema, migration history, roles and grants are not changed;
a privilege fingerprint must be identical before and after. Unknown outcomes stop
for read-only reconciliation; nothing is replayed blindly, and application
writers are not restarted on unsettled stores.

**Future VM import.** The capability may be prepared and rehearsed on positively
identified, isolated VM-compatible targets; rehearsal never applies to the
deployment VM or relaxes its gates. Execution on the deployment VM requires a
**separate explicit Leader execution authorization**, a compatible deployed
release, a verified qualified pre-import recovery set of that target, the pinned
target fingerprint, the VM operations lock and the existing pinned-host-key
operator SSH transport. The recovery set must be staged on the target, signed by
the pinned producer key, acknowledged with complete restore receipts and show no
application change since its cut. The fingerprint binds the running release
images and is rechecked on every run, including a resumed one. The package is
admitted only against its digest from the trusted machine and kept in root-only
custody on the host.
A non-empty target is refused; local reset permission is never inferred as
permission to delete VM data. No public PostgreSQL/MinIO/backend port, privilege
reduction, ingress/TLS change, release-trust change, cloud-resource change or
SSH restriction change is authorized. The VM-side package copy is removed after
import; generated credentials reach the lecturer only through a Leader-controlled
secure location, as [CT15.F-admin-account](#adr013-ct15f-admin-account--trial-accounts-per-role) requires.

**Preserved decisions.** [T1](#adr002-t1--ct15target-guard-trusted-disposable-target-verification)
and the canonical loader's cluster-bound attestation are unchanged; no production
or VM database is marked disposable. The
[deployment-target execution limit](#adr013-demonstration-seeding-limitation)
continues to bind the seed SQL: this record supplies a separately authorized
procedure only for importing this portable package under its own gates, and does
not permit running seed SQL against a shared, staging or production database.
Flyway migrations, Spring Boot startup, normal Compose initialization, default CI,
release/deployment workflows, APIs, persistence, the CT17-P6 runtime matrix and
security controls are unchanged. The operator implementation lives in the
external automation toolkit; no repository file or structure is added.

**Term and reuse.** The exception ends at the earliest of the end of the
Semester 261 academic demonstration and grading, a superseding Leader decision,
or completion of the single authorized VM import. Any other target, a second VM
import, data deletion on a VM or general production seeding requires a new
explicit decision.

#### One-time deployment data replacement — 6 December 2026

Revision `CT15-DEMO-REPLACEMENT-2026-12-06-r1`,
`LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION`. The Project Leader's direct
“CodeMastery — One-time Academic Demo Data Transfer & VM Data Replacement”
instruction (6 December 2026) supplies the separate execution and data-loss
authorization required above. It refines only this exception's non-empty-target
and VM-data-deletion exclusions for the positively verified `vm-codemastery`
deployment serving `https://codemastery.app`, for one academic demonstration
replacement. All existing application rows, including accounts, activity, audit
history and authentication sessions/tokens, are disposable test data and may be
replaced; old application-bucket objects may be removed if necessary. This grants
no authority over another target, schema, Flyway history, roles/grants, MinIO IAM,
runtime secrets, release artifacts, infrastructure or retained recovery history.

Use a fresh verified logical export of the existing normal localhost data, without
re-materializing it. Keep local credential hashes and authentication capabilities
excluded; prepare distinct target credentials in private operator custody and
promote them only against the matching verified import result. Preserve the
deployed release and all five image identities. The external toolkit may implement
the smallest controlled replacement needed; this is not a reusable production seed
path or a change to T1, ADR013's seed-SQL restriction or release/deployment policy.

Before any data mutation, retain a fresh signed coordinated pre-import point of
the unchanged target, verified independent and Azure copies and all four PASS
restore receipts. Keep writer exclusion, disabled automatic writer restart, the
PostgreSQL connection fence, the operations lock, exact target/package/recovery
bindings and durable mutation intent consistent across reset and import. A reset
outside that operation must not invalidate recovery evidence or bypass empty-target
admission. One transaction may clear the explicitly classified application tables
(excluding Flyway history) and insert the package, with the empty-table check
between them; no `CASCADE`, schema change or grant change is authorized. Objects
are verified before relational commit. An operation that requires an empty bucket
must refuse an existing object rather than silently broaden its deletion scope.

Unknown outcomes require durable-journal reconciliation against complete data and
object fingerprints; do not replay committed SQL, restore destructively or restart
writers on unsettled stores. Restart only after verified consistency, unchanged
schema/privileges/images and the matching prepared credential rotation. Qualify a post-import
point in both destinations with full restore receipts, retaining the pre-import
point and its exact restore artifacts. Actual execution, verification and academic
or operational acceptance remain separate evidence. This record supplies no
CODEOWNER review, protected integration, PR merge/auto-merge, direct `main` push,
new release, architecture/API/migration change, security relaxation or new Azure
resource authority. Repository changes retain their normal review/CI/integration
requirements; direct Leader operational authorization does not fabricate them.
