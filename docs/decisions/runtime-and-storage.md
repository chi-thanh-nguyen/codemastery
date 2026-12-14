# Runtime and storage decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Runtime custody, privilege ceilings and storage mechanism contracts. The deployment and recovery guides own operator workflows; design approval grants no live privilege, cloud permission, exposure or deployment authority.

## Decision and revision map

### CT17-P6 r21 — transactional Auth email (7 December 2026)

Under the Leader's explicit PR #360 implementation/contract delegation,
[AUTH-EMAIL-2026-12-07-r1](authentication.md#transactional-authentication-email--7-december-2026)
extends the runtime matrix only for V014's three Auth technical tables. Exact
SELECT/INSERT/DELETE and restricted UPDATE rows are owned by the
[deployment matrix](../deployment.md#transactional-authentication-email-activation)
and enforced by `deploy.sh`; no TRUNCATE, DDL, grant or ownership authority is
added. Predecessor migration admission remains fail-closed, with missing V014
tables allowed only during pre-migration provisioning, never complete verification.
Unaffected grants and protected integration/deployment gates remain effective;
this records delegated scope rather than independent acceptance.

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [001-modular-monolith-module-boundaries.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [002-interim-delegated-contracts.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [003-postgresql-alpine-su-exec-image.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/003-postgresql-alpine-su-exec-image.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [009-ct17-final-runtime-recovery.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 3 topic slices; unrelated decisions stay with their owning domain |
| [010-batch-05-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 5 topic slices; unrelated decisions stay with their owning domain |
| [012-batch-07-contract-approvals.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [014-hybrid-refresh-session-authentication.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [016-ad06-mastery-history-persistence.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [setup.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

## CT17 revision and approval lineage

| Revision | Original disposition | Effective scope and successor |
| --- | --- | --- |
| `CT17-F-RUNTIME-2026-11-09-r1` | `DELEGATED_PARTIALLY_APPROVED` | Codex under the Leader's “CodeMastery — Complete Batch 4 CP-033/034 \| CT17 Final Runtime & Recovery Contract Approvals” instruction of 9 November 2026; only identified policy clauses were approved, with the recorded missing-input/mechanism remainder unapproved. |
| `CT17-F-RUNTIME-2026-11-10-r2` | `DELEGATED_APPROVED` | Expanded explicit 10 November delegation completes the named remainder and changes the whole-checkpoint disposition only; approved r1 objectives, alternatives and F1/F2 predecessor constraints remain effective. Real resource provisioning, grants, incident data-loss/risk acceptance and production execution are not authorized. |

## Effective revisions and authority

- `CT17-F-RUNTIME-2026-11-10-r2` is `DELEGATED_APPROVED`; it extends r1's approved policy and replaces only the old whole-checkpoint missing-input disposition. Resource, credit and filesystem observations remain dated `LEADER_CONFIRMED` evidence, not live host or billing proof.
- `CT17-P6-PLAN-2026-11-15-r2` is a ceiling. A consumer needs its own dated matrix revision, implementation and CI evidence; real provisioning remains Leader-reserved. The deployment-derived matrix records later approved revisions and exact effective rows.
- Storage streaming, transaction-outcome and hostile-content restrictions remain effective. Runtime configuration or a completed adapter does not establish file-feature QA, public exposure or risk acceptance.

<a id="ct17-runtime-policy"></a>

## CT17 runtime policy

Original record: [ADR009 §3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L132-L185).

Approve the compatibility policy for the Leader-selected existing Azure VM and
single intended origin. Retain one deployable Java 25/Spring Boot 4.1.1 backend,
PostgreSQL, private MinIO plus one-shot initializer and existing Nginx frontend.
Use the existing base Compose plus approved
`infrastructure/vm/docker-compose.vm.yml`; no new service or VM topology.
Build off-host, qualify immutable linux/amd64 artifacts under B1/P8, preserve
persistent volumes and the complete approved Final feature scope.

Public application ingress remains HTTPS 443 to frontend TLS 8080, same-origin
`/api`; build frontend with `/api`, bind CORS to **https://codemastery.app** only
when implementation/deployment is separately authorized. Keep NONE forwarding,
host rejection, private backend/PG/MinIO/Console and independently verified
Docker/NSG packet-filtering boundaries. Existing source is engineering policy,
not proof of which host ports are exposed now. No HTTP/SSH firewall change,
wildcard origin, extra proxy or public health/storage exception is selected.

Retain P6 bootstrap/migrator/runtime separation, bounded grants, Flyway history
and Hibernate validation, no runtime DDL/role escalation, separate bucket-scoped
application storage identity and conflict-stop initialization. The existing
Interim runtime privilege matrix is not silently expanded for Final features:
each new consumer needs its effective contract and separately approved grants.
Neither a Final grant matrix nor physical schema migration is invented here.

Preserve approved `/etc/codemastery/tls` read-only directory mapping to
`/etc/nginx/tls`, UID 101 key mode 0400 and B3 ownership/traversal checks. The
historical `/etc/codemastery/runtime/.env` and `azureuser` remain discovery leads,
not approved actual Final locations/grants. Obtain metadata-only owner/mode/link/
ancestor checks and actual checkout identity; do not read private keys/.env.
Require a certificate actually matching `codemastery.app`, full-chain validation,
renewal/reload procedure with accountable operator and served-certificate readback.
No ACME client/challenge/listener, timer, secret path or new permission is added.

Capacity acceptance requires current VM/disk IDs and measurements: idle/peak
memory and startup/Flyway overhead; CPU and cost-14 BCrypt workload; PG/MinIO
working sets; available persistent/workspace bytes and inode headroom; backup
capture/upload/restore bandwidth and quiescence duration; restart/reboot behavior.
Use the actual selected Final workloads and approved feature oracles. No RPS,
heap/pool/tmpfs/latency or disk budget is guessed from historical 2 vCPU/8 GiB.
Stop capacity sign-off when measured peak plus required backup/recovery workspace
cannot fit actual available capacity. Do not weaken security or omit MinIO to fit.

Keep P8 restart behavior and dependency limits. Startup/init/migration/health
must succeed before actual feature checks. P9 update requires a qualified compatible
pre-update recovery point; image rollback never reverses a migration or accepts
data loss. Stop on unknown schema/image compatibility; preserve state and obtain
the Leader's recovery decision. The existing script explicitly excludes Final
backup/restore/renewal execution; this policy does not extend its implementation.

**Historical r1 disposition, 9 November 2026:** whole CP-033 remained blocked
on the [r1 resource, custody/access, origin/TLS and artifact inputs](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L76-L108),
even though L1–L4 were resolved. `CT17-F-RUNTIME-2026-11-10-r2` replaces that
whole-checkpoint disposition with technical approval under the exact authority
and [custody/admission scope below](#adr009-runtime-custody-tls-renewal-and-resource-admission).
Actual funding, measurements, grants, artifact admission and operational
acceptance remain execution gates; technical approval supplies none of them.

<a id="adr009-runtime-custody-tls-renewal-and-resource-admission"></a>

## Runtime custody, TLS renewal and resource admission

Original record: [ADR009 §9.3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L618-L665).

- Retain §3's one-VM/private-services topology, sole frontend HTTPS 443 ingress,
  same-origin `/api`, exact `https://codemastery.app` origin, P6 separation and
  existing Compose override. No new numeric CPU/memory limit is justified by RAM
  alone: resource admission uses measured startup/peak workload plus simultaneous
  capture/restore workspace against actual available bytes/inodes/RAM/CPU. Record
  numeric budgets from those measurements before deployment; never lower BCrypt
  cost or drop a store to fit. Off-host builds, no on-VM dependency downloads.
- **Select future runtime custody**: root-owned `/etc/codemastery/runtime` 0700,
  `.env` inside it root-owned 0600, single link, trusted non-writable ancestors;
  explicit env-file parsing, never shell-source or print values. Select immutable
  root-owned checkout `/opt/codemastery/releases/<full-source-sha>` (directories
  0755, no other writer), using the existing deployment script and explicit source
  revision. Keep archives under root-only `/var/lib/codemastery/releases`.
  These are approved intended bindings, not claims the directories already exist.
  Root-run script is compatible with the existing Docker/TLS preflight; use only
  independently verified existing sudo authority. `sudo docker` alone does not
  establish authority to run an arbitrary root script. No Docker-group grant,
  permissive key modes, global Git trust exception or new account is selected.
- **Select renewal design using the existing acme.sh TLS-ALPN-01 mechanism**,
  avoiding a new DNS API secret/provider and port 80 ingress. Root custody at
  `/etc/codemastery/acme` 0700; daily systemd renewal check at 03:30 UTC, persistent
  missed-run handling and exclusive renewal/deploy/capture lock. Attempt renewal
  when remaining validity is at most 30 days; expiry warnings at 30/14/7 days,
  any failed renewal is visible immediately. Only a due challenge briefly stops
  frontend to free 443; it must preserve other services/state and restart the
  previous frontend on challenge failure. No unconditional daily frontend stop.
  First qualify the actual pinned acme.sh version and staging challenge, including
  deadline/failure cleanup, before enabling this timer. No DNS-01 plugin or DNS
  grant is assumed. Demo/change freeze prohibits an unplanned challenge outage.
- Validate new leaf SAN `codemastery.app`, trusted full chain, key correspondence,
  validity and permissions in root-only staging before atomically replacing
  `fullchain.pem`/`privkey.pem` under the existing directory bind. Keep key UID101
  0400; do not replace only a bind-mounted single file. Nginx config test and
  reload/restart then verified served-certificate readback must pass; retain the
  prior unexpired pair for recovery. No validity of the old-hostname certificate
  is extended to this domain. No TLS secret or actual renewal is changed here.
- Keep P8 health/start/restart and P9 update/rollback rules. Stop on config/init/
  migration/health failure; do not expose public health or MinIO. Pre-update
  qualified coordinated recovery point and schema/image compatibility evidence
  are mandatory. An image rollback cannot undo Flyway or accept actual data loss.
  Final feature grants remain consumer-owned P6 extensions, never blanket grants.

All runtime technical choices and the actual account/financial policy binding are
resolved. CP-033 is technically approved; unknown current credit/expiry remains
an explicit execution gate, as do actual measurements, grants and Final admission.

<a id="adr009-dated-leader-resource-and-credit-evidence"></a>

## Dated Leader resource and credit evidence

Original record: [ADR009 §10.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L952-L986).

**Provenance: `LEADER_CONFIRMED`, not independently Azure-API-verified.** The
Project Leader explicitly attests the following Azure Portal observations on
10 November 2026. Only the minimum authorized identity/evidence is recorded;
screenshots, student email and billing-account details are not included.

| Source and observation time | Attested observation | Scope / interpretation |
| --- | --- | --- |
| Azure subscription/VM views, 10 November | Subscription **Azure for Students**, status **Active**; Leader role **Owner**; **vm-codemastery** in **rg-codemastery**, same full VM Resource ID already recorded in §9.2 | Confirms the supplied account/resource identity within the attestation; does not prove current VM disk/capacity, OS permissions or resource-specific operating costs |
| Education → Overview, approximately **11:05 ICT, 10 November** | Available promotional credit **$88 out of $100**; **355 days** until expiration as displayed; expiration **31 October 2027**; November costs **$12.00** | Dated UI evidence of balance/expiration; neither an API retrieval nor a guarantee of future balance/availability |
| Earlier Azure Cost Analysis observation, same date | Actual cost **$10.12**; November forecast **$31.43**; Azure Budget **None** | Separate UI observations: do not add $12.00 and $10.12, derive another remaining balance from them, or treat forecast as incurred/guaranteed cost |
| Separate Azure Sponsorships website, same date | “This account does not have an active Sponsorship” | Does not establish expiry of the student offer: the actual subscription was shown Active and Education Hub separately supplied its balance and expiration |

**Current evidence disposition:** credit balance and expiration are now supplied
as dated **LEADER_CONFIRMED** evidence. The former `MISSING_EVIDENCE` label for
these two observations in §§9.1–9.3 and earlier handoffs is **HISTORICAL_ONLY**;
it is not an unresolved request for the already supplied 10 November figures.
The original r1/r2 records are retained rather than backdating the new evidence.

The course Final deadline, **13 December 2026**, precedes the displayed expiration.
That comparison and the $88 balance do **not** establish adequate credit through
Final, measured capacity, operational funding approval or production admission.
Before execution, refresh applicable balance/expiry evidence and assess actual
VM/storage/network costs, forecast-to-Final feasibility, selected backup costs,
available disk/workspace/capacity and required runtime access. Stop if unavailable
or insufficient; do not silently replace the VM or switch to paid operation.

The unchanged financial policy permits **existing Azure for Students promotional
credit only**. Paid-subscription conversion and spending beyond approved credits
remain prohibited. New billable storage/infrastructure/resources or privilege
grants require separate authorization within that credit-only boundary.
A confirmed balance grants none of these and
supplies no residual-risk or actual incident data-loss acceptance.

<a id="adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers"></a>

## CT17-P6-PLAN-2026-11-15-r2 — least-privilege ceiling for Batch 2–7 consumers

Original record: [ADR012 §19.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L1024-L1078).

*Revision r2 (§21 R05) adds `enrollments.last_visited_at` and `quiz_questions.position`
to the ceiling and states the scope of unlisted relations; r1 was otherwise identical.*

The effective CT17-P6 extension procedure (deployment record, “Deferred privileges and
extension procedure”, r1 and the Leader-approved r2) requires a dated **matrix**
revision to ship together with the implemented consumer, `RUNTIME_PRIVILEGE_MATRIX`
in `infrastructure/vm/deploy.sh` and the CI consumer tests. A matrix revision now,
before any Batch 2–7 consumer exists, would break that procedure (and the CI contract
test that pins r1 and r2). The compatible decision is therefore a **ceiling**, not a
matrix revision: each consumer's implementation PR adds a dated revision with exactly
the privileges its SQL exercises, **never exceeding** the row below, plus its script
and CI changes. Grants on any real database stay Leader-reserved operations; nothing
is granted by this record.

| Relation | Ceiling for runtime role | Contract basis | Never granted |
| --- | --- | --- | --- |
| `users` | existing r2 + UPDATE (role, account_status) | CT12.user; its `FOR NO KEY UPDATE` row locks use these columns (§10.1) | email, display_name, id updates; DELETE |
| `courses` | existing + INSERT; UPDATE (title, description, prerequisite_description, publication_status, adaptive_enabled, adaptive_settings) | CT21.authoring, CT06 settings, CT12.course | instructor_id update; DELETE |
| `chapters` | SELECT, INSERT, UPDATE (title, position) | CT21.authoring, reorder | course_id update; DELETE |
| `lessons` | SELECT, INSERT, UPDATE (title, content_markdown, position, publication_status) | CT21.authoring, CT12/CT32 hide | chapter_id update; DELETE |
| `learning_materials` | SELECT; INSERT; UPDATE (title, publication_status, text_content, external_video_url, object_key, original_filename) | CT21.authoring, CT09 | lesson_id, material_type update; DELETE |
| `enrollments` | existing + UPDATE (resume_lesson_id, last_visited_at) | CT22.resume: pointer and time are written atomically (ADR006 `CT22-RESUME-SCHEMA-2026-11-09-r1`); `last_visited_at` is listed once its approved migration exists (r2) | id, user_id, course_id updates; DELETE |
| `lesson_progress` | SELECT, INSERT, UPDATE (completed, mastery_skipped) | CT22.progress, CT22.atomic | DELETE |
| `skills` | SELECT, INSERT, UPDATE (name, description), DELETE | CT05 (deleteSkill) | course_id update |
| `skill_prerequisites`, `lesson_skills` | SELECT, INSERT, DELETE | CT05 add/remove, map/unmap | UPDATE |
| `quizzes` | SELECT, INSERT, UPDATE (title, kind, time_limit_seconds, publication_status), DELETE | CT23 replace/delete unused hidden | course_id update |
| `questions` | SELECT, INSERT, UPDATE (skill_id, prompt, kind, difficulty, options, correct_options), DELETE | CT23 replace/delete unused | — |
| `quiz_questions` | SELECT, INSERT, UPDATE (position), DELETE | CT23 composition replacement under the deferrable position uniqueness (r2: an in-place reorder may update positions) | quiz_id, question_id updates |
| `attempts` | SELECT, INSERT, UPDATE (submitted_at, score_percentage) | CT04 | user/quiz/number/start/expiry updates; DELETE |
| `attempt_answers` | SELECT, INSERT, UPDATE (selected_options, is_correct) | CT04 save/grade | DELETE |
| `assignments` | SELECT, INSERT, UPDATE (lesson_id, title, instructions, deadline_at, publication_status) | CT10.rest; ADR010 §10 `FOR UPDATE` and §3.3's `FOR SHARE` admission lock (row locks need UPDATE on one column) | course_id update; DELETE |
| `submissions` | SELECT, INSERT, UPDATE (object_key, original_filename, submitted_at, grade_percentage, feedback, graded_at) | CT10 replacement/grading | assignment/user updates; DELETE |
| `learner_skill_masteries` | SELECT, INSERT, UPDATE (state) | CT08.execution | DELETE |
| `path_recommendations` | SELECT, INSERT | CT07 (history is append-only) | UPDATE, DELETE |
| `discussion_posts` | SELECT, INSERT, UPDATE (is_hidden) | CT30.posts, CT32.hide (also enables the parent `FOR SHARE` lock) | content/author/lesson updates; DELETE |
| `notifications` | SELECT, INSERT, UPDATE (is_read) | CT11 (`ON CONFLICT DO NOTHING` needs INSERT only) | message/user updates; DELETE |
| `content_reports` | SELECT, INSERT, UPDATE (status, resolved_at) | CT30.reports, CT32 | reason/target/reporter updates; DELETE |
| `audit_logs` | SELECT, INSERT | CT31 | UPDATE, DELETE (already permanently prohibited) |

Column-level UPDATE means implementations must issue targeted updates (or an
equivalent dynamic update) and prove them with the existing real-backend privilege
test under the runtime role; a JPA full-row update that touches a forbidden column is
an implementation defect, not a reason to widen the ceiling. Relations not listed
(`password_reset_tokens`, `flyway_schema_history`) keep their effective r1/r2 rows;
this ceiling neither widens nor narrows them. A ceiling that omits a column an
effective contract must write is a defect of this record, corrected by a dated
revision of the ceiling, never by a consumer exceeding it. Verification: B7-O18.
TRUNCATE, REFERENCES,
TRIGGER, MAINTAIN, DDL and grant options remain permanently prohibited. Gates: each
consumer's dated matrix revision, script and CI change; infrastructure review
(@tihh647-ui) and Leader CODEOWNER review; and Leader-authorized provisioning on any
real host.

<a id="adr016-d3--ct17-p6-privileges-2026-11-23-r8-runtime-privileges"></a>

## D3 — `CT17-P6-PRIVILEGES-2026-11-23-r8`: runtime privileges

Original record: [ADR016 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/016-ad06-mastery-history-persistence.md#L133-L143).

The normative record is
[deployment.md](../deployment.md#ct17-p6-privileges-2026-11-23-r8--ad06-mastery-and-history-writes-within-the-adr012-192-ceiling-23-november-2026).
`learner_skill_masteries`: INSERT; SELECT (user_id, skill_id, state); UPDATE (state).
`path_recommendations`: INSERT. Both rows are narrower than the ceiling. PostgreSQL 17.11 was
measured to require SELECT on the conflict-target columns and on `state` for the upsert;
without them it fails with 42501. AD06 issues no read, so no table-level SELECT is granted. The
matrix, `verify_role_separation` and the two VM tests change together. No HTTP operation reaches
the adapters yet, so the real-backend runtime test gains no case; AD13 adds it.

<a id="adr001-15-batch-5-storage-and-learner-name-boundaries--12-november-2026"></a>

## Batch 5 storage and learner-name boundaries — 12 November 2026

Original record: [ADR001 §15](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L933-L945).

[ADR010](assessment.md) records the delegated Batch 5
decisions. The shared `infrastructure/storage/FileStorage` port (§7 there) is used
only by Course `LearningMaterialService` and Assessment `SubmissionService`, after
their own CT03-based admission; no module reaches another module's data through
storage, and object keys never cross the REST boundary. Assignment writes serialize
on Assessment's own Assignment row and do not use or widen ADR005/ADR007 Course
guards. `CT01-LEARNER-NAMES-2026-11-12-r1` adds one read-only Auth method that only
Course calls, plus a Course owner-scoped method for Assessment, preserving the
Assessment → Course → Auth direction in §12.6. No event, Admin mutation or
architecture change is introduced; review, integration and implementation remain gates.

<a id="adr002-ct38core--delegated_approved"></a>

## CT38.core — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L70-L81).

Retain current names DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD, JWT_SECRET/JWT_EXPIRATION, CORS_ALLOWED_ORIGINS, VITE_API_BASE_URL and SCHEDULING_ENABLED; do not claim current placeholders implement validation. New Auth target JWT_EXPIRATION defaults PT15M and must equal PT15M for this Interim policy; audience codemastery-api and issuer codemastery are fixed to this single application. Fail consumed configuration binding on missing/placeholder secret, invalid hex key, invalid duration, malformed/empty API origin or invalid consumed datasource input. No secret defaults. Only public API address crosses into VITE_*; nothing sensitive. Host local ports/bindings remain existing8080/5173 and Compose service overrides; exact existing local CORS origin http://localhost:5173, no wildcard origins. Test secrets are generated ephemerally, not committed; disposable test database and scheduler disabled as documented. Validate optional integrations only when actually consumed; declaring placeholders alone is not proof of startup validation.

Rationale: Typed fail-fast consumed configuration prevents misleading defaults while avoiding mandatory unused integrations for a bounded local calculator. Current one-hour JWT fallback is existing configuration, not approved new policy; implementation changes are a later task.

Alternatives considered: Blanket reuse of local Compose defaults misroutes browsers and weakens deployment security; inventing new env names or silently selecting ports expands the contract. Secret managers/new services are outside Minimum.

Owner: Leader; Auth, Frontend and Infrastructure reviewers. Consumers: CT38, SH01, AU05, AU06, FE03, QA01. Checkpoints: ['CT38.core', 'SH01 config', 'AU05/AU06 runtime', 'QA01 selected config'].

Deferred: Real secrets, production DNS/origins/credentials and runtime config edits; password reset/storage/scheduler business values not newly approved.

<a id="adr010-4-ct09authorization"></a>

## CT09.authorization

Original record: [ADR010 §4](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L123-L152).

**Select backend-mediated streaming; reject pre-signed URLs.** The approved
deployment keeps MinIO private behind one HTTPS origin (CT17-2026-10-24-r1 P1
single-origin ingress and P2 private storage connectivity; ADR009 private
topology), and bearer tokens never travel in URLs (CT01 bearer-only transport). Pre-signed URLs would expose MinIO or add a proxy/origin/CORS/TLS path, would
place a reusable capability in a URL and could not re-check authorization (for
example after a learner leaves). Streaming costs backend bandwidth, bounded by §6.

Every upload or download authenticates (CT01), checks role and resource rules,
and completes all scoping **before** a file part is read or storage is called.
Implementation uses lazy multipart resolution (`spring.servlet.multipart.resolve-lazily=true`)
and §11's multipart binding, so that admission precedes reading any part; the
configured size limit bounds a part once it is read. Administrator inherits nothing.

| Operation | Actor | Admission before reading the part or storage |
| --- | --- | --- |
| File material create/replace | owning Instructor | CT03 `requireLessonOwnership(courseId, lessonId)`; the write itself re-checks inside ADR005's `withCourseConfigurationWrite` (§11) |
| File material download | admitted Learner or owning Instructor preview | Package-private CT03 `requireMaterialReadAccess(courseId, lessonId, materialId)` from `LearningMaterialService`, then a material row of type `file` in the same coherent snapshot |
| Submission create/replace | self Learner | Learner assignment visibility (§12): exactly one CT03 gate (ADR001 §12.6) — `requireLearnerLessonAccess` for a lesson-bound assignment, otherwise `requireLearnerCourseAccess` — plus a published Assignment in that Course |
| Own submission download | self Learner | The same visibility plus `submissions.user_id` = trusted self |
| Submission list/download/grade | owning Instructor | CT03 `requireCourseOwnership(courseId)`, Assignment in that Course, Submission in that Assignment |

CT03's failure precedence applies: 401, 403 wrong role or published non-owner or
missing membership, 404 hidden/missing/foreign scope (never revealing another
Course or learner). A committed row whose object is missing is an integrity
failure (500), not 404, except for the concurrent-replacement case that §11's
download rule resolves first. Caller-supplied owner, learner, key or filename is
never trusted. §14 fixes the complete error precedence.

<a id="adr010-5-ct09lifecycle"></a>

## CT09.lifecycle

Original record: [ADR010 §5](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L153-L229).

**Object keys.** The backend generates every key; no client text enters it:
`materials/{uuid}` for file materials and `submissions/{uuid}` for submissions,
where `{uuid}` is a fresh lowercase canonical random UUID v4 per stored object.
Keys match `^(materials|submissions)/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`;
a stored key that does not match fails closed (500). Keys are never reused or
overwritten and never appear in REST, logs, frontend state or URLs.

**Accepted types.** Validation uses the filename extension (case-insensitive) and
the leading bytes; the client part `Content-Type` is ignored.

| Use | Extension | Stored/served media type | Required leading bytes |
| --- | --- | --- | --- |
| File material (architecture §4.2 slides/attachments) | `.pdf` | `application/pdf` | `%PDF-` |
| Submission | `.pdf` | `application/pdf` | `%PDF-` |
| Submission | `.zip` | `application/zip` | `PK\x03\x04` or `PK\x05\x06` |

No archive extraction, PDF parsing/rendering, code execution, malware scanning or
plagiarism check runs on the server. Each request carries exactly one file.

**Size.** A part of zero bytes is invalid (400). A part larger than §6's limit is
rejected (413). The limit is configuration, not a number chosen here.

**Filename.** `original_filename` stores the client's final name verbatim after
these checks: nonblank, at most 255 UTF-8 bytes, no `/`, `\` or control character
(U+0000–U+001F, U+007F), extension allowed for the use. Violations are 400; the
backend never silently renames. Downloads present it (§11); it is never part of a key.

**Write order and replacement.** Store the object first; then, in one database
transaction, insert or update the row that references the new key. A row never
references an object that was not completely stored. The storage call and every
deletion run outside any database transaction. The file operation itself begins
the **outermost** transaction for the row write (ADR005's guard joins it for file
materials); called inside an existing transaction it fails with a safe 500 before
storage, because only the outermost owner can observe how the transaction ended.

The service classifies that ending into exactly one outcome and deletes only what
the outcome proves unreferenced:

| Outcome | Exact condition | Object deletions |
| --- | --- | --- |
| **Confirmed commit** | The transaction manager reports completion as committed (Spring `TransactionSynchronization.STATUS_COMMITTED`) | Delete the superseded object (replacement only); keep the new one |
| **Confirmed not committed** | The failure happened **before the commit phase began**: in admission re-checks, locks, validation, the clock check, a statement or the explicit flush that ends the transaction body. No COMMIT was sent, and PostgreSQL never commits a transaction without one | Delete the new object; keep the superseded one, which the unchanged row still references |
| **Unknown outcome** | The commit phase began (Spring's `beforeCommit` callback ran) and committed completion was not observed: an exception during or after COMMIT, a lost acknowledgement, a connection failure, or a reported rollback after the commit request | Delete **neither** object |

The transaction body flushes all writes explicitly before it returns, so constraint
and statement failures fall into the second outcome rather than the third. A
status that Spring derives after a commit-phase exception (including
`STATUS_ROLLED_BACK` from a rollback attempted after a failed commit) is **not**
proof of rollback, in line with ADR005 §13.3. A database that reports an error for
COMMIT on a live connection has rolled back, but this contract does not require
distinguishing that case: keeping both objects costs at most one orphan, while a
wrong deletion would destroy a file that a committed row references. An unknown
outcome returns a safe 500, logs one safe record (operation, row ID, correlation ID,
never a key) and is resolved by the next ordinary read: the row then names
whichever key actually committed, and the other object is an orphan that is never
served. If `store` itself fails, the fresh key was never referenced, so one
best-effort `delete` of that key runs before the 500.

All deletions are best effort: a failed deletion is logged safely and leaves an
orphan. Deleting the superseded object immediately after a confirmed commit can
race with a download that read the old row; §11 defines that outcome. No
delayed-deletion queue or retention window is added.

**Deletion.** No REST operation deletes file materials (CT21 approves no hard
delete) or submissions. Objects are deleted only under the outcome table above.
Hidden or left content keeps its objects; no retention or expiry policy is
introduced.

**Orphans.** An object under an approved prefix referenced by no row is an
orphan. Orphans are never served, because downloads require a row. The application
runs no sweeper or listing. Any reconciliation is a separately authorized operator
procedure under ADR009's write quiescence: a dry-run listing first, then deletion
only of keys unreferenced at the quiesced cut. Storage waste stays bounded by
failed operations times the size limit.

<a id="adr010-6-ct09config"></a>

## CT09.config

Original record: [ADR010 §6](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L230-L264).

Reuse the existing names only; no new variable is introduced:
`STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`,
`STORAGE_SECRET_KEY`, `STORAGE_PATH_STYLE_ACCESS` (`codemastery.storage.*`) and
`MAX_UPLOAD_SIZE` (`spring.servlet.multipart.max-file-size` and `max-request-size`).

- **Validation on consumption.** When the storage adapter bean is created (CT38.core
  validates optional integrations when consumed): endpoint is an absolute `http` or
  `https` URL with a host and no user information, query, fragment or path other
  than `/`; region nonblank; bucket a valid S3 bucket name (as the existing
  initializer checks); access and secret key present, non-placeholder; path-style
  an explicit boolean. Failure stops startup with a message naming the input,
  never its value.
- **Upload limit.** `MAX_UPLOAD_SIZE` is a Spring `DataSize` from 1 byte to
  2147483647 bytes (representation bound, not a recommendation). The application
  enforces it per file part as well. The `20MB` fallback in `application.yml` is
  current local configuration, not approved policy: deployment and acceptance
  require an operator-recorded explicit value. Because one variable also sets the
  request limit, a file within the multipart framing margin of the limit may be
  rejected with 413; a file above the limit is always rejected.
- **Identity.** The backend uses only the application identity (`STORAGE_*`), never
  `MINIO_ROOT_*`; it never creates buckets, changes policy or enables anonymous
  access. The initializer keeps provisioning the bucket-scoped
  Get/Put/Delete/List/Location policy, which suffices for §7.
- **Secrets.** No credential in source, documentation, logs or `VITE_*`. The
  frontend receives no storage setting.
- **Production values.** Endpoint, bucket, region, credentials and the upload
  limit for the VM come from CP-033 r2 custody and operator records. The ingress
  proxy body limit must be explicitly configured before an upload is exposed.
  The original instruction to allow the file limit plus framing is refined by
  the delegated single-cap selection below; the backend already applies the same
  limit to the whole multipart request. Spooled multipart parts use the
  backend's temporary storage (tmpfs under the release restrictions), so the memory
  budget gate recorded in deployment also applies.


### Delegated production upload selection — 5 December 2026

The Leader authorized the CI/CD readiness implementation and delegated the upload
selection in the current Codex chat. Select **20971520 bytes (20 MiB)** for future
releases, preserving the existing local fallback's magnitude. Release manifests,
frontend image labels, Nginx, Compose and VM preflight bind the same explicit
canonical byte value; conflicting values refuse deployment.

This refines only the earlier proxy-plus-framing instruction: Nginx caps the whole
request at Spring's existing request cap. Framing counts toward it, so a 20 MiB
file is not promised to fit; CT09's existing 413 behavior is unchanged. Concurrent
workload/tmpfs qualification, admission and separate deployment authority remain
required. [PR #349](https://github.com/chi-thanh-nguyen/codemastery/pull/349) records
the rationale and verification; no change to the running release is implied.

<a id="adr010-7-ct09interface"></a>

## CT09.interface

Original record: [ADR010 §7](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L265-L329).

Existing `backend/src/main/java/com/codemastery/infrastructure/storage/FileStorage.java`
is the shared storage port; existing `infrastructure/storage/s3/S3FileStorage.java`
is its only production adapter, using the existing AWS SDK v2 `s3` dependency.
Course `LearningMaterialService` and Assessment `SubmissionService` depend only on
the interface. No other module, controller or frontend reaches storage.

```java
import java.io.IOException;
import java.io.InputStream;

public interface FileStorage {
    void store(String objectKey, InputStream content, long contentLength, String mediaType);
    StoredObject open(String objectKey);
    void delete(String objectKey);

    record StoredObject(long contentLength, String mediaType, InputStream content)
            implements AutoCloseable {
        @Override
        public void close() throws IOException {
            content.close();
        }
    }

    class FileStorageException extends RuntimeException {
        public FileStorageException() {
            super("File storage operation failed.");
        }
    }
    final class ObjectNotFoundException extends FileStorageException { }
}
```

- `store` requires a §5-valid key, `contentLength` ≥ 1 and an §5 media type; it
  writes exactly `contentLength` bytes (a shorter or longer stream fails) and sets
  that media type as object metadata. It does not overwrite in a meaningful case,
  because keys are fresh random values.
- `open` returns length, media type and a stream that the caller closes. It raises
  `ObjectNotFoundException` **only** when the provider answers that the key does not
  exist in the configured bucket: the S3 error code `NoSuchKey` (HTTP 404). Every
  other failure raises plain `FileStorageException`: `NoSuchBucket`, `AccessDenied`
  or any other error code, a 5xx, a timeout, a connection or TLS failure, a
  malformed response, or a reported length or media type that does not match the
  §5 table. A provider failure is never reported as a missing object. Errors while
  reading the returned stream surface as `IOException` from the stream.
- `StoredObject.close()` delegates to the underlying `InputStream.close()` and
  propagates its checked `IOException`; it does not wrap it in a storage-provider
  rejection or delete any object. `store`, `open` and `delete` retain their unchecked
  exception contract. Download callers own the returned resource and use
  try-with-resources (or equivalent `finally` cleanup), including header preparation,
  copy failure and client disconnect. A close failure before response commitment
  maps to safe 500; after commitment it aborts the response. Never expose the
  exception message. If copying and closing both fail, preserve the copy failure
  as primary and the close failure as suppressed, as try-with-resources does.
- `delete` is idempotent: a missing object is success.
- Invalid arguments raise `IllegalArgumentException`; provider failures raise
  `FileStorageException` with a safe message. All of them map to a safe 500, with
  no automatic retry, except the single download re-read that §11 allows for
  `ObjectNotFoundException`.
- No list, presign, public URL, bucket or policy management, multipart-upload,
  versioning or encryption API is exposed. Streams are not buffered whole in memory.
- The adapter must use finite connection and request timeouts recorded in its
  configuration and qualified in tests; no value is selected here.

<a id="adr010-11-ct09rest"></a>

## CT09.rest

Original record: [ADR010 §11](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L412-L525).

[OpenAPI](../api/openapi.yaml) owns the normative Batch 5 Course representations.
At their 12 November 2026 approval, ADR010 recorded the operations below as
`APPROVED_NOT_IMPLEMENTED`. The current
[CourseStructureController](../../backend/src/main/java/com/codemastery/modules/course/api/controller/CourseStructureController.java)
and [LearningMaterialService](../../backend/src/main/java/com/codemastery/modules/course/application/service/LearningMaterialService.java)
implement all five operations with the corresponding
[security matchers](../../backend/src/main/java/com/codemastery/modules/auth/infrastructure/security/SecurityConfig.java).
Implementation does not establish independent acceptance, security admission or exposure authority.

| Operation | Behavior |
| --- | --- |
| `POST /api/instructor/courses/{courseId}/lessons/{lessonId}/file-materials` | multipart `title` + `file`; creates a hidden `file` material; 201 `FileMaterialMetadata` |
| `PUT .../file-materials/{materialId}` | JSON `{title}`; 200 |
| `PUT .../file-materials/{materialId}/file` | multipart `file`; replaces the object (§5); 200 |
| `PUT .../file-materials/{materialId}/publication` | `PublicationWrite`; 200 |
| `GET /api/courses/{courseId}/lessons/{lessonId}/materials/{materialId}/file` | binary download for an admitted Learner (published material) or owner preview |

Course mutations use ADR005's unchanged `withCourseConfigurationWrite` guard, as
ADR006 §5 requires for every existing-Course authoring mutation; titles are trimmed
and nonblank. File material type and Lesson are immutable. The JSON metadata keeps
CT21's `FileMaterialMetadata` shape: no key, filename or URL. Bindings: existing
`CourseStructureController`, `CourseStructureRequests`, `CourseStructureResponses`
and `LearningMaterialService`; nested records only, no new file.

**Multipart binding** (every Batch 5 multipart operation, here and in §12). The
controller method declares no `@RequestPart`, `@RequestParam`, `MultipartFile`,
`Part`, `@ModelAttribute` or Bean Validation binding for the parts, because Spring
resolves such arguments, and therefore parses the body, before the method runs. It
receives the lazily resolved request (`MultipartHttpServletRequest` with
`resolve-lazily=true`) and passes the service an accessor that reads the parts only
when called. The service calls it only after §14 stage 3. Before that stage no
filter, interceptor, argument resolver or advice may call `getParameter*`,
`getParts`, `getPart`, `getInputStream` or `getReader` on the request; the
existing bearer filter reads only the `Authorization` header. The URL authorization
rule for these paths in the existing `SecurityConfig` is `authenticated()`, not
`hasRole(...)`: a role decided by the filter chain would answer 403 before the
415/400 of stage 2, contrary to §14. The role is decided by CT03 at stage 3.

**Early rejection of an unread body (transport limitation).** When admission
rejects a request whose body has not been read, the server answers without
consuming it and sends `Connection: close`. Tomcat drains a bounded amount of the
unread body and otherwise closes the connection; a client still sending a large
body can then see a connection reset before it reads the status. An ingress proxy
that buffers the request body delivers the status reliably. The client therefore
treats a network failure during an upload as an unknown outcome (§13), never as a
rejection with a known status, and never retries automatically.

**Wire rules.** Multipart requests contain exactly the named parts; a missing,
duplicate or unknown part is 400. The `file` part is raw binary, with
`Content-Disposition: form-data; name="file"; filename="..."`; a missing filename
is 400 under §5. `B5FileUpload` and `B5MaterialUpload` use an unconstrained file
property schema, and each multipart Media Type Object uses
`encoding.file.contentType: application/octet-stream`. No string schema,
`contentEncoding`, base64 conversion or JSON serialization applies to the bytes.
This follows [OpenAPI 3.1 §§4.8.14.3–5 and §4.8.15](https://spec.openapis.org/oas/v3.1.0.html#considerations-for-file-uploads).
The Encoding Object describes raw serialization, not the server's type admission:
the received part media type is still ignored in favour of §5's filename/signature.
PDF/ZIP download Media Type Objects likewise describe raw bodies without a string
schema. A successful download returns 200 with the full
body (no range support), `Content-Type` from §5's table derived from the stored
filename extension, `Content-Length`, `Content-Disposition: attachment;
filename="<ASCII fallback>"; filename*=UTF-8''<percent-encoded>` (RFC 6266/8187;
the fallback replaces non-ASCII, `"` and `\` with `_`), `X-Content-Type-Options:
nosniff` and `Cache-Control: no-store`. Storage is opened before the status is
written; a failure after streaming starts aborts the connection. Cross-origin
development needs `Content-Disposition` added to the CORS exposed headers.

**Download transaction and connection** (every Batch 5 download, here and in §12).
A download runs in phases, and no database transaction or pooled JDBC connection
is held while storage is called or the body is written:

1. **Read.** One read-only REPEATABLE READ transaction performs the complete
   admission (§4) and reads the row's key, filename and type, then ends. Its
   connection returns to the pool.
2. **Open.** `open(key)` runs outside any transaction.
3. **Write.** The status and the headers derived from the row read in phase 1 are
   written, then the stream is copied to the response and closed in a `finally`
   block, again outside any transaction. The controller is not transactional, and
   `spring.jpa.open-in-view` stays `false` as configured.

Authorization is decided at phase 1, as for any read: a membership or publication
change after phase 1 does not stop a body already being written, and the next GET
is admitted afresh. The headers always describe the object being written, because
both come from the same row read.

**Download versus concurrent replacement.** Phase 1 can name a key that a
replacement committed meanwhile and whose object §5 has already deleted. When
phase 2 raises `ObjectNotFoundException`, the service repeats phase 1 **exactly
once** in a new transaction, repeating the complete admission and reading the
current row. If the row now names a different key, it opens that key and serves it
with headers derived from the current row. If the key is unchanged, the row or
access is gone, or the second `open` fails in any way, the normal outcome applies:
404/403 from admission, otherwise 500. A missing object that the second read
explains as superseded is logged as a concurrent replacement, not as corruption.
Any other `FileStorageException` from `open` is a 500 at once, with no re-read: an
infrastructure failure is never retried as if it were a replacement race. The
re-read happens only before any status is written; once streaming has started, a
failure aborts the connection and the client may repeat the GET. The client never
retries automatically (§13); a repeated GET is an ordinary authorized download.

**Frontend transport (the multipart/download handling CT16-FINAL deferred).** The
existing `frontend/src/shared/api/httpClient.ts` gains two additive capabilities
and keeps its JSON callers, addressing, session-generation, abort and safe-error
behavior unchanged:

- multipart: sends `FormData` with the bearer token, lets the browser set the
  boundary, expects the operation's JSON status, and never retries automatically;
  append the selected `File` directly, or a `Blob` with the original filename
  explicitly supplied; never append file text, a JSON string or base64. The browser
  supplies each part's filename and may supply its own media type (§5 ignores it);
  a network failure and a 500 are reported to the caller as an **unknown
  outcome**, distinct from a rejection with a known status;
- binary download: authenticated GET returning a `Blob` and the server filename
  parsed from `Content-Disposition` (`filename*` first); error bodies are parsed as
  ProblemDetail; 413 maps to the title `Content Too Large`.

Only 401 clears the session; 403/404/409/413/415 preserve it. No token in a URL,
no cookie, no persistent storage of files or names, no service worker.

<a id="adr014-8-ingress-and-database-privileges"></a>

## Ingress and database privileges

Original record: [ADR014 §8](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L227-L244).

**`CT17-INGRESS-COOKIE-2026-11-16-r1`.** The release image's HTTPS ingress keeps
`proxy_pass_request_headers off` and its allowlist. Three exact locations,
`= /api/auth/login`, `= /api/auth/refresh` and `= /api/auth/logout`, repeat the full
allowlist (a location with its own `proxy_set_header` inherits none) and add `Cookie`,
`Sec-Fetch-Site` and `Sec-Fetch-Mode`. They keep the `;`/`%3B` path-parameter
rejection. Every other `/api` path, including trailing-slash and prefix variants,
still drops these headers. `Set-Cookie` passes through. Single-origin HTTPS, Host/SNI
handling and the forwarding-header policy are unchanged. Details:
[deployment record](runtime-and-storage.md#ct17-refresh-cookie-ingress-amendment).

**`CT17-P6-PRIVILEGES-2026-11-16-r3`.** Adds `refresh_sessions` (SELECT, INSERT,
DELETE; UPDATE (revoked_at)) and `refresh_tokens` (SELECT, INSERT, DELETE; UPDATE
(consumed_at)) to the r1+r2 matrix. The column UPDATE also supplies the row-lock
privilege. r1 and r2 rows are unchanged. Details and synchronized tests:
[deployment record](../deployment.md#ct17-p6-privileges-2026-11-16-r3--adr014-refresh-sessions-delegated_approved-16-november-2026).

<a id="sh05-storage-adapter"></a>

## SH05 storage adapter limits and resource ownership

Original record: [SH05 bounded configuration and custody](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/setup.md#sh05-storage-adapter-configuration--25-november-2026).

The implemented SH05 adapter validates `codemastery.storage.*` when a consumer
creates its lazy S3 bean; invalid consumed settings fail with input names, not
values. It neither provisions infrastructure nor reads root credentials.

The Project Leader's SH05 instruction of 25 November 2026 explicitly selected
connection/pool acquisition 5 seconds, socket read 30 seconds and API attempt/total
call 60 seconds each, with no retry or new variable. These bound adapter calls;
they do not select deployment upload capacity or a global transaction deadline.
The output confidentiality filter is attached before logging appenders start,
including reconfiguration. Custom/programmatic sinks must attach the same filter
first before starting; removing that boundary is outside the guarantee. The
Leader separately authorized `logback-spring.xml` and its inventory entry in
SH05-R01 round 2. Existing Boot patterns/ECS output remain in use.

Upload input streams belong to callers. An opened `StoredObject` is caller-owned
and must be closed across header preparation and body copying; read/close failures
remain checked `IOException` with safe diagnostics. Consumers own admission,
filename/type/signature/size validation, fresh keys and transaction-outcome cleanup.
Unknown commit outcomes keep both objects; no background orphan deletion is implied.
Download admission/snapshot ends before storage open and synchronous streaming.

`MAX_UPLOAD_SIZE` configures both multipart file and request limits and the
consumer's per-file check, within 1–2147483647 bytes. The 20MB fallback is local
convenience. Deployed values require explicit upload and ingress framing/tmpfs
budgets plus applicable hostile-download qualification/risk disposition. Cross-origin
downloads expose `Content-Disposition`; files pass through authorized backend
operations, never a public storage URL. Submission version tokens retain their
exact timestamp text, including microseconds.


<a id="adr003-postgresql-image"></a>

## PostgreSQL image and data-volume boundary

| Record | Authority and scope |
| --- | --- |
| [ADR003 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/003-postgresql-alpine-su-exec-image.md) | `LEADER_APPROVED` technical decision, explicitly authorized by @chi-thanh-nguyen on 2 November 2026 after the vulnerability investigation; no production deployment or unrelated approval. |
| [2 November audit amendment](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/003-postgresql-alpine-su-exec-image.md#amendment--2-november-2026-audit-remediation) | Leader-directed remediation of PR #131's independent `CHANGES_REQUIRED` audit at `b4c36bb`: withdraw release-model build permission, add the data-volume boundary and correct unsupported evidence/risk statements only. |
| [3 November byte-clean amendment](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/003-postgresql-alpine-su-exec-image.md#amendment--3-november-2026-byte-clean-image) | Leader's “PR #132 Final Security Remediation and Delegated Technical Authorization”, F4, authorizes the qualified byte-clean replacement preserving the PostgreSQL/data-safety contract. It supersedes only the earlier byte-clean exclusion/deferral and inherited-gosu-bytes residual description. |

### Context

The selected database remains PostgreSQL 17 with Flyway, private networking and separated runtime/migrator/bootstrap roles. The prior Bookworm image retained vulnerable OS packages and `gosu`'s embedded Go runtime. The following counts are the **dated Trivy 0.76.1 / 1 November 2026 database observations**, for both `linux/amd64` and `linux/arm64`, not a current scan or admission:

| Historical artifact | CRITICAL | HIGH | Interpretation |
| --- | ---: | ---: | --- |
| `postgres:17.11-bookworm` | 4 | 88 | Verified baseline; the older 4/94 report from Trivy 0.58.1 on arm64 was not reproducible. |
| `postgres:17.11-alpine3.24` | 1 | 25 | All were attributed to upstream `gosu`; no Alpine OS-package finding in that scan. |
| Layered `su-exec` replacement | 0 | 0 | Merged-filesystem view only; inherited layer still held original `gosu` bytes. This is the predecessor, not the adopted final artifact. |

The embedded Go 1.24.6 `gosu` findings included CVE-2025-68121. Alpine `su-exec` performs the needed `setuid`/`setgid` handoff without an embedded language runtime.

### Decision and constraints

Use the locally built `infrastructure/postgres/Dockerfile`, based on `postgres:17.11-alpine3.24` pinned to OCI digest `sha256:266d3c257594e195b309ae9d1805e54c788f1d7b375f56bf6c367aac6c917e7b`, replacing `gosu` with `su-exec` from the signed Alpine v3.24/main package `0.3-r0`.

The approved final artifact is the **byte-clean single-layer image**. Keep the approved base, package pin, symlink and volume boundary in the `layered` stage. The final `FROM scratch` stage uses `COPY --from=layered / /` to copy the complete merged filesystem, without a hand-maintained file list, and restates user, entrypoint, command, volume, port, working directory, `STOPSIGNAL SIGINT`, labels and environment. Drop only `GOSU_VERSION` and upstream build-time `DOCKER_PG_LLVM_DEPS`, which describe nothing remaining in the image.

PostgreSQL major version, database/environment contracts, `/var/lib/postgresql/data`, healthcheck, migrations/schema, role/grant separation and absence of a published PostgreSQL port are unchanged. The image is shared by local Compose, backend Testcontainers and VM release wiring. `su-exec` is the runtime privilege-switching utility; Trivy is an external scanner, not an image runtime component.

The release loads only a reviewed archive: `deploy.sh` must admit **no `postgres` build configuration**, and the VM override resets that field. Allowing it would admit remote Git build contexts, privileged/host-network builds and insecure entitlements. CI must reject those mutations.

The server starts only on an empty data directory or one carrying the `codemastery-cluster-libc` marker written after `initdb`. A nonempty directory not initialized by this image is refused with **exit 78 without changing the volume**. This prevents silently starting a glibc-initialized volume on musl: reproduced index/sequential-scan order disagreement and `amcheck` invalid ordering are not an accepted migration strategy. Local developers use the reviewed [logical dump/restore procedure](../setup.md#existing-postgresql-volumes); a VM migration needs its own reviewed procedure and authorization.

### Rationale and alternatives

- `apt upgrade` on Bookworm did not address `gosu`, and `libsqlite3-0`, `libxml2` and `zlib1g` had no newer configured candidate; only three other packages were upgradable.
- `postgres:17.11-trixie` still scanned at 2 CRITICAL/88 HIGH, including the 26 `gosu` findings.
- Rebuilding PostgreSQL from a manual filesystem list is rejected: locale data, shared libraries, entrypoint and initialization scripts make omission dangerous.
- Keeping layered bytes and accepting that risk was replaced by the Leader's preference for removal when the contract can be preserved. The predecessor had 14 layers; its inherited layer 2 retained the 1,769,900-byte upstream binary (historical SHA-256 prefix `52c8749d…`). The final has one layer, no copy or module-path occurrence, and needs no whiteout.
- `docker build --squash` and `docker export`/`import` are rejected for builder limitations or lost configuration and nonreproducibility across CI/Testcontainers.

The flattened image loses shared base-layer identities. Its relationship to the pinned base is established by the build and filesystem/configuration equivalence checks; its distinct image ID still needs its own qualification and admission.

### Verification obligations and evidence boundaries

The recorded 3 November qualification compares complete merged filesystem and configuration against the layered stage under BuildKit and Testcontainers' classic builder, scans both detection modes, checks the exit-78 glibc-volume refusal, fresh-volume marker/restart/persistence, runs `./mvnw verify` through Testcontainers and checks the hardened five-image deployment path. CI fails on configuration/filesystem drift, more than one final layer or any layer containing `gosu`. These are **the original recorded qualification and continuing checks**, not reruns by this documentation consolidation.

Full image/runtime/role/locale/layer findings and the `psqlVariablesKeepCredentialsOutOfProcessArguments` failure/root-cause record remain in the [original deployment qualification](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-postgresql-alpinesu-exec-image-hardening--2-november-2026) and [F4 byte-clean evidence](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#f4-3-november--byte-clean-postgresql-adopted). No current VM volume existence, live image identity or execution is inferred. The 2 November original statement that no release had run on the VM was not verified and is not asserted here.

Production packaging, image security admission, deployment and any existing-volume migration remain separately controlled. The inherited-`gosu`-bytes residual no longer describes the adopted byte-clean build; **glibc/musl collation for pre-existing data remains `PENDING_LEADER_RISK_ACCEPTANCE`**. Technical authorization is not acceptance of that risk. The original Trivy-CI-automation deferral does not negate the later narrow build-time equivalence/layer check or authorize another CI change.

Owner: Leader @chi-thanh-nguyen. Consumers: `infrastructure/postgres/`, base and VM Compose, `infrastructure/vm/deploy.sh`, `AbstractIntegrationTest` and `.github/workflows/ci.yml`. This decision does not authorize live provisioning, cloud access or exposure.

## CT17 Interim runtime and ingress policy

| Record | Authority and scope |
| --- | --- |
| Decision / revision | `CT17-2026-10-24-r1` (P1–P4), `CT17-INTERIM-2026-10-24-r2` (P5–P10), `CT17-INTERIM-BINDINGS-2026-10-25-r1` (B1–B3). |
| Status | `DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED` for the enumerated slices only. Approval labels retain their original project meaning; they do not claim personal Leader review. |
| Authority | Project Leader @chi-thanh-nguyen's 24 October **“CodeMastery — Bounded Technical Approval Under Explicit Leader Delegation”** (P1–P4); 24 October **“CodeMastery — Complete Interim Technical Contract Approvals (CT16, CT17, CT14)”** (P5–P10); 25 October **“CodeMastery — Complete Additional CT16, CT17 and CT14 Technical Approvals in Existing PRs”** (B1–B3). Codex acted as delegated technical decision-maker. |
| Scope | one-VM Compose engineering policy and the expressly named technical bindings. Implementation, expenditure, actual resource/access/key custody, public exposure, personal residual-risk acceptance and operational execution are separate decisions. |
| Supersession | the 18 October `PROPOSED_NOT_EFFECTIVE` plan was selected prospectively only for named P/B/F slices. P6 grants are refined by the dated matrix revisions below; ADR014 amends session/cookie behavior only; [CT17 runtime policy](runtime-and-storage.md#ct17-runtime-policy) carries ADR009's later Final bindings. Earlier pending statements describe their dates and do not reopen later approved slices. |
| Original records | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L454-L1198). |

### P1–P4 — ingress, privacy, release identity and readiness

| Slice | Delegated approval | Interfaces, invariants and exclusions |
| --- | --- | --- |
| P1 — single-origin ingress | APPROVE one subsequently Leader-selected external HTTPS browser origin for SPA and REST, using existing frontend Nginx and approved Compose locations | CT16 builds with `/api`; API-root addressing is coordinated with, not dependent on whole-Issue closure of, CT16. No actual hostname, TLS mechanism, certificate path or listener mapping is selected. |
| P2 — private state and credential separation | APPROVE private PostgreSQL/MinIO/direct-backend connectivity and separation of bootstrap/admin and application credentials | No public DB/storage/console/backend ports; no backend MinIO root identity, anonymous bucket or frontend secret. Actual identities, database grants, policies, custody and provisioning remain unapproved inputs. |
| P3 — immutable release evidence | APPROVE source revision, reviewed dependency lock, build/public configuration identity and immutable image digest as release identifiers | Build/verify once and deploy the same reviewed artifacts; mutable tags alone are insufficient. No image, registry, transfer mechanism or runtime baseline upgrade is selected. |
| P4 — startup and readiness boundaries | APPROVE ordered prerequisite checks, successful Flyway and storage initialization, nondetailed health and separate real selected feature evidence | Health/container startup alone never proves Auth, roles or PostgreSQL-backed catalogue. No new probe, numeric timeout, restart policy, recovery mechanism or public health endpoint is approved. |

P1 requires `/api` and `/api/…` matching before SPA history fallback, preserving
method, body, `/api` prefix, query parameters, backend status, JSON/ProblemDetail
content types and relevant end-to-end headers, including `WWW-Authenticate` and
`Cache-Control`. Preserve trusted internal bearer transport without logging it;
do not cache authenticated/API responses. Hop-by-hop headers are not blindly
forwarded. API 4xx/5xx must never become index.html or HTML 200; a failed upstream
must remain an HTTP failure. Client deep links reach the SPA while missing assets
remain real 404. Unknown API paths do not become browser routes. Backend security
and owning-module authorization remain authoritative, irrespective of ingress.

HTTPS termination uses the existing frontend ingress responsibility; actual TLS
acquisition/renewal, key custody, forwarded-header trust and host mapping need
Leader inputs before implementation/exposure. No public credential/API processing
over plaintext HTTP is approved. Only separately approved API capabilities may
be exposed; proxying `/api` is not approval of CT22 or another feature. Nonpublic
management/docs surfaces stay nonpublic. Nondetailed health may be checked
privately by the operator; the earlier proposal's public health exception is
**not** approved by P4. No gateway, additional service or infrastructure technology
is introduced.

P2 preserves named-volume persistence and migration history. Current automatic
Flyway uses the backend datasource and therefore consumes migration DDL rights;
this observation does not approve a production privilege plan or accept its risks.
Concrete grants or a separately approved migration identity must be reconciled
before provisioning. New secret/certificate/host/backup locations and broader
storage capabilities remain outside delegation. Protected files and object-key/
delivery behavior remain CT09-owned; provisioned storage is not feature evidence.

P4 preserves existing PostgreSQL healthy/storage-init completed prerequisites and
requires Flyway success before backend readiness. Fail on configuration, migration,
credential or initialization conflicts. Dependency ordering is not continuous
resilience; health does not restart an unhealthy running container automatically.
Exact restart/reboot/recovery choices remain proposals, not implicitly activated.
Auth acceptance requires the real configured security chain/current PostgreSQL
account state and approved role/resource cases. Catalogue acceptance requires
real browser → REST → PostgreSQL list/detail and concealed 404 behavior.
Independent outside-LAN HTTPS verification and secure lecturer access remain
execution evidence, while deterministic local mastery is reproduced separately.

### P5 — runtime envelope, locations and fail-fast inputs

Retain one VM/Compose, existing PostgreSQL, MinIO/init, backend and frontend service
responsibilities, Java 25/Spring Boot 4.1.1, PostgreSQL 17 baseline and current
React/Vite/Nginx responsibilities. No new service, technology or runtime upgrade.
The release must match the actual VM's OS/CPU architecture and demonstrate memory,
CPU/disk/storage headroom, selected concurrent Auth/catalogue workload and BCrypt
cost-14 capacity. Do not invent VM sizes, numeric load targets, rate limits or
availability guarantees: record measured results against the Leader-approved
actual resource/access envelope before exposure. That is a concrete qualification
gate, not an unresolved choice of deployment architecture.

Select existing configuration responsibilities only: infrastructure/docker-compose.yml,
infrastructure/vm/deploy.sh, backend/src/main/resources/application.yml, existing
service Dockerfiles and frontend/nginx.conf; templates/guides must be synchronized
in a separately authorized implementation. Use existing ignored root .env convention
or approved process environment, never shell-source it, bake secrets into images,
forward every host variable, or publish rendered configuration. Actual host checkout,
file permissions/custody, certificate/key mounts and any additional host/backup
location remain Leader inputs. No new certificate or secret-manager location is
selected. Certificate trust/hostname, readable key material and renewal ownership
are mandatory before ingress start; TLS failures stop exposure, not downgrade it.

Keep DB_*, POSTGRES_*, STORAGE_*, MINIO_ROOT_*, JWT_SECRET/JWT_EXPIRATION,
CORS_ALLOWED_ORIGINS and public VITE_API_BASE_URL meanings. Build the external SPA
with `/api`; explicitly bind backend CORS to the actual approved origin and retain
PT15M/HS256/issuer/audience requirements. No localhost/wildcard/secret defaults are
accepted in that environment. Enforce consumed required inputs before startup;
unused scheduling/recovery/upload defaults do not become approved feature policy.

### P6 — bounded database and storage privileges

Select separate **bootstrap administrator**, **schema migrator** and **runtime
application** identities. Runtime DB_* uses a non-superuser role with only CONNECT,
USAGE and selected tables/sequences' required DML privileges in the existing
application database/schema, no ownership/CREATE/DDL/CREATEDB/CREATEROLE, no role
membership permitting elevation, and no access to other application databases.
The non-superuser migrator owns/manages only the existing application schema and
Flyway history; it cannot administer the cluster/create databases or roles.
Bootstrap credentials are not the application's or migrator's credentials.

Use **Spring Boot's existing native Flyway datasource**, with the explicit
`spring.flyway.url`, `spring.flyway.user`, `spring.flyway.password` properties.
For Compose/process-environment binding select exactly **SPRING_FLYWAY_URL**,
**SPRING_FLYWAY_USER**, **SPRING_FLYWAY_PASSWORD**. These are newly technically
approved CT17 deployment inputs, not implemented/current template entries or
approval of all CT38.feature. All three must be supplied and validated together;
URL targets the same approved database/schema as DB_*, contains no credentials,
and uses a distinct migrator identity. Reject missing/placeholder/mismatched
inputs or fallback to runtime/admin credentials. No new dependency, migration
file, schema name or separate deployable migrator is introduced.

Flyway remains automatic at startup; Hibernate remains validate-only. Apply only
reviewed versioned migrations and verify history/checksums before readiness.
Never reset/truncate/clean, edit applied V001–V006, or repair away a mismatch.
Provision future required application DML grants under the selected role policy
before feature readiness; do not grant ownership merely to make startup pass.
Actual role names, credentials/access grants and provisioning authority are
Leader-reserved. Both credential sets are present in the backend process for
startup: this is database-connection privilege separation, not process isolation
or a claim of protection from arbitrary code execution. No broader risk exception
is accepted. A later separate migration job/process would require its own approval.

MinIO root remains confined to administration/init; backend gets only the separate
approved bucket-scoped identity. Require private endpoints, no anonymous access,
idempotent exact-state checking and conflict-stop provisioning. Existing init code
must be verified for this behavior; creation/update commands are not proof that
safe re-execution or secret rotation has been implemented. CT09 object delivery
and Final file-feature behavior remain excluded.

### P7 — ingress and forwarding trust

Keep P1's one-origin existing Nginx ingress, prefix-preserving `/api` proxy and
API-before-SPA precedence. Bind routing to the actual approved host and reject
unexpected Host values. Terminate valid HTTPS at that ingress; support TLS 1.2/1.3,
without selecting a certificate client, DNS provider, key path or real hostname.
Drop untrusted inbound Forwarded/X-Forwarded-* identity/trust claims; any forwarded
values emitted by Nginx are regenerated from its validated connection/canonical
origin, not appended blindly from caller input. Select backend
`server.forward-headers-strategy=NONE` for this bounded REST application: current
operations do not need absolute external URL generation or trusted proxy identity.
Do not rely on spoofable headers for authentication, authorization or access grants.

Direct backend/database/storage/console access stays private. No upstream load
balancer/CDN or trusted-proxy address range is assumed. If an actual environment
adds an upstream proxy or requires backend forwarding interpretation, reconcile
that new consumed boundary explicitly before exposure. Preserve P1 error/status/
content-type/cache rules, asset 404 and browser deep links. Private operator
health checks do not create a public Actuator/docs exception.

### B1 — approved host platform and qualification boundary

**Checkpoint CT17.I-host-platform: APPROVE** Ubuntu Server **24.04 LTS**, **x86_64
(amd64)**, for the recommended new-VM technical platform, with Docker Engine and
the Docker Compose plugin from Docker's official signed stable apt repository.
This selects a host distribution/architecture and installation channel, not a
provider/account/instance, package-install action or a new application technology.
Keep Java 25/Spring Boot 4.1.1/PostgreSQL 17 and all existing application baselines.
Release images/archives must be qualified for **linux/amd64**; host compatibility
does not prove that a particular image or extension has that platform.

The choice matches the existing Noble-based backend responsibility and officially
supported Docker platform. Prefer the mature compatible LTS over a new host OS,
Docker Desktop, an unreviewed convenience script or an ARM-only offer requiring
unqualified images. An existing authorized team VM with another supported Linux
platform remains an alternative needing its exact compatibility/authority evidence;
this record does not order its replacement. Select and record the exact OS image
and Engine/Compose/package versions before their separately authorized installation;
verify effective OS/kernel/package versions and qualified image identities on the
actual host before application deployment/exposure. Their current installed state
and release compatibility cannot be certified without the selected host/artifacts.

Do not infer capacity from this platform choice. Qualification must measure the
selected Auth/catalogue concurrency, cost-14 real and dummy BCrypt work, JVM/PG/
MinIO memory and startup peaks, filesystem/volume/artifact headroom, transfer and
lecturer-network latency. Keep off-VM builds. Record the actual workload, limits,
results and stop conditions; no RPS, latency target, heap/pool size, disk-retention
promise or availability guarantee is invented. Do not lower BCrypt cost, omit
MinIO or change storage architecture to make a small VM appear sufficient.
CT01's production abuse-control evidence remains required before exposure; this
record supplies no new numerical rate limit or exception.

### B2 — approved engineering ingress/connection bindings

**Checkpoint CT17.I-ingress-bindings: APPROVE** the following values/topology as
engineering bindings for a future separately authorized host. They do not establish
an actual browser origin, firewall grant or externally reachable service.

| Binding | Selected value and invariant |
| --- | --- |
| External browser transport | HTTPS default TCP 443; one actual Leader-approved hostname/origin for SPA and REST, without a second product/API origin. Host 443 maps to TLS on the existing frontend Nginx container port 8080. No privileged in-container listener or extra gateway/service is needed. |
| Internal API upstream | Existing Compose backend:8080, with /api retained. Match exact /api and the /api/ subtree before SPA fallback; use a prefix-preserving upstream URI. Preserve queries, HTTP status, content type and relevant headers; do not intercept API errors into HTML/200. |
| Internal data connectivity | Retain existing service DNS postgres:5432 and MinIO API minio:9000 on private Compose connectivity; no host/public PostgreSQL, MinIO API/console or direct backend port. This reuses inspected service identities, not actual database/bucket/user names or grants. |
| Frontend/backend public configuration | Reuse already approved VITE_API_BASE_URL=/api at build time; backend CORS equals the supplied actual HTTPS origin, no wildcard/localhost fallback. P7 forward-headers-strategy=NONE and regenerated ingress headers remain unchanged. |
| Browser routes | Static shell and real asset 404 behavior; /profile is an additional client route only after the exact CT16 Profile contract validly integrates. It adds no REST endpoint and is not a CT20.I deployment-completion requirement. |

A trusted full-chain certificate must match that actual hostname. Publish A and/or
AAAA only for verified allocated addresses that really serve this ingress; do not
publish untested IPv6 or a guessed DNS record. Reject unexpected Host values.
No public HTTP application/API listener, Actuator/docs/storage-console exception,
CDN or upstream proxy is selected. Certificate acquisition may need a separately
approved port-80 challenge arrangement; B2 does not grant that exposure. SSH is
limited to subsequently approved operator source addresses/identity, not 0.0.0.0/0
or an invented access mechanism. Actual ingress/admin firewall rules and grants
require the reserved inputs below. Verify Docker-published ports against its
packet-filtering path; UFW configuration alone is not proof of private services.

Changing the existing frontend listener to TLS requires a compatible separately
authorized health-check implementation: the current plaintext HTTP loopback check
is no longer a valid TLS-listener probe. Use qualified existing image tooling and
verify intended certificate/hostname behavior; do not disable verification to
claim TLS readiness or introduce a public health route. Liveness/configuration,
real external TLS and selected feature readiness remain separate P4/P10 evidence.

### B3 — approved secret delivery and certificate replacement conventions

**Checkpoint CT17.I-secret-delivery: APPROVE** owner-only **0600** permissions for
the existing ignored root .env when the actual approved checkout/location uses
that input, with a non-public **0700** containing directory under the approved
operator's control. Alternatively use the already approved scoped process
environment; do not invent another secret file/service/location or source .env as
shell code. Actual owner UID, checkout directory, custody and access grants remain
unbound. Exclude real secret inputs from Git, image contexts/layers, CLI arguments,
logs and rendered configuration; forward only each service's consumed variables.
Runtime/admin identities remain P6-distinct; Docker-daemon/operator authority can
read service environments and is privileged, not a secret-isolation boundary.
Do not grant Docker-group/sudo/emergency access or claim least privilege from a
GitHub assignment alone.

Select a **read-only directory bind** for the existing Nginx's serving certificate
chain/private key, after its actual source/target location is approved. The
operator-supplied mapping must let the effective Nginx master UID traverse/read
only required material; select private key mode **0400**, owned by that approved
mapped UID, with owner-traversable restricted directories. A separately authorized
privileged custodian performs replacement. Never solve unreadable keys with
world/group readability or a root backend. Mount only serving material, not CA
account keys/DNS credentials/other application secrets, and never place it in the
SPA document root or image. Actual filesystem ownership/custody remains reserved.

Require certificate/private-key match, full-chain/hostname/validity checks and a
successful Nginx configuration test before a controlled reload, then independently
observe the certificate actually served. A reload request alone is not acceptance;
failed reload can leave the old certificate active. A directory mount must be
qualified with the renewal method's atomic replacement/symlink layout so renewed
files remain visible; do not rely on a stale single-file bind or mount a referenced
key outside the approved directory. Record effective UID, readable paths, served
certificate identity and renewal/reload outcomes without key content. No new CA
client, timer, host path, certificate issuance or operational renewal schedule is
selected or executed. Acquisition/renewal tooling depends on actual domain control,
CA account/custody and the approved network arrangement; it is not silently filled
with a default.

Credential changes require a separately authorized operator procedure and coherent
service reconfiguration/verification; do not overwrite roles/policies, silently
reset volumes or accept old credentials as a fallback. Preserve ADR001 §11.3:
JWT key replacement invalidates old signatures and is an operational incident
action, not ordinary per-user logout. No new multi-key rotation, refresh, revocation,
key generation or maintenance-risk acceptance is approved here.

### Rationale and verification obligations

Alternatives: separate SPA/API origins add CORS/certificate/public-surface work;
select one origin for this bounded deployment while retaining CT16's independent
local absolute-origin mode. An additional proxy/gateway changes service structure
without demonstrated need; use existing Nginx. Mutable latest/build-on-deploy
identity is less reproducible than immutable reviewed artifacts. These decisions
approve policy, not a provider, artifact or procurement choice.

Required later acceptance: `/api/courses` keeps its prefix/query and JSON/status;
missing/hidden course returns approved 404; malformed/Auth failures preserve
ProblemDetail/status and 401 headers; a browser deep-link serves the SPA, a missing
asset stays 404, and an API error never does SPA fallback. Public scans must find
no PostgreSQL/MinIO/direct backend/management exposure. Migration/init failure
prevents readiness; health-only results cannot satisfy feature acceptance.
Record source/image/build identity, actual origin, tester/browser, UTC/ICT time,
expected/observed results and redacted failures. These are unexecuted acceptance
criteria, not claims that a deployed environment exists.

B1's workload/capacity admission, safe initializer re-execution, TLS identity and forwarding tests, exact grants, independent outside-network feature checks and secure lecturer handoff remain distinct evidence. Concrete resource, origin, custody and recovery decisions must be read from later authorized records; the original provisional DigitalOcean tiers/prices and ACME challenge preferences were recommendations, never approved procurement or current bindings. No numeric capacity, password-strength, resource-budget or availability promise is supplied by these policies.

## CT17 refresh-cookie ingress amendment

| Record | Authority and scope |
| --- | --- |
| Decision / revision | `CT17-INGRESS-COOKIE-2026-11-16-r1`. |
| Status | `DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED`. |
| Authority | Claude Code under the Leader's 16 November **“CodeMastery — End-to-End Hybrid Authentication Upgrade with Delegated Technical Approval”**, recorded with ADR014 §§5 and 8. |
| Scope | P7 header forwarding for three exact cookie operations; no new production variable or general cookie pass-through. |
| Original record | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2260-L2287). |

### Decision and constraints

The baseline release proxy passes only `Authorization`, `Accept`, `Content-Type`, `Origin`, `Access-Control-Request-Method` and `Access-Control-Request-Headers`; it regenerates private Host/framing, forwards no identity/forwarding/method-override claim, and uses `SERVER_FORWARD_HEADERS_STRATEGY=NONE`. A new request-header consumer requires corresponding allowlist and CI assertions. The following exact cookie locations are the bounded exception.

Bounded amendment of P7's request-header allowlist in the release image
(`frontend/Dockerfile`, `release-config` stage):

- `location = /api/auth/login`, `= /api/auth/refresh` and `= /api/auth/logout` repeat
  the complete allowlist (`proxy_set_header` is not inherited by a location that sets
  its own) and additionally forward `Cookie`, `Sec-Fetch-Site` and `Sec-Fetch-Mode`;
- they keep the raw-path `;`/`%3B` rejection;
- every other `/api` location, including `/api/auth/refresh/`, `/api/auth/refreshx` and
  `/api/auth/login/extra`, still forwards no `Cookie` or Fetch Metadata;
- `Set-Cookie` from the backend passes through unchanged; nothing is added or
  rewritten at the ingress.

Unchanged: single HTTPS origin, TLS/SNI/Host handling, `proxy_pass_request_headers
off`, the forwarding-claim policy, API-before-SPA precedence and the local HTTP image.
The backend's cookie policy is `__Host-cm_refresh` (Secure, HttpOnly, SameSite=Strict,
Path=/) for this HTTPS origin, and `CORS_ALLOWED_ORIGINS` (which `deploy.sh` binds to
`--origin`) is also the trusted Origin list of the cookie operations; no new runtime
variable exists.

### Verification obligations

Verification: `test-ingress-stub-backend.sh` (cookie and Fetch Metadata scoping,
`Set-Cookie` pass-through, path-parameter rejection on the new locations) and
`test-ingress-real-backend.sh` (issue, rotation, CSRF rejections and logout revocation
through the ingress with the real backend). Original revision acceptance obligations: infrastructure and
CODEOWNER review, protected integration and a separately authorized deployment.

## CT17 runtime privilege policy

| Record | Authority and scope |
| --- | --- |
| Decision / revision | `CT17-P6-PRIVILEGES-2026-10-28-r1` and r2–r20; `CT17-P6-PLAN-2026-11-15-r2` is a ceiling, not a matrix revision. |
| Status | r1 `DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED`; later grants retain each revision's recorded authority. The effective matrix composes r1 with only the named replacement/addition rows. r9 changes only the predecessor predicate. |
| Authority | Leader @chi-thanh-nguyen's **“CodeMastery — PR #110: Delegated Technical Authority, Contract Approval & Complete Remediation”**, 28 October 2026, for `CT17.I-runtime-privileges` and `CT17.I-operation-gates`; each consumer extension has its own authority below. |
| Scope | technical PostgreSQL grants, fail-closed reconciliation and required evidence. Actual role names, secrets/custody and execution on shared/deployed databases remain separately authorized. |
- Matrix owner and compatibility: the [deployment matrix](../deployment.md#ct17-runtime-database-privileges-and-operation-gates--28-october-2026) retains r1's 24-row history and r2–r20 delta tables because the required contract test reads that exact path/headings. It is the single table owner; this record owns authority, rationale and constraints. [IN11 r20](../deployment.md#ct17-p6-privileges-2026-12-02-r20--in11-user-administration-2-december-2026) records the Leader-delegated CT12.user extension within the existing ceiling; it authorizes no live provisioning.
- Original record: [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1199-L2259); late r15/r17–r19 and IN08 are pinned individually below.

### Baseline policy and dated amendments

The following r1-only denials and residuals describe the approved baseline. Apply only the explicit later amendments below for current grants; for example r6 authorizes owner answer-key reads, r12 material reads/authoring, r14 material writes, r15 attempts and r19 settings writes. Unaffected prohibitions and acceptance obligations remain effective.

The runtime role additionally keeps only CONNECT on the application database and
USAGE on `public` (P6). No sequence privilege is granted, because none exists. On
every relation the runtime role never receives TRUNCATE, REFERENCES, TRIGGER or
MAINTAIN, DDL, ownership, grant options or role membership. These are permanent
prohibitions, not deferrals. The matrix is implemented verbatim as
`RUNTIME_PRIVILEGE_MATRIX` in `infrastructure/vm/deploy.sh`, together with every
reviewed column. CI checks that its privileges equal this table.

**Course-root lock.** FE07 requires membership mutations to hold a PostgreSQL row
lock on the published Course for the whole transaction. PostgreSQL 17 requires
UPDATE on at least one column for every row-locking clause; this was verified on
`postgres:17.11-bookworm`, and FOR KEY SHARE needs it too. The alternatives were
rejected:

- Table-level UPDATE would make publication, instructor ownership, content and
  adaptive settings writable.
- UPDATE on a business column grants that business capability.
- Advisory locks or a weaker lock mode change the approved semantics, and still need
  the privilege or no longer block publication changes. FE07 already rejected
  per-member advisory locks.
- A new SECURITY DEFINER migration adds a DDL object that runs with migrator rights.
- Removing the lock reintroduces the race FE07 excludes.

Selected: **column-level UPDATE (id) only**, with no application change. Every other
`courses` column is denied (42501). Every V002–V004 child foreign key is
`ON UPDATE NO ACTION`, so a Course with any chapter, enrollment, skill, quiz or
assignment cannot be re-keyed (23503). The residual is recorded, not accepted on the
Leader's behalf: a compromised runtime identity could rewrite the UUID of a Course
that has no dependent row. That discloses no data and grants no capability, and it
is smaller than any alternative that preserves the approved lock.

### Fail-closed provisioning and verification

Provisioning, post-migration hardening and the pre-ingress verification apply one
policy:

1. **Reconcile what the script owns.** In the role-policy transaction, revoke every
   runtime privilege on every `public` relation, column grants included and without
   CASCADE. Then grant exactly the matrix on reviewed tables that exist. Detected
   excess is logged by object and privilege name before it is removed. Repeated
   provisioning is idempotent.
2. **Stop on anything else, before ingress.** Each of these stops the release and
   requires explicit operator reconciliation:
   - an unreviewed relation (table, partitioned table, view, materialized view,
     foreign table or sequence), or a reviewed name of another kind;
   - a changed reviewed column set, or a reviewed table missing after migration;
   - any effective table- or column-level privilege that differs from the matrix,
     whether from PUBLIC, another grantor or inheritance, including MAINTAIN;
   - any routine in `public`;
   - default privileges that would grant future tables or sequences to PUBLIC or to
     the runtime role;
   - any runtime role membership, INHERIT or SET;
   - non-migrator ownership;
   - a grant the runtime role passed on to another role.

   A future migration therefore receives no runtime privilege automatically, and
   cannot widen a table-level grant with a new column.
3. **Verify effective state, not intended statements.** Before migration the script
   checks existing objects; after Flyway it checks completeness. Rolled-back probes
   confirm that the runtime role can take the Course row lock and cannot change
   account roles or publication, delete memberships, read answer keys or material
   payloads, or erase audit records. The deployment record states the verified
   matrix identifier.

Startup order is unchanged. On a fresh database, the backend starts after Flyway
with no table grants. Hardening and verification then complete before the private
TLS check and ingress.

### Deferred privileges and extension procedure

Deferred rows remain without privileges until all of the following hold:

1. The release image contains an implemented consumer of an approved owning contract.
2. The extension grants the least privilege that consumer exercises:
   - table-level SELECT/INSERT only for whole-row access;
   - UPDATE only on the columns that the approved transition changes;
   - DELETE only where an approved contract defines deletion;
   - sequence USAGE/SELECT/UPDATE only for sequences that are actually used.
   Data-model §11 immutability, history and durability rules are never weakened by a
   grant.
3. A new dated revision of this record, `RUNTIME_PRIVILEGE_MATRIX`, its reviewed
   columns and the CI consumer tests change together. CI applies the real V001+
   migrations, so a new table or column fails until it is listed.
4. The applicable owning-module, infrastructure and Leader CODEOWNER reviews and
   protected integration are complete.
5. On the target host, the pre-ingress verification equals the new matrix.

### Partial supersession and acceptance

The following clauses are refined prospectively; the original text remains authentic
history:

- **P6 "selected tables/sequences' required DML privileges"** now means the matrix
  above.
- **P6 "Provision future required application DML grants … before feature
  readiness"** now follows the extension procedure.
- **P6 "Actual role names, credentials/access grants and provisioning authority are
  Leader-reserved"** and **P2 "Actual identities, database grants, policies,
  custody and provisioning remain unapproved inputs"** are narrowed only for the
  technical grant policy, which the 28 October delegation expressly covers. Actual
  role names, credentials, custody and the authority to execute provisioning on a
  real database remain Leader-reserved.
- **F1** already requires runtime grants to be provisioned "independently from
  reviewed provisioning inputs". This matrix is that input, and a restored database
  must pass the same reconciliation and verification.

Exclusions:

- P1–P4's statement that CT17 does not approve CT22 membership still holds. This
  record approves no API, does not count CT22 as CT20.I evidence, and does not
  authorize exposure. It provisions the DML required by the separately approved and
  implemented FE07 producer.
- CT20.I, CT01, CT03, CT21 and CT22, V001–V006, application code, MinIO policy and the
  fail-closed backend health check are unchanged.
- The known Auth `/actuator/health` HTTP 401 remains an Auth-owned blocker.

Acceptance:

Operational acceptance requires separately authorized target-host verification of the exact effective matrix before ingress; author tests and source integration do not establish that result. Protected review and CI follow current governance, not an old dated ruleset snapshot. Synchronize each matrix revision, reviewed column inventory, `deploy.sh`, `test-deploy-privilege-matrix-contract.sh`, PostgreSQL containment and the relevant actual-consumer tests together. Only V009 `enrollments.last_visited_at` is an approved migration-added column; complete post-Flyway validation never defers it. The 27-relation inventory is not permission to grant every row of the ceiling.

### CT17-P6-PRIVILEGES-2026-11-13-r2 — AU07 extension (LEADER_APPROVED, 13 November 2026)

**LEADER_APPROVED** on 13 November 2026 (Asia/Ho_Chi_Minh) by the explicit instruction
of Project Leader and repository Owner @chi-thanh-nguyen, "CodeMastery — PR #239
Leader Authorization, Contract Synchronization & PR Finalization". It is recorded with
`AU07-IMPL-2026-11-13-r1` in
[ADR006 §10.2](authentication.md#adr006-10-au07-implementation-record-and-gate-status--1213-november-2026).
The revision was prepared for
[PR #239](https://github.com/chi-thanh-nguyen/codemastery/pull/239) under the extension
procedure above, through AI-assisted development.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-13-r2--au07-extension-leader_approved-13-november-2026).

No token-row lock is taken. Every capability write happens under the User row lock, so
a re-read after acquiring that lock is serialized without UPDATE on
`password_reset_tokens`. The runtime role still cannot do any of the following:

- change email, role, account status or display name;
- rewrite capability digests or expiry;
- truncate either table.

`verify_role_separation` probes the role, email/status and expiry denials. Security
impact: a compromised runtime role could overwrite any password hash, which the reset
transition inherently requires.

Original revision acceptance obligations:

- `@tihh647-ui` infrastructure review and independent CODEOWNER review;
- protected integration;
- the operational host verification in the acceptance above, under a separately
  authorized deployment;
- V007 execution on any shared or production database. Flyway applies pending
  migrations automatically when the backend starts, so once V007 is on `main`, starting
  any build of it against such a database executes V007. That execution stays
  Leader-reserved (`AU07-IMPL-2026-11-13-r1` item 2) and must be authorized before any
  deployment of that build.

This approval executes no provisioning on any real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1429-L1497); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-16-r3 — ADR014 refresh sessions (DELEGATED_APPROVED, 16 November 2026)

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED** on 16 November 2026 by Claude Code
under the Project Leader's explicit instruction "CodeMastery — End-to-End Hybrid
Authentication Upgrade with Delegated Technical Approval", recorded in
[ADR014 §8](runtime-and-storage.md#adr014-8-ingress-and-database-privileges).
It follows the extension procedure above: the implemented consumer
(`RefreshSessionService`, `UserRepositoryImpl`, the session-bound JWT filter and the
AU07 reset transaction), `RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together.
The two relations are new in V008 and are outside the CT17-P6-PLAN ceiling, which
lists only earlier relations. This is not personal Leader approval or review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-16-r3--adr014-refresh-sessions-delegated_approved-16-november-2026).

The runtime role still cannot do any of the following:

- change a session's owner, creation time or absolute expiry;
- rewrite a token's digest, session, issue time or expiry;
- truncate either table.

A compromised runtime role could insert or un-revoke sessions, which the sign-in and
revocation transitions inherently require (`users` SELECT/INSERT already allow it to
create accounts). `verify_role_separation` probes the expiry/owner and digest denials.

Original revision acceptance obligations: `@tihh647-ui` infrastructure review and independent CODEOWNER
review; protected integration; V008 execution and these grants on any shared or
production database (Flyway applies V008 when any build containing it starts, so that
execution must be authorized before deploying such a build; Leader-reserved). This
approval executes no provisioning on any real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1498-L1553); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-17-r4 — CO08 progress and resume (within the ADR012 §19.2 ceiling, 17 November 2026)

Prepared for CO08 ([#174](https://github.com/chi-thanh-nguyen/codemastery/issues/174),
[PR #248](https://github.com/chi-thanh-nguyen/codemastery/pull/248)) under the Project
Leader's explicit instruction of 17 November 2026 to implement CO08 together with its
strictly necessary database-grant support. It follows the extension procedure above
and stays inside the DELEGATED_APPROVED `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)):
the implemented consumer (`LessonProgressService`, `EnrollmentRepositoryImpl`), V009,
`RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together, and every privilege below
is exercised by that consumer's SQL. No approval beyond that ceiling is claimed; this
is not personal Leader review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-17-r4--co08-progress-and-resume-within-the-adr012-192-ceiling-17-november-2026).

The runtime role still cannot do any of the following:

- change an Enrollment's id, learner or Course, or delete it;
- update `mastery_skipped` on an existing row (CT22.atomic, CO15, adds UPDATE
  (mastery_skipped) within the ceiling when it is implemented) or delete progress rows;
- truncate either table.

A compromised runtime role could mark any Lesson complete or rewrite any learner's
resume pointer and visit time, which the approved transitions inherently require.
The table-level INSERT on `lesson_progress` also covers `mastery_skipped`: that column
is `NOT NULL` without a default, and manual completion inserts it explicitly as
`false`. A compromised runtime role could therefore insert a new progress row with
`completed = true, mastery_skipped = true`; the V002 check constraint still rejects a
skip without completion. This is within the ADR012 §19.2 ceiling, which grants INSERT
on `lesson_progress` for CT22.progress and CT22.atomic, and no API path reaches it: the
completion operation accepts only `{"completed":true}` and never a skip flag. Removing
that column from the INSERT grant would need a schema default, which no approved
contract provides. `verify_role_separation` probes the re-ownership, mastery-skip
update and progress-deletion denials; the containment test also records the accepted
INSERT capability.

**Upgrade of an existing V008 database (independent-review remediation, 17 November
2026).** `deploy` and `provision` run `provision_db_roles` before the backend starts,
so on an existing V008 database the r4 grant `UPDATE (last_visited_at)` and the
reviewed column list name a column that only V009 creates; the first r4 revision
therefore failed with `column "last_visited_at" of relation "enrollments" does not
exist`. `RUNTIME_MIGRATION_ADDED_COLUMNS` now names that one column and the migration
that adds it (V009). Pre-migration provisioning defers it only when the database is
exactly the V008 predecessor: the column is absent and the Flyway history holds
exactly the successful versioned migrations 1–8, each once. It then grants every other
r4 privilege and checks the column inventory without that column. Any other state
(missing, extra, failed, repeatable or out-of-sequence history rows, no history, a
recorded V009 without its column, unreviewed columns or excess privileges) defers
nothing and fails closed. After Flyway V009, `harden_after_migration` grants the whole
matrix and the complete verification requires it exactly. The matrix rows, their
privileges and the r1–r4 records are unchanged; a fresh database and an already
migrated V009 database defer nothing. When the column already exists, provisioning
treats the schema as current and grants exactly the r4 matrix, as every earlier
revision did for existing tables. Provisioning never grants beyond the matrix, and
Flyway and the deploy gate own the migration state. If the column was added by hand to
a V008 database, or the Flyway history is missing or has a failed V009 row, the real
backend's Flyway refuses to start. `deploy` then stops before hardening and ingress,
and its Flyway-history gate also rejects failed rows.

Original revision acceptance obligations: owning-module (Course @TamiaoNguyen), `@tihh647-ui` infrastructure and
independent Leader CODEOWNER review; protected integration; V009 execution and these
grants on any shared or production database (Flyway applies V009 when any build
containing it starts, so that execution must be authorized before deploying such a
build; Leader-reserved). This revision executes no provisioning on any real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1554-L1648); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-22-r5 — AD07 skill graph (within the ADR012 §19.2 ceiling, 22 November 2026)

Prepared for AD07 ([#165](https://github.com/chi-thanh-nguyen/codemastery/issues/165),
[PR #264](https://github.com/chi-thanh-nguyen/codemastery/pull/264)) under the Project
Leader's explicit instruction of 22 November 2026 to complete AD07 together with the
minimum runtime privileges it needs, inside the approved ceiling and with a dated record,
privilege tests and CI evidence. It follows the extension procedure above and stays inside
the DELEGATED_APPROVED `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)):
the implemented consumer (`SkillGraphService`, `SkillRepositoryImpl` and its three JPA
repositories), `RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together, and every
privilege below is exercised by that consumer's SQL. No migration is involved: the three
relations exist since V003. No approval beyond that ceiling is claimed; this is not
personal Leader review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-22-r5--ad07-skill-graph-within-the-adr012-192-ceiling-22-november-2026).

The runtime role still cannot do any of the following:

- move a skill to another Course, or rewrite an edge or a mapping in place (no UPDATE on
  `course_id`, `skill_prerequisites` or `lesson_skills`);
- read or write `questions`, `quizzes`, `quiz_questions` or `learner_skill_masteries`;
- truncate any of the three tables.

A compromised runtime role could create, rename or delete skills, edges and mappings of
any Course, which the approved CT05 commands inherently require; Course scoping, the
cycle rule and Lesson ancestry stay application invariants. Referential integrity still
refuses a mapping to a missing Lesson and the deletion of a skill that a Question,
mastery row, edge or mapping references.

Original revision acceptance obligations: owning-module (Adaptive @thanhtran0311), `@tihh647-ui` infrastructure and
independent Leader CODEOWNER review; protected integration; these grants on any shared or
production database (Leader-reserved). This revision executes no provisioning on any real
database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1649-L1714); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-22-r6 — AS05 question bank (within the ADR012 §19.2 ceiling, 22 November 2026)

Prepared for AS05 ([#156](https://github.com/chi-thanh-nguyen/codemastery/issues/156),
[PR #259](https://github.com/chi-thanh-nguyen/codemastery/pull/259)) under the Project Leader's
explicit instruction of 22 November 2026 to complete AS05 together with the runtime privileges its
implemented SQL needs, inside the approved ceiling. It follows the extension procedure above and
stays inside the DELEGATED_APPROVED `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)):
the implemented consumer (`QuestionBankService`, `QuestionRepositoryImpl` and
`QuestionJpaRepository`), `RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together, and every
privilege below is exercised by that consumer's SQL. It depends on r5: CT40 scope comes from AD07's
`SkillGraphService`, whose reads use the r5 `skills` grant. No migration is involved. No approval
beyond that ceiling is claimed; this is not personal Leader review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-22-r6--as05-question-bank-within-the-adr012-192-ceiling-22-november-2026).

The runtime role still cannot do any of the following:

- re-key a question (no UPDATE on `questions.id`) or truncate `questions`;
- read a quiz's membership order or quiz IDs, or a learner's captured selections and correctness
  (`quiz_questions.quiz_id`/`position`, `attempt_answers.attempt_id`/`selected_options`/`is_correct`);
- write `quiz_questions`, `attempt_answers`, `quizzes` or `attempts`.

A compromised runtime role could read every answer key and create, replace or delete questions of
any Course, which the approved owner operations inherently require; Course scoping, the
used-definition freeze and the reference rules stay application invariants, and referential
integrity still refuses deleting a referenced question. The earlier "no answer-key read" probe is
replaced by the re-key and captured-selection denials, because CT23 owner reads include keys.

Original revision acceptance obligations: owning-module (Assessment @minhtan29042006), `@tihh647-ui` infrastructure and
independent Leader CODEOWNER review; protected integration (r5 is on `main` since PR #264,
`dfd816c`); these grants on any shared or production database (Leader-reserved). This revision
executes no provisioning on any real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1715-L1780); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-22-r7 — AS06 quiz composition (within the ADR012 §19.2 ceiling, 22 November 2026)

Prepared for AS06 ([#157](https://github.com/chi-thanh-nguyen/codemastery/issues/157),
[PR #260](https://github.com/chi-thanh-nguyen/codemastery/pull/260)) under the Project Leader's
explicit instruction of 22 November 2026 to complete AS06 together with the runtime privileges its
implemented SQL needs, inside the approved ceiling. It follows the extension procedure above and
stays inside the DELEGATED_APPROVED `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)):
the implemented consumer (`QuizService`, `QuestionSelectionService`, `QuizRepositoryImpl` and
`QuizJpaRepository`), `RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together, and every
privilege below is exercised by that consumer's SQL. It depends on r5 (CT40 scope through AD07) and
r6 (`questions` SELECT for membership and owner reads). No migration is involved. No approval beyond
that ceiling is claimed; this is not personal Leader review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-22-r7--as06-quiz-composition-within-the-adr012-192-ceiling-22-november-2026).

The runtime role still cannot do any of the following:

- move a quiz to another Course, or rewrite a membership row in place (no UPDATE on
  `quizzes.course_id` or on `quiz_questions`; the ceiling's `position` update is not used);
- read an attempt's learner, number, timing or score, or create, update or delete attempts
  (AS08/CT04 add those within the ceiling when they are implemented);
- truncate `quizzes` or `quiz_questions`.

A compromised runtime role could create, replace, publish or delete quizzes and their membership in
any Course, which the approved owner operations inherently require; same-Course membership, the
publication and attempt freezes and Learner visibility stay application invariants, and referential
integrity still refuses deleting a quiz that an attempt references.

Original revision acceptance obligations: owning-module (Assessment @minhtan29042006), `@tihh647-ui` infrastructure and
independent Leader CODEOWNER review; protected integration of PR #260 (r5 and r6 are on `main` since
`dfd816c` and `03b2a45`); these grants on any shared or production database (Leader-reserved). Instructor authoring of the
Course itself on a deployed VM also needs CO06's own CT17-P6 revision (`courses`, `chapters`,
`lessons` writes), which is not part of this record. This revision executes no provisioning on any
real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1781-L1849); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-23-r8 — AD06 mastery and history writes (within the ADR012 §19.2 ceiling, 23 November 2026)

Prepared for AD06 ([#42](https://github.com/chi-thanh-nguyen/codemastery/issues/42),
[PR #263](https://github.com/chi-thanh-nguyen/codemastery/pull/263)) under the Project Leader's
explicit instruction of 23 November 2026 to complete AD06 together with the runtime privileges its
implemented SQL needs, inside the approved ceiling. It follows the extension procedure above and
stays inside the DELEGATED_APPROVED `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)):
the implemented consumer (`LearnerSkillMasteryRepositoryImpl`, `LearnerSkillMasteryJpaRepository`,
`PathRecommendationRepositoryImpl` and `PathRecommendationJpaRepository`, mechanism
[`AD06-PERSISTENCE-2026-11-23-r1`](adaptive-learning.md)),
`RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together, and every privilege below is exercised
by that consumer's SQL. No migration is involved. No approval beyond that ceiling is claimed; this is
not personal Leader review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-23-r8--ad06-mastery-and-history-writes-within-the-adr012-192-ceiling-23-november-2026).

The runtime role still cannot do any of the following:

- re-key a mastery row or move it to another learner or skill (no UPDATE on `id`, `user_id` or
  `skill_id`), or read mastery row identifiers;
- delete or truncate mastery rows;
- read, update, delete or truncate recommendation history.

For AD06, PostgreSQL `INSERT ... ON CONFLICT ... DO UPDATE SET state = EXCLUDED.state` also requires SELECT on the conflict-target columns and the EXCLUDED state value: `SELECT (user_id, skill_id, state)` is the narrow grant; omitting state produced 42501 on PostgreSQL 17.11. Recommendation history accepts INSERT only at r8; identifier reuse fails 23505. r18 separately adds SELECT without authorizing mutation.

A compromised runtime role could set any learner's state for any skill and append history rows for
any Enrollment, which the approved writes inherently require; Course scoping, calculation and the
strictly-later recommendation instant stay application invariants (ADR011 §§4 and 9), and V005's
foreign keys, check constraints and keys stay authoritative.

`test-runtime-real-backend-privileges.sh` gains no AD06 case: no HTTP operation reaches these
adapters yet. Their planned first HTTP path was the quiz submission orchestrated by AD13 (ADR011 §4); its later actual real-backend case is identified in the r19 follow-up below.

Original revision acceptance obligations: owning-module (Adaptive @thanhtran0311), `@tihh647-ui` infrastructure and
independent Leader CODEOWNER review; protected integration of PR #263; these grants on any shared or
production database (Leader-reserved). This revision executes no provisioning on any real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1850-L1913); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-23-r9 — multi-version predecessor deferral (DELEGATED_APPROVED, 23 November 2026)

Recorded under the Leader's Phase 5 delegation ([ADR017 §6.1](release-and-deployment.md#adr017-61-ct17-p6-privileges-2026-11-23-r9--multi-version-predecessor-deferral)).
r4 let pre-migration provisioning defer a migration-added column only on the exact
predecessor (history 1..version−1). The deployed preview holds V001–V006, so every
release that reaches V009 would be refused by provisioning after `deploy.sh all` had
already quiesced the application. r9 defers the column when the column is absent and the
Flyway history holds exactly the successful versioned migrations 1..k, each once, for any
1 ≤ k < version. An empty history, a gap, a failed or repeatable entry, a recorded version
whose column is missing, or k ≥ version still defer nothing, so provisioning fails closed
as before. The matrix rows, the column pins and the complete post-migration verification
are unchanged; nothing is granted earlier than r4 granted it.

Evidence: `test-postgres-privilege-matrix-containment.sh` keeps every r4 case (exact V008
predecessor, all drift refusals) and adds a fresh V001–V006 database → pre-migration
provisioning → V007–V009 → hardening → exact matrix, with refusals for an empty history,
a gap and a failed migration. Read-only evaluation on the VM on 23 November 2026: with
v0.1.0-rc.1's `deploy.sh` (r4) the update of the deployed V006 database is refused by the
Phase 5 plan gate before any change; with r9 it is an upgrade with V007–V009 pending.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1914-L1933); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-24-r10 — IN10 audit recording and read (within the ADR012 §19.2 ceiling, 24 November 2026)

Prepared for IN10 ([#184](https://github.com/chi-thanh-nguyen/codemastery/issues/184),
[PR #276](https://github.com/chi-thanh-nguyen/codemastery/pull/276)) under the Project Leader's
explicit instruction of 24 November 2026 to complete IN10 on PR #276, including the runtime privileges
its implemented SQL needs, inside the approved ceiling. It follows the extension procedure above and
stays inside the DELEGATED_APPROVED `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)):
the implemented consumer (`AuditLogRepositoryImpl` and `AuditLogJpaRepository`, used by
`AuditLogService` for CT31.actions/CT31.consistency recording and the CT31.read operation
`GET /api/admin/audit-logs`), `RUNTIME_PRIVILEGE_MATRIX` and the CI tests change together, and every
privilege below is exercised by that consumer's SQL. r9 changed no row; this is the next dated
revision. No migration is involved. No approval beyond that ceiling is claimed; this is not personal
Leader review.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-24-r10--in10-audit-recording-and-read-within-the-adr012-192-ceiling-24-november-2026).

The runtime role still cannot do any of the following (CT31: rows are append-only):

- update any audit column (no UPDATE privilege on `audit_logs`);
- delete or truncate audit rows.

A compromised runtime role could read the whole audit log and append rows naming any existing user
as actor, which the approved recording inherently requires; that only Administrators record and read,
and that `actor_id` is the authenticated Administrator, stay application invariants (ADR012 §§7.1,
7.3), and V006's primary key, foreign key and text check stay authoritative.

At r10, no HTTP operation recorded an audit row: the audited Administrator mutations are IN11, IN20 and
IN21, which add their own real-backend cases (and their own `users`, `courses`, `lessons`,
`discussion_posts` and `content_reports` revisions) when they are implemented.

Original revision acceptance obligations: owning-module (Admin @tihh647-ui), `@tihh647-ui` infrastructure and independent
Leader CODEOWNER review; protected integration of PR #276; these grants on any shared or production
database (Leader-reserved). This revision executes no provisioning on any real database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1934-L1997); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-24-r11 — CO15 atomic progress (within the ADR012 §19.2 ceiling, 24 November 2026)

The Project Leader explicitly authorized this minimal extension in **“CodeMastery — PR #285:
Complete CO15, Add AD11 Course Read, Remediate Findings”**, 24 November 2026, with Course owner
@TamiaoNguyen's consent. Scope: CO15 [#178](https://github.com/chi-thanh-nguyen/codemastery/issues/178)
on [PR #285](https://github.com/chi-thanh-nguyen/codemastery/pull/285), the bounded CT33 Course read
for AD11 [#168](https://github.com/chi-thanh-nguyen/codemastery/issues/168), supporting tests and
this runtime revision. This is explicit implementation and matrix-extension authorization within
the effective `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)),
not an independent CODEOWNER review, deployment authorization or runtime acceptance.

r10 was the latest recorded revision when this work began. Records r1–r10 remain authentic history;
the row below replaces only r4's `lesson_progress` row. All other effective rows, migration-column
deferrals and containment restrictions remain unchanged. No Flyway migration changes.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-24-r11--co15-atomic-progress-within-the-adr012-192-ceiling-24-november-2026).

The sole added privilege is **UPDATE (mastery_skipped)**. Existing SELECT/INSERT and UPDATE
(completed) remain unchanged. The actual consumer uses:

```sql
INSERT INTO public.lesson_progress (id,enrollment_id,lesson_id,completed,mastery_skipped)
VALUES (?,?,?,true,true) ON CONFLICT (enrollment_id,lesson_id) DO NOTHING;
-- Only when the INSERT affected zero rows:
UPDATE public.lesson_progress SET completed=true, mastery_skipped=true
WHERE enrollment_id=? AND lesson_id=? AND completed=false;
```

Before those statements, the Course root is already held; the participant locks Enrollment then
existing progress in Lesson UUID order. It iterates the published set in Chapter/Lesson canonical
order. An absent row becomes true/true, an incomplete row becomes true/true, a completed row stays
unchanged, including a manual true/false row. It never clears either flag, and repeats add no row.
Enrollment reconciliation uses the existing UPDATE (status). No mastery table is read by Course.
`readLearnerState(UUID courseId)` joins the caller's read-only REPEATABLE READ snapshot, applies
CT03 before Course business reads, then reads only self Enrollment, published placements/progress
and stored adaptive fields; it requires no root marker and no additional privileges.

**Least-privilege limits.** No table-wide UPDATE, DELETE, TRUNCATE, DDL, grant option or UPDATE of
progress identifiers/ancestry is granted. `verify_role_separation` now probes identifier/ancestry
rewrite and erase denials; the exact ACL comparison still checks every column. Column grants can
permit a compromised role to alter both flags of arbitrary progress rows: same-Course binding,
manual-label preservation and monotonicity are application invariants, with V002's
`mastery_skipped implies completed` check as a database invariant. Narrowing INSERT or UPDATE
further would prevent the approved SQL; triggers, schema changes and new database role policies
are excluded. These grants apply to existing V002 columns even on an admitted V006/V008 predecessor;
only V009's `enrollments.last_visited_at` remains deferred under r9.

**Original revision acceptance obligations.** Independent Course/infrastructure/Leader CODEOWNER review, required CI and
protected integration; AD13/AS12/QA04 real event/orchestration acceptance. Provisioning this
revision on any shared database or VM remains a separately authorized Leader operation. This
change does not provision, deploy, alter credentials or mutate a real VM/database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1998-L2062); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-25-r12 — CO06 authoring and AS09 owner assignments (within the ADR012 §19.2 ceiling, 25 November 2026)

The Project Leader explicitly authorized this extension in **"CodeMastery — PR #273: Independent
Finding Verification & Autonomous Remediation"**, 25 November 2026 (finding U1). The instruction
authorizes a dated revision inside the effective `CT17-P6-PLAN-2026-11-15-r2` ceiling
([ADR012 §19.2](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers)),
granting only privileges that the implemented SQL exercises and that real PostgreSQL proves. It is not
an independent CODEOWNER, owning-module or infrastructure review, deployment authorization or runtime
acceptance.

Scope:

- **AS09 owner slice** ([#160](https://github.com/chi-thanh-nguyen/codemastery/issues/160)), whose
  consumer ships in [PR #273](https://github.com/chi-thanh-nguyen/codemastery/pull/273):
  `AssignmentService`, `AssignmentRepositoryImpl`, `AssignmentJpaRepository` and
  `SubmissionJpaRepository`.
- **CO06 Instructor authoring** ([PR #265](https://github.com/chi-thanh-nguyen/codemastery/pull/265),
  on `main` since `75cdb8b`): `CourseManagementService`, `CourseStructureService`,
  `CourseRepositoryImpl` and `CourseContentRepositoryImpl`. CO06 merged without its own revision. The
  r7 record already noted that deployed Course authoring needs one. PR #273's FE15/FE14 screens are the
  first UI over these operations, so the revision ships with them.

r11 was the latest recorded revision when this work began. Records r1–r11 remain authentic history.
The rows below replace r1's `courses`, `chapters`, `lessons`, `learning_materials` (column SELECT
for access snapshots), `assignments` (none) and `submissions` (none) rows. All other effective rows, the migration-column deferral (r4/r9) and the containment
restrictions are unchanged. No Flyway migration changes.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-25-r12--co06-authoring-and-as09-owner-assignments-within-the-adr012-192-ceiling-25-november-2026).

Deliberately not granted, because no HTTP operation reaches the SQL: `courses` UPDATE (adaptive_enabled,
adaptive_settings) (`CourseManagementService.writeAdaptiveConfiguration` has no caller), every
`learning_materials` write (CT09), and every `submissions` write or wider read (Learner submission
and grading, AS10/AS11). Those consumers add their own revisions within the ceiling when they are
implemented.

The runtime role still cannot do any of the following:

- re-own a Course (no UPDATE on `courses.instructor_id`), rewrite its adaptive configuration, or delete
  or truncate Courses, Chapters or Lessons;
- move a Chapter to another Course or a Lesson to another Chapter (no UPDATE on `chapters.course_id`
  or `lessons.chapter_id`), or re-key either;
- move an Assignment to another Course (no UPDATE on `assignments.course_id`), re-key, delete or
  truncate it;
- create, update, delete or truncate learning materials;
- read a submission's learner, object key, file name, grade or feedback, or create, update, delete or
  truncate submissions.

A compromised runtime role could create Courses naming any existing user as Instructor, and could
rewrite the metadata, structure and publication of any Course and any Assignment. It can now also read
material payload columns, including `object_key` and `original_filename`, which r1 kept unreadable.
The CO06 SQL selects them, although its responses never expose them. An object key does not grant
storage access without the MinIO credentials. Narrowing the Course module's material reads so that this
column-level containment returns is a Course-module change, outside this revision. The approved owner
operations inherently require that. Ownership (`instructor_id` equals the authenticated Instructor),
Course scoping, same-Course Lesson binding and the publication rules stay application invariants.
V002 and V004 keys, checks and the deferrable sibling-position uniqueness stay authoritative.

Execution results are recorded in
[testing.md](../testing.md#pr-273-u1u6-remediation-verification--25-november-2026). The containment and
real-backend tests provision only disposable local or CI PostgreSQL containers.

**Original revision acceptance obligations.**

- Owning-module review: Course (@TamiaoNguyen) for the CO06 rows, Assessment (@minhtan29042006) for
  the AS09 rows.
- `@tihh647-ui` infrastructure review and independent Leader CODEOWNER review.
- Required CI and protected integration of PR #273.

Provisioning this revision on any shared database or VM remains a separately authorized Leader
operation. This change does not provision, deploy, alter credentials or mutate a real VM or database.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2063-L2178); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-25-r13 — IN07 notifications (25 November 2026)

**Authority.** Project Leader authorization for PR #292, within the
[ADR012 §19.2 ceiling](runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers).
This extends the effective r12 matrix by replacing only the previously denied V006
`notifications` row. The reviewed relation inventory and schema are unchanged.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-25-r13--in07-notifications-25-november-2026).

The adapter uses `INSERT ... ON CONFLICT (id) DO NOTHING` and targeted
`UPDATE ... SET is_read = true`. UPDATE on `id`, `user_id`, `message`, and
`created_at`, DELETE, TRUNCATE, DDL, and grant options remain prohibited.
`verify_role_separation` checks the exact matrix and probes the notification
read, targeted update and denials. The matrix contract, PostgreSQL containment,
and real-backend runtime tests cover the extension. See the
[IN07 verification record](../testing.md#in07-notifications--25-november-2026).

Infrastructure and independent CODEOWNER review, required CI, and protected
integration apply. Provisioning the revision on any shared database or VM
requires separate Project Leader authorization.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2179-L2201); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-26-r14 — CO09 learning materials (within ADR012 §19.2, 26 November 2026)

The Project Leader explicitly authorizes CO09 implementation and its consumer-specific
runtime privilege extension in PR #291. This revision replaces only the effective
r13 matrix's material row (unchanged since r12); all other effective rows and historical records remain unchanged. It grants no real
host privilege and does not authorize provisioning, exposure or deployment.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-26-r14--co09-learning-materials-within-adr012-192-26-november-2026).

The INSERT writes all nine existing V002 columns. Content replacement writes only
its six payload/metadata columns; publication writes only publication_status. No
UPDATE of id, lesson_id or material_type, DELETE, DDL, grant option or future-object
grant is permitted. No migration is needed. `deploy.sh`, matrix-contract and isolated
PostgreSQL qualification synchronize this row with actual consumer execution.

Operational gates remain: independent infrastructure/Leader review, protected
integration, explicit operator upload limit, tmpfs budget, ingress framing margin,
and qualification of the release's private storage identity. Local disposable tests
are not operational acceptance or authorization to grant on a shared database.

Sequencing authorization: the Project Leader's 26 November 2026 PR #291 integration
task renumbers CO09's previously reviewed `CT17-P6-PRIVILEGES-2026-11-25-r13`
candidate solely because IN07 consumed r13 first in merged PR #292. The IN07 r13
record and its authorization remain intact. This r14 record is based on effective
r13; it changes no privilege beyond the already authorized CO09 material extension.
The previous independent review is historical evidence, not approval of this merge.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2202-L2230); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-26-r15 — AS08 timed attempts (26 November 2026)

**DELEGATED_APPROVED within the existing ADR012 §19.2 ceiling.** The Project
Leader's AS08 completion task explicitly authorizes the necessary runtime bindings
and bounded technical selection. This revision replaces only the r6/r7 Attempt
rows below; every other row, inventory and migration is unchanged. It grants
nothing on a live database and authorizes no deployment or operational risk.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-26-r15--as08-timed-attempts-26-november-2026).

The adapters use dynamic, mutable-column updates. No DELETE, TRUNCATE, ownership,
DDL, grant option, attempt identity/timer rewrite or captured answer membership
rewrite is allowed. SELECT covers the complete scalar projections; PostgreSQL
row locks use the existing approved mutable-column UPDATE privileges. No migration
or schema expansion is needed. The executable matrix, containment assertions and
consumer tests ship together. AS12 publication, AD13 execution and operational
statement/transaction deadline qualification remain separate gates.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5661-L5681); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-27-r16 — AS09 submissions (within ADR012 §19.2, 27 November 2026)

The Project Leader's explicit **“AS09 Full-Scope Completion, Bounded Upstream
Implementation, and Post-Implementation Audit”** task authorizes this consumer,
its dated matrix extension, deployment-script synchronization and tests. This
replaces only r12's submission row, within the unchanged ADR012 §19.2 ceiling:

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-27-r16--as09-submissions-within-adr012-192-27-november-2026).

Full SELECT is exercised by the Submission entity projection; INSERT stores a
first submission; the six column UPDATE grants cover replacement and grade writes
and PostgreSQL row locks. Assignment grants remain r12. Identity updates (`id`,
`assignment_id`, `user_id`), DELETE, TRUNCATE and DDL remain denied. This changes
no effective contract ceiling or production privilege. The executable matrix,
contract/containment tests and real PostgreSQL/MinIO consumer tests ship together.
Author-side verification, independent CODEOWNER review, CI, protected integration,
operator provisioning, residual-risk acceptance and deployment are separate gates.

Sequencing provenance: the Project Leader's **“AS09 Safe Main Integration,
Targeted Remediation and Post-Integration Self-Audit”** task authorizes this
renumbering because merged AS08 PR #296 already occupies
`CT17-P6-PRIVILEGES-2026-11-26-r15`. AS08 r15 remains intact; this r16 extension
builds on it and changes only the Submission row. The AS09 candidate was formerly
`CT17-P6-PRIVILEGES-2026-11-27-r15` at `b36d9397`; its exact-SHA verification
records remain historical evidence, not verification of this integrated candidate.
No privilege authority or approved ceiling is expanded by the renumbering.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2231-L2259); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-27-r17 — IN06 discussion and reports (27 November 2026)

**Authority.** The Project Leader's explicit IN06 completion instruction delegates this
consumer revision within ADR012 §19.2. OpenAI Codex implemented it in PR #303. This
replaces only the two deferred r1 rows below and preserves r2–r16, all 27 relations,
all reviewed columns and immutable/Flyway history. It authorizes tooling, not grants
on a shared or deployed database. No migration is added or edited.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-27-r17--in06-discussion-and-reports-27-november-2026).

No DELETE, immutable-column UPDATE, table-wide UPDATE, DDL, TRUNCATE, REFERENCES,
TRIGGER, MAINTAIN or grant option is permitted. Existing r13 notifications cover the
reply notification in the same transaction. `deploy.sh`, matrix-contract and
containment probes and real-backend runtime-role consumer tests ship together.
The focused PostgreSQL suite additionally invokes real JPA adapters under a local
restricted role to prove parent locks and targeted moderation writes. IN21's Admin
REST/orchestration/audit remains a downstream responsibility. Provisioning on actual
hosts, independent infrastructure/CODEOWNER review, hosted CI and protected integration
remain separate gates. Execution results are recorded in `docs/testing.md`.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5818-L5841); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-28-r18 — AD16 current guidance (28 November 2026)

**DELEGATED_APPROVED.** The Project Leader's PR #304 full-scope AD10 instruction
explicitly authorizes bounded upstream implementation and the technical decisions
needed for it. OpenAI Codex selected this one-relation consumer revision under that
authority, within ADR012 §19.2's existing SELECT/INSERT ceiling. It supersedes only
r8's `path_recommendations` row; all other r1–r17 rows and reviewed columns remain.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-28-r18--ad16-current-guidance-28-november-2026).

The read uses the caller's read-only REPEATABLE READ snapshot. Two equal greatest
guidance instants fail as integrity corruption, never a UUID tie-break. No UPDATE,
DELETE, DDL, future-object grant or migration is added. The matrix, contract check,
containment read probe and real-backend HTTP consumer case change together. Local
PostgreSQL qualification also executes the Spring composition under a restricted
role and checks the absence of write/transaction effects. Actual shared/production
grants, Linux VM qualification, infrastructure review and deployment remain separate.
See `docs/testing.md` for executed checks and limits.

The AD10-IR-01 follow-up (ADR011 §22) reuses Course's existing scalar ancestry
query over `lessons` and `chapters` inside the admitted snapshot. Its required
SELECT columns are already granted by the effective matrix; r18 and every other
privilege row remain unchanged. Restricted-role regression evidence belongs to
the remediation record in `docs/testing.md`, not to actual VM provisioning.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5842-L5869); the original source preserves its exact-revision test evidence and review state.

### CT17-P6-PRIVILEGES-2026-11-29-r19 — AD08 adaptive settings (29 November 2026)

**DELEGATED_APPROVED.** OpenAI Codex selected this consumer revision under the
Project Leader/Owner's explicit PR #314 full AD08 completion instruction, including
runtime-privilege changes and delegated technical decisions. It supersedes only
r12's `courses` row, adding UPDATE on exactly the two fields written by AD08's
Course-owned compare-and-set. ADR012 §19.2 expressly includes both columns.
The existing `id` UPDATE supports Course-root locking; ownership and deletion
restrictions remain unchanged. This is delegated technical approval, not personal
Leader review, independent acceptance, production provisioning or deployment.

Exact approved rows: [deployment compatibility matrix](../deployment.md#ct17-p6-privileges-2026-11-29-r19--ad08-adaptive-settings-29-november-2026).

The exact matrix, deployment allow/deny probes, contract check, PostgreSQL
containment suite and real-backend HTTP qualification change together. No new
relation, migration, ownership transfer, DELETE, DDL, grant option or future-object
grant is added. No grant is applied to a shared or production database by this PR.
Settings use transaction-local statement and transaction deadlines as recorded
in ADR005 §17; a hard transaction deadline terminates its PostgreSQL connection,
which the pool must discard. Reconciliation after uncertain commit remains required.
Executed local qualification and unexecuted VM obligations are in `docs/testing.md`.

**AD13 quiz execution (PR #321, 29 November 2026): no new revision.** ADR016 §7's
real-backend quiz-submission case now runs in
`infrastructure/vm/tests/test-runtime-real-backend-privileges.sh` under the
restricted runtime login: Attempt grading (r15), the mastery upsert and execution
reads (r8), CO15 Enrollment/progress participation (r11), history INSERT and the
execution history read (r18) and the Course root (r19's retained `id` UPDATE). The
ADR011 §24 mapping-ancestry assertion reuses the existing `lessons`/`chapters`
SELECT, like §22. The effective matrix is unchanged; no grant is applied to a
shared or production database. Executed evidence and limits are in `docs/testing.md`.

[Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5870-L5903); the original source preserves its exact-revision test evidence and review state.

## IN08 scheduler runtime and privilege compatibility

- Decision / revision: `CT38-DEADLINE-REMINDERS-2026-11-15-r1`, implemented in PR #323; no new matrix revision.
- Authority and status: the Leader-authorized IN08 implementation consumes the effective reminder contract and r19 grants; author verification does not establish independent acceptance or QA06 completion.
- Original record: [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5904-L5937).

### Decision and constraints

PR #323 implements `CT38-DEADLINE-REMINDERS-2026-11-15-r1`. Every backend launch
must supply explicit `APP_DEADLINE_REMINDER_ENABLED`,
`APP_DEADLINE_REMINDER_DELAY_MS`, `APP_DEADLINE_REMINDER_LEAD_MINUTES` and
`APP_DEADLINE_REMINDER_BATCH_SIZE`, even when disabled. Enablement is exactly
`true`/`false`; numeric inputs are 1..2147483647 (milliseconds, minutes, rows).
No production values/defaults are selected. The two obsolete duration inputs are
removed. Existing operator files must be updated before starting this revision;
no real environment, credential or deployment was accessed by this task.

Reminders and quiz expiry use separate one-thread Spring-managed schedulers.
Fixed-delay runs do not overlap within a process; each Assignment owns a separate
read-write READ COMMITTED transaction, with Assignment `FOR SHARE` admission first.
Course/Lesson/membership reads remain unlocked snapshots. IN07 fan-out uses one
fixed-size SQL statement with bound arrays, ordered UUID insertion and conflict
ignore, retaining caller atomicity and the previous JPA flush semantics.

No migration or privilege extension is necessary: the effective CT17-P6 r19 matrix
already permits the Assessment/Course reads, Assignment row lock, and notification
INSERT/SELECT used here (r13 notifications, r16 AS09, subsequent extensions retained).
The committed real-backend privilege suite enables reminders on an isolated fixture
Course and checks recipient eligibility, exact derived IDs, newly joined learners,
a changed deadline, absence of permission failures and unchanged complete grants.
The [IN08 ledger](../testing.md#in08-pr-323-author-verification--29-november-2026)
records actual author-side results; this is no production scheduler timing/pool
qualification, deployment authorization, independent acceptance, or QA06 completion.

IN08's rendered-Compose follow-up also compares all four reminder settings and the
three existing quiz-expiry settings with their validated authoritative env-file
values. An allowed environment name alone does not admit a missing, invalid, or
different rendered value from an override. Diagnostics name keys only. This uses
the existing deployed-binding policy and introduces no operator tuning value or
privilege change; see IN08-F10 in the testing ledger.

## Release runtime containment and credential handling

| Record | Authority and scope |
| --- | --- |
| Decision / revision | CT17 P2/P6/P7/B3 controls and DP01 hardening under the Leader's 2–3 November 2026 PR #132 instructions; later image-package repairs preserve these controls. |
| Authority | **“Comprehensive Pre-Release Security Remediation PR”** and its restrictive-runtime continuation (2 November), **“PR #132 Final Security Remediation and Delegated Technical Authorization”**, its second-pass continuation, and **“PR #132: Remediate Independent Review Findings”** (3 November). |
| Scope | engineering controls and narrowly authorized remediation. The recorded bounded integration acceptance of MinIO-server, unsigned-image, Ubuntu, tmpfs and Alpine/musl limitations applies to source integration only; it grants no production admission, legal clearance, migration or deployment authority. |
| Original records | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L3802-L4797). |

### Decision and constraints

All five release services use a read-only root, `no-new-privileges:true` and `cap_drop: [ALL]`. Only PostgreSQL retains `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETGID`, `SETUID` for its approved root entrypoint; the server itself runs as `postgres` with no permitted/effective capabilities. Approved writable tmpfs paths are `/var/run/postgresql` for PostgreSQL and `/tmp` for initializer/backend/frontend; MinIO has none. Compose options, privileges, mounts and environment are checked against the exact policy, not admitted by a permissive allowlist. A rootless PostgreSQL identity/entrypoint change requires its own ADR003 amendment. No numerical tmpfs/container memory limit follows from qualification on a different host.

Backend runtime remains non-root with removed setuid/setgid bits. Nginx runs as UID 101 with root-owned configuration unwritable by that UID. MinIO runs as UID/GID 65532, privately, with Console disabled by exactly `MINIO_BROWSER=off`; `deploy.sh` refuses baked/injected unmodeled `MINIO_*` variables that could restore Console or replace credentials. The unpatched Console weakness remains in the binary; disabling the listener mitigates exposure without patching or accepting the risk.

The release initializer inspects all existing state before any mutation, creates only absent resources and leaves conflicts unchanged. It requires a separate application identity, private approved bucket and exact bucket-scoped GetBucketLocation/ListBucket/GetObject/PutObject/DeleteObject policy. Foreign policy/group bindings, service accounts, disabled identities, anonymous bucket access, wrong existing secret or broader same-named policy fail closed. Policy equality permits only Action/Resource set-member order differences. Repetition reports no changes; administrative rotation and concurrent IAM changes are outside this initializer's authority. Server-wide LDAP/OIDC/replication/versioning/lifecycle/notification state is not certified by its one-user checks.

Secrets stay out of argv, logs and child environments. The local initializer supplies root/application secrets on stdin; the release initializer uses private owner-only JSON for root credentials and stdin for application creation. The actual pinned client's stdin reader preserves at most 4096 bytes: local `MINIO_ROOT_PASSWORD` and `STORAGE_SECRET_KEY`, and release application `STORAGE_SECRET_KEY`, must reject longer values before contacting MinIO or creating state. The release root JSON path supports a 5000-byte password. Count bytes (`LC_ALL=C`), preserve values through 4096 bytes, reject controls and never silently authenticate a truncated prefix. This is a client-interface limitation, not a newly approved password-strength policy.

The backend trust-store build first requires successful `keytool -list -rfc` and independently loads the actual binary keystore with Java `KeyStore`. Require a nonempty X.509-only store and equal complete multisets of DER SHA-256 identities. Reject unreadable/malformed/incomplete inventory, listing/parsing/verifier errors and the exact four prohibited roots (`comodoaaaca`, `emsigneccrootcag3`, `emsignrootcag1`, `emsignrootcag2`) from OpenJDK's eMudhra advisory. Subject text or negated grep/tool failure cannot establish absence; an unrelated same-CN certificate is not prohibited by name. Build-only compiler/helpers/fixtures do not ship.

### Verification obligations and limitations

Qualify exact image bytes, merged filesystem and relevant inherited layers, configuration, runtime UID/capabilities/mounts, first/repeat initializer state and mutation-free negative cases. Preserve the negative controls for mis-sourced `mc`, altered layers/modes, credential overflow and trust-store enumeration failure. PostgreSQL byte-clean and glibc/musl rules remain in [the PostgreSQL decision](runtime-and-storage.md). Source build/reproduction, scanner reports, security admission and deployment are distinct.

The 3 November post-merge correction is authoritative for its evidence limit: the modified, stripped MinIO server bytes do not have established OpenPGP runtime reachability or non-reachability. Earlier source-mode negatives/function-table absence and stripped-binary scanner output are not proof for those bytes. `CVE-2026-113466` remains unfixed. Preserve exact-artifact admission, licensing, provenance, inherited-layer, resource-budget and volume-migration gates; no zero-finding/current-health claim follows from historical scans.

## Related records

[Current guides](../deployment.md) · [Decision index](README.md)

### Notification schema inventory (V010–V013) — 3 December 2026

Under the Leader's PR #340 authorization,
[CT11 destinations r1](interaction-and-administration.md#ct11-destinations--3-december-2026)
and [CT11-ACTIVITY](interaction-and-administration.md#typed-activity-and-complete-assessment-producers--ct11-activity-2026-12-03-r1)
add the V010 destination columns, the V011 Quiz context and the V013 nullable
`notification_type` to the exact deployment schema inventory, each deferred before
its adding migration (versions 10, 11 and 13). The table-level SELECT/INSERT and
column-only UPDATE(is_read) grants are unchanged, so destination and type are
immutable to the runtime role after insert. The Teaching count reads use already
granted scalar Course ownership and title columns. V001–V012 remain immutable.
This is implementation authorization, not deployment or recovery acceptance.
