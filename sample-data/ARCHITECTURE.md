# Sample-data architecture

Decision: `CT15-SD05-MANAGEMENT-2026-12-04-r1`, authorized by the Project Leader on
4 December 2026 for existing [SD05 #341](https://github.com/chi-thanh-nguyen/codemastery/issues/341)
and historical [PR #342](https://github.com/chi-thanh-nguyen/codemastery/pull/342).
The authorized content-preserving successor and sole active remediation destination
is [PR #347](https://github.com/chi-thanh-nguyen/codemastery/pull/347).
Author implementation/verification does not establish independent acceptance.

## Selection and scope

Keep authored definitions and required offline resources in Git. Compose three
independent profiles through one operator interface and one guarded runtime.
Preserve the five baseline SQL files, namespace identities, academic P1–P3 oracles,
all eight languages and the entire expanded curriculum. Production persistence,
Flyway, APIs, business algorithms, infrastructure and default CI are unchanged.

The incoming sample-data tree at `43e5e81d` is **248 files / 5,436,223 bytes**;
expanded materials are **230 files / 3,164,831 bytes**. The largest file is the
676,545-byte baseline PDF; the largest expanded PDF is 290,429 bytes. The existing
SQL/JSON representations are proportionate to this scale. A large textual diff is
not evidence that a data platform or remote artifact service is needed.

| Alternative | Integrity and compatibility | Maintenance / operator cost | Availability / overhead | Decision |
| --- | --- | --- | --- | --- |
| Separate manual baselines and expanded-only runner | Existing contracts preserved; no common profile admission | Repeated operator decisions, fragmented discovery | Offline, no new dependencies | Improve |
| Git-local sources with shared profile admission/runtime | Exact seed checksums and ordering; unchanged identities and payloads | One command family, independently testable pure admission | Offline resources; existing tools only | Selected |
| Convert every seed to new JSON or generated SQL | Requires another proof of protected academic equivalence | Considerable rewrite/review for no demonstrated benefit | Offline; negligible size benefit | Rejected |
| LFS or versioned download bundles | Requires actual pinned availability and integrity/recovery handling | Client/server or publishing/cache lifecycle | Additional dependencies; no current size pressure | Defer until measured growth/churn warrants |
| Separate repository or data pipeline service | Introduces version coordination and failure boundaries | Highest long-term maintenance cost | New infrastructure and possible cost | Disproportionate |

These judgments prioritize security, content correctness and reproducibility over
file counts or speed. The selected design also preserves reviewability, licensing,
private credentials, recovery and academic compatibility without increasing CI
infrastructure. Future profile additions require an explicit contract/inventory
change; this registry is deliberately not a general plugin system.

## Sources of truth and lifecycle

| Category | Authority / ownership | Git and runtime lifecycle |
| --- | --- | --- |
| Baseline accounts, Courses, Chapters, Lessons and text | Five `seed/*.sql` files; existing Auth/Course/Assessment/Adaptive owners | Immutable current bytes; ordered, guarded exact-match inserts in PostgreSQL |
| Baseline Skills, Questions, Quizzes, Assignments, P1–P3 enrollments | Same seeds and CT15/CT36; independently approved oracles | No generated scores/mastery; Final enrollments are approved baseline definitions |
| Expanded curriculum, graph and assessment composition | `expanded-v1/catalogue.json`; Course/Adaptive | Authored nested definitions; stable UUIDv5; transport rows generated in memory |
| Expanded original question bank | `expanded-v1/questions.json`; Assessment | Canonical prompts/options/keys; Quizzes reference logical keys, not copies |
| Imported originals, conversions and adapted lessons | `materials/expanded-v1/`; `resources.json`; Course | Retained pinned bytes, checksums and attribution; every local file enumerated |
| PDF resources and baseline slides | Retained materials and license notices | Git source bytes; protected API uploads produce private MinIO objects and DB references |
| External videos | Exact resource metadata and approved embed URLs | Links only; no video downloads, rehosting or claimed future playback guarantee |
| Profile composition and compatibility | `profiles.json`; coordinated existing owners | Ordered seed paths, baseline hashes, selected accounts and expected baseline counts |
| Synthetic credentials | Shared runtime and existing application BCrypt helper; Auth | Generated per owned run; root/salts/hashes only in private operator custody |
| Learner activity scenarios | Existing runtime/API scenario definitions; module owners | Actual application APIs generate membership, attempts, scores, progress, mastery, submissions, notifications and audit |
| Runtime domain state | Application producers and PostgreSQL/MinIO | Never committed as dumps, volumes or generated seed outcomes |
| State, locks and mutation journals | Profile/checkout/operator/daemon/resource-bound custody | Outside checkout, 0700 directory / 0600 files; retained on uncertainty and cleanup |
| Scenario expectations and historical evidence | `capabilities.json`, optional `verify_api.py`, `docs/testing.md` | Versioned expectations and revision-bound author evidence; not canonical educational content or independent acceptance |
| Unit/E2E and academic fixtures | Existing backend test support/scenarios and E2E lifecycle | Independent approved fixture/evaluation contracts; no consolidation into demo credentials or runtime dumps |

Retain source snapshots alongside adapted lessons: their roles are provenance,
renderer-compatible conversion and pedagogical selection. No tested regeneration
procedure currently reconstructs every edited lesson byte, so removing originals
or adaptations would lose useful evidence/content. Retaining these modest assets
is intentional. Do not commit redundant SQL payloads or downloadable archives.

Third-party works remain outside CodeMastery's MIT grant. Learn X adaptations keep
CC BY-SA 3.0; MDN prose keeps its recorded share-alike terms; TypeScript retains
its documentation/code distinction; PostgreSQL retains its permission notice.
CS50 PDFs keep CC BY-NC-SA 4.0 attribution and noncommercial/share-alike restrictions.
See [NOTICE](expanded-v1/NOTICE.md) and exact resource-level license records; this
sample bundle does not acquire unrestricted commercial redistribution rights.

## Profile composition and interfaces

```text
sample-data/
  README.md                  operator entrypoint; advanced baseline procedures
  ARCHITECTURE.md             this decision, lifecycle and research
  profiles.json               interim-v1 -> final-v1 -> expanded-v1 composition
  manage.py                   shared commands
  seed/                       original five SQL files, unchanged
  materials/                  original PDF and all expanded licensed resources
  expanded-v1/                canonical JSON, loader, notices, scenarios and tests
    provision.py              compatibility entrypoint, no duplicate implementation
  tooling/
    dataset.py                pure parsing, integrity, semantic admission, payloads
    runtime.py                private state, owned lifecycle, SQL/API orchestration
    Credentials.java          existing application-classpath BCrypt helper
    test_manage.py            profile, admission and recovery regressions
```

`interim-v1` loads only 01/02 and two accounts. `final-v1` composes those with
03/04/05, the Administrator/P1–P3 accounts and protected L01 PDF. It leaves P1–P3
learning outcomes unmaterialized for the approved evaluation scripts.
`expanded-v1` composes Final plus the complete showcase and actual API activity.
All profiles use the same positively owned fresh disposable stack lifecycle.
Independent profiles use separate custody; changing a custody's profile is refused,
not interpreted as an upgrade. Historical SD05 profiles remain in SD03 #190;
SD01–SD04 Issue identity/history remains untouched.

Pure admission imports no runtime module and creates no state, lock or service.
It checks registry composition/order, baseline hashes, JSON duplicate keys/schema,
resource/source hashes, exact retained inventory, ownership/DAGs, assessment masks,
difficulty coverage and Course-local references. Runtime imports that boundary,
then applies existing ownership/attestation/transaction/journal mechanisms.
Baseline seed, Lesson and PDF bytes are also checked on the captured buffer used
for SQL or upload, so a file edit during image building cannot bypass admission.
Keep the cohesive runtime together: splitting Docker, API and cleanup into separate
frameworks would obscure the identity and mutation journal they share.

Before initial custody is saved, the Unix Docker daemon must return a nonempty
identity. Unavailable Docker leaves no root/hash/inventory pair to reconcile.
Existing legacy SD05 custody without a profile field means `expanded-v1`, preserving
its original location and credentials. Capability verification requires ready
expanded custody and takes the same exclusive lock as provisioning/cleanup.
Completed relational materialization retains private canonical row fingerprints
and input identity for read-only reruns; it does not relax fresh-load deadline or
exact-conflict guards. Cleanup persists retirement before quiescing known owned
writers; ambiguous resource creation remains a non-adoption/non-deletion boundary.
After known application writers quiesce, cleanup also stops positively owned
PostgreSQL/MinIO before refusing deletion for a late ambiguous storage verifier.
Unresolved application shutdown keeps the backing services; mismatched resources
are never stopped or removed.
Admin recovery contains an unsettled temporary change even if its first read
fails; a temporary database value overrides a completed restoration acknowledgement.
It attempts both owned application shutdowns even when retirement cannot be saved.
Permanent custody-write failure is reported as durability UNVERIFIED and requires
manual reconciliation before further commands; no durable fencing is claimed.
Capability cycles checkpoint successful temporary-state observation and restoration
so a post-restore notification retry only reads against its original baseline.
Actual owner publication/Course-order readback precedes new cycle completion.
Known rejected optional restorations remain a manual boundary, with no replay.
An unsettled Admin probe is reconciled under all target/input/start guards before
stack restart; refusal attempts containment only on the verified same daemon and
independently owned application IDs. Malformed inspections or timed-out deletion
checks keep their resource unresolved while other validated writers can stop.
Failed shutdown-result persistence reports unresolved roles separately from
durable retirement. Pure pre-admission failure remains outside custody access.
Admin restoration acknowledgements require a separate durable successful readback;
legacy missing proof preflights before startup. Initial daemon failure is contained
only after an independently verified same-daemon probe; otherwise shutdown stays
unresolved. Active reorder retries verify original order before another change.
Automated HTTP exchanges use `docker exec` against the immutable owned backend
ID, reaching `127.0.0.1:8080` inside that container. Generated credentials, bearer
tokens and cookies travel only in stdin, never command arguments or diagnostics.
The fixed bounded relay uses the existing Ubuntu image's Bash and coreutils;
no image, application, network service or production dependency is added. Core
and conditional optional-verifier requests share this transport. Host loopback
ports remain for the browser; browser endpoint replacement and a privileged Docker
or compromised-container operator are outside this automated-transport guarantee.
Container starts have a durable not-submitted/pending/acknowledged transition.
Pending or missing legacy start markers are never inferred from a stopped snapshot:
provisioning refuses start replay, and cleanup preserves backing services/resources
until manual reconciliation. Positively known other application writers can still
stop. No legacy custody is silently upgraded or discarded.
The optional verifier additionally requires `--ack-exclusive-use`, captures all
owner-visible publication originals before hiding, and restores only bound saved
states. Initially Hidden fixtures and active legacy cycles without originals refuse.
Concurrent outside browser/API/Docker edits remain unsupported; no publication CAS
or product API change is introduced.
Pending initial attestation can reconcile only on the same verified empty cluster.
The current qualification excludes educational accuracy and preserves all
educational bytes and stored keys; technical integrity and scoring remain in scope.

See [operator commands](README.md#unified-local-management) and
[verification limits](../docs/testing.md#sd05-dataset-management-modernization--4-december-2026).

## Professional-project evidence

Primary-source inspection on **4 December 2026**; comparisons informed responsibility
boundaries, not copied implementation or assets.

| Source / revision | Mechanism inspected | Applicability and limits |
| --- | --- | --- |
| [PrairieLearn importer](https://github.com/PrairieLearn/PrairieLearn/blob/ef1f0d1e398099f5169202bdebbf6c6c908c18ed/apps/prairielearn/src/sync/syncFromDisk.ts), [assessment definition](https://github.com/PrairieLearn/PrairieLearn/blob/ef1f0d1e398099f5169202bdebbf6c6c908c18ed/exampleCourse/courseInstances/SectionA/assessments/homework/template/infoAssessment.json), `ef1f0d1e` | Stable authored content identities, assessment references, disk-to-SQL admission and named lock | Supports declarative canonical sources and serialized loading; its production importer/variants do not replace our stronger seed guards or approved persistence |
| [freeCodeCamp builder](https://github.com/freeCodeCamp/freeCodeCamp/blob/3f5f698edbff91185bbc1a15f0c2f0d18c1cc5c7/curriculum/src/generate/build-curriculum.ts), [ignore rules](https://github.com/freeCodeCamp/freeCodeCamp/blob/3f5f698edbff91185bbc1a15f0c2f0d18c1cc5c7/curriculum/.gitignore), [seed command](https://github.com/freeCodeCamp/freeCodeCamp/blob/3f5f698edbff91185bbc1a15f0c2f0d18c1cc5c7/tools/scripts/seed/seed-demo-user.js), `3f5f698e` | Authored curriculum to ignored generated aggregate; reusable seed presets | Generate transport data and share commands; its delete/reset and fabricated completion behavior is explicitly unsuitable here |
| [Moodle backend](https://raw.githubusercontent.com/moodle/moodle/MOODLE_405_STABLE/admin/tool/generator/classes/course_backend.php), [CLI](https://raw.githubusercontent.com/moodle/moodle/MOODLE_405_STABLE/admin/tool/generator/cli/maketestcourse.php), `MOODLE_405_STABLE` | Size/fixed-data profiles, shared generators, actual file-storage API and timing | Supports explicit profiles and API-produced files; developer-mode bypass and weaker account reuse are not adopted |
| [Open edX demo-course Makefile](https://raw.githubusercontent.com/openedx/openedx-demo-course/master/Makefile), `master` | Separate editable course/library sources and packaging/import commands | Source/derived duplication can serve distribution; no need to copy its committed bundles when our local loader already works |
| [Git LFS v3.8.1 specification](https://raw.githubusercontent.com/git-lfs/git-lfs/v3.8.1/docs/spec.md), [GitHub archives](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/managing-git-lfs-objects-in-archives-of-your-repository) | SHA-256/size pointers, separate object server/cache; archives contain pointers by default | Additional availability/client dependency not justified by measured assets |
| [GitHub immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases), [large-file guidance](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) | Explicit release lifecycle and optional immutability; evaluate size/churn | Reconsider only with measured need and publication authorization; no hypothetical unpublished bundle |
| [PostgreSQL 17 bulk-load guidance](https://www.postgresql.org/docs/17/populate.html) | Transactions and performance trade-offs; dropping constraints removes integrity protection | Keep transactions and constraints; do not import bulk-platform tuning for a small showcase |
| [CS50x](https://cs50.harvard.edu/x/license/), [Python](https://cs50.harvard.edu/python/license/), [SQL](https://cs50.harvard.edu/sql/license/), [Web](https://cs50.harvard.edu/web/license/) | Explicit CC BY-NC-SA 4.0 notices | Preserve resource attribution/license boundaries; course-level terms do not relicense unrelated linked content |

Moodle/Open edX references are branch/date-bound; exact SHAs were unavailable.
The Open edX Makefile was inspected; its CI workflow was not. GitHub platform docs
are inspection-date references. These limits do not establish current runtime
behavior, educational effectiveness or independent CodeMastery acceptance.
