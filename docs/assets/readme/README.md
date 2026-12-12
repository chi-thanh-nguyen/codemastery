# README showcase provenance

These are real CodeMastery application captures, made on **12 December 2026
(UTC+7)**. They document selected rendered states, not full-product acceptance or
a deployment. Application source:
[`687c5d93751d6f25bb7569ec4e119a13c3569809`](https://github.com/chi-thanh-nguyen/codemastery/commit/687c5d93751d6f25bb7569ec4e119a13c3569809).
Only documentation and these assets changed after that baseline.

## Environment and data

The existing `sample-data/manage.py provision --profile expanded-v1` workflow
built this checkout's PostgreSQL, SMTP fixture, backend and frontend images,
then prepared an owned, loopback-only disposable Docker installation. Private
custody was kept outside the checkout. No shared, staging or production target
was used; no production UI, business rule, seed file or API contract was edited.

Provisioning completed with runtime readbacks of 150 graded quiz attempts,
180 expanded memberships, 30 submissions (20 graded), 60 discussion posts/replies,
10 content reports and 9 audit events. These are run-specific observations, not
permanent demo guarantees or educational outcomes. Original `final-v1` baselines
were preserved; the `baseline/p1` account had no quiz attempt when captured.

Names, account identities and content are synthetic/versioned sample data. No
password, token, cookie, environment file, operator identity or private custody is
included in the images. Normal login forms were used; credentials were consumed
privately in memory and neither logged nor retained in browser storage exports.

## Capture inventory

All routes below are registered production routes in
[`routePaths.ts`](../../../frontend/src/routes/routePaths.ts) and composed by
[`AppRouter`](../../../frontend/src/routes/index.tsx). None uses `/preview`, a
mock API, an injected view model, DOM replacement or fabricated display state.

| Image | Synthetic account key | Route and observed state |
| --- | --- | --- |
| [Learner Home](learner-home.webp) / [Dark Home](learner-home-dark.webp) | `user/learner-002` (Blake Adams) | `/home`; C++ Fundamentals 6/9 lessons (66%), resume position and explained remedial guidance |
| [Mastery Map](mastery-map.webp) | `user/learner-002` | `/courses/17db89b7-d3d1-5477-aade-e36fa76c1076/mastery`; 1 Mastered, 2 Learning, 2 Weak skills and a prerequisite-remediation reason, produced by submitted quizzes |
| [Lesson reader](lesson-reader.webp) | `baseline/p1` | `/courses/68ea4540-e9da-5605-9054-28b29afa0992/lessons/28a0dcbc-cc05-59f7-bcf2-7ab591581299`; original “Program Output” text, code and recommended Easy practice; Unknown mastery is intentional |
| [Instructor skills](instructor-skills.webp) | `user/instructor-03` (Taylor Bennett) | `/teach/courses/17db89b7-d3d1-5477-aade-e36fa76c1076/skills`; owned graph with String operations selected to inspect its two prerequisites; no edit saved |
| [Administrator audit](admin-audit.webp) | `baseline/admin` | `/admin/audit`; nine application-generated user/role/moderation events, with UTC time semantics and filters |

Playwright **1.63.0**, Chromium, desktop viewport **1280 × 900 CSS pixels**,
device scale **2** (2560 × 1800 image pixels), `en-US`, `Asia/Ho_Chi_Minh` and
reduced-motion preference were used. Home has Light and Dark captures through the
application's actual System theme; all other captures use Light. README's
`<picture>` follows the viewer's colour-scheme preference, with Light as fallback.
Waits used route arrival, rendered content, completion of loading states and
font readiness. No fixed sleep, live-pixel retouching, crop, resize, composite or
generated illustration was used. These are viewport captures; content below the
fold remains scrollable in the application. The Instructor capture scrolls the
document 260 CSS pixels to frame the graph and selected-skill form; other captures
start at the top. The pointer is placed outside the content before capture.

PNG captures were encoded with **lossless WebP** (`cwebp -lossless -z 9 -metadata
none`), retaining every pixel and removing ancillary metadata. Original temporary
PNGs and capture automation stayed outside the repository. The relative image
paths work on GitHub. Each displayed image has descriptive alternative text in
its owning document; README links the two gallery views directly from its
workspace table. The original six image files, hashes, capture settings and
application-source revision are unchanged by the editorial refinement.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `learner-home.webp` | 121,658 | `e18d897282da25bc7a16bce0c2e98b7af3633f4a52c72e43ebc31ff32de7fa4f` |
| `learner-home-dark.webp` | 121,712 | `14440571417a14bc6082ab4b287e4154ace7238ee52b353ea3022bda054d18c2` |
| `mastery-map.webp` | 130,374 | `1caed7f683e5a87ca4bfd690b8ec6c9cf00761ecbfc5596733da9d696f2dff03` |
| `lesson-reader.webp` | 132,496 | `8e718dcb667c8b9b362d7a7113aab61701dd37b07bc92a5aaedcc94ecde1be2b` |
| `instructor-skills.webp` | 85,638 | `77e97b66241703cee1c7cdf0d2d3881a6ce279087373b84c1bc2a69e6032a010` |
| `admin-audit.webp` | 94,590 | `f34a692580f17f803540bb65e6c93d8014c1fa5fea89a3995bba828c1eb01de7` |

Total: **686,468 bytes** for all six images (about 670 KiB).

## Additional workspace views

README features Home, the Mastery Map and the Instructor skill graph inline.
These additional production-route views complete the learning and administration
showcase; their exact routes and synthetic accounts are in the inventory above.

### Lesson reader

![Production Lesson reader with original programming content, code examples and course navigation.](lesson-reader.webp)

Original Program Output material, Unknown skill state and recommended Easy
practice, shown before the learner completes the lesson.

### Administrator audit

![Administrator audit workspace displaying application-generated user, role and moderation events with filters.](admin-audit.webp)

Real audit records from the local sample-data workflow. The screen states its
UTC time semantics; in the application, further rows are available by scrolling.

## Rights and attribution

The lesson screenshot displays original synthetic CodeMastery text from
[`02-course-python-fundamentals.sql`](../../../sample-data/seed/02-course-python-fundamentals.sql).
The slide title is visible, but its protected PDF contents are not reproduced.
No imported teaching excerpt, PDF page, YouTube frame or external promotional
image is embedded in these screenshots. The populated catalogue's underlying
materials retain [SD05 notices](../../../sample-data/expanded-v1/NOTICE.md) and
[exact resource provenance](../../../sample-data/expanded-v1/resources.json).

The CodeMastery logo and interface are project work; bundled typography and
course-mark artwork retain their existing notices and use terms. C/C++ artwork
is used in this academic documentation context; see the
[CourseMark registry](../../../frontend/src/shared/components/CourseMark.tsx)
and adjacent SVG notices. MIT does not relicense third-party materials.
[Credits](../../credits.md) preserve license exclusions and actual AI/tool use.
No asset from the Nixtio or Panze design references is included.

## Presentation research

The actual upstream READMEs were inspected on 12 December 2026. They informed
documentation principles, not product claims or borrowed layout/assets.

| Reference | Principle selected for CodeMastery |
| --- | --- |
| [Immich](https://github.com/immich-app/immich#readme) | Establish identity and a real product image early; make documentation easy to reach. |
| [Plane](https://github.com/makeplane/plane#readme) | Show recognizable workspaces and connect feature descriptions to product screens. |
| [Dify](https://github.com/langgenius/dify#readme) | Give a clear start path, state prerequisites and link deeper operational guidance. |
| [Open edX](https://github.com/openedx/openedx-platform#readme) | Explain authoring/learning responsibilities and separate development from production operations. |
| [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy#readme) | Keep identity, navigation and badges visually consistent; send installation/development detail to dedicated guides. |

CodeMastery's README leads with identity and Home, explains mastery, then shows
the three workspace roles and Instructor graph before the Quick Start. Reader
and Administrator screenshots remain available in this gallery, with direct
links from the root workspace table. One populated local-start path remains
executable in README; Setup and sample-data own the complete environment,
alternative-start, custody and recovery instructions. Adaptive learning and
Testing retain the detailed behavior and evidence boundaries; the dated release
publication observation lives in the Release guide. Credits own detailed rights,
provenance and AI disclosure. Existing README anchors remain addressable.

### Header refinement

The original 72 px mark was compared with 96, 128 and 160 px alternatives in
GitHub GFM output rendered locally with GitHub-style CSS at desktop and mobile
sizes. The selected 128 px mark, one H1, combined description and four centred
badges strengthen the identity without delaying the first product image in those
comparison renders. These previews approximate GitHub's layout; comparison
measurements and separate native GitHub verification are recorded in the PR.
VM/CodeQL coverage remains documented in Testing's CI section.

## Maintaining the images

1. Start from an explicitly identified source revision and read current
   [sample-data instructions](../../../sample-data/README.md#unified-local-management).
   Provision a new owned `expanded-v1` installation; keep any custom `--state-dir`
   consistent across commands. Never point seeding at an existing/shared database.
2. Retrieve only the selected account through the private `credential` command,
   sign in normally, and visit the corresponding production routes above. Use
   the same viewport/theme/locale and wait for real content and fonts to settle.
   Select String operations in the Instructor graph without saving changes.
3. Capture the viewport, inspect every frame and encode losslessly. Do not
   recreate observed values in mocks or edit the product for a better screenshot.
   Relative visit labels and dates will naturally differ in a new installation.
4. Update this revision, inventory, observations and hashes together with the
   images and README captions. Keep secrets, custody and raw captures untracked.
   Use the documented ownership-aware cleanup when finished.

## Verification boundary

- The managed disposable profile completed successfully, including protected-file
  byte readbacks and its built-in activity/Auth-boundary assertions.
- The six selected browser captures completed without page errors or unexpected
  failed HTTP responses; anonymous session restoration is excluded from that count.
- All six lossless WebP files decoded to exactly the same RGBA pixels and
  2560 × 1800 dimensions as the original PNGs.
- GitHub's GFM API accepted README, including the `picture`/`source` markup.
  Its output was reviewed locally with GitHub-style Markdown CSS at 1440, 768
  and 375 px in Light and Dark (six combinations): all images loaded, Home
  selected the correct theme image and no document-level overflow occurred.
  This local preview does not execute GitHub's Mermaid enrichment; the native
  GitHub viewer must supply that diagram.
- During the initial capture pass, 26 external README/credits URLs and badges
  returned successful HTTP responses. The continuation checks the complete
  refined documentation again; its final link/render counts are recorded in the
  PR. Local paths and retained README anchors are verified against the tree.
- Captions and product statements were reconciled with production routes,
  clients, backend services, configuration, sample data and owning documentation.
  `v1.0.1` publication was read back from GitHub metadata; no current deployment
  or application acceptance is inferred.
- Disclosure migration, source notices, bounded placement, final diff, whitespace
  and task-specific credential exclusion were reviewed.

The checks are author verification/self-review by OpenAI Codex. They are not an
independent CODEOWNER review, a complete functional/a11y/browser audit, measured
learning improvement, real-provider email delivery, security admission, deployment
or current production-health evidence. No backend/frontend behavior was changed;
the full behavior test suites were not rerun for this documentation-only delta.
Hosted CI is left to the pull request and was not awaited. Historical execution
and acceptance gates remain in [Testing](../../testing.md).
