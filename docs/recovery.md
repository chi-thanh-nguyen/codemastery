# Recovery

## Overview and scope

This runbook covers coordinated PostgreSQL/MinIO recovery points, independent
custody, qualification, retention and the choice between rollback and restore.
[Runtime and storage decisions](decisions/runtime-and-storage.md) and
[release and deployment decisions](decisions/release-and-deployment.md) own ADR009
r2 and ADR017's scoped refinements. [Deployment](deployment.md) owns updates and
holds; [Release](release.md) owns immutable artifacts. Procedures describe repository
tooling; execution, measured recovery objectives and operational acceptance require
their own evidence.

## Prerequisites and authorization boundaries

For V014/Auth email, keep registration and recovery admission closed after restore
until an authorized operator retires restored reset capabilities, registration
challenges and refresh sessions/tokens, rotates the independent OTP key, and
reconciles provider usage lost since the captured ledger. A safe reconstruction
must not reset reservations to zero or replay mail; exhausted/unknown budgets stay
closed pending reconciliation. A pre-V014 binary accepts unverified registration
and is not an approved rollback target. Use a compatible forward fix or an
explicitly authorized coordinated restore with the existing schema/image gates.
Restore qualification and matching row counts alone establish none of these
post-restore security/admission conditions.

| Prerequisite | Required evidence or boundary |
| --- | --- |
| Authority | Separate capture/setup, update, destructive restore and data-loss decisions as applicable. No automatic restore or overwriting newer data. |
| Recovery objectives | ADR009's 24-hour RPO and 48-hour RTO are design targets; capture every eight hours is a selected mechanism, not a measured guarantee. |
| Writer exclusion | Approved single-VM topology and common cut; trusted root/Docker administrators must not write during maintenance. |
| Artifact identity | Exact captured PostgreSQL/MinIO images, migration inventory, volumes, configuration dependencies and tooling; images available locally before isolated testing, no pull/build during restore. |
| Independent custody | Leader workstation and recipient key/passphrase custody outside the VM; separate offline key/passphrase copies. A sole on-VM copy does not survive VM loss. |
| Cloud destination | Azure Blob Hot/LRS design needs actual storage account/container/RBAC/cost authorization; absent configuration, only independent-workstation-copy status can be claimed. |
| Secrets | Runtime identities/configuration and MinIO escrow are private recovery dependencies, never public manifest contents or Git files. |

An image-only rollback requires compatibility with current schema/data. It cannot
undo Flyway migrations. A forward fix or coordinated restore after an attempted
update requires a Leader decision, verified point and acknowledged loss boundary.

V010 is the first notification migration that a release built before it cannot
run against, and V013 is the same boundary for a release built before V013. Before
such an update, qualify the pre-update recovery point and its matching release.
Once the migration has committed, including interrupted V010/V011 states, restore
service with a compatible forward release or an explicitly authorized coordinated
restore of that point. Do not remove columns, change migration history or relax the
schema/privilege gate to make an image rollback pass.

## Scheduled publication and cloud configuration

Use a clean committed tooling checkout for the per-user publisher LaunchAgent;
render its template with the actual checkout/home and include Docker Desktop's
`/usr/local/bin` in `PATH`. Keep the workstation awake, unlocked, network-admitted
and its Entra login valid. Inspect `ledger/publisher.log`, launchd's last exit code
and `recovery.py status`; an invocation interval of 900 seconds is not a recovery
guarantee. Keychain/token/restore failures must not advance acknowledgement.

Set private `restore_test.postgres_image` to `"captured"` to select each verified,
producer-signed point's exact PostgreSQL image, including retained predecessor
points. A pinned image remains supported. Missing images fail qualification;
the publisher never pulls or builds during restore.

Before preparing an update, download its admitted draft assets with `gh release
download` and cache their images on the workstation:

```bash
python3 infrastructure/vm/host/recovery.py cache-release <package-directory> \
  --version <release-version> --tooling <exact-clean-release-tooling-checkout> \
  --source <exact-clean-release-source-checkout> --recovery-store <VM-image-store>
```

Use the VM's `image_store` from Deployment's Plan (`containerd` or `graphdriver`),
and cache both the currently installed release and the update. The Plan operation
does not deploy the application, but its driver installs the selected tooling
revision on the VM before returning JSON; obtaining it requires that separate
authorization. `check-images` below is the read-only workstation step.
`cache-release` copies the flat package into an owner-only temporary directory,
authenticates that snapshot's `release.json` before running the release's own
online verifier, checks its complete package/admission and archive, then loads
identical images under manifest-specific recovery tags. Verification, rewriting
and loading consume that private snapshot; changes to the input package cannot
replace verified bytes. Links and special package files are refused. Both source
and tooling checkouts must stay clean and under trusted operator control.

`CACHED` requires the VM store's exact image IDs to resolve locally as themselves.
A different store's config/index ID is not a substitute; an incompatible engine
refuses before loading. Keep a compatible local engine and all images needed by
retained points; do not switch stores or delete predecessor images to make a
candidate pass. Existing release tags, packages and images remain intact. The
command neither deploys nor changes publisher configuration.

Before **Prepare**, save a fresh Plan response from the pinned operator SSH path
and check the current PostgreSQL, MinIO and MinIO-client IDs on the workstation:

```bash
python3 infrastructure/vm/host/recovery.py check-images --plan <saved-VM-plan.json>
```

`AVAILABLE` means those exact current IDs resolve locally without pull/build; it
is not a restore receipt or deployment authority. A candidate's cache result alone
does not establish predecessor availability. Repeat this read-only check if the
VM images or workstation engine change, and retain images referenced by older
signed points. Do not take a maintenance hold after a failed check.

An offline VM or unavailable Azure authentication remains a failed publication
attempt with both-copy ages from the local ledger reported and no acknowledgement.
Configured Azure without a qualified point is `MISSING`, including offline;
`NOT_CONFIGURED` means no destination was configured and no cloud point exists.
`status` needs no Azure login/network and exits nonzero for `MISSING`, `BREACH` or
`CLOCK_ERROR` in either copy. These ages are recorded custody evidence, not live
Azure availability; a missing capture or expired cloud point cannot become success.

The approved cloud target is private `cmrecovery1391772534/recovery`, East Asia,
Hot/Standard_LRS. In private `config.json`, set `azure.account` and `azure.container`;
use Entra data access scoped to the container, HTTPS/TLS 1.2+, shared-key/public
access disabled and network default deny except the current operator IP. Store
only ciphertext, signed manifest and completion marker there. Preserve independent
workstation custody; the VM deployment identity has no storage permission.

The [Leader-approved target](decisions/release-and-deployment.md#delegated-readiness-hardening--5-december-2026)
is USD 1/month. Resource-filtered budget
`codemastery-recovery-monthly` tracks that amount through 1 December 2027 without
notifications or a hard spending cap. Review Cost Management usage and renew the
budget before expiry; obtain approval before increasing cost or retention scope.

After full independent/cloud restore receipt and the staging TLS challenge pass,
enable the respective VM timers. `timers enable` refreshes their service/timer files
from installed tooling and restarts the selected timer. Before enabling capture,
verify Azure's effective shutdown and record it in `ops.conf.shutdown_utc`; a missing
or malformed value is refused at enablement and capture execution. When upgrading
tooling on a host with capture already enabled, verify that recorded shutdown and
run `sudo codemastery-ops timers enable --unit codemastery-capture.timer` to replace and
restart the installed units; `install-tooling` alone does not refresh them.
Capture retains eight hours at 05:00/13:00/21:00
UTC, avoiding the existing 00:00 shutdown; TLS checks run at 03:30 UTC. Keep
`ops.conf.shutdown_utc` synchronized with Azure: the VM refuses capture/prepare/
deploy within two hours of shutdown, including a late persistent invocation.
Monitor skipped/failed services and qualified point age after boot. Do not infer
RPO/RTO acceptance or offline-key custody from timer enablement. Current execution
evidence and limits are in [PR #349](https://github.com/chi-thanh-nguyen/codemastery/pull/349)
and the private ledger; do not copy set inventories into this runbook.

## Operational workflow

### Recovery custody and qualification

One-time setup requires separate authorization. On the Leader workstation:

```bash
# macOS: select the installed OpenSSL 3 path explicitly when needed.
export CODEMASTERY_OPENSSL=/opt/homebrew/opt/openssl@3/bin/openssl
python3 infrastructure/vm/host/recovery.py init-workstation

python3 infrastructure/vm/host/recovery.py trust-producer <producer-public-key.pem> \
  --fingerprint <independently-verified-sha256>
```

Keep this OpenSSL 3 selection for subsequent recovery commands. For scheduled
publication, set `CODEMASTERY_OPENSSL` to the installed OpenSSL 3 path in the
publisher [LaunchAgent template](../infrastructure/vm/host/launchd/app.codemastery.recovery-publisher.plist)'s
`EnvironmentVariables`; a shell export does not configure launchd.

`~/CodeMasteryRecovery` is owner-only. The recipient is RSA-3072 with encrypted
PKCS#8 private key; the login Keychain service is
`codemastery-recovery-recipient`. Copy the encrypted key and passphrase to separate
offline media. Pin the producer public key through independent authenticated
operator evidence; a key supplied beside a set is not its trust anchor.

Runtime credentials/configuration are separate from data recovery points. A runtime
file export requires explicit authorization for its payload and destination. Keep
the authorized recipient-encrypted snapshot in owner-only independent custody,
verify authenticated decryption without persisting plaintext, and refresh it after
credential changes. It neither qualifies a data point nor proves offline custody.

Use `config.json`'s actual operator transport, producer fingerprint and
`restore_test` configuration. `postgres_image` must be the captured server image
identity. `minio_escrow` names an absolute owner-only JSON file from authorized
custody with `root_user`, `root_password`, `app_user`, `app_password`, `bucket`.
The helper image must be locally available and provide GNU tar (default
`ubuntu:24.04`). Never invent credentials, print the escrow or commit it.

TLS renewal eligibility uses the exact certificate expiry (at most 30 × 24
hours remaining), rechecked with the freeze under the shared operation lock.
Only an admitted renewal passes `--force` to acme.sh; this prevents its separate
schedule from skipping a due challenge after ingress stops. Operator `--force`
and staging still respect the freeze. A validated production issuance is retained
in root-only `/var/lib/codemastery/tls/pending.json` (0700 directory, 0600 file,
including its private key) until installation, frontend health, nginx and trusted
served-leaf readback pass. A local failure restores the previous pair and keeps
that pending issuance. Under the same lock and freeze gate, retry revalidates its
provenance, origin, installed/issued leaf identities, key match, SAN, trusted chain
and validity above 30 days, then installs the same private snapshot without ACME.
Loose files in `renewal-staging` alone never authorize reuse. An interrupted success
whose issued leaf is already installed completes readback and pending cleanup only
with a running frontend: it checks the installed pair bytes, health, nginx and trusted
served leaf without stopping ingress, reinstalling the pair or calling ACME. A failed
check preserves the pending record and leaves ingress untouched. If interruption
leaves ingress stopped, `tls-renew` refuses
without restarting it and preserves pending state; the operator must escalate to
the Project Leader for a separately authorized recovery decision before retrying.

An ACME failure/timeout or failure before the issued pair is fully validated leaves
an unconfirmed-outcome marker, because CA issuance may already have happened.
Invalid provenance, unsafe custody, an expired/near-expiry pending pair or an
unconfirmed outcome refuses before another outage/challenge, including `--force`.
Before a production attempt, verify `/etc/codemastery/renewal-staging` is owned by
the tool's user (root) with mode 0700, its key is 0600 and its chain is 0600 or 0644;
both files must be regular, root-owned and single-linked, with operator-controlled
ancestors. Output that fails custody or pair validation retains an unconfirmed marker.
The production pending-state directory is checked before stopping ingress; unsafe
custody refuses without creating an unconfirmed-outcome marker or calling ACME.
Both replacement files are synced before rename and the TLS directory is synced
after both renames. Successful readback and durable installed pair precede pending
cleanup, including when completing an interrupted success.

The operator must reconcile private ACME output and issuance evidence under the
operation lock before resolving that state; do not print the record, discard it
merely to retry, or infer production provenance from file existence/expiry. Repairing
a launch/configuration failure alone does not clear the marker. This runbook defines
no marker-clear or promotion procedure: preserve the record and private output, and
escalate to the Project Leader for a separately authorized recovery decision.
Production renewal, including `--force`, remains blocked until that reconciliation;
this instruction grants no service restart, state mutation or new issuance authority.
Staging uses a separate throw-away home and cannot create or consume production
pending state. Pair rollback, private temporary-file cleanup and served-leaf readback
remain required. These local fixtures do not qualify real production ACME/VM behavior.

Bootstrap installs capture/TLS-renewal timers disabled. Actual VM staging renewal
and capture/publication qualification must precede their separate enablement.

### Capture a consistent recovery point

For a separately authorized manual capture, the existing operator entry point is:

```bash
sudo codemastery-ops capture --kind manual
```

For an update, use Deployment's `prepare`; it captures a pre-update point and
holds frontend/backend stopped until acknowledgement and authorized update.
The shared exclusive operation lock prevents capture/update/renewal overlap.

1. Validate private data services on the single project network and reject any
   other running container mounting either volume. Persist original container
   identities and restart policies in durable `capture-intent.json` before
   stopping writers; disable their automatic restart.
2. Fence PostgreSQL network writes through temporary HBA rejection, retaining the
   original file and allowing only trusted container-local `cm_bootstrap`
   maintenance. Reload and prove TCP rejection. Existing sessions refuse the cut;
   a caller-controlled application name is never an exemption.
3. Stop MinIO before the common cut and PostgreSQL dump, retaining it stopped
   throughout both captures. Stream `pg_dump -Fc` using the captured server's
   compatible client and an opaque cold GNU-tar copy of the entire MinIO volume,
   preserving numeric ownership, modes, ACLs and xattrs. Independent live copies
   are not a cross-store consistent point.
4. Encrypt without writing plaintext to disk. Record signed cut/time/volume/image
   identities, tool versions, Flyway history, row counts, lengths/hashes,
   fingerprints, exclusion and dependency evidence. MinIO inventories cover
   versions/delete markers, payload hashes, metadata/tags, configuration and IAM;
   public manifests contain no object names/content or credentials.
5. Sign the manifest and publish the complete set directory atomically. Ordinary
   successful capture restores connection/restart policies and prior services;
   pre-update capture retains HBA fence and stopped-writer hold. Preserve intent,
   encrypted partial evidence and visible cleanup failures after interruption.

Selected encryption is CMS AuthEnvelopedData AES-256-GCM with RSA-OAEP/SHA-256
recipient and `CMREC1` framing, plus RSA-PSS/SHA-256 producer signature. Hashes
alone prove neither origin nor confidentiality. Keys never travel in argv/logs;
OpenSSL children receive a safe noninteractive stdin and passphrases by descriptor.

### Publish and acknowledge

On the authorized workstation:

```bash
python3 infrastructure/vm/host/recovery.py publish
python3 infrastructure/vm/host/recovery.py status
```

The publisher pulls through pinned operator SSH, verifies exact listing,
independently pinned producer/signature and every length/hash, authenticates and
decrypts components, then performs configured isolated restore qualification.
It retains an owner-only independent copy and, when authorized/configured,
conditionally creates Azure components with full readback and `COMPLETE.json`
last. ADR017 refines ADR009's proposed VM-managed-identity staging to SSH pull;
the VM cannot write known-good cloud history. The monotonic off-VM ledger commits
before acknowledgement. Lost acknowledgement can be retried only after validating
byte-identical independent/cloud copies; existing material is never overwritten.

Deployment requires the exact held set/manifest digest and full restore receipt.
`+PG_RESTORE_TESTED` alone cannot satisfy P9, qualified-point age or retention
advancement. `+RESTORE_TESTED` requires all four PASS fields: PostgreSQL, MinIO
boot, object recovery and IAM recovery. A suffix without those fields is unsafe.

### Verify and restore-test

```bash
python3 infrastructure/vm/host/recovery.py verify <set-directory> \
  --manifest-sha256 <expected-manifest-sha256>

python3 infrastructure/vm/host/recovery.py restore-test <set-directory> \
  --postgres-image <captured-image-id> --minio-escrow <absolute-escrow-path> \
  --helper-image <locally-available-gnu-tar-image>
```

These are isolated qualification operations, not production restore. PostgreSQL
decrypts into disposable tmpfs and restores under the bounded non-superuser
migrator with `--no-owner --no-acl --exit-on-error`, PUBLIC database rights revoked,
then compares Flyway history and every table count. MinIO archive validation is
bounded to 2 GiB and refuses links/special files or unsupported external/replication
dependencies. Restore preserves numeric ownership/modes/ACLs/xattrs in local-driver
tmpfs, boots the identical captured image as UID/GID 65532 on an internal network
with no published ports/initializer/pull/build, and compares signed inventories.
The helper keeps tmpfs mounted until MinIO takes it. Verify application bucket
access and denied administration; remove owned containers/tmpfs afterwards.
Missing escrow supplies at most PostgreSQL-only qualification. Additional external
identity/KMS/notification dependencies need their own qualified recovery design.

### Retention and deletion

Explicit pruning shares the publisher's workstation lock. Review the selected
points before the separately authorized deletion:

```bash
python3 infrastructure/vm/host/recovery.py prune
# Apply only after reviewing the output and receiving applicable deletion authority.
python3 infrastructure/vm/host/recovery.py prune --confirm
```

Keep the newest three intraday points, newest per UTC day for seven days, newest
per completed ISO week for four weeks, all protected pre-update/manual points
until explicitly released and the newest point always. Only qualified independent
points advance the window; verify the newest independent/cloud components and
completion marker before deleting older eligible history. Failed/newer unqualified
captures never evict the last known-good point. Interrupted evidence is not pruned
as acknowledged history. No “delete after successful backup” rule exists.

## Verification

Verify writer exclusion/common cut, authenticated encryption and pinned signature,
exact manifests/images, independent custody, full PostgreSQL/MinIO object/IAM
receipt, publication readback/marker, acknowledgement and original hold identity.
Measure actual recovery end to end against Q01–Q09 before claiming RPO/RTO or
product acceptance; mechanism tests do not prove restored application behavior.
Qualified age uses signed `t_cut`, warns at 16 hours and breaches above 24 hours;
future cuts are clock errors, never fresh points. The workstation must be on,
unlocked and network-admitted for its 15-minute publisher schedule.

## Failure handling and troubleshooting

| Failure | Safe response |
| --- | --- |
| Interrupted capture/unknown stop | Preserve intent, encrypted partials, original HBA and policies; inspect exact prior state under operator authority. Never restart blindly. |
| Hash/signature/decryption mismatch | Reject the set; retain evidence and last qualified history. |
| PostgreSQL-only test | Fix actual custody/image/MinIO qualification prerequisites; do not relabel as full restore. |
| Incomplete copy/cloud marker/ack | Verify byte-identical retry and readback; do not overwrite or prune known-good points. |
| Attempted deployment | `resume` is no longer cancellation; schema/data may have changed despite surviving IDs. Obtain the Leader's recovery decision. |
| Unknown compatibility or newer data | Stop writes; choose authorized forward fix or verified coordinated restore with explicit loss disposition. |
| Clock/workstation/lock failure | Report actual age/error; preserve history, never synthesize a new cut or success. |

## Limitations and related references

The retained November operator records report disabled timers and no measured
production recovery exercise. Cloud cost/RBAC, offline key copies, actual capture
duration, workstation availability, reboot behavior and independent product/Q08
acceptance must have their own evidence. A successful rc.2 deployment is not a
recovery drill. See [dated deployment evidence](deployment.md#recorded-rc2-deployment--24-november-2026),
[Testing](testing.md) and the owning decisions for exact authority and residual
risks. Production restore is never inferred from these commands or executed
automatically by the deployment driver.
