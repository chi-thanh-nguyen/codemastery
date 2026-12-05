# Recovery

## Overview and scope

This runbook covers coordinated PostgreSQL/MinIO recovery points, independent
custody, qualification, retention and the choice between rollback and restore.
[Runtime and storage decisions](decisions/runtime-and-storage.md) and
[release and deployment decisions](decisions/release-and-deployment.md) own ADR009
r2 and ADR017's scoped refinements. [Deployment](deployment.md) owns updates and
holds; [Release](release.md) owns immutable artifacts. These procedures describe
source at `490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`; they do not establish actual
capture/restore execution, measured recovery objectives or operational acceptance.

## Prerequisites and authorization boundaries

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

## Setup and qualification — 5 December 2026

The Project Leader authorized recovery setup/qualification in the current Codex
chat, and separately approved a target budget of **USD 1/month** for private Azure
Hot/LRS storage. Existing VM auto-shutdown is preserved. No production restore,
new application release, risk acceptance or measured 24 h RPO / 48 h RTO is claimed.

- Operator capture and isolated PostgreSQL/MinIO object/IAM restore qualified
  `CMRS-20261205T103150Z-manual-36cb2109`, cut `2026-12-05T10:31:56Z`, manifest
  `5e4e7244c97d1570ada4d9d512bdf2ef215b518af036cea4ff90617fe1f6cc78`.
  All four receipt fields passed; 27 PostgreSQL tables were compared. The VM
  acknowledged `VERIFIED_INDEPENDENT_AZURE+RESTORE_TESTED`, with no application hold;
  subsequent rc.2 verification remained `VERIFIED`.
- Independent encrypted custody, pinned producer, encrypted recipient key, Keychain
  passphrase, private MinIO escrow, attested rc.2 artifacts and exact captured
  image IDs are on the Leader workstation. No key/passphrase or escrow was sent
  to GitHub or Azure. Azure receives encrypted components and public manifest only.
- Storage account `cmrecovery1391772534`, East Asia, StorageV2 Hot/Standard_LRS;
  private container `recovery`. Resource-filtered monthly budget
  `codemastery-recovery-monthly` tracks USD 1 through 1 December 2027; it neither
  caps spending nor sends notifications. Review Cost Management usage before
  increasing data or cadence. Shared-key/public-blob access is disabled, HTTPS
  and TLS 1.2 minimum enforced, network default deny with the current operator IP
  admitted. The workstation's Entra user has Blob Data Contributor at that
  container only. The NSG deployment identity has no storage permission.
- The publisher's first successful launchd invocation independently re-verified,
  restored and published the set to Azure with conditional creates, full readback
  and completion marker last; ledger and VM receipt were read back. A preceding
  manual attempt failed during isolated restore and did not record cloud success.
- The per-user LaunchAgent is loaded, runs every 900 seconds and uses a committed
  checkout under `~/CodeMasteryRecovery/tooling/`, OpenSSL 3 and Docker Desktop's
  `/usr/local/bin`. A successful poll is not a promise that the workstation stays
  awake/unlocked/online or that Entra tokens stay valid. Inspect `ledger/publisher.log`
  and `recovery.py status`; renew `az login` interactively when needed.

The actual capture exposed the initializer's Bash-only shell; both inventory paths
now use `/bin/bash`, also verified on the local Community client. Failed capture
cleanup restored services and retained partial encrypted evidence. PostgreSQL
restore readiness now probes TCP 127.0.0.1 so the entrypoint's temporary Unix-only
initialization server cannot be mistaken for the final server. Capture slots are
06:00/14:00/22:00 UTC, preserving eight hours while avoiding the existing midnight
shutdown. Timers may run once after boot; availability, periodic failure monitoring,
offline key/passphrase copies and replacement-host recovery remain operational
responsibilities. Never delete the last qualified point or treat cloud cost budget
as a hard spending cap. See [Deployment](deployment.md#readiness-configuration--5-december-2026)
for integration and protected workflow gates.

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

Use `config.json`'s actual operator transport, producer fingerprint and
`restore_test` configuration. `postgres_image` must be the captured server image
identity. `minio_escrow` names an absolute owner-only JSON file from authorized
custody with `root_user`, `root_password`, `app_user`, `app_password`, `bucket`.
The helper image must be locally available and provide GNU tar (default
`ubuntu:24.04`). Never invent credentials, print the escrow or commit it.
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
