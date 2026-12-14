# Release

## Overview and scope

This guide covers building, qualifying, admitting and promoting immutable offline
release packages. [Release and deployment decisions](decisions/release-and-deployment.md)
own ADR015 and its scoped A1/A2 amendments, security admission and publication
limits. [Deployment](deployment.md) owns the VM; [Recovery](recovery.md) owns state
protection. A candidate, an admitted draft, a published release and a deployed
application are different states. Source was checked at
`490f7bf6fb826a7d7a3fb80b5a4f024b6a153493`; no workflow dispatch is performed by
following this document's maintenance history.

## Publication observation — 12 December 2026

During the README documentation work, GitHub metadata recorded
[`v1.0.1`](https://github.com/chi-thanh-nguyen/codemastery/releases/tag/v1.0.1)
as published at **2026-12-11 22:40 UTC** (**12 December 2026, UTC+7**), with
`draft=false`, `prerelease=false` and source
`687c5d93751d6f25bb7569ec4e119a13c3569809`. This dated observation preserves
the README's earlier publication fact; it is not a permanently current “latest
release” label, a fresh artifact/admission audit or evidence of deployment,
current service health or independent application acceptance. Historical VM
observations retain their dates and limits in
[Deployment](deployment.md#recorded-rc2-deployment--24-november-2026).

## Prerequisites and authorization boundaries

V014 adds transactional Auth email state and mandatory registration proof.
Pre-V014 binaries are not approved rollback targets; additive migration
compatibility does not preserve that security requirement. The package must use
matching migration, runtime-matrix and Auth-consumer fixtures. Follow
[Recovery](recovery.md#prerequisites-and-authorization-boundaries) before reopening
admission after restore; release qualification does not activate Resend.

- Use the reviewed `main` workflow/tooling and a full source SHA on `main`.
  The latest authenticated evaluation of every live required check must be
  completed and successful. Newer failed/unfinished evaluations refuse; older
  failures stay in the manifest as superseded evidence. A2 authenticates Actions
  jobs and restricts equal-tree CodeQL fallback; check-name text alone is unsafe.
- Production secrets, VM/cloud operations, exposure, vulnerability acceptance and
  public publication are not granted by pipeline implementation or qualification.
- Promotion needs the Leader's first-attempt dispatch plus that account's approval
  in `release-admission` (required reviewer, no administrator bypass, `main` only),
  all read back and bound to the exact candidate manifest digest and finding set.
- Before any public conveyance, obtain F1/F5 licensing disposition. Keep exact
  modified AGPL `mc` Corresponding Source with its archive; do not imply MinIO
  server legal clearance from functional qualification or Console disablement.

## Explicit upload configuration and handoff

Future candidates require repository `MAX_UPLOAD_SIZE` in explicit bytes; see
[CT09.config](decisions/runtime-and-storage.md#delegated-production-upload-selection--5-december-2026)
for the selected cap and framing rule. The current tooling tests the archived
ingress and refuses missing/mismatched upload binding even for an older source;
promotion smoke uses the admitted manifest value. Legacy packages keep their own
verifiers and gain no retroactive upload qualification.

The candidate summary supplies the exact tag, manifest digest and all-severity
finding count for `stage=promote`. The Leader must choose the version and make the
separate admission decision; `accept_critical_or_high` stays false without explicit
authority. A summary grants no admission, publication or deployment authority.

## Operational workflow

### Build and qualify a candidate

Actions → **Release** → **Run workflow**, branch `main`, `stage=candidate`.
Optional `revision` is a full source SHA; `public_origin` defaults to the approved
`https://codemastery.app`. An optional `compatibility_baseline` verifies migration
preservation against a declared revision, not an observed VM state.

The workflow builds five linux/amd64 candidates outside the VM:

| Service | Artifact source |
| --- | --- |
| PostgreSQL | `infrastructure/postgres`, pinned Alpine/su-exec byte-clean image |
| MinIO | Minimal server from `infrastructure/vm/Dockerfile.minio-server` |
| Initializer | `infrastructure/minio`, project-built `mc` plus matching source archive |
| Backend | `backend`, approved runtime and trust-store policy |
| Frontend | `frontend`, `release` target, same-origin `/api` and explicit public origin |

Archive/reload identity equality precedes exact-byte qualification: initializer
against the exact server, backend trust store and runtime privileges, PostgreSQL
layer equivalence, frontend UID/configuration/ingress hardening and the disposable
preflight/load/provision/update-refusal smoke. The smoke's temporary release names
are runner-only pre-admission rehearsal; `deploy.sh deploy` with real public TLS
is not exercised there. Backend packaging skips tests; source CI remains separate.

Pinned Trivy runs default and comprehensive vulnerability scans using one database
per stage and emits per-image SPDX JSON SBOMs. Nothing is ignored. Findings are
recorded for admission, not accepted by a severity pass threshold. The manifest
records scanner/database timestamps, scan coverage, exact image identities,
archive/source hashes, migrations, qualification and source-check evidence.
GitHub/Sigstore attestations bind all package files to `release.yml` on `main` at
the tooling SHA; they do not promise reproducible builds or independent review.

The result is a private-to-writers draft
`candidate-<12-hex>-<run>-<attempt>`, marked NOT ADMITTED. No existing tag/draft is
overwritten. A new run produces new artifacts requiring their own admission.

### Admit and promote

1. Review the draft summary, all findings, scan coverage and exact
   `release-candidate.json` SHA-256. Check source qualification's decisive and
   superseded results and current checks before accepting the candidate.
2. Dispatch **Release** on `main` with `stage=promote`, `candidate`,
   `candidate_manifest_sha256`, unused `version=v<x.y.z>`, `accepted_findings`
   equal to the complete finding count and optional one-line `note`.
   `accept_critical_or_high` defaults false; acceptance of those findings requires
   the explicit input and the Leader's actual risk decision.
3. Read `Admission request`; approve only that reviewed request in the pending
   `release-admission` deployment. Cancel/reject/nonapproval admits nothing.
   A rerun cannot admit: dispatch a new first-attempt run.
4. The workflow re-derives and seals `admission.json`, attests it before executing
   candidate images, verifies candidate/package provenance, retags without changing
   identities, re-saves and verifies both image-store identity models, rescans,
   runs the release-archive smoke and stores draft `v<x.y.z>`.

Every rescan row must belong to the admitted candidate's same service/advisory/
package and installed version, at no higher severity. New/escalated/re-versioned
findings or reduced scan coverage refuse promotion; build and admit a new
candidate. An approval comment is recorded data and grants no extra scope.

### Verify and hand off the package

Download every draft asset. Before running any checked-out code, verify
`release.json`'s attestation with the operator's trusted `gh`, exact signer
`release.yml@refs/heads/main`, source ref `main`, tooling digest and no self-hosted
runner. Then use clean separate checkouts for `tooling.sha` and `source_revision`.
The source's own verifier may predate the package format and must not be used.
The single executable [bootstrap procedure](deployment.md#using-a-release-package-with-deploysh)
remains in Deployment because the existing regression suite executes that literal
block; it is the package-verification handoff, not a second release workflow.

`verify-release.sh PACKAGE --version VERSION --source CHECKOUT --store STORE`
checks the entire manifest/archive/admission chain and source hashes. Containerd
manifest identities and graphdriver config identities are distinct; use the VM's
actual store, never infer it after failed discovery. It prints the required
`deploy.sh` arguments; it grants no operation. Offline verification needs a
previously trusted Sigstore root and shipped bundles and proves what the attested
workflow recorded; online GitHub run/approval readback is required to verify the
authenticated accounts. Keep the archive and exact `mc-source.tar.gz` together.

### Publication

The pipeline leaves drafts, creates no public tag or registry image and uploads
no workflow artifacts. Public un-drafting/tagging/binary conveyance requires a
separate Leader act and the licensing determination. Drafts are mutable by
writers; verification detects changes. Retention has no automatic deletion or
expiry in this mechanism. Repository immutable-release settings are a separate
Leader decision, not selected here.

## Verification

Check the exact package's file names, lengths, SHA-256 map, both identity models,
source/tooling distinction, signer/ref/digest, candidate qualification, SBOM and
scan coverage, complete admitted findings, admission's own dispatch-run bundle,
online account/approval records and migration compatibility. Keep candidate,
admission, promotion, publication and deployment results separately attributable.
Synthetic REHEARSAL admissions and disposable smoke passes are never admission.

## Failure handling and troubleshooting

| Failure | Safe response |
| --- | --- |
| Required CI missing, malformed or newer unfinished/failed | Preserve decisive/superseded/ignored evidence; do not combine attempts or bypass authentication. |
| Missing/weakened admission environment or mismatched actor | Stop before admission; separately restore authorized configuration. |
| Existing candidate/version/draft | Use a new candidate/version; never overwrite an existing identity. |
| Attestation, hash, source or image mismatch | Refuse package before running repository code or loading images. |
| New finding or coverage loss | Build a new candidate and obtain its new admission. |
| Partial draft or cancelled run | Preserve diagnosis; cleanup is limited to the workflow's own partial creation. |

## Limitations and related references

GitHub/OIDC/Sigstore/runner trust, scanner lag, mutable drafts and compromise of
trusted `main` remain recorded risks, not accepted here. Latest-check evaluation
has a recorded read cutoff; later failing CI does not retroactively revoke its
snapshot. Scan results are exact-artifact/date facts, not reachability proof.
See [Testing](testing.md#ci), the [decision index](decisions/README.md),
[deployment evidence](deployment.md#recorded-rc2-deployment--24-november-2026) and
the [AI disclosure](../README.md#ai-and-third-party-service-disclosure).
