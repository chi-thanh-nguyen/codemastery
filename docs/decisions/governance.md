# Governance decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

A technical approval, its effectiveness on main, implementation authorization, independent review, acceptance and operational release are separate. Original disposition labels are retained exactly; later decisions supersede only their expressly named slices.

## Sample-data CODEOWNER — 5 December 2026

`CODEOWNERS-SAMPLE-DATA-2026-12-05-r2`, **LEADER_APPROVED** by the Project
Leader's explicit follow-up instruction to narrow CODEOWNERS in PR #347.
Normal implementation/commit/push directly to that PR is authorized.

Restore the CODEOWNERS structure and every rule outside `sample-data/` from
`9a53c9e`, the parent of `fa060a6`. Replace only the Sample Data section with
`/sample-data/ @chi-thanh-nguyen`, covering datasets, seeds, materials, manifests,
tooling and future descendants. No repository-wide catch-all is authorized.
Other members' ownership, uncovered-path behavior, module responsibilities,
contributor attribution, licenses and Issue assignees retain their prior scope.
The completed content/provenance corrections in `04d8426` remain unchanged.

The earlier `CODEOWNERS-SOLE-2026-12-05-r1` repository-wide decision implemented
by `fa060a6` is **SUPERSEDED** by this narrower instruction. Its commit remains
historical; it is not the effective ownership map. Earlier sample-data review
assignments are superseded only within that directory.

Required checks, conversation resolution, CODEOWNER-review eligibility and
self-approval restrictions remain. GitHub uses the base branch's CODEOWNERS;
the proposed map takes effect on `main` only after human integration. No merge,
auto-merge, branch-protection change, bypass or fabricated approval is authorized.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [ADR004 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/004-leader-approval-of-delegated-records.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR002 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 4 topic slices; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr004-status-and-authority"></a>

## Effectiveness of the earlier delegated records

| Record | Authority and scope |
| --- | --- |
| [Status and authority](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/004-leader-approval-of-delegated-records.md#L3-L120) | LEADER-APPROVED-2026-11-08-r1: LEADER_APPROVED; exact bounded records only. |

`LEADER-APPROVED-2026-11-08-r1`. **LEADER_APPROVED**, recorded on 8 November 2026
(Asia/Ho_Chi_Minh).

On that date the Project Leader @chi-thanh-nguyen decided, in a Claude Code working
session, that:

- the delegated technical approval records listed below are effective as merged;
- their status label `APPROVED_PENDING_PROTECTED_INTEGRATION` is renamed in place to
  [`LEADER_APPROVED`](README.md#approval-status-labels) throughout `docs/`.

The Leader confirmed this choice explicitly: "Rename = my LD-01 decision". The
decision is the Leader's. This record was drafted with Claude Code (Anthropic) at
the Leader's request.

This record resolves:

- planning decision **LD-01**, from the 8 November 2026 pre-approval verification;
- checkpoint **GOV.HC-U20**;
- handoff conflict **HC-U20**, "Effectiveness of
  APPROVED_PENDING_PROTECTED_INTEGRATION records", OPEN since 6 November 2026.

These IDs belong to local planning records outside this repository. `HC-U20` is
unrelated to the Development Dependency Graph candidate also numbered U20.

### Why this record exists

The records below were merged into `main` between 21 and 30 October 2026 with
`APPROVED_PENDING_PROTECTED_INTEGRATION`. That label said the technical approval
stands but takes effect only after integration through the protected review path:
eligible CODEOWNER review, last-push approval, resolved threads and required checks.

Several records note that the Leader is the sole CODEOWNER of the touched files, so a
Leader-authored change cannot satisfy that review itself
([ADR001 §11.7](authentication.md#adr001-11-ct01-approved-technical-contract--protected-integration-pending)).
According to the handoff record kept outside the repository, the decision PRs passed
`main-quality-gates` but merged through the merge-authority bypass. The label was
never updated, and whether the records were effective remained open.

### Decision

1. The records in the table are **approved and effective under the Project Leader's
   authority**, with their content exactly as merged.
2. Their label is renamed in place from `APPROVED_PENDING_PROTECTED_INTEGRATION` to
   `LEADER_APPROVED`:
   - 38 occurrences in eight files: ADR001 (11), ADR002 (3), `setup.md` (4),
     `testing.md` (5), `deployment.md` (9), `data-model.md` (2),
     `repository-structure.md` (1) and `api/openapi.yaml` (3);
   - in `openapi.yaml`, the two `effectiveOnMain` flags change from `false` to `true`,
     and each extension gains an `effectivenessRecord` reference to this ADR.
3. Each record keeps its own authority line, for example
   "DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED". `LEADER_APPROVED` states the
   current status; the authority line still says that a delegate made the technical
   selection under an explicit Leader instruction.
4. No technical clause is changed, added or reinterpreted.
5. Headings, verdict sentences and explanatory prose are **not** rewritten. They
   include phrases such as "pending protected integration", "new approvals await
   protected integration" and "this is neither effective main integration". GitHub
   Issues cite their anchors, and the prose records the state at the time of writing.
   This ADR governs where such text differs.

### Records covered

| Revision | Location | Introduced by |
| --- | --- | --- |
| `CT01-2026-10-21-r1` | [ADR001 §11](authentication.md#adr001-11-ct01-approved-technical-contract--protected-integration-pending); `docs/data-model.md`; `docs/api/openapi.yaml` (`x-ct01-completion-proposal`) | PR #91 |
| `CT03-2026-10-21-r1` | [ADR001 §12](course.md#adr001-12-ct03-access-and-consumer-contract-reconciliation); `docs/data-model.md`; `docs/api/openapi.yaml` (`x-ct03-access-proposal`) | PR #92 |
| `CT16-2026-10-24-r1`, `CT16-INTERIM-COVERAGE-2026-10-24-r1`, `CT16-FINAL-2026-10-25-r1`, `CT16-PROFILE-2026-10-25-r1` | `docs/setup.md`; ADR002 CT16.minimum correction | PR #102 |
| `CT17-2026-10-24-r1`, `CT17-INTERIM-2026-10-24-r2`, `CT17-INTERIM-BINDINGS-2026-10-25-r1`, `CT17-FINAL-2026-10-25-r1` | `docs/deployment.md` | PR #103 |
| `CT17-P6-PRIVILEGES-2026-10-28-r1` | `docs/deployment.md` | PR #110 |
| `CT14-INTERIM-FE03-FE07-2026-10-24-r1`, `CT14-FINAL-2026-10-25-r1`, `CT14-PROFILE-AUTH-2026-10-25-r1` | `docs/testing.md`; `docs/repository-structure.md` | PR #106 |
| `FE07-2026-10-27-r1` (CT22.membership) | [ADR002 FE07 section](course.md#adr002-fe07-full-implementation--delegated-approval-27-october-2026); `docs/api/openapi.yaml` (`x-fe07-delegated-approval`) | PR #101 |
| `CT15-SD-2026-10-30-r3` | [ADR002 SD01/SD02 section](verification-and-evaluation.md#adr002-sd01sd02-sample-data-completion--delegated-approval-30-october-2026) | PR #116 |

The status-table row in `docs/deployment.md` ("Design and approval status"), which
quotes the label for the CT17 records, is renamed with them.

### Not covered

- **Anything the records themselves exclude or defer.** Examples: CT17 concrete
  bindings (`PENDING_LEADER_INPUT`), the CT16 deferred Final items, and the retained
  CT14 and CT17 Final inventories classified as pending, deferred or Leader-reserved.
- **Records with another label.** The ADR002 slices (`DELEGATED_APPROVED`),
  `CT01.identity` (Leader approval of 18 October 2026), ADR003 and the records of
  8 November 2026 keep their own labels.
- **Proposals that were never approved.** These are:
  - the CT06 production/enablement proposal (`PROPOSED_NOT_EFFECTIVE`; ADR001 §13 and
    `docs/adaptive-learning.md` §19);
  - the CT14 coverage proposal;
  - the 18 October CT16 and CT17 proposal records;
  - every `PROPOSED_LEADER_RESERVED`, `DEFERRED` or `BLOCKED_BY_MISSING_EVIDENCE`
    disposition in ADR002.
- **Risk acceptances.** This record accepts no residual risk, including ADR003's
  `PENDING_LEADER_RISK_ACCEPTANCE` items.
- **Implementation authorization.** `LEADER_APPROVED` never authorizes
  implementation, integration verification, deployment or release.
- **Future records.** New approvals need their own record. Their review route for
  sole-Leader CODEOWNER paths is still a Leader decision (planning item LD-09).
- **Text outside `docs/`.** The comment in `infrastructure/vm/deploy.sh` (line 6)
  still quotes the old label. The rename was limited to `docs/`.

### Consequences

- Contracts and implementations that rely on these records may treat them as
  effective approvals of their stated scope.
- Checkpoints that consume them no longer wait for an effectiveness ruling.
- The Leader remains the approval authority for every pending checkpoint.

### History

- **8 November 2026, earlier revision (not merged).** PR #227, commit `cf44876`,
  proposed `LEADER-RECOGNITION-2026-11-08-r1`. That revision added this ADR as
  `004-leader-recognition-of-delegated-approvals.md` with a new label,
  `LEADER_RECOGNIZED_EFFECTIVE`, and left every original occurrence untouched.
- **8 November 2026, this revision.** The Leader chose the in-place rename to
  `LEADER_APPROVED` instead. This revision replaces the earlier one in the same
  pull request, and `LEADER_RECOGNIZED_EFFECTIVE` is not used.

<a id="adr002-status-and-authority"></a>

## Bounded Interim delegation

| Record | Authority and scope |
| --- | --- |
| [Status and authority](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L3-L8) | DECISION_AUTHORIZED; explicit Leader selection of CT20.I on 11 October 2026. |

DECISION_AUTHORIZED. The Project Leader explicitly selected CT20.I and activated Level B for the bounded contracts below on2026-10-11 Asia/Ho_Chi_Minh. This ADR is proposed through protected review; it is not evidence that canonical main has merged it, that application features exist, or that implementation has been authorized. Once merged it records the specified approved slices. The isolated execution ledger preserves all58 source dispositions and exact instruction provenance; no entire contract family is approved by its slice label.

Sources: official project-requirements PDF; approved architecture/data model; ADR001; AGENTS.md; completed audit/readiness/governance packages; accepted planning graph33a0cc601d39bd866d02aecde70ef50509ab716c. The155 optimized IDs/212 mappings, Stage5 certified67 Issues and56 child links remain unchanged. The428 expanded graph edges and352 staging relationships are conditional prerequisites, not universal whole-Issue blockers. This ADR introduces no new native Issue dependencies, physical schema, module boundary, roles or production infrastructure.

<a id="adr002-ct20i--leader_authorized_by_explicit_instruction"></a>

## CT20.I — LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION

Original record: [CT20.I — LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L11-L22).

Core Authentication/Authorization; real browser → backend REST → PostgreSQL Course catalogue/detail; deterministic local mastery calculation/classification with executed and independently verifiable results. Integrated quiz → grading → persisted mastery/progress → recommendation → map is Stretch. Preserve English Interim report (six required sections, maximum10 pages), weekly contributions, evaluation plans/results, lecturer-accessible prototype, external verification and required submission documentation. Deadline2026-11-01 23:59 Asia/Ho_Chi_Minh. No direct conflict found in the official Interim requirements; this does not waive full Final requirements.

Rationale: Select the three expressly authorized components; do not promote every Final acceptance criterion into Interim Minimum.

Alternatives considered: Stretch gives stronger integration evidence but adds event/progress/routing/coverage contracts; selecting every Final feature now increases the Interim critical path. Local mocks alone cannot establish core integration or external access.

Owner: Leader, all seven capability/evidence owners. Consumers: CT20, QA14, DO03. Checkpoints: ['QA14.I-minimum.plan', 'DO03 selected scope'].

Deferred: Unselected Stretch/Final capabilities; actual deployment, report, contribution evidence and academic submission remain separate gates.

<a id="adr002-verification-and-integration-gates"></a>

## Interim verification and integration limits

| Record | Authority and scope |
| --- | --- |
| [Verification and integration gates](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L230-L235) | Historical baseline gates; later effective amendments resolve only their named scope. |

These decisions are contracts, not delivered features. Validate OpenAPI and contract consistency in this documentation change; run the relevant approved feature tests in a separately authorized implementation task. Protect all immutable Flyway/reference artifacts. Auth logout/revocation remains a security decision; the selected core Auth flow cannot be declared wholly accepted while its required logout semantics are unresolved. Human-readable instructor identity requires approved module-boundary design before that criterion can be satisfied. Current catalogue DTOs remain bounded and partial against full US-02. The local mastery policy has no authority over Final settings, grading, persistence or routing.

Independently reviewed arithmetic and actual executable prototype results remain mandatory. Self-authored expected values are not independent evidence. External deployment, real access validation, report/contribution records and submission remain unfulfilled external gates. Existing1-hour JWT configuration has not been changed by these docs; approved15-minute policy is a future implementation target. Required code-owner approval, last-push review, Backend/Frontend checks and protected merge remain in force.

<a id="adr002-full-source-disposition-inventory"></a>

## Original Interim disposition inventory

| Record | Authority and scope |
| --- | --- |
| [Full source disposition inventory](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L236-L299) | 11 October 2026 inventory; retained as provenance, with later amendments linked by topic. DEFERRED here never overrides a subsequently authorized scoped decision. |

| Decision | Disposition | Scope |
| --- | --- | --- |
| CT20.I | LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION | [CT20.I clauses](#adr002-ct20i--leader_authorized_by_explicit_instruction) |
| CT18.minimum | DELEGATED_APPROVED | [CT18.minimum clauses](architecture.md#adr002-ct18minimum--delegated_approved) |
| CT01.core | DELEGATED_APPROVED | [CT01.core clauses](authentication.md#adr002-ct01core--delegated_approved) |
| CT16.minimum | DELEGATED_APPROVED | [CT16.minimum clauses](frontend.md#adr002-ct16minimum--delegated_approved) |
| CT38.core | DELEGATED_APPROVED | [CT38.core clauses](runtime-and-storage.md#adr002-ct38core--delegated_approved) |
| CT03.catalogue | DELEGATED_APPROVED | [CT03.catalogue clauses](course.md#adr002-ct03catalogue--delegated_approved) |
| CT21.catalogue | DELEGATED_APPROVED | [CT21.catalogue clauses](course.md#adr002-ct21catalogue--delegated_approved) |
| CT06.prototype | DELEGATED_APPROVED | [CT06.prototype clauses](adaptive-learning.md#adr002-ct06prototype--delegated_approved) |
| CT24.calculation | DELEGATED_APPROVED | [CT24.calculation clauses](adaptive-learning.md#adr002-ct24calculation--delegated_approved) |
| CT01.identity | PROPOSED_LEADER_RESERVED | Material Auth public display-name lookup for Course would create a new cross-module identity contract. Recommend minimal UUID→public displayName application interface, no email/entities, after Auth/Course/Leader review; not required for instructorId-only bounded DTO. |
| CT15.I-data | DELEGATED_APPROVED | [CT15.I-data clauses](verification-and-evaluation.md#adr002-ct15i-data--delegated_approved) |
| CT14.interim | DELEGATED_APPROVED | [CT14.interim clauses](verification-and-evaluation.md#adr002-ct14interim--delegated_approved) |
| CT36.I-results | DELEGATED_APPROVED | [CT36.I-results clauses](verification-and-evaluation.md#adr002-ct36i-results--delegated_approved) |
| NC-EVIDENCE-MODE | DELEGATED_APPROVED | [NC-EVIDENCE-MODE clauses](verification-and-evaluation.md#adr002-nc-evidence-mode--delegated_approved) |
| CT17.I-scope | DELEGATED_APPROVED | [CT17.I-scope clauses](release-and-deployment.md#adr002-ct17i-scope--delegated_approved) |
| CT17.I-runtime | PROPOSED_LEADER_RESERVED | Actual provider, VM identity/size/budget, TLS/DNS, secrets, production origins and public/admin access must be provided/authorized before deployment. |
| CT17.I-access | DELEGATED_APPROVED | [CT17.I-access clauses](release-and-deployment.md#adr002-ct17i-access--delegated_approved) |
| NC-EXTERNAL-RECORDS | BLOCKED_BY_MISSING_EVIDENCE | Actual submission link, Google Doc/report, weekly contribution records, lecturer access instructions and reviewer/tester identities are external inputs. No academic submission or connected-account search authorized. |
| CT01.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT02 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT03.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT04 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT05 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT06.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT07 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT08 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT09 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT10 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT11 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT12 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT13 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT14.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT15.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT16.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT17.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT18.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT19 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT20.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT21.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT22 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT23 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT24.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT25 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT26 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT27 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT28 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT29 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT30 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT31 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT32 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT33 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT34 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT35 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT36.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT37 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT38.remaining | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT39 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |
| CT40 | DEFERRED | No new technical values approved. Preserve existing approved clauses and the prior family/slice definition. |

## Related references

[Decision index](README.md) · [Architecture](../architecture.md) · [Implementation and verification](../testing.md)
