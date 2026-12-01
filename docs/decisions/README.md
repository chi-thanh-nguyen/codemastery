# Technical decisions

This is the discovery index for binding decisions, rationale, scoped approvals
and their original records. It is navigation, not an independent approval source.
Read the exact section's revision, authority, conditions, exclusions and successor;
a filename, merge, newer date or ADR number never supplies blanket approval.
[Requirements](../requirements.md), [approved architecture](../architecture.md),
[repository structure](../repository-structure.md) and AGENTS.md retain precedence.

## Topics and ownership

| Topic | Primary responsibility |
| --- | --- |
| [Architecture](architecture.md) | Modular monolith, ownership/layer boundaries, public integration and shared infrastructure. |
| [Governance](governance.md) | Delegation, approval semantics, scope and authority limits. |
| [Authentication](authentication.md) | Accounts, JWT/refresh sessions, recovery and security admission. |
| [Course](course.md) | Access, authoring, publication, membership, completion/resume and Course-root participants. |
| [Assessment](assessment.md) | Questions, quizzes, captured evidence, expiry, assignments, submissions and grading. |
| [Adaptive learning](adaptive-learning.md) | Skill graph, policy/readiness, mastery, routing, practice, placement and read projections. |
| [Interaction and administration](interaction-and-administration.md) | Q&A, notifications/reminders, reporting, audit and moderation. |
| [Frontend](frontend.md) | Transport, session/route activation, composition and bounded consumer-state decisions. |
| [Verification and evaluation](verification-and-evaluation.md) | Placement, fixtures, isolation, oracles, coverage, evaluation and acceptance. |
| [Runtime and storage](runtime-and-storage.md) | Privileges, images, custody, ingress, storage and hardening policy. |
| [Release and deployment](release-and-deployment.md) | Artifact/admission trust, operational gates, coordinated recovery and SSH deployment. |

Guides own reusable procedures: [Setup](../setup.md), [Testing](../testing.md),
[Release](../release.md), [Deployment](../deployment.md), [Recovery](../recovery.md).
[Data model](../data-model.md) and [Adaptive learning](../adaptive-learning.md)
explain the implemented model. [OpenAPI](../api/openapi.yaml) owns public API
representations, including planned operations; source establishes implementation.
Historical execution reports remain revision-pinned evidence, not new decisions.

## Approval status labels

| Label | Meaning |
| --- | --- |
| `LEADER_APPROVED` | Effective under the Leader's authority for the exact written scope. The authority line distinguishes personal decisions from delegated selections subsequently confirmed by the Leader. It grants no implementation/execution authority or residual-risk acceptance unless expressly stated. |
| `DELEGATED_APPROVED` | Scoped technical approval by a delegate under an explicit Leader instruction. It does not establish personal Leader review, implementation completeness, protected integration, QA, admission or deployment. |
| `DELEGATED_PARTIALLY_APPROVED` | Only the enumerated part is approved; the remainder retains its recorded unresolved disposition. |
| `DELEGATED_TECHNICAL_APPROVAL` | Describes the delegated authority mechanism, paired with the record's actual disposition. |
| `LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION` | The scope selection was made by the Leader's instruction, such as CT20.I. |
| `APPROVED_PENDING_PROTECTED_INTEGRATION` | Retired approval label. ADR004's 8 November change renamed only its enumerated records to `LEADER_APPROVED`; protected integration and independent review remain separate. Historical pending wording is interpreted within that bounded amendment. |
| `PROPOSED_NOT_EFFECTIVE` | Proposal only; not a binding contract. |
| `PROPOSED_LEADER_RESERVED` | Proposed choice reserved for the Leader. |
| `PENDING_LEADER_INPUT` | Actual Leader-supplied facts still required. |
| `PENDING_LEADER_APPROVAL` | Required approval not established. |
| `PENDING_LEADER_RISK_ACCEPTANCE` | Personal residual-risk disposition still required. |
| `DEFERRED`, `BLOCKED_OR_UNRESOLVED`, `BLOCKED_BY_MISSING_EVIDENCE` | The record names the unresolved choice or missing evidence; no approval is inferred. |

Reconciliation labels such as `APPROVED_AND_CONSISTENT`, `APPROVED_BUT_INCOMPLETE`,
`PREVIOUSLY_APPROVED`, `EFFECTIVE_APPROVAL`, `IMPLEMENTED_NOT_APPROVED`,
`ALREADY_EFFECTIVELY_APPROVED`, `ELIGIBLE_FOR_NEW_DELEGATED_APPROVAL`,
`IMPLEMENTATION_OR_VERIFICATION_GATE_ONLY`, `MITIGATION_SPECIFIED_NOT_IMPLEMENTED`
and `PENDING_VERIFICATION` classify evidence, not a new approval.

## Effective revisions and supersession

The topic records retain complete slice-level revisions and approval provenance.
These cross-topic transitions are useful entry points, not substitute contracts:

| Family | Effective relation and retained boundary |
| --- | --- |
| CT01 / CT02 / CT14 sessions | ADR014 `AUTH-SESSION-2026-11-16-r1` and its scoped session/security/frontend/verification records supersede only specified stateless-token/local-logout/reset limits. Earlier personal CT01 risk acceptance remains attributable history, not a new current-session guarantee. |
| CT06 / CT07 / CT08 | ADR005 production/readiness/settings revisions and ADR011 routing/execution amendments govern their exact scopes; CT06's Interim local arithmetic and original proposal remain distinct. |
| CT17 Final | `CT17-F-RUNTIME-2026-11-09-r1` and `CT17-F-RECOVERY-2026-11-09-r1` were `DELEGATED_PARTIALLY_APPROVED`; the explicit 10 November r2 delegation records `DELEGATED_APPROVED` for their named remainder. This does not qualify real recovery, cost/capacity or deployment. |
| CT17-P6 | The r1 matrix plus scoped r2–r19 deltas governs named consumers. r9 changes only migration-predecessor deferral. The single [dated row inventory](../deployment.md#ct17-runtime-database-privileges-and-operation-gates--28-october-2026) stays at the path read by existing CI. Ceiling approval is not real provisioning. |
| CT34 / CT39 | ADR008's six approved runner/fixture/coverage/binding/CI/consumer slices remain distinct; `CT34-FIXTURES-2026-11-10-r2` amends fixture ownership. Batch 4 technical approval is not whole-product acceptance. |
| CT15 / CT36 | Final demonstration policy and deterministic scenarios differ from production defaults or real-student evaluation. E02's limited academic acceptance does not accept operational/security risk. |
| Release ADR015 | A1 replaces PR-per-candidate admission with authenticated dispatch plus protected-environment approval; A2 replaces all-historical-check success with the latest authenticated evaluation. All unaffected artifact, finding, publication and deployment gates remain. |
| SSH/recovery ADR017 | PR #274 refinements bind commands to OIDC, preserve interrupted holds, require full PostgreSQL/MinIO restore receipts and verify containment/TLS recovery. They refine only the named earlier decisions. |
| CT17 exposure | [Issue #70](https://github.com/chi-thanh-nguyen/codemastery/issues/70#issuecomment-7229517414) authorizes only its explicit network boundary. [CT17-PFV-2026-11-28-r1](../deployment.md#ct17-packet-filter-verification--28-november-2026) is author-performed verification with PF-1 open; `PACKET_FILTER_VERIFICATION` must remain unset until PF-1 is dispositioned and the record integrated. |

Pending contract checkpoints remain in Contract Issues CT01–CT40 and Project #3.
The current record, not a historical checkpoint row or merged prose, controls
each slice. Delegated technical approval, implementation authority, Readiness,
workflow Status, independent review, integration, release and runtime acceptance
are separate decisions. No new status taxonomy or approval ceremony is introduced.

## Legacy ADR discovery

ADR001–ADR017 retain their historical identifiers, but their numbered files are
retired from the current tree. Their complete originals below are pinned to main
commit `490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`. Topic sections retain the original
IDs, revisions, authority and precise source ranges; each "Original record" label
names the original section numbers where the original is numbered, so a citation such
as "ADR011 §7" is found by searching the owning topic. OpenAPI links current
contract/amendment owners and immutable original approval sources according to each
reference's purpose. No numbered compatibility entries remain. Other historical
records retain their discovery entries below; this retirement grants no new approval
or supersession. GitHub does not redirect deleted-file bookmarks; external references
require their owners to adopt a topic link or pinned original.

| Legacy record | Current owning topics | Complete original |
| --- | --- | --- |
| <a id="adr001"></a>ADR001 | [architecture](architecture.md), [authentication](authentication.md), [course](course.md), [adaptive-learning](adaptive-learning.md), [runtime-and-storage](runtime-and-storage.md), [interaction-and-administration](interaction-and-administration.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md) |
| <a id="adr002"></a>ADR002 | [governance](governance.md), [authentication](authentication.md), [course](course.md), [adaptive-learning](adaptive-learning.md), [frontend](frontend.md), [verification-and-evaluation](verification-and-evaluation.md), [architecture](architecture.md), [release-and-deployment](release-and-deployment.md), [runtime-and-storage](runtime-and-storage.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) |
| <a id="adr003"></a>ADR003 | [runtime-and-storage](runtime-and-storage.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/003-postgresql-alpine-su-exec-image.md) |
| <a id="adr004"></a>ADR004 | [governance](governance.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/004-leader-approval-of-delegated-records.md) |
| <a id="adr005"></a>ADR005 | [adaptive-learning](adaptive-learning.md), [course](course.md), [frontend](frontend.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/005-batch-01-contract-approvals.md) |
| <a id="adr006"></a>ADR006 | [course](course.md), [authentication](authentication.md), [frontend](frontend.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md) |
| <a id="adr007"></a>ADR007 | [assessment](assessment.md), [adaptive-learning](adaptive-learning.md), [course](course.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/007-batch-03-contract-approvals.md) |
| <a id="adr008"></a>ADR008 | [verification-and-evaluation](verification-and-evaluation.md), [release-and-deployment](release-and-deployment.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/008-batch-04-contract-approvals.md) |
| <a id="adr009"></a>ADR009 | [runtime-and-storage](runtime-and-storage.md), [release-and-deployment](release-and-deployment.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md) |
| <a id="adr010"></a>ADR010 | [assessment](assessment.md), [architecture](architecture.md), [authentication](authentication.md), [runtime-and-storage](runtime-and-storage.md), [frontend](frontend.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md) |
| <a id="adr011"></a>ADR011 | [adaptive-learning](adaptive-learning.md), [course](course.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/011-batch-06-contract-approvals.md) |
| <a id="adr012"></a>ADR012 | [interaction-and-administration](interaction-and-administration.md), [runtime-and-storage](runtime-and-storage.md), [verification-and-evaluation](verification-and-evaluation.md), [authentication](authentication.md), [assessment](assessment.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md) |
| <a id="adr013"></a>ADR013 | [verification and evaluation: Batch 8 dispositions](verification-and-evaluation.md#adr013-inventory-dependency-order-and-dispositions), [adaptive learning: E02 practice recommendation](adaptive-learning.md#adr013-ct07-practice-recommendation-2026-11-15-r1--rule-and-rest), [assessment: practice profiles](assessment.md#adr013-193-ct23-practice-profiles-2026-11-15-r1--assessment-read), [frontend: recommended-practice composition](frontend.md#adr013-195-frontend-binding-part-of-ct07-practice-recommendation-r1) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/013-batch-08-contract-approvals.md) |
| <a id="adr014"></a>ADR014 | [authentication](authentication.md), [architecture](architecture.md), [frontend](frontend.md), [runtime-and-storage](runtime-and-storage.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md) |
| <a id="adr015"></a>ADR015 | [release-and-deployment](release-and-deployment.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md) |
| <a id="adr016"></a>ADR016 | [adaptive-learning](adaptive-learning.md), [runtime-and-storage](runtime-and-storage.md), [verification-and-evaluation](verification-and-evaluation.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md) |
| <a id="adr017"></a>ADR017 | [release-and-deployment](release-and-deployment.md) | [Original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md) |
| <a id="adaptive-policy-provenance"></a>adaptive-policy-provenance | [adaptive-learning](adaptive-learning.md) | [Original `adaptive-learning.md`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/adaptive-learning.md) |
| <a id="frontend-contracts"></a>frontend-contracts | [frontend](frontend.md) | [Original `setup.md`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md) |
| <a id="testing-contracts"></a>testing-contracts | [verification-and-evaluation](verification-and-evaluation.md) | [Original `testing.md`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md) |

The pre-consolidation guides, with the dated execution and qualification evidence
that the current guides summarize, are pinned at the same commit:
[Testing](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/testing.md), [Deployment](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md),
[Setup](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md), [Adaptive learning](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/adaptive-learning.md),
[Data model](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/data-model.md) and [README](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/README.md).

The packet-filter record contributed in PR #309,
[CT17-PFV-2026-11-28-r1](../deployment.md#ct17-packet-filter-verification--28-november-2026),
is retained completely and verbatim in the current Deployment tree.

## Maintenance conventions

Assign each decision one primary topic; consumers use precise links rather than
copying contracts. Use a concise scope/authority introduction, decision/revision
map, then topic sections with compact Record / Authority and scope metadata.
A distinct authority/scope uses that compact table; slices sharing it use an
inline original-record citation rather than repeat empty metadata.
Within a slice, retain context, normative decision/constraints, material rationale/
alternatives, consequences and verification obligations where the source supplies
them. Do not invent fields or empty headings for uniformity. Preserve exact
project dispositions, exceptions, authority limits and partial supersession.

Comparable guides share purpose → prerequisites/gates → workflow → verification
→ failure handling → limitations/references. Technical references share overview,
responsibilities, models/behavior, integration and limitations. Canonical
requirements/design/tree organization and safety-critical evidence may differ
for authority, compatibility or operational ordering. Deployment's CI-consumed
references and full CT17-PFV evidence are deliberate exceptions.

Use concise English, coherent sentence-case headings with technical identifiers
unchanged, fenced commands with language tags, explicit placeholders, comparable
table column names and relative current-tree links. Pin original evidence by full
commit SHA and label "Original record" links with the original section numbers.
Update the owning topic; keep complete implementation/review/remediation transcripts
in attributable PRs or immutable evidence, not growing guide appendices.
Known AI/contributor provenance and failed/negative-control limitations remain
attributable; author verification is never relabelled independent acceptance.
