# Approved architecture

This reference presents the approved CodeMastery design in English, preserving
the ten-section organization of the immutable [architecture original](references/originals/approved-architecture.docx).
It defines intended system design, not implementation or acceptance status.
[Requirements](requirements.md) take precedence; [repository structure](repository-structure.md)
owns placement and [decisions](decisions/README.md) record scoped amendments.
Criteria and text follow the original; the JUnit reference and email exclusion have
only the explicit exceptions in sections 8 and 10. A later scoped decision that
refines a user-story criterion appears after it as a "Refinement" sub-bullet and
does not replace the original wording.

CO3103 – Programming Integration Project, Semester 261 · Online Learning Platform.

## 1. Product overview

| Item | Approved design |
| --- | --- |
| Product name | Mastery-Based Programming Learning Platform for Beginner University Students |
| Model | Course-based, self-paced e-learning with an Instructor. A programming LMS whose adaptive layer is part of the main learning flow. |
| Teaching content | Introductory programming, with Python Fundamentals as the sample Course: approximately 20–25 skills covering variables, expressions, conditionals, loops, functions, lists, strings, dictionaries and basic debugging. Programming language is content data; the platform does not depend on Python. |
| Learning context | University introductory programming, combining independent study and Instructor-managed Courses. |
| Users | Beginner university Learners, introductory-programming Instructors and system Administrators. |
| Problem | Learners with different foundations follow the same fixed progression. Missing prerequisites accumulate; proficient learners repeat basic content. |
| Value | Learners identify weak skills, receive prerequisite remediation and test out of mastered content. Instructors see skill mastery rather than aggregate scores alone. |

## 2. Product differentiation

These are the approved proposal's comparisons, not current competitive research.

| Reference model | Approach considered | CodeMastery distinction |
| --- | --- | --- |
| Moodle | Open LMS with Course/activity administration, permissions and plugins; default shared progression and manually configured learner conditions. | Course-owned skills/prerequisites, automatic mastery updates and recommendations without configuring each learner case. |
| Coursera | Broad catalogue and sequential Courses for a large audience. | Narrow university programming context and progression informed by each learner's results. |
| edX | Courses/programmes, self-paced learning, graded assessment and certificates; progress based on content completion. | Track completion and skill mastery separately. |
| Khan Academy | Closest mastery/skill/personalization reference, considered a public content library rather than an Instructor-led class. | University Courses with enrolment, deadlines, assignments and Q&A; Instructor-defined graphs and explained prerequisite recommendations. |

## 3. Actors

| Actor | Goal | Responsibilities |
| --- | --- | --- |
| Learner | Study at an appropriate level and identify skill gaps. | Find/enrol in Courses, take diagnostic/quizzes, follow recommendations, submit assignments, participate in Q&A and view maps/progress. |
| Instructor | Build Courses and understand learner gaps. | Author content and graphs, map Lessons/Questions to skills, create assessments, grade/give feedback, answer Q&A and inspect mastery. |
| Administrator | Operate a safe, controllable system. | Manage users/Courses, moderate reports and inspect metrics/audit. |

## 4. Functional scope

### 4.1 Accounts and authorisation

- Learner self-registration; Administrator assignment of Instructor roles.
- Login, logout, password recovery and user profiles.
- Role-based UI/API access and active/locked account management.

### 4.2 Courses and content

- Searchable, filterable, paginated catalogue; details with syllabus, Instructor and prerequisites.
- Chapter → Lesson structure and at least two material types: Markdown text, PDF slides/attachments and external video embeds.
- Instructor creation, editing, publication and hiding of Courses/content.

### 4.3 Enrolment and learning

- Enrol/leave, canonical lesson order and marking Lessons complete.
- Stored/displayed progress, resume and in-progress/completed Course lists.

### 4.4 Assignments and assessment

- Timed, automatically graded quizzes: single/multiple choice, true/false and “predict the output” content.
- File-submission assignments with deadlines; Instructor submission review, grading and feedback.
- Learner results and attempt history.

### 4.5 Interaction and notifications

- Per-Lesson Q&A and inappropriate-content reports.
- In-app notifications for new content, approaching deadlines, results and Q&A replies.

### 4.6 Administration and basic reporting

- User/Course management and content-report moderation.
- Enrolment, completion, average-score and mastery-distribution metrics.
- Audit of significant administrative actions.

### 4.7 Adaptive learning (Direction 3)

- Instructor-defined skills/prerequisites and Lesson/Question mappings.
- Initial placement diagnostic and mastery update after each quiz.
- Explained skip/remedial/continue recommendations and mastery-based practice difficulty.
- Learner maps and Instructor learner mastery/recommendation history.

## 5. Core user stories and acceptance criteria

### US-01 — Learner account access

As a Learner, register, sign in and recover a password to access a private learning space.

- Valid unused email and conforming password create a Learner account with a hashed password.
- Invalid credentials or a locked account are refused with a generic error.
- A Learner session calling Instructor/Admin functions receives forbidden.
- A reset request supplies an expiring password-reset link.

### US-02 — Find and join a Course

As a Learner, search the catalogue and enrol to begin learning.

- Search/filter/pagination operate on published Courses; details show syllabus, Instructor and prerequisites.
- Enrolment adds the Course to My Courses and admits its content.
- Hidden/unpublished Course enrolment is refused; leaving removes it from My Courses.

### US-03 — Initial diagnostic

As a Learner, take a short initial diagnostic so the system identifies existing mastery.

- An enrolled learner without mastery data is offered a diagnostic; skipping starts the default beginner path.
  - Refinement ([ADR011 CT25](decisions/adaptive-learning.md#adr011-ct25--placement-diagnostic)): the offer is made only when membership is active or completed, adaptive intent is enabled with a stored policy, the Course has at least one skill, the learner has no mastery row for any Course skill and Assessment selects a diagnostic.
- Submission initializes every skill covered by that diagnostic.
- Results appear immediately on the learner's Mastery Map.

### US-04 — Completion and resume

As a Learner, study Lessons, mark completion and resume later to track progress.

- Completion updates progress percentage; Resume opens the most recently visited Lesson.
- Proven-mastery test-outs count as complete and carry the Mastered label.
- Completing all required Lessons marks the Course Completed.

### US-05 — Timed quizzes

As a Learner, take automatically graded timed quizzes for immediate feedback.

- Expiry auto-submits; scores match the seeded answer key.
- Results show per-Question correctness; history shows date, score and attempt number.

### US-06 — Mastery-driven next step

As a Learner, update skill mastery after quizzes and receive guidance to skip known material and close gaps.

- A submitted skill-tagged quiz updates assessed skills and their map.
- Lessons covering only Mastered skills become skippable/test-out.
- A Weak skill with an unmastered prerequisite produces an explained prerequisite remedial recommendation first.
  - Refinement ([ADR011 routing](decisions/adaptive-learning.md#adr011-ct07routing)): only a direct prerequisite with a published Lesson is a remedial target. Weak skills are searched in order, and the first one with such a candidate decides; if none has one, routing continues with the canonical next Lesson, and with no incomplete Lesson it gives no guidance.
- An advanced Lesson warns about an unmastered prerequisite without blocking access.
- Strong-foundation and Loops-gap seeded profiles in the same Course receive different next-Lesson recommendations.

### US-07 — Mastery Map

As a Learner, inspect strengths and gaps on a map.

- Every Course skill shows Unknown/Learning/Mastered/Weak and prerequisite edges.
- The map reflects latest assessment evidence; selecting a skill shows related Lessons and latest score.

### US-08 — Assignment submission

As a Learner, submit a file and inspect feedback to improve.

- Accept before the deadline and refuse after it.
- Grading exposes score/feedback and creates a notification.

### US-09 — Q&A and notifications

As a Learner, ask Lesson questions and receive reply/deadline notifications.

- Questions appear in their Lesson's Q&A; replies notify the question author.
- New content, approaching deadlines and published results create notifications.
- Reporting a post adds it to the Administrator report queue.

### US-10 — Course authoring

As an Instructor, build and publish content for learners.

- Create Course → Chapters → Lessons with at least two material types.
- Hidden Courses/Lessons are invisible to Learners; published ones are visible.
- Edit only owned Courses.

### US-11 — Skill graph and mappings

As an Instructor, define skills/prerequisites and map Lessons/Questions to support adaptation.

- Create skills/edges and reject cycles.
- Map each Lesson to at least one skill and each Question to one skill/difficulty.
- Enable adaptive mode only when every published Lesson is mapped and every skill has the required minimum Question coverage.

### US-12 — Assessment authoring

As an Instructor, create quizzes and assignments.

- Quizzes have time limits and skill-tagged Questions; assignments have deadlines.
- Only published assessments are visible to enrolled Learners.

### US-13 — Grading and feedback

As an Instructor, grade and give guidance.

- List/download submissions only in owned Courses.
- Saving grade/feedback exposes them to the Learner and triggers notification.

### US-14 — Learner insights

As an Instructor, inspect learner progress, maps and recommendation history to understand adaptive decisions.

- View progress, scores and maps for enrolled learners in owned Courses.
- Recommendation history records type, reason and time.
- Do not inspect learners who are not enrolled in the Instructor's Course.

### US-15 — User administration

As an Administrator, control user access.

- Search users, change roles and lock/unlock accounts.
- Locked users cannot sign in; every action is audited.

### US-16 — Content moderation

As an Administrator, handle reported inappropriate content.

- Reports appear in a status-bearing queue.
- Hide removes content from learner presentation; Dismiss closes the report.
- Every decision is audited.

### US-17 — Metrics and audit

As an Administrator, monitor the platform through metrics and audit.

- Show enrolments per Course, completion rate, average quiz score and mastery distribution per skill.
- Audit lists actor, action, target and timestamp with filtering.

## 6. Advanced component

Selected direction: **Direction 3 — Mastery-Based Adaptive Learning**. Learners
have different prerequisites but otherwise follow one progression. The adaptive
layer coordinates the main next step: dashboard Next recommended, skippable/
remedial Lesson labels and Mastery Map. It is not an isolated extra feature.

The main challenges are a correct skill graph, sufficient skill/difficulty-tagged
Question content and explainable decisions. Use configurable rules, without ML.
Assessment evidence maps to one of four mastery states; that state directly
drives adaptation. Concrete thresholds are configuration/implementation choices
used consistently by Assessment, mastery and evaluation, under effective decisions.

```text
Enrol → placement diagnostic → initial mastery per skill
Lesson → skill-tagged quiz (mastery-based practice difficulty)
Assessment result → mastery update → Unknown / Learning / Mastered / Weak
Mastered → related-Lesson test-out
Weak + unmastered prerequisite → prerequisite remediation
Learning → canonical next Lesson and selected practice difficulty
→ Next recommended + LessonProgress + Mastery Map + explained notification
```

Manual file assignments contribute assessment/completion grades but do not
directly trigger real-time mastery, avoiding subjective-grading latency.
Canonical Course order remains the baseline; adaptation neither rewrites Course
structure nor hard-blocks access. It selects the learner's recommended next step,
test-out and remedial work within that structure.

Required data: per-Question/Attempt results; course-scoped acyclic skills and
prerequisites; Lesson–skill and Question–skill–difficulty mappings; learner mastery;
recommendation type/reason/time history; approximately 20–25 sample skills, 120
Questions and three simulated learner profiles.

Evaluation uses P1 (strong foundations), P2 (basic knowledge with a Loops gap)
and P3 (beginner), built from scripted simulated data, on the same Course's fixed
linear baseline. The original design allows a real-student pilot if available; later
scoped evaluation decisions select the actual method. Proposed measures (thresholds
to be calibrated later) are:

| Measure | Original evaluation concept |
| --- | --- |
| Path divergence | Skipped/inserted Lessons versus linear baseline; expect profile differences. |
| Routing correctness | Correct prerequisite remediation for planted gaps, target ≥80%. |
| Mastery-update correctness | Expected skill-state outcomes across test scenarios. |
| Learning gain | Pilot or simulated skill-check improvement after remediation versus baseline. |

These evaluation targets are not default mastery thresholds. The live demo shows
two learners in one Course with different quiz results, paths and maps.

## 7. High-level architecture

One modular-monolith web application: frontend → backend/API → PostgreSQL and
S3-compatible storage.

```text
React + TypeScript SPA: Learner / Instructor / Admin / Mastery Map
                         │ HTTPS · REST/JSON · JWT
Spring Boot modular monolith
  auth          accounts, roles, API protection
  course        catalogue, content, enrolment, progress
  assessment    quizzes, assignments, grading, attempts
  adaptive      graph → mastery → next Lesson / practice difficulty
  interaction   Q&A, notifications, reports
  admin         users, metrics, audit
                         │
              PostgreSQL + object storage
              domain data   slides / attachments / submissions
```

- Assessment publishes `QuizSubmittedEvent` through an event mechanism such as
  Spring ApplicationEvent; Adaptive consumes results/per-Question evidence to
  update mastery without coupling the modules' internals.
- Adaptive supplies next-step/test-out/remedial guidance while preserving Course
  order and updates Course-owned LessonProgress consistently.
- Adaptive emits recommendation/reason events; Interaction owns notification creation/delivery.
- Reporting consumes mastery/progress metrics and never owns adaptive decisions.
- Mastery through related LessonProgress changes shares one database transaction,
  preventing partial state between those updates.

Modules are packages with clear boundaries in one deployable application.
Microservices are unnecessary at this scale. Effective public interfaces,
transactions and event timing are detailed in [architecture decisions](decisions/architecture.md).

## 8. Technology stack

| Layer | Selected technology | Rationale |
| --- | --- | --- |
| Frontend | TypeScript, React/Vite, Material UI | Familiar ecosystem/documentation, role-based components and responsive UI. |
| Mastery Map | React Flow | Reuse graph rendering rather than build it from scratch. |
| Backend | Java 25 LTS, Spring Boot 4.1.1, Spring Data JPA, Bean Validation | Team Java experience, static typing for 6–7 contributors, layered package-per-module design. |
| API | REST/JSON, OpenAPI/springdoc | Simple integration/testing and final API documentation. |
| Security | Spring Security, JWT, BCrypt | Mature RBAC and API protection; passwords are hashed. |
| Database | PostgreSQL, Flyway | Relational consistency and versioned migrations. |
| Storage | MinIO/S3; external video embeds | Same storage API across environments without video hosting/transcoding. |
| Infrastructure | Docker Compose, GitHub Actions (build + test), one cloud VM with Compose | Reinstallation, consistent environments and CI/CD without dependence on inaccessible personal accounts. |
| Testing | JUnit Jupiter 6, Mockito, Playwright | Business/mastery logic and at least one main E2E flow. |
| Observability | Spring Boot Actuator, structured logging | Basic operational health/logging/metrics. |

The original named JUnit 5. The Leader expressly approved JUnit Jupiter 6 managed
by Spring Boot 4.1.1 (reviewed resolution 6.0.3), retaining Mockito. This supersedes
only that tool-version reference, not architecture, strategy or other choices.

Java/Spring and TypeScript/React provide familiar support; C++-strong contributors
can implement graph/algorithm work in Java. One backend language, database and
storage simplify integration/debugging. Mastery/routing runs inside the backend,
with relational graphs and no ML or separate Python service. Compose, Flyway and
OpenAPI support maintainable reproduction.

## 9. High-level data model

| Entity | Responsibility | Relationships |
| --- | --- | --- |
| User | Account, one fixed Learner/Instructor/Admin role and active/locked status. | 1–N Course (Instructor), Enrollment, Attempt, Submission and Notification. |
| Course | Publication, learner-facing prerequisites and JSON `adaptive_settings` (mastery thresholds used by the section 6 business-rule contract). | 1–N Chapter; 1–N Skill; N–M User through Enrollment. |
| Chapter | Ordered Lesson grouping. | N–1 Course; 1–N Lesson. |
| Lesson | Canonical learning unit. | N–1 Chapter; 1–N LearningMaterial; N–M Skill through LessonSkill. |
| LearningMaterial | Text, file or video link. | N–1 Lesson; file references object storage. |
| Enrollment | Membership/status/resume. | N–1 User; N–1 Course; 1–N LessonProgress. |
| LessonProgress | Completed/mastery-skip state. | N–1 Enrollment; N–1 Lesson. |
| Quiz | Diagnostic/practice/test, time limit. | N–1 Course; N–M Question. |
| Question | Prompt/key, one skill and difficulty. | N–1 Skill; N–M Quiz. |
| Attempt | Quiz score/timing and captured answers. | N–1 User; N–1 Quiz; 1–N AttemptAnswer. |
| AttemptAnswer | Answer/correctness evidence for mastery. | N–1 Attempt; N–1 Question. |
| Assignment | File task and deadline. | N–1 Course/Lesson. |
| Submission | File, Instructor grade/feedback. | N–1 Assignment; N–1 User. |
| Skill | Course programming skill. | N–1 Course; N–M Skill through SkillPrerequisite. |
| SkillPrerequisite | A requires B; course-scoped acyclic dependency. | Skill–Skill dependency. |
| LearnerSkillMastery | Learner mastery/state per skill. | N–1 User; N–1 Skill. |
| PathRecommendation | Skip/remedial/continue target, reason and time. | N–1 Enrollment; N–1 Lesson. |
| DiscussionPost | Root Q&A/replies. | N–1 Lesson; N–1 User; self-reference for replies. |
| Notification | Message/read state. | N–1 User. |
| ContentReport | Target and moderation state. | N–1 User (reporter); targets a DiscussionPost or Lesson. |
| AuditLog | Actor/action/target/time. | N–1 User (actor). |

This conceptual model does not replace [physical schema](data-model.md) or select
unapproved minimum cardinalities, cascades, fields or persistence access.


## 10. Feasibility and scope control

| Weeks | Approved plan |
| --- | --- |
| 39–40 | Requirements, UI prototype, architecture/model and foundation. |
| 41–43 | Core implementation and mastery prototype. |
| 44 | Integrated verification and Interim report. |
| 45–46 | Core/advanced completion and evaluation data. |
| 47 | Testing and remediation. |
| 48–49 | Deployment, evaluation/report and demo rehearsal. |
| 50 | Final report and completed demo. |

Excluded: code-execution sandbox, ML/AI chatbot, certificates, payments, video
hosting/transcoding, email/SMS/push, real-time chat, native mobile, cross-Course
adaptation and plagiarism detection. Content volume/quality is the main risk;
the original mitigation is early graph finalization in weeks 39–40 and reducing
to 15–20 skills if delayed, subject to subsequently effective content decisions.

### Explicit reset-only email exception — 9 November 2026

The Leader explicitly answered “Authorize reset-only email exception and record”.
`ARCH-RESET-EMAIL-2026-11-09-r1` supersedes only the email exclusion for
transactional reset links to stored account email. All other email/SMS/push stays
excluded and learning notifications remain in-app. The immutable original is
read with this scoped exception. It approves no new backend service/provider,
implementation, deployment or residual risk. Auth owns reset orchestration;
Interaction ownership and unaffected JWT contracts remain unchanged. See
[authentication decisions](decisions/authentication.md) for the exception,
CT02 delegated design and later scoped session supersession.

**Bounded extension — 7 December 2026.** The Leader's explicit PR #360
implementation/contract delegation extends the exception to Auth-owned pre-account
registration OTP email. Only recovery and email ownership verification are included;
login MFA, other email and learning notifications remain excluded. The monolith and
immutable original are unchanged. [AUTH-EMAIL-2026-12-07-r1](decisions/authentication.md#transactional-authentication-email--7-december-2026)
owns the decision and retained operational gates.
