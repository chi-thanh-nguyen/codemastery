# Expanded-v1 local showcase

An explicitly opt-in, curated SD05 dataset under `CT15-SD05-2026-12-04-r1` and [Issue #341](https://github.com/chi-thanh-nguyen/codemastery/issues/341). It preserves the existing `interim-v1` and `final-v1` seeds and CT36 P1–P3 evaluation oracles. Historical SD05 profile work remains part of SD03.

Use the [shared management entrypoint](../README.md#unified-local-management) for
all three profiles. The commands below remain compatible and delegate to that
same implementation; [architecture](../ARCHITECTURE.md) owns storage and lifecycle.
The application-classpath credential helper now lives in `../tooling/Credentials.java`.

## Provision and retrieve one account

Follow the [shared prerequisites](../README.md#unified-local-management), including the Docker Compose plugin. Run from the repository root. No production VM, shared environment, existing Compose database or operator-supplied passwords are used.

```bash
python3 sample-data/expanded-v1/provision.py provision
python3 sample-data/expanded-v1/provision.py status
python3 sample-data/expanded-v1/provision.py credential user/learner-001
```

The first command builds this checkout, creates a private Docker network and loopback-only application/frontend, prepares every synthetic credential automatically, loads both baselines plus the expanded catalogue, uploads real PDFs and creates business activity through existing APIs. It prints the actual local URLs and non-sensitive measurements. No individual passwords, hashes, policy values, deadlines or material uploads are entered manually.

Only the explicit `credential` lookup displays a selected email/password on the controlling terminal. It refuses noninteractive execution and never writes the credential to stdout/stderr or a redirectable log pipe. Use it privately; do not capture its output in logs, screenshots, Issues or PRs. `baseline/admin`, `baseline/instructor`, `baseline/learner` and `baseline/p1`–`baseline/p3` select the unchanged baseline identities in this fresh disposable installation.

## Inventory

| SD05 addition | Authored inventory |
| --- | ---: |
| Published / hidden Courses | 20 / 4 |
| Adaptive-enabled / disabled published Courses | 8 / 12 |
| Chapters / published Lessons / hidden Lessons | 64 / 160 / 8 |
| Text / verified external-video / PDF materials | 168 / 24 / 16 |
| Course-scoped Skills / original Questions | 100 / 600 |
| Quizzes / Assignments | 136 / 24 |
| Deterministic Learners / Instructors | 60 / 8 |
| API-registered Learner | 1 |
| Memberships / graded Quiz Attempts | 180 / 150 |
| Submissions (graded / pending) | 30 (20 / 10) |
| Discussion roots / replies / reports | 30 / 30 / 10 |

The first counts describe the versioned inventory. Runtime quantities require a successful full run and database/API readback; they are not inferred from this table. One baseline L01 PDF is provisioned separately and is not counted among the sixteen SD05 PDFs.

| Language | Published Course | Stable Course key | Adaptive |
| --- | --- | --- | --- |
| python | Python Object-Oriented Programming | `course/python-oop` | Yes |
| python | Python Data Structures | `course/python-collections` | No |
| python | Python Practical Programming | `course/python-practical` | No |
| cpp | C++ Programming Fundamentals | `course/cpp-fundamentals` | Yes |
| cpp | C++ Object-Oriented Programming | `course/cpp-oop` | No |
| cpp | C++ STL and Generic Algorithms | `course/cpp-stl` | No |
| c | C Programming Fundamentals | `course/c-fundamentals` | Yes |
| c | C Pointers and Memory Management | `course/c-memory` | No |
| java | Java Programming Fundamentals | `course/java-fundamentals` | Yes |
| java | Java Object-Oriented Programming | `course/java-oop` | No |
| java | Java Collections and Exceptions | `course/java-collections` | No |
| javascript | JavaScript Fundamentals | `course/javascript-fundamentals` | Yes |
| javascript | JavaScript DOM and Events | `course/javascript-dom` | No |
| javascript | Modern JavaScript Programming | `course/javascript-modern` | No |
| typescript | TypeScript Fundamentals | `course/typescript-fundamentals` | Yes |
| typescript | Advanced TypeScript Types | `course/typescript-advanced` | No |
| csharp | C# Programming Fundamentals | `course/csharp-fundamentals` | Yes |
| csharp | Object-Oriented C# and .NET | `course/csharp-oop` | No |
| sql | SQL and Relational Database Fundamentals | `course/sql-fundamentals` | Yes |
| sql | SQL Joins and Advanced Queries | `course/sql-joins` | No |

The four hidden Instructor Workshops contain actual worked examples and an unpublished practical brief. `instructor.06@example.test` owns only these workshops; Instructor 07 owns one SQL Course; Instructor 08 has no Courses, providing an honest empty workspace. Other Instructors own multiple Courses. Learner 060 is locked; several active Learners have no memberships.

## Content and licenses

The majority of instruction is selected or adapted from pinned Learn X in Y Minutes, MDN, TypeScript Handbook and PostgreSQL documentation. Original CodeMastery framing, four short gap supplements, assessments and assignment briefs are identified separately. [resources.json](resources.json) lists exact retained files, original authors, source URLs/revisions, retrieval date, transformations and SHA-256 values. [NOTICE.md](NOTICE.md) and the retained license files govern redistribution; imported content is excluded from the repository MIT license. CS50 PDFs require noncommercial academic use and share-alike compliance.

All sixteen PDFs were downloaded as real PDF bytes, structurally checked, scanned for active content, rendered and inspected; they are uploaded through CT09 and protected downloads are compared byte-for-byte. Videos use verified real IDs and approved `youtube-nocookie.com` embeds, with official-source, oEmbed and player availability/embed checks recorded. Browser playback, regional restrictions and future provider availability are separate limitations. Provisioning uses retained resources and never repeats discovery or downloads/rehosts videos.

## Safety, reruns and recovery

Default custody is the sibling directory `sd05-expanded-v1-state` outside the checkout, owned by the operator with mode 0700; files are 0600. It stores a high-entropy local credential root, original randomized BCrypt `$2b$14$` hashes, fixed per-run deadlines, daemon/resource IDs and mutation journal. Symlinks, public files, hard links and concurrent provisioning are refused. A custom physical path can be supplied consistently with `--state-dir PATH`; its parent must already exist.

Run the same provisioning command to resume or verify an unchanged dataset. Exact hashes/deadlines are reused; fresh matching rows are skipped and conflicts roll back the relational stage. Completed relational loads retain canonical row fingerprints for read-only drift verification, including seeded Quiz membership. Journal-authorized temporary Admin fields are reconciled before comparison. Attempts freeze Quiz composition. API effects are journaled and successful operations are not blindly replayed. A pending unknown mutation is reconciled only through an unambiguous business readback; otherwise provisioning stops and retains evidence/resources. Do not delete or edit custody to force a rerun. Completed, fingerprinted records can be verified after their deadlines expire. Incomplete/legacy loads without that evidence and unfinished deadline-dependent activity require a fresh disposable installation after expiry; original deadlines are never rewritten.

The command accepts no arbitrary application/database/storage URL. It pins a local Docker daemon and immutable resources, checks actual backend bindings, compares out-of-band PostgreSQL control identity with SQL and stored database attestation, and uses the owned private MinIO bucket. Only a newly created positively owned empty target is automatically attested. Existing developer/shared/staging/production targets are never adopted.

```bash
python3 sample-data/expanded-v1/provision.py cleanup
```

Cleanup durably records retirement before stopping writers. It validates exact recorded ownership and removes only owned containers, associated anonymous volumes and network. Ambiguous creations are never adopted or deleted; positively owned known writers are quiesced and cleanup stops for reconciliation. Interrupted cleanup can resume, while provisioning, credential lookup and verification refuse retired custody. Private custody and reusable build images remain; choose a new private state directory for another fresh installation. No normal startup, Flyway migration, default CI, release or deployment workflow loads SD05.

## Practical showcase

| Area | Accounts / Course | Demonstration |
| --- | --- | --- |
| Learner | Learners 001–025; Python OOP and other assigned Courses | Contrast strong/developing/gap Quiz outcomes, progress/resume, attempts, submissions, notifications and Mastery Maps. Learner 001 has completed manual progress; remaining cohorts vary. |
| Adaptive | Python Object-Oriented Programming, C++ Programming Fundamentals, Java Programming Fundamentals, JavaScript Fundamentals | Placement, branching prerequisites, mastery states, test-out/remedial/continue and selected uniform-difficulty practice; no hard block from prerequisite gaps. |
| Instructor | Instructors 01–07 | Course/content/Skill/assessment authoring, Learner insights, pending and graded submission review, Q&A replies. Instructor 06 provides hidden authoring states. |
| Empty / denied | Instructor 08; Learner 059; locked Learner 060 | Empty teaching space, active unjoined Learner and locked-login refusal; foreign/nonmember protected-file refusal. |
| Administrator | `baseline/admin` | User search/role/status, open/resolved reports, actual audit events and Course metrics. |
| Content | C, Python, SQL, JavaScript tracks | Native Markdown readings, mixed text/video/PDF Lessons and protected attachments. All eight tracks have substantive instruction. |

[capabilities.json](capabilities.json) gives source/contract references, exact logical bindings, reproducible scenarios, expected outcomes and observed evidence. A `NOT_RUN` row remains a verification limitation; do not present row counts as full-feature acceptance. Production routes, not preview fixtures, are used for browser verification.

Profile editing is unavailable on the inspected baseline. Profile displays sign-in information only. Recovery delivery requires configured SMTP; this local workflow sends no real recovery messages. Catalogue exposes supported search/prerequisite filters/pagination, not invented language/sort selectors. Unsupported future notification producers are explicitly excluded. Author and subagent checks do not constitute independent CODEOWNER or QA13 acceptance.

## Verification

```bash
python3 sample-data/expanded-v1/test_provision.py -v
# Explicitly against the recorded owned stack:
python3 sample-data/expanded-v1/test_provision.py --live -v
```

Additional optional live scenarios (after provisioning):

```bash
python3 sample-data/expanded-v1/verify_api.py --state ../sd05-expanded-v1-state --execute --ack-exclusive-use
```

The acknowledgement requires exclusive use of this disposable stack during
verification and recovery: no browser, API or Docker edits by another operator.
The custody lock serializes managed commands only. Owner reads capture each
publication original before any hide; initially Hidden fixtures refuse without
writes. Recovery uses journaled originals; active older cycles without them require
manual reconciliation. Publication APIs have no CAS/ETag contract, so this is an
operational precondition, not protection against concurrent outside edits.

Use the same private state path selected for provisioning. This verifier retains
one meaningful hidden authoring lab, a hidden one-second timing Quiz and real
application-generated history. These are explicitly separate from the versioned
catalogue floors. It exercises authoring/order/publication, cycle/ownership refusal,
conditional settings, mastery transitions, practice fallback, real timer expiry and
moderation. Unknown outcomes stop with the private journal retained.

The capability verifier requires a recorded ready expanded stack and holds the same
exclusive custody lock as provisioning/cleanup. It never creates a target as a side effect.
Durable subscenario checkpoints retain completed evidence without repeating
non-idempotent activity. Reversible visibility/order checks restore their original
state and retain the original notification baseline; every newly executed request
must satisfy its assertion. Unknown mutation outcomes still require reconciliation.
Once the temporary-state observation and restoration are checkpointed, retries
perform only post-restore reads against that baseline, without republishing.
Active legacy cycles without these checkpoints require manual reconciliation.
Admin recovery contains failed initial reads and contradictory restore readbacks.
If private-journal writes fail, it still attempts both owned application shutdowns;
`retirement persistence UNVERIFIED` requires manual reconciliation before any
further command. Permanent filesystem failure cannot provide durable fencing.
Restore acknowledgement is followed by owner publication or exact Course-order
readback before a new cycle completes. Failed readbacks retry only those reads.
A definitively rejected optional restoration also requires manual fixture/journal
reconciliation; it is not retried automatically and can leave content hidden.
Provisioning reconciles an unsettled Admin probe before restarting listeners.
If the existing stack cannot pass target/input/start admission, it retires and
attempts independently owned application shutdown instead; changed/unavailable
daemon identity leaves shutdown unresolved. Pure source admission still happens
before custody access, so invalid source requires an explicit operator cleanup.
Admin restore ACKs require a separately saved successful account readback before
startup may treat them as settled; legacy ACKs without proof are not backfilled.
An initial daemon refusal also enters containment, with no per-ID command until
the pinned daemon is independently verified. Reorder retries validate the original
order even when the earlier temporary observation failed.
The 5 December 2026 targeted-remediation authorization permits only reported
educational errata and occurrences with the same cause; it does not authorize a
whole-course, question-bank or PDF accuracy audit. Stored answer masks remain
unchanged fixture inputs for scoring and Adaptive verification. Corrected lesson
adaptations identify their errata and retain the original attribution/license.
Source snapshots, PDFs, licenses and all baseline seeds remain byte-identical.
For SQL provenance, `sources.start/end` now locate the retained SGML `sourcePath`;
`excerptStart/excerptEnd` preserve the converted Markdown selection coordinates.
Other excerpts retain source-native Markdown coordinates. `knownSourceErrata`
records named upstream errors outside published excerpts, with line numbers
relative to the resource's retained `path`; preserving these references does not
endorse those errors. See [targeted verification](../../docs/testing.md#sd05-targeted-finding-remediation--5-december-2026).

Offline checks cover namespace, ownership, DAGs, coverage, masks, composition, content/provenance and private custody. Live guards cover wrong cluster, unattested database, exact conflict and duplicate rejection with unchanged counts. [docs/testing.md](../../docs/testing.md#sd05-expanded-v1-author-verification--4-december-2026) owns actual commands, measured results and limitations.
