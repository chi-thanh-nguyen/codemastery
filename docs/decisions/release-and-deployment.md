# Release and deployment decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

Artifact admission, signed provenance, SSH deployment, coordinated recovery and TLS automation. The release, deployment and recovery guides own execution procedures; technical approval is separate from security-risk acceptance and operational authorization.

## Decision and revision map

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [002-interim-delegated-contracts.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 2 topic slices; unrelated decisions stay with their owning domain |
| [009-ct17-final-runtime-recovery.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 7 topic slices; unrelated decisions stay with their owning domain |
| [015-release-pipeline.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 11 topic slices; unrelated decisions stay with their owning domain |
| [017-ssh-continuous-deployment.md](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 10 topic slices; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

## CT17 revision and approval lineage

| Revision | Original disposition | Effective scope and successor |
| --- | --- | --- |
| `CT17-F-RECOVERY-2026-11-09-r1` | `DELEGATED_PARTIALLY_APPROVED` | Codex under the Leader's “CodeMastery — Complete Batch 4 CP-033/034 \| CT17 Final Runtime & Recovery Contract Approvals” instruction of 9 November 2026; only identified policy clauses were approved, with the recorded missing-input/mechanism remainder unapproved. |
| `CT17-F-RECOVERY-2026-11-10-r2` | `DELEGATED_APPROVED` | Expanded explicit 10 November delegation completes the named remainder and changes the whole-checkpoint disposition only; approved r1 objectives, alternatives and F1/F2 predecessor constraints remain effective. Real resource provisioning, grants, incident data-loss/risk acceptance and production execution are not authorized. |

## Effective revisions and operational gates

- `CT17-F-RECOVERY-2026-11-10-r2` is `DELEGATED_APPROVED`; it completes the r1 technical candidates for destinations, MinIO cold capture, authenticated encryption, key recovery and publication. RPO 24h/RTO 48h remain design targets; no measured whole-incident guarantee follows.
- ADR015 A1 replaces per-candidate PR admission with authenticated admission, and A2 replaces D2's source-check selection with the latest authenticated CI evaluation. Unaffected candidate, integrity, security and publication conditions remain.
- ADR017's scoped refinements and review corrections govern SSH transport, execution roles, recovery holds/acknowledgment, restore qualification and TLS renewal; they grant no residual-risk acceptance or public deployment authority.
- Historical checks and partial mechanism qualification are exact-revision evidence. Current artifact admission, runtime qualification, independent review, protected integration and actual operational authorization are separate gates.

<a id="ct17-recovery-policy"></a>

## CT17 recovery policy

Original record: [ADR009 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L186-L281).

**Design targets selected under L5: RPO 24 hours, RTO 48 hours; coordinated capture
every 8 hours; 7 daily and 4 weekly qualified recovery points, plus three rolling
intraday qualified points.** Also capture before important updates/migrations/demo.
These are future engineering objectives, **not existing capability or guarantees**.
Actual incident data-loss acceptance and restore/expenditure/access authority remain
the Leader's. No numerical production performance is inferred from these objectives.

All options below require the complete F1/F2 product set in §5, client-side
authenticated encryption before transfer, Leader key custody/recovery, approved
private off-VM destinations, hash/provenance verification and an isolated full
restore. Shared missing evidence is actual recovery size, bandwidth/quiescence,
resource/credit/custody bindings and executed MinIO/crypto/product qualification.
None substitutes a live PostgreSQL volume copy or a current-object-only mirror.

Let **S** be measured encrypted full data/configuration set size in billing GB
(all required object versions/metadata included), **R** unique compatible release
artifacts retained separately, and **B** worst measured schedule lateness plus
capture/verification/off-VM publication time. S and R are currently unknown for
Final. Use full independent sets initially in the design; no unqualified dedup/
incremental chain, compression ratio or restore dependency is assumed.

| Option | Targets; interval/retention | Failure domains and overhead | Complexity, detection, restore dependencies and critical risk |
| --- | --- | --- | --- |
| Lower cost/complexity | Nominal RPO 24h / RTO 72h; one daily capture, 7 daily points | One already authorized private off-VM operator-held destination; up to 7S stored and 30S transferred per 30 days, plus R; no new cloud spend only if that destination actually exists | Fewest jobs/copies, operator checks each run and point age; requires reachable destination/key/artifacts. Daily cadence alone cannot sustain strict 24h with positive B or a missed run; single off-VM copy can share operator/device failure. Not selected |
| Reference balanced | RPO 24h / RTO 48h; daily, 7 daily + 4 weekly; pre-change/demo; periodic independent encrypted copy | Private Hot/LRS candidate plus independent copy; at most 11S primary storage and 30S/month primary transfer plus extra copies/R | Moderate complexity, failure/age monitoring. Single missed daily capture exceeds 24h even before publication lag. Periodic independent copy may be too old for Azure credit/subscription/region loss; RTO not proven |
| Selected balanced refinement | RPO 24h / RTO 48h; every 8h; up to 3 intraday + 7 daily + 4 weekly distinct points; pre-change/demo | Up to **14S** on each approved off-VM destination plus R; **90S/month** primary transfer, and up to 90S additional independent-copy traffic; duplicates selected for multiple retention classes count once | Three captures/day, no extra permanent backend service. Failures reported immediately; latest qualified point age monitored, warning at 16h, breach above 24h. Both Azure and independent non-Azure custody must have a point within target for an Azure-loss claim. Additional quiescence/transfer must pass measured resource/cost feasibility |
| Higher protection | RPO 6h / RTO 12h; every 2h; 12 intraday + 7 daily + 4 weekly points | Up to 23S per destination and 360S/month per full-copy path plus R; consider ZRS/independent copy after budget approval | More interruptions, job/retention/credit overhead and tighter operator/replacement/key availability. Immediate failure/age checks; conditional one-miss bound 4h+B <= 6h needs B <= 2h. No evidence justifies this burden or 12h complete RTO here; not selected |

The refinement preserves the reference's objectives/longer retention and adds
cadence margin against one failed capture. It does not claim optimal measured
cost or capacity. If three coordinated captures cannot fit the real workload,
revise the proposed operational realization before full approval; do not silently
relax objectives, skip a store or count partial jobs. More frequent copying is not
a waiver of spending, access or maintenance authorization.

<a id="adr009-41-rpo-and-point-age-correctness"></a>

### RPO and point-age correctness

Each set identifies a conservative common UTC cut **t_cut**, established after
all writers drain and no later than either store's snapshot. It becomes usable
only after complete off-VM upload, readback/integrity verification and required
qualification status. At incident time **t**, report `t - t_cut` for the newest
eligible retrievable point, not the backup start/completion time alone. A job's
existence, successful pg_dump or Azure multipart upload start does not create a
recovery point. Clock disagreement is a qualification failure, not a reason to
invent a grace interval.

For successful evenly scheduled captures, conservative point age is bounded by
`I + B`; after one missed capture it is `2I + B`, only with bounded lateness,
successful next publication and no additional failures. Thus the reference's
I=24h does not imply <=24h. Selected I=8h leaves up to 8h aggregate B in the
one-miss mathematical budget. **B <= 8h is a qualification ceiling, not an observed
duration or an acceptable 8h application outage.** Separately measure/approve
quiescence impact; no numerical maintenance window is invented here.

Detect a failed/late/corrupt/unpublished run immediately; at 16h point age the
remaining target margin is 8h. The operator must investigate and record the
response; age above 24h is an objective breach. No email/SMS/push integration,
public-exposure change or automatic destructive action is authorized as monitoring.
Unknown/missed schedules, repeated failures or destination/key unavailability
invalidate the bound. Keep evidence; never report that a target was met anyway.

Apply the target separately to each protected failure domain. Azure Hot/LRS
survives loss of the VM disk but does not remove shared subscription/credit,
credential or regional failure. An independent copy must be retrievable outside
those dependencies, including its key and compatible artifacts. Copy every
qualified set there if claiming the same 24h objective for Azure loss; a weekly
external copy cannot support that claim. No such copy/destination is verified now.

<a id="adr009-42-rto-retention-and-demo-freeze"></a>

### RTO, retention and demo freeze

RTO measures incident onset to safely restored, independently validated service,
including detection, operator response, Leader authorization, replacement compute/
funding/access, artifact/key retrieval, download/decryption, PG/MinIO restore,
schema/grant/reference checks, feature/security QA and explicit reopening authority.
Keep timestamps for each phase, including human waits. A timed pg_restore alone
does not establish 48h. Account/credit/key loss may breach the objective without
independent recovery resources; do not assume replacement availability or new spend.

Retention is by UTC capture date/week from **qualified** complete points: keep
the latest three intraday points, latest eligible point for each of the last seven
daily slots and four completed weekly slots. Overlap is one stored set, not duplicate
billing. Extra pre-change/demo and incident-preserved sets are additional, explicitly
accounted capacity. Never delete the last known-good point, an unresolved incident
hold or a point/artifact/key still referenced by retained sets. A failed run cannot
trigger success-based pruning. Missing slots remain visible gaps; do not age out the
only good set merely because the next scheduled run began. Pruning requires its
separately authorized identity, all references and successful destination readback.

Before a demo, require a fresh qualified point of the exact selected release/data,
verify independent retrieval/key custody, and freeze unqualified updates/migrations
until the demo ends. The operator schedules the actual freeze/window; this record
sets no date or new access grant. Continued writes still need scheduled protection;
a release freeze alone is not zero data loss or a substitute for backups.

<a id="adr009-complete-recovery-sets-and-consistency"></a>

## Complete recovery sets and consistency

Original record: [ADR009 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L282-L347).

F1's PostgreSQL 17 compatible `pg_dump` custom archive and F2's coordinated,
fail-closed qualification interface remain unchanged. Include full application
schema/data, sequences/constraints and Flyway history/checksums. Restore with the
bounded migrator using **--no-owner --no-acl --exit-on-error**, after separately
authorized empty-target provisioning. Reapply the exact reviewed runtime grants
independently; never restore cluster-wide role/password dumps, elevate runtime
rights or import foreign memberships. Actual role identity/credential recovery
comes from the Leader's protected custody inputs, not guessed names or backup logs.

A full set additionally includes all required MinIO objects/versions/delete markers,
object metadata and attributes, bucket definitions/versioning/lifecycle/retention/
policies, IAM/policy/group/service-account state and storage configuration needed
by the actual deployment. Record all disks/mount topology, UID mappings, server/MC
versions, external secret/encryption dependencies and immutable application/config/
release references. Unknown external KMS, replication, lifecycle or IAM dependencies
block completeness; do not assume they are absent. Required secrets/configuration
must have separately authorized encrypted escrow/retrieval, never plaintext exports
in Git, shell arguments, logs, public artifacts or the VM-only recovery copy.

Future authorized capture proceeds as follows; no step is executed by this task:

1. Check actual approved scope, exact images/config, trusted time, available
   capacity and authorized custody/destinations. Record prior known-good point;
   prevent overlapping captures/pruning. No arbitrary new lock file/path is selected.
2. Quiesce and drain **all** business, scheduler, initializer, upload and direct
   admin writers to both stores, including open transactions/uploads and internal
   storage mutation relevant to the selected mechanism. Prove exclusion; an operator
   process or Docker restart policy that can resume writes invalidates it. Do not
   invent a public maintenance endpoint or assume an existing scheduler flag stops
   all writers. Exact orchestration needs separate implementation authorization.
3. Establish t_cut and the full store/config inventory. Hold write exclusion
   through PG snapshot/capture and complete qualified MinIO capture. Reject any
   detected mutation, missing component, inconsistent timestamp or producer error.
   No active PG filesystem copy, default `mc mirror` or database-only combined claim.
4. Encrypt each confidential stream before unprotected storage/transfer, using the
   qualified §6 mechanism when available. Capture every producer/encryptor exit and
   reject truncation. No plaintext aggregate spool on an unapproved host directory;
   any necessary plaintext workspace requires separately approved encrypted custody.
   Release quiescence only after immutable complete local capture and the separately
   authorized resumption checks; record downtime independently from upload duration.
5. Stage immutable, uniquely identified encrypted components at approved off-VM
   destinations. Check complete counts, lengths/hashes, decryption/authentication
   evidence and required qualification state against F2's trusted manifest. Commit
   the completion record **last**, only after full readback verification. No partial
   overwrite of the previous recovery point, public object access or auto-delete.
6. Publish eligibility only when all declared components/dependencies, trusted
   provenance, destination copies and applicable restore qualification pass. Record
   any untested feature limitation. Advance latest-good/retention only after this;
   failed publication leaves the previous known-good point intact and alerts the
   operator. Resume/cleanup failures remain visible, never swallowed as success.

Restore into a separately authorized, isolated nonpublic empty target; retain
production evidence/newer state untouched. Verify trusted manifest/hash provenance,
recipient key and complete ciphertext before consuming decrypted content. Recreate
approved private topology/identities, restore PG under F1 and MinIO by its qualified
exact mechanism, provision bounded grants and external secrets from custody, then
run F2 schema/history/constraints/object-reference/access and actual feature checks.
Do not auto-run initialization that overwrites restored IAM, migrations that change
the selected recovery schema, background notifications/events or reset-email delivery.
No event replay policy is invented. Keep external effects excluded until approved.
Record the data delta/point age; the Leader chooses whether to restore/reconcile and
accept actual data loss. Resume public service only after separate explicit authority
and successful security/QA/runtime gates, never merely because containers are healthy.

<a id="adr009-recovery-qualification-obligations"></a>

## Recovery qualification obligations

Original record: [ADR009 §7.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L462-L485).

After separate authorization for appropriate disposable local resources/file scope,
record exact source, image/platform and tool versions; use only synthetic data and
ephemeral isolated credentials. Do not touch current project/production volumes,
reuse real accounts/keys or provision paid infrastructure.

| Case | Required evidence / acceptance |
| --- | --- |
| Q01 inventory/constraints | Complete PG schema/history and object/version/IAM/config inventory; actual role/grant mapping; every external restore dependency identified |
| Q02 coordinated cut | In-flight HTTP/upload/job/admin writes drain; a deliberate late writer invalidates capture; PG and MinIO describe the same admitted fixture state; quiescence proof and timestamps retained |
| Q03 PG restore | Exact compatible PG17 tools; custom archive readable; isolated restore under F1 migrator and flags; schema/Flyway checksum/data/constraints and bounded grants verified; incompatible version/privilege drift rejected |
| Q04 MinIO restore | Complete §6.3 object/version/delete-marker/system/IAM state restored on exact tested builds; loss/corruption of hidden/configuration or version state fails, never degrades to current-only recovery |
| Q05 encryption/provenance | §6.2 round trips, wrong/missing key, corruption/truncation, producer failure, key-recovery and forged/replaced manifest tests; no partial decrypted application effects |
| Q06 publication/retention | Interrupted/failed upload, stale/missing component and incomplete completion record cannot advance latest-good or prune prior points; independent retrieval/integrity verified; failure at each boundary preserves history |
| Q07 outage/time/resource | Measure incident-to-reopen phases including authorization/replacement/key waits; simulate VM and Azure-dependency loss; prove actual point ages and independent copies, disk/workspace/CPU/RAM/bandwidth/cost feasibility |
| Q08 product/security | Actual applicable Auth/Course/Assessment/Adaptive/Interaction/Admin/file behavior under effective contracts, reference integrity, denied access and private topology; absent feature tests remain unverified; no external event/email/replay escapes |
| Q09 restart/change/demo | Interrupted capture/resumption, overlapping run/prune, incompatible schema/image and pre-demo freeze/retrieval; no automatic rollback/restore/exposure; changed identity invalidates affected evidence |

The full-product case awaits actual approved feature interfaces/implementations,
including CT09 file semantics; a structural byte round trip alone cannot pass Q08.
These are protocols and acceptance criteria, not new scripts, approved test paths,
executed cases or a substitute for the class B approval-level evidence.

<a id="adr009-recovery-destinations-scheduling-and-custody"></a>

## Recovery destinations, scheduling and custody

Original record: [ADR009 §9.4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L666-L736).

Retain **24h RPO / 48h RTO targets, 8h coordinated capture, 3 intraday + 7 daily +
4 weekly qualified points** and pre-change/migration/demo points. Daily capture
leaves no publication/missed-run margin; 2h capture adds unsupported overhead.
No synthetic timing is promoted to a demonstrated objective. Retention selects
the newest qualified cut in each class, deduplicates shared points and retains
extra incident/pre-change sets until explicit compatible-recovery release.

Select **Azure StorageV2, standard block Blob, flat namespace, Hot/LRS, East Asia**,
private containers, HTTPS/TLS1.2+ only, public blob access disabled. Restrict
account network rules to the verified VM/operator egress addresses before use;
no paid private endpoint or new public application listener is selected. Prefer an
existing authorized matching account; otherwise this is the exact service design
to provision **only after** separate resource/cost authorization. Do not claim an
account name, container resource ID, VM region or remaining student credit.
LRS plus an independently retrievable non-Azure copy is proportionate for this
single-VM academic system; GRS/ZRS alone still share cloud/account failure and add
cost. Archive-tier rehydration and a new permanent backup service are rejected.

Separate candidate ingestion from known-good custody: a VM managed identity may
write/read only a **staging container**, with no access to the archive container,
role management, keys or history deletion. The off-VM Leader-operated publisher
uses Entra authentication scoped to the **archive container** for write/readback;
restore is read-only, pruning a separate explicitly invoked custodian operation.
The publisher uses unique set IDs and conditional create (`If-None-Match: *`),
never replacement of an existing point. RBAC write access alone is **not** claimed
to enforce append-only/WORM; the qualified client protocol, trust ledger and
independent custody are required. Actual RBAC/conditional-write tests are a
provisioning gate; no account-wide key, public SAS or new grant is authorized.

The **independent destination is the Leader's workstation filesystem** at
`~/CodeMasteryRecovery/sets` (owner-only directory 0700, encrypted sets 0600),
outside the VM and Azure account. Copy **every** qualified point, not only weekly
points. Do not call two directories on one disk independent storage; the local
two-directory qualification tests the protocol only. Actual device/free space,
backup custody and availability must be bound before operational reliance. No
new device purchase is authorized. The independent copy, tools/artifacts, trust
record and escrow key must be retrievable with VM/Azure unavailable.

Select root-only `/run/codemastery` 0700 and
`/run/codemastery/operations.lock` for shared exclusive operation coordination.
Select native **systemd timer** capture at 00:00/08:00/16:00 UTC with Persistent
missed-run handling, one exclusive capture/renewal/deploy/prune lock and no catch-up
burst. Select an operator-workstation scheduled publisher polling every 15 minutes;
it must authenticate/decrypt to protected staging, verify the complete set, retain
an independent copy, publish the completion record last and advance its external
trust ledger. Sleep/offline/locked-key conditions are explicit failures/age warnings,
never successful backup. No permanent application service is added. Persistent
timers do not prove uptime. Capture/publisher integration needs later implementation
and failure qualification; workstation availability is part of Q07's real bound.

Use journald plus private owner-only run/status records at
`/var/lib/codemastery/backup` on the VM and `~/CodeMasteryRecovery/ledger` off-VM.
Record each deadline/result, both destination point ages and operator acknowledgment;
failed/missing/late jobs alert the operator immediately, warning at age 16h, breach
above 24h. No new email/SMS/push product channel is selected. The primary operator
checks private status daily and before important demos; notification delivery and
response availability need actual operational qualification. No success on a
missed poll or unobserved monitor. Lock contention skips with a visible failure,
not concurrency; stale-lock recovery is manual after inspecting process/state.

Qualified primary history is at most **14S + R**, independent history another
14S + R; allow separately for up to two staged full sets, protected plaintext
validation workspace, failed/pre-change/incident sets and transient transfer copies.
Primary base storage remains `14*S*$0.024` at the cited public first-tier meter;
staging up to `2*S*$0.024` is additional, as are actual requests/egress/local capacity.
Approximately 90S/month per full-copy path excludes retries/extras. This is a cost
model, not a spending ceiling or statement that credit/resources exist. Provisioning
requires measured S, total estimate, actual funding/expiry and explicit cost authority.

<a id="adr009-cold-storage-capture-encryption-and-trusted-publication"></a>

## Cold storage capture, encryption and trusted publication

Original record: [ADR009 §9.5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L737-L812).

**MinIO:** approve opaque complete **cold** `/data` volume capture, including
`.minio.sys`, restored with numeric UID/GID/modes into an empty volume with the
**identical server binary/image, topology and external configuration/dependencies**.
Stop server and every writer, prevent restart, then tar the entire volume; no
live copy, selective internal-file edit, cross-version import or current-only mirror.
Bind approval to server SHA256
`3c3d615241314c531e15e57485c053e60dc1af04e87b20424d2db8bdec8a49b2`
and mc SHA256
`025691d43adb653c6ce34723c76450153f2c024bfa232edaca6906fe3e221809`.
The tested binaries, image identities and fixture scope are below. This is executed
project compatibility evidence, **not vendor support certification or Final security
admission**. A changed build/topology/feature or external KMS/identity/replication
dependency requires affected qualification again. Actual dependency inventory is
mandatory before any production set; never infer unused KMS/versioning from silence.

**Encryption:** approve OpenSSL 3 CMS `AuthEnvelopedData`, explicit AES-256-GCM,
RSA-3072 recipient with OAEP/SHA256 and MGF1/SHA256, binary streaming envelope.
Each encrypted component plaintext starts with the exact 7 bytes `CMREC1\n` then
the component bytes; record format/version/length and plaintext/ciphertext SHA256
in the signed manifest. This mandatory framing handles the tested build's failure
on raw empty input. Test empty *payload*, binary and large inputs; do not silently
publish a zero-length failed envelope. No `openssl enc`, default cipher or CBC-only
payload encryption is approved. Algorithm/provider/version must be recorded and
qualified on the execution host; host LibreSSL is not interchangeable evidence.

Use pipefail and every producer exit status. Decrypt only to owner-only **tmpfs
staging**, bounded by measured capacity; OpenSSL can write unauthenticated plaintext
before its final failure. No `decrypt | tar`, application import or side effect
until full success, expected format/length/hash checks and safe path validation.
For larger-than-proven tmpfs capacity, stop: encrypted scratch/disk redesign needs
separate qualification. No plaintext production spill to an ordinary host directory.

Recipient private key stays off the VM: Leader workstation
`~/CodeMasteryRecovery/keys/recipient.encrypted.pem`, PKCS8 encrypted using
AES-256-CBC/PBKDF2-HMAC-SHA256, 600,000 iterations, strong generated independent
passphrase and owner-only files/directories. This key-wrap choice is not payload
authentication; wrong/corrupt keys must fail GCM/manifest checks. Workstation
Keychain supplies the passphrase through a private descriptor for authorized
scheduled validation, never argv/log/env. Qualify the actual Keychain/scheduler
binding later without real secrets in test evidence. An encrypted offline key
copy on separate Leader-held media plus separately recoverable passphrase is
required before reliance; neither media nor key availability is asserted here.
Retain old keys until all referencing sets expire. The VM holds only the pinned
public recipient certificate at `/etc/codemastery/backup/recipient.crt`.

**Provenance:** a separate RSA-3072 producer signing key, root-only 0400 at
`/etc/codemastery/backup/producer-signing.key`, signs the exact manifest bytes
using RSA-PSS/SHA256, salt length digest. This grants no runtime application access.
The Leader pins its public-key fingerprint independently in
`~/CodeMasteryRecovery/trust`, together with an off-VM monotonic point/cut ledger.
Authenticate any rotation out of band; no key from an uploaded set is trusted.
The signed manifest binds source/config/image/tool identities, all required
components/dependencies, lengths/hashes, conservative UTC cut, writer-exclusion
evidence, custody references and qualification status. AEAD alone does not prove
producer identity. A valid old signature does not authorize rollback: compare
against the independent ledger and require explicit Leader recovery-point choice.
Source/VM compromise cannot be detected merely by its own signing key; protect
previous off-VM history and stop on suspected compromise for separate security
investigation/risk authority. No residual-risk acceptance is supplied here.

**Transfer/publication/retention:** certificate-verified authenticated HTTPS;
Azure uses Entra tokens, not the fixture's synthetic bearer token. Verify signatures
against the pinned key before trusting manifest filenames; reject duplicate keys,
absolute/traversing/link paths, unknown/missing components, wrong lengths/hashes,
partial/corrupt ciphertext and stale/substituted sets. Complete readback and local
authenticated validation precede completion-marker publication and external-ledger
advance. Interrupted upload, marker/ledger disagreement, full destination, failed
resumption or missing independent copy cannot replace the prior qualified point
or trigger prune. No age-only storage lifecycle rule may delete qualified history.
Pruning requires explicit custodian invocation, no active lock, both destination
coverage and recoverable key/artifact dependencies; keep the prior point on failure.
The local reference model qualifies protocol semantics; actual Azure/OS implementation
must rerun these faults. It is not falsely marked implemented or cloud-tested.

<a id="adr009-authority-and-exact-revised-disposition"></a>

## Authority and exact revised disposition

Original record: [ADR009 §9.1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L537-L568).

On **10 November 2026**, the same Project Leader explicitly delegated **all remaining
compatible technical decisions** in CP-033/034, including runtime conventions,
certificate lifecycle, destinations, authenticated encryption, key recovery,
MinIO completeness and qualification. The Leader authorized disposable local
synthetic qualification and scoped documentation/Issue/Project/commit/push on
the existing PR #233 branch. This expands r1's technical delegation, not financial,
cloud/OS permission, risk-acceptance, production execution or merge authority.

The Leader supplied the **9 November, approximately 22:59 ICT operational Decision
Packet** in the continuation's answer and explicitly attested its affirmative facts
as current within their stated scope. Its old recommendations, missing values,
unexecuted tests and read-only conclusions are not affirmative facts or new
approvals. The new delegation resolves technical choices that packet had reserved.

| CP | Current revision | Disposition | Exact newly resolved scope / remainder |
| --- | --- | --- | --- |
| CP-033 `CT17.F-runtime` | `CT17-F-RUNTIME-2026-11-10-r2` | **DELEGATED_APPROVED** | Attested host/platform/operator facts, §9.2 explicit resource and credit-only financial binding; approved §9.3 custody, locations, TLS lifecycle and capacity/release policies. Actual credit balance/expiry, runtime measurements and Final artifact admission remain execution/acceptance gates |
| CP-034 `CT17.F-recovery` | `CT17-F-RECOVERY-2026-11-10-r2` | **DELEGATED_APPROVED** | §9.4 destination/custody/scheduler design and §9.5 identity-bounded MinIO, CMS, provenance/publication mechanisms; synthetic executed evidence in §9.6. Provisioning, grants, measured operational feasibility and actual F2 product acceptance remain execution gates, not undecided mechanisms |

These r2 revisions extend the exact r1 revisions in §1. They replace only r1's
unapproved technical candidates and the obsolete whole-checkpoint dispositions;
approved r1 objectives, alternatives and predecessor F1/F2 remain intact. No
predecessor contract, production admission or residual-risk disposition is changed.
The corrected Batch 4 register defines CP-033 as **concrete VM/account/budget**
inputs. The Leader subsequently supplied the exact binding below before this r2
revision was published; it is not inferred from technical delegation. CP-034's
new-resource **design** is approved before provisioning under the explicit new
authority. The six ADR008 approvals plus CP-033/034 now total **8/8 technical
approvals**. Neither PR is claimed merged or independently approved.

<a id="adr009-evidence-reconciliation-and-blocker-classification"></a>

## Evidence reconciliation and blocker classification

Original record: [ADR009 §9.2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L569-L617).

**Evidence timing:** the ledger below preserves the r2 publication-time evidence.
Its missing credit balance/expiration statements are superseded for the dated
10 November observation only by [§10.2](runtime-and-storage.md#adr009-dated-leader-resource-and-credit-evidence).
No earlier availability of that evidence is implied.

| Former blocker | Current classification and disposition |
| --- | --- |
| VM/platform/operator facts previously labelled historical solely by date | **(2) `LEADER_CONFIRMED`**: `vm-codemastery`, reported IP `20.205.56.236`; Ubuntu 24.04 LTS, linux/amd64, 2 vCPU, 8 GiB; Docker 29.9.2, Compose 5.6.1; `azureuser`, existing `sudo docker`, SSH restricted to operator. These are attested facts, not independently inspected grants or cloud allocation |
| TLS/filesystem/source facts in report and deployment record | **(2) `LEADER_CONFIRMED`** within exact scope: `/etc/codemastery` root 0700; TLS directory UID101/0700, `privkey.pem` UID101/0400, `fullchain.pem` root/0644; read-only directory mount. Existing acme.sh TLS-ALPN-01 certificate is for the **old Azure hostname**, expiry 28 January 2027; renewal was not configured. This positively identifies a renewal gap, not a valid certificate for `codemastery.app` |
| Topology/paths, existing release integrity and historical admission | **(2)/(3)** report attestation plus existing source/local verification in §§2–3. All five OCI identities and archive checksum retained. Preview admission stays preview-only; HC-U21 and Final security admission stay unresolved. Source topology is not observed running topology |
| Env/checkout/renewal/resource policy; destination, key and mechanism choices | **(1) delegated technical decisions**, selected/approved in §§9.3–9.5; no repeated Leader choice required |
| Complete MinIO, CMS/keys, corruption/provenance and publication semantics | **(4) mandatory mechanism-level qualification**, executed with the bounded results in §9.6. No claim that every Q01–Q09 case passed |
| Exact served certificate, deployed identities/config/grants, current disk/free space, numeric capacity, actual Final artifacts, scheduler/cloud integration, full F2/QA and measured 24h/48h capability | **(3)/(5) `MISSING_EVIDENCE`**, runtime/implementation/acceptance gates. Failed earlier SSH/HTTPS probes mean inspection unavailable, not incorrect runtime. No repeat probe or replacement VM is required for this decision |
| Subscription/resource group/full VM ID and funding/cost authority | **(2)/(6) resolved by the Leader's supplemental answer below**, with an explicit credit-only/no-new-paid-resource boundary. Credit balance/expiration remain **(3)/(5) `MISSING_EVIDENCE`** before operational reliance; no full $100 balance is inferred |
| New Blob resources/managed identity/RBAC, independent-device provisioning, production backup/restore, actual data loss/security risk, exposure/deployment and merge | **(5)/(6)** separate explicit execution/financial/access/risk gates. No resource, permission, successful deployment or accepted loss is fabricated |

**Supplemental current `LEADER_CONFIRMED` resource/financial binding:**

```text
/subscriptions/72a2b9e9-4347-4912-8c1e-7e927f79ef61/resourceGroups/rg-codemastery/providers/Microsoft.Compute/virtualMachines/vm-codemastery
```

The Leader explicitly selects that existing VM for Final. Funding is **Azure for
Students, $100 promotional-credit entitlement**; reported November 2026 actual
cost **$10.12**, forecast **$31.43**, Cost Analysis resource group
**rg-codemastery**; Azure Budget **not configured**. These are Leader-confirmed
observations, not independently queried Azure billing or verified future funding.
**Remaining promotional-credit balance and expiration are `MISSING_EVIDENCE`.**
No amount remaining is calculated from actual cost or the $100 entitlement.

The explicit financial boundary is **existing granted credit only**: no cost beyond
credit, paid-subscription conversion or new billable provisioning is authorized.
Select fail-closed operational admission: verify balance/expiration and projected
existing-VM/backup costs through Final before execution; if unavailable or
insufficient, stop and retain the independent recovery copy, without switching to
paid operation or replacing the VM. This completes the account/financial **policy
binding**, not proof the VM is funded through Final. An actual Azure Budget/alert
may be configured only with separately authorized account access; a budget is not
assumed to stop spending. New storage design still needs specific cost/resource
permission even if a quote might fit unused credit.

The Leader-decision register's LD-05 is reconciled at clause level by this table;
its earlier blanket “Leader decision” wording does not negate current delegation.
No external handoff/register is edited. Host disk characteristics, SKU and region
remain missing where the supplied report says missing. The primary storage region
selected below is a **new design choice**, not a claim about the VM's region.

<a id="adr015-authority-provenance-and-scope"></a>

## Release pipeline authority and scope

Original record: [ADR015 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L3-L32).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 23 November 2026
(Asia/Ho_Chi_Minh). The Project Leader and repository Owner @chi-thanh-nguyen gave
the explicit instruction **“CodeMastery — Phase 4: Full Release Pipeline
Implementation with Delegated Technical Decisions”**. It authorizes the full Phase 4
implementation (workflow, scripts, tests, documentation), small cross-Issue
dependencies, bounded repository additions for Phase 4, and delegates the selection
of every Phase 4 technical decision that is missing or unclear, including
vulnerability scanning, SBOM, build provenance, artifact integrity, signing or
attestation, admission verification, artifact storage and retention, and the
package format. It asks that each choice be recorded with its alternatives.

Claude Code (Anthropic) made every selection below **under that delegation**. The
Leader did not review any individual selection. The instruction expressly reserves,
and this record does not claim: acceptance of any residual vulnerability; security
admission of any actual artifact; production secrets; Azure resources or spending;
any operation on the existing VM; changes to rulesets or protections; approving or
merging the pull request; and any statement that an independent review happened.

These revisions are acted on in branch `feature/phase4-release-pipeline`
([PR #267](https://github.com/chi-thanh-nguyen/codemastery/pull/267)). They become
effective on `main` only through that PR's compliant integration. Technical
approval is not implementation completeness, review, integration, qualification of
a real candidate, admission, publication or deployment; §9 keeps them apart.

Known AI use: Claude Code (Anthropic) analysed the repository, selected the design,
wrote the implementation, tests and this record. No AI service is added to the
application or to the release pipeline.

<a id="adr015-baseline-and-consumed-contracts"></a>

## Baseline and consumed contracts

Original record: [ADR015 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L33-L52).

Starting `main`: `257a9152e16c8ba4fae467242ccad964e1d899b4`, re-read on
22–23 November 2026 (four workflows; `main-quality-gates` requires ten contexts:
the eight CI jobs, `E2E` and `CodeQL`; repository public). The pipeline consumes,
without changing them:

| Contract | What the pipeline must preserve |
| --- | --- |
| F3 release tagging and admission ([deployment](release-and-deployment.md#release-admission)) | Candidate → qualification → security admission → release promotion; release names only for admitted image IDs |
| CT17 B1 / P8 ([deployment](release-and-deployment.md#p8--release-transfer-persistence-and-restart-behavior)) | linux/amd64 only; build off the VM; transfer channel and custody remain P8 inputs |
| ADR009 §3, §9.3 | Off-host build, no on-VM downloads, immutable checkout of the full source SHA, P9 update preconditions, `https://codemastery.app` origin (L2) |
| `infrastructure/vm/deploy.sh` and the VM override | `--archive`/`--archive-sha256`, `--expect-image` for every service (containerd OCI manifest digest or graph-driver config digest), `codemastery.invalid/*:release` names, `guard_update()` |
| DP01 F1 ([deployment](release-and-deployment.md#minio-client-source-and-distribution-obligations)) | The modified AGPL `mc` travels with its exact Corresponding Source |
| ADR003 amendment | Byte-clean single-layer PostgreSQL image |

`deploy.sh`, the Compose files, every Dockerfile and every existing CI job, check
name and assertion are unchanged. One existing test script gains an optional input
(§4 D5).

<a id="adr015-problem"></a>

## Problem

Original record: [ADR015 §3 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L53-L61).

No pipeline produced release artifacts. The one recorded package
(`061102e3`, [ADR009 §2.3](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#23-exact-local-historical-release-identities))
was built by hand on a workstation; its admission named build-host image IDs that
`deploy.sh` cannot use, its integrity rested on a local `SHA256SUMS`, and nothing
tied archive, admission and source together verifiably. F6 left signing and
provenance `PENDING_LEADER_APPROVAL`.

<a id="release-admission"></a>

## Release pipeline decisions

Original record: [ADR015 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L62-L374).

<a id="adr015-d1--one-workflow-two-manual-stages-and-a-pull-request-rehearsal"></a>

### D1 — One workflow, two manual stages, and a pull-request rehearsal

`.github/workflows/release.yml`, workflow **Release**:

- `stage=candidate` (dispatch from `main`): build, qualify, scan, package, attest,
  store as a draft release.
- `stage=promote` (dispatch from `main`): verify a committed admission record and the
  candidate's attestation, promote, verify, attest, store as a draft release.
- `pull_request` (path-filtered to release inputs): the same scripts, unprivileged,
  with a synthetic `REHEARSAL-` admission; no attestation, upload or release.

Rejected: a tag-push trigger (tags are unprotected and can point at unmerged
commits); automatic promotion (admission is a Leader act); separate jobs passing
the archive through workflow artifacts (they are downloadable by any signed-in user
of a public repository, see D9). Each stage is one job, so no artifact leaves the
runner except through D9. Dispatched stages run one at a time and a running stage is
never cancelled; GitHub keeps one pending dispatch, which a newer dispatch replaces.

<a id="adr015-d2--a-valid-source-revision"></a>

### D2 — A valid source revision

*Amended by [A2](#adr015-amendment-a2--latest-authenticated-ci-evaluation-24-november-2026)
on 24 November 2026. The rule it replaces (every run of a required check must have
succeeded) is quoted in A2.2; the rest of D2 is unchanged.*

A full 40-character SHA that is an ancestor of `origin/main` (default: the dispatched
`main` commit) for which the **latest valid evaluation** of **every** required status
check of the live `main` rules (`GET /repos/{owner}/{repo}/rules/branches/main`) has
completed and succeeded, with its provenance authenticated against GitHub's own records
and the evidence recorded in the candidate manifest (A2.4–A2.6). The list is read at
run time, never hard-coded, so later ruleset changes apply automatically; a required
check that names no app, or whose app this pipeline cannot authenticate, refuses the
revision until D2 is extended.

- A check of **GitHub Actions** (app 15368) counts only through GitHub's job record:
  the newest attempt of the newest trusted run (push or `workflow_dispatch` on `main`,
  in this repository, of a workflow file of the revision other than `release.yml`) of
  the single workflow that has a job of that name decides, and the revision's check run
  with that job's ID must match it. Any workflow with `checks: write` can create check runs under this app's
  identity; such a run, without a matching job, is ignored and recorded, never evidence.
- A check of a **GitHub-operated app** whose check runs no workflow, user or other app
  can create (code scanning, app 57789) counts through its newest check run.
- An earlier failure no longer refuses the revision once a newer valid evaluation
  passed; a newer evaluation that failed, was cancelled or skipped, or has not finished
  always refuses it, whatever passed before. Results of different attempts or runs are
  never combined. Superseded results stay in the evidence.

GitHub reports the `CodeQL` code-scanning check (app 57789) only on pull requests; on
`main` pushes only the `Analyze (…)` jobs appear (observed on `257a915`). So a context
of such an app with **no run of that app at all** on the revision may be satisfied on
the head of the single merged pull request of this repository whose merge commit is the
revision, where the ruleset enforced it at merge time, **provided the head's tree
equals the revision's tree** (squash-only merges of up-to-date branches make them equal;
observed for PRs #252, #260 and #261); a failed or pending run of that app on the
revision is never overridden, without such a pull request there is no fallback, and a
GitHub Actions check never falls back (a pull-request run tests a merge commit, not the
revision). Checked read-only against the live API on 23 November 2026 under the earlier
rule: all ten contexts pass for `257a915` (nine on the revision, `CodeQL` on PR #260's
head `cd9d43d`); for `84d10a3` under A2 see A2.9. The workflow itself always runs from
`main`. Release tooling comes from the dispatched `main` checkout; images, `deploy.sh`,
Compose files and the qualification suites come from a worktree of the source revision,
as the VM's immutable checkout will.

<a id="adr015-d3--provenance-and-signing-resolves-the-f6-technical-selection"></a>

### D3 — Provenance and signing (resolves the F6 technical selection)

**GitHub artifact attestations** (`actions/attest-build-provenance`, pinned by commit
to v4.2.2): one SLSA build-provenance attestation per package whose subjects are
**every file in the package's `SHA256SUMS`**. The repository is public, so the
attestation is signed with a short-lived Sigstore certificate bound to the
workflow's GitHub OIDC identity (`release.yml` at `refs/heads/main`) and logged in
the public-good Rekor transparency log; GitHub stores it with the repository. The
Sigstore bundle is shipped beside each package (`*.sigstore.json`) for offline
verification.

Verification policy (promotion and D12): the certificate identity must equal
`https://github.com/<repo>/.github/workflows/release.yml@refs/heads/main` exactly
(`--cert-identity`, rather than the `--signer-workflow` pattern), the source ref must
be `refs/heads/main`, the source digest must equal the `tooling.sha` the attested
manifest records, and self-hosted runners are refused. Exercised with `gh` 2.102.0
against a real public attestation (online, and offline with `--bundle` and
`--custom-trusted-root`): a different ref or source digest is refused.

| Option | Assessment |
| --- | --- |
| **GitHub artifact attestations (selected)** | Keyless: no signing secret to create, store or rotate; identity is the protected workflow on `main`; verifiable with `gh attestation verify` online or offline (`--bundle`, `--custom-trusted-root`); works on public repositories on every plan; covers files, so it fits an offline archive |
| cosign with a managed key | A new long-lived secret and custody problem; nothing gained for this consumer |
| cosign keyless on registry images | Needs a registry push (D9 rejects it) and verifies images, not the offline archive `deploy.sh` consumes |
| BuildKit provenance inside images | Unsigned, so not authenticity evidence; kept only because `docker build` adds it and `deploy.sh` already accepts it |

Not selected: changing `deploy.sh` to require attestations. The VM may have no route
to GitHub or Sigstore, and `deploy.sh` already refuses any archive whose SHA-256 or
image identities differ from the operator's inputs. Those inputs come from the
attested `release.json`, which the operator verifies **before transfer** with
`infrastructure/release/verify-release.sh` (D12). Byte-for-byte reproducibility is
**not** claimed; identity comes from the attested archive (D4).

<a id="adr015-d4--candidate-artifacts"></a>

### D4 — Candidate artifacts

The five images the VM override requires, built for linux/amd64 on a GitHub-hosted
`ubuntu-24.04` runner with the **containerd image store** (so OCI identities are
native) from the source revision's own Dockerfiles and digest pins, under
`codemastery-candidate/<service>:<12-hex>`:

| Service | Source | Notes |
| --- | --- | --- |
| postgres | `infrastructure/postgres` | ADR003 byte-clean image |
| minio | `infrastructure/vm/Dockerfile.minio-server` | **Selected server artifact**: the minimal server copied from the digest-pinned Chainguard build. It is the only server build the repository defines, carries no `mc` (the full Chainguard image ships `mc` with the F1 findings), is natively qualified in CI, and is the server of the 4 November preview admission. Production admission remains the Leader's |
| minio-init | `infrastructure/minio` | The project-built `mc`; its Corresponding Source (`mc-source-archive` target) must equal the suite's `INIT_MC_SOURCE_SHA256` **and** the hash named by the image's own `/usr/share/doc/mc/SOURCE` |
| backend | `backend` | |
| frontend | `frontend`, target `release` | `PUBLIC_ORIGIN` = workflow input, default `https://codemastery.app` (ADR009 L2); recorded in the manifest and bound by the admission |

No base image is rebuilt differently from CI, nothing is pulled at deployment time,
and no development image (local frontend target, Golithus server) can enter: the
archive holds exactly these five references, which `deploy.sh` enforces.

<a id="adr015-d5--qualification-of-the-exact-candidates"></a>

### D5 — Qualification of the exact candidates

After saving the archive, the job deletes the candidate images and reloads them from
it, checks that each loaded image ID equals the archive identity, and runs, on those
exact bytes:

| ID | Check |
| --- | --- |
| Q01 | The source revision's `test-minio-init.sh` with the exact initializer against the exact minimal server |
| Q02 | `test-java-truststore.sh` on the exact backend |
| Q03 | `test-runtime-real-backend-privileges.sh` with the exact backend (Flyway as migrator, privilege matrix, Auth and consumers, upgrade path) |
| Q04 | `test-postgres-image-layer-equivalence.sh` on the exact PostgreSQL image via a new optional `POSTGRES_FLAT_IMAGE` input (unset: unchanged behavior, so the required CI step is unaffected) |
| Q05 | Frontend UID 101, root-owned read-only Nginx configuration, ingress and healthcheck rendered for the input origin; no setuid/setgid file in backend, frontend or MinIO server |
| Smoke | `deploy.sh` `preflight`, three refused `load`s (wrong SHA-256, swapped identities, a missing identity), a real `load` and `provision` (PostgreSQL, MinIO, initializer under the release model), then three refusals by `guard_update()` over the created state |

The smoke needs release names. In the candidate stage it uses a release-named copy
that exists only inside the disposable runner and is deleted there: a
**pre-admission compatibility rehearsal, not a promotion**. Nothing with a release
name leaves the runner, so F3's rule that only admitted images are published under
release names holds. The smoke refuses to run anywhere but a fresh GitHub-hosted
runner. `deploy.sh deploy` is not run: the release frontend's healthcheck requires a
publicly trusted certificate for the origin. Q03 covers the exact backend instead.

Source qualification (the ten required checks, D2) is recorded in the manifest
next to these artifact checks; the Docker build skips tests, so it is not a
substitute for them.

<a id="adr015-d6--vulnerability-scanning-and-sbom"></a>

### D6 — Vulnerability scanning and SBOM

Trivy **0.76.2**, the official image pinned by index digest, scanning a single-image
`docker save --platform linux/amd64` archive of each exact image, `--scanners vuln`,
in default and `--detection-priority comprehensive` modes, nothing ignored; one
vulnerability database per stage, its timestamps recorded. Trivy also writes an
**SPDX JSON SBOM** per image. Trivy was already the project's review scanner, so no
new tool family is added; govulncheck, used in earlier manual reviews, needs a Go
toolchain per binary and is not included (Trivy reads Go module versions).

The pipeline **records** findings and never judges them: no severity threshold
passes or fails a candidate, because accepting risk is reserved to the Leader.
Instead every finding must be explicitly accepted in the admission record (D7), and
promotion rescans with a fresh database and **fails on any finding the admission does
not cover**, whatever its severity. A rescan row is covered only when its
`{service, id, package}` is accepted **and** the admitted candidate reported the same
row (same installed version) at the same or a higher severity: a new advisory, a newly
matched installed version, or a severity raised since the candidate scan (including any
reclassification of `UNKNOWN`) makes the candidate unpromotable: an admission accepts
exactly its candidate's findings, so the remedy is **a new candidate and a new admission
for it**. Each manifest also records the scan coverage per image (detected operating
system, end-of-support flag, scanned targets), because an operating system the scanner
does not detect yields fewer findings without failing the scan; the job summary shows it
to the Leader. Promotion **refuses a rescan that covers less** than the candidate scan:
the candidate's operating system no longer (or differently) detected, newly reported as
end of support, or any candidate target not scanned. Targets are compared by content
(the OS result by its type, package results by their path in the image), not by the
scanned archive's name.

<a id="adr015-d7--the-admission-record"></a>

### D7 — The admission record

> **Superseded by [Amendment A1](#adr015-amendment-a1--authenticated-admission-without-a-pull-request-per-candidate-23-november-2026)
> (23 November 2026).** Kept as the historical decision; no admission was ever made under it.

A Leader decision committed through the protected review path at
`docs/decisions/release-admissions/<record_id>.json` (covered by the existing
`/docs/decisions/` CODEOWNERS rule). `decided_by` is only text that anyone with write
access can type, so the promote job also requires **GitHub's merge record**: the
commit that last changed the record on `main` must be the squash merge of a pull
request into `main` that changed **only that record**, whose head held the same blob,
and that the `decided_by` account **merged** (`merged_by`), an authenticated act on
exactly that content. Under the current rules only repository administrators can merge
into `main`, so this also holds if those rules later loosen. Schema `codemastery.release-admission/v1`, no
unknown fields:

| Field | Rule |
| --- | --- |
| `record_id` | `^[A-Z0-9][A-Z0-9-]{7,79}$`, equal to the file name; `REHEARSAL-` is refused outside rehearsals |
| `decision` | Only `ADMITTED` permits promotion (`PENDING`, `REJECTED` and anything else are refused) |
| `decided_by`, `decided_on`, `scope` | A code owner of `/docs/decisions/`; ISO date; non-empty scope statement |
| `source_revision`, `public_origin` | Equal to the candidate's |
| `candidate` | Exactly `release_tag` (the candidate draft), `manifest_sha256` (of `release-candidate.json`) and `archive_sha256` |
| `images` | Exactly the five services, each with its `containerd` and `graphdriver` identity, equal to the candidate's |
| `accepted_findings` | `{service, id, package}` entries, each once; exactly the candidate's findings (none missing, none the candidate did not report) |
| `release.version` | `v<major>.<minor>.<patch>[-pre]`, the release tag |
| `not_granted` | Must include `deployment`, `public-exposure` and `existing-vm-update` |

The promote job reads it only from the checked-out `main`, requires it to be tracked
and unmodified, verifies the merge record above (`release.py admission-provenance`), and
records the commit, pull request and merger in `release.json`. `release.py admission-template` prints a
`PENDING` template from a candidate manifest. Rejected: a GitHub Environment
approval (an environment that does not exist is created unprotected, so a typo fails
open; the approval is a click, not a durable record of exact identities; it needs a
settings change); a workflow input (self-declared); a key-signed file (key custody).

<a id="adr015-d8--promotion"></a>

### D8 — Promotion

(Admission steps amended by A1: the admission is made, attested and verified inside the
promote run; there is no merge-record check.)

Download the one workflow-created candidate draft named by the record; verify
`SHA256SUMS` and the manifest's file map; verify the candidate manifest, archive and
`mc` source attestations (online and with the shipped bundle; D3 policy); verify the
admission and its merge record (D7);
run `deploy.sh`'s own `verify_archive` on the candidate archive for both stores;
`docker load`, check every identity, `docker tag` to `codemastery.invalid/*:release`,
check the identity is unchanged, `docker save --platform linux/amd64`; recompute all
ten identities from the release archive and require equality with the admission;
`verify_archive` again for both stores; rescan (D6); run the stack smoke (D5) on the
release archive itself; write `release.json`; attest; store as a draft.

<a id="adr015-d9--storage-retention-and-publication"></a>

### D9 — Storage, retention and publication

Both packages are stored as **draft GitHub releases**, visible only to users with
write access. Candidate drafts are tagged `candidate-<12-hex>-<run>-<attempt>`;
release drafts `v<version>`. The workflow refuses an existing tag or release of the
same name, reads every uploaded asset back (name, size, GitHub SHA-256 digest), and
deletes nothing except its own partial draft after a failed creation. A rerun builds
a new candidate under a new name; it can never replace one. Drafts do not expire, so
earlier packages remain available for recovery. The pipeline never publishes a
release, creates a git tag, pushes an image or uploads a workflow artifact.

| Option | Assessment |
| --- | --- |
| **Draft releases (selected)** | Not public; no storage charge or expiry; up to 2 GiB per asset |
| Workflow artifacts | Downloadable by any signed-in user of a public repository; 90-day maximum retention |
| GHCR | Public by default for public repositories or quota-limited when private; images rather than the offline archive; package-visibility settings outside this task |

A draft's assets can be changed by anyone with write access; the attestation detects
any change, and verification fails closed. **Publication** (un-drafting, creating the
tag, making binaries public) is a Leader act and needs, first, the open F1/F5
licensing determination: a public archive conveys the AGPL `mc` (whose Corresponding
Source is bundled) and the AGPL MinIO server. Enabling GitHub immutable releases
before any publication is recommended (a repository setting, reserved to the Leader).

Attestations are public: Rekor and GitHub record subject digests, file names,
repository, workflow, commit and run. No secret, credential, configuration value,
database content or raw test log is in any package; scanner reports are package
inventories and advisory rows only.

<a id="adr015-d10--package-format"></a>

### D10 — Package format

Candidate draft: `codemastery-candidate-<12-hex>-linux-amd64.tar`, `mc-source.tar.gz`,
per service `<s>.trivy.json`, `<s>.trivy-comprehensive.json`, `<s>.spdx.json`;
`findings.json`, `qualification.json`, `migrations.json`, `release-candidate.json`,
`SHA256SUMS`; plus `release-candidate.sigstore.json`.

Release draft: `codemastery-release-<version>-linux-amd64.tar`, `mc-source.tar.gz`,
`expected-images.containerd.txt`, `expected-images.graphdriver.txt` (ready
`--expect-image` values), `<s>.spdx.json`, `<s>.trivy-rescan.json`,
`<s>.trivy-rescan-comprehensive.json`, `rescan-findings.json`, `admission.json`,
`release-candidate.json`, `release.json`, `SHA256SUMS`; plus `release.sigstore.json`.

Each manifest lists the SHA-256 of every other package file, so verifying the
manifest's attestation authenticates the whole package. `release.json` carries
version, source revision and tree, admission (record, decider, scope, file hash,
commit), candidate chain, both identities per image, archive hash and size, scanner
versions and database dates, verification summary, compatibility data (D11) and
status lines that keep candidate, admission, promotion, publication and deployment
apart.

<a id="adr015-d11--compatibility-data-for-a-future-vm-update-phase-5-handoff"></a>

### D11 — Compatibility data for a future VM update (Phase 5 handoff)

The manifests record the SHA-256 of `deploy.sh`, the base Compose file and the VM
override at the source revision (the operator must use that checkout), the Flyway
migration inventory (version, file, SHA-256), and the `update_requirements`: the four
`deploy.sh` P9 attestations an existing host needs and what the release does **not**
verify (the target's deployed revision, identities, volumes and Flyway history; a
recovery point; capacity, TLS, packet filtering, custody). An optional
`compatibility_baseline` input names a revision a target may already hold; the
candidate **fails** if any of its migrations is missing or modified, or a new one is
not newer, because Flyway validation would stop the update on the VM. The baseline
is declared, not observed: no VM state is inferred. Release qualification is never
update or deployment authority.

<a id="adr015-d12--operator-verification"></a>

### D12 — Operator verification

(Amended by A1: the admission-on-`main` check is replaced by the admission seal check
offline and GitHub's run and approval records online; see A1.6.)

`infrastructure/release/verify-release.sh PACKAGE [--source CHECKOUT] [--store …]
[--trusted-root FILE]` (bash 3.2-compatible, no Docker) checks the package files,
the consistency of release, admission and candidate records, the attestation of
`release.json`, the archive, `mc-source.tar.gz` and `admission.json` (online, or
offline against a previously fetched Sigstore trusted root; D3 policy), that
`release.json` records the decider's merge of the admission, that the package is the
release the operator names (`--version`, required), online that the admission record
is still on `main` unchanged, and with `--source` the
`deploy.sh`/Compose hashes and the source revision's `deploy.sh` archive verifier (run
through the verifier's own `release.sh`, so a source revision older than
`infrastructure/release/` works). The repository, the trust anchor, is fixed in the
script. It prints the
`deploy.sh` archive, identity and revision arguments. It grants nothing.

<a id="adr015-d13--cost-and-checks"></a>

### D13 — Cost and checks

The rehearsal runs only when release inputs change and is not a required check; no
required check name, ruleset or existing job changes. The attest action is pinned by
commit; `actions/checkout@v7` follows the existing workflows' tag convention.

<a id="adr015-threats-addressed"></a>

## Threats addressed

Original record: [ADR015 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L375-L390).

| Threat | Control |
| --- | --- |
| Artifact substitution (archive, image, SBOM, report) | Every package file is an attestation subject; manifests hash every file; `deploy.sh` verifies the archive SHA-256 and all identities |
| Mutable tags or self-declared inputs | Identities are digests recomputed from archive bytes; the source revision must be on `main` whose required checks' latest authenticated evaluation passed (D2, A2). Historical D7 required a reviewed admission file on `main`; [A1](#adr015-amendment-a1--authenticated-admission-without-a-pull-request-per-candidate-23-november-2026) replaces that admission condition with authenticated dispatch, protected-environment approval and sealed admission evidence. |
| Forged or cherry-picked check runs | GitHub Actions checks count only through GitHub's job record of a trusted run, the newest attempt decides, all runs are re-read for changes; other apps only if GitHub-operated; untrusted runs are recorded, never evidence (A2) |
| Promotion before admission | Historical D7 required an `ADMITTED`, committed, code-owner record matching the attested candidate exactly. A1 replaces the committed-record gate with verification of the sealed admission, authenticated run and environment approval; exact candidate identity remains required (A1.4–A1.6). |
| Forged admission authority | Historical D7 required `decided_by` to equal the merger of a record-only pull request (GitHub's `merged_by`). A1 replaces that merger check with authentication of the dispatching authority and its protected-environment approval against the pinned account identity (A1.4–A1.6). |
| Security gate bypass | Exactly the candidate's findings must be accepted; promotion rescans and fails on any row not admitted at that installed version and severity, and on any loss of scan coverage |
| Token exposure to build or test code | Checkouts do not persist the token; `GH_TOKEN` is set only on the steps that call the API; Docker builds receive no runner environment |
| Rerun or tag replacement | Unique candidate names, refusal of existing tags/releases, asset read-back, attestations |
| Rehearsal leakage into a real release | Rehearsal records need `REHEARSAL-` and `rehearsal: true`; real promotion refuses both and any rehearsal candidate; rehearsals have read-only tokens |
| Secrets exposure | No secret is used; smoke credentials are generated and discarded; no logs, traces or env files are packaged |
| Persistent state | The smoke refuses any host but a fresh GitHub-hosted runner; `guard_update()` refusals are tested; nothing contacts a VM |

<a id="adr015-residual-risks-not-accepted-by-the-leader"></a>

## Residual risks (not accepted by the Leader)

Original record: [ADR015 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L391-L424).

1. Trust in GitHub Actions, the GitHub OIDC issuer, Sigstore and the runner image;
   a compromise of `main` or of the workflow could produce valid attestations.
2. The admission's authenticity rests on GitHub's account authentication and merge
   record and on protected `main`; the `main-merge-authority` bypass and the
   sole-Leader CODEOWNER paths are governance facts this pipeline cannot change.
   Until A2 the required-check evaluation trusted check runs from the required app
   (any workflow with `checks: write` can create such runs on any commit, as it can
   for the ruleset itself), so a forged success could stand in for a context with no
   run at all. A2 binds GitHub Actions checks to GitHub's job records instead; what
   remains is listed in A2.8.
3. Scanner false negatives and database lag; the rescan narrows, not closes, the
   window between admission and promotion.
4. Images are not reproducible; a rebuilt candidate is a new artifact needing new
   admission.
5. `deploy.sh deploy`, public TLS and anything on the real VM are not exercised.
6. Draft assets are mutable by writers (detected, not prevented).
7. Licensing of any public conveyance (F1/F5) is undetermined.
8. The candidate and promote jobs hold `id-token: write` for their whole run; the
   host steps that run there are the tooling from `main` and the source revision's
   suites (both protected code), while third-party build code runs inside Docker
   builds without the runner environment. A separate signing job (attesting digests
   passed as job outputs) was considered and not adopted: it would sign whatever
   digests the building job reports, so a compromised building job would still obtain
   valid attestations; malicious code on `main` is residual risk 1.
9. Writers can cancel a running stage through a pull request whose own `release.yml`
   uses the same concurrency group with cancellation, leave a partial draft when a
   stage is cancelled or times out (it blocks that name until removed), re-run an old
   `release.yml` run (old tooling, still signed as `main`), or publish a draft
   (making the binaries public before the F1/F5 determination). All fail closed or are
   visible in the repository; enabling immutable releases and keeping write access
   narrow are the mitigations, both Leader decisions.

<a id="adr015-supersession-and-amendments"></a>

## Supersession and amendments

Original record: [ADR015 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L425-L455).

- **Focused review, 23 November 2026 (same session, not independent):** D2 tree
  binding and refusal of any unsuccessful run, D3 exact signer identity and source
  digest, D6 row-and-severity-bound rescan and scan coverage, D7 merge-record
  verification and exact acceptance set, D12 verifier fixes (own `release.sh`, fixed
  repository, required `--version`, admission still on `main`), fail-closed draft
  probes, and token hardening. Same delegation and authority; recorded in
  [testing.md](../testing.md#focused-review-remediation--23-november-2026).
- **Independent review remediation, 23 November 2026 (separate session):** D2 also
  refuses any unfinished run of a required context; D6 names the remedy for an
  uncovered promotion-time finding (a new candidate, then a new admission) and adds the
  scan-coverage gate. Same delegation and authority; recorded in
  [testing.md](../testing.md#independent-review-remediation--23-november-2026).

- **Amendment A1, 23 November 2026:** PR-free authenticated admission (protected
  environment approval of a Leader dispatch) replaces D7 and the admission parts of D8,
  D10 and D12; see §10.
- **Amendment A2, 24 November 2026:** the latest authenticated CI evaluation of the
  source revision replaces D2's rule that every run of a required check must have
  succeeded; see §11. Remediated after an independent review the same day (A2.11).
- **F3:** implemented as a pipeline; the procedure is unchanged.
- **F6:** the technical selection of signing/attestation and trust policy for project
  release packages is made by D3 and D12 under this delegation; the decision that
  `deploy.sh` need not refuse unsigned input is D3's. No residual risk is accepted.
- **Release recipe** ([Release build outside the VM](../release.md#build-and-qualify-a-candidate)):
  remains as a historical manual procedure; the pipeline is the supported path.
- **Not changed:** P8 transfer channel and custody, CT17/ADR009 runtime and recovery
  policies, `deploy.sh`, DP01 open decisions (F1, F4, F5, F10, F11 dispositions,
  budgets, collation), and every Issue's scope. DP01, DP03 and Phase 5 remain open.

<a id="adr015-verification"></a>

## Release pipeline verification

Original record: [ADR015 §8 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L456-L459).

Recorded in [testing.md](../testing.md#phase-4-release-pipeline-verification--23-november-2026).

<a id="adr015-remaining-gates"></a>

## Release pipeline remaining gates

Original record: [ADR015 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L460-L469).

| Gate | Owner |
| --- | --- |
| Independent review, CODEOWNER approval, required checks on the exact head, protected integration of PR #267 | Reviewers and the Leader |
| A dispatched candidate from a `main` revision (requires this PR on `main`) | Leader or maintainer |
| Security admission of that candidate's exact identities and every finding | Leader |
| Licensing determination before any public conveyance; optional immutable releases | Leader |
| Transfer to the VM, custody, recovery point, update authorization, deployment (Phase 5, P8, P9) | Leader under separate authorization |

<a id="adr015-amendment-a1--authenticated-admission-without-a-pull-request-per-candidate-23-november-2026"></a>

## Amendment A1 — Authenticated admission without a pull request per candidate (23 November 2026)

Original record: [ADR015 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L470-L657).

<a id="adr015-a11-authority-and-status"></a>

### A1.1 Authority and status

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 23 November 2026
(Asia/Ho_Chi_Minh). The Project Leader and repository Owner @chi-thanh-nguyen gave the
explicit instruction **“CodeMastery — Redesign Security Admission, Rewrite PR #269, and
Complete Pending Admission & Release Promotion”**. It delegates the selection of the
technical admission architecture and its implementation, asks for an authenticated
GitHub-native Leader admission that needs no new pull request per candidate, and keeps
every other D1–D13 guarantee. Claude Code (Anthropic) compared the options and made the
selection below under that delegation; the Leader did not review the individual
selection. The instruction reserves, and A1 does not claim: approving or merging the
pull request; changes to rulesets, branch protection or CODEOWNERS; acceptance of any
vulnerability beyond the Leader's own admission act; publication; VM deployment; and
production secrets.

A1 is acted on in [PR #269](https://github.com/chi-thanh-nguyen/codemastery/pull/269)
(branch `docs/release-admission-1d0658a7`, rebuilt from `main` `b84de03`). It becomes
effective on `main` only through that PR's integration. A1 replaces D7 and the
admission parts of D8, D10 and D12; every other decision is unchanged. The history in
§1–§9 and in A1.2 is kept as it happened.

<a id="adr015-a12-why-the-pull-request-admission-is-replaced"></a>

### A1.2 Why the pull-request admission is replaced

Under D7 every candidate needed a JSON record committed under
`docs/decisions/release-admissions/` by a pull request that changed only the record
and that its `decided_by` merged. For the first real candidate
(`candidate-1d0658a7215c-45091629955-1`, run
[45091629955](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/45091629955),
source `1d0658a7215c2a3d3fed569738d522137989b666`, manifest SHA-256 `25802cda…4a63`,
archive SHA-256 `0b3bfef2…f44f0`), an earlier session verified the package, ten
identities, attestations, Q00–Q05, the 37 findings, and prepared
`CM-REL-ADMISSION-2026-11-23-1D0658A7.json`. The existing validator accepted it and 20
deliberate mutations were refused. It was committed to the branch of PR #269 and never
merged, so under D7 it never became an admission. The recurring cycle (record →
commit → pull request → review → merge → dispatch) costs a governance pull request
per candidate and mixes the security decision with repository change control. That
prepared record is not an admission and is not carried into `main`; A1 removes the
tracked record and the merge-record check from the active release path.

<a id="adr015-a13-options-compared"></a>

### A1.3 Options compared

| Option | Assessment |
| --- | --- |
| A. `workflow_dispatch` by the Leader only | No configuration. GitHub sets the actor; a pinned login and account ID, `run_attempt == 1` and agreement of the runner environment, event payload and run record identify who started the run. Limits: anyone who can make the Leader's account start a run (for example a writer's branch workflow, triggered by a Leader review, dispatching `release.yml` with `GITHUB_TOKEN`, which GitHub allows for `workflow_dispatch`) produces a run whose actor attribution GitHub's documentation does not state; a dispatch is a form, not an interactive confirmation of the verified candidate |
| B. Protected environment with a required reviewer only | Approval is an interactive act by an authenticated reviewer that neither `GITHUB_TOKEN` nor another writer can perform; GitHub keeps the review (`GET …/actions/runs/{id}/approvals`); a re-run needs a new approval. Limits: needs an environment (repository setting); an environment that does not exist is created **unprotected** when a job names it, so a typo or deletion fails open unless the workflow checks the rules; administrators may bypass unless disabled; anyone with write access can request an approval |
| C. A + B in one run (**selected**) | The Leader dispatches the request naming the exact manifest digest; a no-approval job verifies the dispatcher and shows the verified candidate; the Leader approves the pending environment deployment; the promote job reads the environment rules and the approval back and fails closed. Security decision (dispatch + approval) and promotion stay distinct steps of one run, so the decision cannot drift to another run |
| D1. Pull-request record (D7) | Strong (merge record), but one pull request per candidate; replaced |
| D2. Signed admission file (cosign / GPG key) | Key custody and rotation for one approver; no GitHub-native audit |
| D3. Custom in-toto predicate (`actions/attest`) carrying the decision | Equivalent integrity to A1.5's sealed `admission.json` with the already pinned provenance action, but adds a second action and a second verification policy; not adopted |
| D4. Issue comment / label / `repository_dispatch` | Weaker authentication or extra tokens; rejected |

D7 had rejected an environment approval because it can fail open and is not a durable
record of identities. A1 keeps the identities in the attested `admission.json` and
addresses the fail-open risk by verifying the environment's rules and the approval at
run time (A1.4), which D7's analysis did not consider.

<a id="adr015-a14-selected-design"></a>

### A1.4 Selected design

`stage=promote` of the **Release** workflow, dispatched from `main` by the admission
authority with these inputs (untrusted text, read by `release.py` from GitHub's event
payload, never interpolated into a shell):

| Input | Rule |
| --- | --- |
| `candidate` | `candidate-<12 hex>-<run>-<attempt>`; must equal the tag the attested manifest's own revision and run imply |
| `candidate_manifest_sha256` | The SHA-256 of the `release-candidate.json` the Leader reviewed; must equal the downloaded, attested manifest. The manifest names every identity, the archive digest and every finding with installed version and severity, so this one value commits the decision to all of them |
| `version` | `v<major>.<minor>.<patch>[-pre]`, not `v0.0.0-rehearsal`, unused as tag, release or draft |
| `accepted_findings` | Must equal the candidate's number of findings (an explicit acknowledgement) |
| `accept_critical_or_high` | Default `false`: any CRITICAL/HIGH finding refuses the admission unless set |
| `note` | Optional one-line risk-acceptance statement, recorded verbatim |

Jobs and gates:

1. **`Admission request`** (`contents: write` only to read drafts, `actions: read`;
   nothing written). Authenticates the dispatch (`release.py admission-request`): the
   runner environment, the event payload and GitHub's run record must agree that this
   is attempt 1 of a `workflow_dispatch` of `release.yml` at `refs/heads/main` in
   repository ID `1391772534`, and that the actor, triggering actor and sender (login
   **and** numeric ID, sender of type User) are one account equal to the pinned
   authority. It checks the version is unused, downloads only the manifest and its
   bundle, verifies the manifest attestation (D3 policy) and writes the admission
   preview (identities, digests, counts, every finding) to the job summary.
2. **`Release admission and promotion`**, `environment: release-admission`. GitHub
   holds the job until the authority approves it. Its first step re-reads the run
   record, the environment, its branch policies and the run's approvals and refuses
   unless: the authority's account ID is a required reviewer, administrators cannot
   bypass, deployments are limited to the `main` branch policy only, the run has an
   `approved` review in that environment by the authority's account and no other review
   (`release.py admission-approval`). It then downloads the candidate, verifies the
   package and attestations (D3/D8), and **records the admission**
   (`release.py admission-decide`), self-verifies it, and **attests `admission.json`
   before any candidate image is loaded or run**. The rest is D8 unchanged, with the
   release package now carrying `admission.json` and its own bundle
   `admission.sigstore.json`.

Trust anchors are fixed in `release.py`: repository and repository ID, workflow path and
ref, environment name, and the authority `chi-thanh-nguyen` → account ID `212181152`.
In addition the authority must remain a code owner of `/docs/decisions/` at the
dispatched `main` commit. Changing an anchor is a reviewed change of `release.py`.

<a id="adr015-a15-admission-evidence-codemasteryrelease-admissionv2"></a>

### A1.5 Admission evidence (`codemastery.release-admission/v2`)

`admission.json`, no unknown fields: `record_id` (`CM-REL-ADMISSION-<run>-<attempt>`),
`decision: ADMITTED`, `decided_by` {login, id} (the approver), `decided_at` (UTC),
generated `scope`, the Leader's `statement`, `source_revision`, `public_origin`,
`candidate` {release_tag, manifest_sha256, archive_sha256, run}, `images` (five
services × containerd and graph-driver identity), `accepted_findings` (every candidate
row: service, id, package, installed version, severity), `accepted_counts`,
`release.version`, `not_granted` (`deployment`, `existing-vm-update`,
`licensing-determination`, `production-secrets`, `public-exposure`,
`public-publication`, all mandatory), and `authorization` {mechanism, repository and
ID, workflow ref, event, run ID, attempt, run URL, tooling commit, `dispatched_by`,
`approved_by`, environment rules, approval comment, the normalized request}.

`verify-admission` **re-derives** the whole record from its recorded request, its
authorization evidence and the candidate manifest, and refuses any difference. It also
binds the record to the run that uses it (run ID, attempt, tooling commit): promotion
accepts only the admission its own run made, and a release package only the admission
of the run that promoted it.

<a id="adr015-a16-integrity-replay-and-onlineoffline-boundaries"></a>

### A1.6 Integrity, replay and online/offline boundaries

| Property | How | Offline? |
| --- | --- | --- |
| Artifact integrity | `SHA256SUMS`, manifest file maps, identities recomputed (D3–D8) | Yes |
| Signing identity | Sigstore: `release.yml@refs/heads/main`, tooling digest, GitHub-hosted (D3) | Yes, with `--bundle` and a trusted root |
| Admission sealed by its own run | `admission.sigstore.json`: certificate `runInvocationURI` = the admission's run/attempt 1, `buildTrigger` = `workflow_dispatch`, repository ID (`release.py check-attestation-run`) | Yes |
| Admission content | Re-derived from evidence and the bundled candidate manifest; pinned authority; run binding | Yes, as a statement of the attested workflow |
| Authenticated authority | GitHub's run record (dispatcher) and approval record (approver) for that run must match (`release.py check-run-record`) | **No**: needs GitHub's API; offline verification proves only that the attested `main` workflow recorded these accounts |
| Risk acceptance | Exactly the candidate rows; rescan refuses any new, re-versioned or escalated row of any severity and any loss of coverage (D6 unchanged) | — |
| Promotion, publication, deployment | Unchanged: draft only; publication and deployment are not granted | — |

Replay: a re-run (`run_attempt > 1`) is refused before anything is decided (GitHub
documents that a re-run uses the original actor's privileges); a record names its run
and is accepted only by that run; the version is used once (D9); the manifest digest
binds one candidate; no admission is ever an input to another run.

<a id="adr015-a17-remaining-threats-not-accepted-by-the-leader"></a>

### A1.7 Remaining threats (not accepted by the Leader)

1. Compromise of the authority's GitHub account or session (dispatch and approval
   are then both available to the attacker), of GitHub Actions, the OIDC issuer or
   Sigstore (residual risk 1).
2. GitHub's documentation does not state the actor of a `workflow_dispatch` created
   by another workflow's `GITHUB_TOKEN`; A1 therefore does not rely on the dispatch
   alone: the environment approval is an interactive act `GITHUB_TOKEN` cannot
   perform. The authority should approve only a run whose `Admission request` summary
   it asked for.
3. A repository administrator can change the environment between runs; each run reads
   the rules back and refuses a weakened environment, but a change made and reverted
   outside a run is visible only in the audit log.
4. Approval records and run records live as long as GitHub keeps the run; deleting the
   run (write access) removes the online authority evidence, while the attested
   `admission.json` remains. `verify-release.sh` reports that as a failure online.
5. Writers can request approvals (spam) and cancel runs; both fail closed.

<a id="adr015-a18-operator-procedure-future-candidates"></a>

### A1.8 Operator procedure (future candidates)

1. Read the candidate draft's summary; note `release-candidate.json`'s SHA-256 (its
   `SHA256SUMS` line, or the asset digest GitHub shows) and its number of findings.
2. Actions → **Release** → *Run workflow* on `main`: `stage=promote`, `candidate`,
   `candidate_manifest_sha256`, `version`, `accepted_findings`, optional `note`
   (`accept_critical_or_high` only if you accept such findings). CLI:
   `gh workflow run release.yml --ref main -f stage=promote -f candidate=<tag> -f candidate_manifest_sha256=<sha> -f version=<vX.Y.Z> -f accepted_findings=<n> -f note='<statement>'`.
3. Read the `Admission request` job summary; if it is what you reviewed, approve the
   pending `release-admission` deployment (run page → *Review deployments*, or
   `gh api -X POST repos/chi-thanh-nguyen/codemastery/actions/runs/<run>/pending_deployments -F 'environment_ids[]=<id>' -f state=approved -f comment='<text>'`).
4. Everything else is automatic; the result is the draft `v<x.y.z>`, verified with
   `verify-release.sh` (D12, amended) run from a clean checkout of the release's tooling
   commit (`release.json` `tooling.sha`, once `gh attestation verify` of `release.json`
   names it), with `--source` a separate checkout of its `source_revision` for the
   `deploy.sh`, Compose and archive checks. A source revision's own verifier may predate
   A1 and is never used; the verifier refuses any other tooling commit
   ([deployment.md](../deployment.md#using-a-release-package-with-deploysh)).

<a id="adr015-a19-required-configuration"></a>

### A1.9 Required configuration

One environment, `release-admission`: required reviewer `chi-thanh-nguyen`, self-review
allowed (the authority dispatches and approves), administrator bypass disabled,
deployment branches limited to the custom policy `main`. No secret, ruleset, branch
protection or CODEOWNERS change. If the environment is missing or weaker, promotion
fails closed at its first step.

<a id="adr015-a110-verification"></a>

### A1.10 Verification

Recorded in [testing.md](../testing.md#release-admission-redesign-verification--23-november-2026).

<a id="adr015-amendment-a2--latest-authenticated-ci-evaluation-24-november-2026"></a>

## Amendment A2 — Latest authenticated CI evaluation (24 November 2026)

Original record: [ADR015 §11 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/015-release-pipeline.md#L658-L945).

<a id="adr015-a21-authority-and-status"></a>

### A2.1 Authority and status

**LEADER_APPROVED_IN_PRINCIPLE (policy); DELEGATED_TECHNICAL_APPROVAL (design)**,
24 November 2026 (Asia/Ho_Chi_Minh). The Project Leader and repository Owner
@chi-thanh-nguyen gave the explicit instruction **“CodeMastery — Replace PR #275 with
Authenticated Latest-CI Evaluation”**. It approves in principle replacing D2's rule that
every run of a required check in the source revision's history must pass with this
policy: *the latest valid CI evaluation of the exact source revision must have completed
and passed 100% of the required checks, with its provenance independently authenticated
and its evidence fully recorded*. It authorizes Claude Code to design and implement that
policy in [PR #275](https://github.com/chi-thanh-nguyen/codemastery/pull/275) (branch
`docs/phase5-setup-record`) and keeps every other gate of D1–D13 and A1. Claude Code
(Anthropic) made the design selections below under that authorization; the Leader did
not review the individual selections. The instruction reserves, and A2 does not claim:
approving or merging the pull request; an independent review; ruleset, branch protection
or environment changes; and any candidate, admission, promotion, publication or
deployment.

A2 becomes effective on `main` only through that pull request's compliant integration.
It replaces the check-evaluation rule of D2 and the corresponding sentence of residual
risk 2; every other decision is unchanged. The history in §1–§10 and in A2.2 is kept as
it happened.

<a id="adr015-a22-why-d2-is-changed"></a>

### A2.2 Why D2 is changed

The rule A2 replaces read, in D2 as merged on 23 November 2026:

> A full 40-character SHA that is an ancestor of `origin/main` (default: the
> dispatched `main` commit), on which **every** required status check of the live
> `main` rules (`GET /repos/{owner}/{repo}/rules/branches/main`) has a completed,
> successful check run from the required app. All runs are read (`filter=all`): the
> newest run per context must have succeeded, **every run of that context must have
> completed, and no completed run may have any other conclusion**, because any workflow
> with `checks: write` in the repository can add a run under the required app's identity
> on any commit. A revision whose required check failed once and was re-run is therefore
> refused; pick a later revision. A queued or running run also refuses it, however
> recent a success beside it; dispatch again once it has finished.

On `84d10a3` (the merge of PR #274), job `137762522469` (`VM runtime privileges with the
real backend`) failed in attempt 1 of workflow run
[45194866405](https://github.com/chi-thanh-nguyen/codemastery/actions/runs/45194866405)
(`CI VM`); attempt 2 re-ran all seven jobs of that run and every one passed. The rule
above refuses the revision forever; its only remedy is a new commit whose sole purpose is
to pass the gate. The rule existed because check runs of app 15368 can be forged, but
counting every run is a weak defence both ways: it blocks legitimate re-runs, and a forged
success could still stand in for a context with no run at all (residual risk 2). A2
removes the reason for the rule by authenticating each result instead of counting runs.

<a id="adr015-a23-options-compared"></a>

### A2.3 Options compared

| Option | Assessment |
| --- | --- |
| A. Keep D2; a new commit after each transient failure | Safe for the failure case, but forces commits that change nothing, and still trusts any check run of a context that has no other run |
| B. Newest check run per context by name, app and time | Rejected: any workflow token creates app-15368 check runs with arbitrary `details_url`, `external_id` and timestamps |
| C. A Leader exception or override record per revision | Rejected: a new approval system that can drift into a CI bypass; provenance answers the question without it |
| D. Bind each GitHub Actions check to GitHub's job record of a trusted run; the newest attempt decides (**selected**) | Uses only data GitHub Actions writes itself (`actions: read`); handles re-runs, new runs and forgeries with one rule |
| E. Require every required check to come from one run attempt | Impossible: the required checks come from four workflows (`ci-backend`, `ci-frontend`, `ci-e2e`, `ci-vm`) and code scanning |

<a id="adr015-a24-trust-model"></a>

### A2.4 Trust model

- **What GitHub writes.** Workflow run records (`GET …/actions/runs?head_sha=`) and job
  records (`GET …/actions/runs/{id}/attempts/{n}/jobs`, `GET …/actions/runs/{id}/jobs?filter=all`)
  are written by GitHub Actions; the REST API offers no way to create a job. Check runs
  can be created by any GitHub App, and a workflow's `GITHUB_TOKEN` with `checks: write`
  creates them under `github-actions` (app 15368); GitHub's REST documentation states that
  only GitHub Apps can write checks and that `details_url` and `external_id` are supplied
  by the caller (read 24 November 2026). An Actions job's ID is the ID of its check run
  (`check_run_url`).
- **Trusted run.** Repository and head repository ID `1391772534`; `head_sha` equal to the
  revision; event `push` or `workflow_dispatch`; `head_branch` `main`; `path` a file under
  `.github/workflows/` that exists in the revision's tree (`git ls-tree`). For these
  events GitHub runs the workflow file of the run's own commit, so the executed
  definition is the revision's reviewed file. `pull_request` runs are excluded (they
  test a merge commit, not the revision), as are GitHub-managed `dynamic` workflows,
  every other event, and runs of `release.yml` itself: release stages are not CI
  evaluations, and the dispatched candidate run is one of them, still running while it
  evaluates.
- **Producer.** The single workflow path that has a job named after the context among the
  trusted runs. Two workflows with such a job make the producer ambiguous: refused.
- **GitHub-operated apps.** Code scanning (app 57789) check runs can be created only by
  GitHub's code scanning service, so the app identity authenticates the check run; it
  must also name the commit (`head_sha`) and this repository (`url`).
- **Fail closed.** A required check that names no app (`integration_id` absent: any app
  could satisfy it), or that names any other app, refuses the revision until D2 is
  extended for that app. Listings whose pages do not add up to GitHub's `total_count`,
  malformed or repeated IDs, or missing job listings refuse it as well.
- **Malformed run records (review F1).** A workflow run is set aside as untrusted only on
  positive evidence: a well-formed `head_sha` of another commit, an event outside the
  trusted set, another branch, a path that is not a workflow file of the revision, or
  `release.yml`. Any other run may be a trusted evaluation, so every field the trust
  decision and the ordering use must be well formed (`head_sha`, `event`, `head_branch`,
  `path`, repository and head repository IDs, integer `run_attempt` ≥ 1, integer
  `check_suite_id` and `workflow_id`, a UTC `created_at` timestamp, string `status`,
  string or null `conclusion`). UTC timestamps must be real calendar dates in the existing
  canonical `YYYY-MM-DDTHH:MM:SSZ` representation; alternate offsets, fractions, trailing
  data and invalid ranges are refused. Empty, whitespace-padded, control-containing or
  syntactically malformed trust fields cannot establish an exclusion; a different,
  well-formed scope field can still positively establish that a run is unrelated.
  Repository IDs are positive integers or their canonical decimal strings (not booleans
  or floats); otherwise the revision is refused. A garbled record of a
  newer failed run can therefore never drop out of the selection and let an older
  success decide.

<a id="adr015-a25-selection-of-the-latest-valid-evaluation"></a>

### A2.5 Selection of the latest valid evaluation

For a GitHub Actions context:

1. the newest trusted run (semantically parsed UTC `created_at`, then integer ID) of the
   producer workflow on the revision, and its newest attempt (`run_attempt`), are the latest evaluation; the
   run must be `completed`;
2. GitHub's record of that attempt must hold exactly one job of that name; every job in
   the listing must belong to that run and attempt, the revision, this repository's
   check-run and job URLs; the job must be `completed`/`success`;
3. the revision's check run with that job's ID must match it: name, app 15368,
   `head_sha`, status, conclusion, the run's check suite, API and web URLs;
4. the attempt listing and the all-attempt listing must hold the same records for that
   attempt: the same IDs and, for each ID, the same name, run, attempt, commit, status,
   conclusion, timestamps and URLs (two records with one ID that disagree refuse);
5. **evidence snapshot (review F2):** the first reads decide. Afterwards the check runs of
   the merged pull request's head (when a pull request is read), then the revision's
   check runs, then — last — the revision's workflow runs are read again. The check runs
   under every required name (any app) must agree in ID, name, app, commit, status,
   conclusion, check suite, API URL and web URL, and the workflow runs in ID, attempt, status,
   conclusion, `created_at`, path, event, commit, branch, workflow, check suite, repository ID
   and head repository ID; any difference (a newer pending or failed CodeQL analysis, a run or re-run starting or
   finishing) refuses the revision. The **cutoff** is the end of that last workflow-run
   read; the evidence records this as `snapshot`. Repository identities use the same
   canonical representation as the trust decision. Other scalar comparisons preserve
   types, so integer/boolean/float equality cannot hide malformed changes. Display names,
   summaries, `updated_at` and other fields unused by acceptance are not compared.

Every other job of that name in the trusted runs (earlier attempts, older runs) is kept
under `superseded`. Check runs under a required name that are not jobs of a trusted run
are recorded under `ignored_check_runs`; they neither pass nor fail a revision.

For a code scanning context: the newest check run (by ID) of the app on the revision, or,
when the app has none there, on the head of the merged pull request (D2 conditions, now
also requiring the pull request's base repository to be this one); any unfinished run
refuses; the newest must have succeeded.

| GitHub action | What GitHub records | A2 |
| --- | --- | --- |
| Re-run all jobs | A new attempt holding a new job record for every job | Accepted when that attempt's required jobs passed |
| Re-run failed jobs | A new attempt; the failed jobs and their dependents run again, and every other job is recorded again under the new attempt with its previous result and start time (observed on runs 45137936869, 45118284163 and 44948344999; GitHub's documentation: jobs not re-run “keep their outputs from the previous attempt”) | Accepted: GitHub's own record of the attempt is complete; such a job is flagged `result_kept_from_earlier_attempt` |
| Re-run one job | The same, for that job and its dependents | Accepted when the attempt's record holds every required job |
| New run of the workflow on the same commit (`workflow_dispatch` on `main` while `main` is the revision) | A separate run | The newest run decides; the older run's results are `superseded` |
| An attempt whose record holds no job, or two jobs, of a required context | — | Refused, with the instruction to re-run all jobs or start a new run |

<a id="adr015-a26-evidence-codemasterysource-checksv2"></a>

### A2.6 Evidence (`codemastery.source-checks/v2`)

`release.py evaluate-checks` writes one record that the candidate job stores, with
`verified: true`, as `source_qualification` in `release-candidate.json` (so it is
hashed, attested and shown in the draft summary):

- `schema`, `policy` (the A2 rule in words), `repository`, `repository_id`,
  `source_revision`;
- per required check: `context`, `app_id`, `provenance` (`github-actions-job` or
  `github-app-check-run (GitHub code scanning)`), `evidence` (`revision` or
  `merged pull request #N head SHA`), `source_sha`, `evaluated_sha`, `status`,
  `conclusion`, `check_run_id`, `check_suite_id`, `url`, `started_at`, `completed_at`,
  `superseded`; for Actions also `workflow` (`path`, `id`, `name`, `event`, `ref`),
  `run_id`, `run_attempt`, `run_url`, `job_id`, `result_kept_from_earlier_attempt`; for the
  fallback also `pull_request` (`number`, `head_sha`, `head_tree`, `revision_tree`);
- `ignored_check_runs` and `untrusted_workflow_runs`, each with its reason;
- `snapshot`: the cutoff rule of A2.5 step 5.

Every value comes from GitHub's API responses read by the candidate job, none from a
dispatch input. The candidate schema stays `codemastery.release-candidate/v1`: the change
is confined to the versioned `source_qualification` object, promotion still requires
`verified: true`, and `candidate-manifest` refuses evidence of another schema or another
revision. Candidates made before A2 carry the earlier list and remain verifiable; the
summary labels them a legacy record. The candidate summary lists, per required check,
the decisive result and every superseded result, so the admission authority sees a
re-run before admitting.

<a id="adr015-a27-what-is-refused"></a>

### A2.7 What is refused

A newest attempt or run that failed, was cancelled, skipped, timed out or has not
finished; a forged success with the same name and app (with or without a real job's URL);
a check run that differs from its job record; a run of another workflow file, event,
branch, repository or commit; job records of another run, attempt, commit or repository;
results stitched from different attempts or runs; a missing required check; a context
two workflows produce; a run record that may be a trusted evaluation but lacks or garbles
a field the trust decision or the ordering uses; job records with one ID that disagree
between listings; check runs under required names on the revision or on the merged pull
request's head, or workflow runs, that differ between the two reads; missing, short or
changing API listings; a required check without
an app or from an app A2 cannot authenticate; the pull-request fallback with a different
tree, without a merged pull request, or over a failed or unfinished run of the app on
the revision. Regression tests cover each case (A2.9).

<a id="adr015-a28-remaining-threats-not-accepted-by-the-leader"></a>

### A2.8 Remaining threats (not accepted by the Leader)

1. **Re-run until green.** Anyone allowed to re-run workflows can re-run a
   nondeterministic test until it passes; the latest attempt decides. The superseded
   results are recorded and shown in the candidate summary, and admission remains the
   Leader's act.
2. Trust in GitHub's records and API, GitHub Actions and the runner image (residual risk
   1). A change merged to `main` that adds a workflow producing a required job name is
   protected code; two producers refuse the revision.
3. The code scanning verdict summarizes analyses that workflows with
   `security-events: write` can upload; A2 trusts that verdict exactly as the ruleset
   does.
4. **After the cutoff.** A run, re-run or analysis that starts after the second read of
   the workflow runs (A2.5 step 5) is not seen; neither is a change to the merged pull
   request head's check runs after their second read, which precedes that cutoff by
   the two later reads. The candidate records the evaluation it relied on (run, attempt,
   check run) and the cutoff rule; a later failing evaluation does not revoke it, and
   the admission authority should look at the source revision's current checks before
   admitting.
5. A job of `release.yml` (such as `Release tooling`) made a required check would refuse
   every revision until D2 is extended (fail closed); on 24 November 2026 none is
   required. An unrelated workflow run of the revision that starts or finishes between
   the two run listings, a change to any check run under a required name between the two
   check-run reads (anyone who can create check runs can provoke one), or a garbled
   record of an unrelated run of a revision workflow also refuses it; dispatch again.
6. GitHub lists at most 1,000 workflow runs per `head_sha` query and check runs of the
   1,000 most recent check suites; a listing that exceeds them fails closed.
7. Not independently reviewed (A2.10).

<a id="adr015-a29-verification"></a>

### A2.9 Verification

Recorded in [testing.md](../testing.md#latest-authenticated-ci-evaluation-verification--24-november-2026):
39 source-check evaluator tests and 3 offline workflow-shell tests (95 release tooling
tests in all; 33 and 86 after A2.11, 28 and 81 before it), a mutation check of the
decisive conditions, and a read-only evaluation of `84d10a3` against the live API on
24 November 2026. That evaluation accepted the revision: nine GitHub Actions checks bound
to their job records (the six `CI VM` checks to attempt 2 of run 45194866405, with
attempt 1's failed job `137762522469` recorded as superseded and the decisive job
`137775683393`), and `CodeQL` from PR #274's head `cac03de` (check run `137717841069`, tree
`7c2d462` equal to the revision's). The tooling on `main` before A2 refuses the same data.

<a id="adr015-a210-remaining-gates"></a>

### A2.10 Remaining gates

| Gate | Owner |
| --- | --- |
| Independent security review, CODEOWNER approval, required checks on the exact head, protected integration of PR #275 | Reviewers and the Leader |
| A candidate dispatched under A2, its admission, promotion and any deployment | Leader under the existing authorizations |

<a id="adr015-a211-independent-review-remediation-24-november-2026"></a>

### A2.11 Independent review remediation (24 November 2026)

An independent Codex security review of head `efda42f` returned CHANGES_REQUIRED with two
P2 findings, both reproduced before the fix ([testing.md](../testing.md#review-remediation-f1-and-f2--24-november-2026)):

- **F1 — malformed metadata permits a stale success.** A newer failed run of the
  producing workflow whose record lacked `workflow_id` or `check_suite_id` was set aside
  as "malformed" and ignored, and one without `created_at` sorted as the oldest; in all
  three cases the older successful run decided. Fixed by the malformed-record rule of
  A2.4 and a validated `created_at` ordering key.
- **F2 — CodeQL fallback snapshot race.** Only the workflow runs were read twice; a newer
  pending or failed CodeQL analysis on the merged pull request's head appearing during
  evidence collection went unseen. Fixed by A2.5 step 5: the head's and the revision's
  check runs are read again before the final workflow-run read, and any change under a
  required name refuses.
- **Adjacent:** the attempt and all-attempt job listings were compared by ID only; a
  record with the same ID but another conclusion or status passed. They are now
  compared record by record (A2.5 step 4).

Same authority as A2.1; the policy is unchanged. Not yet re-reviewed.

<a id="adr015-a212-second-independent-review-remediation-n1-and-n2-24-november-2026"></a>

### A2.12 Second independent review remediation (N1 and N2, 24 November 2026)

The focused independent Codex re-review of `a741dc6` returned CHANGES_REQUIRED: original
F1 examples, F2 and the conflicting-job issue were corrected, but N1 (P2) demonstrated
stale-success acceptance with impossible dates or empty trust strings. N2 (P3) found
omitted repository IDs and check-run web URLs in the snapshot comparison.

The Leader's explicit **“CodeMastery — PR #275: Second Independent Review Remediation
(N1 + N2)”** instruction authorizes this bounded fix, tests, documentation, a follow-up
commit/push and PR description update. It does not approve the resulting implementation,
integration or release. A2.1's policy and all other release gates remain unchanged.

- **N1:** A2.4 now requires semantic UTC date/time validation and well-formed positive
  exclusion evidence; A2.5 orders parsed instants with ID tie-breaking. The fix covers
  invalid dates/ranges, leap-year boundaries, alternate representations, missing/wrong
  types, whitespace/control variants and malformed repository records.
- **N2:** A2.5 now compares both repository IDs and check-run web URLs, canonicalizes
  repository identities consistently and preserves scalar types in run/check/job
  comparisons. No volatile display field is added to the acceptance decision.
- New evaluator tests and the actual source-resolution shell, executed against offline
  Git/API stubs, reproduce the five N1 and three N2 cases on `a741dc6` and refuse them
  after correction. Full/partial reruns and existing F1/F2 protections remain covered.

Implementation validation is recorded in [testing.md](../testing.md#second-independent-review-remediation-n1-and-n2--24-november-2026).
The staggered reads, post-read/post-cutoff limitations and other risks in A2.8 remain.
Independent re-review of this remediation is outstanding.

<a id="adr017-authority-provenance-and-scope"></a>

## SSH deployment authority and scope

Original record: [ADR017 §1 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L8-L34).

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 23 November 2026
(Asia/Ho_Chi_Minh). The Project Leader and repository Owner @chi-thanh-nguyen gave the
explicit instruction **“CodeMastery — Full Phase 5 Implementation: Automated SSH-Based
Azure VM Deployment”**. It authorizes read-only discovery of the existing VM over the
Leader's SSH key, the complete SSH-based Phase 5 implementation (code, tests, workflows,
documentation) in one pull request, small necessary cross-Issue dependencies, and the
selection of every missing Phase 5 technical decision within the approved architecture,
recorded with its alternatives. SSH is the Leader-selected primary transport.

Claude Code (Anthropic) made every selection below **under that delegation**; the Leader
did not review any individual selection. The instruction reserves, and this record does
not claim: any production deployment, migration, image load, service restart, volume or
TLS change on the VM; credential creation or rotation; firewall/NSG changes; Azure
resources or spending; destructive restore or data-loss acceptance; public exposure;
publication of a release; ruleset, protection or CODEOWNERS changes; and approval or
merge of the pull request.

The decisions become effective on `main` only through the pull request's compliant
integration. Technical approval is not implementation completeness, review, integration,
qualification on the real VM, deployment authority or recovery readiness (section 9).

The 23 November read-only discovery (host and Docker versions, the containerd image
store, the then-running pre-release stack, volumes and custody paths) is dated VM
evidence, not current state; see [ADR017 §3](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L44-L65).

Known AI use: Claude Code (Anthropic) inspected the VM read-only, analysed the
repository, selected the design and wrote the implementation, tests and this record. No
AI service is added to the application, the release pipeline or the deployment.

<a id="adr017-consumed-decisions-unchanged-unless-section-6-says-otherwise"></a>

## Consumed decisions (unchanged unless section 6 says otherwise)

Original record: [ADR017 §2 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L35-L43).

| Decision | What Phase 5 preserves |
| --- | --- |
| ADR009 r2 §3, §9.3 (CT17.F-runtime) | One VM, existing Compose plus override, frontend sole HTTPS ingress, root custody of `/etc/codemastery/runtime/.env`, immutable `/opt/codemastery/releases/<full-source-sha>`, root-only `/var/lib/codemastery/releases`, P8/P9, no on-VM build or download, acme.sh TLS-ALPN-01 renewal at ≤30 days, daily 03:30 UTC timer, exclusive operation lock `/run/codemastery/operations.lock` |
| ADR009 r2 §4–§5, §9.4–§9.5 (CT17.F-recovery) | 24 h RPO / 48 h RTO targets; capture every 8 h; 3 intraday + 7 daily + 4 weekly; pre-change points; writer exclusion and common cut; PostgreSQL custom dump restored under F1; opaque cold copy of the whole MinIO volume with the identical server; CMS AuthEnvelopedData AES-256-GCM to an RSA-3072 OAEP/SHA-256 recipient with `CMREC1` framing; RSA-PSS/SHA-256 producer signature; independent workstation custody of every point; Azure Hot/LRS design; completion marker last; no success-based pruning; no automatic restore |
| ADR015 + A1 | Releases are attested drafts; `verify-release.sh` from the release's tooling commit; source revision and tooling revision stay distinct; deploy.sh consumes `--archive`, `--archive-sha256`, `--expect-image`; publication and deployment are not granted by a release |
| `deploy.sh` and the Compose files | Remain the only code that loads images, provisions roles and starts services; every P6/P8/P9 gate stays. Phase 5 changes one predicate (section 6.1) |

<a id="ssh-deployment"></a>

## SSH deployment decisions

Original record: [ADR017 §4 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L66-L243).

<a id="adr017-d1--transport-openssh-with-a-pinned-host-key-and-a-forced-command-identity"></a>

### D1 — Transport: OpenSSH with a pinned host key and a forced-command identity

`infrastructure/vm/cd/vm-transport.sh` is the single client path. It uses only the
committed pin `infrastructure/vm/cd/known_hosts` (`UserKnownHostsFile`, no global file,
`HostKeyAlgorithms=ssh-ed25519`, `StrictHostKeyChecking=yes`, `UpdateHostKeys=no`),
batch mode, no agent or forwarding. Uploads are streamed on stdin to
`codemastery-ops receive NAME SHA256 SIZE`, which writes only a file of exactly that size
and hash (an interrupted or altered transfer never becomes a file; a retry resends).

| Option | Assessment |
| --- | --- |
| **SSH with forced command + stdin uploads (selected)** | Standard tools only; one auditable entry; works with `restrict`; resend on interruption is cheap at ~400 MB |
| rsync/SFTP | Resumable, but needs `rsync --server`/`sftp-server` through the forced command, widening it |
| Self-hosted runner or Azure Run Command | Rejected by the instruction as primary transport; agent custody or cloud credentials |
| Registry pull on the VM | Violates ADR009/P8 (no on-VM download) |

<a id="adr017-d2--identities-and-roles-on-the-vm"></a>

### D2 — Identities and roles on the VM

A system user `cmdeploy` (locked password, key-only) whose single authorized key is
`restrict,command="/usr/local/sbin/codemastery-ssh-gate"`. The gate splits the requested
command without shell evaluation, accepts only `[A-Za-z0-9._:/=@+_-]` words and runs
`sudo -n /usr/local/sbin/codemastery-ops WORDS`; sudoers grants `cmdeploy` that one
program (validated with `visudo`). `codemastery-ops` derives the role from `SUDO_USER`:
`cmdeploy` → **deploy** (receive, install-tooling, plan, prepare, deploy, verify, resume,
status, inventory, tls-check); anyone else → **operator** (adds recovery list/send/ack,
capture, TLS renewal, timers). The deployment identity can therefore never acknowledge a
recovery point, read a recovery set or renew a certificate. Rejected: Docker-group
membership (root-equivalent, no accountability, ADR009 §9.3); reusing the Leader's key
in GitHub (explicitly excluded by the instruction); broad passwordless sudo.

Trust model: an approved run from `main` executes `main`'s tooling as root on the VM
(the same trust deploy.sh already requires). The tooling is uploaded as a `git archive`
and installed only if its git tree equals the commit's tree, immutable under
`/opt/codemastery/tooling/<sha>`.

<a id="adr017-d3--github-actions-manual-dispatch-protected-production-environment"></a>

### D3 — GitHub Actions: manual dispatch, protected `production` environment

Workflow **Deploy** (`.github/workflows/deploy.yml`), dispatched on `main` only; never on
push or merge. Job `Deployment request` authenticates the dispatcher (actor, triggering
actor, event sender and run record, login and numeric ID, first attempt, `deploy.yml` on
`main`) against the same pinned authority as ADR015 A1 and shows the request. Job
`Deployment operation` runs in environment `production`; its first step reads the
environment's rules and the run's approvals back and refuses unless the authority is a
required reviewer, administrators cannot bypass, only `main` may deploy, and the run was
approved by the authority (`cd.py approval`, same fail-closed logic as A1.4). The
deployment key is the environment secret `VM_SSH_PRIVATE_KEY`, written to a 0600 runner
file only for that job and removed at the end. One concurrency group, never cancelled;
the VM lock is the second barrier. No artifact is uploaded (public repository); the VM
returns secret-free JSON. Pull requests run only the unit tests (`Deploy tooling`).

Reachability: the NSG admits SSH only from the operator's address and GitHub-hosted
runners change address. **Optional gate**: with protected-environment variables
`AZURE_CLIENT_ID/TENANT_ID/SUBSCRIPTION_ID`, `NSG_RESOURCE_GROUP`, `NSG_NAME`,
`NSG_RULE_PRIORITY`, the job logs in with GitHub OIDC (no stored cloud secret), adds an
inbound rule for exactly its own /32 on TCP 22 and always deletes it. It needs a custom
role limited to the NSG's security rules — a Leader-reserved permission (section 9).
Without it, the workflow stops at the genuine network/authentication gate and the local
operator path (D9) remains.

#### Delegated readiness hardening — 5 December 2026

The Project Leader authorized this audit implementation in the current Codex chat,
including Azure/VM/workstation configuration and necessary technical adjustments.
This grants no merge, security-risk acceptance or new production-release deployment.

In the same chat, the Leader explicitly approved the proposed USD 1/month target
for private Hot/LRS recovery storage in `rg-codemastery`, with safe resource
selection delegated. This authorizes only `cmrecovery1391772534/recovery` and its
container-scoped Entra publisher access; it resolves the earlier pending cloud
setup/cost gate for that scope. The budget tracks cost rather than capping spend.
VM uptime, broader spending, risk acceptance and RPO/RTO acceptance remain reserved.

The NSG identity uses the verified immutable OIDC subject
`repo:chi-thanh-nguyen@212181152/codemastery@1391772534:environment:production`,
issuer `https://token.actions.githubusercontent.com` and audience
`api://AzureADTokenExchange`. Its custom role grants NSG read and security-rule
read/write/delete at this VM's NSG only. Rule writes still cover all rules in that
NSG; no claim of narrower rule-name isolation or risk acceptance is made. The gate
verifies the single approved NIC attachment, refuses priority/name collisions,
restricts destination to `172.16.0.4/32` and reads back its exact runner `/32` TCP22
rule. Cleanup verifies absence. A hard runner termination still requires operator
inspection/removal of only the abandoned run rule.

PF-1 is addressed by a `VirtualNetwork` TCP22 deny after the operator/runner allows,
rather than accepting that internal SSH path. The existing 00:00 UTC daily shutdown
is retained to preserve cost policy. Coordinated capture retains its eight-hour
cadence at 05:00, 13:00 and 21:00 UTC. The last slot is three hours before
shutdown, leaving one hour of scheduling margin beyond the two-hour guard (the
capture service timeout is one hour). Persistent timers
run one missed invocation at boot; no always-on or RPO guarantee follows.
`prepare`/`deploy` refuse a window with 120 minutes or less remaining. The VM also enforces its operator-recorded
`ops.conf.shutdown_utc` before capture/prepare/deploy, covering local operator
calls and persistent capture after a late boot. The initial check precedes the
operation lock; prepare/deploy recheck after staging/preflight, before capture or
the deployment attempt can stop writers or release a hold's database fence.
A refused/missed capture creates no recovery success;
point age and service journals still need monitoring. This is not an uptime or
recovery-objective guarantee.
`RECOVERY_ACK_WAIT_SECONDS` optionally polls authenticated status for 1–3600 seconds,
binds the exact hold/set/manifest and requires the full four-PASS restore receipt
behind `+RESTORE_TESTED`. Invalid status, transport failure or timeout retains the
hold and blocks deployment; it never acknowledges or replays deployment. Both
protected dispatches/approvals remain separate. The operator may install a committed
immutable tooling tree to repair recovery without replacing application images;
that is operational setup, not application-release acceptance or independent review.

<a id="adr017-d4--operations-and-gates"></a>

### D4 — Operations and gates

| Operation | What it does |
| --- | --- |
| `plan` | Uploads tooling, source and the package manifests; verifies `release.json`'s release-workflow attestation; on the VM installs the immutable source checkout (git tree must equal `release.json` `source_tree`) and runs all **read-only** gates: `deploy.sh preflight`, image store, schema compatibility (D5), unknown project volumes, capacity (D6) |
| `prepare` | Full package verification with the release tooling's own `verify-release.sh`; stages the package root-only and immutable; re-runs every gate; then a **pre-update capture with hold** (D7) |
| `deploy` | Requires the held point named in the dispatch, its signature, the publisher's acknowledgement with a passing restore test, proof that the held containers did not run after the cut, unchanged volumes and Flyway history; then runs the release's `deploy.sh all` with each P9 flag backed by that evidence and verifies the result (D8) |
| `verify`, `resume` | Re-verification; cancellation of a hold by restarting the exact held containers (refused if a deployment attempt replaced them) |

<a id="adr017-d5--schemaimage-compatibility-evaluated-from-evidence"></a>

### D5 — Schema/image compatibility evaluated from evidence

Before any change, `ops.py` re-derives the release's migrations from the immutable source
checkout (each file's SHA-256 must equal `release.json`), computes Flyway's CRC32 checksum
and description per file (verified against the VM's recorded checksums for V001–V006),
reads `flyway_schema_history` and the migration-added columns, and parses the release's
own `deploy.sh` deferral rule. The target must hold an unbroken successful prefix of the
release's migrations with equal checksums and descriptions; pending migrations must be
provisionable by that `deploy.sh`. A target ahead of the release (image-only rollback
across a schema change) is refused. This is what `--schema-image-compatibility-verified`
now stands for.

<a id="adr017-d6--capacity-gate-engineering-defaults-under-this-delegation"></a>

### D6 — Capacity gate (engineering defaults under this delegation)

Free bytes ≥ archive × (1 + 3) + 2 × measured data bytes + 1 GiB, and ≥ 100,000 free
inodes, on the Docker filesystem; configurable in `ops.conf` `capacity`. These are
fail-closed margins for staging, image unpacking and two recovery sets, not performance
budgets (ADR009 §3's measured-workload sign-off stays open).

<a id="adr017-d7--recovery-capture-hold-and-acknowledgement"></a>

### D7 — Recovery capture, hold and acknowledgement

`recovery.py capture` implements ADR009 §5 on the VM: stop frontend and backend; prove
exclusion (only PostgreSQL and MinIO on the project network, no other PostgreSQL client
session sampled twice, initializer not running); take the cut; stream `pg_dump -Fc`
(server's own 17.x client) into the CMS encryptor; recheck sessions and the full
history/row-count inventory; stop MinIO and stream an opaque GNU tar of the whole volume
(numeric owners, ACLs, xattrs, sparse, sorted); recheck the writers were not restarted;
restart MinIO; write the manifest (cut, timings, volumes with creation times, image IDs,
tool versions, Flyway history, row counts, component lengths/hashes, recipient and
producer key fingerprints, exclusion evidence, dependency inventory) and sign it; publish
the set directory by rename. Plaintext never touches the disk. Any failure removes the
partial set and restarts what was stopped. A **pre-update** capture keeps frontend and
backend stopped (`hold.json`) so no write can follow the cut until the update.

The **publisher** (`recovery.py publish`, Leader workstation, launchd every 15 minutes)
pulls staged sets with `recovery-send` over the pinned SSH channel, verifies the listing,
the pinned producer key and signature, every length and hash, authenticates and decrypts
every component without writing plaintext, runs the isolated restore test when
configured, keeps the independent copy (`~/CodeMasteryRecovery/sets`, 0700/0600, read
back), publishes to Azure Blob when configured (conditional create `If-None-Match: *`,
full readback, `COMPLETE.json` last), appends the off-VM ledger (refusing a cut older than
its newest), and only then runs `recovery-ack` on the VM. The deploy gate accepts only an
acknowledged pre-update point whose level ends in `+RESTORE_TESTED`.

Implementation note: every OpenSSL child runs with stdin redirected from `/dev/null`.
With an inherited non-terminal stdin, the workstation's Homebrew OpenSSL 3.6.5 ignored
the `-passin`/`-passout` sources and fell back to its interactive UI ("unable to get
passphrase"); this was reproduced deterministically (100 % with the inherited stdin,
0 % with `/dev/null`) and the passphrase still travels only through a pipe descriptor.

<a id="adr017-d8--deploysh-invocation-and-verification"></a>

### D8 — deploy.sh invocation and verification

`deploy.sh all` from `/opt/codemastery/releases/<source_sha>` with the staged archive,
the five identities for the VM's image store, the configured readiness deadline, the
candidate's Q01 initializer qualification as reference, the run's authenticated approval
as provision/deployment/update authority, and the protected-environment references for
public exposure and packet filtering (plus the runner's outside port scan). Verification
afterwards keeps classes apart: infrastructure (each container's image ID equals the
release, states, health, restart policy, only frontend publishes 8080→443, Flyway equals
the release), runtime readiness (private `/actuator/health` UP), TLS (served leaf equals
the installed one and names the origin), external (from the runner: trusted chain,
`GET /` 200, open ports), and feature behavior **NOT_VERIFIED** here.

<a id="adr017-d9--local-operator-fallback"></a>

### D9 — Local operator fallback

`deploy-release.sh` is the same driver the workflow uses. The Leader runs it with
`VM_SSH_USER=azureuser VM_SSH_IDENTITY=~/.ssh/vm-codemastery_key.pem`; the operator role
runs the same `codemastery-ops`. The environment approval is then replaced by the
Leader's own authenticated SSH session; deploy references come from a local context file.

<a id="adr017-d10--isolated-restore-test-and-minio-boot"></a>

### D10 — Isolated restore test and MinIO boot

The publisher's restore test decrypts the dump only into a tmpfs inside a disposable
`--network none` PostgreSQL container, after authentication and hash checks, restores it
as a non-superuser migrator with `--no-owner --no-acl --exit-on-error`, and compares
Flyway history and every table's row count with the manifest. The MinIO component is
authenticated and inspected in memory (paths, numeric owner 65532, `.minio.sys`,
`format.json`). Booting a restored MinIO needs the runtime root credentials, which belong
to the Leader's escrow (ADR009 §5); the CI round trip boots it with synthetic credentials
and the identical server image.

<a id="adr017-d11--tls-renewal"></a>

### D11 — TLS renewal

`codemastery-ops tls-check` (deploy and operator) records installed and served leaf,
days left, OK/WARN_30/WARN_14/WARN_7/EXPIRED and acme.sh configuration findings.
`tls-renew` (operator, timer) does nothing unless ≤30 days remain (or `--force`), refuses
under `/etc/codemastery/freeze`, takes the lock, stops **only** the frontend, runs
`acme.sh --renew -d codemastery.app --ecc` (never `--cron`, so the former-hostname
configuration stays inert), validates the staged pair (key matches leaf, SAN, chain
against the host store, more than 30 days), keeps the previous pair under
`/opt/codemastery/backups/tls-<UTC>`, writes both files beside the live ones and renames
them over (directory bind; key UID 101 0400, chain root 0644), restarts the frontend,
waits for health and reads back the served certificate; any failure restores the previous
pair and restarts. `--staging` issues against Let's Encrypt staging in a throw-away acme
home without installing: the qualification ADR009 requires before enabling the timer.

<a id="adr017-d12--scheduling-and-monitoring"></a>

### D12 — Scheduling and monitoring

systemd `codemastery-capture.timer` (05:00/13:00/21:00 UTC under the delegated readiness
hardening above, `Persistent=true`, no catch-up
burst) and `codemastery-tls-renew.timer` (03:30 UTC) are installed **disabled**;
`codemastery-ops timers enable` after qualification. Failures and lock contention are
journal entries and `status.json`; `codemastery-ops status` and `recovery.py status`
report the newest acknowledged/qualified point age with WARNING at 16 h and BREACH above
24 h. Retention (`recovery.py prune`, explicit `--confirm`) keeps the newest three, the
newest per UTC day for seven days, per ISO week for the four completed weeks, every
pre-update/manual point until released, and the newest point always; it refuses when the
newest point is not complete in Azure (if configured).

<a id="adr017-alternatives-considered-for-the-overall-automation"></a>

## Alternatives considered for the overall automation

Original record: [ADR017 §5 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L244-L252).

| Option | Assessment |
| --- | --- |
| **Dispatch + protected environment + SSH (selected)** | Leader authentication and approval are GitHub records; no stored cloud credential; maximal automation after one-time setup |
| Deploy on every merge | Rejected by the instruction and by P9 (each update needs a fresh qualified point) |
| Local-only operator script | Kept as fallback (D9); every step manual, no GitHub record |
| A single run that captures, publishes and deploys | Impossible without the recipient key off the VM in the runner, or without the independent copy; the hold makes the two-step flow lossless instead |

<a id="adr017-amendments-and-refinements-of-earlier-decisions"></a>

## Amendments and refinements of earlier decisions

Original record: [ADR017 §6 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L253-L281).

<a id="adr017-61-ct17-p6-privileges-2026-11-23-r9--multi-version-predecessor-deferral"></a>

### CT17-P6-PRIVILEGES-2026-11-23-r9 — multi-version predecessor deferral

Predecessor: `CT17-P6-PRIVILEGES-2026-11-17-r4` (deployment.md) and r5–r8. r4 deferred a
migration-added column (V009 `enrollments.last_visited_at`) only when the history held
exactly 1..(version−1). The deployed preview holds V001–V006, so every release from `main`
would be refused by provisioning — after the application had been quiesced. r9 accepts
any exact successful prefix 1..k with 1 ≤ k < version (same column-absent, all-success,
no-gap, no-repeatable conditions; an empty history, a gap, a failure or k ≥ version still
fail closed). The matrix rows and the complete post-migration verification are unchanged.
Evidence: the existing V008 cases pass unchanged and a new V006→V009 exercise passes in
`test-postgres-privilege-matrix-containment.sh`. Owning Issue: CT17 #70 / DP01 #71.

<a id="adr017-62-adr009-94-staging-container--ssh-pull-refinement"></a>

### ADR009 §9.4 staging container → SSH pull (refinement)

ADR009 selected a VM managed identity writing to a staging container, with the publisher
reading it. The VM has **no managed identity** and no storage account exists. The
publisher now pulls staged sets over the pinned SSH channel. This removes a cloud
credential from the VM entirely (strictly less privilege) and keeps every other §9.4
property: the VM cannot reach known-good history, the publisher alone writes the archive
container, completion marker last, conditional create.

<a id="adr017-63-acmesh-home"></a>

### acme.sh home

ADR009 selected `/etc/codemastery/acme`; the existing account lives in `/root/.acme.sh`
(root 0700). `ops.conf` `acme_home` uses `/etc/codemastery/acme` when it exists and
otherwise the observed location; moving it is an operator choice, not a precondition.

<a id="adr017-threats-addressed"></a>

## Threats addressed

Original record: [ADR017 §7 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L282-L295).

| Threat | Control |
| --- | --- |
| Host impersonation / MITM | Committed ED25519 pin, strict checking, no TOFU anywhere |
| Stolen deployment key | Forced command, deploy-role allowlist, no recovery read/ack, no TLS; usable only from an approved `main` run (environment secret) and, without the NSG gate, only from admitted addresses |
| Unauthorized dispatcher / approver | Pinned login + ID, three views, first attempt only, environment rules and approval read back |
| Modified or substituted release | Attestation of `release.json` at its tooling commit; `verify-release.sh`; every staged file against the attested map; deploy.sh's own archive and identity checks |
| Interrupted / altered transfer, unsafe paths | Exact size and SHA-256 before a file exists; strict names; git-tree-bound tooling and source; no special files or escaping links |
| Update without a recovery point / lost writes | Hold from cut to update; acknowledged, restore-tested point; volume and history identity |
| Partial or forged recovery points | Signature against an independently pinned key, exact listing, hashes, AEAD, ledger monotonicity, marker last, no prune on failure |
| Concurrent operations | Workflow concurrency + VM `flock` (non-blocking, visible) |
| Secret leakage | No env file read or printed; context is references only; Keychain via pipe; keys never in argv or logs |

<a id="adr017-residual-risks-not-accepted-by-the-leader"></a>

## Residual risks (not accepted by the Leader)

Original record: [ADR017 §8 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L296-L304).

1. Compromise of `main`, of GitHub Actions or of the authority's account yields root on the VM through an approved run (as deploy.sh already implies).
2. The host-key pin's provenance is the operator's 31 October first connection; confirming it once through the Azure serial console would remove the TOFU residue.
3. The publisher depends on the workstation being on, unlocked and admitted by the NSG; missed polls surface as age warnings, never as success.
4. Scheduled captures quiesce the application three times a day; their duration on real data is unmeasured.
5. The VM's pending OS restart, Docker restart behavior and reboot recovery are not exercised.
6. `azureuser` retains `NOPASSWD: ALL`; narrowing it is outside this task.

<a id="adr017-remaining-gates-none-is-granted-by-this-record"></a>

## Remaining gates (none is granted by this record)

Original record: [ADR017 §9 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L305-L316).

| Gate | Owner |
| --- | --- |
| Independent review, required checks, protected integration of this PR | Reviewers and the Leader |
| One-time setup: deploy key + `production` environment (reviewer, no bypass, `main`), variables `PUBLIC_EXPOSURE_AUTHORIZATION`, `PACKET_FILTER_VERIFICATION`; `bootstrap.sh --apply`; `recovery.py init-workstation`, `trust-producer`; offline key copy | Leader |
| SSH reachability for runners: NSG gate role/variables, or another Leader-chosen path | Leader (cloud permission) |
| A release built from a revision containing CT17-P6 r9 (v0.1.0-rc.1's deploy.sh refuses V006→V009; the plan gate reports it before any change) | Leader dispatch of Release (ADR015) |
| Azure storage account/container, RBAC and cost authorization; until then points are independent-copy only | Leader |
| TLS staging qualification, then timer enablement; capture measurement, then timer enablement | Operator |
| Deployment, public exposure, data-loss and restore decisions | Leader |

<a id="adr017-verification"></a>

## SSH deployment verification

Original record: [ADR017 §10 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L317-L320).

Recorded in [testing.md](../testing.md#phase-5-ssh-deployment-verification--23-november-2026).

<a id="adr017-pr-274-review-remediation--23-november-2026"></a>

## PR #274 review remediation — 23 November 2026

Original record: [ADR017 §11 clauses](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/017-ssh-continuous-deployment.md#L321-L460).

<a id="adr017-111-authority-and-trust-boundary"></a>

### Authority and trust boundary

The Project Leader/Owner @chi-thanh-nguyen explicitly authorized **“CodeMastery —
PR #274 Comprehensive Independent Review, Direct Remediation & Verification”**:
confirmed security/correctness fixes, regression tests, necessary documentation and
technical-decision updates, commit and push on this PR's existing branch. OpenAI Codex
performed this review and remediation. These bounded choices remain subject to
independent review and protected integration. No production, cloud, credential,
spending, publication, exposure or restore authority is granted.

**Refinement of D2–D3:** possessing the deployment SSH key does not authenticate a
GitHub approval or authorize root tooling. A caller-supplied Git tree is integrity,
not provenance. Each `cmdeploy` command now requires a GitHub-signed RS256 OIDC token
on an stdin header. Its audience is `codemastery:ssh:` plus SHA-256 of canonical JSON
argv; this covers upload names/hashes/lengths, tooling SHA/tree, release digest and
the entire deployment context. Validate issuer, repository and immutable repository/
owner IDs, pinned actor/login ID, `production`, `workflow_dispatch`, exact `deploy.yml`
on `main`, equal workflow/source SHA, GitHub-hosted runner, first attempt and token
lifetime. A persistent exclusive-create JTI record rejects replay. No JWT or bearer
is printed, passed in argv, or stored. Tokens are not recovery acknowledgements.

The verifier `host/authorize.py` is installed by operator bootstrap as root-owned
`/usr/local/lib/codemastery/authorize.py`, outside the uploaded tooling tree; approved
workflow tooling cannot silently replace that fixed boundary. Changing it requires
operator bootstrap. For installation, the requested SHA must equal the signed workflow
SHA and the requested tree must equal GitHub's public commit record. HTTPS access to
`token.actions.githubusercontent.com/.well-known/jwks` and the repository's Git commit
API is required; outage fails closed. These are authentication metadata, not executable
or image downloads. No permanent service, cloud role, signing secret or library is added.
The runner still reads environment protection/approval records before requesting tokens.
OIDC establishes the executing job identity; it is not a separate independent approval
review. A compromised trusted `main` workflow remains a root-authority compromise.
The authenticated operator fallback remains separately privileged and does not use OIDC.

Alternatives rejected: trusting caller hashes/context, restricting command names alone,
or a new permanent authorization service. A stored VM GitHub API token or broad cloud
credentials would add custody without improving this boundary. Claims and key format
follow [GitHub's OIDC reference](https://docs.github.com/en/actions/reference/security/oidc).

<a id="adr017-112-transfers-capture-holds-and-interrupted-deployments"></a>

### Transfers, capture, holds and interrupted deployments

Uploads, tooling installation and staging consumers share an exclusive transport lock,
preventing replacement between verification and use. Source/tooling archives reject
links, special files and `.git` paths before extraction; no approved current repository
file requires a symlink. Individually relative links are insufficient protection against
an escaping link chain.

**Refinement of D7:** capture requires private data services on the single project
network and rejects another running container mounting either volume. Disable restart
policies and persist original policies/container identities in `capture-intent.json`
before stopping services. Replace PostgreSQL HBA temporarily with network rejection
and only the container-local `cm_bootstrap` socket login; retain the original file in
the PG volume, reload and exercise TCP rejection. Existing client sessions refuse the
cut; do not exempt a caller-controlled `application_name`. Stop MinIO before the common
cut and PG dump, keep it stopped throughout both captures, and preserve encrypted
partial evidence on failure. Intent/hold writes sync both file and parent directory.
An interrupted process leaves the intent/fence/restart-disabled state for explicit
operator inspection, not automatic restart or a silent second capture.

Root/Docker administrators remain trusted: they can bypass HBA, edit tooling or write
the volumes directly and must not write during maintenance. No sample of sessions or
row counts is claimed to exclude a malicious host administrator. A successful ordinary
capture restores the connection policy and original restart policies; a pre-update hold
retains the fence and disables writer restart until authorized deploy or cancellation.
Failures of cleanup remain visible and preserve the intent. Partial evidence is never
deleted by acknowledgement pruning.

**Refinement of D4/D8:** persist a deployment-attempt marker before releasing the fence
or invoking `deploy.sh`. Any such attempt can change schema/data even if old container
IDs survive; subsequent resume/replay is refused and needs a Leader recovery decision.
A failed deployment independently checks containment. Verification findings retain the
hold; success archives it. A cancellation before any attempt restores policies, starts
the exact held containers and checks that they run.

<a id="adr017-113-actual-restore-qualification-and-publication"></a>

### Actual restore qualification and publication

**Refinement of D7/D10:** PostgreSQL PASS alone yields `+PG_RESTORE_TESTED`, which cannot
satisfy P9 or the qualified-point age/retention calculation. `+RESTORE_TESTED` requires
all four evidence fields PASS: PostgreSQL, MinIO boot, object recovery and IAM recovery.
The operator-authenticated receipt carries those results and the exact set/manifest
digest; both acknowledgement and deployment gates check them. An old suffix alone is
insufficient. Mechanism restore testing does not establish full-product F2/Q08 feature
acceptance, measured RPO/RTO or production readiness.

Capture records hashes of MinIO versions/delete markers, every readable object version's
payload, stat/metadata/tags, IAM user listing and server configuration. No object names,
content, credentials or exported configuration are added to the public manifest.
Active external identity/KMS/notification/policy endpoints are outside this qualified
topology and refused; bucket replication metadata is refused during archive validation.
MinIO's required runtime credentials are read only into private process memory for these
operations. Extra environment configuration remains a capture refusal.

The workstation restores PG with the captured image and F1 flags as a bounded migrator
(PUBLIC database rights revoked). With owner-only `minio_escrow` configured, authenticate
and inspect the complete tar in bounded memory (maximum 2 GiB, no links/special files),
restore numeric ownership/modes/ACLs/xattrs into a Docker local-driver **tmpfs** volume,
and boot the **identical captured MinIO image** as UID/GID 65532 on an internal network,
with no published port, initializer, pull or build. A helper holds the tmpfs mount until
the server mounts it, preventing unmount-induced loss. Compare the signed inventories;
prove the escrow application identity can list its approved bucket and cannot administer
the server. Required root credentials enter the Docker client environment by name-only
`-e` arguments; private container metadata is within the trusted local engine boundary.
Client credentials use stdin. Containers and tmpfs volume are removed afterwards.
Missing escrow never becomes full qualification. Actual memory/capacity/escrow custody
and separate external-dependency qualification remain production setup obligations.

Publication/prune share an exclusive workstation lock. An interrupted copy/upload can
reuse only byte-identical readback, never overwrite. Completion markers are deterministic
and written last. A ledger-committed point retries its acknowledgement after verifying
the independent/cloud copies. Adding full restore evidence may append a stronger record
for the same point without inventing a newer cut. A byte-verified additional destination
retains an existing full restore result. Ledger upgrades count as one point; a future
signed cut is rejected before publication. Qualified ages use signed `t_cut`, report
future cuts as clock errors and exclude partial restore results. Pruning considers
qualified points and verifies the newest independent copy and cloud components/marker
before deleting older eligible points; incomplete or untested newer points cannot evict
the last qualified point. Existing 3/7/4 classes and protected pre-update/manual points
remain unchanged.

<a id="adr017-114-tls-verification-and-network-cleanup"></a>

### TLS, verification and network cleanup

**Refinement of D11:** staging returns only after frontend restart, health, `nginx -t`
and served-leaf readback. The same checks run after challenge failure or an unknown
initial stop outcome (a failed Docker CLI call may already have stopped ingress). Mark replacement
before the first pair rename so an interruption between key/chain renames restores both;
verify recovery and report recovery failure separately. SAN comparison is exact.

Post-deployment verification checks top-level readiness, exact host port 443 and restart
policy, in addition to existing image/Flyway/TLS checks. Failed image-store discovery
refuses rather than assuming graphdriver. External deploy/verify findings fail the
workflow report. `verify` without a version correctly uses the current deployment.
NSG cleanup treats a failed lookup as unknown, verifies rule absence after deletion and
rejects priorities outside 100–4096. No real NSG rule was touched during remediation.

The CT17-P6 r9 predicate and final privilege matrix remain unchanged by remediation.
The live draft `v0.1.0-rc.1` manifest identifies source `1d0658a7215c2a3d3fed569738d522137989b666`
and tooling `e9d6da15b3fe4d581765d1c733abb70698dac779`; its source lacks r9. A separately
admitted new release is still required for V006→V009. No existing release was altered.

<a id="adr002-ct17i-scope--delegated_approved"></a>

## CT17.I-scope — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L206-L217).

Deployment documentation must separate planned topology, prerequisite contract/artifact checks, non-secret config, local build/Compose validation, deployment/access authorization, health/API/browser checks, evidence and recovery. Retain approved one-VM Docker Compose topology and existing service definitions; do not require provisioned MinIO to be a demonstrated file feature. Only real selected Auth/catalogue functions count externally; local mastery evidence remains separately reproducible. No deployment performed or authorized by this slice.

Rationale: Clear capability/evidence distinction prevents infrastructure-only progress being mistaken for a functional prototype.

Alternatives considered: Local Compose or mocks alone fail external prototype access; forcing full integrated advanced flow is unnecessary for initial-result evidence.

Owner: Infrastructure @tihh647-ui with Leader, Auth/Course/Frontend reviewers. Consumers: CT17, CT20, DP01, DP03, DO03. Checkpoints: ['DP01.I-config/I-provision/I-deploy', 'DP03.I-access/I-features'].

Deferred: Provider/VM/budget/credentials/TLS/public exposure/deployment authorization and operational execution.

<a id="adr002-ct17i-access--delegated_approved"></a>

## CT17.I-access — DELEGATED_APPROVED

Original record: [ADR002](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L218-L229).

Verification methodology only: independently access actual Leader-approved external HTTPS endpoint from outside developer LAN; check existing /actuator/health without details, real browser Auth flow/catalogue/detail, hidden-course404 and real server/PG evidence, English demo content, role protections and absence of leaked secrets. Record URL, revision/build, UTC+ICT timestamps, tester identity, actual role used, browser and redacted outcomes. Health alone is insufficient. Stop on wrong origin/TLS failure, credential/data exposure, incorrect role access, placeholder app or local-only endpoint. No hostname/access credentials/provider selected here.

Rationale: Independent outside-network feature verification directly checks lecturer accessibility without authorizing public exposure or handling real credentials.

Alternatives considered: Direct public DB/storage or HTTP bearer transport expands exposure; a loopback URL or shared screenshot does not establish lecturer access.

Owner: Infrastructure @tihh647-ui; Auth @duyduyit, Frontend @heizseung, Leader. Consumers: CT17, DP01, DP03, DO03. Checkpoints: ['DP01.I-config/I-deploy', 'DP03.I-access', 'DP03.I-features', 'DO03 deployment-evidence'].

Deferred: Actual endpoint, hosting/access/TLS/public data policy and external execution are Leader-reserved.

<a id="ct17-qualification-evidence"></a>

## CT17 qualification evidence and limits

ADR009's 10 November 2026 qualification is fixture/mechanism evidence under the Leader's expanded CP-033/034 delegation, performed by OpenAI Codex. The exact tested MinIO server and mc hashes remain bound in the cold-capture decision above. Q01/Q02 pass only the synthetic inventory and coordinated cut; Q04 preserves the tested version/delete-marker/metadata/IAM/multipart state on identical builds; CORS PUT returned `501 NotImplemented`, so no CORS-recovery PASS. Q05 passes framed empty/binary/16 MiB CMS payloads, wrong-key/corruption/truncation/producer failures and key recovery; no actual Keychain/offline-media availability is verified. Q06 is a local publication protocol model; Azure/RBAC/atomic cloud behavior is **NOT_RUN**. Q07 real RPO/RTO/cost/capacity and Q08 full-product/Flyway/feature recovery are **NOT_RUN**. Q09 covers local overlap/provenance/failure preservation only.

The first Q03 restore fixture granted database CREATE to the migrator and therefore was **not P6-qualified**. The original dump/history hashes remain historical; no retroactive P6 compliance is claimed. The Leader's “PR #233 Targeted P2 Remediation: PostgreSQL Q03 / P6 Compatibility” instruction authorized a new independent synthetic reproduction, completed 10 November 2026 at 09:39:59 UTC / 16:39:59 ICT, source `11cee7ed00c604f410535fb5897fcb03781bc983`, PostgreSQL 17.11 image config `sha256:43ebe9dbb13e6afd71c8e643f0d47c8ae2abd438f899088aa1bcc130410da74a`. The new fixture removes database CREATE/TEMPORARY, applies actual unchanged deployment role/grant/violation functions and V001–V006, and restores with `--no-owner --no-acl --exit-on-error`. All 75 positive/negative cases passed (13 positive, 50 permission denials, six policy rejections, six constraint rejections); source/target rows, structure, constraints, ownership and exact runtime matrix matched. Its synthetic digest table is **not Flyway-engine history**. The first attempt failed a case-sensitive Docker-cleanup assertion; after preserving that failure and reconciling the exact container, the corrected complete run passed, including observed resource absence.

| Evidence source | Integrity SHA-256 |
| --- | --- |
| Original `restore-result.json` | `5f678d62d085bce59fa470fb47d890ef3d1fdf3543103355db06c06d8a972c06` |
| Original `crypto-result.txt` | `476e1c7ddfc1810f5fd2506423f134c3340adc87eda694db39bd8e4a9c560527` |
| Original `publication-result.json` | `d09cbd699a71f24b6ec83304c252e43b2c22226bb61cda380fde63488ea97e50` |
| Original `tls-result.json` | `cf15cac17593eb53bcb665743b280030f91f7baf04bbfa514812173e74a42020` |
| Corrected `qualify.py` | `391db94ef1bff2f85b8d2b821fd511b22c5fff633aeff0c27ae1d7fa12f1b153` |
| Corrected `result.json` | `4b3ca367c0ae64ca94d10c7f413c1cd048e59fe613dce68bdb05484e899cc86c` |
| Corrected `commands.jsonl` | `0dcda799e66623f8bc30fa8c8007a4aa89eda8cfb598ad0fc99bd43e64c569d0` |
| Corrected 68,313-byte `postgres.dump` | `9fb8d496b12efd7a46c4e7f4427e45b395970a1d46ede2667c882b9e1d5f1634` |

Original evidence identifiers are `/private/tmp/codemastery-ct17-qualification-20261110/` and `/private/tmp/codemastery-q03-p6-20261110/`; current availability has not been reverified. [Original qualification and correction](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#9-continuation-attestation-delegated-selections-and-executed-qualification) retain the complete tool identities, failure/negative controls and journal provenance. Incompatible-version recovery, actual full-product F2/Q08 and real RPO/RTO/Q07 remain **NOT_RUN**; no cloud, production, financial, risk or deployment authorization follows.

<a id="ct17-leader-confirmations"></a>

## CT17 personal Leader confirmations

Original record: [bounded authority](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/009-ct17-final-runtime-recovery.md#L77-L91).

The authorizing instruction personally confirms **L1** retention of the existing
Azure VM; **L2** `codemastery.app`, intended origin **https://codemastery.app**;
**L3** @chi-thanh-nguyen as primary production operator, secrets custodian,
recovery decision authority and backup-key custodian; **L4** public website access
in principle **only after** applicable security/release/runtime/QA/deployment gates.
These selections require no reconfirmation. They do not verify a resource ID,
grant OS/cloud permissions, admit an image, fund resources or authorize exposure.

**L5** explicitly delegates selection of technical recovery-policy targets,
frequency, retention and qualification criteria. §4 uses that authority for design
targets, not a personal SLA, guaranteed outcome, actual incident data-loss decision
or spending commitment. Production restore remains separately authorized.


<a id="ct17-recovery-execution-gates"></a>

## CT17 recovery execution and acceptance gates

CP-033/034 r2 resolve technical approval, including the resource identity and credit-only/no-new-billable-resource policy. Before execution, refresh remaining credit/expiry and feasibility through Final, disk/workspace/capacity, configuration/grants, served certificate/renewal and exact Final-artifact admission. The dated 10 November supplied figures are not repeated as missing facts or treated as present funding guarantees.

Bind/provision the selected private destinations and independent device, authorize costs/grants, protect/recover real keys, implement and qualify actual timers/publisher/cloud fault handling, inventory actual MinIO external dependencies and requalify changed Final builds. Then execute F2, real Flyway/grants/features/security QA, representative capacity/capture/restore, both-copy point age and a whole-incident RTO drill before claiming recovery ready. Final artifact admission and residual-risk provenance remain separate. No technical mechanism remains unselected; no operational readiness, cloud permission or real restore is granted.

## CT17 release, readiness and recovery prerequisites

| Record | Authority and scope |
| --- | --- |
| Decision / revision | `CT17-INTERIM-2026-10-24-r2` P8–P10; `CT17-FINAL-2026-10-25-r1` F1/F2; operation gates from `CT17-P6-PRIVILEGES-2026-10-28-r1`. |
| Status | `DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED` for the named engineering slices only. |
| Authority | Leader's **“CodeMastery — Complete Interim Technical Contract Approvals (CT16, CT17, CT14)”** (24 October); **“CodeMastery — Consolidate Contract Approval PRs and Complete Eligible Final Technical Approvals”** (25 October); **“CodeMastery — PR #110: Delegated Technical Authority, Contract Approval & Complete Remediation”** (28 October). Codex acted as delegated technical decision-maker. |
| Scope | immutable release/acceptance interfaces, bounded PostgreSQL backup/restore, fail-closed coordinated-recovery qualification and operation-reference requirements. Actual recovery liability/data loss, real secrets/resource/cost/custody and execution are not granted here. |
| Supersession | F1/F2 resolve only their named earlier engineering deferrals. [CT17 recovery policy](release-and-deployment.md#ct17-recovery-policy) owns later ADR009 destination/crypto/cold-copy/scheduling decisions; [release admission](release-and-deployment.md#release-admission) and [SSH deployment](release-and-deployment.md#ssh-deployment) own ADR015/017. Their scoped amendments do not erase unaffected earlier constraints. |
| Original records | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L728-L981), [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L1354-L1378). |

### P8 — release transfer, persistence and restart behavior

Select build/verify outside the VM using existing Dockerfiles and reviewed locks;
package the resulting immutable images with Docker's native save/load archive
format, with a SHA-256 archive checksum and image content IDs/config/platform
record. For registry-sourced images also record registry manifest digests; a loaded
archive is not claimed to recreate a missing RepoDigest. Transfer through a
subsequently approved authenticated encrypted operator channel, verify checksum
and content identity before use, and never silently rebuild source on the VM.
This avoids requiring a new registry/account/service. No concrete image archive,
production base/storage image, transfer account or filesystem destination is
approved merely by this format decision.

Approve restart **unless-stopped** for long-running existing services and **no**
automatic restart for the one-shot storage initializer. Preserve named volumes;
no down -v, data reset or automatic conflict reconciliation. Require healthy
PostgreSQL, successful init and Flyway, then selected feature checks before readiness.
Do not hide migration/configuration failure behind container restarts: stop the
release on such failure. Startup dependency conditions are not runtime supervision;
process restart does not restart an unhealthy-but-running process. Verify actual
reboot behavior separately and ensure operator access before relying on it.

Image admission requires provenance, license, architecture, maintenance and
vulnerability review plus actual immutable identity. Do not promote local-only
MinIO/MC pins to production or certify future unbuilt Auth/Course artifacts.
Missing release artifacts are an implementation/evidence gate, not permission to
invent a production image or require personal Leader approval of every ordinary
image-engineering selection. Material exceptions remain Leader-reserved.

### P9 — logging and deployment-stop/rollback prerequisites

Use the existing prod structured console logging capability and safe ingress
status/route diagnostics. Exclude Authorization/password/token/credential values,
request/response bodies, sensitive query strings, rendered env/config and keys;
keep exception responses within CT18. Record revision/artifact/correlation/status
and redacted observed failures. No new logging service, log-retention value or
host log location is selected. Production debug/raw SQL/body logging is not a
shortcut to evidence.

Before a state-changing update, require verified schema/image compatibility,
preserved persistent state and an independently checked, restorable pre-update
recovery artifact under the operator's approved custody. If that prerequisite or
authority is missing, stop the update. Do not automatically restore or roll back
schema/data. An image-only rollback is eligible only with unchanged/compatible
schema/data and separate authorized operator action. Otherwise stop effects,
preserve evidence and obtain the required recovery decision. This approves
preconditions only: Final backup destinations/retention/RPO/RTO/restore execution
and operational liability are not decided or authorized.

### P10 — Interim acceptance and operational handoff

Infrastructure @tihh647-ui prepares separately authorized packaging/configuration
and reports init/migration/process outcomes; Auth @duyduyit, Course @TamiaoNguyen
and Frontend @heizseung supply actual producers and consumed-boundary evidence.
QA01 checks configured Auth/authorization/current account state; QA02 verifies
PostgreSQL queries/visibility; QA07 verifies real browser interactions; DP02 local
container evidence and DP03 independent outside-network HTTPS evidence remain
distinct. QA14 independently reproduces AD09's exact CT06/CT24/CT36 local oracles;
DO03 receives truthful selected-Minimum access/results for the report.
The Leader nominates the actual operator, tester and credential/access custodians;
CODEOWNERS assignment is not proof of their availability or execution acceptance.

The handoff identifies source/image/configuration identity, actual origin and
approved access, migrations/data provenance, UTC/ICT timestamps, tester/browser,
expected/observed results, failures and limitations. Verify real register/login,
locked/invalid authentication and approved role/resource cases, public list/detail
through PostgreSQL including hidden 404, secret-free English/responsive UI,
reload/expiry/logout races and nonpublic infrastructure. Do not invent a protected
API merely to demonstrate role denial. Health/screenshots/build success are not
substitutes, and local mastery is not claimed as deployed integrated Adaptive.
Use the existing independently documented browser protocol for Interim; no new
Final E2E journey, runner or academic submission is approved.

### F1 — PostgreSQL backup/restore payload and privilege mechanism

**Checkpoint CT17.final-pg-backup: APPROVE** PostgreSQL-native logical custom
archive backup, using pg_dump compatible with the deployed PostgreSQL 17 baseline,
and pg_restore into a separately authorized empty isolated target. Include the
application schema/data, sequences, constraints and Flyway history; no selective
business-table omission. Record server/client versions and archive checksum;
refuse incompatible/downgrade restoration. Do not use a live volume copy as the
PostgreSQL backup mechanism or introduce another database/service/backup platform.

Restore as the P6 bounded migrator with **--no-owner --no-acl --exit-on-error**;
provision the P6 runtime grants independently from reviewed provisioning inputs.
For custom archives no-owner is a restore-time choice, not a claimed pg_dump
ownership filter. Do not restore cluster-wide role/password dumps or grant
runtime DDL/administrative rights merely to make recovery pass. Actual target,
accounts/grants and execution authority remain reserved inputs. Treat archives
as confidential: domain password hashes/private data may be present. No archive
may be committed, published, sent to an unapproved destination or created without
an approved protected custody/encryption arrangement.

The database snapshot is internally consistent, not automatically synchronized
with MinIO. When claiming a full product recovery point, quiesce and drain all
application/background/admin writers to both stores, keep that write exclusion
through capture of the selected complete object/bucket/IAM/configuration state,
and record proof. If a writer cannot be bounded or the object-state mechanism is
unqualified, stop the *combined* backup claim. F1 independently approves the
PostgreSQL mechanism; it does not approve an unknown MinIO mechanism.

Alternatives: plain SQL is less suitable for inspectable selective restore;
physical PostgreSQL backup adds version/WAL/recovery tooling not currently needed.
Native custom archives reuse the approved database toolchain. Acceptance requires
archive readability and an actual isolated restore/constraints/history check;
a successful dump command alone is insufficient. This is an unexecuted technical
specification, not a backup, restore or recovery commitment.

Evidence: [PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html),
[pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html), current Flyway/
Hibernate configuration and P6 privilege boundary. Only PostgreSQL mechanics are
selected; no RPO/RTO/retention/destination or ownership of actual keys is selected.

### F2 — coordinated recovery qualification and release compatibility gate

**Checkpoint CT17.final-recovery-qualification: APPROVE** a fail-closed recovery
acceptance protocol and evidence interface. A candidate recovery set must identify:
source/configuration revision; image content identities/platform; database and
object-state artifact hashes; required bucket/IAM/configuration dependencies;
Flyway versions/checksums; UTC capture interval and write-quiescence evidence;
required secret/key custody references without values; isolated validation results
and operator authorization reference. No new tracked manifest file/path is added.

Rehearse in an isolated, nonpublic instance of the existing stack against copied
artifacts, not the live database/volumes. Verify hash integrity, schema/history and
privileges, object/reference integrity under effective owning contracts, private
storage/access, and the applicable approved Auth/Course/other feature cases.
Background or business effects must not escape the rehearsal; no event replay,
new notification delivery or synthetic public security-probe endpoint is invented.
An unavailable feature test or missing object dependency is recorded as a failure/
limitation, never as a passed complete-product recovery.

A candidate application image must be compatible with the restored/current schema
and data. Image rollback cannot undo migrations. On unknown compatibility,
partial capture, missing keys, failed restoration, unexpected grants or incomplete
feature verification, stop release/recovery and preserve evidence. Only a
separately authorized operator can enact an approved compatible image change or
restore. Never restore over newer state or accept data loss automatically.

Alternatives: independent uncoordinated copies cannot establish a cross-store
recovery point; a health-only drill cannot establish data/security recovery.
The selected protocol produces explicit, reproducible acceptance inputs without
automatic rollback or another operational service. Infrastructure coordinates
technical execution; data/feature owners validate their artifacts, QA records
observed results and the Leader retains actual recovery authorization/custody/
liability choices. No test result or operator nomination is fabricated here.

### Operation authority and packet-filter evidence

| Subcommand | State changed | Required non-secret authority/evidence references |
| --- | --- | --- |
| `preflight` | None (read-only) | None |
| `load` | Host image store only (release artifacts) | `--deployment-authorization` (**new**); the archive SHA-256 and identity are verified before loading |
| `provision` | PostgreSQL roles/grants, PostgreSQL/MinIO containers, MinIO initializer state | `--provision-authorization`, `--initializer-qualification` |
| `deploy` | Roles/grants again (provision and hardening), backend, frontend and public ingress | `--provision-authorization`, `--deployment-authorization`, `--public-exposure-authorization`, `--packet-filter-verification`, `--initializer-qualification` |
| `all` | All of the above | The union of the above |

On a host with existing project containers or volumes, every state-changing
subcommand also requires the P9 update attestations and `--update-authorization`.
`load` now requires the deployment reference because it is the first deployment
step that changes the host. References record separately made Leader or operator
decisions. The script cannot verify them and never treats them as approval.

For B2, the script verifies from Docker Engine state that only the frontend
publishes, exactly container `8080/tcp` to host 443, on the declared non-loopback
address or all addresses, without publish-all or host/container network modes. The
deployment record lists the actual bindings. Host packet filtering, including
Docker's forwarding path, and SSH source restrictions are outside what the script
can observe. They require the operator evidence reference and the DP03
outside-network scan, and the record marks them NOT_VERIFIED. No address, firewall
rule or SSH grant is selected here.

### Rationale, reserved decisions and verification

P8 avoids a new registry/account/service while preserving identical off-host-built artifacts. P9 makes verified recovery and compatibility prerequisites explicit rather than authorizing automatic rollback. F1 reuses PostgreSQL-native custom archives; plain SQL and physical/WAL backups were not selected. F2 rejects uncoordinated cross-store copies and health-only recovery proof. Technical approval, protected integration, producer readiness, independent acceptance and operation authorization remain distinct.

Final resources/custody/exposure and RPO/RTO/retention/frequency/destinations must be read with later scoped ADR009 decisions. Their original 25 October unselected status is historical, not permission to ignore later approvals. Feature-specific load/recovery assertions and Final external/E2E allocation remain consumer/integration obligations. Restore failure, unknown compatibility, partial capture, missing key, unexpected grant or incomplete feature verification stops release/recovery; newer state is never overwritten automatically.

## DP01 TLS path binding

| Record | Authority and scope |
| --- | --- |
| Decision / revision | Leader's 31 October 2026 **“CodeMastery — PR #118 Independent Review Remediation”**. |
| Status | exact location/mapping `LEADER_APPROVED`; no other actual custody/access/exposure authority follows. |
| Original record | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2313-L2335). |

### Decision and constraints

The Project Leader/Owner @chi-thanh-nguyen explicitly approved these exact DP01
Interim bindings in **“CodeMastery — PR #118 Independent Review Remediation”**,
31 October 2026 (ICT):

| Binding | Approved value |
| --- | --- |
| Repository Compose override | `infrastructure/vm/docker-compose.vm.yml` |
| VM TLS serving directory (B3 source) | `/etc/codemastery/tls` |
| Frontend container TLS mount target (B3 target) | `/etc/nginx/tls` |
| Mount | Read-only directory bind. Nginx keeps running as the non-root UID 101, and the private key keeps UID 101 ownership and mode 0400 (B3). |

This is the location approval that P5 (existing configuration responsibilities
only; certificate/key mounts remain Leader inputs) and B3 (a directory bind "after
its actual source/target location is approved") left open, for these exact paths
and this mapping only. It approves no other host path, runtime secret or env-file
location, operator identity, provisioning, deployment, public exposure, renewal
automation or architecture change. It is not a GitHub review: CODEOWNERS
(`/infrastructure/` covers the override), last-push approval, required checks and
protected merge still apply. [The repository structure](../repository-structure.md#bounded-dp01-vm-compose-override-addition)
records the tree addition.

## MinIO Client source and distribution obligations

| Record | Authority and scope |
| --- | --- |
| Decision / revision | PR #132 project-built `mc`, adopted under the Leader's 3 November **“PR #132 Final Security Remediation and Delegated Technical Authorization”**, with second-pass source/notice corrections. |
| Status | authorized engineering remediation; legal clearance and exact-image security admission remain separate. No general legal determination is asserted. |
| Scope | the modified AGPL-3.0-or-later `mc` and any image/archive conveying it. The release pipeline must retain the same-revision Corresponding Source, rather than treating a later rebuild as sufficient custody. |
| Original record | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L4145-L4278). |

### Decision and constraints

Facts: `mc` is distributed under the GNU Affero General Public License version 3;
its source files say "either version 3 of the License, or (at your option) any
later version". The project-built binary is a modified version (dependency
versions changed). AGPL section 6 requires that conveying the object code is
accompanied by, or offers access to, its Corresponding Source, which covers the
build scripts; section 5(a) requires a prominent, dated modification notice;
section 13 concerns users interacting with a modified program over a network, and
`mc` here is a one-shot client with no network-facing interface of its own.

Required source package and image notices:

- The Corresponding Source archive, produced by the same Dockerfile and revision
  that build the image, and the binary's only source input. It holds the `mc`
  tree with its changed `go.mod`/`go.sum`, `dependency-changes.diff`, the 100
  module zips the linux build loads (each module's own licence and notice files
  inside), the README with the dated modification notice and the offline build
  command (Go image pinned by digest), and, since the second pass, the
  Dockerfile itself, which fetches, builds and installs the binary.
- In the image, `/usr/share/doc/mc`: `mc`'s `LICENSE` (the AGPL text), `NOTICE`
  and `CREDITS`; the archive's `README`; `BUILDINFO`, the binary's embedded
  module list with checksums; `THIRD_PARTY_NOTICES`, the Go standard library's
  licence and every linked module's licence, notice and patent files
  (`minio/colorjson` and `minio/filepath` have none and carry Go's BSD licence
  in their file headers); and, since the second pass, `SOURCE`, which names the
  exact archive (SHA-256) the binary was built from and how to regenerate it from
  the public repository. The image label `org.opencontainers.image.licenses` is
  `AGPL-3.0-or-later`.

Second-pass review, gaps found and fixed: the image did not say where its
Corresponding Source is (now `SOURCE`, with the archive hash); the archive did not
contain the script that installs the binary into the image (now the Dockerfile);
the README named the Go image by tag only (now by digest); and the notice
collection had swept in five non-notice files (`license.go`, `license_gen.go`,
`license_gen_test.go`, `licenseheaders.py`, `LICENSE.minisig`), which the
filename filter now excludes. Re-verified: the exported archive equals the one
recorded in the suite, the binary built offline from it with the README's
command is `025691d4…`, and the licences of the linked modules are MIT (51),
Apache-2.0 (35), BSD (18), MPL-2.0 (2), the Unlicense (1), LGPL-3.0 with a
static-linking exception (`juju/ratelimit`) and AGPL-3.0 (`minio/madmin-go`,
`minio/pkg`), with no licence found that forbids combination with AGPL-3.0.

Source-provision procedure: when the initializer image, or a release archive
containing it, is given to anyone outside the build host, export
`mc-source.tar.gz` from the same revision with the
[release guide](../release.md), check that its SHA-256 equals
both `INIT_MC_SOURCE_SHA256` and the value in the image's `SOURCE`, and provide it
alongside the image, or from the same place at no further charge, for as long as
the image is distributed. Rebuilding the archive later depends on GitHub and
`proxy.golang.org`, so the exported copy is the one to keep. The licence defines
conveying as propagation that lets other parties make or receive copies; running
the image on the project's own VM without handing over a copy is not that.

Not established: this is an engineering record, not legal advice or clearance.
The Go toolchain and standard library are not in the archive; they are pinned by
digest and publicly available, and the licence's System Libraries and
general-purpose-tool exclusions may cover them, but that reading is not
confirmed. Whether a given release or course submission conveys the image, and
whether the procedure satisfies every obligation, need a legal or Leader
determination.

### Artifact identity and verification

The adopted recipe fetches full `minio/mc` commit `7394ce0dd2a80935aded936b09fa12cbb3cb8096`, applies reviewed dependency raises, verifies `go.mod`/`go.sum` and checksum-database correspondence, exports the exact modified tree/dependency zips/build script, and builds offline from that archive. The qualified historical binary SHA-256 is `025691d43adb653c6ce34723c76450153f2c024bfa232edaca6906fe3e221809`; the second-pass Corresponding Source archive SHA-256 is `a42400d4703c265258952b44bfd997a53dcca55bf47b691f48a1f2f483e98b50`. The earlier archive `ed6f972e23de4074221d1e71436ea32932d9c83eb24c728417bf4b98ddb98d11` predates Dockerfile/fuller README additions and is not interchangeable.

The initializer identity suite rehashes every layer, requires the four-layer layout and no whiteouts/old `mc` bytes, compares the cleaned pinned filesystem entry-by-entry, and checks only the allowed binary/notices/script additions against recorded hashes/modes. Source/binary reproducibility does not establish reproducible image IDs. A Go/toolchain/base or dependency change requires its own current source archive, hashes and requalification. [Release admission](release-and-deployment.md#release-admission) governs actual packages, attestations and trust.

## Security qualification and admission boundaries

| Record | Authority and scope |
| --- | --- |
| Authority | Leader-directed DP01 qualification and remediation, 31 October–26 November 2026; no generalized production acceptance is inferred from any source merge or scanner count. |
| Original records | [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L2673-L4728), [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L4949-L5060), [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5340-L5660), [Original record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#L5682-L5817). |

### Decision and constraints

Use the exact candidate → qualification → security admission → release-promotion separation, as refined by ADR015 A1/A2. Qualify immutable platform/identity, license and maintenance evidence, functional suites, SBOM/provenance and both scanner modes with recorded versions/database dates; repeat admission-sensitive checks against the admitted artifact. A mutable tag, package metadata, zero scanner count, signed image-assembly attestation or source ancestry alone is not binary correspondence, vulnerability absence or admission.

MinIO Community upstream archival, modified/unreproduced Chainguard binary provenance, `CVE-2026-113466` mitigation and OpenPGP reachability uncertainty retain their stated limits. The old Golithus local baseline is not promoted merely by compatibility tests. First-time clean-volume server qualification does not qualify migration of root-owned existing MinIO state to UID 65532. Current volume identity, matching qualified capture and separate migration authority are required.

Package pins are reviewed selections, not availability promises: signed stable indexes can retire revisions. Fail closed; review and qualify replacement versions on affected architectures/consumers with the normal release scan. Do not replace exact pins with floating upgrades, disable signature/TLS checks, suppress vulnerabilities, retry a deterministic package-resolution defect or add an unapproved package service. PostgreSQL major/runtime semantics, byte-clean layers and glibc/musl foreign-volume refusal remain unchanged by bounded same-ABI package repairs.

Maven distribution verification and project-dependency availability are separate. Docker uses the digest-pinned Maven donor with independently verified normalized distribution tree, offline integrity verification before execution, and one package lifecycle. Host wrappers require exactly one declaration of both lowercase SHA-256 archive pins before any extraction/cache selection; upstream unpinned/mvnd modes are unsupported. Warm extracted caches retain their documented local trust boundary. Resolver retries are bounded; negative/past Retry-After can be immediate. Source-free dependency caching is an optimization inside the trusted Actions/BuildKit boundary, not artifact qualification or proof of trusted executable bytes; no broad cache restore prefix, host credentials or runtime secret enters it. Cold/missing/changed graphs still require the network.

### Material evidence and unresolved limits

Historical security tables and negative-control details remain at the pinned original; they are not rolling current scan results. The 23 November locally rebuilt five-image set had 37 distinct findings (0 CRITICAL/HIGH, 31 MEDIUM, 5 LOW, 1 UNKNOWN), unaccepted by that remediation. The 26 November frontend scan instead recorded MEDIUM `CVE-2026-132779` on unchanged Nginx `1.30.7-r1`, fixed version listed as `1.30.8-r0`; its qualified update or exact-artifact disposition remained separate. Do not carry either dated result forward as a current clean bill of health.

CI/operator reliability repairs do not alter required checks, artifact admission, release authority or deployment policy. The dated E2E WebKit overflow failure was after file operations (377 px document vs 360 px viewport), not another storage 500; no assertion was weakened. Negative controls and failed-run boundaries remain relevant verification evidence in testing's concise evidence catalogue and pinned originals, not new contract approvals.

## Related records

[Current guides](../deployment.md) · [Decision index](README.md)
