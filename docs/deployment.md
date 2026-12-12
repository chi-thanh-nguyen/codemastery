# Deployment

## Overview and scope

This runbook covers authorized operation of the existing one-VM Azure deployment.
It is for operators; it grants no release, deployment, public-exposure, recovery or
data-loss authority. [Release](release.md) owns artifact qualification/admission;
[Recovery](recovery.md) owns consistent points, custody, restore and rollback.
[Release and deployment decisions](decisions/release-and-deployment.md) and
[runtime and storage decisions](decisions/runtime-and-storage.md) retain binding
authority, policy, rationale and unresolved gates. Procedures describe repository tooling; current VM health requires fresh
verification.

The team operates the public application free of charge for
[non-commercial academic use](credits.md#project-context). Production controls
still apply. The [CT15 demonstration transfer and one-time VM replacement](decisions/verification-and-evaluation.md#ct15-demo-transfer)
have their own target, recovery, custody and expiry conditions. This runbook
grants no permission to repeat the replacement or run seed SQL on the VM.

## Prerequisites and authorization boundaries

Before an operation, obtain its actual authority and inputs. A merged contract,
green CI, qualified candidate or typed reference is not operational approval.

| Input | Required boundary |
| --- | --- |
| Host and origin | Existing `vm-codemastery`, linux/amd64, approved `https://codemastery.app`; resource/capacity and workload qualification remain separately attributable. |
| Operator transport | Pinned ED25519 host key in `infrastructure/vm/cd/known_hosts`; authorized operator key or approved `production` job and its restricted deployment identity. |
| Runtime environment | `/etc/codemastery/runtime/.env`, root custody, 0600 in a 0700 directory; no env values in Git, logs, workflow summaries or frontend builds. |
| Database | Distinct bootstrap, migrator and runtime identities; `DB_*` is never an implicit alias of `POSTGRES_*`. Flyway history must be compatible; no repair or applied-migration edit. |
| Storage | Distinct MinIO root and bucket-scoped application identities; no anonymous or independently published storage. |
| TLS | Directory `/etc/codemastery/tls` bound read-only to `/etc/nginx/tls`; key UID 101, mode 0400; chain root 0644; approved origin equals CORS/trusted origin and release build origin. |
| Exposure | Issue #70's scoped exposure decision plus genuine packet-filter evidence; PF-1's remediation and integration gate are recorded in PR #349; do not infer evidence from authorization. Never populate `PACKET_FILTER_VERIFICATION` from authorization alone. |
| Existing state | P9 verified pre-update recovery point, schema/image compatibility, persistent-state preservation and explicit update authority. |
| Feature inputs | Explicit three Quiz-expiry and four deadline-reminder settings, valid even disabled; qualified pool, upload, ingress/tmpfs and scheduler budgets before relying on deployed capabilities. |

The `production` environment must require the pinned Leader account, disallow
administrator bypass and allow only `main`. `VM_SSH_PRIVATE_KEY` is the dedicated
forced-command key, never the personal operator key. Public exposure and packet
filter variables are non-secret references to actual decisions/evidence. An
optional NSG gate requires separately authorized narrowly scoped cloud identity;
it adds only the runner's /32 for TCP 22 and verifies removal. This guide does not
configure an environment, credential or firewall.

## Manual deployment configuration

Use `production` variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`,
`AZURE_SUBSCRIPTION_ID`, `NSG_RESOURCE_GROUP`, `NSG_NAME`, `NSG_RULE_PRIORITY`
and `NSG_DESTINATION_PREFIX` for the optional NSG gate. Keep the destination at
this VM's private `/32`; revalidate NIC attachment and the operator's public IP
before changing rules. Closing an existing run rule does not require the destination
variable; it requires the run's temporary-rule marker and approved NSG/rule scope.
An unverified name collision requires operator inspection. Retain the VNet SSH deny
after the explicit operator/runner
allows. The role boundary and immutable OIDC subject are owned by
[ADR017](decisions/release-and-deployment.md#delegated-readiness-hardening--5-december-2026).

`VM_SHUTDOWN_UTC=00:00` records the existing Azure cost policy;
`ops.conf.shutdown_utc` must match it. Runner and VM guards refuse state-changing
capture/prepare/deploy within two hours of shutdown, including persistent capture
after boot. `RECOVERY_ACK_WAIT_SECONDS=1800` bounds prepare's optional full-receipt
wait. The entire runner SSH operation, including Prepare and polling, stops before
the job's final ten minutes reserved for cleanup; status requests also fit that
deadline. The workflow closes the NSG gate before its outside scan/report. An
operation timeout or cancellation leaves the remote outcome unknown: inspect
capture/hold/deployment state through the operator path without automatic retry or
resume. Receipt timeout retains the hold. Cancellation stops runner SSH process
groups before gate cleanup; it does not prove the remote operation stopped. Runner
loss still needs operator cleanup.
[Recovery](recovery.md) owns timer/publisher setup and failure handling.

Before `prepare`, the Leader must reserve time for capture, qualification and the
second approval, and assign an operator to cancel an unused hold before 22:00 UTC
if deployment cannot finish in the permitted window. Do not prepare without that
coverage. While receipt polling occupies workflow concurrency, use the separately
authorized operator SSH `ops resume` path for emergency cancellation; Resume is
valid only before any deployment attempt and while the held containers remain.

The root-owned runtime file and repository `MAX_UPLOAD_SIZE` use `20971520` bytes;
[CT09.config](decisions/runtime-and-storage.md#delegated-production-upload-selection--5-december-2026)
owns the selection and framing rule. The Leader selected both schedulers disabled and delegated their dormant inputs:
each uses
`DELAY_MS=30000`, `BATCH_SIZE=10`; reminders use `LEAD_MINUTES=60`, with the exact
`APP_*` names in `.env.example`. These dormant values require feature/workload
qualification before enablement; preparing the file does not restart containers.
Deploy revalidates a private runtime-file snapshot before marking an attempt or
releasing the hold, and uses those same bytes and the admitted upload ceiling for
execution. Changes to the original runtime file apply to a later operation.

After PF-1 has a verified disposition and human integration of the packet-filter
evidence is complete, set
`PACKET_FILTER_VERIFICATION` to its immutable merged-record URL, retain Issue #70's
`PUBLIC_EXPOSURE_AUTHORIZATION`, and run/approve **Deploy / main / verify**.
[PR #349](https://github.com/chi-thanh-nguyen/codemastery/pull/349) records setup,
verification and remaining gates; it is not new-release authority.

If a runner is lost, inspect `cm-deploy-run-<id>` rules in `vm-codemastery-nsg`,
correlate them with finished GitHub runs and remove only the abandoned run's rule.
Never widen the source or delete operator rules to bypass a collision.

## Operational workflow

### Runtime topology and tooling

| Component | Responsibility |
| --- | --- |
| `infrastructure/docker-compose.yml` + `infrastructure/vm/docker-compose.vm.yml` | Existing Compose model plus release override; frontend is the sole public ingress, TCP 443 to container 8080. PostgreSQL, backend and MinIO remain private. |
| `frontend/Dockerfile`, `release` target | Builds same-origin `/api`, TLS proxy and private certificate healthcheck for `PUBLIC_ORIGIN`. Local target has neither API proxy nor TLS. |
| `infrastructure/vm/deploy.sh` | `preflight`, `load`, `provision`, `deploy`, `all`; validates custody/model/archive/image identities, provisions roles and verifies the complete runtime matrix. |
| `infrastructure/vm/cd/` | Pinned SSH transport, attested release driver, bootstrap and optional narrowly authorized NSG gate. |
| `infrastructure/vm/host/` | Root operation gate, fixed OIDC verifier, hold/capture/TLS operations; timers installed disabled. |

Release services use read-only roots, `no-new-privileges`, dropped capabilities and
only approved tmpfs/mount exceptions. MinIO Console is disabled in the release
model; absence of Console does not accept residual server vulnerabilities.
MinIO initialization must complete before backend startup and uses stdin for
credentials. Backend uses private nondetailed `GET /actuator/health`; other
management/docs endpoints remain denied. API proxying preserves `/api`, query,
status and ProblemDetail rather than sending API errors through SPA fallback.
Public HTTP 80 and direct 5432/8080/9000/9001 are not authorized.

Backend JDK and JRE images use Temurin 25.0.5.1+2, the Java 25 security-only
CSPU for the [17 November OpenJDK advisories](https://openjdk.org/groups/vulnerability/advisories/2026-11-17).
The independent trust-store verification and four prohibited-root identities
remain mandatory; a JRE version absent from Trivy findings is not patch evidence.
Backend APT maintenance keeps exact same-ABI Noble security pins in
`backend/Dockerfile`. Upgrade the installed glibc family (`libc6`, `libc-bin`,
`locales`) together; its `.13` revision follows
[USN-9730-1](https://ubuntu.com/security/notices/USN-9730-1). The Zstandard and tar
pins follow [USN-9627-1](https://ubuntu.com/security/notices/USN-9627-1) and
[USN-9755-1](https://ubuntu.com/security/notices/USN-9755-1); the Expat `.9` repair
and original validation remain attributable to
[PR #361](https://github.com/chi-thanh-nguyen/codemastery/pull/361). Recheck all
retained pins against signed indexes on affected architectures before rebuilding;
exact-image scans and release admission remain separate.

One-time bootstrap, key/escrow creation, trust-producer pinning and timer enablement
are separately authorized setup operations. Follow the exact checked-in
`infrastructure/vm/cd/bootstrap.sh` check/apply usage and [recovery setup](recovery.md#recovery-custody-and-qualification).
The fixed `/usr/local/lib/codemastery/authorize.py` trust boundary can be changed
only by operator bootstrap, not by selectable uploaded tooling.

### Plan, prepare and deploy

1. Actions → **Deploy** → *Run workflow* on `main`: `operation=plan`, `version=v<x.y.z>`;
   approve `production`. Read the summary: preflight, schema state, capacity, blockers.
   Nothing changes on the VM except the uploaded tooling/source/manifests.
2. `operation=prepare`, same version; approve. The package is verified and staged, the
   gates re-run, then a **pre-update recovery point** is captured and the application is
   **held stopped** (maintenance window starts). The summary prints the set ID, manifest SHA-256 and exact next-dispatch inputs.
   Optional `RECOVERY_ACK_WAIT_SECONDS` polls for a full qualified independent receipt;
   a timeout leaves the application held and is not deployment authority.
3. Keep the authorized workstation on, unlocked and network-admitted so the
   publisher can use its pinned transport and recipient key. Its 15-minute
   schedule is an invocation interval, not a maximum acknowledgement time:
   verification, decryption, full restore qualification and publication must
   actually finish. To invoke it now, run
   `python3 infrastructure/vm/host/recovery.py publish`, then
   `python3 infrastructure/vm/host/recovery.py status`.
   Confirm acknowledgement of the exact held set ID and manifest SHA-256, with
   `+RESTORE_TESTED` and all four passing restore-receipt fields, as specified in
   [Recovery](recovery.md#publish-and-acknowledge). If the publisher fails or the
   acknowledgement is missing or mismatched, retain the stopped-application hold
   and resolve the failure before proceeding; elapsed time is not acknowledgement.
4. `operation=deploy`, `version`, `recovery_set`, `recovery_manifest_sha256`; approve. The
   VM proves the hold and the acknowledgement, runs the release's `deploy.sh all` and
   verifies; the summary separates infrastructure, readiness, TLS, outside checks and
   (not verified) features.

CLI equivalent: `gh workflow run deploy.yml -R chi-thanh-nguyen/codemastery --ref main -f operation=plan -f version=v<x.y.z>`.

### Operator fallback

Use the same driver under separately authorized operator authority. The authenticated
operator SSH session replaces the workflow approval mechanism, not the requirement
for actual execution authority and valid exposure/recovery evidence:

```bash
export VM_SSH_USER=azureuser VM_SSH_IDENTITY=~/.ssh/vm-codemastery_key.pem
bash infrastructure/vm/cd/vm-transport.sh check
bash infrastructure/vm/cd/deploy-release.sh --operation plan --version v<x.y.z>
bash infrastructure/vm/cd/deploy-release.sh --operation prepare --version v<x.y.z>
python3 infrastructure/vm/host/recovery.py publish
bash infrastructure/vm/cd/deploy-release.sh --operation deploy --version v<x.y.z> \
  --recovery-set <set> --recovery-manifest-sha256 <sha256> \
  --context-file /absolute/path/outside-checkout/context.json
```

Prepare the context file outside the tooling checkout before `prepare`; the driver
requires a clean checkout, including no untracked files. Its content is
`{"encoded": "<base64url of {\"authorization\": …, \"public_exposure_authorization\": …, \"packet_filter_verification\": …}>"}`
with single-line references to your own records. Interactive inspection:
`ssh -i ~/.ssh/vm-codemastery_key.pem azureuser@20.205.56.236` then
`sudo codemastery-ops status`, `inventory` or `tls-check`.

### Direct deployment script

Use the source checkout named by the attested release. `deploy.sh --help` is
read-only. Supply `--env-file`, `--origin`, the VM `--compose-override`, archive and
SHA-256, every `--expect-image`, explicit `--wait-timeout` and `--source-revision`.
Supply genuine `--deployment-authorization`, `--provision-authorization`,
`--public-exposure-authorization`, `--packet-filter-verification` and
`--initializer-qualification` references. The script records references; it
cannot itself approve or substantiate them. Existing state additionally requires
`--recovery-artifact-verified`, `--schema-image-compatibility-verified`,
`--persistent-state-preserved`, `--update-authorization` backed by actual evidence.

Order is read-only preflight → verified archive load → bounded provisioning →
private backend readiness → Flyway/matrix verification → private HTTPS handshake
→ public frontend. `all` coordinates load/provision/deploy; it is not a bypass.
No on-VM build/download, data reset, automatic replay or automatic restore is
supported. Image rollback never reverses a migration.

Runtime ACL reconciliation commits before private readiness. Failure containment
stops application services but retains those grants. Before restoring service,
including an image rollback, reconcile and verify the complete runtime matrix of
the selected release through its authorized deployment procedure. Replacing images
alone does not restore previous privileges; automatic ACL rollback is not provided.

### Using a release package with `deploy.sh`

1. Download every asset of the release draft into one directory (write access is
   needed to see drafts).
2. On a workstation, verify the package with **two separate checkouts**: the release
   tooling at `release.json` `tooling.sha` (the `main` commit whose `release.yml`
   promoted and attested the package, so its verifier understands the package format)
   and the application source at `release.json` `source_revision` (its `deploy.sh`,
   Compose files and archive check). Never run the source revision's own
   `infrastructure/release/verify-release.sh`: it may predate the package format (the
   first A1 release's source `1d0658a7…` still carries the pull-request admission
   verifier, which refuses every A1 package). No code from either checkout runs before
   your own `gh` has verified that `release.json` was attested by `release.yml` on
   `main` at the tooling commit it names. Run as one bash script (it stops at the first
   failure):

   ```bash
   set -euo pipefail
   pkg=<directory holding the downloaded assets>; version=v<x.y.z>; store=<containerd|graphdriver>
   repo=https://github.com/chi-thanh-nguyen/codemastery.git
   # Validate JSON strings before command substitution can strip trailing newlines.
   revisions="$(python3 -I -c '
   import json, re, sys
   with open(sys.argv[1]) as f:
       manifest = json.load(f)
   revisions = (manifest["tooling"]["sha"], manifest["source_revision"])
   if not all(isinstance(value, str) and re.fullmatch("[0-9a-f]{40}", value) for value in revisions):
       sys.exit("Invalid tooling or source revision SHA.")
   print(*revisions)
   ' "$pkg/release.json")" || {
     printf '%s\n' 'Invalid release manifest or revision SHA.' >&2
     exit 1
   }
   read -r tooling_sha source_revision <<< "$revisions"
   if ! [[ "$tooling_sha" =~ ^[0-9a-f]{40}$ && "$source_revision" =~ ^[0-9a-f]{40}$ ]]; then
     printf '%s\n' 'Invalid tooling or source revision SHA.' >&2
     exit 1
   fi
   gh attestation verify "$pkg/release.json" --repo chi-thanh-nguyen/codemastery \
     --cert-identity https://github.com/chi-thanh-nguyen/codemastery/.github/workflows/release.yml@refs/heads/main \
     --source-ref refs/heads/main --source-digest "$tooling_sha" --deny-self-hosted-runners || {
     printf '%s\n' 'Release manifest attestation verification failed.' >&2
     exit 1
   }
   git clone --quiet "$repo" tooling || {
     printf '%s\n' 'Failed to clone release tooling; existing directories are not reused.' >&2
     exit 1
   }
   git -C tooling checkout --quiet --detach "$tooling_sha" || {
     printf '%s\n' 'Failed to check out attested release tooling.' >&2
     exit 1
   }
   git clone --quiet "$repo" source || {
     printf '%s\n' 'Failed to clone application source; existing directories are not reused.' >&2
     exit 1
   }
   git -C source checkout --quiet --detach "$source_revision" || {
     printf '%s\n' 'Failed to check out the release source revision.' >&2
     exit 1
   }
   bash tooling/infrastructure/release/verify-release.sh "$pkg" --version "$version" --source source --store "$store"
   ```

   (`--version` names the release you intend to transfer; another release is refused.)
   Run in a directory with no `tooling` or `source` destination. A failed clone or
   checkout stops the procedure; it never removes or reuses an occupied destination.
   The verifier refuses to run from any commit other than `tooling.sha` or from a
   modified checkout, and refuses a `--source` checkout that is not exactly
   `source_revision`; the two are the same directory only when the two commits are
   equal. Offline: fetch `gh attestation trusted-root > trusted_root.jsonl` beforehand,
   add `--bundle "$pkg/release.sigstore.json" --custom-trusted-root trusted_root.jsonl`
   to the `gh attestation verify` line and `--trusted-root trusted_root.jsonl` to the
   verifier, and set `repo` to a local repository already holding both commits; keep
   fresh `tooling` and `source` destinations. The script verifies the attestation of
   `release.json`, the archive, `mc-source.tar.gz` and `admission.json` (signer
   `release.yml` on `refs/heads/main` exactly, at the recorded tooling commit), the
   agreement of release, admission and candidate records (the admission re-derived from
   its evidence and bound to the promoting run), that `admission.sigstore.json` was
   signed by the admission's own dispatch run, and online that GitHub's run and
   approval records name the same dispatching and approving account (offline: only
   what the attested workflow recorded; run it online on a connected host), the
   `deploy.sh`/Compose hashes and `deploy.sh`'s own archive verifier, then prints `--archive`,
   `--archive-sha256`, the five `--expect-image` values and `--source-revision`.
   `deploy.sh preflight` reports which image store the VM uses.
3. Transfer the archive with `mc-source.tar.gz` (the AGPL Corresponding Source of the
   initializer's `mc`). The channel and custody remain P8 inputs; nothing here selects
   them.
4. Use the `deploy.sh` checkout of the same `source_revision` ([ADR009 §9.3](decisions/runtime-and-storage.md#adr009-runtime-custody-tls-renewal-and-resource-admission)). On a host
   with existing containers or volumes, `deploy.sh` still requires the four P9 update
   attestations (`--recovery-artifact-verified`, `--schema-image-compatibility-verified`,
   `--persistent-state-preserved`, `--update-authorization`). `release.json` lists the
   Flyway migration inventory to compare with the target's `flyway_schema_history`,
   and what the release does not verify.

## Verification

Keep a secret-free operation record identifying source and tooling revisions,
archive hash, image identities, origin, time, operator/approval and exact observed
outcomes. Verify these classes separately:

| Class | Required observation |
| --- | --- |
| Infrastructure | Exact five image identities, container states, restart policy, frontend-only 443 publication, expected Flyway history and complete runtime grants. |
| Readiness | Private backend health HTTP 200 and `UP`; dependency failure must stop before ingress. |
| TLS | Trusted chain, exact origin, valid lifetime and served leaf equal to installed leaf; no bare-IP or arbitrary-host acceptance. |
| Packet filtering | Azure inbound/effective rules and priorities, host listeners/firewall, Docker NAT/forwarding and outside admitted/nonadmitted-source observations. |
| Features | Actual authorized browser → REST → PostgreSQL/MinIO flows, roles, hidden-resource behavior and English synthetic data; health alone supplies none. |
| Recovery | Fully acknowledged, independently held and restore-qualified point; mechanism testing alone supplies no measured product RPO/RTO. |

Outside-developer-network verification retains actual URL/build, UTC and ICT time,
tester/browser/role, expected/observed redacted results and failures. Lecturer
accounts and instructions use the approved private handoff channel. Current
independent QA, security admission, protected review and lecturer acceptance
remain separate decisions.

## Failure handling and troubleshooting

| Failure | Safe response |
| --- | --- |
| `BLOCKED` during `prepare` | This invocation stopped before capture; an earlier hold may still exist. Inspect `status` and retain any existing hold/recovery point. Obtain missing evidence or build a compatible separately admitted release. |
| `BLOCKED` during `deploy` | Prepare may already have captured and held the application; a failed recovery/acknowledgement gate leaves that hold in place. Inspect `status`, preserve the hold/recovery point and satisfy the named prerequisite before retrying; use only the documented authorized resume/recovery procedure to cancel. |
| `FAILED_CONTAINED` | Retain hold and recovery point; inspect secret-free deployment records. After a deployment-attempt marker, resume is refused even if old container IDs survive. |
| `FAILED_CONTAINMENT_INCOMPLETE` | Treat containment as unknown; preserve evidence and request the Leader's recovery decision. |
| Interrupted capture/hold | Inspect durable intent, original HBA and restart policies; never delete intent or restart writers blindly. Follow Recovery. |
| TLS/health/readiness mismatch | Stop before ingress; preserve old pair/contained state and verify recovery. Do not accept a later isolated pass as the failed operation's success. |
| Lock/JWKS/API/network uncertainty | Fail closed. Do not bypass the operation lock, host-key/OIDC trust boundary or packet-filter gate. |

## Limitations and related references

The checked-in release ingress disables blanket request-header forwarding and
its allowlist omits `If-Match` and `If-None-Match` (`frontend/Dockerfile`). The
implemented Adaptive Settings PUT requires `If-Match` after owner/body admission
and returns 428 when absent. Consequently an otherwise admitted conditional
Settings write through this ingress cannot retain its required validator. This
is a source/contract mismatch requiring separately authorized implementation and
qualification; direct-backend/local tests do not establish this deployed consumer.
No ingress or conditional-write contract is changed by this guide.


The dated records below do not establish current health, deployment of current
`main`, accepted PF-1 risk, qualified capture/renewal timers, measured recovery,
full product acceptance or release publication. Historical operator setup on
23 November is retained at its [original revision](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#phase-5-one-time-setup-executed--23-november-2026).
It records bootstrap/key/escrow creation and disabled timers, without retroactively
granting deployment or TLS-staging authority. [Testing](testing.md) owns reusable
suite/oracle guidance and dated evidence discovery; update the owning topic rather
than append implementation/review transcripts here.

## Recorded rc.2 deployment — 24 November 2026

This preserves the dated operator report previously recorded in
[README at `490f7bf6`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/README.md#releases-and-deployment).
It is repository-reported historical evidence, not a new VM inspection or an
independent examination of the original operator logs.

- On 24 November 2026 at 07:45:19 ICT (UTC+7), the operator reported
  `v0.1.0-rc.2` as `DEPLOYED`, exit `0`, using tooling `b568d18` and source
  `84d10a3202ef96b0230eff6c22db060a08bcc02d`. The README's then-recorded main
  baseline was `a40cae6a3c51f8283c80ae09c80c170710f92a18`; neither it nor a later
  main revision is established as deployed by this report.
- All five release image IDs matched, Flyway V001–V009 were applied, readiness
  was `UP`, and a separate operation returned `VERIFIED`. The report states that
  the deployment archive digest matched the corresponding release metadata.
- The database was empty; scheduled capture and TLS-renewal timers remained
  disabled. Independent end-to-end application acceptance, complete production
  readiness, measured recovery and lecturer acceptance were not established.

At the documentation reconciliation on 30 November 2026, GitHub metadata still
classified rc.2 as a draft without a publication time; the published preview
remained a prerelease. This is compatible with a historical deployment of a draft
artifact. The older 23 November observation and setup records remain attributable;
their pending-deployment statements predate this operation. Current health and
future operational authorization must be assessed separately under
[ADR017 D8](decisions/release-and-deployment.md#adr017-d8--deploysh-invocation-and-verification).

## CT17 packet-filter verification — 28 November 2026

**Record ID:** `CT17-PFV-2026-11-28-r1`. **Status:** author-performed verification. It
is not an independent acceptance, QA or security review.

**Scope and authority.** The Project Leader authorized public HTTPS exposure of
`https://codemastery.app` on `vm-codemastery` in the
[Issue #70 Leader decision of 28 November 2026](https://github.com/chi-thanh-nguyen/codemastery/issues/70#issuecomment-7229517414).
That decision makes exposure conditional on a current packet-filter verification
covering the Azure NSG, the host firewall and Docker, and external checks; this record
is that verification. It changes no Azure rule, host setting, container, volume,
certificate, timer or credential. The only network change in this period was made by
the Leader: the source of NSG rule `Allow-SSH-Admin` was set to the operator's current
/32, between the probes at 22:23Z and 22:35Z.

All times are UTC on 27 November 2026 (28 November in ICT). The operator's public IPv4
address is redacted here; it is the single /32 in `Allow-SSH-Admin`.

### Evidence sources

| ID | Source | Time | Integrity |
| --- | --- | --- | --- |
| E1 | NSG `vm-codemastery-nsg` export (`az network nsg show`), downloaded by the Leader from Azure Cloud Shell | 22:56Z | `nsg-rules.json`, SHA-256 `7409b6edef1a237b7bb74a6a3f707e57e2aeac29c6bb584bc335926eb97d9de2` |
| E2 | Effective security rules of NIC `vm-codemastery774` (`az network nic list-effective-nsg`), same source | 22:57Z | `effective-nsg.json`, SHA-256 `6ed228cec8f8e6365fdde2e0ac09f2e261f83d23a710037d854b20344c084575` |
| E3 | Read-only host inspection over SSH as `azureuser`, pinned ED25519 host key `SHA256:1KMq6OQqC/oTFS0P/wn0rxnM/RqRxawQYV0SXmqxKoU` (equal to the host's own key) | 22:35Z | `ss`, `docker ps`, `ufw`, `iptables`/`ip6tables` (filter and nat), `nft list tables`, `sshd -T`, instance metadata (IMDS) |
| E4 | `codemastery-ops verify` through the operator transport | 22:36Z | Result `VERIFIED` |
| E5 | External probes from the operator workstation: TCP connect to ports 22, 80, 443, 3000, 5432, 8080, 8443, 9000 and 9001; HTTPS requests; `cd.py external` | 22:23Z (before the SSH rule change), 23:00Z | — |

The Leader keeps E1 and E2; the hashes identify them. They are not committed, because
the repository is public and new files need structural approval.

### Azure NSG (E1, E2)

Resource IDs: VM `/subscriptions/72a2b9e9-4347-4912-8c1e-7e927f79ef61/resourceGroups/rg-codemastery/providers/Microsoft.Compute/virtualMachines/vm-codemastery`
(confirmed by IMDS); NSG `vm-codemastery-nsg` (resource GUID
`1c08c72d-7f60-4df3-a3e2-c0a101f0d961`), associated with NIC `vm-codemastery774`.
E2 shows two sources of rules: this NSG at the NIC, and one Azure Virtual Network
Manager security admin rule. No subnet NSG appears.

Effective inbound rules, in evaluation order:

| Priority | Name | Source | Port | Access |
| --- | --- | --- | --- | --- |
| 300 | `Allow-SSH-Admin` | operator /32 | TCP 22 | Allow |
| 310 | `Allow-HTTPS-Public` | `*` (0.0.0.0/0, ::/0) | TCP 443 | Allow |
| 65000 | `AllowVnetInBound` (default) | `VirtualNetwork` | all | Allow |
| 65001 | `AllowAzureLoadBalancerInBound` (default) | `AzureLoadBalancer` (168.63.129.16) | all | Allow |
| 65500 | `DenyAllInBound` (default) | `*` | all | Deny |

The Internet can therefore reach TCP 443, and TCP 22 only from the operator /32.
Everything else from the Internet stops at `DenyAllInBound`.

**Internal VNet traffic.** In E2, `VirtualNetwork` resolves to exactly
`172.16.0.0/16` (the VM's address space; private IP 172.16.0.4) and the platform
address `168.63.129.16`. No peered, VPN or gateway prefixes appear. `AllowVnetInBound`
therefore admits **every port** from other addresses in 172.16.0.0/16. This is not
public Internet exposure, but SSH is reachable from inside the VNet without the /32
restriction (see finding PF-1).

**Outbound.** The default rules allow VNet and Internet egress. The Network Manager
rule `DefaultIPv6OutboundDeny` (admin rule collection
`adminNetworkSecurityGroups/_e41f87a2_d3b40071-81dd-43cb-b245-bbdce50a64d0`, priority 0)
denies **outbound IPv6** from `::/0` to a fixed list of Microsoft IPv6 /128
addresses. It is outbound only, so it does not affect inbound exposure. It is also
currently inert, because the VM has no global IPv6 address (E3) and its NIC has only
an IPv4 configuration (IMDS). The VM's required egress to GitHub's OIDC key endpoint
works over IPv4 (HTTP 200 at 22:36Z).

### Host and Docker (E3)

- Listening on non-loopback addresses: only `sshd` on 0.0.0.0:22 and [::]:22, and
  `docker-proxy` on 0.0.0.0:443. Everything else is loopback-only: systemd-resolved
  on port 53, chrony on port 323, plus the DHCP client on eth0 UDP 68.
- Containers: `frontend` publishes `0.0.0.0:443->8080/tcp`. `backend` (8080), `postgres`
  (5432) and `minio` publish nothing; `minio-init` has exited (0).
- UFW is **inactive**. The iptables `INPUT` policy is ACCEPT, so the host adds no
  source filtering, and the NSG is the only source restriction for 22 and 443.
- `FORWARD` policy DROP. The only accepted new inbound forward is `DOCKER`:
  `-d 172.18.0.2/32 ! -i br-… -o br-… -p tcp --dport 8080 -j ACCEPT` (the frontend).
  Other traffic into either bridge is dropped, and `DOCKER-USER` is empty.
- NAT: `DOCKER ! -i br-… -p tcp --dport 443 -j DNAT --to-destination 172.18.0.2:8080`
  is the only DNAT rule.
- IPv6: there is no global address, and `ip6tables` has no DNAT or accept rules for
  the containers.
- `sshd`: public-key authentication only (`passwordauthentication no`); root is
  limited to keys.
- The deployment identity `cmdeploy` has one key, `SHA256:aoS/YF4Pm2dWhGb32AP739pN7xGTVlu2kmUuC4PNPDQ`,
  bound to `restrict,command="/usr/local/sbin/codemastery-ssh-gate"`.

### Deployment state (E4)

- `v0.1.0-rc.2`, source `84d10a3202ef96b0230eff6c22db060a08bcc02d`, deployed
  2026-11-24T00:45:19Z.
- All five container image identities equal the release. Flyway is `CURRENT`
  (V001–V009).
- Backend readiness (private health endpoint) is `UP`. The served certificate equals
  the installed one (SHA-256 `05bb3c6e…d669`, valid until 2027-02-01).
- No hold and no capture. The capture and TLS-renewal timers are `disabled`.
- Feature behavior is not verified here.

### External checks (E5)

| Port | 22:23Z (operator address not yet admitted) | 23:00Z (operator address admitted) |
| --- | --- | --- |
| 22 | timeout | open |
| 443 | open: trusted chain for `codemastery.app`, `GET /` 200 | open: same |
| 80, 5432, 8080, 9000, 9001 | timeout | timeout |
| 3000, 8443 | — | timeout |

The 22:23Z column shows the /32 restriction in effect against a non-admitted Internet
source. HTTPS to the bare IP address fails the TLS handshake, because ingress rejects
other host names. Paths outside `/api` serve the SPA document: `/actuator/health`
returns the frontend's `index.html`, not backend health. `/api/actuator/health` and
`/api/` return the backend's 401 problem response. Backend health, MinIO and the
container port 8080 are not reachable from the Internet.

### Result against the Issue #70 boundary

| Condition | Result |
| --- | --- |
| TCP 443 public only through the frontend Nginx TLS ingress, `/api` same-origin | **Satisfied**: E1/E2 rule 310, E3 (only `docker-proxy` 443 → frontend 8080), E5 |
| TCP 22 only from authorized operator /32 or a temporary run /32 | **Satisfied for Internet sources**: rule 300, E5 at 22:23Z. **Not satisfied inside the VNet**: `AllowVnetInBound` (finding PF-1) |
| PostgreSQL, MinIO, backend, internal 8080, admin and health endpoints not publicly exposed | **Satisfied**: no host publishing (E3), `DenyAllInBound` (E2), E5 |
| No public 80, 5432, 8080, 9000, 9001 or other service ports | **Satisfied**: E2 and E5 |

### Findings

- **PF-1: SSH reachable from the VNet (open, Leader disposition required).**
  - `AllowVnetInBound` (65000) admits TCP 22, and every other port, from
    172.16.0.0/16. The host adds no filter.
  - Only `sshd` (key-only) and the 443 ingress listen, so no internal service is
    exposed. SSH is the only port the Issue #70 boundary restricts.
  - Not exported, so the practical risk is unknown: whether other NICs exist in the
    VNet, and whether `vm-codemastery774` has IP forwarding enabled. With IP
    forwarding, a VNet peer could address the frontend container's bridge IP
    directly; the Docker `DOCKER` chain admits only port 8080 there.
  - Options:
    - Accept the internal path, with the NIC/VNet evidence above.
    - Separately authorize an NSG rule at a priority below 65000 that denies TCP 22
      from `VirtualNetwork`, so that only the /32 rules (priority 300 and the
      temporary Deploy gate) admit SSH.
- **PF-2: no host firewall (informational).** UFW is inactive and `INPUT` accepts, so
  the NSG is the only source filter. An NSG change alone, such as a wider SSH source,
  would expose the host directly. No host rule is selected here.

### What this does not establish

- GitHub runner reachability: the NSG admits no runner address, and the optional
  NSG gate has no Azure identity.
- An outside view from a third network.
- Azure Activity Log history of earlier rule changes.
- Application feature behavior, recovery or independent review.

`PACKET_FILTER_VERIFICATION` remains unset until PF-1 is disposed of and this record
is integrated into `main`.

This record was produced through AI-assisted development (Anthropic Claude Code) under
the Leader's task. The tools used were the Azure CLI (Leader-run in Cloud Shell), OpenSSH, iptables/ss
on the VM, curl and Python on the workstation.

## CT17 runtime database privileges and operation gates — 28 October 2026

This minimal compatibility record is retained because the required runtime-matrix contract test reads this exact path and revision headings. [Runtime and storage decisions](decisions/runtime-and-storage.md#ct17-runtime-privilege-policy) own authority, rationale, security limits and extension rules; the tables here are the single owner of the dated grant rows. Apply r1 and only the named replacements/additions below; r9 changes no row. This record authorizes no live grant or deployment.

The notification columns use the existing exact-predecessor mechanism: V010 adds
the three destination columns, V011 the Quiz context and V013 `notification_type`;
V012 changes only a CHECK. Pre-migration provisioning defers only absent reviewed
columns on a successful contiguous predecessor history, so V009–V012 restart points
can reach Flyway; post-migration verification requires the complete matrix.
Notification runtime grants remain SELECT/INSERT and UPDATE(is_read). A binary
built before these migrations is not compatible with the extended schema; recovery
keeps the schema/image compatibility checks in [Recovery](recovery.md).

| Relation (owner) | Approved runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `users` (auth) | SELECT, INSERT | Registration email check and insert; login; JWT current-account check; CT01.identity instructor names | GRANTED — CT01.core, CT01.identity |
| `courses` (course) | SELECT; UPDATE (id) | Catalogue/search/detail `SELECT *`, access snapshots, My Courses join; UPDATE (id) only enables the membership `FOR UPDATE` row lock | GRANTED — CT03/CT21 catalogue, FE07 CT22.membership |
| `chapters` (course) | SELECT | Published syllabus, canonical lesson order, access snapshots | GRANTED — CT03/CT21 |
| `lessons` (course) | SELECT | Published syllabus (entity load), access snapshots | GRANTED — CT03/CT21 |
| `learning_materials` (course) | SELECT (id, lesson_id, publication_status) | Membership access-snapshot join only; payload and object-key columns stay denied | GRANTED — CT03 |
| `enrollments` (course) | SELECT, INSERT; UPDATE (status) | Membership find, first join, join/leave status transitions, My Courses, access snapshots | GRANTED — FE07 CT22.membership |
| `lesson_progress` (course) | none | No consumer | DEFERRED — CT22.progress |
| `skills` (adaptive) | none | No consumer | DEFERRED — Adaptive contracts |
| `skill_prerequisites` (adaptive) | none | No consumer | DEFERRED — Adaptive contracts |
| `lesson_skills` (adaptive) | none | No consumer | DEFERRED — Adaptive contracts |
| `quizzes` (assessment) | none | No consumer | DEFERRED — Assessment contracts |
| `questions` (assessment) | none | No consumer | DEFERRED — Assessment contracts |
| `quiz_questions` (assessment) | none | No consumer | DEFERRED — Assessment contracts |
| `attempts` (assessment) | none | No consumer | DEFERRED — Assessment contracts |
| `attempt_answers` (assessment) | none | No consumer | DEFERRED — Assessment contracts |
| `assignments` (assessment) | none | No consumer | DEFERRED — Assessment contracts |
| `submissions` (assessment) | none | No consumer | DEFERRED — Assessment contracts, CT09 |
| `learner_skill_masteries` (adaptive) | none | No consumer | DEFERRED — Adaptive contracts |
| `path_recommendations` (adaptive) | none | No consumer | DEFERRED — Adaptive contracts |
| `discussion_posts` (interaction) | none | No consumer | DEFERRED — Interaction contracts |
| `notifications` (interaction) | none | No consumer | DEFERRED — Interaction contracts |
| `content_reports` (interaction) | none | No consumer | DEFERRED — Interaction contracts |
| `audit_logs` (admin) | none | No consumer | DEFERRED — CT12; UPDATE/DELETE permanently prohibited |
| `flyway_schema_history` (migrator) | none | Migrator only | PROHIBITED — P6 |


### CT17-P6-PRIVILEGES-2026-11-13-r2 — AU07 extension (LEADER_APPROVED, 13 November 2026)

| Relation (owner) | Approved runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `users` (auth) | SELECT, INSERT; UPDATE (password_hash) | r1 consumers, plus the AU07 User-first `FOR UPDATE` lock and the reset password-hash update | r1 SELECT, INSERT unchanged; UPDATE (password_hash) LEADER_APPROVED — r2 |
| `password_reset_tokens` (auth) | SELECT, INSERT, DELETE | AU07 capability lookup, issue/replace (delete then insert) and single-use consumption; no UPDATE and no row lock | LEADER_APPROVED — r2 (CT02-TOKEN-2026-11-09-r1, V007) |

### CT17-P6-PRIVILEGES-2026-11-16-r3 — ADR014 refresh sessions (DELEGATED_APPROVED, 16 November 2026)

| Relation (owner) | Approved runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `refresh_sessions` (auth) | SELECT, INSERT, DELETE; UPDATE (revoked_at) | sign-in insert, per-request session join, rotation `FOR UPDATE` lock, revocation (logout, replay, reset, cap, locked account), purge of expired sessions | DELEGATED_APPROVED — r3 (AUTH-SESSION-2026-11-16-r1, V008) |
| `refresh_tokens` (auth) | SELECT, INSERT, DELETE; UPDATE (consumed_at) | digest lookup, issue and successor insert, single consumption, purge with the session | DELEGATED_APPROVED — r3 (AUTH-SESSION-2026-11-16-r1, V008) |

### CT17-P6-PRIVILEGES-2026-11-17-r4 — CO08 progress and resume (within the ADR012 §19.2 ceiling, 17 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `enrollments` (course) | SELECT, INSERT; UPDATE (status, resume_lesson_id, last_visited_at) | r1 membership consumers, plus the CT22 Enrollment `FOR UPDATE` lock, the completion status reconciliation and the atomic visit write of pointer and server time; reviewed columns now include V009 `last_visited_at` | r4 within ceiling (CT22-PROGRESS-2026-11-09-r1, CT22-RESUME-2026-11-09-r1, CT22-RESUME-SCHEMA-2026-11-09-r1) |
| `lesson_progress` (course) | SELECT, INSERT; UPDATE (completed) | progress reads in canonical order, idempotent manual completion (`INSERT … ON CONFLICT … DO UPDATE SET completed = true`) | r4 within ceiling (CT22-PROGRESS-2026-11-09-r1) |

### CT17-P6-PRIVILEGES-2026-11-22-r5 — AD07 skill graph (within the ADR012 §19.2 ceiling, 22 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `skills` (adaptive) | SELECT, INSERT, DELETE; UPDATE (name, description) | graph read and CT40 lookups; create; replace name/description; delete of an unreferenced skill | r5 within ceiling (CT05-MUTATION-2026-11-08-r1, CT05-BINDINGS-2026-11-08-r1, CT40-SKILL-TAG-2026-11-08-r1) |
| `skill_prerequisites` (adaptive) | SELECT, INSERT, DELETE | graph read; add and remove an edge | r5 within ceiling (CT05-MUTATION-2026-11-08-r1) |
| `lesson_skills` (adaptive) | SELECT, INSERT, DELETE | graph read; map and unmap a Lesson | r5 within ceiling (CT05-MAPPING-2026-11-08-r1) |

### CT17-P6-PRIVILEGES-2026-11-22-r6 — AS05 question bank (within the ADR012 §19.2 ceiling, 22 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `questions` (assessment) | SELECT, INSERT, DELETE; UPDATE (skill_id, prompt, kind, difficulty, options, correct_options) | owner list and read (answer keys included), create, full replacement of an unused definition, delete of an unreferenced one, the lifecycle row lock | r6 within ceiling (CT23-QUESTIONS-2026-11-09-r1, ADR007 §4) |
| `quiz_questions` (assessment) | SELECT (id, question_id) | the delete-time QuizQuestion reference check | r6 within ceiling (ADR007 §4) |
| `attempt_answers` (assessment) | SELECT (id, question_id) | the replace- and delete-time AttemptAnswer reference check | r6 within ceiling (ADR007 §4) |

### CT17-P6-PRIVILEGES-2026-11-22-r7 — AS06 quiz composition (within the ADR012 §19.2 ceiling, 22 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `quizzes` (assessment) | SELECT, INSERT, DELETE; UPDATE (title, kind, time_limit_seconds, publication_status) | owner and Learner lists and reads, create, targeted replacement, publication, delete of a hidden never-attempted quiz, the lifecycle row lock | r7 within ceiling (CT23-COMPOSITION-2026-11-09-r1, CT23-PUBLICATION-2026-11-09-r1) |
| `quiz_questions` (assessment) | SELECT, INSERT, DELETE | captured membership reads and counts, atomic membership replacement, delete with the quiz | r7 within ceiling (CT23-COMPOSITION-2026-11-09-r1) |
| `attempts` (assessment) | SELECT (id, quiz_id) | the edit/delete-time attempt-existence probe | r7 within ceiling (ADR007 §5) |

### CT17-P6-PRIVILEGES-2026-11-23-r8 — AD06 mastery and history writes (within the ADR012 §19.2 ceiling, 23 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `learner_skill_masteries` (adaptive) | INSERT; SELECT (user_id, skill_id, state); UPDATE (state) | `storeState`: insert or state update of one (learner, skill) row | r8 within ceiling (CT08.execution, ADR011 §4 step 5; ADR005 §6.1) |
| `path_recommendations` (adaptive) | INSERT | `append`: one immutable history row | r8 within ceiling (CT07, ADR011 §9: history is append-only) |

### CT17-P6-PRIVILEGES-2026-11-24-r10 — IN10 audit recording and read (within the ADR012 §19.2 ceiling, 24 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `audit_logs` (admin) | SELECT, INSERT | `append`: one row per audited change, inside the caller's transaction; `search`: the filtered, ordered page and its count | r10 within ceiling (CT31, ADR012 §7) |

### CT17-P6-PRIVILEGES-2026-11-24-r11 — CO15 atomic progress (within the ADR012 §19.2 ceiling, 24 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `lesson_progress` (course) | SELECT, INSERT; UPDATE (completed, mastery_skipped) | `EnrollmentRepositoryImpl.markMasterySkipped`: insert absent progress or upgrade an existing incomplete row; Course participant locks/reads and CT33 learner snapshot | r11, explicitly Leader-authorized within ceiling, CT22-ATOMIC-2026-11-12-r1 (ADR011 §3) |

### CT17-P6-PRIVILEGES-2026-11-25-r12 — CO06 authoring and AS09 owner assignments (within the ADR012 §19.2 ceiling, 25 November 2026)

| Relation (owner) | Runtime privilege | Consumer and operation | Status / basis |
| --- | --- | --- | --- |
| `courses` (course) | SELECT, INSERT; UPDATE (id, title, description, prerequisite_description, publication_status) | CO06 create, metadata replacement and publication; existing reads; root locks | r12 within ceiling (CT21.authoring); UPDATE (id) is r1's unchanged lock enabler |
| `chapters` (course) | SELECT, INSERT; UPDATE (title, position) | CO06 append, rename and sibling reorder | r12 equals ceiling row (CT21.authoring, reorder) |
| `lessons` (course) | SELECT, INSERT; UPDATE (title, content_markdown, position, publication_status) | CO06 append, content replacement, reorder and publication | r12 equals ceiling row (CT21.authoring) |
| `learning_materials` (course) | SELECT | CO06 owner Course and Lesson reads (every material of the tree, hidden ones included); the same column list serves the CO03.content Learner Lesson read | r12 within ceiling (CT21.authoring; SELECT is the ceiling's read) |
| `assignments` (assessment) | SELECT, INSERT; UPDATE (lesson_id, title, instructions, deadline_at, publication_status) | AS09 create, owner list and read, definition replacement, publication, the `FOR UPDATE` row lock | r12 equals ceiling row (CT10.rest, ADR010 §10) |
| `submissions` (assessment) | SELECT (id, assignment_id, graded_at) | AS09 owner submission and graded counts | r12 within ceiling (CT10.rest owner counts) |

### CT17-P6-PRIVILEGES-2026-11-25-r13 — IN07 notifications (25 November 2026)

| Relation | Runtime privilege | Implemented consumer | Ceiling |
| --- | --- | --- | --- |
| `notifications` (interaction) | SELECT, INSERT; UPDATE (is_read) | IN07 CT11 internal idempotent insertion, owner-scoped list and unread count, mark-read and mark-all-read | Exactly the ADR012 §19.2 row |

### CT17-P6-PRIVILEGES-2026-11-26-r14 — CO09 learning materials (within ADR012 §19.2, 26 November 2026)

| Relation | Runtime privileges | Implemented consumer | Ceiling |
|---|---|---|---|
| `learning_materials` (course) | SELECT, INSERT; UPDATE (title, publication_status, text_content, external_video_url, object_key, original_filename) | `LearningMaterialService` uses existing `CourseContentRepositoryImpl` insert, content replacement and publication SQL for text, canonical external video and protected PDF materials | Exactly ADR012 §19.2's material row |

### CT17-P6-PRIVILEGES-2026-11-26-r15 — AS08 timed attempts (26 November 2026)

| Relation | Runtime privileges | Implemented consumer |
|---|---|---|
| `attempts` (assessment) | SELECT, INSERT; UPDATE (submitted_at, score_percentage) | AS08 scoped reads, numbering, discovery, row locking, capture and terminal transition |
| `attempt_answers` (assessment) | SELECT, INSERT; UPDATE (selected_options, is_correct) | AS08 captured reads/locks, answer replacement and exact-mask grading |

### CT17-P6-PRIVILEGES-2026-11-27-r16 — AS09 submissions (within ADR012 §19.2, 27 November 2026)

| Relation (schema) | Runtime privileges | Consumer |
|---|---|---|
| `submissions` (public) | SELECT, INSERT; UPDATE (object_key, original_filename, submitted_at, grade_percentage, feedback, graded_at) | AS09 learner reads, file replacement, owner listing/download/grading, CT27 producer admission |

### CT17-P6-PRIVILEGES-2026-11-27-r17 — IN06 discussion and reports (27 November 2026)

| Relation | Privileges | Consumer and rationale |
|---|---|---|
| `discussion_posts` (interaction) | SELECT, INSERT; UPDATE (is_hidden) | CT30 question/reply reads and inserts; parent FOR SHARE; CT32 FOR UPDATE and targeted hiding |
| `content_reports` (interaction) | SELECT, INSERT; UPDATE (status, resolved_at) | CT30 intake; CT32 queue, deterministic report FOR UPDATE and terminal resolution/dismissal |

### CT17-P6-PRIVILEGES-2026-11-28-r18 — AD16 current guidance (28 November 2026)

| Relation | Privileges | Consumer and rationale |
|---|---|---|
| `path_recommendations` (adaptive) | SELECT, INSERT | AD16 finds the unique newest continue/remedial row for an admitted Enrollment; AD06 keeps append-only INSERT |

### CT17-P6-PRIVILEGES-2026-11-29-r19 — AD08 adaptive settings (29 November 2026)

| Relation | Privileges | Consumer and rationale |
|---|---|---|
| `courses` (course) | SELECT, INSERT; UPDATE (id, title, description, prerequisite_description, publication_status, adaptive_enabled, adaptive_settings) | CO14 guarded atomic settings replacement for AD08; existing CO06/root operations retained |


### CT17-P6-PRIVILEGES-2026-12-02-r20 — IN11 user administration (2 December 2026)

Delegated by the Project Leader's PR #334 full-scope implementation instruction,
within the CT17-P6 ceiling and extension procedure. No live provisioning is authorized.

| Relation | Privileges | Consumer and rationale |
|---|---|---|
| `users` (auth) | SELECT, INSERT; UPDATE (password_hash, role, account_status) | Existing Auth consumers retained; CT12.user ordered FOR NO KEY UPDATE locks and targeted role/status writes. Email, display_name and id updates and DELETE remain prohibited. |

### CT17-P6-PRIVILEGES-2026-12-07-r21 — transactional Auth email

The Leader's explicit PR #360 delegation includes necessary database privileges.
[AUTH-EMAIL-2026-12-07-r1](decisions/authentication.md#transactional-authentication-email--7-december-2026)
adds only these V014 Auth relations; unrelated rows stay unchanged. This records
the bounded extension, not live provisioning or deployment authority.

| Relation | Privileges | Consumer and rationale |
|---|---|---|
| `registration_challenges` (auth) | SELECT, INSERT, DELETE; UPDATE (code_digest, issued_at, expires_at, sends, failures) | Private proof issuance/resend, failed attempts, atomic consumption and cleanup; no handle/email/deadline rewriting. |
| `auth_email_limits` (auth) | SELECT, INSERT, DELETE; UPDATE (uses) | Fixed-window admission and expired-counter cleanup; no key/window rewriting. |
| `auth_email_budgets` (auth) | SELECT, INSERT, DELETE; UPDATE (recovery, registration) | Durable submission reservations and old-date cleanup; no day rewriting. |

## Transactional authentication email activation

After protected integration and separate deployment authorization, populate the
custody-checked VM environment file through the existing operator channel:

- `SMTP_HOST=smtp.resend.com`, `SMTP_USERNAME=resend`, `SMTP_PASSWORD` from the
  Leader-managed sending-only, domain-restricted key. Mandatory authenticated,
  verified STARTTLS on port 587 stays fixed in code.
- `PASSWORD_RESET_EMAIL_FROM=noreply@auth.codemastery.app`,
  `PASSWORD_RESET_FRONTEND_ORIGIN=https://codemastery.app`, TTL `PT30M`.
- Generate independent 32-random-byte hex `REGISTRATION_OTP_SECRET`; never reuse
  JWT/provider secrets. Set `REGISTRATION_EMAIL_ENABLED=true` when configured.
  Missing configuration keeps registration closed and existing login available.
- Keep the reviewed `AUTH_EMAIL_*` limits/reserves unless separately qualifying
  a change. Reconcile actual provider usage and other senders before activation;
  the local ledger is not a provider quota API. Use the isolated SMTP sink for
  synthetic/demo traffic, never Resend or a production test bypass.

Preflight checks exact effective values before startup. Auth ingress limits use
the socket peer, with bounded campus-NAT bursts; forwarding, cookie, path and
upload boundaries remain. Limits/queues assert no production throughput guarantee.
Perform separately authorized real-mail registration and reset smoke tests before
claiming activation; domain/DKIM/SPF verification alone proves neither SMTP
authentication nor receipt. Keep tracking disabled. Resend processes recipients
and message contents; its [published policy](https://resend.com/security/gdpr/)
states US storage and 30-day email/log retention on Free. Tokyo selects sending
routing, not data residency. Transport TLS is not end-to-end encryption or a
delivery guarantee; provider-account and risk decisions remain with the Leader.

## Compatibility references

<a id="phase-4-release-pipeline--23-november-2026"></a>

See the [release workflow](release.md#operational-workflow) and its scoped ADR015 amendments.

<a id="minio-client-licence-and-corresponding-source"></a>

See [MinIO Client source and distribution obligations](decisions/release-and-deployment.md#minio-client-source-and-distribution-obligations), including exact source custody and pending public-conveyance authority.

<a id="leader-approved-path-bindings--31-october-2026"></a>

See the [Leader-approved DP01 TLS path binding](decisions/release-and-deployment.md#dp01-tls-path-binding).

<a id="dp01-minio-community-initializer--31-october-2026"></a>

See the [complete original initializer record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-minio-community-initializer--31-october-2026), [current initialization procedure](#runtime-topology-and-tooling) and effective [runtime containment](decisions/runtime-and-storage.md#release-runtime-containment-and-credential-handling). The dated qualification does not confer current artifact admission.

<a id="dp01-https-ingress-integration--31-october-2026"></a>

See the [TLS path binding](decisions/release-and-deployment.md#dp01-tls-path-binding), [ingress policy](decisions/runtime-and-storage.md#ct17-runtime-policy) and [original DP01 HTTPS ingress integration record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-https-ingress-integration--31-october-2026).

<a id="dp01-postgresql-alpinesu-exec-image-hardening--2-november-2026"></a>

See the [PostgreSQL image decision](decisions/runtime-and-storage.md#adr003-postgresql-image) and the [original DP01 PostgreSQL Alpine/su-exec image hardening record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-postgresql-alpinesu-exec-image-hardening--2-november-2026); final remediation F4 is the [byte-clean image](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#f4-3-november--byte-clean-postgresql-adopted).

<a id="dp01-pre-release-security-hardening--2-november-2026"></a>

See [runtime containment](decisions/runtime-and-storage.md#release-runtime-containment-and-credential-handling) and the [original DP01 pre-release security hardening record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-pre-release-security-hardening--2-november-2026); cited findings are [F1 `mc`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#f1--minio-initializer-mc) and [F11 backend packages](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#f11--backend-ubuntu-packages).

<a id="dp01-final-security-remediation--3-november-2026"></a>

See [runtime containment](decisions/runtime-and-storage.md#release-runtime-containment-and-credential-handling) and the [original DP01 final security remediation record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-final-security-remediation--3-november-2026); cited findings are [F1 project-built `mc`](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#f1-3-november--project-built-mc-adopted) and [F11 Java 25.0.5 and trust store](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#f11-3-november--java-2505-and-the-trust-store).

<a id="dp01-independent-review-remediation--3-november-2026"></a>

See [security qualification and admission](decisions/release-and-deployment.md#security-qualification-and-admission-boundaries) and the [original DP01 independent-review remediation record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-independent-review-remediation--3-november-2026).

<a id="dp01-post-merge-security-requalification--3-november-2026"></a>

See [security qualification and admission](decisions/release-and-deployment.md#security-qualification-and-admission-boundaries) and the [original DP01 post-merge security requalification record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-post-merge-security-requalification--3-november-2026).

<a id="dp01-release-image-security-remediation--23-november-2026"></a>

See [security qualification and admission](decisions/release-and-deployment.md#security-qualification-and-admission-boundaries) and the [original DP01 release image security remediation record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#dp01-release-image-security-remediation--23-november-2026).

<a id="one-time-setup-leader"></a>

For ADR015 A1.8 and the ADR017 one-time setup, see [release verification](release.md#verify-and-hand-off-the-package), [ADR015 A1.8](decisions/release-and-deployment.md#adr015-a18-operator-procedure-future-candidates), the [bootstrap boundary](#runtime-topology-and-tooling) and the [original setup record](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/deployment.md#phase-5-one-time-setup-executed--23-november-2026).
