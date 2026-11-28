# CodeMastery Data Model

## 1. Purpose and Scope

This document records the conceptual data model and data responsibilities of the
currently approved CodeMastery architecture. Its entity and relationship baseline
comes from section 9 of the
[canonical approved architecture](references/originals/approved-architecture.docx),
read together with the project requirements and module-boundary rules.

The approved concepts describe the information the system must represent. The
implementation constraints describe how persistence and storage must be governed.
Neither establishes that a physical schema or persistence behavior is implemented.

Sections 2–9 preserve the approved conceptual model. Section 11 records the
separately approved Batch 7A.1 physical baseline implemented in Batch 7A.2,
including the leader's `admin` role-literal amendment. Conceptual cardinalities
alone do not supply physical constraints; the explicit physical section does.
Feature-specific behavior still deferred is identified in section 12.

## 2. Data Storage Responsibilities

| Storage | Approved responsibility |
|---|---|
| PostgreSQL | Relational domain data, including skills and prerequisite relationships, learning progress, assessment information, mastery, recommendations, interaction data, and administrative audit information. |
| MinIO through its S3-compatible interface | Approved file-based content such as slides, attachments, and assignment submissions. |
| External video hosts | Video learning material accessed through external embed links. Project-hosted video and transcoding are outside scope. |

PostgreSQL represents the metadata/references needed to associate stored files
with domain records. File content belongs in object storage. Object-key generation
and bucket layouts remain application/storage contracts.
The initial object reference and filename columns are specified in section 11.
Protected file operations must use the approved storage abstraction and enforce
authorization, as required by the
[contribution storage rules](../CONTRIBUTING.md#object-storage-guidelines).

## 3. Core Domain Entities

The following entities are explicitly listed in the approved high-level data
model. Their responsibilities are conceptual, not field or table definitions.

| Entity | Approved conceptual responsibility |
|---|---|
| `User` | An account with a project role and account status. |
| `Course` | A course, its publication state, learner-facing prerequisite description, and adaptive settings. |
| `Chapter` | An ordered group of lessons within a course. |
| `Lesson` | A learning unit in the canonical course order. |
| `LearningMaterial` | Lesson material such as text, slides/attachments, or an external video link. |
| `Enrollment` | A learner's participation in a course, participation status, and most recent learning position. |
| `LessonProgress` | Progress for a lesson within an enrollment, including completion and mastery-based skipping. |
| `Quiz` | A diagnostic, practice, or test quiz with a time limit. |
| `Question` | A question and its answer information, associated skill, and difficulty. |
| `Attempt` | A learner's quiz attempt, including result, timing, and answered questions. |
| `AttemptAnswer` | An answer within an attempt and its correctness information, used in mastery updates. |
| `Assignment` | A file-submission assessment with a deadline. |
| `Submission` | A learner's assignment submission, instructor grade, and feedback. |
| `Skill` | A programming skill within a course. |
| `SkillPrerequisite` | A directed prerequisite relationship between skills. |
| `LearnerSkillMastery` | A learner's mastery level and state for a skill. |
| `PathRecommendation` | Recommendation history describing the recommendation type, target lesson, reason, and time. |
| `DiscussionPost` | Lesson Q&A, including original posts and replies. |
| `Notification` | An in-app notification for a user, including read status. |
| `ContentReport` | A user's report of content and its handling status. |
| `AuditLog` | A significant administrative action, identifying who acted, the action, its target, and when it occurred. |

Learner, Instructor, and Administrator are the approved roles of `User`.
The architecture treats role as an account attribute; it does not establish
separate persistent role or actor entities. Account states are conceptually
active/locked; section 11 defines their initial persistence representation.

The architecture explicitly describes the course's `adaptive_settings` as JSON
configuration for mastery thresholds. That conceptual configuration choice is
already approved. Its keys, threshold values, and application validation remain
deferred; section 11 selects JSONB without a database default.

## 4. Approved Relationships

Section 9 preserves the main relationships and cardinalities from the approved
architecture. `1:N` means one-to-many, `N:1` means many-to-one, and `N:M` means
many-to-many. These express conceptual cardinality without selecting minimum
participation, physical uniqueness, nullability, or foreign-key behavior.

- A `User` in the Instructor role is associated with courses. Learner
  participation is represented separately by the `User`–`Course` relationship
  through `Enrollment`.
- Course content follows `Course` → `Chapter` → `Lesson` → `LearningMaterial`.
  `Enrollment` relates a user and course, and has related `LessonProgress`
  records for lessons.
- Skills belong to courses. `SkillPrerequisite` relates skills, while lessons
  have an `N:M` relationship with skills. The architecture calls the lesson–skill
  association `LessonSkill`; this association name does not define an additional
  standalone persistent entity or a physical join-table schema here.
- A `Question` relates to a skill, and quizzes and questions have an `N:M`
  relationship. An `Attempt` relates to a user and quiz and has associated
  `AttemptAnswer` information; each answer relates to a question.
- The architecture lists the assignment parent relationship as `N:1`
  `Course/Lesson`. The conceptual description is preserved; section 11 implements
  required Course and optional Lesson references. A `Submission`
  relates to an assignment and a user.
- `LearnerSkillMastery` relates a user and skill. `PathRecommendation` relates
  an enrollment and a target lesson.
- `DiscussionPost` relates to a lesson and user and is self-referencing for
  replies. `Notification` relates to a user. `ContentReport` relates to its
  reporting user and refers to a `DiscussionPost` or `Lesson`. `AuditLog`
  relates to a user acting as the administrative actor.

These associations do not grant access to another module's internals. Data
sharing must preserve the approved
[module-boundary ADR](decisions/001-modular-monolith-module-boundaries.md).

## 5. Skill Graph Model

Every `Skill` belongs to one `Course`. Prerequisite relationships are directed
relationships between skills within that course, represented conceptually by
`SkillPrerequisite`. The graph is scoped to a course and must be acyclic;
relationships that would introduce a cycle must be rejected.

Skills and prerequisite relationships are relational domain data in PostgreSQL.
The graph concept does not select a separate graph database. Traversal algorithms,
cycle-detection implementation, recursive queries, and physical constraint
mechanisms remain outside this conceptual model.

## 6. Learning Progress and Mastery

`LessonProgress` represents lesson completion within an enrollment, including
lessons skipped through demonstrated mastery. `LearnerSkillMastery` represents
knowledge of a skill for a learner. Lesson completion and skill mastery are
distinct information; completing content does not by itself establish mastery.

The approved mastery states are `Unknown`, `Learning`, `Mastered`, and `Weak`.
`PathRecommendation` preserves explainable recommendation history: `continue`,
`skip`/Test-out, or `remedial`, together with the target lesson, reason, and time.
These concepts do not prescribe SQL columns or enum persistence.

The course structure retains canonical lesson order. Adaptive decisions guide
learning and mark related progress without rewriting that structure. Within the
adaptive flow, mastery changes and the related `LessonProgress` update must
succeed or fail together in one database transaction. Transaction propagation
and event execution details belong to later approved integration contracts.

Mastery thresholds and scoring formulas are not defined here. Their detailed
business rules belong in [adaptive-learning documentation](adaptive-learning.md)
when approved.

## 7. Assessment Data

`Quiz` and `Question` represent quiz assessments and their question content.
`Attempt` and `AttemptAnswer` represent learner attempts and answer-level results,
supporting results and attempt history. Question-to-skill associations provide
the conceptual link between assessment evidence and mastery.

Submitted-quiz results and answer-level information can drive real-time mastery
updates through the approved Assessment → Adaptive event mechanism. The event's
payload and execution contract are separate from this data model.

`Assignment` and `Submission` represent deadline-based file submissions,
instructor grading, and feedback. Manually graded file-submission assignments are
tracked for course assessment/completion grades but do not directly trigger
real-time adaptive mastery updates.

Section 11 defines the initial assessment representation and grading baseline.
Attempt limits and detailed application execution remain feature contracts.

## 8. Interaction, Notification, Reporting, and Audit Data

- `DiscussionPost` supports lesson Q&A with original posts and replies. Its
  conceptual self-reference does not define a thread-storage implementation.
- `Notification` represents in-app information delivered to a user and whether
  it has been read. Interaction owns notification creation and delivery;
  Adaptive provides recommendation/reason information through approved
  communication contracts.
- `ContentReport` represents a learner/user report of a discussion post or
  lesson and its handling status. Interaction owns content-report functionality;
  Admin handles reported content through approved module communication.
- `AuditLog` records significant administrative actions for accountability.
  Admin owns administrative auditing.

Admin/Reporting consumes learning information for metrics such as enrolment,
completion, quiz outcomes, and mastery distribution. It does not own adaptive
decisions. A reporting view or metric is not thereby a new persistent entity.

Section 11 defines the initial moderation, notification, and audit representation.
Concrete audit action codes and module execution contracts remain feature work.

## 9. Conceptual Relationship Summary

Responsibilities and module ownership follow the architecture's functional
responsibilities and the module-boundary ADR. Ownership identifies the logical
module responsible for the concept, not a SQL schema or permission to bypass
another module's public contract.

| Entity | Responsibility | Approved main relationships | Owning module |
|---|---|---|---|
| `User` | Account, role, status | `1:N` Course as Instructor, Enrollment, Attempt, Submission, Notification | `auth` |
| `Course` | Course and adaptive configuration | `1:N` Chapter; `1:N` Skill; `N:M` User through Enrollment; Instructor/User association | `course` |
| `Chapter` | Ordered lesson group | `N:1` Course; `1:N` Lesson | `course` |
| `Lesson` | Learning unit | `N:1` Chapter; `1:N` LearningMaterial; `N:M` Skill through the LessonSkill association | `course` |
| `LearningMaterial` | Lesson content | `N:1` Lesson; file references to object storage | `course` |
| `Enrollment` | Course participation and resume position | `N:1` User; `N:1` Course; `1:N` LessonProgress | `course` |
| `LessonProgress` | Lesson completion/mastery-based skip | `N:1` Enrollment; `N:1` Lesson | `course` |
| `Quiz` | Timed quiz assessment | `N:1` Course; `N:M` Question | `assessment` |
| `Question` | Question, answers, skill, difficulty | `N:1` Skill; `N:M` Quiz | `assessment` |
| `Attempt` | Learner quiz attempt | `N:1` User; `N:1` Quiz; `1:N` AttemptAnswer | `assessment` |
| `AttemptAnswer` | Answer-level assessment evidence | `N:1` Attempt; `N:1` Question | `assessment` |
| `Assignment` | Deadline-based file assessment | `N:1` Course/Lesson, as recorded in the architecture; submissions relate through Submission | `assessment` |
| `Submission` | Submitted file, grade, feedback | `N:1` Assignment; `N:1` User | `assessment` |
| `Skill` | Course programming skill | `N:1` Course; `N:M` Skill through SkillPrerequisite | `adaptive` |
| `SkillPrerequisite` | Directed prerequisite relationship | Skill–Skill within a course | `adaptive` |
| `LearnerSkillMastery` | Learner mastery for a skill | `N:1` User; `N:1` Skill | `adaptive` |
| `PathRecommendation` | Explainable recommendation history | `N:1` Enrollment; `N:1` Lesson | `adaptive` |
| `DiscussionPost` | Lesson Q&A and replies | `N:1` Lesson; `N:1` User; self-reference for replies | `interaction` |
| `Notification` | In-app notification/read status | `N:1` User | `interaction` |
| `ContentReport` | Content report and handling status | `N:1` User as reporter; refers to DiscussionPost or Lesson | `interaction` |
| `AuditLog` | Administrative action record | `N:1` User as actor | `admin` |

## 10. Physical Schema and Migration Policy

The approved implementation constraints are:

- PostgreSQL is the relational database; Flyway owns schema evolution.
- Versioned migrations belong under
  `backend/src/main/resources/db/migration/`.
- JPA mappings, entities, repositories, constraints, and migrations must remain
  consistent with the approved data model and each other.
- A migration that has been applied, or may already have been applied in another
  environment, must not be modified. Corrections require a new versioned
  migration.
- Seed/demo data is separate from schema migrations. Seed SQL belongs under
  `sample-data/seed/`; sample learning materials belong under
  `sample-data/materials/`.

The initial physical schema and migration ownership are recorded below. Follow the
[database and migration guidelines](../CONTRIBUTING.md#database-and-migration-guidelines)
and the [approved repository structure](repository-structure.md).

## 11. Approved Initial PostgreSQL Physical Baseline

The project leader approved Batch 7A.1 decisions A1–G3 and its complete table
specifications for implementation in Batch 7A.2. Before population, the leader
confirmed that V001–V006 had never been applied to a persistent project database.
This approval resolves the initial physical choices without adding conceptual
entities or changing module ownership. The administrative role's stored literal
is amended to `admin`; `administrator` is not an accepted stored value.

### Conventions

- PostgreSQL `public` schema; lowercase unquoted snake_case identifiers.
- Every entity and association row has application-generated UUID v4 `id`,
  stored as native `uuid` and mapped to Java `UUID`.
- Descriptive text and codes use `text`; finite sets use named CHECK constraints,
  without PostgreSQL ENUMs or lookup tables.
- Instants use `timestamptz`, Java `Instant`, and UTC handling. Only lifecycle
  timestamps are stored; no blanket creation/change timestamp pair exists.
- No database defaults for identifiers, timestamps, states, or booleans.
- Every FK explicitly uses `ON DELETE NO ACTION ON UPDATE NO ACTION` and is
  not deferrable. Referenced history is not implicitly deleted.
- PKs are named `pk_<table>` and FKs `fk_<table>_<fk_column>`; composite
  prerequisite FKs use the skill endpoint column as their naming suffix.
- Chapter, Lesson, and QuizQuestion parent/position uniqueness is
  `DEFERRABLE INITIALLY IMMEDIATE`; all other UQs are not deferrable.
- PK/UQ supporting indexes and the exact additional B-tree indexes below are
  the initial index baseline. No JSON, array, search, or reporting index exists.
- No schema seed data, UUID/timestamp generators, business triggers/functions,
  views, or module schemas are introduced.

### Migration Ownership and Complete Column Inventory

`NN` means NOT NULL; `NULL` means nullable. Each table's `id` is its named PK.
The six SQL files under `backend/src/main/resources/db/migration/` are the exact
DDL reference. The 23 tables implement 21 entities and two associations;
`lesson_skills` and `quiz_questions` do not add conceptual entities.

| Migration | Module | Table | Columns (PostgreSQL type, nullability) |
| --- | --- | --- | --- |
| V001 | auth | `users` | `id` uuid NN; `email` text NN; `password_hash` text NN; `display_name` text NN; `role` text NN; `account_status` text NN |
| V002 | course | `courses` | `id` uuid NN; `instructor_id` uuid NN; `title` text NN; `description` text NN; `prerequisite_description` text NULL; `publication_status` text NN; `adaptive_enabled` boolean NN; `adaptive_settings` jsonb NULL |
| V002 | course | `chapters` | `id` uuid NN; `course_id` uuid NN; `title` text NN; `position` integer NN |
| V002 | course | `lessons` | `id` uuid NN; `chapter_id` uuid NN; `title` text NN; `content_markdown` text NULL; `position` integer NN; `publication_status` text NN |
| V002 | course | `learning_materials` | `id` uuid NN; `lesson_id` uuid NN; `title` text NN; `material_type` text NN; `publication_status` text NN; `text_content` text NULL; `object_key` text NULL; `original_filename` text NULL; `external_video_url` text NULL |
| V002, V009 | course | `enrollments` | `id` uuid NN; `user_id` uuid NN; `course_id` uuid NN; `status` text NN; `resume_lesson_id` uuid NULL; `last_visited_at` timestamptz NULL (added by V009) |
| V002 | course | `lesson_progress` | `id` uuid NN; `enrollment_id` uuid NN; `lesson_id` uuid NN; `completed` boolean NN; `mastery_skipped` boolean NN |
| V003 | adaptive | `skills` | `id` uuid NN; `course_id` uuid NN; `name` text NN; `description` text NULL |
| V003 | adaptive | `skill_prerequisites` | `id` uuid NN; `course_id` uuid NN; `skill_id` uuid NN; `prerequisite_skill_id` uuid NN |
| V003 | adaptive | `lesson_skills` | `id` uuid NN; `lesson_id` uuid NN; `skill_id` uuid NN |
| V004 | assessment | `quizzes` | `id` uuid NN; `course_id` uuid NN; `title` text NN; `kind` text NN; `time_limit_seconds` integer NN; `publication_status` text NN |
| V004 | assessment | `questions` | `id` uuid NN; `skill_id` uuid NN; `prompt` text NN; `kind` text NN; `difficulty` text NN; `options` text[] NN; `correct_options` boolean[] NN |
| V004 | assessment | `quiz_questions` | `id` uuid NN; `quiz_id` uuid NN; `question_id` uuid NN; `position` integer NN |
| V004 | assessment | `attempts` | `id` uuid NN; `user_id` uuid NN; `quiz_id` uuid NN; `attempt_number` integer NN; `started_at` timestamptz NN; `expires_at` timestamptz NN; `submitted_at` timestamptz NULL; `score_percentage` numeric(5,2) NULL |
| V004 | assessment | `attempt_answers` | `id` uuid NN; `attempt_id` uuid NN; `question_id` uuid NN; `position` integer NN; `selected_options` boolean[] NN; `is_correct` boolean NULL |
| V004 | assessment | `assignments` | `id` uuid NN; `course_id` uuid NN; `lesson_id` uuid NULL; `title` text NN; `instructions` text NN; `deadline_at` timestamptz NN; `publication_status` text NN |
| V004 | assessment | `submissions` | `id` uuid NN; `assignment_id` uuid NN; `user_id` uuid NN; `object_key` text NN; `original_filename` text NN; `submitted_at` timestamptz NN; `grade_percentage` numeric(5,2) NULL; `feedback` text NULL; `graded_at` timestamptz NULL |
| V005 | adaptive | `learner_skill_masteries` | `id` uuid NN; `user_id` uuid NN; `skill_id` uuid NN; `state` text NN |
| V005 | adaptive | `path_recommendations` | `id` uuid NN; `enrollment_id` uuid NN; `lesson_id` uuid NN; `recommendation_type` text NN; `reason` text NN; `recommended_at` timestamptz NN |
| V006 | interaction | `discussion_posts` | `id` uuid NN; `lesson_id` uuid NN; `author_id` uuid NN; `parent_post_id` uuid NULL; `content` text NN; `created_at` timestamptz NN; `is_hidden` boolean NN |
| V006 | interaction | `notifications` | `id` uuid NN; `user_id` uuid NN; `message` text NN; `is_read` boolean NN; `created_at` timestamptz NN |
| V006 | interaction | `content_reports` | `id` uuid NN; `reporter_id` uuid NN; `discussion_post_id` uuid NULL; `lesson_id` uuid NULL; `reason` text NN; `status` text NN; `created_at` timestamptz NN; `resolved_at` timestamptz NULL |
| V006 | admin | `audit_logs` | `id` uuid NN; `actor_id` uuid NN; `action` text NN; `target_type` text NN; `target_reference` text NN; `occurred_at` timestamptz NN |

### State Catalogues

| Catalogue | Stored values |
| --- | --- |
| User role | `learner`, `instructor`, `admin` |
| Account status | `active`, `locked` |
| Publication | `hidden`, `published` |
| Enrollment | `active`, `completed`, `left` |
| Material | `text`, `file`, `external_video` |
| Quiz kind | `diagnostic`, `practice`, `test` |
| Question kind | `single_choice`, `multiple_choice`, `true_false` |
| Difficulty | `easy`, `medium`, `hard` |
| Mastery | `unknown`, `learning`, `mastered`, `weak` |
| Recommendation | `continue`, `skip`, `remedial` |
| Content report | `open`, `resolved`, `dismissed` |

Codes require explicit value mapping in future JPA enums; ordinal persistence
is not the contract. Audit action/target codes remain open nonblank text.

### Lifecycle and Payload Contracts

- Email identity is ASCII, trimmed and lowercased by the application using
  locale-independent handling. Only canonical lowercase, whitespace-free ASCII
  is stored, with email uniqueness. Full email syntax validation is application
  work; provider-specific dot/plus rewriting is not performed. `display_name`
  supplies the minimum profile. Passwords are encoded hashes only.
- Required descriptive text is nonblank. Optional descriptive text is absent
  or nonblank. Nullability follows lifecycle semantics, not convenience.
- Course/lesson/material/assessment visibility is `hidden` or `published`.
  Chapters are structural groups without independent publication state.
- One Enrollment exists per learner/course. Leaving retains progress and history;
  re-enrollment reuses the row and recomputes active/completed status. A resume
  Lesson is absent before the first visit. Progress uses completion and mastery
  skip flags; mastery skip must imply completion. Missing progress means neither.
- Persisted Chapter, Lesson, QuizQuestion, and captured AttemptAnswer positions
  are positive, 1-based integers. Sibling positions are unique; gaps are allowed.
- Material payloads are exclusive: text has only `text_content`; file has only
  `object_key` plus `original_filename`; external video has only its URL.
  Lesson Markdown is optional because material records can supply all content.
- Each file material/submission stores one opaque object key and original
  filename. Bucket stays configuration. No bytes, signed URLs, media type, size,
  or checksum are stored. Object-key generation and protected access are not DDL.
- Questions have ordered text options and a parallel boolean answer-key mask,
  with at least two entries, one dimension, lower bound 1, equal lengths, and
  no NULL elements. Single-choice/true-false has exactly one correct option;
  multiple-choice has at least one. True/false options are exactly `True`, `False`.
  Predict-output questions use these choice formats, without executing code.
- The application rejects blank option labels and ensures each selected mask
  matches its Question. All-false means unanswered. At attempt start it captures
  question membership/order in AttemptAnswer rows. Used Question definitions are
  immutable; edits create replacement Questions. Submitted attempts/answers are
  immutable in application behavior. No revision entity or snapshot engine exists.
- Quiz time limits are positive seconds. Attempt numbering is positive within
  learner/quiz. Expiry is captured at start; submission time and score are both
  absent while active and both present when submitted. Submission cannot predate
  start, and expiry follows start. Correctness is absent until submission.
- Initial quiz scoring is equal-weight exact selection-mask match, with incorrect
  or unanswered questions receiving zero and no partial credit. Percentage scores
  are 0–100, rounded half-up to two decimals. This is not a mastery threshold.
- Assignments require Course and may reference Lesson. One current Submission
  per assignment/user permits replacement before deadline while ungraded; graded
  records cannot be replaced initially. Latest submission time identifies the
  accepted file. Grade, nonblank feedback, and grading time are all absent before
  grading and all present afterward; grade is 0–100, and grading cannot predate
  submission. This does not implement deadline enforcement or grading.
- Current mastery is categorical only, unique per user/skill. A missing row means
  Unknown; explicit Unknown is allowed. No numeric mastery field is selected.
- Adaptive settings are SQL NULL or a JSON object; enabling adaptation requires
  a non-NULL object. Approved keys, thresholds, coverage, and graph validity must
  be validated by the application. No configuration default or JSON index exists.
- Recommendations retain enrollment, target Lesson, type, reason, and time without
  history-collapsing uniqueness. Their creation is application behavior.
- Discussion original posts have no parent; replies reference a root post in the
  same Lesson. Direct self-reference is rejected by the DB; one-level reply shape
  and visibility propagation are application rules. Notifications contain message,
  read flag, and creation time without a route/event framework.
- Reports target exactly one DiscussionPost or Lesson. Open reports have no
  resolution time; resolved/dismissed reports require one not preceding creation.
  Resolved means addressed by hiding content; dismissed closes without that action.
- Audit actor is mandatory; action, target type/reference, and occurrence time
  form the minimal durable record. Opaque audit targets deliberately have no FK.

### Exact Uniqueness and Additional Indexes

| Table | Unique constraints (columns) |
| --- | --- |
| `users` | `uq_users_email` (email) |
| `chapters` | `uq_chapters_course_position` (course_id, position) |
| `lessons` | `uq_lessons_chapter_position` (chapter_id, position) |
| `enrollments` | `uq_enrollments_user_course` (user_id, course_id) |
| `lesson_progress` | `uq_lesson_progress_enrollment_lesson` (enrollment_id, lesson_id) |
| `skills` | `uq_skills_course_id` (course_id, id) |
| `skill_prerequisites` | `uq_skill_prerequisites_edge` (course_id, skill_id, prerequisite_skill_id) |
| `lesson_skills` | `uq_lesson_skills_pair` (lesson_id, skill_id) |
| `quiz_questions` | `uq_quiz_questions_pair` (quiz_id, question_id); `uq_quiz_questions_position` (quiz_id, position) |
| `attempts` | `uq_attempts_user_quiz_number` (user_id, quiz_id, attempt_number) |
| `attempt_answers` | `uq_attempt_answers_question` (attempt_id, question_id); `uq_attempt_answers_position` (attempt_id, position) |
| `submissions` | `uq_submissions_assignment_user` (assignment_id, user_id) |
| `learner_skill_masteries` | `uq_learner_skill_masteries_user_skill` (user_id, skill_id) |

| Additional B-tree index | Columns |
| --- | --- |
| `ix_courses_instructor_id` | courses (instructor_id) |
| `ix_learning_materials_lesson_id` | learning_materials (lesson_id) |
| `ix_enrollments_course_id` | enrollments (course_id) |
| `ix_enrollments_resume_lesson_id` | enrollments (resume_lesson_id) |
| `ix_lesson_progress_lesson_id` | lesson_progress (lesson_id) |
| `ix_skill_prerequisites_prerequisite` | skill_prerequisites (course_id, prerequisite_skill_id) |
| `ix_lesson_skills_skill_id` | lesson_skills (skill_id) |
| `ix_quizzes_course_id` | quizzes (course_id) |
| `ix_questions_skill_id` | questions (skill_id) |
| `ix_quiz_questions_question_id` | quiz_questions (question_id) |
| `ix_attempts_quiz_id` | attempts (quiz_id) |
| `ix_attempt_answers_question_id` | attempt_answers (question_id) |
| `ix_assignments_course_id` | assignments (course_id) |
| `ix_assignments_lesson_id` | assignments (lesson_id) |
| `ix_submissions_user_id` | submissions (user_id) |
| `ix_learner_skill_masteries_skill_id` | learner_skill_masteries (skill_id) |
| `ix_path_recommendations_enrollment_id` | path_recommendations (enrollment_id) |
| `ix_path_recommendations_lesson_id` | path_recommendations (lesson_id) |
| `ix_discussion_posts_lesson_id` | discussion_posts (lesson_id) |
| `ix_discussion_posts_author_id` | discussion_posts (author_id) |
| `ix_discussion_posts_parent_post_id` | discussion_posts (parent_post_id) |
| `ix_notifications_user_id` | notifications (user_id) |
| `ix_content_reports_reporter_id` | content_reports (reporter_id) |
| `ix_content_reports_discussion_post_id` | content_reports (discussion_post_id) |
| `ix_content_reports_lesson_id` | content_reports (lesson_id) |
| `ix_audit_logs_actor_id` | audit_logs (actor_id) |

### Database Versus Application Integrity

The database enforces approved PK/FK existence, uniqueness, nonblank scalar text,
state values, positive ordering/time limits, array shape/key cardinality, material
variants, score ranges, and row-local lifecycle checks. Skill prerequisites have
course-qualified composite FKs, duplicate-edge prevention, and self-edge rejection.

The application must enforce full DAG acyclicity with concurrency protection;
LessonSkill/QuizQuestion/assignment/progress/resume/recommendation course consistency;
enrollment/role eligibility; same-Lesson root replies; quiz membership and selected
mask compatibility; deadline/expiry behavior; grading calculations; used-definition
and history immutability; configuration validation; and authorization/storage use.
Independent FKs do not establish all of those cross-aggregate rules.

Mastery and related LessonProgress updates remain one application database
transaction through approved module contracts. No linking FK or business trigger
replaces that orchestration. Course representations/scalar JPA entities are
accepted under CO01 (PR #77 and Issue #30); Course queries/access services remain
unimplemented. Shared MVC tests and structural fixtures are not feature-level
Course/Auth/PostgreSQL integration evidence. DDL does not prove access behavior.

## 12. Deferred Feature and Future Schema Work

The approved initial physical decisions above are no longer deferred. Later
changes require new Flyway migrations after this baseline; an applied or possibly
applied migration must never be edited.

Still deferred: additional profiles/storage metadata/submission history, numeric
mastery if an approved algorithm needs it, adaptive configuration
keys/thresholds/routing and evidence aggregation, module interfaces/events/
transaction execution, and proven future indexes. Password recovery is
implemented under AU07 (PR #239) using the approved CT02 contract and the additive
V007 table, which grants nothing; real SMTP delivery and independent review remain
outstanding. Seed/demo content remains separate under `sample-data/`; no migration
supplies application account records.

### CT01 account/identity contract supplement — approved, integration pending

The [CT01 technical contract](decisions/001-modular-monolith-module-boundaries.md#11-ct01-completion-proposal--pending-authoritative-integration)
records **CT01-2026-10-21-r1**, technically approved on 2026-10-21 under the
Project Leader's explicit CT01/CT03 delegation. New detail is
[LEADER_APPROVED](decisions/README.md#approval-status-labels); existing effective approvals retain
their own provenance. Protected review and merge remain required. Preserve
ADR002 `CT01.core` and the immutable V001 schema without change: Auth owns
`users.id/email/password_hash/display_name/role/account_status`; role literals
remain `learner/instructor/admin`, account states `active/locked`. Self-registration
supplies role Learner/status active; neither is client-controlled.

**2026-10-18 bounded approval update:** the Leader explicitly signed off only
CT01.identity and its limited U01 current-identity binding in this Codex session,
referring to ADR001 §11.4's shape already integrated through PR #82. This is
technical approval, not a manual GitHub PR review or a waiver of remaining review,
implementation/deployment or actual-verification gates. The distinct 2026-10-21
approval and personal risk acceptance below do not alter that historical scope.

The approved read-only Auth application facade exposes only current self UUID/current
role and a bounded Course-consumed UUID-to-public-displayName lookup. Nested boundary
types in existing `UserAccountService.java` replace no domain/entity type.
Other modules do not query/join `users`, import Auth repositories/entities/security
principals, receive password hashes/email/account state, or use a JWT role claim
as current authorization. Auth checks committed current account state on each
protected request; fail closed on missing/locked accounts or state-read failure.
This is request-time validation, not a promise to cancel already admitted work.

No token/session/revocation/version column or table is introduced. The selected
client-local logout cannot revoke a copied JWT: it can remain usable until its
15-minute expiry while the account is active; unlock before expiry can restore
usability. On 2026-10-21 the Leader personally accepted these specific residual
risks, including unaffected other tabs/devices and already-admitted requests
(ADR001 §11.3); delegated technical authority is not substituted for that acceptance.
Recovery/reset persistence (CT02), Admin mutations (CT12), instructor display REST
composition (CT21), physical changes and actual verification remain separately
gated. Current instructorId-only catalogue DTOs do not claim full human-readable
instructor acceptance.

### CT03 read predicates — approved, integration pending; no schema/mutation approval

[ADR001 §12](decisions/001-modular-monolith-module-boundaries.md#12-ct03-access-and-consumer-contract-reconciliation)
records **CT03-2026-10-21-r1**, technically approved on 2026-10-21 under the
Project Leader's explicit CT01/CT03 delegation; new CT03-owned decisions are
LEADER_APPROVED. Effective catalogue/identity approvals
retain their existing scope. Full U07 remains unresolved for CT40.lesson-read.
It consumes V002's existing membership states and Course/Chapter/Lesson/Material
references without changing schema, state catalogues or lifecycle invariants in
§11. Application-level ancestry consistency remains necessary beyond independent
FK existence. No field, constraint, mutation or transaction propagation is added;
CT22 retains enrolment/progress/resume operations and CT40 retains structural
lookup contracts. Interaction's existing lesson_id suffices for the approved
lesson-only read assertion: Course derives ancestry privately; no Course field,
structural projection or repository access is added to Interaction. Access rules,
failure precedence and all seven Java signatures are defined only in ADR001.

### Notification fields — `CT11.read` (field set only) — CT11-READ-FIELDS-2026-11-08-r1 — DELEGATED_PARTIALLY_APPROVED

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

**Decision.** The notification representation keeps the approved V006 baseline: message, read state and creation time (with the identifier that CT11.read selects). No `type` and no `link`/source field are added, and no migration is required. Messages are plain text written by the creating module through CT11.create and name the course or lesson in words where useful. The frontend renders them as plain text and never infers a type or link from the text.

**Effect on DESIGN r6 S15.** Final notification rows are message-only with one neutral glyph and the unread indicator; the per-type tint circles and source links stay Preview.

**Alternatives considered.** A `type` enum column (rejected now: migration for presentation only); `type` plus a stored internal link (rejected now: migration and an open-redirect validation surface); deriving the type in the UI from the text (rejected: fragile, invented semantics). Either column may be proposed later as a CT11 amendment with its migration.

**Still pending in CT11.** List, paging and mark-read operations (rest of CT11.read), CT11.create and CT11.reminders. **Owners for review.** Interaction, frontend lane, Leader. **Unlocks.** FE28 presentation; IN07 representation.

## 13. References

- [Canonical approved architecture](references/originals/approved-architecture.docx)
  and [architecture Markdown](architecture.md), especially sections 6–9:
  conceptual entities, relationships, adaptive integration, and storage choices.
- [Canonical course requirements](references/originals/project-requirements.pdf)
  and [requirements Markdown](requirements.md), especially sections 3–6:
  user roles, course/progress/assessment/interaction responsibilities, the
  mastery-based advanced direction, and quality requirements.
- [Modular-monolith boundary ADR](decisions/001-modular-monolith-module-boundaries.md):
  ownership, encapsulation, approved interactions, and transactional consistency.
- [Repository structure](repository-structure.md): approved documentation,
  backend, migration, seed, and material locations.
- [CONTRIBUTING database/migration rules](../CONTRIBUTING.md#database-and-migration-guidelines)
  and [storage rules](../CONTRIBUTING.md#object-storage-guidelines): persistence
  consistency, versioned evolution, file references, and authorization.
- [AGENTS.md](../AGENTS.md): source precedence, architectural invariants, and
  handling of undefined decisions.

This document preserves the conceptual model and records the separately approved
initial physical baseline under that source hierarchy. It does not amend
governance or immutable reference artifacts.


## CT06 production and enablement proposal — no physical change

> **8 November 2026 scope update:** the following proposal is historical. [ADR005 §§3–7/9](decisions/005-batch-01-contract-approvals.md#9-amendments-prerequisites-and-compatibility) now approves Course-owned closed JSON settings, latest-per-skill evidence policy, U08/U09 and the Course-row transaction guard. Its new PR remains unmerged. No SQL column, migration or numeric mastery/history ledger is added.

The [CT06 reconciliation and proposal](adaptive-learning.md#19-ct06-reconciliation-and-completion-proposal)
is the detailed pending policy record. It preserves V002 Course-owned JSONB settings,
V003 skill/mapping ownership, V004 Assessment evidence and V005 categorical mastery;
V006 introduces no mastery settings. No numeric mastery, event/policy ledger, JSON
key/default, timestamp or migration is added. Independent foreign keys do not prove
same-Course membership, complete immutable evidence or coverage readiness. U08/U09
callables, production policy values, settings-change/replay consistency and actual
verification remain explicit approval gates; a non-NULL JSON object does not satisfy
them. This reference neither approves the proposal nor expands persistence scope.


### FE07 membership operations (27 October 2026)

ADR002 revision `FE07-2026-10-27-r1` newly approves CT22.membership under explicit
Leader delegation in PR #101, pending protected integration. Existing V002 remains
unchanged: one canonical user/Course row, statuses active/completed/left, absent
resume on insertion. Leave updates status only; rejoin reuses the row and preserves
resume, LessonProgress and other history. Completed → left → active does not
recalculate progress/completion. API `none` describes absence, never a stored status.
Course-root locking serializes mutations and publication changes. Hidden memberships
remain stored but are concealed from learner REST reads/counts/mutations. No dates,
progress/resume policy, atomic mastery participation or schema changes are selected.
See ADR002 and OpenAPI for exact operations, precedence, representations and filters.


## Batch 1 integrity and configuration contract — 8 November 2026

> **Current correction:** [ADR005 §13](decisions/005-batch-01-contract-approvals.md#13-focused-f1f4-amendments--8-november-2026) supplies conditional expected-state writes and the pre-history-only threshold lifecycle. Earlier whole-Course reclassification requirements are historical and no longer approved as settings-endpoint behavior.

[ADR005](decisions/005-batch-01-contract-approvals.md) is the normative delegated
approval; these are documentation contracts awaiting implementation and PR integration.

| Guarantee | Database baseline | Required application owner and contract |
|---|---|---|
| Prerequisite endpoint Course, duplicate and self-edge protection | V003 composite FKs, UNIQUE and CHECK | Adaptive additionally rejects arbitrary cycles under the Course-owned row guard; deterministic DFS reachability, not a DDL guarantee. |
| Lesson–skill same-Course consistency | V003 independent FKs do not enforce it | Course proves Lesson ancestry; Adaptive proves skill scope before pair mutations. Referenced identities cannot move across Courses in place. |
| Question Course and complete coverage | V004 has skill_id, no course_id or publication flag | Adaptive supplies scoped skill validation; Assessment counts distinct valid Question IDs including zero for requested skills. Reused quiz membership does not multiply counts. |
| Policy and readiness | V002 checks JSON-object presence only when enabled | Course stores intent/configuration; Adaptive validates the closed weak/mastered rational pairs and positive minimumQuestionsPerSkill, applies complete coverage and published-Lesson mapping checks. No production defaults. |
| Concurrency | No DDL acyclicity/coverage trigger | CourseManagementService owns SELECT FOR UPDATE on its Course row at explicitly selected READ COMMITTED; all relevant Course/Adaptive/Assessment writers must participate before readiness is verified. |
| Mastery history | V005 stores categorical state only; V004 retains attempt/answer evidence | Latest eligible submitted attempt per assessed skill, equal question weight/no decay, deterministic existing-field ordering. Complete capture/immutability, replay and atomic policy reclassification require real implementation under CT04/CT08/CT22. |

The exact JSON schema and bounds are in ADR005 §6.2 and OpenAPI's AdaptivePolicy;
they refine the existing JSONB object, not the SQL schema. Missing legacy policy
is readable only on a disabled Course; new settings writes require explicit valid
policy. No schema migration is made or authorized by this contract approval.


### Settings state validators and history barrier — focused correction

**CT06-ENABLEMENT-2026-11-08-r2 / CT03-B1-2026-11-08-r3** are the scoped delegated
approvals in [ADR005 §13](decisions/005-batch-01-contract-approvals.md#13-focused-f1f4-amendments--8-november-2026).
V002 still has only adaptive_enabled and JSONB adaptive_settings for configuration;
there is no settings revision column. The strong ETag hashes the canonical response
and is recomputed, not persisted. Identical A→B→A state has the same validator;
it is not an audit/monotonic revision. No xmin/ctid/process-local version is used.

Under the Course guard, Adaptive checks the current validator and later passes
Course's freshly read raw snapshot as expected state for its own guarded write.
Threshold changes require both no submitted Assessment attempts in the Course and
no stored mastery rows for its skills. Assessment supplies an owner-only boolean
existence read from existing AttemptService; Adaptive reads its own mastery/skill
data. Missing/unavailable providers fail closed. No foreign repository access,
COUNT/history loading, new table/index or migration is selected. Query-plan and
finite duration/cancellation qualification remain real implementation obligations.
CT15/SD03 must configure policy before populating submitted history or mastery;
legacy data cannot be cleared/relabelled merely to bypass the barrier. Post-history
reclassification/repair requires separate approval. Evidence and progress remain intact.

## Batch 2 progress, resume, authoring and recovery — 9 November 2026

Authoritative decisions: [ADR006](decisions/006-batch-02-contract-approvals.md).
All eight checkpoints are technically approved; **no migration or implementation
is performed by the documentation task**. The Leader expressly authorized the
bounded resume schema contract/read and reset-only email exception in this task.

Existing V002 application semantics:

- Required Lessons are current published Lessons in Chapter/Lesson position order.
  Missing progress is incomplete; skipped implies completed. Nonempty completion
  means all required Lessons completed; zero Lessons yields 0%, not complete.
  Percentage is floor(100 × completed / required), without overflow.
- Manual completion is idempotent, true-only and preserves an earned skip flag.
  Completion/content-set writes reconcile joined status under the Course root;
  LEFT history stays intact. FE07 rejoin remains LEFT → ACTIVE, without recalculation
  during membership PUT. Stored membership and calculated completion stay separate.
- Explicit admitted visit atomically updates the existing resume_lesson_id and the
  newly authorized lifecycle time below. GET/prefetch never writes. A per-Course
  read returns null for an inaccessible retained pointer, without deleting history.
- Course creation fixes trusted Instructor ownership, hidden/disabled/null settings.
  Chapter has no visibility; parent/type stays immutable in this slice. Reorder uses
  existing deferrable positions. Materials have no position and use UUID display
  order. Text/video payloads are exclusive; file payload/object lifecycle stays CT09.

Additive physical design for later NEW Flyway migration(s), not V001–V006 edits:

| Object | Approved design | Authority / remaining gate |
|---|---|---|
| enrollments.last_visited_at | nullable timestamptz, Java Instant, no default/backfill; legacy null means unknown; successful visit captures PostgreSQL clock_timestamp once under Course/Enrollment locks and writes pointer/time together | `CT22-RESUME-SCHEMA-2026-11-09-r1`, explicit additional Leader authorization; implemented for CO08 (#174) by `V009__add_enrollment_last_visited_at.sql` exactly as approved (one `ALTER TABLE … ADD COLUMN`, no default, no backfill, no grant; it follows the ADR014 V008). Runtime grants are the CO08 revision `CT17-P6-PRIVILEGES-2026-11-17-r4` within the ADR012 §19.2 ceiling ([deployment record](deployment.md#ct17-p6-privileges-2026-11-17-r4--co08-progress-and-resume-within-the-adr012-192-ceiling-17-november-2026)); its reviews remain gated, and execution against a shared or production database is not authorized |
| password_reset_tokens | Auth-owned id uuid PK; user_id uuid unique FK users; token_digest bytea unique, exactly 32 bytes; issued_at/expires_at timestamptz NOT NULL, expires_at > issued_at; no defaults | `CT02-TOKEN-2026-11-09-r1`; exact constraint names and no-action/nondeferrable FK in [ADR006 §9.2](decisions/006-batch-02-contract-approvals.md#92-capability-storage-and-confirmation-transaction); implemented by V007 exactly as approved, without grants; V007 and AU07 implementation `AU07-IMPL-2026-11-13-r1` and runtime DML `CT17-P6-PRIVILEGES-2026-11-13-r2` are LEADER_APPROVED (13 November 2026, [ADR006 §10.2](decisions/006-batch-02-contract-approvals.md#102-leader-decisions--au07-impl-2026-11-13-r1-and-ct17-p6-privileges-2026-11-13-r2)); execution against a shared or production database is not authorized |

One outstanding reset row per User; active eligible request replaces it, successful
confirmation updates BCrypt hash and deletes matching capability atomically under
User-first locking. No plaintext token, consumed-history column, copied email,
new recovery entity abstraction or scheduler. Random 32-byte capability is Base64url
without padding; only SHA-256 digest persists. PT30M is explicitly selected policy
here, rather than authority inferred from the dormant configuration default.

Learner-level resume selects only accessible recorded ACTIVE Course visits by time
descending and Course UUID ascending on ties; legacy null times never become fake
visits. No cross-course adaptive logic. CT01 membership/identity/JWT contracts and
all existing physical constraints remain effective. AU07 adds V007 (no grant); the
runtime role's `users` UPDATE (password_hash) and `password_reset_tokens` SELECT,
INSERT, DELETE are the LEADER_APPROVED `CT17-P6-PRIVILEGES-2026-11-13-r2` rows. Under
unchanged CT01, already-issued JWTs remain valid until their original expiry (at most
PT15M) after reset; this is not global logout or account-compromise recovery, and
reset-specific risk acceptance remains PENDING_LEADER_RISK_ACCEPTANCE before public
exposure. Real SMTP delivery and protected review remain outstanding; public exposure
is not authorized by this implementation.


## Batch 3 assessment lifecycle contract — no physical change

[ADR007](decisions/007-batch-03-contract-approvals.md) defines question/quiz
authoring, captured attempts, saved answers, grading and results over unchanged
V004. Used definitions (including skill tags) and attempted quiz definitions are
frozen; replacements use new existing-entity identities, without revision tables.
Auto-submission records logical expiry as submitted_at and grades saved masks.
See ADR007 §§4–13 for normative decisions, errors, concurrency and evidence schema.
Its DTO status is derived, never a new persisted enum. Physical schema and prior
approvals remain intact; no migration or application implementation is supplied.

## Batch 5 file and assignment contract — no physical change

[ADR010](decisions/010-batch-05-contract-approvals.md) uses the existing V002/V004
columns unchanged. `object_key` holds a backend-generated `materials/{uuid}` or
`submissions/{uuid}` key, never client text or a filename, and is never exposed.
`original_filename` stores the validated client name verbatim; media type, size and
checksum stay unstored and are re-derived or validated at upload (PDF materials;
PDF or ZIP submissions). Objects are stored before the referencing row commits;
a superseded object is deleted only after a confirmed commit and a new one only when
the transaction provably did not commit; an unknown commit outcome keeps both.
Orphans are tolerated, never served.

`deadline_at` is an exclusive instant evaluated against server time sampled under
the Assignment row lock. The single current Submission row per learner and
assignment is updated in place on replacement (new key, filename and a strictly
later `submitted_at`, which serves as the grade precondition token) while ungraded
and before the deadline; clients echo it as an opaque string. Grade (0–100, at most two decimals), nonblank feedback
and `graded_at` are written together; regrading replaces all three, and no grade
history or ungrade exists. Manual grading never writes mastery or progress. No
migration, column, index or retention policy is added; see ADR010 §§5 and 8–10
for the normative rules.

## Batch 6 adaptive runtime — no physical change

[ADR011](decisions/011-batch-06-contract-approvals.md) writes only existing V002/V005
columns. `lesson_progress` gains mastery skips through Course's
`applyMasterySkips`: a missing or incomplete row becomes `completed = true`,
`mastery_skipped = true`; a completed row is never relabelled or reverted, and the
Enrollment status is recalculated as for manual completion. `learner_skill_masteries`
is upserted only for skills assessed by a submitted quiz. `path_recommendations`
receives one `skip` row per newly tested-out Lesson and a `continue` or `remedial`
row only when it differs from the current one; history is never collapsed. A run
that inserts rows uses an instant strictly later than the Enrollment's latest
`recommended_at`, so the current row is unique without a new column. All of
these share the submission's transaction and lock order (ADR011 §4). No migration,
column, index or ledger is added.

## Batch 7 interaction, administration and reporting — no physical change

[ADR012](decisions/012-batch-07-contract-approvals.md) uses the V006 tables
unchanged. `notifications.id` is a name-based UUID derived from the notification's
purpose and source identifiers and inserted with `ON CONFLICT (id) DO NOTHING`, so
the primary key de-duplicates event deliveries and deadline reminders (one per
learner, Assignment and deadline value) without a new column or ledger. Rows stay
message-only (CT11-READ-FIELDS r1); `is_read` only moves from false to true and no
row is deleted. `discussion_posts` holds questions (`parent_post_id` null) and
one-level replies; `is_hidden` is set only by moderation and conceals the post and,
for a question, its replies; posts are never edited or deleted. `content_reports`
moves `open → resolved` (content hidden; every open report on the same target) or
`open → dismissed` and never reopens; `resolved_at` is the decision instant.
`audit_logs.action` takes the closed CT31 catalogue codes (`user_role_set_*`,
`user_locked`, `user_unlocked`, `course_hidden`, `report_post_hidden`,
`report_lesson_hidden`, `report_dismissed`) with `target_type` `user`, `course` or
`content_report` and a lowercase UUID `target_reference`; rows are written in the
audited action's transaction and never updated or deleted. Reporting metrics are
computed at read time by the owning modules; nothing is stored. No migration,
column, index or retention policy is added.

## ADR014 refresh sessions — V008 (16 November 2026)

`AUTH-SESSION-2026-11-16-r1` is **DELEGATED_APPROVED** under the Project Leader's
explicit instruction of 16 November 2026
([ADR014 §4](decisions/014-hybrid-refresh-session-authentication.md#4-refresh-tokens-sessions-and-schema-v008)).
`V008__create_refresh_sessions.sql` adds two Auth-owned tables after V001–V007; no
earlier migration changes and the migration contains no grants. They are technical
authentication state, not a new conceptual entity of the approved data model: a
`User` has zero or more refresh sessions, and a session has one or more refresh
tokens, at most one of them unconsumed.

| Table | Columns, constraints and indexes | Owner / writers |
|---|---|---|
| `refresh_sessions` | `id` uuid PK (`pk_refresh_sessions`); `user_id` uuid NOT NULL FK `users(id)` (`fk_refresh_sessions_user`, NO ACTION, not deferrable); `created_at`, `expires_at` timestamptz NOT NULL, `ck_refresh_sessions_expiry` (`expires_at > created_at`); `revoked_at` timestamptz NULL, `ck_refresh_sessions_revoked` (`revoked_at >= created_at`); indexes `ix_refresh_sessions_user`, `ix_refresh_sessions_expires` | Auth only (`RefreshSessionService`, AU07 reset transaction, the JWT filter's read; CT12.user lock must revoke, ADR014 §6) |
| `refresh_tokens` | `id` uuid PK (`pk_refresh_tokens`); `session_id` uuid NOT NULL FK `refresh_sessions(id)` (`fk_refresh_tokens_session`, NO ACTION, not deferrable); `token_digest` bytea NOT NULL, `uq_refresh_tokens_digest`, `ck_refresh_tokens_digest` (exactly 32 bytes, SHA-256 of the 32-byte token); `issued_at`, `expires_at` timestamptz NOT NULL, `ck_refresh_tokens_expiry` (`expires_at > issued_at`); `consumed_at` timestamptz NULL, `ck_refresh_tokens_consumed` (`consumed_at >= issued_at`); index `ix_refresh_tokens_session`; partial unique index `uq_refresh_tokens_session_current` on `session_id` where `consumed_at IS NULL` | Auth only (`RefreshSessionService`) |

Lifecycle: a session lasts at most 7 days (`expires_at`); each token expires 24 hours
after issue, capped by the session; rotation sets `consumed_at` and inserts the
successor under the session row lock; logout, replay detection, password reset, a
locked account and the 10-active-session cap set `revoked_at`. Expired sessions and
their tokens are deleted after sign-ins (at most 100 per sign-in). The application
supplies every UUID and timestamp; there are no defaults. Runtime privileges are
`CT17-P6-PRIVILEGES-2026-11-16-r3` ([deployment record](deployment.md#ct17-p6-privileges-2026-11-16-r3--adr014-refresh-sessions-delegated_approved-16-november-2026)).
Execution of V008 against a shared or production database is not authorized here.
No other module reads or writes these tables, and they never appear in a REST
representation.



### IN06 executable consumer — 27 November 2026

PR #303 consumes the existing V006 `discussion_posts` and `content_reports`
representations without schema changes. CT30 pages visible root questions newest
first, embeds visible replies oldest first, and hides descendants of hidden roots.
Reply insertion takes the question's `FOR SHARE` lock and creates the derived-ID
notification inside the same transaction. CT32 locks content first, then all open
reports for that target in UUID order, and writes only `is_hidden` or
`status,resolved_at`. Resolved and dismissed reports remain terminal. The IN06
handoff requires the Admin caller's read-write READ COMMITTED transaction; Admin
retains Course-root hiding and audit orchestration. The exact tooling privileges
are CT17-P6 r17 in `deployment.md`; no shared database grant is applied here.


### AD08 implementation note — 29 November 2026

PR #314 implements the existing V002 `adaptive_enabled`/JSONB `adaptive_settings`
write through Course's guarded expected-state replacement. ADR005 §6.2's closed
integer/rational policy and §§13/15/16 lifecycle and HTTP representation remain
normative. No column, migration, policy ledger or stored revision is introduced.
Request duplicate keys are rejected before JSONB canonicalization; malformed stored
numeric types are never coerced into integers. Runtime UPDATE on only these two
additional columns follows CT17-P6 r19; actual production grants remain a separate
operation. Implementation does not establish AD13 or deployment acceptance.
