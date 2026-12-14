# Product gallery

<a id="readme-showcase-provenance"></a>
<a id="additional-workspace-views"></a>

The [README](../../../README.md) shows Learner Home and the Mastery Map.
Explore three more views from the same local build with synthetic data.
[Run the showcase](../../../README.md#quick-start) or
[check the capture details](#capture-inventory).

## Lesson reader

![Python lesson with print examples and an Easy practice quiz recommended for an unassessed skill.](lesson-reader.webp)

The learner hasn’t attempted a quiz yet. **Program Output** is still
**Unknown**, so the reader suggests Easy practice alongside the lesson.

## Instructor skills

![Instructor editing String operations with Typed expressions and Reference semantics selected as prerequisites.](instructor-skills.webp)

The instructor inspects the two prerequisites for **String operations**. The
[learner’s map](../../../README.md#why-mastery) shows how one of them leads
to a review recommendation.

## Administrator audit

![Audit log with filters for actions, users and UTC dates, showing role changes and account locks.](admin-audit.webp)

The sample workflow generated nine audit events. The log uses UTC and
shows more rows when you scroll.

## Capture inventory

These screenshots were taken on **12 December 2026 (UTC+7)** from application
source [`687c5d93`](https://github.com/chi-thanh-nguyen/codemastery/commit/687c5d93751d6f25bb7569ec4e119a13c3569809).
They document selected states of a local build. Only documentation and assets
changed between that revision and the README review.

All routes below are registered production routes in
[`routePaths.ts`](../../../frontend/src/routes/routePaths.ts) and composed by
[`AppRouter`](../../../frontend/src/routes/index.tsx). None uses `/preview`, a
mock API, an injected view model, DOM replacement or fabricated display state.

**Learner Home** ([Light](learner-home.webp), [Dark](learner-home-dark.webp)) · `user/learner-002` (Blake Adams)<br>
`/home`<br>
Six of nine lessons complete (66%) in C++ Programming Fundamentals, with a resume link and a review recommendation.

**[Mastery Map](mastery-map.webp)** · `user/learner-002`<br>
`/courses/17db89b7-d3d1-5477-aade-e36fa76c1076/mastery`<br>
Quiz results show one Mastered, two Learning and two Weak skills. The map explains which prerequisite to review.

**[Lesson reader](lesson-reader.webp)** · `baseline/p1`<br>
`/courses/68ea4540-e9da-5605-9054-28b29afa0992/lessons/28a0dcbc-cc05-59f7-bcf2-7ab591581299`<br>
Original “Program Output” text, code and recommended Easy practice. Unknown mastery is intentional.

**[Instructor skills](instructor-skills.webp)** · `user/instructor-03` (Taylor Bennett)<br>
`/teach/courses/17db89b7-d3d1-5477-aade-e36fa76c1076/skills`<br>
Owned graph with String operations selected to inspect its two prerequisites. No edit was saved.

**[Administrator audit](admin-audit.webp)** · `baseline/admin`<br>
`/admin/audit`<br>
Nine application-generated user/role/moderation events, with UTC time semantics and filters.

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
its owning document. The workspace descriptions in the root README link to
the three views above. The original six files, their hashes and the application
source revision are unchanged.

### Image integrity

<details>
<summary>File sizes and SHA-256 checksums for all six WebP files</summary>

`learner-home.webp` (121,658 bytes)<br>
`e18d897282da25bc7a16bce0c2e98b7af3633f4a52c72e43ebc31ff32de7fa4f`

`learner-home-dark.webp` (121,712 bytes)<br>
`14440571417a14bc6082ab4b287e4154ace7238ee52b353ea3022bda054d18c2`

`mastery-map.webp` (130,374 bytes)<br>
`1caed7f683e5a87ca4bfd690b8ec6c9cf00761ecbfc5596733da9d696f2dff03`

`lesson-reader.webp` (132,496 bytes)<br>
`8e718dcb667c8b9b362d7a7113aab61701dd37b07bc92a5aaedcc94ecde1be2b`

`instructor-skills.webp` (85,638 bytes)<br>
`77e97b66241703cee1c7cdf0d2d3881a6ce279087373b84c1bc2a69e6032a010`

`admin-audit.webp` (94,590 bytes)<br>
`f34a692580f17f803540bb65e6c93d8014c1fa5fea89a3995bba828c1eb01de7`

</details>

Total: **686,468 bytes** for all six images (about 670 KiB).

## Rights and attribution

The lesson screenshot displays original synthetic CodeMastery text from
[`02-course-python-fundamentals.sql`](../../../sample-data/seed/02-course-python-fundamentals.sql).
The slide title is visible, but its protected PDF contents are not reproduced.
No imported teaching excerpt, PDF page, YouTube frame or external promotional
image is embedded in these screenshots. The populated catalogue's underlying
materials retain [SD05 notices](../../../sample-data/expanded-v1/NOTICE.md) and
[exact resource provenance](../../../sample-data/expanded-v1/resources.json).

The CodeMastery logo and interface are project work. Bundled typography and
course-mark artwork retain their existing notices and use terms. C/C++ artwork
appears here for academic documentation. See the
[CourseMark registry](../../../frontend/src/shared/components/CourseMark.tsx)
and adjacent SVG notices. MIT does not relicense third-party materials.
[Credits](../../credits.md) preserve license exclusions and actual AI/tool use.
The screenshots contain no assets from external UI design studies. See the
[design credit](../../credits.md#design-inspiration) for the project's visual inspiration.

## Presentation research

The team studied these upstream READMEs on 12 December 2026 for documentation
structure and presentation only. No external layout or promotional asset was copied.

- [Immich](https://github.com/immich-app/immich#readme) — Establish identity and a real product image early and make documentation easy to reach.
- [Plane](https://github.com/makeplane/plane#readme) — Show recognizable workspaces and connect feature descriptions to product screens.
- [Dify](https://github.com/langgenius/dify#readme) — Give a clear start path, state prerequisites and link deeper operational guidance.
- [Open edX](https://github.com/openedx/openedx-platform#readme) — Explain authoring/learning responsibilities and separate development from production operations.
- [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy#readme) — Keep identity, navigation and badges visually consistent and send installation/development detail to dedicated guides.

### Header refinement

The initial implementation compared 72, 96, 128 and 160 px logo sizes with
local GitHub-style previews. The first review kept the 128 px mark and a
single title, moved workflow badges to project status and grouped Home with
the Mastery Map. The follow-up compared 128, 144 and 160 px in GitHub's
layout and selected 144 px. The three workspace links lead straight to their
screenshots here. [PR #367](https://github.com/chi-thanh-nguyen/codemastery/pull/367)
records the layout comparisons, additional references and verification limits.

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

The following observations belong to the original capture and refinement passes.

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
  returned successful HTTP responses. The PR records the subsequent
  checks of external URLs, local paths and retained anchors by revision.
- Captions and product statements were reconciled with production routes,
  clients, backend services, configuration, sample data and owning documentation.
  `v1.0.1` publication was read back from GitHub metadata; no current deployment
  or application acceptance is inferred.
- Disclosure migration, source notices, bounded placement, final diff, whitespace
  and task-specific credential exclusion were reviewed.

The original capture checks are author verification by OpenAI Codex. They are not an
independent CODEOWNER review, a complete functional/a11y/browser audit, measured
learning improvement, real-provider email delivery, security admission, deployment
or current production-health evidence. No backend/frontend behavior was changed;
the full behavior test suites were not rerun for this documentation-only delta.
Hosted CI is left to the pull request and was not awaited. Historical execution
and acceptance gates remain in [Testing](../../testing.md).
