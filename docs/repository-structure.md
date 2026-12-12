# Repository structure

This reference defines approved placement and bounded structural amendments.
The immutable [original repository tree](references/originals/final-repository-tree.docx)
remains the baseline; explicit authorized exceptions below supplement it without
rewriting its historical content. [Requirements](requirements.md) and
[architecture](architecture.md) retain their precedence. A filename approves a
location/responsibility, not invented content or a completed capability.

## Scope and structural rules

Keep the six backend modules, their `api/application/domain/infrastructure` layers,
frontend feature ownership, shared-only abstractions, versioned migrations,
`sample-data/`, `e2e/` and operational tooling boundaries. New architecture-level
directories or parallel structures need explicit authority under AGENTS.md.
Generated local tooling state and secrets are not tracked repository structure.

## Approved tree

The tree preserves the canonical organization and recorded additions. It is an
approved placement reference, not an exhaustive generated listing of current
implementation. Some later additions appear in the bounded tables below; a dated
“not yet created” or “pending integration” statement retains its observation date.
Use `git ls-files` and current source for actual existence, and effective authority
for approval. The [5 December 2026 scoped ownership decision](decisions/governance.md#sample-data-codeowner--5-december-2026)
assigns all of `sample-data/` solely to `@chi-thanh-nguyen`. Every rule outside
that directory is restored from the parent of `fa060a6`, preserving other members'
ownership and existing uncovered paths. The earlier repository-wide consolidation
is superseded. Dated observations below remain historical; responsibilities and
contributor attribution are unchanged. Base-branch review rules still govern
this change before human integration.

```text
codemastery/
├── .github/
    ├── workflows/
    │   ├── ci-backend.yml
    │   ├── ci-e2e.yml
    │   ├── ci-frontend.yml
    │   ├── ci-vm.yml
    │   └── release.yml
    ├── ISSUE_TEMPLATE/
    │   ├── feature.md
    │   └── bug-report.md
    ├── CODEOWNERS
    └── PULL_REQUEST_TEMPLATE.md
├── backend/
│   ├── pom.xml
│   ├── mvnw
│   ├── mvnw.cmd
│   ├── .mvn/
│   │   └── wrapper/
│   │       └── maven-wrapper.properties
│   ├── Dockerfile
│   ├── .dockerignore
│   └── src/
│       ├── main/
│       │   ├── java/
│       │   │   └── com/
│       │   │       └── codemastery/
│       │   │           ├── CodeMasteryApplication.java
│       │   │           ├── common/
│       │   │           │   ├── api/
│       │   │           │   │   └── PageResponse.java
│       │   │           │   ├── config/
│       │   │           │   │   └── AppConfig.java
│       │   │           │   ├── exception/
│       │   │           │   │   ├── BusinessRuleException.java
│       │   │           │   │   ├── GlobalExceptionHandler.java
│       │   │           │   │   └── ResourceNotFoundException.java
│       │   │           │   ├── logging/
│       │   │           │   │   └── CorrelationIdFilter.java
│       │   │           │   └── validation/
│       │   │           │       └── StrongPassword.java
│       │   │           ├── infrastructure/
│       │   │           │   └── storage/
│       │   │           │       ├── FileStorage.java
│       │   │           │       └── s3/
│       │   │           │           └── S3FileStorage.java
│       │   │           └── modules/
│       │   │               ├── auth/
│       │   │               │   ├── api/
│       │   │               │   │   ├── controller/
│       │   │               │   │   │   ├── AuthController.java
│       │   │               │   │   │   └── UserProfileController.java
│       │   │               │   │   └── dto/
│       │   │               │   │       ├── AuthRequests.java
│       │   │               │   │       ├── AuthResponse.java
│       │   │               │   │       └── UserResponse.java
│       │   │               │   ├── application/
│       │   │               │   │   └── service/
│       │   │               │   │       ├── AuthService.java
│       │   │               │   │       ├── PasswordResetService.java
│       │   │               │   │       └── UserAccountService.java
│       │   │               │   ├── domain/
│       │   │               │   │   ├── model/
│       │   │               │   │   │   ├── AccountStatus.java
│       │   │               │   │   │   ├── Role.java
│       │   │               │   │   │   └── User.java
│       │   │               │   │   └── repository/
│       │   │               │   │       └── UserRepository.java
│       │   │               │   └── infrastructure/
│       │   │               │       ├── persistence/
│       │   │               │       │   ├── entity/
│       │   │               │       │   │   └── UserEntity.java
│       │   │               │       │   ├── mapper/
│       │   │               │       │   │   └── UserMapper.java
│       │   │               │       │   └── repository/
│       │   │               │       │       ├── UserJpaRepository.java
│       │   │               │       │       └── UserRepositoryImpl.java
│       │   │               │       ├── security/
│       │   │               │       │   ├── AuthenticatedUser.java
│       │   │               │       │   ├── JwtAuthenticationFilter.java
│       │   │               │       │   ├── JwtTokenProvider.java
│       │   │               │       │   ├── RestSecurityErrorHandler.java
│       │   │               │       │   └── SecurityConfig.java
│       │   │               │       └── email/
│       │   │               │           ├── SmtpPasswordResetEmailAdapter.java
│       │   │               │           └── AuthEmailTemplate.java
│       │   │               ├── course/
│       │   │               │   ├── api/
│       │   │               │   │   ├── controller/
│       │   │               │   │   │   ├── CourseCatalogueController.java
│       │   │               │   │   │   ├── CourseManagementController.java
│       │   │               │   │   │   ├── CourseStructureController.java
│       │   │               │   │   │   └── EnrollmentController.java
│       │   │               │   │   └── dto/
│       │   │               │   │       ├── CourseDetailResponse.java
│       │   │               │   │       ├── CourseProgressResponse.java
│       │   │               │   │       ├── CourseRequest.java
│       │   │               │   │       ├── CourseSearchRequest.java
│       │   │               │   │       ├── CourseStructureRequests.java
│       │   │               │   │       ├── CourseStructureResponses.java
│       │   │               │   │       └── CourseSummaryResponse.java
│       │   │               │   ├── application/
│       │   │               │   │   ├── service/
│       │   │               │   │   │   ├── CourseAccessService.java
│       │   │               │   │   │   ├── CourseCatalogueService.java
│       │   │               │   │   │   ├── CourseManagementService.java
│       │   │               │   │   │   ├── CourseStructureService.java
│       │   │               │   │   │   ├── EnrollmentService.java
│       │   │               │   │   │   ├── LearningMaterialService.java
│       │   │               │   │   │   └── LessonProgressService.java
│       │   │               │   │   └── event/
│       │   │               │   │       └── ContentPublishedEvent.java
│       │   │               │   ├── domain/
│       │   │               │   │   ├── model/
│       │   │               │   │   │   ├── Chapter.java
│       │   │               │   │   │   ├── Course.java
│       │   │               │   │   │   ├── Enrollment.java
│       │   │               │   │   │   ├── LearningMaterial.java
│       │   │               │   │   │   ├── Lesson.java
│       │   │               │   │   │   ├── LessonProgress.java
│       │   │               │   │   │   └── PublishStatus.java
│       │   │               │   │   └── repository/
│       │   │               │   │       ├── CourseContentRepository.java
│       │   │               │   │       ├── CourseRepository.java
│       │   │               │   │       └── EnrollmentRepository.java
│       │   │               │   └── infrastructure/
│       │   │               │       └── persistence/
│       │   │               │           ├── entity/
│       │   │               │           │   ├── ChapterEntity.java
│       │   │               │           │   ├── CourseEntity.java
│       │   │               │           │   ├── EnrollmentEntity.java
│       │   │               │           │   ├── LearningMaterialEntity.java
│       │   │               │           │   ├── LessonEntity.java
│       │   │               │           │   └── LessonProgressEntity.java
│       │   │               │           ├── mapper/
│       │   │               │           │   ├── CourseContentMapper.java
│       │   │               │           │   ├── CourseMapper.java
│       │   │               │           │   └── EnrollmentMapper.java
│       │   │               │           └── repository/
│       │   │               │               ├── ChapterJpaRepository.java
│       │   │               │               ├── CourseContentRepositoryImpl.java
│       │   │               │               ├── CourseJpaRepository.java
│       │   │               │               ├── CourseRepositoryImpl.java
│       │   │               │               ├── EnrollmentJpaRepository.java
│       │   │               │               ├── EnrollmentRepositoryImpl.java
│       │   │               │               ├── LearningMaterialJpaRepository.java
│       │   │               │               ├── LessonJpaRepository.java
│       │   │               │               └── LessonProgressJpaRepository.java
│       │   │               ├── assessment/
│       │   │               │   ├── api/
│       │   │               │   │   ├── controller/
│       │   │               │   │   │   ├── AssignmentController.java
│       │   │               │   │   │   ├── QuestionBankController.java
│       │   │               │   │   │   ├── QuizAttemptController.java
│       │   │               │   │   │   └── QuizController.java
│       │   │               │   │   └── dto/
│       │   │               │   │       ├── AssignmentRequests.java
│       │   │               │   │       ├── AssignmentResponses.java
│       │   │               │   │       ├── AttemptResponses.java
│       │   │               │   │       ├── QuestionRequest.java
│       │   │               │   │       ├── QuestionResponse.java
│       │   │               │   │       ├── QuizRequest.java
│       │   │               │   │       ├── QuizResponses.java
│       │   │               │   │       └── SubmitAttemptRequest.java
│       │   │               │   ├── application/
│       │   │               │   │   ├── service/
│       │   │               │   │   │   ├── AssignmentService.java
│       │   │               │   │   │   ├── AttemptService.java
│       │   │               │   │   │   ├── QuestionBankService.java
│       │   │               │   │   │   ├── QuestionSelectionService.java
│       │   │               │   │   │   ├── QuizGradingService.java
│       │   │               │   │   │   ├── QuizService.java
│       │   │               │   │   │   └── SubmissionService.java
│       │   │               │   │   ├── event/
│       │   │               │   │   │   ├── AssignmentGradedEvent.java
│       │   │               │   │   │   └── QuizSubmittedEvent.java
│       │   │               │   │   ├── port/
│       │   │               │   │   │   └── PracticeDifficultyProvider.java
│       │   │               │   │   └── scheduler/
│       │   │               │   │       └── AttemptAutoSubmitScheduler.java
│       │   │               │   ├── domain/
│       │   │               │   │   ├── model/
│       │   │               │   │   │   ├── Assignment.java
│       │   │               │   │   │   ├── Attempt.java
│       │   │               │   │   │   ├── AttemptAnswer.java
│       │   │               │   │   │   ├── DifficultyLevel.java
│       │   │               │   │   │   ├── Question.java
│       │   │               │   │   │   ├── Quiz.java
│       │   │               │   │   │   └── Submission.java
│       │   │               │   │   └── repository/
│       │   │               │   │       ├── AssignmentRepository.java
│       │   │               │   │       ├── AttemptRepository.java
│       │   │               │   │       ├── QuestionRepository.java
│       │   │               │   │       └── QuizRepository.java
│       │   │               │   └── infrastructure/
│       │   │               │       └── persistence/
│       │   │               │           ├── entity/
│       │   │               │           │   ├── AssignmentEntity.java
│       │   │               │           │   ├── AttemptAnswerEntity.java
│       │   │               │           │   ├── AttemptEntity.java
│       │   │               │           │   ├── QuestionEntity.java
│       │   │               │           │   ├── QuizEntity.java
│       │   │               │           │   ├── QuizQuestionEntity.java
│       │   │               │           │   └── SubmissionEntity.java
│       │   │               │           ├── mapper/
│       │   │               │           │   ├── AssignmentMapper.java
│       │   │               │           │   ├── AttemptMapper.java
│       │   │               │           │   └── QuizMapper.java
│       │   │               │           └── repository/
│       │   │               │               ├── AssignmentJpaRepository.java
│       │   │               │               ├── AssignmentRepositoryImpl.java
│       │   │               │               ├── AttemptJpaRepository.java
│       │   │               │               ├── AttemptRepositoryImpl.java
│       │   │               │               ├── QuestionJpaRepository.java
│       │   │               │               ├── QuestionRepositoryImpl.java
│       │   │               │               ├── QuizJpaRepository.java
│       │   │               │               ├── QuizRepositoryImpl.java
│       │   │               │               └── SubmissionJpaRepository.java
│       │   │               ├── adaptive/
│       │   │               │   ├── api/
│       │   │               │   │   ├── controller/
│       │   │               │   │   │   ├── AdaptiveSettingsController.java
│       │   │               │   │   │   ├── LearnerInsightsController.java
│       │   │               │   │   │   ├── MasteryController.java
│       │   │               │   │   │   ├── RecommendationController.java
│       │   │               │   │   │   └── SkillController.java
│       │   │               │   │   └── dto/
│       │   │               │   │       ├── AdaptiveSettingsRequest.java
│       │   │               │   │       ├── AdaptiveSettingsResponse.java
│       │   │               │   │       ├── LearnerInsightResponses.java
│       │   │               │   │       ├── MasteryResponses.java
│       │   │               │   │       ├── RecommendationResponse.java
│       │   │               │   │       ├── SkillGraphResponse.java
│       │   │               │   │       ├── SkillRequests.java
│       │   │               │   │       └── SkillResponse.java
│       │   │               │   ├── application/
│       │   │               │   │   ├── skillgraph/
│       │   │               │   │   │   └── SkillGraphService.java
│       │   │               │   │   ├── mastery/
│       │   │               │   │   │   ├── AdaptiveSettingsService.java
│       │   │               │   │   │   ├── LearnerInsightsService.java
│       │   │               │   │   │   ├── MasteryCalculator.java
│       │   │               │   │   │   ├── MasteryQueryService.java
│       │   │               │   │   │   ├── MasteryStateClassifier.java
│       │   │               │   │   │   ├── MasteryUpdateService.java
│       │   │               │   │   │   └── PlacementDiagnosticService.java
│       │   │               │   │   ├── decision/
│       │   │               │   │   │   ├── AdaptiveDecisionEngine.java
│       │   │               │   │   │   ├── AdaptiveDecisionService.java
│       │   │               │   │   │   ├── NextLessonResolver.java
│       │   │               │   │   │   └── PracticeDifficultySelector.java
│       │   │               │   │   ├── recommendation/
│       │   │               │   │   │   ├── RecommendationReasonBuilder.java
│       │   │               │   │   │   └── RecommendationService.java
│       │   │               │   │   ├── event/
│       │   │               │   │   │   └── RecommendationCreatedEvent.java
│       │   │               │   │   └── listener/
│       │   │               │   │       └── QuizSubmittedEventListener.java
│       │   │               │   ├── domain/
│       │   │               │   │   ├── model/
│       │   │               │   │   │   ├── AdaptiveDecision.java
│       │   │               │   │   │   ├── LearnerSkillMastery.java
│       │   │               │   │   │   ├── LessonSkill.java
│       │   │               │   │   │   ├── MasteryState.java
│       │   │               │   │   │   ├── MasteryThresholds.java
│       │   │               │   │   │   ├── PathRecommendation.java
│       │   │               │   │   │   ├── RecommendationType.java
│       │   │               │   │   │   ├── Skill.java
│       │   │               │   │   │   ├── SkillGraph.java
│       │   │               │   │   │   └── SkillPrerequisite.java
│       │   │               │   │   └── repository/
│       │   │               │   │       ├── LearnerSkillMasteryRepository.java
│       │   │               │   │       ├── PathRecommendationRepository.java
│       │   │               │   │       └── SkillRepository.java
│       │   │               │   └── infrastructure/
│       │   │               │       └── persistence/
│       │   │               │           ├── entity/
│       │   │               │           │   ├── LearnerSkillMasteryEntity.java
│       │   │               │           │   ├── LessonSkillEntity.java
│       │   │               │           │   ├── PathRecommendationEntity.java
│       │   │               │           │   ├── SkillEntity.java
│       │   │               │           │   └── SkillPrerequisiteEntity.java
│       │   │               │           ├── mapper/
│       │   │               │           │   ├── MasteryMapper.java
│       │   │               │           │   ├── RecommendationMapper.java
│       │   │               │           │   └── SkillMapper.java
│       │   │               │           └── repository/
│       │   │               │               ├── LearnerSkillMasteryJpaRepository.java
│       │   │               │               ├── LearnerSkillMasteryRepositoryImpl.java
│       │   │               │               ├── LessonSkillJpaRepository.java
│       │   │               │               ├── PathRecommendationJpaRepository.java
│       │   │               │               ├── PathRecommendationRepositoryImpl.java
│       │   │               │               ├── SkillJpaRepository.java
│       │   │               │               ├── SkillPrerequisiteJpaRepository.java
│       │   │               │               └── SkillRepositoryImpl.java
│       │   │               ├── interaction/
│       │   │               │   ├── api/
│       │   │               │   │   ├── controller/
│       │   │               │   │   │   ├── ContentReportController.java
│       │   │               │   │   │   ├── DiscussionController.java
│       │   │               │   │   │   └── NotificationController.java
│       │   │               │   │   └── dto/
│       │   │               │   │       ├── InteractionRequests.java
│       │   │               │   │       └── InteractionResponses.java
│       │   │               │   ├── application/
│       │   │               │   │   ├── service/
│       │   │               │   │   │   ├── ContentReportService.java
│       │   │               │   │   │   ├── DiscussionService.java
│       │   │               │   │   │   └── NotificationService.java
│       │   │               │   │   ├── listener/
│       │   │               │   │   │   └── NotificationEventListener.java
│       │   │               │   │   └── scheduler/
│       │   │               │   │       └── DeadlineReminderScheduler.java
│       │   │               │   ├── domain/
│       │   │               │   │   ├── model/
│       │   │               │   │   │   ├── ContentReport.java
│       │   │               │   │   │   ├── DiscussionPost.java
│       │   │               │   │   │   ├── Notification.java
│       │   │               │   │   │   └── NotificationType.java
│       │   │               │   │   └── repository/
│       │   │               │   │       ├── ContentReportRepository.java
│       │   │               │   │       ├── DiscussionPostRepository.java
│       │   │               │   │       └── NotificationRepository.java
│       │   │               │   └── infrastructure/
│       │   │               │       └── persistence/
│       │   │               │           ├── entity/
│       │   │               │           │   ├── ContentReportEntity.java
│       │   │               │           │   ├── DiscussionPostEntity.java
│       │   │               │           │   └── NotificationEntity.java
│       │   │               │           ├── mapper/
│       │   │               │           │   └── InteractionMapper.java
│       │   │               │           └── repository/
│       │   │               │               ├── ContentReportJpaRepository.java
│       │   │               │               ├── ContentReportRepositoryImpl.java
│       │   │               │               ├── DiscussionPostJpaRepository.java
│       │   │               │               ├── DiscussionPostRepositoryImpl.java
│       │   │               │               ├── NotificationJpaRepository.java
│       │   │               │               └── NotificationRepositoryImpl.java
│       │   │               └── admin/
│       │   │                   ├── api/
│       │   │                   │   ├── controller/
│       │   │                   │   │   ├── AdminContentReportController.java
│       │   │                   │   │   ├── AdminCourseController.java
│       │   │                   │   │   ├── AdminReportingController.java
│       │   │                   │   │   └── AdminUserController.java
│       │   │                   │   └── dto/
│       │   │                   │       ├── AdminRequests.java
│       │   │                   │       ├── AdminResponses.java
│       │   │                   │       └── ReportingResponses.java
│       │   │                   ├── application/
│       │   │                   │   ├── service/
│       │   │                   │   │   ├── AdminCourseService.java
│       │   │                   │   │   ├── AuditLogService.java
│       │   │                   │   │   ├── ContentModerationService.java
│       │   │                   │   │   └── UserManagementService.java
│       │   │                   │   └── reporting/
│       │   │                   │       └── PlatformMetricsService.java
│       │   │                   ├── domain/
│       │   │                   │   ├── model/
│       │   │                   │   │   ├── AuditAction.java
│       │   │                   │   │   ├── AuditLog.java
│       │   │                   │   │   ├── CourseMetrics.java
│       │   │                   │   │   └── SkillMasteryDistribution.java
│       │   │                   │   └── repository/
│       │   │                   │       ├── AuditLogRepository.java
│       │   │                   │       └── ReportingQueryRepository.java
│       │   │                   └── infrastructure/
│       │   │                       └── persistence/
│       │   │                           ├── entity/
│       │   │                           │   └── AuditLogEntity.java
│       │   │                           ├── mapper/
│       │   │                           │   └── AuditLogMapper.java
│       │   │                           └── repository/
│       │   │                               ├── AuditLogJpaRepository.java
│       │   │                               ├── AuditLogRepositoryImpl.java
│       │   │                               └── ReportingQueryRepositoryImpl.java
│       │   └── resources/
│       │       ├── application.yml
│       │       ├── logback-spring.xml
│       │       ├── email/
│       │       │   └── codemastery-brand.png
│       │       └── db/
│       │           └── migration/
│       │               ├── V001__create_auth_schema.sql
│       │               ├── V002__create_course_learning_schema.sql
│       │               ├── V003__create_skill_graph_schema.sql
│       │               ├── V004__create_assessment_schema.sql
│       │               ├── V005__create_mastery_and_recommendation_schema.sql
│       │               ├── V006__create_interaction_and_audit_schema.sql
│       │               └── V007__create_password_reset_tokens.sql
│       └── test/
│           ├── java/
│           │   └── com/
│           │       └── codemastery/
│           │           ├── modules/
│           │           │   ├── auth/
│           │           │   │   ├── AuthServiceTest.java
│           │           │   │   ├── JwtTokenProviderTest.java
│           │           │   │   ├── StrongPasswordTest.java
│           │           │   │   └── UserPersistenceTest.java
│           │           │   ├── course/
│           │           │   │   ├── application/
│           │           │   │   │   └── service/
│           │           │   │   │       ├── CourseServiceTest.java
│           │           │   │   │       └── EnrollmentServiceTest.java
│           │           │   │   └── LessonProgressServiceTest.java
│           │           │   ├── assessment/
│           │           │   │   ├── AttemptServiceTest.java
│           │           │   │   ├── QuizGradingServiceTest.java
│           │           │   │   └── SubmissionServiceTest.java
│           │           │   ├── adaptive/
│           │           │   │   ├── skillgraph/
│           │           │   │   │   └── SkillGraphTest.java
│           │           │   │   ├── mastery/
│           │           │   │   │   ├── AdaptiveSettingsServiceTest.java
│           │           │   │   │   ├── MasteryCalculatorTest.java
│           │           │   │   │   ├── MasteryStateClassifierTest.java
│           │           │   │   │   ├── MasteryUpdateServiceTest.java
│           │           │   │   │   └── PlacementDiagnosticServiceTest.java
│           │           │   │   ├── decision/
│           │           │   │   │   ├── AdaptiveDecisionEngineTest.java
│           │           │   │   │   ├── NextLessonResolverTest.java
│           │           │   │   │   └── PracticeDifficultySelectorTest.java
│           │           │   │   ├── listener/
│           │           │   │   │   └── QuizSubmittedEventListenerTest.java
│           │           │   │   └── evaluation/
│           │           │   │       └── AdaptiveProfileScenarioTest.java
│           │           │   ├── interaction/
│           │           │   │   ├── DeadlineReminderSchedulerTest.java
│           │           │   │   └── NotificationEventListenerTest.java
│           │           │   └── admin/
│           │           │       └── UserManagementServiceTest.java
│           │           ├── integration/
│           │           │   ├── AbstractIntegrationTest.java
│           │           │   ├── AdaptiveLearningFlowIntegrationTest.java
│           │           │   ├── AuthorizationIntegrationTest.java
│           │           │   ├── MasteryProgressTransactionIntegrationTest.java
│           │           │   └── repository/
│           │           │       └── CourseRepositoryIntegrationTest.java
│           │           └── support/
│           │               ├── ScenarioLoader.java
│           │               ├── TestClockConfig.java
│           │               └── fixtures/
│           │                   ├── CourseFixtures.java
│           │                   └── SkillGraphFixtures.java
│           └── resources/
│               ├── application-test.yml
│               └── adaptive-scenarios/
│                   ├── p1-strong-foundation.json
│                   ├── p2-loops-gap.json
│                   └── p3-complete-beginner.json
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── nginx.conf
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── public/
│   │   ├── favicon.svg
│   │   ├── google-sans-flex-OFL.txt
│   │   ├── jetbrains-mono-OFL.txt
│   │   └── poppins-OFL.txt
│   └── src/
│       ├── main.tsx
│       ├── vite-env.d.ts
│       ├── app/
│       │   ├── App.tsx
│       │   ├── providers/
│       │   │   └── AuthProvider.tsx
│       │   ├── preview/
│       │   │   ├── AdminPreview.tsx
│       │   │   ├── DesignReference.tsx
│       │   │   ├── InstructorPreview.tsx
│       │   │   ├── LearnerPreview.tsx
│       │   │   ├── PreviewApp.tsx
│       │   │   ├── PreviewApp.test.tsx
│       │   │   ├── PublicPreview.tsx
│       │   │   ├── fixtures.ts
│       │   │   └── previewKit.tsx
│       │   └── theme/
│       │       ├── google-sans-flex-latin-ext-wght.woff2
│       │       ├── google-sans-flex-latin-wght.woff2
│       │       ├── google-sans-flex-vietnamese-wght.woff2
│       │       ├── jetbrains-mono-latin-ext-wght.woff2
│       │       ├── jetbrains-mono-latin-wght.woff2
│       │       ├── jetbrains-mono-vietnamese-wght.woff2
│       │       ├── poppins-latin-800.woff2
│       │       └── theme.ts
│       ├── routes/
│       │   ├── index.tsx
│       │   ├── routePaths.ts
│       │   └── guards/
│       │       └── ProtectedRoute.tsx
│       ├── layouts/
│       │   ├── AuthLayout.tsx
│       │   └── DashboardLayout.tsx
│       ├── features/
│       │   ├── auth/
│       │   │   ├── api/
│       │   │   │   └── authApi.ts
│       │   │   ├── components/
│       │   │   │   └── RegisterForm.tsx
│       │   │   ├── hooks/
│       │   │   │   └── useAuth.ts
│       │   │   ├── pages/
│       │   │   │   ├── ForgotPasswordPage.tsx
│       │   │   │   ├── LoginPage.tsx
│       │   │   │   ├── ProfilePage.tsx
│       │   │   │   ├── RegisterPage.tsx
│       │   │   │   └── ResetPasswordPage.tsx
│       │   │   └── types/
│       │   │       └── authTypes.ts
│       │   ├── catalogue/
│       │   │   ├── api/
│       │   │   │   └── catalogueApi.ts
│       │   │   ├── components/
│       │   │   │   └── CourseCard.tsx
│       │   │   ├── hooks/
│       │   │   │   └── useCourseCatalogue.ts
│       │   │   ├── pages/
│       │   │   │   ├── CourseCataloguePage.tsx
│       │   │   │   ├── CourseDetailPage.tsx
│       │   │   │   └── LandingPage.tsx
│       │   │   └── types/
│       │   │       └── catalogueTypes.ts
│       │   ├── learning/
│       │   │   ├── api/
│       │   │   │   └── learningApi.ts
│       │   │   ├── components/
│       │   │   │   ├── CourseOutline.tsx
│       │   │   │   └── LessonContent.tsx
│       │   │   ├── hooks/
│       │   │   │   └── useCourseLearning.ts
│       │   │   ├── pages/
│       │   │   │   ├── CourseLearningPage.tsx
│       │   │   │   ├── LearnerHomePage.tsx
│       │   │   │   ├── LessonPage.tsx
│       │   │   │   └── MyCoursesPage.tsx
│       │   │   └── types/
│       │   │       └── learningTypes.ts
│       │   ├── assessment/
│       │   │   ├── api/
│       │   │   │   ├── assignmentApi.ts
│       │   │   │   └── quizApi.ts
│       │   │   ├── components/
│       │   │   │   ├── QuestionRenderer.tsx
│       │   │   │   ├── QuizTimer.tsx
│       │   │   │   └── assessment.test.tsx
│       │   │   ├── hooks/
│       │   │   │   ├── useAssignment.ts
│       │   │   │   └── useQuizAttempt.ts
│       │   │   ├── pages/
│       │   │   │   ├── AssignmentDetailPage.tsx
│       │   │   │   ├── AttemptHistoryPage.tsx
│       │   │   │   ├── CourseAssessmentsPage.tsx
│       │   │   │   ├── QuizAttemptPage.tsx
│       │   │   │   └── QuizResultPage.tsx
│       │   │   └── types/
│       │   │       └── assessmentTypes.ts
│       │   ├── mastery/
│       │   │   ├── api/
│       │   │   │   ├── masteryApi.ts
│       │   │   │   └── masteryApi.test.ts
│       │   │   ├── components/
│       │   │   │   ├── ExampleMasteryMap.tsx
│       │   │   │   ├── MasteryStateChip.tsx
│       │   │   │   ├── NextRecommendedCard.tsx
│       │   │   │   ├── PlacementPrompt.tsx
│       │   │   │   └── SkillDetailPanel.tsx
│       │   │   ├── hooks/
│       │   │   │   └── useMasteryMap.ts
│       │   │   ├── pages/
│       │   │   │   └── MasteryMapPage.tsx
│       │   │   └── types/
│       │   │       └── masteryTypes.ts
│       │   ├── interaction/
│       │   │   ├── api/
│       │   │   │   ├── discussionApi.ts
│       │   │   │   └── notificationApi.ts
│       │   │   ├── components/
│       │   │   │   ├── DiscussionPanel.tsx
│       │   │   │   ├── NotificationBell.tsx
│       │   │   │   ├── NotificationItem.tsx
│       │   │   │   └── ReportContentDialog.tsx
│       │   │   ├── hooks/
│       │   │   │   ├── useDiscussion.ts
│       │   │   │   └── useNotifications.ts
│       │   │   ├── pages/
│       │   │   │   └── NotificationsPage.tsx
│       │   │   └── types/
│       │   │       └── interactionTypes.ts
│       │   ├── instructor/
│       │   │   ├── course-management/
│       │   │   │   ├── api/
│       │   │   │   │   ├── assessmentAuthoringApi.ts
│       │   │   │   │   ├── assessmentAuthoringApi.test.ts
│       │   │   │   │   └── instructorCourseApi.ts
│       │   │   │   ├── components/
│       │   │   │   │   ├── ChapterList.tsx
│       │   │   │   │   ├── MaterialForm.tsx
│       │   │   │   │   ├── PublishToggle.tsx
│       │   │   │   │   ├── QuestionForm.tsx
│       │   │   │   │   └── QuestionForm.test.ts
│       │   │   │   ├── hooks/
│       │   │   │   │   ├── assessmentHooks.test.tsx
│       │   │   │   │   ├── useAssessmentEditor.ts
│       │   │   │   │   ├── useCourseEditor.ts
│       │   │   │   │   └── useQuestionBank.ts
│       │   │   │   ├── pages/
│       │   │   │   │   ├── assessmentAuthoring.test.tsx
│       │   │   │   │   ├── AssignmentEditorPage.tsx
│       │   │   │   │   ├── CourseEditorPage.tsx
│       │   │   │   │   ├── InstructorCoursesPage.tsx
│       │   │   │   │   ├── LessonEditorPage.tsx
│       │   │   │   │   ├── LessonQaPage.tsx
│       │   │   │   │   ├── QuestionBankPage.tsx
│       │   │   │   │   └── QuizEditorPage.tsx
│       │   │   │   └── types/
│       │   │   │       └── courseManagementTypes.ts
│       │   │   ├── skill-graph-editor/
│       │   │   │   ├── api/
│       │   │   │   │   ├── skillGraphApi.ts
│       │   │   │   │   └── skillGraphApi.test.ts
│       │   │   │   ├── components/
│       │   │   │   │   ├── AdaptiveSettingsPanel.tsx
│       │   │   │   │   ├── LessonSkillMappingTable.tsx
│       │   │   │   │   ├── SkillForm.tsx
│       │   │   │   │   └── SkillGraphCanvas.tsx
│       │   │   │   ├── hooks/
│       │   │   │   │   └── useSkillGraph.ts
│       │   │   │   ├── pages/
│       │   │   │   │   └── SkillGraphEditorPage.tsx
│       │   │   │   └── types/
│       │   │   │       └── skillGraphTypes.ts
│       │   │   ├── grading/
│       │   │   │   ├── api/
│       │   │   │   │   └── gradingApi.ts
│       │   │   │   ├── components/
│       │   │   │   │   └── SubmissionTable.tsx
│       │   │   │   ├── hooks/
│       │   │   │   │   └── useSubmissions.ts
│       │   │   │   ├── pages/
│       │   │   │   │   ├── GradeSubmissionPage.tsx
│       │   │   │   │   └── SubmissionListPage.tsx
│       │   │   │   └── types/
│       │   │   │       └── gradingTypes.ts
│       │   │   └── learner-insights/
│       │   │       ├── api/
│       │   │       │   └── learnerInsightsApi.ts
│       │   │       ├── components/
│       │   │       │   ├── LearnerTable.tsx
│       │   │       │   └── RecommendationLogTable.tsx
│       │   │       ├── hooks/
│       │   │       │   └── useLearnerInsights.ts
│       │   │       ├── pages/
│       │   │       │   ├── LearnerDetailPage.tsx
│       │   │       │   └── LearnerInsightsPage.tsx
│       │   │       └── types/
│       │   │           └── learnerInsightsTypes.ts
│       │   └── admin/
│       │       ├── user-management/
│       │       │   ├── api/
│       │       │   │   └── adminUserApi.ts
│       │       │   ├── components/
│       │       │   │   └── UserTable.tsx
│       │       │   ├── hooks/
│       │       │   │   └── useUserManagement.ts
│       │       │   ├── pages/
│       │       │   │   └── UserManagementPage.tsx
│       │       │   └── types/
│       │       │       └── userManagementTypes.ts
│       │       ├── content-reports/
│       │       │   ├── api/
│       │       │   │   └── adminReportApi.ts
│       │       │   ├── components/
│       │       │   │   ├── ReportDetailDialog.tsx
│       │       │   │   └── ReportTable.tsx
│       │       │   ├── hooks/
│       │       │   │   └── useReportQueue.ts
│       │       │   ├── pages/
│       │       │   │   └── ContentReportQueuePage.tsx
│       │       │   └── types/
│       │       │       └── contentReportTypes.ts
│       │       ├── course-management/
│       │       │   ├── api/
│       │       │   │   ├── adminCourseApi.ts
│       │       │   │   └── adminCourseApi.test.ts
│       │       │   ├── components/
│       │       │   │   └── AdminCourseTable.tsx
│       │       │   ├── hooks/
│       │       │   │   ├── useAdminCourses.ts
│       │       │   │   └── useAdminCourses.test.tsx
│       │       │   ├── pages/
│       │       │   │   ├── AdminCoursesPage.tsx
│       │       │   │   ├── AdminCoursesPage.test.tsx
│       │       │   │   └── AdminCoursesPage.browser.cjs
│       │       │   └── types/
│       │       │       └── adminCourseTypes.ts
│       │       └── reporting-dashboard/
│       │           ├── api/
│       │           │   └── reportingApi.ts
│       │           ├── components/
│       │           │   ├── AuditLogTable.tsx
│       │           │   ├── EnrolmentChart.tsx
│       │           │   └── MasteryDistributionChart.tsx
│       │           ├── hooks/
│       │           │   ├── useAuditLog.ts
│       │           │   └── useReportingMetrics.ts
│       │           ├── pages/
│       │           │   ├── AuditLogPage.tsx
│       │           │   └── ReportingDashboardPage.tsx
│       │           └── types/
│       │               └── reportingTypes.ts
│       └── shared/
│           ├── components/
│           │   ├── AppHeader.tsx
│           │   ├── BrandLogo.tsx
│           │   ├── CodeBlock.tsx
│           │   ├── ConfirmDialog.tsx
│           │   ├── CourseMark.tsx
│           │   ├── DataTable.tsx
│           │   ├── FileUploadField.tsx
│           │   ├── GuidanceStack.tsx
│           │   ├── MarkdownRenderer.tsx
│           │   ├── MasteryGraph.tsx
│           │   ├── PageHeader.tsx
│           │   ├── PathSpine.tsx
│           │   ├── PresentationIcon.tsx
│           │   ├── SidebarNav.tsx
│           │   ├── StatusPill.tsx
│           │   ├── StatusViews.tsx
│           │   ├── Tile.tsx
│           │   ├── ViewRail.tsx
│           │   ├── course-logo-c.svg
│           │   ├── course-logo-cpp.svg
│           │   ├── course-logo-python.svg
│           │   ├── course-logo-typescript.svg
│           │   ├── presentation.browser.cjs
│           │   ├── presentation.browser.test.ts
│           │   └── presentation.test.tsx
│           ├── hooks/
│           │   ├── useDebounce.ts
│           │   ├── useDebounce.test.tsx
│           │   └── useNavigationHistory.tsx
│           ├── api/
│           │   └── httpClient.ts
│           ├── types/
│           │   └── apiTypes.ts
│           └── utils/
│               ├── format.ts
│               ├── format.test.ts
│               ├── masteryGraphLayout.ts
│               └── masteryGraphLayout.test.ts
├── e2e/
│   ├── package.json
│   ├── package-lock.json
│   ├── playwright.config.ts
│   ├── tests/
│   │   ├── learner-flow.spec.ts
│   │   └── adaptive-flow.spec.ts
│   └── fixtures/
│       ├── auth-fixture.ts
│       ├── catalogue-fixture.sql
│       ├── ci-evidence.mjs
│       ├── host-identity.mjs
│       ├── lifecycle.py
│       ├── lifecycle.test.mjs
│       ├── local-stack.test.mjs
│       ├── local-stack.ts
│       ├── preview-control.test.mjs
│       ├── preview-server.mjs
│       ├── run-inventory.mjs
│       ├── run-inventory.test.mjs
│       ├── stack-down.mjs
│       ├── stack-down.test.mjs
│       ├── stack-recovery.mjs
│       ├── stack-recovery.test.mjs
│       └── files/
│           └── sample-submission.txt
├── infrastructure/
│   ├── docker-compose.yml
│   ├── minio/
│   │   ├── Dockerfile
│   │   ├── minio-init.sh
│   │   └── test-minio-init.sh
│   ├── release/
│   │   ├── release.py
│   │   ├── release.sh
│   │   ├── verify-release.sh
│   │   └── tests/
│   │       └── test_release.py
│   └── vm/
│       ├── deploy.sh
│       ├── docker-compose.vm.yml
│       └── tests/
│           ├── test-containerd-archive-roundtrip.sh
│           ├── test-deploy-env-file-custody.sh
│           ├── test-deploy-image-identity-roundtrip.sh
│           ├── test-deploy-offline-compose-guards.sh
│           ├── test-deploy-preflight-rendered-compose.sh
│           ├── test-deploy-privilege-matrix-contract.sh
│           ├── test-deploy-release-archive-identity.sh
│           ├── test-deploy-syntax-and-authorization-gates.sh
│           ├── test-ingress-dp01-preflight.sh
│           ├── test-ingress-real-backend.sh
│           ├── test-ingress-release-ca-store.sh
│           ├── test-ingress-release-image-build.sh
│           ├── test-ingress-stub-backend.sh
│           ├── test-postgres-foreign-volume-guard.sh
│           ├── test-postgres-image-layer-equivalence.sh
│           ├── test-postgres-privilege-matrix-containment.sh
│           ├── test-postgres-published-ports.sh
│           └── test-runtime-real-backend-privileges.sh
├── sample-data/
│   ├── README.md
│   ├── materials/
│   │   └── sample-slides.pdf
│   └── seed/
│       ├── 01-users.sql
│       ├── 02-course-python-fundamentals.sql
│       ├── 03-skill-graph-and-lesson-mapping.sql
│       ├── 04-questions-quizzes-assignments.sql
│       └── 05-learner-profiles.sql
├── docs/
│   ├── requirements.md
│   ├── architecture.md
│   ├── repository-structure.md
│   ├── data-model.md
│   ├── adaptive-learning.md
│   ├── setup.md
│   ├── testing.md
│   ├── release.md
│   ├── deployment.md
│   ├── recovery.md
│   ├── api/
│   │   └── openapi.yaml
│   ├── decisions/
│   │   ├── README.md
│   │   ├── architecture.md
│   │   ├── governance.md
│   │   ├── authentication.md
│   │   ├── course.md
│   │   ├── assessment.md
│   │   ├── adaptive-learning.md
│   │   ├── interaction-and-administration.md
│   │   ├── frontend.md
│   │   ├── verification-and-evaluation.md
│   │   ├── runtime-and-storage.md
│   │   └── release-and-deployment.md
│   └── references/
│       └── originals/
│           ├── project-requirements.pdf
│           ├── approved-architecture.docx
│           └── final-repository-tree.docx
├── .env.example
├── .gitignore
├── AGENTS.md
├── DESIGN.md
├── README.md
└── CONTRIBUTING.md
```

## Documentation placement

The Leader's PR #309 consolidation instruction authorizes the flat topic tree
shown above, consolidating the normative content of ADR001–ADR017 and three
extracted records into eleven topic records and one index. The Leader's subsequent
ADR001–ADR013 retirement instructions remove their numbered compatibility files
and migrate OpenAPI documentation-reference values to precise current owners or
immutable approval sources. No numbered compatibility entry remains; the topic
records and index retain the original identifiers, authority and scoped successors
without duplicating contracts.
Stable guide paths remain. `release.md`,
`deployment.md` and `recovery.md` separate artifact, runtime and state recovery
responsibilities. The decision index maps every legacy ADR/revision to its owner
and verified original source. Immutable originals and OpenAPI semantics do not
change. No `contracts/`, archive/history hierarchy or documentation framework is
introduced. The two CI-consumed Deployment references retain their original path.

## Frontend and presentation placement

### FE20 focused verification placement — 2 December 2026

The Leader's FE20 full-scope instruction for [PR #325](https://github.com/chi-thanh-nguyen/codemastery/pull/325)
authorizes colocated `api/adminUserApi.test.ts`, `hooks/useUserManagement.test.tsx`,
`hooks/useUserManagement.transport.test.tsx`,
`pages/UserManagementPage.test.tsx` and `pages/UserManagementPage.browser.cjs` under
`frontend/src/features/admin/user-management/`. The browser module enters through
the existing owned-build runner's `--fe20` option. `e2e/tests/admin-users.spec.ts`
uses the existing disposable-stack lifecycle; its Administrator is registered and
promoted only in that stack by `e2e/fixtures/local-stack.ts`. Existing route and
shared transport tests cover the integration seams. Existing CODEOWNERS apply;
no production directory, dependency or backend interface is added.

### FE19 focused verification placement — 1 December 2026

The Leader's PR #324 full-scope completion instruction authorizes three colocated
tests under `frontend/src/features/instructor/learner-insights/`:
`api/learnerInsightsApi.test.ts`, `hooks/useLearnerInsights.test.tsx` and
`pages/learnerInsights.test.tsx`. The real-backend journey extends the existing
`e2e/tests/adaptive-flow.spec.ts`. No production directory or boundary changes.

<a id="fe21-focused-verification-placement--29-november-2026"></a>

### FE21 focused verification placement — 29 November 2026

The Project Leader's explicit instruction “CodeMastery — PR #317: FE21 Full
Production Implementation, Parallel Frontend Synchronization, Bounded Upstream
Remediation, Delegated Technical Decisions and Comprehensive Final Self-Audit”
§§1, 3, 7 and 9 authorizes these four additions in existing feature directories:

- `frontend/src/features/admin/course-management/api/adminCourseApi.test.ts`: exact
  CT12 wire decoding, serialization and actual shared-client transport tests.
- `frontend/src/features/admin/course-management/hooks/useAdminCourses.test.tsx`:
  feature lifecycle, session/operation identity, cancellation, single-flight hide
  and authoritative read reconciliation.
- `frontend/src/features/admin/course-management/pages/AdminCoursesPage.test.tsx`:
  S24 presentation, confirmation, server controls, denial and preview isolation.
- `frontend/src/features/admin/course-management/pages/AdminCoursesPage.browser.cjs`:
  controlled-response visual/keyboard/theme checks, entered only by the existing
  `npm run test:browser -- --fe21` owned-build harness. It adds no lifecycle owner.

Existing route and shared presentation tests are extended or reused. Supporting
changes in `routes/`, `app/preview/`, `shared/components/ConfirmDialog.tsx` and
`shared/components/presentation.browser.cjs` are authorized only for FE21 integration.
Existing frontend CODEOWNERS apply unchanged. No architecture-level directory,
production dependency, backend seam or normative contract is added. This inventory
records task authorization and placement; it is not independent acceptance.

<a id="bounded-fe01-inventory-additions"></a>

### Bounded FE01 inventory additions

The Leader/Owner's explicit D1–D4 delegation in “CodeMastery — Authorized FE01
Remediation and Professional Dashboard UI/UX Implementation”, supplied on
2026-10-23 (Asia/Ho_Chi_Minh), authorized necessary frontend presentation and
verification additions within the existing subtrees. [PR #99](https://github.com/chi-thanh-nguyen/codemastery/pull/99)
merged them as `89998c6e0be1764ed5ec8fcf101124a369a984f2` on 2026-10-24.
The precise additions, now included in the tree below, are:

- `frontend/src/shared/components/PresentationIcon.tsx` — original shared outline SVGs.
- `frontend/src/shared/components/presentation.browser.cjs` — optional existing-Playwright browser verification and evidence capture.
- `frontend/src/shared/components/presentation.test.tsx` — presentation/semantics/callback regressions.
- `frontend/src/shared/hooks/useDebounce.test.tsx` — real React state/timer lifecycle regressions.
- `frontend/src/shared/utils/format.test.ts` — caller-owned formatting and finite-duration regressions.

[The bounded FE01 record](testing.md#bounded-fe01-decisions-and-regression-coverage)
preserves authority, rationale, contracts, verification and exclusions without a
new ADR. The Leader's 2026-10-24 post-merge documentation instruction authorizes
this synchronization-debt correction; independent review/protected integration
remain pending. This does not retroactively satisfy pre-merge documentation
timing, rewrite the immutable canonical tree, change ownership/hierarchy, approve
unrelated CT14/CT37 scope or establish Issue #37 completion.

<a id="bounded-uiux-r1-frontend-and-e2e-inventory-additions--6-november-2026"></a>

### Bounded UI/UX r1 frontend and E2E inventory additions — 6 November 2026

On 6 November 2026 (Asia/Ho_Chi_Minh) the Project Leader/Owner's instruction
“CodeMastery — Finalize UI/UX Implementation, Verification & Local Commit”
approved the frontend structure needed for the UI/UX redesign of the local
`DESIGN.md` revision `DESIGN-2026-11-06-r1`, including `frontend/src/app/preview/`,
and the Playwright E2E infrastructure. The additions, now shown in the tree below,
are:

- `frontend/src/app/preview/` — the isolated design preview served by the existing
  `/preview` route as a lazily loaded chunk: `PreviewApp.tsx` (screen registry and
  shell), `LearnerPreview.tsx`, `InstructorPreview.tsx`, `AdminPreview.tsx`,
  `PublicPreview.tsx`, `DesignReference.tsx` (S26), `previewKit.tsx` (query-parameter
  navigation, sample-data banner), `fixtures.ts` (synthetic sample data) and
  `PreviewApp.test.tsx`. Only the lazy import in `App.tsx` reaches it; it calls no
  API and reads no session.
- `frontend/src/app/theme/figtree-latin-wght.woff2` and `frontend/public/figtree-OFL.txt`
  — the self-hosted Figtree variable font (`@fontsource-variable/figtree` 5.2.10,
  SIL Open Font License 1.1) and its licence.
- `frontend/src/shared/components/` — `CodeBlock.tsx`, `DataTable.tsx`,
  `GuidanceStack.tsx`, `PathSpine.tsx`, `StatusPill.tsx`, `Tile.tsx`, `ViewRail.tsx`:
  presentation primitives used by several features.
- `frontend/src/features/catalogue/pages/LandingPage.tsx` (S25) and
  `frontend/src/features/learning/pages/LearnerHomePage.tsx` (S6) — presentation for
  routes that remain unapproved; neither is routed in production.
- Tests: `frontend/src/features/assessment/components/assessment.test.tsx`,
  `frontend/src/features/instructor/course-management/components/QuestionForm.test.ts`,
  `frontend/src/features/mastery/utils/masteryGraphLayout.test.ts`.
- `e2e/fixtures/local-stack.ts` (Playwright global setup for a disposable local
  stack), `e2e/fixtures/catalogue-fixture.sql` (deterministic catalogue fixture for
  that stack only) and `e2e/fixtures/stack-down.mjs` (removes leftovers of an
  interrupted run). The existing `e2e/package.json`, `package-lock.json`,
  `playwright.config.ts`, `fixtures/auth-fixture.ts` and `tests/learner-flow.spec.ts`
  held the suite at that date; `tests/adaptive-flow.spec.ts` was still empty.
  The [FE12 inventory](#shared-read-only-mastery-map-location--struct-mastery-map-2026-11-08-r1--delegated_approved-structure-decision-not-yet-implemented)
  records the later shared graph move and diagnostic browser journey.

Removed as verified unused: `frontend/src/app/theme/plus-jakarta-sans-latin-wght.woff2`
and `frontend/public/plus-jakarta-sans-OFL.txt` (neither was listed in the tree).
`presentation.browser.cjs` keeps its path with new contents. [The testing record](testing.md#uiux-r1-implementation-verification--6-november-2026)
holds the decisions and verification. No top-level directory, backend module,
package, migration or API path changes. The immutable canonical tree is unchanged;
this is an explicit, prospective addition, not a reinterpretation of its original
inventory. CODEOWNERS is unchanged: the existing `/frontend/src/app/`,
`/frontend/src/shared/`, feature and `/e2e/` rules cover the additions, except
`frontend/public/figtree-OFL.txt`, which (like the existing `favicon.ico`) matches
no rule; adding one is a separate ownership decision.

<a id="typography-and-brand-asset-change--7-november-2026"></a>

### Typography and brand asset change — 7 November 2026

The Leader's instruction “CodeMastery — PR #209 CI Remediation, Typography, Premium
Brand Identity & Navigation Indicator Refinement” (7 November 2026) replaces the
Figtree assets listed above. Added in `frontend/src/app/theme/`:
`google-sans-flex-{latin,latin-ext,vietnamese}-wght.woff2`,
`jetbrains-mono-{latin,latin-ext,vietnamese}-wght.woff2` and `poppins-latin-800.woff2`;
added in `frontend/public/`: `google-sans-flex-OFL.txt`, `jetbrains-mono-OFL.txt` and
`poppins-OFL.txt`. Removed: `frontend/src/app/theme/figtree-latin-wght.woff2` and
`frontend/public/figtree-OFL.txt`. `favicon.svg` and `favicon.ico` keep their paths with
a new palette. The three new licence files, like `favicon.ico`, match no CODEOWNERS
rule; the theme files are covered by `/frontend/src/app/`. No other path changes.

<a id="design-specification-and-shared-brand-components-record--8-november-2026"></a>

### Design specification and shared brand components record — 8 November 2026

The Leader's instruction "CodeMastery — Design Specification R6, Backlog Coverage and
Documentation Alignment" (8 November 2026) asks for the root UI/UX specification to be
tracked and for the following existing files to be recorded. The tree below now shows them:

- `DESIGN.md` — the root UI/UX specification (revision `DESIGN-2026-11-08-r6`). It was a
  local file excluded from Git; it is now tracked at the repository root. It matches no
  CODEOWNERS rule; adding one is a separate ownership decision.
- `frontend/src/shared/components/CourseMark.tsx` and its two official logo assets,
  `course-logo-python.svg` and `course-logo-typescript.svg` — the course mark and logo
  registry described in [setup](setup.md#frontend-setup-and-validation). They have been on
  `main` since 7 November 2026 and were not recorded here before.
- `frontend/src/shared/components/BrandLogo.tsx` — the logo artwork and wordmark lockup
  components (`BrandLogo`, `BrandWordmark`). The file has been on `main` since
  29 October 2026 and was not recorded here before.

This records files that already exist. It changes no code, path, ownership or
hierarchy, grants no retrospective approval, and leaves the immutable canonical tree
unchanged. The existing `/frontend/src/shared/` CODEOWNERS rule covers the frontend files.

<a id="shared-read-only-mastery-map-location--struct-mastery-map-2026-11-08-r1--delegated_approved-structure-decision-not-yet-implemented"></a>

### Shared read-only Mastery Map location — STRUCT-MASTERY-MAP-2026-11-08-r1 — DELEGATED_APPROVED structure decision

Delegated technical approval by Claude Code under the Project Leader's explicit authorization for this task, “CodeMastery — Design Alignment Standardization, Contract Reconciliation & Issue Publication” (8 November 2026). It is not personal Leader review, CODEOWNER approval, implementation authorization, protected integration or runtime verification; those gates stay independent. No owner was consulted during this run; the owners named below review the record afterwards.

Resolves [DESIGN.md r6](https://github.com/chi-thanh-nguyen/codemastery/blob/4eb5b70be0c98df14e162b34d2c0314b02ab47b5/DESIGN.md#open-questions-do-not-block-design) open question 5.

**Decision.** The read-only Mastery Map graph presentation becomes shared presentation:
- `frontend/src/features/mastery/components/MasteryGraph.tsx` → `frontend/src/shared/components/MasteryGraph.tsx`;
- `frontend/src/features/mastery/utils/masteryGraphLayout.ts` and `masteryGraphLayout.test.ts` → `frontend/src/shared/utils/`.

The shared graph takes data through props only and defines its own node and edge view types; it imports no API, hook or feature type. The page, `SkillDetailPanel`, `NextRecommendedCard`, `PlacementPrompt`, `MasteryStateChip`, `ExampleMasteryMap`, hooks, API and types stay in `features/mastery`. The intended Instructor learner-detail integration composes the shared graph with its own CT33.insights data, the shared `DataTable` as its list equivalent and the shared `MasteryLegend`. The skill-graph editor canvas is unchanged; merging it is not decided.

**Implementation.** [PR #308](https://github.com/chi-thanh-nguyen/codemastery/pull/308)
performs this move; the tree above records the shared paths. The Instructor
preview reuses the graph through `LearnerDetailPage`'s `masteryMap` slot;
production FE19 insights in [PR #324](https://github.com/chi-thanh-nguyen/codemastery/pull/324)
compose the shared graph with decoded CT33 data, the List equivalent and legend.
`masteryApi.test.ts` remains feature-owned, while
`e2e/tests/adaptive-flow.spec.ts` owns the real-backend FE12/diagnostic journey.
The `/frontend/src/shared/` CODEOWNERS rule covers the moved files. This inventory
records implementation, not protected integration, acceptance or exposure approval.

**Alternatives considered.** Importing `features/mastery` from `features/instructor` (rejected: cross-feature internal import, CT16.final-state F1); a second read-only graph in learner-insights (rejected: duplication); a new shared feature directory (rejected: unnecessary structure level).

<a id="bounded-fe24-e2e-lifecycle-inventory-addition--13-november-2026"></a>

### Bounded FE24 E2E lifecycle inventory addition — 13 November 2026

On 2026-11-13 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen explicitly authorized, in the instruction “CodeMastery — Phase 3:
Contract-Compliant Playwright E2E CI Integration”, the minimum tracked
launcher/coordinator, inventory/recovery helpers and regression tests under the
existing `e2e/fixtures/` directory needed to implement
`CT34-FIXTURES-2026-11-10-r2` ([ADR008 §10](decisions/verification-and-evaluation.md#adr008-f1f2-fixture-amendment--10-november-2026)).
This record adds exactly nine files:

| File | Responsibility | Why it is needed |
| --- | --- | --- |
| `e2e/fixtures/lifecycle.py` | Pre-entry coordinator: private registry, nonblocking `flock` keyed by the checkout's device/inode, output-root identity checks, run admission, the persisted run record, supervision of the runner and the recovery entry point; also the platform process-birth identity | §10.2 requires exclusivity before the Playwright CLI starts, with Python 3's standard-library `fcntl` |
| `e2e/fixtures/run-inventory.mjs` | Versioned, bounded, non-secret run inventory with durable atomic replacement and creation intents | §10.3 persistent inventory, written by the Node side of the lifecycle |
| `e2e/fixtures/host-identity.mjs` | Process-birth, host/boot/PID-namespace and recorded-directory identity checks | §10.3: a PID or a path alone is not ownership evidence |
| `e2e/fixtures/stack-recovery.mjs` | The single cleanup and recovery engine used by normal teardown, the coordinator's finalization and `npm run stack:down` | §10.3: normal cleanup and recovery use the same protocol |
| `e2e/fixtures/preview-server.mjs` | The run's Vite preview, hosted through the pinned Vite preview API, with a private run-scoped Unix-domain control channel | §10.3 cooperative self-termination of an orphaned preview |
| `e2e/fixtures/lifecycle.test.mjs` | `node --test` tests of the coordinator: exclusivity, aliases, isolated checkouts, blocked reuse, unsafe outputs | §10.4 acceptance cases |
| `e2e/fixtures/run-inventory.test.mjs` | `node --test` tests of the inventory protocol | §10.3 |
| `e2e/fixtures/stack-recovery.test.mjs` | `node --test` failure-injection tests of the recovery engine with a fake Docker CLI | §10.3 and §10.4 |
| `e2e/fixtures/preview-control.test.mjs` | `node --test` tests of the control channel with a real process and socket and a stub Vite module | §10.3 |

The existing `e2e/package.json` scripts, `e2e/playwright.config.ts`,
`fixtures/local-stack.ts`, `fixtures/stack-down.mjs`, `fixtures/local-stack.test.mjs`
and `fixtures/stack-down.test.mjs` keep their paths with new contents. The private
`~/.codemastery-e2e/` registry is generated local tooling state outside every
checkout, not a tracked path. No dependency, directory, top-level path, workflow,
ruleset, required check or CODEOWNERS rule is added or changed by this record; the
existing `/e2e/` rule (@heizseung and @chi-thanh-nguyen) covers the new files.
Playwright does not collect the tests (its `testDir` is `tests/`). The immutable
canonical tree remains unchanged; this is an explicit addition, not a
reinterpretation of its original inventory.
[The testing record](testing.md#fe24-ct34-r2-lifecycle-implementation--13-november-2026)
holds the design mapping and the verification actually performed.

On 11 December 2026, the Project Leader's explicit instruction “CodeMastery —
Independent Security and Code Quality Review, Remediation and Closure of PR #364”
authorizes one additional module, `e2e/fixtures/registry-test-helper.mjs`, to share
coordinated-registry reservation and cleanup support among the existing fixture
tests. It is test-only; production registry, locking and recovery remain owned by
the existing lifecycle implementation. No directory hierarchy, dependency or
production interface is added.

<a id="bounded-fe15-instructor-authoring-test-inventory-addition--25-november-2026"></a>

### Bounded FE15 Instructor authoring test inventory addition — 25 November 2026

Under the Project Leader and repository Owner @chi-thanh-nguyen's explicit authorization
in “CodeMastery — Consolidate FE15 PRs & Complete All Required Upstream Integration”
(25 November 2026, Asia/Ho_Chi_Minh), four frontend Vitest files added on consolidated
[PR #273](https://github.com/chi-thanh-nguyen/codemastery/pull/273) within existing
`frontend/src/features/instructor/` subtrees are recorded in the approved tree:

| File | Responsibility |
| --- | --- |
| `frontend/src/features/instructor/course-management/api/assessmentAuthoringApi.test.ts` | Strict decoder, URL encoding, query clamping and write-payload tests for `CT23` question/quiz and `CT10` owner assignment API clients |
| `frontend/src/features/instructor/course-management/hooks/assessmentHooks.test.tsx` | Lifecycle, session-generation reset, single-flight guard and cancellation tests for Instructor assessment hooks |
| `frontend/src/features/instructor/course-management/pages/assessmentAuthoring.test.tsx` | Component and workflow tests for `AssessmentsPage` (`Questions`, `Quizzes`, `Assignments`), `QuestionEditorSheet`, `QuizEditor`, `AssignmentEditor`, `CourseEditorShell` and `CourseSkillsSection` |
| `frontend/src/features/instructor/skill-graph-editor/api/skillGraphApi.test.ts` | Strict decoder and mutation client tests for `CT05` `getOwnedSkillGraph` and skill/prerequisite/mapping operations |

The existing `/frontend/src/features/instructor/` CODEOWNERS rule (@heizseung and
@chi-thanh-nguyen) covers all four files and is unchanged. No new directory, production
file path, backend test file or dependency is added; the immutable canonical
`final-repository-tree.docx` remains unchanged. See
[the FE15 verification record](testing.md#fe15-consolidation-and-instructor-upstream-integration-verification--25-november-2026).

<a id="bounded-interim-fe03fe07-test-inventory"></a>

### Bounded Interim FE03/FE07 test inventory

**CT14-INTERIM-FE03-FE07-2026-10-24-r1 —
[LEADER_APPROVED](decisions/README.md#approval-status-labels).** The Leader's explicit
“CodeMastery — Complete Interim Technical Contract Approvals (CT16, CT17, CT14)”,
24 October 2026, delegates technical approval of the smallest FE03/FE07 test
inventory. Codex acts as the delegated approval authority for exactly:

- frontend/src/shared/api/httpClient.test.ts
- frontend/src/app/providers/AuthProvider.test.tsx
- frontend/src/routes/index.test.tsx
- frontend/src/features/catalogue/api/catalogueApi.test.ts
- frontend/src/features/catalogue/pages/CourseCataloguePage.test.tsx
- frontend/src/features/catalogue/pages/CourseDetailPage.test.tsx

These six planned additions use existing owning directories and current
@heizseung/@chi-thanh-nguyen CODEOWNERS; no new helper, hierarchy or ownership rule.
[The exact testing contract](testing.md#approved-interim-fe03fe07-verification-contract--24-october-2026)
records coverage, isolation, CT16 pending-PR dependency and execution limits.
No listed file is created or claimed implemented by this documentation change.
The original canonical tree and existing AU03/AU04/FE01 exceptions are unchanged;
this explicit bounded exception does not approve unrelated test inventory.
Separate implementation authority and compliant protected integration are required.

<a id="fe07-delegated-test-placement--27-october-2026"></a>

### FE07 delegated test placement — 27 October 2026

The Leader's explicit full-FE07 task authorizes the necessary test additions below
within existing owning feature/module and integration directories (ADR002
`FE07-2026-10-27-r1`). Existing scaffolds remain the production callable locations;
no module or production directory is added.

- frontend/src/features/learning/api/learningApi.test.ts
- frontend/src/features/learning/pages/MyCoursesPage.test.tsx
- backend/src/test/java/com/codemastery/integration/EnrollmentIntegrationTest.java

Existing CourseCatalogue API/page tests and routes/index.test.tsx cover the other
FE07 changes. e2e/tests/learner-flow.spec.ts is the existing browser-flow location;
the external Playwright installation used for local execution is not a dependency
or E2E pipeline change.

<a id="fe28-focused-frontend-test-placement--26-november-2026"></a>

### FE28 focused frontend test placement — 26 November 2026

`CT14-FE28-PLACEMENT-2026-11-26-r1` is **DELEGATED_APPROVED** within the
Project Leader's explicit “CodeMastery — FE28 PR Consolidation, Complete
Implementation, Targeted Verification and Self-Audit” instruction, §§6–7E.
This additive placement decision covers exactly these co-located Vitest suites:

| Path | Responsibility |
| --- | --- |
| `frontend/src/features/interaction/api/notificationApi.test.ts` | CT11 runtime decoding, four authenticated bindings, request/response identity and cancellation |
| `frontend/src/features/interaction/hooks/useNotifications.test.tsx` | Notification state, session replacement, stale reads, mutation serialization and reconciliation |
| `frontend/src/features/interaction/pages/NotificationsPage.test.tsx` | S15 page/row/bell presentation, accessible states, explicit actions and preview fidelity |

Existing `frontend/src/routes/index.test.tsx` and
`frontend/src/shared/components/presentation.browser.cjs` receive focused route,
shell and rendered regressions. No new production file, provider, state library,
E2E suite or backend test placement is introduced. Co-location preserves feature
ownership and follows existing frontend tests; a parallel test tree or omnibus
shared suite would obscure that ownership. This grants no other CT14 expansion,
independent acceptance, protected integration or deployment approval. Execution
results and limitations are recorded in `docs/testing.md`.

<a id="bounded-fe14-supporting-test-placement--26-november-2026"></a>

### Bounded FE14 supporting test placement — 26 November 2026

Under the Project Leader's FE14 task Sections 1, 6 and 7 (explicit supporting-file and focused-test
authorization), the following tests are added within existing directories. No architecture-level
module or immutable original tree is changed; this is a task-scoped placement record, not a general
CT14 amendment or CODEOWNER acceptance:

- `frontend/src/features/instructor/course-management/api/instructorCourseApi.test.ts`: FE14 operation/decoder/transport contract tests.
- `frontend/src/features/instructor/course-management/pages/fe14Authoring.test.tsx`: production routing, authoring and reconciliation/session regressions.
- `frontend/src/shared/components/MarkdownRenderer.test.tsx`: bounded FE08 Markdown/security and CT37 URL-admission regressions.
- `e2e/tests/instructor-authoring.spec.ts`: FE14 browser-to-real-REST authoring, mapping and material journeys.

The existing frontend and e2e CODEOWNERS rules apply unchanged. See the FE14 decision record in
`docs/setup.md` and the executed evidence in `docs/testing.md`.

<a id="fe18-conditional-settings-state-and-regression-placement--29-november-2026"></a>

### FE18 conditional settings state and regression placement — 29 November 2026

The Project Leader's explicit full FE18 completion instruction permits necessary
additional files within the approved feature architecture. The bounded additions
are `frontend/src/features/instructor/skill-graph-editor/hooks/useAdaptiveSettings.ts`
(conditional draft/snapshot state and lifecycle, separate from the shared graph
read) and `frontend/src/features/instructor/course-management/pages/adaptiveSettings.test.tsx`
(Settings component/state regressions). Existing skillGraphApi, course-authoring,
HTTP transport, PostgreSQL flow and instructor-authoring E2E suites hold the other
regressions. No architecture-level directory, runtime dependency or parallel
state/transport system is introduced. Authority: [ADR005 §18](decisions/frontend.md#adr005-18-fe18-bounded-public-errors-and-production-settings--29-november-2026) / Issue #203 task.

<a id="bounded-fe11-verification-inventory--27-november-2026"></a>

### Bounded FE11 verification inventory — 27 November 2026

The Leader's “FE11 — Comprehensive Code-Completeness Audit, Authorized Implementation
Completion, Bounded Upstream Remediation and Final Self-Audit” §§3.1/3.4/9/11
explicitly authorizes the necessary focused tests in existing frontend/E2E locations:

- `frontend/src/features/assessment/api/assignmentApi.test.ts` — consumed Assignment
  decoders, multipart serialization/statuses and protected-file/quiz-summary seam.
- `frontend/src/features/assessment/pages/assignment.test.tsx` — S10/S13 presentation,
  authoritative mutation/reconciliation, session/route/concurrency regressions.
- `e2e/tests/learner-assignment.spec.ts` — real disposable PostgreSQL/MinIO/REST,
  Learner submission/replacement/download and Instructor grading journey.

Existing assessment API/hook/page/type modules, route modules, membership action
and shared transport are extended only for FE11 and its bounded FE10 summary seam.
No directory/module/dependency, immutable original, CI or ownership rule changes.
The existing frontend and E2E CODEOWNERS apply. Authority, exclusions and remaining
FE08/FE10 handoffs are recorded in `docs/setup.md`; executed evidence is in
`docs/testing.md`. This inventory record does not confer independent acceptance.

<a id="fe22-focused-regression-placement--29-november-2026"></a>

### FE22 focused regression placement — 29 November 2026

Under the Project Leader's FE22 implementation task (PR #319), the supporting file
`frontend/src/features/admin/content-reports/pages/contentReports.test.tsx` is
approved for CT32 client/runtime boundary, query/mutation ownership, S24 component
and network-free preview regressions. It complements the six existing FE22 source
files and the established `frontend/src/routes/index.test.tsx`; no architecture
module or parallel test framework is added. The production entry is
`ProductionContentReportQueuePage`; `ContentReportQueuePage` retains the supplied-
props preview entry. Wire models remain distinct from `ReportRow` presentation.

<a id="fe13-regression-test-placement--29-november-2026"></a>

### FE13 regression-test placement — 29 November 2026

The Project Leader's FE13 completion instruction explicitly authorizes these
focused tests beside their owning implementations; no production module moves.

| Path | Responsibility |
| --- | --- |
| `frontend/src/features/interaction/api/discussionApi.test.ts` | CT30 closed runtime DTOs, identity, parent/order/pagination invariants and authenticated bindings |
| `frontend/src/features/interaction/hooks/useDiscussion.test.tsx` | Controlled async session/resource/request ownership, synchronous mutations and offset reconciliation |
| `frontend/src/features/interaction/components/discussion.test.tsx` | Plain-text presentation, composers, report failure/receipt lifecycle and stale target isolation |
| `e2e/tests/lesson-discussion.spec.ts` | Lifecycle-managed real REST/PostgreSQL Learner and Instructor Q&A/report browser journey |

Existing FE08/FE14 and route suites cover the production composition seams.

## Backend and test placement

<a id="bounded-auth-test-inventory-addition"></a>

### Bounded Auth test inventory addition

On 2026-10-22 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen explicitly approved exactly one file-inventory exception in the
instruction “CodeMastery — AU03 B2: Approve and Record Bounded Test Placement”:
`backend/src/test/java/com/codemastery/modules/auth/UserPersistenceTest.java`.
Its sole purpose is `UserMapper` unit and `UserRepositoryImpl` mocked-adapter
regression coverage for effective `AU03.mapping` and `AU03.operations` behavior.
[The bounded testing decision](testing.md#approved-au03-persistence-regression-test-placement)
records permitted cases and retained gates. This approved addition is shown in
the Auth test inventory below. The initial placement-only documentation record
did not authorize or deliver implementation; protected integration of this record
is pending. No other file or directory is added to the approved inventory. The immutable
canonical `final-repository-tree.docx` is unchanged; this explicit exception does
not reinterpret its original contents or approve broader structural changes.

The Leader's subsequent instruction “CodeMastery — PR #94: Implement Approved B2
Remediation Directly” on the same date prospectively authorizes implementation of
this file on PR #94 and these two documentation updates. The existing Auth test
CODEOWNERS remain @duyduyit and @chi-thanh-nguyen; no ownership rule changes.
Only mapper unit and mocked-adapter regression coverage is authorized. PostgreSQL
verification, unrelated CT14 proposals and protected review/integration remain
separate gates; original AU03 implementation authorization is not established by
this grant.

<a id="bounded-au04-test-inventory-addition"></a>

### Bounded AU04 test inventory addition

On 2026-10-22 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen explicitly approved one additional file-inventory exception in
“CodeMastery — PR #95: Direct B2 Regression-Test Remediation”:
`backend/src/test/java/com/codemastery/modules/auth/StrongPasswordTest.java`.
The same instruction prospectively authorizes this test and the two documentation
updates on PR #95's existing branch. Its sole responsibility is AU04 password
predicate and Jakarta Bean Validation regression coverage, including Unicode/byte
bounds, whitespace, null/requiredness composition and supported `CharSequence`
inputs. Existing Auth CODEOWNERS remain @duyduyit and @chi-thanh-nguyen.
[The bounded testing decision](testing.md#approved-au04-password-validation-regression-test-placement)
records the exact scope and retained AU06/QA01 consumer/integration gates.

This single approved addition is shown in the Auth test inventory below, alongside
the separate AU03 exception. The immutable canonical `final-repository-tree.docx`
is unchanged; its original contents are not reinterpreted or rewritten. No other
filename, directory, ownership or structural change is approved. Unrelated pending
CT14 proposals retain their dispositions; original AU04 implementation authorization
and protected review/integration are not established by this prospective grant.

<a id="production-activation-addition--6-november-2026"></a>

### Production activation addition — 6 November 2026

The Leader's follow-up instruction of the same date (activate every component that
works on approved contracts) adds one file:
`frontend/src/features/mastery/components/ExampleMasteryMap.tsx`, the fixed,
labelled example map of the public landing page, loaded as its own chunk. No other
path changes; the existing `/frontend/src/features/mastery/` CODEOWNERS rule covers it.

<a id="pr-209-review-regression-tests--7-november-2026"></a>

### PR #209 review regression tests — 7 November 2026

The repository owner's instruction of 7 November 2026 to fix the PR #209
independent-review findings with regression tests, and to record the files they
add, adds three test files, now shown in the tree below:

- `frontend/src/shared/components/presentation.browser.test.ts` — Vitest lifecycle
  tests for `presentation.browser.cjs` (build marker, readiness, cleanup after a
  failed start); it runs with `npm test`.
- `e2e/fixtures/local-stack.test.mjs` — `node --test` tests for the readiness and
  backend-diagnostics helpers and the failure path of `fixtures/local-stack.ts`.
- `e2e/fixtures/stack-down.test.mjs` — `node --test` tests for `fixtures/stack-down.mjs`.

Both E2E tests use stub `docker` and `npx` executables and touch no Docker resource;
Playwright does not collect them (its `testDir` is `tests/`). The existing
`/frontend/src/shared/` and `/e2e/` CODEOWNERS rules cover them. No other path
changes; the immutable canonical tree is unchanged.

<a id="bounded-course-unit-test-placement-correction"></a>

### Bounded Course unit-test placement correction

On 2026-10-26 (Asia/Ho_Chi_Minh), the Project Leader manually relocated
`CourseServiceTest.java` to
`backend/src/test/java/com/codemastery/modules/course/application/service/CourseServiceTest.java`
and explicitly authorized verification and the corresponding documentation updates.
The [ADR002 CT14.interim placement amendment](decisions/verification-and-evaluation.md#adr002-ct14interim--delegated_approved)
records the previous location, this bounded supersession and its rationale.

This approved placement is included in the tree below. The directory matches the
existing `com.codemastery.modules.course.application.service` package and retains
the test's access to package-private Course assertions. The test contents and the
existing Course test CODEOWNERS, @TamiaoNguyen and @chi-thanh-nguyen, are unchanged.
The immutable canonical tree remains unchanged; this is an explicit placement
exception, not a reinterpretation of its original inventory. Other test paths,
contract decisions, test execution and protected review remain outside this
correction.

The Project Leader separately authorized retaining the existing
`EnrollmentServiceTest.java` relocation on 2026-10-29 (Asia/Ho_Chi_Minh) during
PR #114 remediation. [ADR002's Enrollment test placement amendment](decisions/verification-and-evaluation.md#adr002-ct14interim--delegated_approved)
records the exact instruction and supersession of its former `modules/course/`
path by `modules/course/application/service/EnrollmentServiceTest.java`.
Existing test responsibilities, package-private access and Course CODEOWNERS
remain unchanged; no production behavior or other inventory change is approved.

<a id="bounded-au07-file-additions--13-november-2026"></a>

### Bounded AU07 file additions — 13 November 2026

On 2026-11-13 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen explicitly approved, in the instruction "CodeMastery — PR #239
Leader Authorization, Contract Synchronization & PR Finalization", the following two
file additions for AU07
([PR #239](https://github.com/chi-thanh-nguyen/codemastery/pull/239);
`AU07-IMPL-2026-11-13-r1`,
[ADR006 §10.2](decisions/authentication.md#adr006-10-au07-implementation-record-and-gate-status--1213-november-2026)):

| File | Purpose |
| --- | --- |
| `backend/src/main/java/com/codemastery/modules/auth/infrastructure/email/SmtpPasswordResetEmailAdapter.java` | Auth-owned implementation of the CT02 delivery port: plain-text SMTP submission with mandatory STARTTLS, in a new `infrastructure/email/` directory of the owning Auth module |
| `backend/src/main/resources/db/migration/V007__create_password_reset_tokens.sql` | The NEW migration for the [ADR006 §9.2](decisions/authentication.md#adr006-9-ct02-recovery-chain--approved-after-the-explicit-exception) `password_reset_tokens` design, with no grant |

Both files are shown in the tree below. The existing Auth-module and migration-directory
CODEOWNERS rules cover them and are unchanged. The immutable canonical tree remains
unchanged; this is an explicit addition, not a reinterpretation of its original
inventory. No other directory, module or file and no execution of V007 against a
shared or production database are approved.

The Leader's “Premium Transactional Auth Email Design” task of 8 December 2026
additionally authorizes `AuthEmailTemplate.java` in the same Auth-owned email
package, solely for the two fixed presentations and their shared frame
([format amendment](decisions/authentication.md#transactional-email-presentation--8-december-2026)).
No template framework, resource pipeline, dependency or module boundary is added.
The same-day critical-refinement follow-up additionally authorizes the single
packaged `backend/src/main/resources/email/codemastery-brand.png`: the unchanged
canonical SVG and approved Poppins wordmark, rasterized for inline CID delivery.
Source/font hashes and rendering proportions are embedded in the PNG metadata;
the canonical artwork, fonts and their licence remain in their original locations.

<a id="adr014-hybrid-authentication-file-additions--16-november-2026"></a>

### ADR014 hybrid-authentication file additions — 16 November 2026

`STRUCT-AUTH-SESSION-2026-11-16-r1` is **DELEGATED_APPROVED** under the Project
Leader's explicit instruction "CodeMastery — End-to-End Hybrid Authentication Upgrade
with Delegated Technical Approval" of 16 November 2026
([ADR014 §10](decisions/architecture.md#adr014-10-struct-auth-session-2026-11-16-r1--file-additions)).
Exactly these three files are added, inside existing directories of the owning Auth
module and the migration directory:

| File | Purpose |
| --- | --- |
| `backend/src/main/java/com/codemastery/modules/auth/application/service/RefreshSessionService.java` | Auth application service for refresh-session start, rotation, replay detection and logout |
| `backend/src/main/java/com/codemastery/modules/auth/infrastructure/security/RefreshCookieSecurity.java` | Refresh-cookie policy and the Origin/Fetch Metadata guard of the cookie operations |
| `backend/src/main/resources/db/migration/V008__create_refresh_sessions.sql` | The NEW migration for `refresh_sessions` and `refresh_tokens`, with no grant |

The existing Auth-module and migration-directory CODEOWNERS rules cover them and are
unchanged. Persistence methods extend the existing `UserRepository` and
`UserRepositoryImpl`; tests were added to existing test files only. The immutable
canonical tree and the inventory tree below are unchanged; this is an explicit
addition. No other directory, module, file or dependency, and no execution of V008
against a shared or production database, is approved.

<a id="co08-resume-time-migration-addition--17-november-2026"></a>

### CO08 resume-time migration addition — 17 November 2026

`STRUCT-CO08-V009-2026-11-17-r1` records one file addition explicitly authorized by the
Project Leader on 17 November 2026, within the "CodeMastery — Fully Implement CO08,
CO07 and CO16 in Three Existing PRs" instruction, for CO08
([#174](https://github.com/chi-thanh-nguyen/codemastery/issues/174),
[PR #248](https://github.com/chi-thanh-nguyen/codemastery/pull/248)). It implements the
NEW migration required by `CT22-RESUME-SCHEMA-2026-11-09-r1`
([ADR006 §7.2](decisions/course.md#adr006-72-bounded-visit-time-schema-and-learner-level-resume-read)),
inside the existing migration directory:

| File | Purpose |
| --- | --- |
| `backend/src/main/resources/db/migration/V009__add_enrollment_last_visited_at.sql` | The NEW migration adding `enrollments.last_visited_at timestamptz NULL`, with no default, backfill or grant |

The existing migration-directory CODEOWNERS rule covers it and is unchanged. The CO08
implementation otherwise uses existing Course files and existing test files only. The
immutable canonical tree and the inventory tree below are unchanged; this is an
explicit addition. No other directory, module, file or dependency, and no execution of
V009 against a shared or production database, is approved.

<a id="sd01sd02-delegated-test-placement--30-october-2026"></a>

### SD01/SD02 delegated test placement — 30 October 2026

The Leader's explicit SD01/SD02 completion task authorizes the single test addition
below within the existing integration directory (ADR002 `CT15-SD-2026-10-30-r3`,
V1). It verifies the existing `sample-data/seed/` files; no seed, material,
loader-script or helper path is added.

- backend/src/test/java/com/codemastery/integration/SampleDataSeedIntegrationTest.java

The approved `sample-data/` inventory is unchanged: `README.md`,
`materials/sample-slides.pdf` and `seed/01`–`05` keep their existing paths.

<a id="batch-7-delegated-integration-test-placement--15-november-2026"></a>

### Batch 7 delegated integration-test placement — 15 November 2026

`CT14-INTEGRATION-PLACEMENT-2026-11-15-r1` is **DELEGATED_APPROVED** under the Project
Leader's explicit instruction of 15 November 2026, “CodeMastery — Final Contract
Resolution & Comprehensive Independent Re-Audit of PR #244 and #245”, which delegated
the bounded test-structure decision for the gaps [ADR008 §5](decisions/verification-and-evaluation.md#adr008-ct14coverage) recorded
([ADR012 §19.3](decisions/verification-and-evaluation.md#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites)).
Exactly these two test files may be added; they are not yet created:

- backend/src/test/java/com/codemastery/integration/InteractionAdminIntegrationTest.java
- backend/src/test/java/com/codemastery/integration/FileStorageIntegrationTest.java

Both extend the existing `AbstractIntegrationTest`. The storage suite uses a
Testcontainers `GenericContainer` from the already declared test dependency with the
MinIO image digest pinned in `infrastructure/docker-compose.yml`; no new dependency,
directory or production file is approved. The canonical tree above is unchanged; this
is an explicit addition.

<a id="in06repo-test-placement--18-november-2026"></a>

### IN06.repo test placement — 18 November 2026

`CT14-IN06-REPO-PLACEMENT-2026-11-18-r1` is
**[LEADER_APPROVED](decisions/README.md#approval-status-labels)**: the Project Leader
approved it on 18 November 2026 (Asia/Ho_Chi_Minh), in response to the placement question
raised during the instruction "CodeMastery — PR #250 Complete Remediation, Git Attribution
& Cross-PR Integration". [ADR008 §5](decisions/verification-and-evaluation.md#adr008-ct14coverage) records Q&A and reporting test inventories as a gap,
and [ADR012 §19.3](decisions/verification-and-evaluation.md#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites)'s `InteractionAdminIntegrationTest.java` has a different responsibility
(B7-O01–O03 and O06–O11). Exactly these two test files are added inside existing directories:

| File | Responsibility |
| --- | --- |
| `backend/src/test/java/com/codemastery/modules/interaction/InteractionMapperTest.java` | Unit tests of `InteractionMapper`: entity/domain round trips and exact V006 report status codes |
| `backend/src/test/java/com/codemastery/integration/repository/InteractionRepositoryIntegrationTest.java` | Real-PostgreSQL IN06.repo regression: insert and permitted updates, immutable-field rejection, hidden-post filtering before paging and counting, caller-provided ordering, V006 checks, and execution under a transaction-scoped role that holds exactly the [ADR012 §19.2](decisions/runtime-and-storage.md#adr012-ct17-p6-plan-2026-11-15-r2--least-privilege-ceiling-for-batch-27-consumers) ceiling for `discussion_posts` and `content_reports`; extends `AbstractIntegrationTest` |

CODEOWNERS is unchanged: the existing Interaction test rule (@tihh647-ui,
@chi-thanh-nguyen) covers the unit test; like other unlisted integration suites, the
integration test matches no rule, and adding one is outside this record. No production file,
dependency, directory or other test path is approved. `InteractionAdminIntegrationTest.java`
keeps its §19.3 scope and is not created by this addition. The canonical tree above is
unchanged; this is an explicit addition.

<a id="ad06-test-placement--23-november-2026"></a>

### AD06 test placement — 23 November 2026

`CT14-AD06-PLACEMENT-2026-11-23-r1` is **DELEGATED_APPROVED** under the Project Leader's
explicit instruction of 23 November 2026, “CodeMastery — PR #263 Full AD06 Completion,
Comprehensive Technical Audit, Remediation & Git Attribution”, which delegated the bounded
AD06 test-placement decision ([ADR016 §4](decisions/verification-and-evaluation.md#adr016-d2--ct14-ad06-placement-2026-11-23-r1-test-placement)).
[ADR008 §5](decisions/verification-and-evaluation.md#adr008-ct14coverage) lists no standalone Adaptive repository placement, and the two existing Adaptive
integration suites cover the AD13 flow and atomicity, not isolated repository behaviour.
Exactly these two test files are added inside existing directories:

| File | Responsibility |
| --- | --- |
| `backend/src/test/java/com/codemastery/modules/adaptive/AdaptivePersistenceMapperTest.java` | Unit tests of `MasteryMapper` and `RecommendationMapper`: exact V005 state and type codes, field-for-field round trips, rejection of other spellings |
| `backend/src/test/java/com/codemastery/integration/repository/AdaptivePersistenceIntegrationTest.java` | Real-PostgreSQL AD06.database-verification: mastery upsert branches and row identity, append-only history, exact SQL issued, V005 constraints, concurrent first write, caller-transaction participation and rollback, and execution under a transaction-scoped role holding exactly the CT17-P6 r8 rows; extends `AbstractIntegrationTest` |

CODEOWNERS is unchanged: the existing Adaptive test rule (@thanhtran0311, @chi-thanh-nguyen)
covers the unit test; like the other `integration/repository/` suites, the integration test
matches no rule. No production file, dependency, directory or other test path is approved.
The canonical tree above is unchanged; this is an explicit addition.

<a id="in10-test-placement--24-november-2026"></a>

### IN10 test placement — 24 November 2026

`CT14-IN10-PLACEMENT-2026-11-24-r1` is
**[LEADER_APPROVED](decisions/README.md#approval-status-labels)**: the Project Leader
approved it on 24 November 2026 (Asia/Ho_Chi_Minh), in response to the placement question
raised during the instruction "CodeMastery — PR #276: Complete IN10 Implementation, Resolve
Bounded Upstream Gaps, and Perform Comprehensive Code Review". [ADR008 §5](decisions/verification-and-evaluation.md#adr008-ct14coverage) records the audit unit
and integration test inventories as a gap, and [ADR012 §19.3](decisions/verification-and-evaluation.md#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites) approves only the shared
`InteractionAdminIntegrationTest.java` (audit atomicity among B7-O01–O03 and O06–O11) and
`AuthorizationIntegrationTest.java` (authorization matrices). Exactly these five test files are
added; four go into existing directories, and `AuditLogServiceTest.java` adds `application/service/`
under the existing Admin test package (`modules/admin/`):

| File | Responsibility |
| --- | --- |
| `backend/src/test/java/com/codemastery/modules/admin/application/service/AuditLogServiceTest.java` | Unit tests of `AuditLogService` (Mockito, fixed `Clock`): recorded row content, microsecond truncation, Administrator-only recording and reading, [ADR012 §12](decisions/interaction-and-administration.md#adr012-errors-precedence-and-representation) stage order (invalid values before the role, both before any lookup), filter and paging hand-off, actor names including a missing account |
| `backend/src/test/java/com/codemastery/modules/admin/AuditActionTest.java` | Unit tests of `AuditAction`: the closed nine-code CT31 catalogue with its target types; exact-match code lookup |
| `backend/src/test/java/com/codemastery/modules/admin/AuditLogMapperTest.java` | Unit tests of `AuditLogMapper`: field-for-field domain/entity mapping |
| `backend/src/test/java/com/codemastery/modules/admin/AdminRequestsTest.java` | Unit tests of the CT31.read query parsing in `AdminRequests`: known single-valued parameters, UUID text, RFC 3339 date-time grammar, digit-only paging |
| `backend/src/test/java/com/codemastery/integration/repository/AuditLogRepositoryIntegrationTest.java` | Real-PostgreSQL IN10 persistence and read: insert and read-back, fixed ordering, AND filters with inclusive/exclusive time bounds, totals beyond the last page, no overwrite of an identifier, execution under a transaction-scoped role holding exactly the CT17-P6 r10 `audit_logs` row, the row `record` writes, and the read over HTTP (filters, paging, actor names); extends `AbstractIntegrationTest` |

**3 December 2026 extension:** `CT14-PR336-REGRESSION-PLACEMENT-2026-12-03-r1`
is **DELEGATED_APPROVED** under the Leader's explicit PR #336 backend-finalization
instruction, which authorizes necessary feature-owned regression tests and their
placement. Add `backend/src/test/java/com/codemastery/modules/admin/AuditLogRepositoryTest.java`
for CT18/CT31 paging beyond JPA's integer offset bound; the existing repository
integration suite checks the SQL. This extends placement only, retaining QA,
independent review, CI and protected integration gates.

The IN10 audit-atomicity cases (B7-O07, recording side) are added to the already approved
`InteractionAdminIntegrationTest.java`, which this addition creates with only that part of its
§19.3 scope; IN11, IN20 and IN21 add the remaining B7 cases. The CT31.read authorization,
precedence and no-store matrix is added to `AuthorizationIntegrationTest.java`, and the
CT01.user-summaries unit tests to the existing `AuthServiceTest.java`. CODEOWNERS is unchanged:
the existing Admin test rule (@tihh647-ui, @chi-thanh-nguyen) covers the four unit tests; like
the other `integration/repository/` suites, the repository suite matches no rule. No production
file, dependency, directory or other test path is approved. The canonical tree above is unchanged;
this is an explicit addition.

<a id="in07-test-placement--25-november-2026"></a>

### IN07 test placement — 25 November 2026

`CT14-IN07-PLACEMENT-2026-11-25-r1` is
**[LEADER_APPROVED](decisions/README.md#approval-status-labels)** under the
Project Leader's bounded placement instruction for PR #292. It covers exactly
the two IN07 files introduced in that PR:

| File | Responsibility |
| --- | --- |
| `backend/src/test/java/com/codemastery/modules/interaction/NotificationServiceTest.java` | CT11 unit contracts for identifiers, ordering, time, transaction guard and owner-scoped operations |
| `backend/src/test/java/com/codemastery/integration/repository/NotificationRepositoryIntegrationTest.java` | Disposable PostgreSQL verification of IN07 creation, atomicity, concurrency, paging and mark-read, including creation under the r13 notification privileges |

The HTTP authorization and error cases extend the existing
`AuthorizationIntegrationTest.java`. The canonical tree and CODEOWNERS stay
unchanged. This record approves no other paths.

<a id="in20-test-placement--28-november-2026"></a>

### IN20 test placement — 28 November 2026

**`CT14-IN20-PLACEMENT-2026-11-28-r1` — DELEGATED_APPROVED.** The Project Leader's
instruction “CodeMastery — PR #312: IN20 Full Implementation Completion, Bounded
Upstream Remediation and Comprehensive Final Self-Audit” explicitly delegates the
smallest justified structural addition and resolution of all three original test paths.
Exactly one addition is selected:

- `backend/src/test/java/com/codemastery/modules/admin/application/service/AdminCourseServiceTest.java`:
  Mockito service tests of IN20 orchestration, role and resource admission, page-local
  Auth IDs, former/missing names and actual-change-only audit calls. It uses IN10's
  existing `application/service/` test directory. Mixing Course orchestration into
  `UserManagementServiceTest` or `AuditLogServiceTest` would obscure their responsibilities.

The original `AdminCourseRequestsTest.java` is consolidated into the approved
`modules/admin/AdminRequestsTest.java`; the original `AdminCourseIntegrationTest.java`
is consolidated and strengthened in [ADR012 §19.3](decisions/verification-and-evaluation.md#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites)'s `InteractionAdminIntegrationTest`.
No meaningful case is dropped: the real hide, no-op, denial, missing, rollback and
list cases remain, with committed reads, actual audit INSERT fault, root contention,
snapshot and runtime-role checks. HTTP/filter-chain matrices belong to existing
`AuthorizationIntegrationTest`. No additional integration suite or directory is added.
The existing Admin CODEOWNERS rule covers the one unit-test addition; protected review
and independent acceptance remain separate. Immutable reference artifacts are unchanged.

FE08 task-authorized regression additions (PR #286):
`frontend/src/features/learning/pages/learning.test.tsx`,
`frontend/src/features/mastery/api/masteryApi.test.ts` and
`e2e/tests/learner-learning.spec.ts`. These colocate lifecycle, decoder and real
learning-flow checks with their existing owning suites; no production directory
or module is added.

<a id="in21-test-placement--29-november-2026"></a>

### IN21 test placement — 29 November 2026

**`CT14-IN21-PLACEMENT-2026-11-29-r1` — DELEGATED_APPROVED.** The Project Leader's
PR #316 completion instruction §§3.1/3.3/6 authorizes the necessary focused tests.
Retain the original PR's two additions in existing Admin test directories:
`modules/admin/application/service/ContentModerationServiceTest.java` for orchestration,
projection and failure rules, and `modules/admin/AdminModerationRequestsTest.java` for
strict CT32 request parsing. Paths are relative to `backend/src/test/java/com/codemastery/`.
IN06 lookup tests extend its existing `ContentReportServiceTest`; real PostgreSQL,
rollback, concurrency and runtime-role cases extend `InteractionAdminIntegrationTest`,
and real MVC/Security matrices extend `AuthorizationIntegrationTest` ([ADR012 §19.3](decisions/verification-and-evaluation.md#adr012-ct14-integration-placement-2026-11-15-r1--interactionadmin-and-storage-suites)).
No additional suite/directory, dependency or immutable original changes; existing
CODEOWNERS apply. Author verification does not confer independent acceptance.

## Infrastructure and delivery placement

<a id="bounded-dp01-vm-compose-override-addition"></a>

### Bounded DP01 VM Compose override addition

On 2026-10-31 (Asia/Ho_Chi_Minh), the Project Leader/Owner explicitly approved
`infrastructure/vm/docker-compose.vm.yml` as the DP01 Interim release override,
together with the read-only `/etc/codemastery/tls` → `/etc/nginx/tls` certificate
directory bind it declares. `infrastructure/vm/deploy.sh` applies the override
on top of the unchanged local `infrastructure/docker-compose.yml`. [The DP01 record](decisions/release-and-deployment.md#dp01-tls-path-binding)
preserves the exact authority and exclusions.

This single addition is shown in the infrastructure inventory below. The existing
`/infrastructure/` CODEOWNERS rule (@tihh647-ui and @chi-thanh-nguyen) already
covers it and is unchanged. The immutable canonical tree remains unchanged; this is
an explicit addition, not a reinterpretation of its original inventory. No other
file, host path, deployment, exposure or protected-review requirement is approved.

<a id="bounded-dp01-minio-initializer-addition"></a>

### Bounded DP01 MinIO initializer addition

On 2026-10-31 (Asia/Ho_Chi_Minh), the Project Leader @chi-thanh-nguyen directed
that the DP01 MinIO initializer executable and Dockerfile be placed under
`infrastructure/minio/`. The directory holds exactly `Dockerfile`, the image's
`minio-init.sh` executable and its `test-minio-init.sh` qualification suite.
[The DP01 MinIO record](decisions/runtime-and-storage.md#release-runtime-containment-and-credential-handling)
preserves the authority, behavior and exclusions.

These files are shown in the infrastructure inventory below. The existing
`/infrastructure/` CODEOWNERS rule (@tihh647-ui and @chi-thanh-nguyen) covers them
and is unchanged. The service Dockerfile rule for the backend and frontend is
unaffected: this image is storage provisioning infrastructure, not an application
service. The immutable canonical tree remains unchanged; this is an explicit
addition, not a reinterpretation of its original inventory. No release artifact,
storage technology change, deployment or protected-review exception is approved.

<a id="bounded-ci-workflow-inventory-replacement--12-november-2026"></a>

### Bounded CI workflow inventory replacement — 12 November 2026

On 2026-11-12 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen explicitly authorized exactly one bounded workflow
file-inventory change in the instruction “CodeMastery — Phase 1:
Behavior-Preserving GitHub CI Workflow Reorganization”: `.github/workflows/ci.yml`
is replaced by `.github/workflows/ci-backend.yml`, `.github/workflows/ci-frontend.yml`
and `.github/workflows/ci-vm.yml`. The Backend job moves to `ci-backend.yml`, the
Frontend job to `ci-frontend.yml` and the six VM jobs to `ci-vm.yml`. Job IDs,
display names, steps, triggers and the `contents: read` permission are unchanged,
so the eight existing required status-check names are preserved.
[The CI section of the testing documentation](testing.md#ci) lists the jobs.

This replacement is shown in the `.github/` inventory below. The existing
`/.github/workflows/` CODEOWNERS rule (@chi-thanh-nguyen) covers the new files and
is unchanged. The immutable canonical tree remains unchanged; this is an explicit
replacement, not a reinterpretation of its original inventory. No new job, test
suite, E2E, release or deployment workflow, ruleset, required-check, CodeQL or
protected-review change is approved.

<a id="bounded-vm-ci-test-script-inventory-addition--12-november-2026"></a>

### Bounded VM CI test-script inventory addition — 12 November 2026

On 2026-11-12 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen explicitly authorized, in the instruction “CodeMastery — Phase 2:
CI Maintainability, Test Extraction & Evidence Hardening”, the bounded addition of
CI-only test scripts under the existing `infrastructure/vm/tests/` directory. This
record adds exactly 18 scripts. Each holds, verbatim, the former inline `run:`
script of one step in `.github/workflows/ci-vm.yml`, and that step now invokes it
with `bash infrastructure/vm/tests/<script>` from the repository root:

| Job ID | Step | Script |
| --- | --- | --- |
| `deployment-script` | Check shell syntax and authorization gates | `test-deploy-syntax-and-authorization-gates.sh` |
| `deployment-script` | Check offline Compose and provisioning safety guards | `test-deploy-offline-compose-guards.sh` |
| `deployment-script` | Check the runtime privilege matrix and its contract record | `test-deploy-privilege-matrix-contract.sh` |
| `deployment-script` | Check env-file custody | `test-deploy-env-file-custody.sh` |
| `deployment-script` | Check preflight against rendered Compose | `test-deploy-preflight-rendered-compose.sh` |
| `deployment-script` | Check release archive identity models | `test-deploy-release-archive-identity.sh` |
| `deployment-script` | Check image identity through a real save/load round trip | `test-deploy-image-identity-roundtrip.sh` |
| `deployment-script-postgres` | Exercise the runtime privilege matrix on the real schema and failure containment | `test-postgres-privilege-matrix-containment.sh` |
| `deployment-script-postgres` | Exercise published-port verification against real containers | `test-postgres-published-ports.sh` |
| `deployment-script-postgres` | Check the PostgreSQL image refuses a data volume it did not initialize | `test-postgres-foreign-volume-guard.sh` |
| `deployment-script-postgres` | Check the PostgreSQL image is byte-clean and equivalent to its layered build | `test-postgres-image-layer-equivalence.sh` |
| `deployment-script-runtime` | Exercise real Auth, catalogue and membership under the approved matrix | `test-runtime-real-backend-privileges.sh` |
| `deployment-script-containerd` | Verify registry archives through real save/load round trips | `test-containerd-archive-roundtrip.sh` |
| `deployment-ingress` | Build the release and local images; reject invalid release origins | `test-ingress-release-image-build.sh` |
| `deployment-ingress` | Check the release image CA store against the deployed public chain | `test-ingress-release-ca-store.sh` |
| `deployment-ingress` | Exercise the HTTPS ingress against a stub backend | `test-ingress-stub-backend.sh` |
| `deployment-ingress` | Exercise the HTTPS ingress with the real backend | `test-ingress-real-backend.sh` |
| `deployment-ingress` | Run DP01 preflight with the committed override and certificate layout | `test-ingress-dp01-preflight.sh` |

These scripts are shown in the infrastructure inventory below. That listing shows
only the files this record adds. The directory's earlier files,
`test-frontend-stage-cleanup.sh` and `test-java-truststore.sh`, are not listed
there and this record does not change their status. The existing
`/infrastructure/` CODEOWNERS rule (@tihh647-ui and @chi-thanh-nguyen) covers the
new scripts and is unchanged. The immutable canonical tree remains unchanged; this
is an explicit addition, not a reinterpretation of its original inventory. Job IDs,
display names, the existing step names and their order, conditions, assertions and
required check names are unchanged. One step, “Check VM test script syntax”, is
added after checkout in the `deployment-script` job; it runs `bash -n` on every
script in the directory. No new job, test framework, directory, deployment, ruleset,
required-check or protected-review change is approved.

<a id="bounded-sh07-e2e-ci-workflow-addition--13-november-2026"></a>

### Bounded SH07 E2E CI workflow addition — 13 November 2026

Under the same instruction of 2026-11-13, the Project Leader explicitly authorized one
bounded workflow addition for SH07, `.github/workflows/ci-e2e.yml` (workflow `CI E2E`,
job `E2E`), implementing `CT34-CI-2026-11-09-r1`
([ADR008 §7](decisions/verification-and-evaluation.md#adr008-ct34ci)). This record adds
exactly two files:

| File | Responsibility |
| --- | --- |
| `.github/workflows/ci-e2e.yml` | Inventory/regression planning, four isolated browser partitions covering five projects with owned recovery, and the sole required `E2E` aggregate |
| `e2e/fixtures/ci-evidence.mjs` | Writes an informational summary from allowed version, execution and ownership facts; distinguishes discovery/unavailable/partial execution and copies no error output, trace, report or log |

The Leader's 2 December 2026 CI E2E performance instruction additionally authorizes
`e2e/fixtures/ci-partitions.mjs` (lifecycle-owned discovery, browser partition plan,
completion qualification and aggregate guard) and `ci-partitions.test.mjs`
(coverage/failure/provenance regressions). These extend the existing fixture
subtree under [CT34.ci r3](decisions/verification-and-evaluation.md#adr008-ct34ci);
no new directory, dependency or independent acceptance is introduced.

The existing `/.github/workflows/` (@chi-thanh-nguyen) and `/e2e/` (@heizseung and
@chi-thanh-nguyen) CODEOWNERS rules cover them and are unchanged. The original
addition changed no required checks or permissions. CT34.ci r3 preserves the current
required `E2E` identity and ruleset; only its aggregate adds `actions: read` to verify
individual job outcomes. No new action, action version, dependency, secret or artifact
upload is introduced: the workflow reuses `actions/checkout@v7` and
`actions/setup-node@v7`. The immutable canonical tree remains unchanged; this is an
explicit addition, not a reinterpretation of its original inventory.

<a id="bounded-phase-4-release-pipeline-additions--23-november-2026"></a>

### Bounded Phase 4 release pipeline additions — 23 November 2026

On 2026-11-23 (Asia/Ho_Chi_Minh), Project Leader and repository Owner
@chi-thanh-nguyen authorized, in the instruction “CodeMastery — Phase 4: Full Release
Pipeline Implementation with Delegated Technical Decisions”, the bounded repository
additions Phase 4 needs. [ADR015](decisions/release-and-deployment.md) records the
decisions. This record adds exactly these files and one reserved directory:

| Path | Responsibility |
| --- | --- |
| `.github/workflows/release.yml` | Workflow `Release`: jobs `Release tooling`, `Release rehearsal` (pull requests), `Release candidate` and `Release promotion` (manual dispatch from `main`) |
| `infrastructure/release/release.sh` | Stage orchestration: candidate build, exact-artifact qualification, Trivy scans, promotion, `deploy.sh` archive verification, the disposable-runner `deploy.sh` smoke, draft-release storage and read-back |
| `infrastructure/release/release.py` | Standard-library tooling: archive identities, required-check evaluation, findings, migration inventory, manifests, admission verification, package and release-chain verification, summaries |
| `infrastructure/release/verify-release.sh` | Operator verification of a downloaded release package (attestation, records, `deploy.sh` verifier) before transfer |
| `infrastructure/release/tests/test_release.py` | Unit tests of `release.py` (stdlib `unittest`) |
| `docs/decisions/015-release-pipeline.md` | ADR015 |
| `docs/decisions/release-admissions/` | Reserved for Leader admission records (`<record_id>.json`); not created until the first record. The existing `/docs/decisions/` CODEOWNERS rule (@chi-thanh-nguyen) covers it |

`infrastructure/vm/tests/test-postgres-image-layer-equivalence.sh` gains an optional
`POSTGRES_FLAT_IMAGE` input; unset, it behaves as before. The existing
`/.github/workflows/`, `/infrastructure/` and `/docs/decisions/` CODEOWNERS rules cover
every addition and are unchanged. No existing job, check name, ruleset, application
dependency, module or directory outside these paths changes. The tree below shows the
workflow and `infrastructure/release/` entries; its `docs/decisions/` listing predates
ADR006 and is not reconciled by this record. The immutable canonical tree remains
unchanged; this is an explicit addition, not a reinterpretation of its original
inventory.

<a id="bounded-phase-5-deployment-additions--23-november-2026"></a>

### Bounded Phase 5 deployment additions — 23 November 2026

On 2026-11-23 (Asia/Ho_Chi_Minh), Project Leader and repository Owner @chi-thanh-nguyen
authorized, in the instruction “CodeMastery — Full Phase 5 Implementation: Automated
SSH-Based Azure VM Deployment”, the Phase 5 implementation in one pull request, including
focused supporting scripts and modules rather than an ever-larger `deploy.sh`.
[ADR017](decisions/release-and-deployment.md) records the decisions. This record
adds exactly these files and two directories under the existing `infrastructure/vm/`:

| Path | Responsibility |
| --- | --- |
| `.github/workflows/deploy.yml` | Workflow `Deploy`: jobs `Deploy tooling` (pull requests), `Deployment request` and `Deployment operation` (manual dispatch from `main`, protected `production` environment) |
| `infrastructure/vm/cd/vm-transport.sh` | SSH client path with the committed host-key pin; uploads and remote operations |
| `infrastructure/vm/cd/deploy-release.sh` | Release download, verification, upload and VM operation driver (workflow and local operator) |
| `infrastructure/vm/cd/cd.py` | Runner-side dispatch/environment authentication, context, outside checks, report |
| `infrastructure/vm/cd/bootstrap.sh`, `infrastructure/vm/cd/bootstrap-remote.sh` | One-time VM setup (check mode is read-only) |
| `infrastructure/vm/cd/nsg-gate.sh` | Optional temporary NSG rule for the runner |
| `infrastructure/vm/cd/known_hosts` | The VM's ED25519 host-key pin |
| `infrastructure/vm/host/codemastery-ops`, `infrastructure/vm/host/codemastery-ssh-gate` | Root entry point and forced command installed on the VM |
| `infrastructure/vm/host/ops.py`, `infrastructure/vm/host/recovery.py` | VM operations; recovery capture and workstation publication (stdlib Python) |
| `infrastructure/vm/host/authorize.py` | Fixed operator-installed GitHub OIDC command verifier, outside uploaded tooling; added under the Leader's explicit PR #274 review/remediation authorization ([ADR017 §11](decisions/release-and-deployment.md#adr017-pr-274-review-remediation--23-november-2026)) |
| `infrastructure/vm/host/systemd/codemastery-capture.service`, `.timer`, `codemastery-tls-renew.service`, `.timer` | Timers installed disabled |
| `infrastructure/vm/host/launchd/app.codemastery.recovery-publisher.plist` | Workstation publisher template |
| `infrastructure/vm/tests/test_phase5_units.py`, `test-phase5-ssh-gates.sh`, `test-phase5-recovery-roundtrip.sh` | Tests (one new job in `ci-vm.yml`: `VM continuous deployment and recovery`) |
| `docs/decisions/017-ssh-continuous-deployment.md` | ADR017 |

`infrastructure/vm/deploy.sh` changes one predicate (CT17-P6 r9) and
`test-postgres-privilege-matrix-containment.sh` gains its case. The existing
`/.github/workflows/`, `/infrastructure/` and `/docs/decisions/` CODEOWNERS rules cover
every addition and are unchanged. No existing job, check name, ruleset, application
dependency, module or directory outside these paths changes. The tree below is not
redrawn for these files; this table is the explicit addition. The immutable canonical tree
remains unchanged.

<a id="bounded-vm-test-file-renames--26-november-2026"></a>

### Bounded VM test file renames — 26 November 2026

On 2026-11-26 (Asia/Ho_Chi_Minh), Project Leader and repository Owner @chi-thanh-nguyen
explicitly authorized, in the instruction “PR #293 — Test File Naming Standardization”,
renaming three of the test files added by the Phase 5 record above. The new names state
what each file tests rather than the delivery phase that added it:

| Former path (Phase 5 record) | Current path | What it tests |
| --- | --- | --- |
| `infrastructure/vm/tests/test-phase5-recovery-roundtrip.sh` | `infrastructure/vm/tests/test-recovery-roundtrip.sh` | Recovery capture, publication, isolated restore and fault injection |
| `infrastructure/vm/tests/test-phase5-ssh-gates.sh` | `infrastructure/vm/tests/test-ssh-deployment-gates.sh` | SSH transport, forced-command gate and VM-side upload and tooling gates |
| `infrastructure/vm/tests/test_phase5_units.py` | `infrastructure/vm/tests/test_deployment_recovery_units.py` | Unit tests of the SSH deployment and recovery tooling |

Contents, assertions and the `PHASE5_*_PASS` completion markers are unchanged. The
invocations in `ci-vm.yml` and `deploy.yml` and the `deploy.yml` pull-request path filter
use the new paths. Job names, step names, required checks, permissions and the existing
`/infrastructure/` CODEOWNERS rule are unchanged. The Phase 5 record above and dated
verification records keep the former names as historical evidence. This record is the
explicit rename and adds no file. The immutable canonical tree remains unchanged.

## Assessment verification placement

These entries synchronize existing, explicitly authorized placement omitted from
earlier documentation consolidation. They create no new implementation authority
or general CT14 expansion; [verification decisions](decisions/verification-and-evaluation.md#as05-question-bank-unit-placement)
retain the dated authority and exact coverage limits.

| Authority | Approved location and bounded responsibility |
| --- | --- |
| Leader, 20 November 2026, AS05 PR #259 | `backend/src/test/java/com/codemastery/modules/assessment/QuestionBankServiceTest.java`; question-bank unit tests. Existing Authorization and AssessmentPersistence integration suites retain HTTP/database scope. |
| Leader, 21 November 2026, AS06 | Existing `backend/src/test/java/com/codemastery/modules/assessment/AttemptServiceTest.java` for composition/publication units and existing AuthorizationIntegrationTest for endpoints; 22 November flow/root races remain in AdaptiveLearningFlowIntegrationTest. No new file. |
| PR #287 bounded AS07 authority, 25 November 2026 | `backend/src/test/java/com/codemastery/modules/assessment/QuestionSelectionServiceTest.java` and `backend/src/test/java/com/codemastery/modules/assessment/PracticeQuizProfilesTest.java`; existing AssessmentPersistenceIntegrationTest retains real PostgreSQL/query/snapshot/privilege assertions. |

The original governance-recording gap is corrected only under the present Leader
documentation authorization. No test contents, directory, dependency, CODEOWNERS,
runtime grant, QA or acceptance condition changes.


### FE23 reporting support and test placement — 3 December 2026

The Leader's PR #328 completion instruction authorizes these bounded additions:

- `frontend/src/shared/api/decodePage.ts`: exact page-envelope validation for reporting reads.
- `frontend/src/features/admin/reporting-dashboard/hooks/useReportingRead.ts`: reporting admission and independent request ownership.
- `frontend/src/features/admin/reporting-dashboard/api/reportingApi.test.ts`: CT13, CT31 and the CT12 Actor-search read boundary.
- `frontend/src/features/admin/reporting-dashboard/hooks/reportingHooks.test.tsx`: session/role isolation, pagination and asynchronous request ownership.
- `frontend/src/features/admin/reporting-dashboard/pages/reportingPages.test.tsx`: S23/S24 presentation, filter recovery, preview isolation and UTC date boundaries.
- `frontend/src/features/admin/reporting-dashboard/pages/ReportingDashboardPage.browser.cjs`: focused production rendering and interaction through the existing optional browser harness.

Existing route, AuthProvider and presentation suites retain shared integration
coverage. The existing `user-management/api/adminUserApi.ts` owns
`searchAdminUsers` for both Users and Actor selection, alongside FE20's role/status
mutations; FE23 adds no user mutations or new dependencies.

### PR #340 additions — 3 December 2026

The Leader's explicit PR #340 instructions authorize the notification, Up next and
Teaching attention extensions and their supporting files. All of them sit in
existing module, layer, feature and migration directories; no module, top-level
directory, dependency or immutable reference changes.

- Shared kernel: `backend/src/main/java/com/codemastery/common/api/QueryParameters.java`
  (strict query-key, page and UUID parsing beside `PageResponse`).
- Assessment: `api/controller/LearnerActivityController.java`,
  `api/controller/TeachingAssessmentController.java`,
  `application/event/AssessmentActivityEvent.java`,
  `application/service/LearnerActivityService.java`,
  `domain/repository/LearnerActivityRepository.java` and
  `infrastructure/persistence/repository/LearnerActivityRepositoryImpl.java`.
- Adaptive: `api/controller/TeachingReadinessController.java`.
- Interaction: `domain/model/NotificationDestination.java`; the reply and
  unanswered-question reads extend the existing discussion controller, service and
  repository.
- Flyway: `V010__add_notification_destinations.sql`,
  `V011__add_notification_quiz_context.sql`,
  `V012__close_notification_quiz_context_shape.sql` and
  `V013__add_typed_notification_activity.sql`.
- Frontend: `shared/components/PagedGuidanceGroup.tsx` (the one paged Guidance
  group used by Up next, Teaching attention and task updates),
  `features/interaction/components/NotificationActivity.tsx` and the
  `shared/types/apiTypes.test.ts` decoder suite.


## SD05 opt-in expanded dataset inventory — 4 December 2026

Under [CT15-SD05-2026-12-04-r1](decisions/verification-and-evaluation.md#ct15-sd05-expanded-catalogue-and-local-provisioning--4-december-2026),
`sample-data/expanded-v1/` contains the bounded dataset manifests, loader, local
credential helper, verifier and guide enumerated in that decision. Imported
resources and retained notices live in `sample-data/materials/expanded-v1/`, with
exact paths and hashes in `resources.json`. These are explicit opt-in sample-data
additions; existing seeds, production structure and default CI remain unchanged.


## Unified sample-data management inventory — 4 December 2026

`CT15-SD05-MANAGEMENT-2026-12-04-r1` authorizes `sample-data/manage.py` as the
shared operator entrypoint, `profiles.json` for composition and baseline checksums,
and `ARCHITECTURE.md` for lifecycle/storage/research decisions. Under `tooling/`,
`dataset.py` owns pure admission/payload construction, `runtime.py` owns guarded
private lifecycle/API orchestration, `Credentials.java` reuses application BCrypt,
and `test_manage.py` owns focused profile and failure regressions. The original
`expanded-v1/provision.py` remains a compatibility entrypoint. All baseline seeds,
materials, expanded content definitions, SQL loader and scenario verifier stay at
their approved paths; no production or evaluation artifact is reorganized.


## PR #345 navigation addition — 5 December 2026

The Leader's explicit PR #345 instruction of 5 December 2026 authorizes the files
genuinely needed for system-wide navigation consistency. One file is added, in the
existing shared hooks directory: `frontend/src/shared/hooks/useNavigationHistory.tsx`,
the single in-memory owner of history-entry origins, presentation state and scroll
restoration ([CT16-NAVIGATION r1](decisions/frontend.md#pr-345-navigation--ct16-navigation-2026-12-05-r1)).
Its tests extend the existing `routes/index.test.tsx`, `presentation.test.tsx` and
`presentation.browser.cjs`. No directory, dependency, module or immutable reference
changes.


## PR #344 presentation additions — 6 December 2026

The Leader's explicit PR #344 delegation authorizes these necessary supporting
files within existing directories:

- `frontend/src/features/auth/components/PasswordField.tsx`: shared native-compatible
  password geometry and visibility control.
- `frontend/src/shared/components/codeHighlight.tsx`: local syntax job owner and safe AST adapter.
- `frontend/src/shared/components/codeHighlight.worker.ts`: same-origin grammar worker,
  added under the Leader's PR #344 independent-review/remediation delegation to
  keep adversarial tokenization off the UI thread.
- `frontend/public/code-highlighting-NOTICES.txt`: distributed highlighting dependency licenses.
- `frontend/src/shared/components/refinements.test.tsx`: focused component/security regressions.
- `frontend/src/shared/components/refinements.browser.cjs`: focused responsive,
  theme and production-consumer checks, selected through the existing browser harness.

[CT37 Markdown r2 and CT16 Guidance r1](decisions/frontend.md#pr-344-local-syntax-highlighting--ct37-markdown-2026-12-06-r2)
record the bounded contract/dependency choices. Existing architecture, directories,
feature ownership and immutable reference artifacts are unchanged.

## PR #360 transactional Auth email additions — 7 December 2026

The Leader's explicit PR #360 instruction authorizes the bounded additions in
[AUTH-EMAIL-2026-12-07-r1](decisions/authentication.md#transactional-authentication-email--7-december-2026):

- Auth `application/service/AuthEmailService.java`,
  `domain/repository/AuthEmailRepository.java` and
  `infrastructure/persistence/repository/JdbcAuthEmailRepository.java` own
  pre-account verification and durable email admission in the existing module.
- Flyway `V014__create_auth_email_state.sql` adds that technical state.
- Backend tests: `integration/AuthEmailIntegrationTest.java`,
  `integration/RegistrationMailbox.java` and `modules/auth/AuthEmailSettingsTest.java`.
- E2E: `fixtures/mailbox.ts` and `tests/auth-email.spec.ts` exercise actual proofs.
- Test-only `infrastructure/testing/auth-email/` contains `Dockerfile`, `sink.py`,
  `fixture.sh`, `proof.py` and `capacity.py`, shared by disposable infrastructure,
  E2E and sample-data lifecycles. It is not a deployed email service.

All production additions remain in existing modules/layers; no dependency,
architecture-level directory, CODEOWNERS rule or immutable reference changes.

## PR #359 registration presentation addition — 9 December 2026

The Leader’s explicit F01–F15 implementation/structural delegation authorizes
`frontend/src/features/auth/components/VerificationCodeField.tsx`: the Auth-owned
six-position presentation of one native verification input. It consumes existing
form/theme roles and introduces no dependency, shared authentication owner or
architecture-level directory. Supporting regressions extend the existing Auth,
Guidance, notification and browser harness files.

### PR #359 supplementary Course Mark assets — 9 December 2026

The Leader's explicit F16–F26 implementation/shared-component delegation
authorizes two assets alongside the existing CourseMark registry:

- `frontend/src/shared/components/course-logo-c.svg`: MIT-licensed Devicon
  community C artwork, with the full upstream notice in the file.
- `frontend/src/shared/components/course-logo-cpp.svg`: unchanged Standard C++
  Foundation artwork under its educational-use terms.

[DESIGN D25-5](../DESIGN.md#design-decisions-of-r25-9-december-2026) and the
registry own provenance, conservative resolution and optical sizing. No module,
dependency, API metadata or parallel structure is added; immutable originals
and other placement decisions remain unchanged.


## README showcase documentation additions — 12 December 2026

The Leader's explicit instruction “CodeMastery — Production-Grade README, Product
Showcase & Documentation Enhancement” authorizes the bounded documentation and
asset additions below, including this placement record and directly affected
provenance. They supplement the immutable tree without changing architecture,
requirements, production behavior, API contracts or security policy.

| Added path | Responsibility |
| --- | --- |
| `docs/credits.md` | Detailed license exclusions, academic context and retained AI/third-party disclosure moved from README, with task-specific attribution |
| `docs/assets/readme/README.md` | Screenshot source/capture provenance, scenario bindings, maintenance and verification limits |
| `docs/assets/readme/learner-home.webp`, `learner-home-dark.webp` | Light/Dark Learner Home on a production route with synthetic API-generated activity |
| `docs/assets/readme/mastery-map.webp` | Learner Mastery Map from real quiz outcomes |
| `docs/assets/readme/lesson-reader.webp` | Production Lesson reader with original CodeMastery learning content |
| `docs/assets/readme/instructor-skills.webp` | Instructor-owned course skill graph |
| `docs/assets/readme/admin-audit.webp` | Administrator audit events generated by the sample-data workflow |

`docs/assets/` and its `readme/` subtree are documentation-only additions; no
top-level directory, dependency, application file or immutable original changes.
The existing `/docs/decisions/` and `/docs/repository-structure.md` CODEOWNERS rules
retain their owners. New credits/assets are uncovered by the current exact-path
map; this record changes no ownership or protected review requirement. Scratch
captures, render previews, credentials and disposable custody remain untracked
outside the repository.
