package com.codemastery.integration.repository;

import com.codemastery.integration.AbstractIntegrationTest;
import com.codemastery.modules.assessment.application.service.QuizService;
import com.codemastery.modules.assessment.application.service.QuizService.PracticeQuizProfile;
import com.codemastery.modules.assessment.domain.model.Assignment;
import com.codemastery.modules.assessment.domain.model.Attempt;
import com.codemastery.modules.assessment.domain.model.DifficultyLevel;
import com.codemastery.modules.assessment.domain.model.Question;
import com.codemastery.modules.assessment.domain.model.Quiz;
import com.codemastery.modules.assessment.domain.repository.AssignmentRepository;
import com.codemastery.modules.assessment.domain.repository.AssignmentRepository.SubmissionCounts;
import com.codemastery.modules.assessment.domain.repository.AttemptRepository;
import com.codemastery.modules.assessment.domain.repository.QuestionRepository;
import com.codemastery.modules.assessment.domain.repository.QuizRepository;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.AssignmentEntity;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.AttemptAnswerEntity;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.AttemptEntity;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.QuestionEntity;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.QuizEntity;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.QuizQuestionEntity;
import com.codemastery.modules.assessment.infrastructure.persistence.entity.SubmissionEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Transactional
class AssessmentPersistenceIntegrationTest extends AbstractIntegrationTest {

    private static final String JWT_SECRET = ephemeralJwtSecret();
    private static final Instant START = Instant.parse("2026-11-11T03:00:00.123456Z");
    private static final ThreadLocal<List<String>> STATEMENTS = new ThreadLocal<>();

    @DynamicPropertySource
    static void registerTestProperties(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> JWT_SECRET);
        registry.add("spring.jpa.properties.hibernate.session_factory.statement_inspector",
                () -> RecordingStatementInspector.class.getName());
    }

    public static class RecordingStatementInspector implements StatementInspector {
        @Override
        public String inspect(String sql) {
            List<String> recorded = STATEMENTS.get();
            if (recorded != null) {
                recorded.add(sql);
            }
            return sql;
        }
    }

    @AfterEach
    void clearRecordedStatements() {
        STATEMENTS.remove();
    }

    private static String ephemeralJwtSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private QuestionRepository questionRepository;

    @Autowired
    private QuizRepository quizRepository;

    @Autowired
    private AttemptRepository attemptRepository;

    @Autowired
    private AssignmentRepository assignmentRepository;

    @Autowired
    private QuizService quizService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @ParameterizedTest
    @EnumSource(DifficultyLevel.class)
    void questionArraysAndCodesRoundTripForEveryApprovedKindAndDifficulty(DifficultyLevel difficulty) {
        UUID courseId = course();
        UUID skillId = UUID.randomUUID();
        jdbc.update("INSERT INTO skills (id, course_id, name, description) VALUES (?, ?, ?, NULL)",
                skillId, courseId, "Fixture skill");

        for (String kind : List.of("single_choice", "multiple_choice", "true_false")) {
            String[] options = kind.equals("true_false") ? new String[]{"True", "False"}
                    : new String[]{"comma, quote \" and slash \\", "Unicode: λ", "x".repeat(300)};
            Boolean[] key = kind.equals("true_false") ? new Boolean[]{false, true}
                    : new Boolean[]{true, kind.equals("multiple_choice"), false};
            UUID id = UUID.randomUUID();
            entityManager.persist(new QuestionEntity(id, skillId, "Predict the output: " + "p".repeat(300),
                    kind, difficulty.getCode(), options, key));
            entityManager.flush();
            entityManager.clear();

            QuestionEntity reloaded = entityManager.find(QuestionEntity.class, id);
            assertAll(
                    () -> assertEquals(skillId, reloaded.getSkillId()),
                    () -> assertEquals(kind, reloaded.getKind()),
                    () -> assertEquals(difficulty.getCode(), reloaded.getDifficulty()),
                    () -> assertEquals("Predict the output: " + "p".repeat(300), reloaded.getPrompt()),
                    () -> assertArrayEquals(options, reloaded.getOptions()),
                    () -> assertArrayEquals(key, reloaded.getCorrectOptions()),
                    () -> assertEquals("text[]/boolean[]", jdbc.queryForObject(
                            "SELECT pg_typeof(options)::text || '/' || pg_typeof(correct_options)::text "
                                    + "FROM questions WHERE id = ?", String.class, id)),
                    () -> assertEquals(1, jdbc.queryForObject(
                            "SELECT array_lower(options, 1) FROM questions WHERE id = ?", Integer.class, id)));
        }
    }

    @Test
    void quizAssociationAttemptAndAnswerMappingsPreserveReferencesOrderMasksAndTerminalFields() {
        UUID courseId = course();
        UUID learnerId = user("learner");
        UUID skillId = UUID.randomUUID();
        jdbc.update("INSERT INTO skills (id, course_id, name) VALUES (?, ?, ?)", skillId, courseId, "Fixture skill");
        UUID questionId = UUID.randomUUID();
        entityManager.persist(new QuestionEntity(questionId, skillId, "Choose one", "single_choice", "easy",
                new String[]{"A", "B"}, new Boolean[]{true, false}));
        UUID quizId = UUID.randomUUID();
        QuizEntity quiz = new QuizEntity(quizId, UUID.randomUUID(), "Fixture quiz", "practice", 60, "hidden");
        quiz.setCourseId(courseId);
        entityManager.persist(quiz);
        UUID membershipId = UUID.randomUUID();
        entityManager.persist(new QuizQuestionEntity(membershipId, quizId, questionId, 2));
        UUID attemptId = UUID.randomUUID();
        entityManager.persist(new AttemptEntity(attemptId, quizId, learnerId, 1, START, START.plusSeconds(60), null, null));
        UUID answerId = UUID.randomUUID();
        entityManager.persist(new AttemptAnswerEntity(answerId, attemptId, questionId, 2, new Boolean[]{false, false}, null));
        entityManager.flush();
        entityManager.clear();

        QuizEntity storedQuiz = entityManager.find(QuizEntity.class, quizId);
        QuizQuestionEntity membership = entityManager.find(QuizQuestionEntity.class, membershipId);
        AttemptEntity attempt = entityManager.find(AttemptEntity.class, attemptId);
        AttemptAnswerEntity answer = entityManager.find(AttemptAnswerEntity.class, answerId);
        assertAll(
                () -> assertEquals(courseId, storedQuiz.getCourseId()),
                () -> assertEquals("practice", storedQuiz.getKind()),
                () -> assertEquals(60, storedQuiz.getTimeLimitSeconds()),
                () -> assertEquals("hidden", storedQuiz.getPublicationStatus()),
                () -> assertEquals(quizId, membership.getQuizId()),
                () -> assertEquals(questionId, membership.getQuestionId()),
                () -> assertEquals(2, membership.getPosition()),
                () -> assertEquals(learnerId, attempt.getUserId()),
                () -> assertEquals(quizId, attempt.getQuizId()),
                () -> assertEquals(1, attempt.getAttemptNumber()),
                () -> assertEquals(START, attempt.getStartedAt()),
                () -> assertEquals(START.plusSeconds(60), attempt.getExpiresAt()),
                () -> assertNull(attempt.getSubmittedAt()),
                () -> assertNull(attempt.getScorePercentage()),
                () -> assertEquals(attemptId, answer.getAttemptId()),
                () -> assertEquals(questionId, answer.getQuestionId()),
                () -> assertEquals(2, answer.getPosition()),
                () -> assertArrayEquals(new Boolean[]{false, false}, answer.getSelectedOptions()),
                () -> assertNull(answer.getIsCorrect()));

        // Persistence fixtures only: no scoring, timing or lifecycle service is implemented here.
        answer.setSelectedOptions(new Boolean[]{true, false});
        answer.setIsCorrect(true);
        attempt.setSubmittedAt(START.plusSeconds(30));
        attempt.setScorePercentage(new BigDecimal("100.00"));
        entityManager.flush();
        entityManager.clear();
        assertAll(
                () -> assertArrayEquals(new Boolean[]{true, false}, entityManager.find(AttemptAnswerEntity.class, answerId).getSelectedOptions()),
                () -> assertEquals(Boolean.TRUE, entityManager.find(AttemptAnswerEntity.class, answerId).getIsCorrect()),
                () -> assertEquals(new BigDecimal("100.00"), entityManager.find(AttemptEntity.class, attemptId).getScorePercentage()),
                () -> assertEquals(START.plusSeconds(30), entityManager.find(AttemptEntity.class, attemptId).getSubmittedAt()),
                () -> assertEquals("boolean[]", jdbc.queryForObject(
                        "SELECT pg_typeof(selected_options)::text FROM attempt_answers WHERE id = ?", String.class, answerId)));
    }

    @Test
    void courseOnlyAssignmentAndSubmissionRoundTripNullableAndGradedRepresentations() {
        UUID courseId = course();
        UUID learnerId = user("learner");
        UUID assignmentId = UUID.randomUUID();
        entityManager.persist(new AssignmentEntity(assignmentId, courseId, null, "Fixture assignment",
                "Instructions " + "i".repeat(300), START.plusSeconds(3600), "published"));
        UUID submissionId = UUID.randomUUID();
        entityManager.persist(new SubmissionEntity(submissionId, assignmentId, learnerId, "fixture/submission",
                "answer.txt", START, null, null, null));
        entityManager.flush();
        entityManager.clear();

        AssignmentEntity assignment = entityManager.find(AssignmentEntity.class, assignmentId);
        SubmissionEntity submission = entityManager.find(SubmissionEntity.class, submissionId);
        assertAll(
                () -> assertEquals(courseId, assignment.getCourseId()),
                () -> assertNull(assignment.getLessonId()),
                () -> assertEquals("Fixture assignment", assignment.getTitle()),
                () -> assertEquals("Instructions " + "i".repeat(300), assignment.getInstructions()),
                () -> assertEquals(START.plusSeconds(3600), assignment.getDeadlineAt()),
                () -> assertEquals("published", assignment.getPublicationStatus()),
                () -> assertEquals(assignmentId, submission.getAssignmentId()),
                () -> assertEquals(learnerId, submission.getUserId()),
                () -> assertEquals("fixture/submission", submission.getObjectKey()),
                () -> assertEquals("answer.txt", submission.getOriginalFilename()),
                () -> assertEquals(START, submission.getSubmittedAt()),
                () -> assertNull(submission.getGradePercentage()),
                () -> assertNull(submission.getFeedback()),
                () -> assertNull(submission.getGradedAt()));

        submission.setGradePercentage(new BigDecimal("87.65"));
        submission.setFeedback("Feedback " + "f".repeat(300));
        submission.setGradedAt(START.plusSeconds(120));
        entityManager.flush();
        entityManager.clear();
        SubmissionEntity graded = entityManager.find(SubmissionEntity.class, submissionId);
        assertAll(
                () -> assertEquals(new BigDecimal("87.65"), graded.getGradePercentage()),
                () -> assertEquals("Feedback " + "f".repeat(300), graded.getFeedback()),
                () -> assertEquals(START.plusSeconds(120), graded.getGradedAt()));
    }

    // ---- AS05.repo adapters (ADR007 §7): scoped pages, references, writes and lifecycle row locks ----

    @Test
    void questionAdapterScopesPagesInPostgresUuidOrderAndCountsBeforePaging() {
        UUID courseId = course();
        UUID skillA = skill(courseId);
        UUID skillB = skill(courseId);
        UUID foreignSkill = skill(course());
        // Java's signed UUID order puts 80…/ff… before 00…/7f…; PostgreSQL orders like canonical text.
        UUID q00 = prefixed("00"), q7f = prefixed("7f"), q80 = prefixed("80"), qff = prefixed("ff");
        questionRepository.save(question(q80, skillA));
        questionRepository.save(question(qff, skillB));
        questionRepository.save(question(q00, skillB));
        questionRepository.save(question(q7f, skillA));
        UUID foreign = UUID.randomUUID();
        questionRepository.save(question(foreign, foreignSkill));
        entityManager.flush();
        entityManager.clear();

        List<UUID> scope = List.of(skillA, skillB);
        assertAll(
                () -> assertEquals(4, questionRepository.countInSkills(scope)),
                () -> assertEquals(List.of(q00, q7f, q80), ids(questionRepository.findPageInSkills(scope, 0, 3))),
                () -> assertEquals(List.of(qff), ids(questionRepository.findPageInSkills(scope, 1, 3))),
                () -> assertEquals(List.of(), ids(questionRepository.findPageInSkills(scope, 2, 3))),
                () -> assertEquals(List.of(q80), ids(questionRepository.findPageInSkills(List.of(skillA), 1, 1))),
                () -> assertTrue(questionRepository.findInSkills(q7f, scope).isPresent()),
                () -> assertTrue(questionRepository.findInSkills(foreign, scope).isEmpty()),
                () -> assertTrue(questionRepository.findInSkillsForUpdate(foreign, scope).isEmpty()),
                () -> assertEquals(0, questionRepository.countInSkills(List.of())),
                () -> assertEquals(List.of(), questionRepository.findPageInSkills(List.of(), 0, 20)),
                () -> assertTrue(questionRepository.findInSkills(q7f, List.of()).isEmpty()),
                () -> assertTrue(questionRepository.findInSkillsForUpdate(q7f, List.of()).isEmpty()));
    }

    @Test
    void questionAdapterReplacesDeletesAndReportsQuizAndAttemptReferencesSeparately() {
        UUID courseId = course();
        UUID skillA = skill(courseId);
        UUID skillB = skill(courseId);
        UUID unused = UUID.randomUUID(), quizLinked = UUID.randomUUID(), answered = UUID.randomUUID();
        for (UUID id : List.of(unused, quizLinked, answered)) {
            questionRepository.save(question(id, skillA));
        }
        entityManager.flush();
        UUID quizId = quiz(courseId);
        jdbc.update("INSERT INTO quiz_questions (id, quiz_id, question_id, position) VALUES (?, ?, ?, 1)",
                UUID.randomUUID(), quizId, quizLinked);
        UUID attemptId = attempt(quizId, user("learner"));
        jdbc.update("INSERT INTO attempt_answers (id, attempt_id, question_id, position, selected_options) "
                + "VALUES (?, ?, ?, 1, ARRAY[false, false])", UUID.randomUUID(), attemptId, answered);
        entityManager.flush();
        entityManager.clear();

        assertAll(
                () -> assertFalse(questionRepository.isReferencedByQuizQuestion(unused)),
                () -> assertFalse(questionRepository.isReferencedByAttemptAnswer(unused)),
                () -> assertTrue(questionRepository.isReferencedByQuizQuestion(quizLinked)),
                () -> assertFalse(questionRepository.isReferencedByAttemptAnswer(quizLinked)),
                () -> assertFalse(questionRepository.isReferencedByQuizQuestion(answered)),
                () -> assertTrue(questionRepository.isReferencedByAttemptAnswer(answered)));

        Question locked = questionRepository.findInSkillsForUpdate(quizLinked, List.of(skillA, skillB)).orElseThrow();
        questionRepository.save(new Question(locked.id(), skillB, "Replaced prompt", "true_false", "hard",
                new String[]{"True", "False"}, new Boolean[]{false, true}));
        entityManager.flush();
        entityManager.clear();
        Question replaced = questionRepository.findInSkills(quizLinked, List.of(skillB)).orElseThrow();
        assertAll(
                () -> assertEquals(skillB, replaced.skill_id()),
                () -> assertEquals("Replaced prompt", replaced.prompt()),
                () -> assertEquals("true_false", replaced.kind()),
                () -> assertEquals("hard", replaced.difficulty()),
                () -> assertArrayEquals(new String[]{"True", "False"}, replaced.options()),
                () -> assertArrayEquals(new Boolean[]{false, true}, replaced.correct_options()),
                () -> assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM quiz_questions WHERE question_id = ?",
                        Integer.class, quizLinked)));

        questionRepository.delete(unused);
        entityManager.flush();
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM questions WHERE id = ?", Integer.class, unused));
        assertTrue(questionRepository.findInSkills(unused, List.of(skillA)).isEmpty());
    }

    @Test
    void quizAndAttemptAdaptersRoundTripV004RowsWithoutSwappingReferences() {
        UUID courseId = course();
        UUID learnerId = user("learner");
        UUID quizId = UUID.randomUUID();
        quizRepository.save(new Quiz(quizId, courseId, "Adapter quiz", "test", 900, "hidden"));
        UUID attemptId = UUID.randomUUID();
        attemptRepository.save(new Attempt(attemptId, learnerId, quizId, 1, START, START.plusSeconds(900), null, null));
        entityManager.flush();
        entityManager.clear();

        Quiz quiz = quizRepository.findById(quizId).orElseThrow();
        Attempt attempt = attemptRepository.findById(attemptId).orElseThrow();
        assertAll(
                () -> assertEquals(new Quiz(quizId, courseId, "Adapter quiz", "test", 900, "hidden"), quiz),
                () -> assertEquals(learnerId, attempt.user_id()),
                () -> assertEquals(quizId, attempt.quiz_id()),
                () -> assertEquals(learnerId, jdbc.queryForObject("SELECT user_id FROM attempts WHERE id = ?",
                        UUID.class, attemptId)),
                () -> assertEquals(1, attempt.attempt_number()),
                () -> assertEquals(START.plusSeconds(900), attempt.expires_at()),
                () -> assertNull(attempt.submitted_at()),
                () -> assertTrue(quizRepository.findById(UUID.randomUUID()).isEmpty()),
                () -> assertTrue(attemptRepository.findById(UUID.randomUUID()).isEmpty()));
    }

    /** Committed rows and two connections: the lifecycle lock must conflict with new FK references. */
    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void lifecycleRowLockBlocksNewQuizAndAttemptReferencesUntilItsTransactionEnds() throws Exception {
        UUID instructor = user("instructor");
        UUID learner = user("learner");
        UUID courseId = UUID.randomUUID();
        jdbc.update("INSERT INTO courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                + "VALUES (?, ?, 'Lock fixture', 'AS05 lock fixture', 'published', false)", courseId, instructor);
        UUID skillId = skill(courseId);
        UUID questionId = UUID.randomUUID();
        jdbc.update("INSERT INTO questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                + "VALUES (?, ?, 'Lock me', 'single_choice', 'easy', ARRAY['A','B'], ARRAY[true,false])", questionId, skillId);
        UUID quizId = quiz(courseId);
        UUID attemptId = attempt(quizId, learner);
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        ExecutorService other = Executors.newSingleThreadExecutor();
        try {
            tx.executeWithoutResult(status -> {
                assertTrue(questionRepository.findInSkillsForUpdate(questionId, List.of(skillId)).isPresent());
                assertEquals("55P03", referenceFailure(other, tx, "INSERT INTO attempt_answers (id, attempt_id, question_id, "
                        + "position, selected_options) VALUES (?, '" + attemptId + "', '" + questionId + "', 1, ARRAY[false,false])"));
                assertEquals("55P03", referenceFailure(other, tx, "INSERT INTO quiz_questions (id, quiz_id, question_id, position) "
                        + "VALUES (?, '" + quizId + "', '" + questionId + "', 1)"));
            });
            // After the lock holder commits, the same references are accepted.
            assertNull(referenceFailure(other, tx, "INSERT INTO attempt_answers (id, attempt_id, question_id, "
                    + "position, selected_options) VALUES (?, '" + attemptId + "', '" + questionId + "', 1, ARRAY[false,false])"));
            assertNull(referenceFailure(other, tx, "INSERT INTO quiz_questions (id, quiz_id, question_id, position) "
                    + "VALUES (?, '" + quizId + "', '" + questionId + "', 1)"));

            // Why the adapter uses native FOR UPDATE: FOR NO KEY UPDATE (Hibernate's PESSIMISTIC_WRITE on
            // PostgreSQL) does not conflict with the key-share lock of a new reference.
            UUID second = UUID.randomUUID();
            jdbc.update("INSERT INTO questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                    + "VALUES (?, ?, 'Weak lock', 'single_choice', 'easy', ARRAY['A','B'], ARRAY[true,false])", second, skillId);
            tx.executeWithoutResult(status -> {
                jdbc.queryForList("SELECT id FROM questions WHERE id = ? FOR NO KEY UPDATE", UUID.class, second);
                assertNull(referenceFailure(other, tx, "INSERT INTO quiz_questions (id, quiz_id, question_id, position) "
                        + "VALUES (?, '" + quizId + "', '" + second + "', 2)"));
            });
        } finally {
            shutdownWorkers(other);
            jdbc.update("DELETE FROM attempt_answers WHERE attempt_id = ?", attemptId);
            jdbc.update("DELETE FROM attempts WHERE id = ?", attemptId);
            jdbc.update("DELETE FROM quiz_questions WHERE quiz_id = ?", quizId);
            jdbc.update("DELETE FROM quizzes WHERE id = ?", quizId);
            jdbc.update("DELETE FROM questions WHERE skill_id = ?", skillId);
            jdbc.update("DELETE FROM skills WHERE id = ?", skillId);
            jdbc.update("DELETE FROM courses WHERE id = ?", courseId);
            jdbc.update("DELETE FROM users WHERE id IN (?, ?)", instructor, learner);
        }
    }

    /** Runs one reference insert on another connection with a short lock timeout; returns its SQLSTATE. */
    private String referenceFailure(ExecutorService other, TransactionTemplate tx, String insert) {
        try {
            return other.submit(() -> {
                try {
                    tx.executeWithoutResult(status -> {
                        jdbc.execute("SET LOCAL lock_timeout = '300ms'");
                        jdbc.update(insert, UUID.randomUUID());
                    });
                    return (String) null;
                } catch (RuntimeException failure) {
                    for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
                        if (cause instanceof SQLException sql) {
                            return sql.getSQLState();
                        }
                    }
                    throw failure;
                }
            }).get(10, TimeUnit.SECONDS);
        } catch (Exception unexpected) {
            throw new IllegalStateException(unexpected);
        }
    }

    // ---- AS07 CT23-PRACTICE-PROFILES-2026-11-15-r1 (ADR013 §19.3, B8-P03/B8-P08/B8-P09) ----

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void practiceQuizProfilesFilterWholeMembershipKindPublicationAndCourseInOneMinimalQuery() {
        UUID instructor = user("instructor");
        UUID courseId = insertCourse(instructor, "AS07 Course");
        UUID foreignCourseId = insertCourse(instructor, "AS07 Foreign Course");

        UUID skillA = skill(courseId);
        UUID skillB = skill(courseId);
        UUID extraUnusedSkill = skill(courseId);
        UUID disallowedSkill = skill(courseId);
        UUID foreignSkill = skill(foreignCourseId);

        UUID qEasyA1 = insertQuestion(skillA, "easy");
        UUID qEasyA2 = insertQuestion(skillA, "easy");
        UUID qMediumA = insertQuestion(skillA, "medium");
        UUID qHardA = insertQuestion(skillA, "hard");
        UUID qMediumB = insertQuestion(skillB, "medium");
        UUID qHardB = insertQuestion(skillB, "hard");
        UUID qDisallowedHard = insertQuestion(disallowedSkill, "hard");
        UUID qForeignEasy = insertQuestion(foreignSkill, "easy");

        // Qualifying quizzes: uniform, mixed, subset of M(L), case-sensitive UTF-16 title order and UUID tie-breaks.
        UUID tie00 = insertQuiz(prefixed("00"), courseId, "Loops Tie", "practice", "published");
        UUID tie7f = insertQuiz(prefixed("7f"), courseId, "Loops Tie", "practice", "published");
        UUID tie80 = insertQuiz(prefixed("80"), courseId, "Loops Tie", "practice", "published");
        UUID tieff = insertQuiz(prefixed("ff"), courseId, "Loops Tie", "practice", "published");
        UUID zebraQuiz = insertQuiz(UUID.randomUUID(), courseId, "Zebra Practice", "practice", "published");
        UUID alphaQuiz = insertQuiz(UUID.randomUUID(), courseId, "alpha Practice", "practice", "published");

        insertMembership(tie00, List.of(qEasyA1, qEasyA2));
        insertMembership(tie7f, List.of(qMediumB));
        insertMembership(tie80, List.of(qHardA));
        insertMembership(tieff, List.of(qEasyA1, qHardB));
        insertMembership(zebraQuiz, List.of(qEasyA1, qMediumA, qHardB));
        insertMembership(alphaQuiz, List.of(qMediumA));

        // Excluded quizzes: hidden, test, diagnostic, empty (vacuous-truth guard), mixed allowed+disallowed skill, wrong Course.
        UUID hiddenPractice = insertQuiz(UUID.randomUUID(), courseId, "Hidden Practice", "practice", "hidden");
        UUID publishedTest = insertQuiz(UUID.randomUUID(), courseId, "Published Test", "test", "published");
        UUID publishedDiagnostic = insertQuiz(UUID.randomUUID(), courseId, "Published Diagnostic", "diagnostic", "published");
        UUID emptyPublishedPractice = insertQuiz(UUID.randomUUID(), courseId, "Empty Practice", "practice", "published");
        UUID partialSkillPractice = insertQuiz(UUID.randomUUID(), courseId, "Partial Skill Practice", "practice", "published");
        UUID foreignCoursePractice = insertQuiz(UUID.randomUUID(), foreignCourseId, "Foreign Practice", "practice", "published");

        insertMembership(hiddenPractice, List.of(qEasyA1));
        insertMembership(publishedTest, List.of(qEasyA1));
        insertMembership(publishedDiagnostic, List.of(qEasyA1));
        insertMembership(partialSkillPractice, List.of(qEasyA1, qDisallowedHard));
        insertMembership(foreignCoursePractice, List.of(qForeignEasy));

        List<UUID> allQuizzes = List.of(
                tie00, tie7f, tie80, tieff, zebraQuiz, alphaQuiz,
                hiddenPractice, publishedTest, publishedDiagnostic,
                emptyPublishedPractice, partialSkillPractice, foreignCoursePractice);
        List<UUID> allQuestions = List.of(
                qEasyA1, qEasyA2, qMediumA, qHardA, qMediumB, qHardB, qDisallowedHard, qForeignEasy);
        List<UUID> allSkills = List.of(skillA, skillB, extraUnusedSkill, disallowedSkill, foreignSkill);

        try {
            TransactionTemplate readTx = repeatableReadOnlyTx();

            // Even when foreignSkill is passed in skillIds, foreignCoursePractice is excluded by course_id.
            Set<UUID> fullAllowedSet = Set.of(skillA, skillB, extraUnusedSkill, foreignSkill);
            List<String> recordedSql = new ArrayList<>();
            List<PracticeQuizProfile> profiles = readTx.execute(status -> {
                assertEquals("repeatable read/on", jdbc.queryForObject(
                        "SELECT current_setting('transaction_isolation') || '/' || current_setting('transaction_read_only')",
                        String.class));
                STATEMENTS.set(recordedSql);
                try {
                    List<PracticeQuizProfile> result = quizService.readPracticeQuizProfiles(courseId, fullAllowedSet);
                    assertNull(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()::text", String.class),
                            "readPracticeQuizProfiles must not write or assign a transaction xid");
                    return result;
                } finally {
                    STATEMENTS.remove();
                }
            });

            assertEquals(1, recordedSql.size(), () -> "Expected exactly 1 SQL query, got: " + recordedSql);
            String sql = recordedSql.getFirst().toLowerCase(Locale.ROOT);
            assertAll(
                    () -> assertFalse(sql.contains("prompt"), "SQL must not select question prompts"),
                    () -> assertFalse(sql.contains("correct_options"), "SQL must not select answer keys"),
                    () -> assertFalse(sql.contains("options"), "SQL must not select question options"),
                    () -> assertFalse(sql.contains("attempts"), "SQL must not touch attempts"),
                    () -> assertFalse(sql.contains("attempt_answers"), "SQL must not touch attempt_answers"));

            assertEquals(List.of(
                    new PracticeQuizProfile(tie00, "Loops Tie", Set.of(DifficultyLevel.EASY)),
                    new PracticeQuizProfile(tie7f, "Loops Tie", Set.of(DifficultyLevel.MEDIUM)),
                    new PracticeQuizProfile(tie80, "Loops Tie", Set.of(DifficultyLevel.HARD)),
                    new PracticeQuizProfile(tieff, "Loops Tie", Set.of(DifficultyLevel.EASY, DifficultyLevel.HARD)),
                    new PracticeQuizProfile(zebraQuiz, "Zebra Practice",
                            Set.of(DifficultyLevel.EASY, DifficultyLevel.MEDIUM, DifficultyLevel.HARD)),
                    new PracticeQuizProfile(alphaQuiz, "alpha Practice", Set.of(DifficultyLevel.MEDIUM))
            ), profiles);

            // Narrowing skillIds to only skillA excludes quizzes that also contain skillB questions.
            List<PracticeQuizProfile> skillAOnly = readTx.execute(
                    status -> quizService.readPracticeQuizProfiles(courseId, Set.of(skillA)));
            assertEquals(List.of(
                    new PracticeQuizProfile(tie00, "Loops Tie", Set.of(DifficultyLevel.EASY)),
                    new PracticeQuizProfile(tie80, "Loops Tie", Set.of(DifficultyLevel.HARD)),
                    new PracticeQuizProfile(alphaQuiz, "alpha Practice", Set.of(DifficultyLevel.MEDIUM))
            ), skillAOnly);

            // Empty skillIds executes zero SQL queries and returns an empty list.
            List<String> emptyCallSql = new ArrayList<>();
            List<PracticeQuizProfile> emptyProfiles = readTx.execute(status -> {
                STATEMENTS.set(emptyCallSql);
                try {
                    return quizService.readPracticeQuizProfiles(courseId, Set.of());
                } finally {
                    STATEMENTS.remove();
                }
            });
            assertTrue(emptyProfiles.isEmpty());
            assertEquals(List.of(), emptyCallSql);
        } finally {
            cleanupPracticeFixtures(allQuizzes, allQuestions, allSkills, List.of(courseId, foreignCourseId), instructor);
        }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void practiceQuizProfilesExecuteUnderColumnMinimalPrivilegesWithoutAnswerOrAttemptAccess() {
        UUID instructor = user("instructor");
        UUID courseId = insertCourse(instructor, "AS07 Minimal Privilege Course");
        UUID skillA = skill(courseId);
        UUID qEasy = insertQuestion(skillA, "easy");
        UUID qHard = insertQuestion(skillA, "hard");
        UUID quizId = insertQuiz(UUID.randomUUID(), courseId, "Minimal Privilege Practice", "practice", "published");
        insertMembership(quizId, List.of(qEasy, qHard));

        String role = "as07_min_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE ROLE " + role + " NOLOGIN");
        jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
        jdbc.execute("GRANT SELECT (id, course_id, title, kind, publication_status) ON public.quizzes TO " + role);
        jdbc.execute("GRANT SELECT (quiz_id, question_id) ON public.quiz_questions TO " + role);
        jdbc.execute("GRANT SELECT (id, skill_id, difficulty) ON public.questions TO " + role);

        try {
            // Confirm the restricted role is genuinely denied prompt, options, answer-key and attempt reads (42501).
            TransactionTemplate verifyDenialTx = new TransactionTemplate(transactionManager);
            for (String deniedSql : List.of(
                    "SELECT prompt FROM public.questions",
                    "SELECT options FROM public.questions",
                    "SELECT correct_options FROM public.questions",
                    "SELECT id FROM public.attempts",
                    "SELECT id FROM public.attempt_answers")) {
                assertEquals("42501", sqlStateOf(verifyDenialTx, role, deniedSql), deniedSql);
            }

            // Under the exact same column-minimal role, readPracticeQuizProfiles succeeds cleanly.
            List<PracticeQuizProfile> profiles = repeatableReadOnlyTx().execute(status -> {
                jdbc.execute("SET LOCAL ROLE " + role);
                assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
                return quizService.readPracticeQuizProfiles(courseId, Set.of(skillA));
            });

            assertEquals(List.of(new PracticeQuizProfile(
                    quizId, "Minimal Privilege Practice", Set.of(DifficultyLevel.EASY, DifficultyLevel.HARD))),
                    profiles);
        } finally {
            jdbc.execute("DROP OWNED BY " + role);
            jdbc.execute("DROP ROLE " + role);
            cleanupPracticeFixtures(
                    List.of(quizId), List.of(qEasy, qHard), List.of(skillA), List.of(courseId), instructor);
        }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void practiceQuizProfilesRequireAndJoinCallersReadOnlyRepeatableReadSnapshot() throws Exception {
        UUID instructor = user("instructor");
        UUID courseId = insertCourse(instructor, "AS07 Snapshot Course");
        UUID skillA = skill(courseId);
        UUID disallowedSkill = skill(courseId);
        UUID qEasy = insertQuestion(skillA, "easy");
        UUID qMedium = insertQuestion(skillA, "medium");
        UUID qDisallowed = insertQuestion(disallowedSkill, "hard");

        UUID quizToHide = insertQuiz(UUID.randomUUID(), courseId, "A Will Hide", "practice", "published");
        UUID quizToContaminate = insertQuiz(UUID.randomUUID(), courseId, "B Will Gain Foreign Skill", "practice", "published");
        UUID quizToPublish = insertQuiz(UUID.randomUUID(), courseId, "C Will Publish", "practice", "hidden");
        insertMembership(quizToHide, List.of(qEasy));
        insertMembership(quizToContaminate, List.of(qMedium));
        insertMembership(quizToPublish, List.of(qEasy));

        ExecutorService writer = Executors.newSingleThreadExecutor();
        try {
            // Mandatory caller-owned read-only REPEATABLE READ transaction enforcement through Spring proxy.
            assertThrows(IllegalTransactionStateException.class,
                    () -> quizService.readPracticeQuizProfiles(courseId, Set.of(skillA)));
            assertThrows(IllegalTransactionStateException.class,
                    () -> quizService.readPracticeQuizProfiles(courseId, Set.of()));

            TransactionTemplate readCommittedReadOnly = new TransactionTemplate(transactionManager);
            readCommittedReadOnly.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
            readCommittedReadOnly.setReadOnly(true);
            assertThrows(IllegalStateException.class,
                    () -> readCommittedReadOnly.execute(
                            s -> quizService.readPracticeQuizProfiles(courseId, Set.of(skillA))));

            TransactionTemplate repeatableReadWrite = new TransactionTemplate(transactionManager);
            repeatableReadWrite.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            repeatableReadWrite.setReadOnly(false);
            assertThrows(IllegalStateException.class,
                    () -> repeatableReadWrite.execute(
                            s -> quizService.readPracticeQuizProfiles(courseId, Set.of(skillA))));

            // Repository adapter direct defensive checks (@Repository translates IllegalArgumentException).
            assertThrows(NullPointerException.class,
                    () -> quizRepository.findPublishedPracticeQuizDifficultyRows(null, Set.of(skillA)));
            assertThrows(NullPointerException.class,
                    () -> quizRepository.findPublishedPracticeQuizDifficultyRows(courseId, null));
            var badArg = assertThrows(org.springframework.dao.InvalidDataAccessApiUsageException.class,
                    () -> quizRepository.findPublishedPracticeQuizDifficultyRows(
                            courseId, Collections.singletonList(null)));
            assertEquals(IllegalArgumentException.class, badArg.getCause().getClass());
            assertEquals(List.of(), quizRepository.findPublishedPracticeQuizDifficultyRows(courseId, Set.of()));

            // Snapshot isolation: concurrent commits after the caller's snapshot started remain invisible.
            TransactionTemplate callerSnapshot = repeatableReadOnlyTx();
            callerSnapshot.executeWithoutResult(status -> {
                List<PracticeQuizProfile> before = quizService.readPracticeQuizProfiles(courseId, Set.of(skillA));
                assertEquals(List.of(
                        new PracticeQuizProfile(quizToHide, "A Will Hide", Set.of(DifficultyLevel.EASY)),
                        new PracticeQuizProfile(quizToContaminate, "B Will Gain Foreign Skill",
                                Set.of(DifficultyLevel.MEDIUM))
                ), before);

                try {
                    writer.submit(() -> {
                        jdbc.update("UPDATE quizzes SET publication_status = 'hidden' WHERE id = ?", quizToHide);
                        jdbc.update("UPDATE quizzes SET publication_status = 'published' WHERE id = ?", quizToPublish);
                        jdbc.update("INSERT INTO quiz_questions (id, quiz_id, question_id, position) VALUES (?, ?, ?, 2)",
                                UUID.randomUUID(), quizToContaminate, qDisallowed);
                    }).get(10, TimeUnit.SECONDS);
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }

                List<PracticeQuizProfile> sameSnapshot = quizService.readPracticeQuizProfiles(courseId, Set.of(skillA));
                assertEquals(before, sameSnapshot,
                        "readPracticeQuizProfiles must join the caller's REPEATABLE READ snapshot");
            });

            // A subsequent snapshot observes all three committed mutations.
            List<PracticeQuizProfile> nextSnapshot = callerSnapshot.execute(
                    status -> quizService.readPracticeQuizProfiles(courseId, Set.of(skillA)));
            assertEquals(List.of(
                    new PracticeQuizProfile(quizToPublish, "C Will Publish", Set.of(DifficultyLevel.EASY))
            ), nextSnapshot);
        } finally {
            shutdownWorkers(writer);
            cleanupPracticeFixtures(
                    List.of(quizToHide, quizToContaminate, quizToPublish),
                    List.of(qEasy, qMedium, qDisallowed),
                    List.of(skillA, disallowedSkill),
                    List.of(courseId),
                    instructor);
        }
    }

    /** D2: compare SQL instants independently, not just symmetric application conversions. */
    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {
            "0000-01-01T00:00:00Z", "0000-02-29T12:34:56.123456Z", "0001-01-01T00:00:00Z",
            "1500-02-28T23:59:59.999999Z", "1500-03-01T00:00:00Z", "1500-03-10T00:00:00Z",
            "1500-03-11T00:00:00.000001Z", "1582-10-04T23:59:59.999999Z",
            "1582-10-05T00:00:00Z", "1582-10-14T23:59:59.999999Z", "1582-10-15T00:00:00.000001Z",
            "1600-02-29T12:00:00Z", "1700-03-01T00:00:00Z", "2026-12-01T10:00:00.123456Z",
            "9999-12-31T23:59:59.999999Z"
    })
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void assignmentDeadlineBoundariesRoundTripThroughPostgresqlAtMicrosecondPrecision(String input) {
        UUID instructor = user("instructor");
        UUID courseId = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        Instant deadline = Instant.parse(input);
        jdbc.update("INSERT INTO courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                + "VALUES (?, ?, 'D2 course', 'D2 fixture', 'hidden', false)", courseId, instructor);
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        try {
            tx.executeWithoutResult(status -> assignmentRepository.insert(
                    new Assignment(id, courseId, null, "Inserted", "I", deadline, "hidden")));
            assertAssignmentSqlEpoch(id, deadline);
            tx.executeWithoutResult(status -> assertEquals(deadline,
                    assignmentRepository.findInCourse(id, courseId).orElseThrow().deadline_at()));

            // A targeted JPQL UPDATE must use the field's JDBC type too, including the historical leap-day probe.
            tx.executeWithoutResult(status -> assignmentRepository.updateDefinition(
                    id, courseId, null, "Replaced", "I2", deadline));
            assertAssignmentSqlEpoch(id, deadline);
            tx.executeWithoutResult(status -> {
                Assignment read = assignmentRepository.findInCourse(id, courseId).orElseThrow();
                assertEquals("Replaced", read.title());
                assertEquals(deadline, read.deadline_at());
            });

            // Store via a PostgreSQL text cast, independent of Hibernate and java.sql.Timestamp.
            // PostgreSQL has no year zero: ISO 0000 is year 0001 BC.
            String literal = input.replace('T', ' ').replace("Z", "+00");
            if (literal.startsWith("0000-")) literal = "0001-" + literal.substring(5) + " BC";
            jdbc.update("UPDATE assignments SET deadline_at = CAST(? AS timestamptz) WHERE id = ?", literal, id);
            assertAssignmentSqlEpoch(id, deadline);
            for (String zone : List.of("UTC", "America/New_York", "Asia/Ho_Chi_Minh")) {
                tx.executeWithoutResult(status -> {
                    jdbc.execute("SET LOCAL TIME ZONE '" + zone + "'");
                    assertEquals(deadline, assignmentRepository.findInCourse(id, courseId).orElseThrow().deadline_at(), zone);
                    assertEquals(deadline, assignmentRepository.findPageInCourse(courseId, 0, 20).getFirst().deadline_at(), zone);
                    assertEquals(deadline, assignmentRepository.findInCourseForUpdate(id, courseId).orElseThrow().deadline_at(), zone);
                });
            }
        } finally {
            jdbc.update("DELETE FROM assignments WHERE course_id = ?", courseId);
            jdbc.update("DELETE FROM courses WHERE id = ?", courseId);
            jdbc.update("DELETE FROM users WHERE id = ?", instructor);
        }
    }

    private void assertAssignmentSqlEpoch(UUID id, Instant expected) {
        BigDecimal epoch = BigDecimal.valueOf(expected.getEpochSecond()).add(BigDecimal.valueOf(expected.getNano(), 9));
        BigDecimal stored = jdbc.queryForObject("SELECT extract(epoch FROM deadline_at) FROM assignments WHERE id = ?",
                BigDecimal.class, id);
        assertEquals(0, epoch.compareTo(stored), () -> expected + ": expected SQL epoch " + epoch + ", actual " + stored);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void assignmentDeadlineSqlOrderingAndComparisonsUseUtcInstants() {
        UUID instructor = user("instructor"), course = UUID.randomUUID();
        List<Instant> deadlines = List.of(Instant.parse("0000-01-01T00:00:00Z"),
                Instant.parse("1500-03-09T23:59:59.999999Z"), Instant.parse("1500-03-10T00:00:00Z"),
                Instant.parse("1582-10-14T23:59:59.999999Z"), Instant.parse("1582-10-15T00:00:00Z"),
                Instant.parse("2026-12-01T00:00:00Z"), Instant.parse("9999-12-31T23:59:59.999999Z"));
        List<UUID> ids = deadlines.stream().map(value -> UUID.randomUUID()).toList();
        jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) "
                + "VALUES (?,?,'D2 ordering','D2 fixture','hidden',false)", course, instructor);
        try {
            new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                for (int index = deadlines.size() - 1; index >= 0; index--) {
                    assignmentRepository.insert(new Assignment(ids.get(index), course, null, "D2", "I", deadlines.get(index), "hidden"));
                }
            });
            assertEquals(ids, jdbc.queryForList("SELECT id FROM assignments WHERE course_id = ? ORDER BY deadline_at", UUID.class, course));
            assertEquals(ids.subList(0, 2), jdbc.queryForList("SELECT id FROM assignments WHERE course_id = ? "
                    + "AND deadline_at < '1500-03-10T00:00:00Z'::timestamptz ORDER BY deadline_at", UUID.class, course));
        } finally {
            jdbc.update("DELETE FROM assignments WHERE course_id = ?", course);
            jdbc.update("DELETE FROM courses WHERE id = ?", course);
            jdbc.update("DELETE FROM users WHERE id = ?", instructor);
        }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void assignmentAdapterOrdersByCollateCCountsSubmissionsLocksForUpdateAndRespectsColumnPrivileges() throws Exception {
        UUID instructor = user("instructor");
        UUID learnerA = user("learner");
        UUID learnerB = user("learner");
        UUID courseId = UUID.randomUUID();
        UUID chapterId = UUID.randomUUID();
        UUID lessonId = UUID.randomUUID();
        UUID low = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID high = UUID.fromString("ffffffff-ffff-ffff-ffff-fffffffffffe");
        UUID third = UUID.randomUUID();
        String restrictedRole = "as09_runtime_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.update("INSERT INTO courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                + "VALUES (?, ?, 'AS09 course', 'AS09 fixture', 'published', false)", courseId, instructor);
        jdbc.update("INSERT INTO chapters (id, course_id, title, position) VALUES (?, ?, 'Ch 1', 1)", chapterId, courseId);
        jdbc.update("INSERT INTO lessons (id, chapter_id, title, content_markdown, position, publication_status) "
                + "VALUES (?, ?, 'Lesson 1', 'Body', 1, 'published')", lessonId, chapterId);
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        ExecutorService other = Executors.newSingleThreadExecutor();
        try {
            jdbc.execute("CREATE ROLE " + restrictedRole + " NOLOGIN");
            jdbc.execute("GRANT USAGE ON SCHEMA public TO " + restrictedRole);
            // ADR012 §19.2 ceiling: SELECT, INSERT, UPDATE (lesson_id, title, instructions, deadline_at,
            // publication_status) on assignments (never course_id or DELETE), plus FK/SELECT references.
            // CT17-P6 r12 rows: no REFERENCES (PostgreSQL checks foreign keys with the owner's rights)
            // and only the submission columns the owner counts read.
            jdbc.execute("GRANT SELECT ON public.courses, public.lessons TO " + restrictedRole);
            jdbc.execute("GRANT SELECT, INSERT, UPDATE (lesson_id, title, instructions, deadline_at, publication_status) "
                    + "ON public.assignments TO " + restrictedRole);
            jdbc.execute("GRANT SELECT (id, assignment_id, graded_at) ON public.submissions TO " + restrictedRole);

            tx.executeWithoutResult(status -> {
                jdbc.execute("SET LOCAL ROLE " + restrictedRole);
                assignmentRepository.insert(new Assignment(high, courseId, null, "Same", "Inst H", START.plusSeconds(60), "hidden"));
                assignmentRepository.insert(new Assignment(low, courseId, lessonId, "Same", "Inst L", START.plusSeconds(120), "hidden"));
                assignmentRepository.insert(new Assignment(third, courseId, null, "apple", "Inst A", START.plusSeconds(180), "hidden"));
                assignmentRepository.updateDefinition(low, courseId, null, "Same", "Updated Inst L", START.plusSeconds(240));
                assignmentRepository.updatePublicationStatus(low, courseId, "published");
            });

            java.time.OffsetDateTime submittedAt = START.atOffset(java.time.ZoneOffset.UTC);
            jdbc.update("INSERT INTO submissions (id, assignment_id, user_id, object_key, original_filename, submitted_at) "
                    + "VALUES (?, ?, ?, 'submissions/00000000-0000-4000-8000-000000000001', 'one.pdf', ?)",
                    UUID.randomUUID(), low, learnerA, submittedAt);
            jdbc.update("INSERT INTO submissions (id, assignment_id, user_id, object_key, original_filename, submitted_at, "
                            + "grade_percentage, feedback, graded_at) "
                            + "VALUES (?, ?, ?, 'submissions/00000000-0000-4000-8000-000000000002', 'two.zip', ?, 95.50, 'Good', ?)",
                    UUID.randomUUID(), low, learnerB, submittedAt, submittedAt.plusSeconds(10));

            tx.executeWithoutResult(status -> {
                jdbc.execute("SET LOCAL ROLE " + restrictedRole);
                assertEquals(3, assignmentRepository.countInCourse(courseId));
                List<Assignment> page = assignmentRepository.findPageInCourse(courseId, 0, 10);
                assertEquals(List.of(low, high, third), page.stream().map(Assignment::id).toList());
                assertEquals("Updated Inst L", page.get(0).instructions());
                assertEquals("published", page.get(0).publication_status());
                List<String> countSql = new java.util.ArrayList<>();
                STATEMENTS.set(countSql);
                try {
                    assertEquals(
                            new SubmissionCounts(2, 1),
                            assignmentRepository.countSubmissions(List.of(low, high)).get(low));
                } finally {
                    STATEMENTS.remove();
                }
                assertEquals(1, countSql.size(), countSql::toString);
                assertTrue(countSql.get(0).contains("from submissions"), countSql::toString);
                assertFalse(countSql.get(0).matches("(?s).*\\b(object_key|original_filename|user_id|feedback|grade_percentage|submitted_at)\\b.*"),
                        countSql::toString);

                assertTrue(assignmentRepository.findInCourseForUpdate(high, courseId).isPresent());
                assertEquals("55P03", referenceFailure(other, tx,
                        "INSERT INTO submissions (id, assignment_id, user_id, object_key, original_filename, submitted_at) "
                                + "VALUES (?, '" + high + "', '" + learnerA
                                + "', 'submissions/00000000-0000-4000-8000-000000000003', 'blocked.pdf', now())"));
            });
        } finally {
            shutdownWorkers(other);
            jdbc.update("DELETE FROM submissions WHERE assignment_id IN (?, ?, ?)", low, high, third);
            jdbc.update("DELETE FROM assignments WHERE course_id = ?", courseId);
            jdbc.update("DELETE FROM lessons WHERE id = ?", lessonId);
            jdbc.update("DELETE FROM chapters WHERE id = ?", chapterId);
            jdbc.update("DELETE FROM courses WHERE id = ?", courseId);
            jdbc.update("DELETE FROM users WHERE id IN (?, ?, ?)", instructor, learnerA, learnerB);
            jdbc.execute("REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM " + restrictedRole);
            jdbc.execute("REVOKE USAGE ON SCHEMA public FROM " + restrictedRole);
            jdbc.execute("DROP ROLE IF EXISTS " + restrictedRole);
        }
    }

    private TransactionTemplate repeatableReadOnlyTx() {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        tx.setReadOnly(true);
        return tx;
    }

    private String sqlStateOf(TransactionTemplate tx, String role, String sql) {
        try {
            tx.executeWithoutResult(status -> {
                jdbc.execute("SET LOCAL ROLE " + role);
                jdbc.queryForList(sql);
            });
            return null;
        } catch (RuntimeException failure) {
            for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sqlEx) {
                    return sqlEx.getSQLState();
                }
            }
            throw failure;
        }
    }

    private UUID insertCourse(UUID instructorId, String title) {
        UUID courseId = UUID.randomUUID();
        jdbc.update("INSERT INTO courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                + "VALUES (?, ?, ?, 'AS07 fixture', 'published', false)", courseId, instructorId, title);
        return courseId;
    }

    private UUID insertQuestion(UUID skillId, String difficulty) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                + "VALUES (?, ?, 'Sensitive prompt', 'single_choice', ?, ARRAY['Secret A','Secret B'], ARRAY[true,false])",
                id, skillId, difficulty);
        return id;
    }

    private UUID insertQuiz(UUID quizId, UUID courseId, String title, String kind, String status) {
        jdbc.update("INSERT INTO quizzes (id, course_id, title, kind, time_limit_seconds, publication_status) "
                + "VALUES (?, ?, ?, ?, 120, ?)", quizId, courseId, title, kind, status);
        return quizId;
    }

    private void insertMembership(UUID quizId, List<UUID> questionIds) {
        for (int i = 0; i < questionIds.size(); i++) {
            jdbc.update("INSERT INTO quiz_questions (id, quiz_id, question_id, position) VALUES (?, ?, ?, ?)",
                    UUID.randomUUID(), quizId, questionIds.get(i), i + 1);
        }
    }

    private void cleanupPracticeFixtures(
            List<UUID> quizIds,
            List<UUID> questionIds,
            List<UUID> skillIds,
            List<UUID> courseIds,
            UUID instructorId
    ) {
        for (UUID quizId : quizIds) {
            jdbc.update("DELETE FROM quiz_questions WHERE quiz_id = ?", quizId);
            jdbc.update("DELETE FROM quizzes WHERE id = ?", quizId);
        }
        for (UUID questionId : questionIds) {
            jdbc.update("DELETE FROM questions WHERE id = ?", questionId);
        }
        for (UUID skillId : skillIds) {
            jdbc.update("DELETE FROM skills WHERE id = ?", skillId);
        }
        for (UUID courseId : courseIds) {
            jdbc.update("DELETE FROM courses WHERE id = ?", courseId);
        }
        jdbc.update("DELETE FROM users WHERE id = ?", instructorId);
    }

    private UUID skill(UUID courseId) {
        UUID skillId = UUID.randomUUID();
        jdbc.update("INSERT INTO skills (id, course_id, name) VALUES (?, ?, ?)", skillId, courseId, "AS05 skill " + skillId);
        return skillId;
    }

    private UUID quiz(UUID courseId) {
        UUID quizId = UUID.randomUUID();
        jdbc.update("INSERT INTO quizzes (id, course_id, title, kind, time_limit_seconds, publication_status) "
                + "VALUES (?, ?, 'AS05 quiz', 'practice', 60, 'hidden')", quizId, courseId);
        return quizId;
    }

    private UUID attempt(UUID quizId, UUID learnerId) {
        UUID attemptId = UUID.randomUUID();
        jdbc.update("INSERT INTO attempts (id, user_id, quiz_id, attempt_number, started_at, expires_at) "
                + "VALUES (?, ?, ?, 1, now(), now() + interval '1 hour')", attemptId, learnerId, quizId);
        return attemptId;
    }

    private static Question question(UUID id, UUID skillId) {
        return new Question(id, skillId, "Adapter prompt", "single_choice", "easy",
                new String[]{"A", "B"}, new Boolean[]{true, false});
    }

    private static UUID prefixed(String prefix) {
        String random = UUID.randomUUID().toString();
        return UUID.fromString(prefix + random.substring(prefix.length()));
    }

    private static List<UUID> ids(List<Question> questions) {
        return questions.stream().map(Question::id).toList();
    }

    private UUID course() {
        UUID courseId = UUID.randomUUID();
        jdbc.update("INSERT INTO courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                        + "VALUES (?, ?, ?, ?, ?, ?)", courseId, user("instructor"), "Fixture course", "AS01 fixture", "published", false);
        return courseId;
    }

    private UUID user(String role) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO users (id, email, password_hash, display_name, role, account_status) VALUES (?, ?, ?, ?, ?, ?)",
                id, "as01-" + id + "@example.test", "fixture-not-used-for-authentication", "AS01 fixture", role, "active");
        return id;
    }
    /** AS08 author verification: real Spring guard, repositories, PostgreSQL and security chain. */
    @org.junit.jupiter.api.Nested
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    class TimedAttemptRuntime {
        @Autowired com.codemastery.modules.assessment.application.service.AttemptService live;
        @Autowired com.codemastery.modules.assessment.application.service.QuizGradingService grading;
        @Autowired com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService skillGraph;
        @Autowired com.codemastery.modules.course.application.service.CourseAccessService access;
        @Autowired com.codemastery.modules.course.application.service.CourseManagementService guard;
        @Autowired com.codemastery.modules.auth.application.service.UserAccountService identities;
        @Autowired org.springframework.web.context.WebApplicationContext web;
        @Autowired com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider tokens;
        @Autowired javax.sql.DataSource dataSource;
        UUID owner, learner, foreignLearner, admin, courseId, skillId, quizId, q1, q2;
        final List<UUID> batchSkillIds = new ArrayList<>();
        final Instant now = Instant.parse("2030-01-01T00:00:00.123456Z");

        @org.junit.jupiter.api.BeforeEach
        void createAttemptFixtures() {
            owner = user("instructor"); learner = user("learner"); foreignLearner = user("learner"); admin = user("admin");
            courseId = UUID.randomUUID(); skillId = UUID.randomUUID(); quizId = UUID.randomUUID();
            q1 = UUID.randomUUID(); q2 = UUID.randomUUID();
            jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'Timed','Fixture','published',false)", courseId, owner);
            jdbc.update("INSERT INTO enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')", UUID.randomUUID(), learner, courseId);
            jdbc.update("INSERT INTO enrollments (id,user_id,course_id,status) VALUES (?,?,?,'completed')", UUID.randomUUID(), foreignLearner, courseId);
            jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Timed skill')", skillId, courseId);
            for (UUID question : List.of(q1,q2)) jdbc.update("INSERT INTO questions VALUES (?,?,'Choose','single_choice','easy',ARRAY['A','B'],ARRAY[true,false])", question, skillId);
            addQuiz(quizId, "practice");
        }

        void addQuiz(UUID id, String kind) {
            jdbc.update("INSERT INTO quizzes VALUES (?,?,'Timed quiz',?,60,'published')", id, courseId, kind);
            jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,1)", UUID.randomUUID(), id, q1);
            jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,3)", UUID.randomUUID(), id, q2);
        }

        /** AS18-IR-03: every {@link CoverageWorkerRun} of this test, registered once its workers exist. */
        final List<CoverageWorkerRun> workerRuns = new java.util.concurrent.CopyOnWriteArrayList<>();
        /** Direct AS08 owners; AS18 delegates exclusively to its registered CoverageWorkerRun. */
        final List<AttemptWorkers> directWorkers = new java.util.concurrent.CopyOnWriteArrayList<>();

        /**
         * The outer teardown releases every registered direct AS08 owner and settles every AS18 run,
         * including owners the test never closed, before checking pooled-session quiescence. If workers are not
         * confirmed quiescent, it deletes nothing and records an isolation loss, so later integration tests in
         * this JVM fail closed. Otherwise it deletes, in one bounded committed transaction, the rows of any run
         * fixture that was not cleaned and then the primary fixture; a failure rolls that whole transaction back
         * and also records an isolation loss. Tests without worker runs keep the same deletes, now atomic.
         */
        @org.junit.jupiter.api.AfterEach
        void deleteAttemptFixtures() {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
            List<Throwable> failures = new ArrayList<>();
            boolean quiescent = true;
            List<CoverageWorkerRun> unsettledRuns = new ArrayList<>();
            // Do not short circuit: every owner must release its blocker and stop its workers.
            for (var workers : directWorkers) workers.closeForTeardown(failures);
            for (var run : workerRuns) {
                boolean settled = run.settleForTeardown(failures);
                quiescent &= settled;
                if (!settled) unsettledRuns.add(run);
            }
            // Pooled backend PIDs can be reused by another owner. Check physical state only after
            // every owner has had its release opportunity, not while another owner holds that lease.
            for (var workers : directWorkers) quiescent &= workers.settleForTeardown(failures);
            // A direct loss may first be discovered by the physical gate. Retain every independent
            // unsettled managed owner even in that ordering; later clearance must not discard it.
            if (isolationLoss() != null) {
                for (var run : unsettledRuns) if (run.cleanupFailure != null) recordIsolationLoss(run.cleanupFailure);
            }
            // Report an existing loss without registering a second identity for the same uncertainty.
            try { requireSharedPostgresqlIsolation(); }
            catch (IllegalStateException refusal) {
                for (Throwable failure : failures) {
                    if (failure != refusal.getCause() && java.util.Arrays.stream(refusal.getSuppressed())
                            .noneMatch(existing -> existing == failure)) refusal.addSuppressed(failure);
                }
                throw refusal;
            }
            if (!quiescent) {
                throw isolationLost("AS18 outer fixture cleanup withheld: worker quiescence was not established", failures);
            }
            try {
                fixtureTransaction(() -> {
                    jdbc.update("DELETE FROM attempt_answers WHERE attempt_id IN (SELECT a.id FROM attempts a JOIN quizzes q ON q.id=a.quiz_id WHERE q.course_id=?)", courseId);
                    jdbc.update("DELETE FROM attempts WHERE quiz_id IN (SELECT id FROM quizzes WHERE course_id=?)", courseId);
                    for (var run : workerRuns) {
                        if (run.lifecycle != WorkerRunLifecycle.CLEANED) {
                            run.fixtureCleanupStarted = true;
                            run.fixture.deleteOwnedRows();
                        }
                    }
                    jdbc.update("DELETE FROM quiz_questions WHERE quiz_id IN (SELECT id FROM quizzes WHERE course_id=?)", courseId);
                    jdbc.update("DELETE FROM quizzes WHERE course_id=?", courseId);
                    if (!batchSkillIds.isEmpty()) {
                        var owned = batchSkillIds.stream().map(id -> new Object[]{id}).toList();
                        jdbc.batchUpdate("DELETE FROM questions WHERE skill_id=?", owned);
                        jdbc.batchUpdate("DELETE FROM skills WHERE id=?", owned);
                    }
                    jdbc.update("DELETE FROM questions WHERE skill_id=?", skillId);
                    jdbc.update("DELETE FROM skills WHERE id=?", skillId);
                    jdbc.update("DELETE FROM enrollments WHERE course_id=?", courseId);
                    jdbc.update("DELETE FROM courses WHERE id=?", courseId);
                    for (UUID id : List.of(owner,learner,foreignLearner,admin)) {
                        jdbc.update("DELETE FROM refresh_sessions WHERE user_id=?", id);
                        jdbc.update("DELETE FROM notifications WHERE user_id=?", id);
                        jdbc.update("DELETE FROM users WHERE id=?", id);
                    }
                });
            } catch (RuntimeException | Error failure) {
                List<Throwable> all = new ArrayList<>(List.of(failure));
                all.addAll(failures);
                throw isolationLost("Outer fixture cleanup failed and was rolled back", all);
            }
            workerRuns.forEach(run -> run.lifecycle = WorkerRunLifecycle.CLEANED);
            if (!failures.isEmpty()) {
                // Cleanup was safe and complete; a run the teardown had to close still failed visibly.
                var failure = new IllegalStateException("AS18 worker run failed when closed by the outer teardown", failures.getFirst());
                failures.stream().skip(1).forEach(failure::addSuppressed);
                throw failure;
            }
        }

        /** Builds the distinct teardown failure and records it, so the shared database fails closed. */
        IllegalStateException isolationLost(String message, List<Throwable> failures) {
            var failure = new IllegalStateException(message + "; later integration tests in this JVM fail closed",
                    failures.isEmpty() ? null : failures.getFirst());
            failures.stream().skip(1).forEach(failure::addSuppressed);
            recordIsolationLoss(failure);
            return failure;
        }

        void as(UUID user, com.codemastery.modules.auth.domain.model.Role role) {
            var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(user,role);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                    org.springframework.security.authentication.UsernamePasswordAuthenticationToken.authenticated(
                            principal, null, principal.getAuthorities()));
        }
        void asLearner() { as(learner,com.codemastery.modules.auth.domain.model.Role.LEARNER); }
        void asOwner() { as(owner,com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR); }
        com.codemastery.modules.assessment.application.service.AttemptService at(Instant instant) {
            return new com.codemastery.modules.assessment.application.service.AttemptService(attemptRepository, quizRepository,
                    grading, access, identities, guard, skillGraph, java.time.Clock.fixed(instant,java.time.ZoneOffset.UTC), eventBusContext);
        }
        com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput answers(boolean correct) {
            return new com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput(List.of(
                    new com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput(q2,List.of(false,false)),
                    new com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput(q1,List.of(correct,false))));
        }
        <T> T snapshot(java.util.function.Supplier<T> action) {
            TransactionTemplate tx = new TransactionTemplate(transactionManager);
            tx.setReadOnly(true); tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            return tx.execute(status -> action.get());
        }
        String bearer(UUID user) {
            UUID session=UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions (id,user_id,created_at,expires_at) VALUES (?,?,now(),now()+interval '1 hour')",session,user);
            return tokens.createToken(user,session);
        }

        <T> T awaitWorker(java.util.concurrent.Future<T> task, long timeout, TimeUnit unit)
                throws java.util.concurrent.ExecutionException, java.util.concurrent.TimeoutException, InterruptedException {
            try { return task.get(timeout, unit); }
            catch (InterruptedException failure) {
                Thread.currentThread().interrupt();
                throw failure;
            }
        }

        enum CommitAdmission { PENDING, CANCELLED, ADMITTED }

        /** AS18-IR-03: a {@link CoverageWorkerRun}'s cleanup outcome; only QUIESCENT and CLEANED permit cleanup. */
        enum WorkerRunLifecycle { OPEN, CLOSING, QUIESCENT, CLEANED, WITHHELD }

        final class WorkerTransaction {
            volatile CommitAdmission admission = CommitAdmission.PENDING;
            volatile Integer completion;
            Throwable actionFailure;
        }

        static final class WorkerCancelled extends RuntimeException {
            WorkerCancelled() { super("AS08 cleanup won before commit admission"); }
        }

        /** Test-only budgets and ownership. No ExecutorService.close(): it can wait forever. */
        final class AttemptWorkers implements AutoCloseable {
            final ExecutorService executor;
            final List<java.util.concurrent.Future<?>> tasks = new java.util.concurrent.CopyOnWriteArrayList<>();
            final Set<Integer> backendPids = new java.util.concurrent.CopyOnWriteArraySet<>();
            final java.util.concurrent.atomic.AtomicBoolean stopping = new java.util.concurrent.atomic.AtomicBoolean();
            final Object admissionLock = new Object();
            final List<WorkerTransaction> transactions = new java.util.concurrent.CopyOnWriteArrayList<>();
            final Set<Throwable> completionFailures = new java.util.concurrent.CopyOnWriteArraySet<>();
            // Test seam runs after admission, outside the coordination lock.
            Runnable afterCommitAdmission = () -> {};
            java.sql.Connection blocker;
            final boolean directlyOwned;
            Integer blockerPid;
            boolean closed;
            IllegalStateException cleanupFailure;

            AttemptWorkers(int size) { this(size, true); }

            private AttemptWorkers(int size, boolean directlyOwned) {
                this.directlyOwned = directlyOwned;
                executor = Executors.newFixedThreadPool(size);
                // Registration precedes all setup and submission; failed executor construction owns nothing.
                if (directlyOwned) directWorkers.add(this);
            }

            java.sql.Connection blockCourseRoot() throws java.sql.SQLException {
                blocker = dataSource.getConnection(); // Owned even if any subsequent setup step throws.
                blockerPid = blocker.unwrap(org.postgresql.PGConnection.class).getBackendPID();
                blocker.setAutoCommit(false);
                try (var statement = blocker.createStatement()) {
                    statement.setQueryTimeout(5);
                    statement.execute("SET LOCAL statement_timeout='5000ms'");
                    statement.execute("SET LOCAL lock_timeout='4000ms'");
                }
                try (var statement = blocker.prepareStatement("SELECT id FROM courses WHERE id=? FOR UPDATE")) {
                    statement.setQueryTimeout(5);
                    statement.setObject(1, courseId);
                    statement.executeQuery().close();
                }
                return blocker;
            }

            <T> java.util.concurrent.Future<T> submit(java.util.concurrent.Callable<T> action) {
                return submitWithoutTransaction(() -> inTransaction(action));
            }

            <T> T inTransaction(java.util.concurrent.Callable<T> action) {
                assertFalse(TransactionSynchronizationManager.isActualTransactionActive(),
                        "AttemptWorkers must own the physical transaction");
                assertEquals(JpaTransactionManager.class, transactionManager.getClass(),
                        "Requalify test coordination if the application transaction manager changes");
                var configured = (JpaTransactionManager) transactionManager;
                var outcome = new WorkerTransaction();
                var manager = new JpaTransactionManager(configured.getEntityManagerFactory()) {
                    @Override protected void doCommit(DefaultTransactionStatus status) {
                        try {
                            // Spring has already run every beforeCommit/beforeCompletion callback.
                            // Flush pending ORM writes before admission; never wait for JDBC under the lock.
                            entityManager.flush();
                            synchronized (admissionLock) {
                                if (stopping.get() || Thread.currentThread().isInterrupted()) {
                                    outcome.admission = CommitAdmission.CANCELLED;
                                    // A plain RuntimeException makes Spring perform real rollback.
                                    throw new WorkerCancelled();
                                }
                                outcome.admission = CommitAdmission.ADMITTED; // Linearization point.
                            }
                            afterCommitAdmission.run();
                            super.doCommit(status);
                        } catch (WorkerCancelled cancelled) {
                            throw cancelled;
                        } catch (RuntimeException | Error failure) {
                            completionFailures.add(failure);
                            throw failure;
                        }
                    }

                    @Override protected void doRollback(DefaultTransactionStatus status) {
                        try { super.doRollback(status); }
                        catch (RuntimeException | Error failure) {
                            completionFailures.add(failure);
                            throw failure;
                        }
                    }

                    @Override protected void doCleanupAfterCompletion(Object transaction) {
                        try { super.doCleanupAfterCompletion(transaction); }
                        catch (RuntimeException | Error failure) {
                            completionFailures.add(failure);
                            throw failure;
                        }
                    }
                };
                manager.setDataSource(configured.getDataSource());
                manager.setJpaDialect(configured.getJpaDialect());
                manager.setTransactionExecutionListeners(configured.getTransactionExecutionListeners());
                TransactionTemplate tx = new TransactionTemplate(manager);
                tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
                tx.setTimeout(10);
                try {
                    return tx.execute(status -> {
                        assertTrue(status.isNewTransaction());
                        transactions.add(outcome);
                        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                            @Override public void afterCompletion(int completion) { outcome.completion = completion; }
                        });
                        jdbc.execute("SET LOCAL statement_timeout='8000ms'");
                        jdbc.execute("SET LOCAL lock_timeout='6000ms'");
                        backendPids.add(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                        try {
                            T value = action.call();
                            // Early rollback is useful, but commit admission also covers later synchronizations.
                            synchronized (admissionLock) {
                                if (stopping.get() || Thread.currentThread().isInterrupted()) {
                                    outcome.admission = CommitAdmission.CANCELLED;
                                    throw new WorkerCancelled();
                                }
                            }
                            return value;
                        } catch (RuntimeException | Error failure) {
                            outcome.actionFailure = failure;
                            throw failure;
                        } catch (InterruptedException failure) {
                            Thread.currentThread().interrupt();
                            outcome.actionFailure = new RuntimeException(failure);
                            throw (RuntimeException) outcome.actionFailure;
                        } catch (Exception failure) {
                            outcome.actionFailure = new RuntimeException(failure);
                            throw (RuntimeException) outcome.actionFailure;
                        }
                    });
                } catch (RuntimeException | Error failure) {
                    // Also retain failures after the callback (including afterCommit), even if a Future is cancelled.
                    if (outcome.actionFailure == null && !(failure instanceof WorkerCancelled)) completionFailures.add(failure);
                    // TransactionTemplate may replace an action failure if rollback also throws.
                    if (outcome.actionFailure != null && outcome.actionFailure != failure) {
                        failure.addSuppressed(outcome.actionFailure);
                    }
                    throw failure;
                }
            }

            synchronized <T> java.util.concurrent.Future<T> submitWithoutTransaction(java.util.concurrent.Callable<T> action) {
                if (closed || stopping.get()) throw new java.util.concurrent.RejectedExecutionException("AS08 owner is closing");
                var task = executor.submit(() -> {
                    try { return action.call(); }
                    finally { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }
                });
                tasks.add(task);
                return task;
            }

            void awaitRootWait() {
                org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(5)).until(() ->
                        backendPids.stream().anyMatch(pid -> jdbc.queryForObject(
                                "SELECT count(*) FROM pg_stat_activity WHERE pid=? AND wait_event_type='Lock' "
                                        + "AND cardinality(pg_blocking_pids(pid))>0", Integer.class, pid) == 1));
            }

            @Override public synchronized void close() {
                if (closed) {
                    if (cleanupFailure != null) throw cleanupFailure;
                    return;
                }
                boolean interrupted = Thread.interrupted();
                List<Throwable> failures = new ArrayList<>();
                try {
                    synchronized (admissionLock) {
                        stopping.set(true); // Linearizes against admission, never against a database wait.
                        transactions.forEach(outcome -> {
                            if (outcome.admission == CommitAdmission.PENDING) outcome.admission = CommitAdmission.CANCELLED;
                        });
                    }
                    // Always attempt both operations: close must not mask a rollback failure.
                    if (blocker != null) {
                        try { blocker.rollback(); } catch (Throwable failure) { failures.add(failure); }
                        try { blocker.close(); } catch (Throwable failure) { failures.add(failure); }
                    }
                    // Release the physical root before cancelling/waiting for any worker.
                    for (var task : tasks) {
                        try { task.cancel(true); } catch (Throwable failure) { failures.add(failure); }
                    }
                    try { executor.shutdownNow(); } catch (Throwable failure) { failures.add(failure); }
                    interrupted |= Thread.interrupted();
                    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
                    while (!executor.isTerminated() && System.nanoTime() < deadline) {
                        try { executor.awaitTermination(Math.max(1, deadline - System.nanoTime()), TimeUnit.NANOSECONDS); }
                        catch (InterruptedException failure) { interrupted = true; }
                        catch (Throwable failure) { failures.add(failure); break; }
                    }
                    if (!executor.isTerminated()) failures.add(new IllegalStateException("AS08 workers exceeded the cleanup deadline"));
                    failures.addAll(completionFailures);
                    for (var outcome : transactions) {
                        if (outcome.completion == null || outcome.completion == TransactionSynchronization.STATUS_UNKNOWN
                                || (outcome.admission == CommitAdmission.CANCELLED
                                    && outcome.completion != TransactionSynchronization.STATUS_ROLLED_BACK)) {
                            failures.add(new IllegalStateException("Unqualified AS08 completion: admission="
                                    + outcome.admission + ", completion=" + outcome.completion));
                        }
                    }
                    // Known rollback/close diagnostic failures remain visible without implying uncertainty.
                    // The outer gate checks physical sessions after all owners release; AS18 owns recovery.
                    boolean settled = !directlyOwned || resourcesSettled(failures);
                    if (!settled && failures.isEmpty()) failures.add(new IllegalStateException("AS08 resources are not quiescent"));
                    if (!failures.isEmpty()) {
                        cleanupFailure = new IllegalStateException("AS08 cleanup failed", failures.getFirst());
                        failures.stream().skip(1).forEach(cleanupFailure::addSuppressed);
                        if (!settled) recordIsolationLoss(cleanupFailure);
                        throw cleanupFailure;
                    }
                } finally {
                    closed = true;
                    if (interrupted) Thread.currentThread().interrupt();
                }
            }
            synchronized void closeForTeardown(List<Throwable> failures) {
                if (!closed) {
                    try { close(); } catch (Throwable failure) { failures.add(failure); }
                }
            }

            /** Recheck actual state even after an earlier close failed; never clear its isolation identity. */
            synchronized boolean settleForTeardown(List<Throwable> failures) {
                if (quiescent(failures)) return true;
                if (cleanupFailure == null) cleanupFailure = new IllegalStateException("AS08 resources are not quiescent");
                if (!failures.contains(cleanupFailure)) failures.add(cleanupFailure);
                recordIsolationLoss(cleanupFailure);
                return false;
            }

            boolean resourcesSettled(List<Throwable> failures) {
                if (!executor.isTerminated()) return false;
                if (transactions.stream().anyMatch(outcome -> outcome.completion == null
                        || outcome.completion == TransactionSynchronization.STATUS_UNKNOWN
                        || (outcome.admission == CommitAdmission.CANCELLED
                            && outcome.completion != TransactionSynchronization.STATUS_ROLLED_BACK))) return false;
                try {
                    return blocker == null || blocker.isClosed();
                } catch (Throwable failure) {
                    failures.add(failure);
                    return false;
                }
            }

            boolean quiescent(List<Throwable> failures) {
                if (!resourcesSettled(failures)) return false;
                try {
                    Set<Integer> pids = new java.util.HashSet<>(backendPids);
                    if (blockerPid != null) pids.add(blockerPid);
                    for (int pid : pids) {
                        if (independentCount("SELECT count(*) FROM pg_stat_activity WHERE pid=? AND pid<>pg_backend_pid() "
                                + "AND (xact_start IS NOT NULL OR wait_event_type='Lock')", pid) != 0) return false;
                        if (independentCount("SELECT count(*) FROM pg_locks WHERE pid=? "
                                + "AND (locktype='advisory' OR (pid<>pg_backend_pid() AND locktype IN ('relation','tuple','transactionid')))", pid) != 0) return false;
                    }
                    return true;
                } catch (Throwable failure) {
                    failures.add(failure);
                    return false;
                }
            }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings = {"explicit", "unclosed", "interrupted"})
        void fd01DirectWorkerWithholdsOuterCleanupAndAdmissionUntilRealSettlement(String path) throws Exception {
            assertNull(isolationLoss());
            var workers = new AttemptWorkers(1);
            var release = new java.util.concurrent.CountDownLatch(1);
            var started = new java.util.concurrent.CountDownLatch(1);
            var independentLoss = new IllegalStateException("FD01 independent simulated isolation loss");
            Throwable simulated = null;
            try {
                workers.submit(() -> {
                    // A real physical transaction, deliberately ignoring interruption beyond the close budget.
                    jdbc.queryForObject("SELECT 1", Integer.class);
                    started.countDown();
                    boolean done = false;
                    while (!done) {
                        try { release.await(); done = true; }
                        catch (InterruptedException ignored) { /* qualification: prove cancellation is insufficient */ }
                    }
                    return null;
                });
                assertTrue(started.await(5, TimeUnit.SECONDS));
                assertEquals(List.of(workers), directWorkers);
                assertTrue(workerRuns.isEmpty());
                // Later owners must release even when the first direct owner cannot settle.
                AttemptWorkers other = null;
                CoverageWorkerRun managed = null;
                if (!path.equals("explicit")) {
                    other = new AttemptWorkers(1);
                    managed = new CoverageWorkerRun(1);
                    other.blockCourseRoot();
                    other.submit(() -> null).get(5, TimeUnit.SECONDS);
                    advisoryBlocker(managed.workers, 91);
                    managed.workers.submit(() -> null).get(5, TimeUnit.SECONDS);
                    assertEquals(List.of(workers, other), directWorkers); // No double registration of AS18.
                }
                if (path.equals("explicit")) {
                    var primary = assertThrows(org.opentest4j.AssertionFailedError.class, () -> {
                        try (workers) { org.junit.jupiter.api.Assertions.fail("FD01 primary failure"); }
                    });
                    assertEquals("FD01 primary failure", primary.getMessage());
                    assertEquals(1, primary.getSuppressed().length);
                    org.junit.jupiter.api.Assertions.assertSame(workers.cleanupFailure, primary.getSuppressed()[0]);
                }
                if (path.equals("interrupted")) Thread.currentThread().interrupt();
                Throwable outer = null;
                try { deleteAttemptFixtures(); } catch (Throwable failure) { outer = failure; }
                assertEquals(path.equals("interrupted"), Thread.currentThread().isInterrupted());
                Thread.interrupted();
                simulated = workers.cleanupFailure;
                int active = independentCount("SELECT count(*) FROM pg_stat_activity WHERE pid=? AND xact_start IS NOT NULL",
                        workers.backendPids.iterator().next());
                System.out.println("FD01_STATE path=" + path + " workerAlive=" + !workers.executor.isTerminated()
                        + " activeWorkerTransactions=" + active + " fixtureRows=" + primaryFixtureRows()
                        + " sharedLoss=" + (isolationLoss() == simulated));
                assertFalse(workers.executor.isTerminated());
                assertEquals(1, active);
                assertNull(workers.transactions.getFirst().completion);
                assertEquals(PRIMARY_FIXTURE_ROWS, primaryFixtureRows(), "unsettled direct owner permitted outer fixture deletion");
                if (managed != null) assertTrue(managed.fixture.ownedRows() > 0);
                org.junit.jupiter.api.Assertions.assertNotNull(outer, "unsettled owner permitted outer cleanup");
                org.junit.jupiter.api.Assertions.assertNotNull(simulated, "unsettled owner did not retain its failure");
                org.junit.jupiter.api.Assertions.assertSame(simulated, isolationLoss());
                org.junit.jupiter.api.Assertions.assertSame(simulated, outer.getCause());
                var refused = assertThrows(IllegalStateException.class,
                        AssessmentPersistenceIntegrationTest.this::requireSharedPostgresqlIsolation);
                org.junit.jupiter.api.Assertions.assertSame(simulated, refused.getCause());
                org.junit.jupiter.api.Assertions.assertSame(simulated, assertThrows(IllegalStateException.class, workers::close));
                if (other != null) assertWorkerResourcesReleasedExceptPool(other);
                if (managed != null) assertWorkerResourcesReleasedExceptPool(managed.workers);
                assertEquals(0, independentCount("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid=318 AND objid=91"));

                release.countDown();
                assertTrue(workers.executor.awaitTermination(5, TimeUnit.SECONDS));
                assertEquals(TransactionSynchronization.STATUS_ROLLED_BACK, workers.transactions.getFirst().completion);
                assertTrue(workers.quiescent(new ArrayList<>()));
                // Later success cannot erase the genuine earlier loss, including on repeated outer teardown.
                assertThrows(IllegalStateException.class, this::deleteAttemptFixtures);
                assertEquals(PRIMARY_FIXTURE_ROWS, primaryFixtureRows());
                org.junit.jupiter.api.Assertions.assertSame(simulated, isolationLoss());
                recordIsolationLoss(independentLoss);
                assertFalse(clearSimulatedIsolationLoss(simulated), "one simulation cannot clear an independent later loss");
                refused = assertThrows(IllegalStateException.class,
                        AssessmentPersistenceIntegrationTest.this::requireSharedPostgresqlIsolation);
                assertTrue(java.util.Arrays.stream(refused.getSuppressed()).anyMatch(loss -> loss == independentLoss));
                assertTrue(clearSimulatedIsolationLosses(simulated, Set.of(simulated, independentLoss)));
                deleteAttemptFixtures();
                assertEquals(0, primaryFixtureRows());
                if (managed != null) assertEquals(0, managed.fixture.ownedRows());
                assertWorkerResourcesReleased(workers);
                AssessmentPersistenceIntegrationTest.this.requireSharedPostgresqlIsolation();
            } finally {
                Thread.interrupted();
                release.countDown();
                workers.executor.shutdownNow();
                assertTrue(workers.executor.awaitTermination(5, TimeUnit.SECONDS));
                // Only these independently introduced simulations qualify; never clear an unknown loss.
                if (simulated == null) simulated = workers.cleanupFailure;
                if (simulated != null) clearSimulatedIsolationLosses(simulated, Set.of(simulated, independentLoss));
            }
        }

        /** The unsettled peer intentionally retains one lease; each other owner must still release its own. */
        void assertWorkerResourcesReleasedExceptPool(AttemptWorkers workers) throws Exception {
            assertTrue(workers.executor.isTerminated());
            assertTrue(workers.blocker.isClosed());
            assertTrue(workers.transactions.stream().allMatch(outcome -> outcome.completion != null));
            for (int pid : workers.backendPids) assertEquals(0, independentCount(
                    "SELECT count(*) FROM pg_stat_activity WHERE pid=? AND pid<>pg_backend_pid() AND xact_start IS NOT NULL", pid));
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(booleans = {false, true})
        void fd01PhysicalSessionLockWithholdsCleanupEvenAfterWorkerAndTransactionCompletion(boolean managedUnconfirmed) throws Exception {
            var workers = new AttemptWorkers(1);
            Throwable simulated = null;
            List<java.sql.Connection> observerPeers = new ArrayList<>();
            var managed = new CoverageWorkerRun(1);
            int managedRows = managed.fixture.ownedRows();
            workers.blockCourseRoot();
            int pid = workers.blockerPid;
            execute(workers.blocker, "SELECT pg_advisory_lock(318, 92)");
            try {
                awaitWorker(workers.submit(() -> null), 5, TimeUnit.SECONDS);
                workers.close();
                assertTrue(workers.resourcesSettled(new ArrayList<>()));
                assertEquals(TransactionSynchronization.STATUS_COMMITTED, workers.transactions.getFirst().completion);
                assertNull(isolationLoss());
                // The blocker transaction rolled back and the lease closed, but this session lock survived.
                assertEquals(1, independentCount("SELECT count(*) FROM pg_locks WHERE pid=? AND locktype='advisory' AND objid=92", pid));
                // Make the physical observer reuse the lock-owning pooled session. Its own transient
                // transaction is not a leak, but its retained session advisory lock must still count.
                java.sql.Connection observer = null;
                int limit = dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class).getMaximumPoolSize();
                for (int index = 0; index < limit; index++) {
                    var lease = dataSource.getConnection();
                    if (lease.unwrap(org.postgresql.PGConnection.class).getBackendPID() == pid) observer = lease;
                    else observerPeers.add(lease);
                }
                org.junit.jupiter.api.Assertions.assertNotNull(observer); observer.close();
                assertEquals(pid, independentCount("SELECT pg_backend_pid()"));
                managed.forceUnconfirmedQuiescence = managedUnconfirmed;
                Throwable withheld = null;
                try { deleteAttemptFixtures(); } catch (Throwable failure) { withheld = failure; }
                simulated = workers.cleanupFailure;
                System.out.println("FD01_SESSION terminated=" + workers.executor.isTerminated()
                        + " completion=" + workers.transactions.getFirst().completion + " fixtureRows=" + primaryFixtureRows()
                        + " sharedLoss=" + (simulated != null && isolationLoss() == simulated));
                assertEquals(PRIMARY_FIXTURE_ROWS, primaryFixtureRows(), "physical session lock permitted fixture deletion");
                assertEquals(managedRows, managed.fixture.ownedRows(), "managed fixture bypassed the global physical gate");
                assertFalse(managed.fixtureCleanupStarted);
                assertEquals(managedUnconfirmed ? WorkerRunLifecycle.WITHHELD : WorkerRunLifecycle.QUIESCENT, managed.lifecycle);
                org.junit.jupiter.api.Assertions.assertNotNull(withheld);
                org.junit.jupiter.api.Assertions.assertNotNull(simulated);
                org.junit.jupiter.api.Assertions.assertSame(simulated, isolationLoss());
                org.junit.jupiter.api.Assertions.assertSame(simulated, withheld.getCause());
                assertEquals(PRIMARY_FIXTURE_ROWS, primaryFixtureRows());
                org.junit.jupiter.api.Assertions.assertSame(simulated, assertThrows(IllegalStateException.class, workers::close));
                var refused = assertThrows(IllegalStateException.class,
                        AssessmentPersistenceIntegrationTest.this::requireSharedPostgresqlIsolation);
                if (managedUnconfirmed) {
                    assertFalse(clearSimulatedIsolationLoss(simulated), "late direct detection discarded the independent managed loss");
                    assertTrue(java.util.Arrays.stream(refused.getSuppressed()).anyMatch(loss -> loss == managed.cleanupFailure));
                }
            } finally {
                // Borrow and hold leases until the exact synthetic lock-owning session is found; do not
                // terminate or reset another session. This also works when the observer reused that PID.
                for (var lease : observerPeers) lease.close();
                List<java.sql.Connection> leases = new ArrayList<>();
                try {
                    int limit = dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class).getMaximumPoolSize();
                    boolean unlocked = false;
                    for (int index = 0; index < limit; index++) {
                        var lease = dataSource.getConnection(); leases.add(lease);
                        if (lease.unwrap(org.postgresql.PGConnection.class).getBackendPID() == pid) {
                            try (var statement = lease.createStatement();
                                 var row = statement.executeQuery("SELECT pg_advisory_unlock(318, 92)")) {
                                assertTrue(row.next()); assertTrue(row.getBoolean(1)); unlocked = true;
                            }
                            break;
                        }
                    }
                    assertTrue(unlocked, "synthetic session lock was not released by its owning session");
                } finally { for (var lease : leases) lease.close(); }
                managed.forceUnconfirmedQuiescence = false;
                assertTrue(managed.workers.executor.isTerminated());
                if (simulated != null && isolationLoss() != null) {
                    if (managedUnconfirmed && managed.cleanupFailure != null) {
                        assertTrue(clearSimulatedIsolationLosses(simulated, Set.of(simulated, managed.cleanupFailure)));
                    } else assertTrue(clearSimulatedIsolationLoss(simulated));
                }
            }
            assertTrue(workers.quiescent(new ArrayList<>()));
            deleteAttemptFixtures();
            assertEquals(0, primaryFixtureRows());
            assertEquals(0, managed.fixture.ownedRows());
            assertEquals(WorkerRunLifecycle.CLEANED, managed.lifecycle);
            assertWorkerResourcesReleased(workers);
        }

        @Test
        void fd01OuterTeardownOwnsUnclosedWorkersAndPartialSetupAndPreservesUnrelatedRows() throws Exception {
            assertThrows(IllegalArgumentException.class, () -> new AttemptWorkers(0));
            assertTrue(directWorkers.isEmpty()); // Failed executor construction acquired no resource.
            var partial = new AttemptWorkers(1);
            partial.blockCourseRoot();
            assertEquals("42703", assertThrows(SQLException.class,
                    () -> execute(partial.blocker, "SELECT fd01_missing_column FROM courses")).getSQLState());
            var workers = new AttemptWorkers(1);
            awaitWorker(workers.submit(() -> jdbc.queryForObject("SELECT 1", Integer.class)), 5, TimeUnit.SECONDS);
            UUID unrelated = user("learner");
            try {
                assertEquals(List.of(partial, workers), directWorkers);
                deleteAttemptFixtures();
                assertTrue(partial.executor.isTerminated());
                assertTrue(partial.blocker.isClosed());
                assertWorkerResourcesReleased(workers);
                assertEquals(0, primaryFixtureRows());
                assertEquals(1, independentCount("SELECT count(*) FROM users WHERE id=?", unrelated));
                partial.close(); workers.close(); deleteAttemptFixtures();
                assertThrows(java.util.concurrent.RejectedExecutionException.class, () -> workers.submit(() -> null));
                assertNull(isolationLoss());
                AssessmentPersistenceIntegrationTest.this.requireSharedPostgresqlIsolation();
            } finally { jdbc.update("DELETE FROM users WHERE id=?", unrelated); }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings={"assertion", "timeout", "setup", "interruption"})
        void failureBeforeBlockerCommitHasBoundedCleanupAndNoPartialAttempt(String path) throws Exception {
            qualifyFailurePath(path, new AttemptWorkers(1), false);
        }

        void requireExpectedFailure(Class<? extends Throwable> expected, Throwable failure) {
            if (!expected.isInstance(failure)) throw new AssertionError("Unexpected AS08 primary failure", failure);
            var seen = Collections.newSetFromMap(new java.util.IdentityHashMap<Throwable, Boolean>());
            for (Throwable current = failure; current != null && seen.add(current); current = current.getCause()) {
                if (current.getSuppressed().length != 0) {
                    throw new AssertionError("Expected AS08 failure concealed cleanup failure", failure);
                }
            }
        }

        void qualifyFailurePath(String path, AttemptWorkers workers, boolean injectRollbackFailure) throws Exception {
            long started = System.nanoTime();
            try {
                var failure = assertThrows(Throwable.class, () -> {
                    try (workers) {
                        workers.blockCourseRoot();
                        var waiting = workers.submit(() -> { asLearner(); return at(now).start(courseId, quizId); });
                        workers.awaitRootWait();
                        // Leave an uncommitted mutation behind as well as the physical row lock.
                        try (var statement = workers.blocker.prepareStatement("UPDATE enrollments SET status='left' WHERE user_id=?")) {
                            statement.setObject(1, learner); statement.executeUpdate();
                        }
                        if (injectRollbackFailure) {
                            workers.blocker = rollbackThenFail(workers.blocker, false);
                        }
                        switch (path) {
                            case "timeout" -> {
                                awaitWorker(waiting,25,TimeUnit.MILLISECONDS);
                                throw new AssertionError("Worker did not wait for the root");
                            }
                            case "interruption" -> {
                                Thread.currentThread().interrupt();
                                awaitWorker(waiting,1,TimeUnit.SECONDS);
                                throw new AssertionError("Future ignored caller interruption");
                            }
                            case "setup" -> {
                                try (var statement = workers.blocker.createStatement()) {
                                    statement.execute("SELECT as08_injected_missing_column FROM courses");
                                }
                            }
                            default -> org.junit.jupiter.api.Assertions.fail("Injected before blocker commit");
                        }
                    }
                });
                Class<? extends Throwable> expected = switch (path) {
                    case "timeout" -> java.util.concurrent.TimeoutException.class;
                    case "interruption" -> InterruptedException.class;
                    case "setup" -> java.sql.SQLException.class;
                    default -> org.opentest4j.AssertionFailedError.class;
                };
                requireExpectedFailure(expected, failure);
                assertEquals(path.equals("interruption"), Thread.currentThread().isInterrupted());
            } finally {
                // The test runner must not inherit the deliberately injected interruption.
                Thread.interrupted();
            }
            assertTrue(System.nanoTime() - started < TimeUnit.SECONDS.toNanos(15));
            assertWorkerResourcesReleased(workers);
            assertEquals("active", jdbc.queryForObject("SELECT status FROM enrollments WHERE user_id=? AND course_id=?", String.class, learner, courseId));
            assertNoCommittedAttempt();
            asLearner();
            assertTrue(at(now).start(courseId, quizId).created()); // Reacquires the same root.
        }

        java.sql.Connection rollbackThenFail(java.sql.Connection physical, boolean failClose) {
            return (java.sql.Connection) java.lang.reflect.Proxy.newProxyInstance(
                    java.sql.Connection.class.getClassLoader(), new Class<?>[]{java.sql.Connection.class},
                    (proxy, method, arguments) -> {
                        try {
                            Object value = method.invoke(physical, arguments);
                            if (method.getName().equals("rollback")) throw new SQLException("Injected after physical rollback", "IR296");
                            if (failClose && method.getName().equals("close")) throw new SQLException("Injected after physical close", "IR296");
                            return value;
                        } catch (java.lang.reflect.InvocationTargetException wrapped) { throw wrapped.getCause(); }
                    });
        }

        void assertWorkerResourcesReleased(AttemptWorkers workers) throws Exception {
            assertTrue(workers.executor.isTerminated());
            if (workers.blocker != null) assertTrue(workers.blocker.isClosed());
            assertFalse(workers.backendPids.isEmpty());
            for (int pid : workers.backendPids) {
                // The pool may hand this probe a worker's returned connection; a backend never observes itself as leaked.
                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE pid=? AND pid<>pg_backend_pid() "
                        + "AND (xact_start IS NOT NULL OR wait_event_type='Lock')", Integer.class, pid));
                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM pg_locks WHERE pid=? AND pid<>pg_backend_pid() "
                        + "AND (relation='courses'::regclass OR locktype='advisory')", Integer.class, pid));
            }
            assertEquals(0, dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class)
                    .getHikariPoolMXBean().getActiveConnections());
        }

        void assertNoCommittedAttempt() {
            // JdbcTemplate obtains independent autocommit reads on the test thread.
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?", Integer.class, quizId));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM attempt_answers WHERE question_id IN (?,?)", Integer.class, q1, q2));
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings={"assertion", "timeout", "setup", "interruption"})
        void cleanupFailureCannotQualifyAsAnExpectedPrimaryFailure(String path) throws Exception {
            var workers = new AttemptWorkers(1);
            var rejected = assertThrows(AssertionError.class, () -> qualifyFailurePath(path, workers, true));
            assertEquals("Expected AS08 failure concealed cleanup failure", rejected.getMessage());
            Throwable primary = rejected.getCause();
            assertEquals(1, primary.getSuppressed().length);
            var cleanup = primary.getSuppressed()[0];
            assertEquals("AS08 cleanup failed", cleanup.getMessage());
            assertEquals("Injected after physical rollback", cleanup.getCause().getMessage());
            assertEquals("IR296", ((SQLException) cleanup.getCause()).getSQLState());
            assertWorkerResourcesReleased(workers);
            assertNoCommittedAttempt();
            assertEquals("active", jdbc.queryForObject("SELECT status FROM enrollments WHERE user_id=? AND course_id=?", String.class, learner, courseId));
            asLearner();
            assertTrue(at(now).start(courseId, quizId).created());
        }

        @Test void rollbackAndCloseFailuresBothSurviveCleanupAndExpectedPrimaryQualification() throws Exception {
            var workers = new AttemptWorkers(1);
            var primary = assertThrows(org.opentest4j.AssertionFailedError.class, () -> {
                try (workers) {
                    workers.blockCourseRoot();
                    workers.blocker = rollbackThenFail(workers.blocker, true);
                    workers.submit(() -> { asLearner(); return at(now).start(courseId, quizId); });
                    workers.awaitRootWait();
                    org.junit.jupiter.api.Assertions.fail("Expected primary with two cleanup faults");
                }
            });
            assertEquals(1, primary.getSuppressed().length);
            Throwable cleanup = primary.getSuppressed()[0];
            assertEquals("Injected after physical rollback", cleanup.getCause().getMessage());
            assertEquals(1, cleanup.getSuppressed().length);
            assertEquals("Injected after physical close", cleanup.getSuppressed()[0].getMessage());
            var rejected = assertThrows(AssertionError.class,
                    () -> requireExpectedFailure(org.opentest4j.AssertionFailedError.class, primary));
            assertTrue(rejected.getCause() == primary);
            assertWorkerResourcesReleased(workers);
            assertNoCommittedAttempt();
            asLearner();
            assertTrue(at(now).start(courseId, quizId).created());
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings={"beforeCommit", "beforeCompletion", "commitAdmitted", "commitFailure", "afterCommitFailure"})
        void jdbcCompletionWaitClassifiesCancellationAndCommitAdmission(String phase) throws Exception {
            var workers = new AttemptWorkers(1);
            var reachedCompletion = new java.util.concurrent.CountDownLatch(1);
            var cleanupFailure = new java.util.concurrent.atomic.AtomicReference<Throwable>();
            Thread closer = new Thread(() -> {
                try { workers.close(); } catch (Throwable failure) { cleanupFailure.set(failure); }
            }, "as08-completion-cleanup");
            boolean commitWins = phase.equals("commitAdmitted") || phase.equals("afterCommitFailure");
            boolean admissionWins = commitWins || phase.equals("commitFailure");
            boolean completionFails = phase.equals("commitFailure") || phase.equals("afterCommitFailure");
            long started = System.nanoTime();
            // This session lock deliberately blocks real JDBC after the old callback stopping check.
            try (var physicalBlocker = dataSource.getConnection()) {
                try (var statement = physicalBlocker.createStatement()) {
                    statement.setQueryTimeout(5);
                    statement.execute("SELECT pg_advisory_lock(296, 3)");
                }
                Runnable jdbcWait = () -> {
                    // Actual AttemptService.start writes are visible inside the still-pending transaction.
                    assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?", Integer.class, quizId));
                    assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM attempt_answers WHERE question_id IN (?,?)", Integer.class, q1, q2));
                    reachedCompletion.countDown();
                    jdbc.execute("SELECT pg_advisory_xact_lock(296, 3)");
                };
                Throwable primaryFailure = null;
                try {
                    if (admissionWins) workers.afterCommitAdmission = () -> {
                        jdbcWait.run();
                        if (phase.equals("commitFailure")) throw new IllegalStateException("Injected completion failure");
                    };
                    var task = workers.submit(() -> {
                        asLearner();
                        var value = at(now).start(courseId, quizId);
                        assertTrue(value.created());
                        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                            @Override public void beforeCommit(boolean readOnly) {
                                if (phase.equals("beforeCommit")) jdbcWait.run();
                            }
                            @Override public void beforeCompletion() {
                                if (phase.equals("beforeCompletion")) jdbcWait.run();
                            }
                            @Override public void afterCommit() {
                                if (phase.equals("afterCommitFailure")) throw new IllegalStateException("Injected completion failure");
                            }
                        });
                        return value;
                    });
                    assertTrue(reachedCompletion.await(5, TimeUnit.SECONDS));
                    workers.awaitRootWait();
                    assertNoCommittedAttempt();
                    assertEquals(admissionWins ? CommitAdmission.ADMITTED : CommitAdmission.PENDING,
                            workers.transactions.getFirst().admission);
                    closer.start();
                    org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(3))
                            .until(() -> workers.stopping.get() && task.isCancelled());
                    assertEquals(admissionWins ? CommitAdmission.ADMITTED : CommitAdmission.CANCELLED,
                            workers.transactions.getFirst().admission);
                    try (var statement = physicalBlocker.createStatement()) {
                        statement.setQueryTimeout(5);
                        try (var unlocked = statement.executeQuery("SELECT pg_advisory_unlock(296, 3)")) {
                            assertTrue(unlocked.next()); assertTrue(unlocked.getBoolean(1));
                        }
                    }
                    closer.join(12000);
                    assertFalse(closer.isAlive(), "AS08 cleanup did not terminate");
                    if (completionFails) {
                        assertTrue(cleanupFailure.get() instanceof IllegalStateException);
                        assertEquals("AS08 cleanup failed", cleanupFailure.get().getMessage());
                        assertEquals("Injected completion failure", cleanupFailure.get().getCause().getMessage());
                    } else assertNull(cleanupFailure.get(), () -> "Cleanup failed: " + cleanupFailure.get());
                    var outcome = workers.transactions.getFirst();
                    assertEquals(commitWins ? TransactionSynchronization.STATUS_COMMITTED : TransactionSynchronization.STATUS_ROLLED_BACK,
                            outcome.completion);
                    System.out.println("AS08_COMPLETION phase=" + phase + " admission=" + outcome.admission
                            + " completion=" + outcome.completion + " cancelled=" + task.isCancelled()
                            + " cleanupFailed=" + (cleanupFailure.get() != null)
                            + " attempts=" + jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?", Integer.class, quizId));
                } catch (Exception | Error failure) {
                    primaryFailure = failure;
                    throw failure;
                } finally {
                    // Release before waiting, and retain every cleanup error if an assertion already failed.
                    List<Throwable> secondary = new ArrayList<>();
                    try (var statement = physicalBlocker.createStatement()) {
                        statement.setQueryTimeout(5);
                        statement.execute("SELECT pg_advisory_unlock_all()");
                    } catch (Throwable failure) { secondary.add(failure); }
                    try {
                        if (closer.getState() == Thread.State.NEW) workers.close();
                        else { closer.join(12000); assertFalse(closer.isAlive()); }
                    } catch (Throwable failure) {
                        if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
                        secondary.add(failure);
                    }
                    if (primaryFailure != null) {
                        if (cleanupFailure.get() != null) secondary.add(cleanupFailure.get());
                        secondary.forEach(primaryFailure::addSuppressed);
                    } else if (!secondary.isEmpty()) {
                        var failure = new IllegalStateException("AS08 race resource cleanup failed", secondary.getFirst());
                        secondary.stream().skip(1).forEach(failure::addSuppressed);
                        throw failure;
                    }
                }
            }
            assertTrue(System.nanoTime() - started < TimeUnit.SECONDS.toNanos(15));
            assertWorkerResourcesReleased(workers);
            // Also prove that the blocker session returned to the pool without an advisory lock.
            try (var probe = dataSource.getConnection(); var statement = probe.createStatement()) {
                statement.setQueryTimeout(5);
                try (var result = statement.executeQuery("SELECT pg_try_advisory_xact_lock(296, 3)")) {
                    assertTrue(result.next()); assertTrue(result.getBoolean(1));
                }
            }
            if (commitWins) {
                assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?", Integer.class, quizId));
                assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM attempt_answers WHERE question_id IN (?,?)", Integer.class, q1, q2));
                asLearner();
                assertFalse(at(now).start(courseId, quizId).created());
            } else {
                assertNoCommittedAttempt();
                asLearner();
                assertTrue(at(now).start(courseId, quizId).created()); // Root is available to a subsequent valid operation.
            }
        }

        @Test void concurrentStartsAreIdempotentAndOnlyCommittedRetakesAdvanceTheNumber() throws Exception {
            try (var workers=new AttemptWorkers(2)) {
                var barrier=new java.util.concurrent.CyclicBarrier(2);
                java.util.concurrent.Callable<com.codemastery.modules.assessment.application.service.AttemptService.StartOutcome> call=()->{
                    asLearner(); try {barrier.await(5,TimeUnit.SECONDS);return at(now).start(courseId,quizId);}
                    finally {org.springframework.security.core.context.SecurityContextHolder.clearContext();}
                };
                var a=workers.submit(call);var b=workers.submit(call);
                var first=awaitWorker(a,10,TimeUnit.SECONDS);var second=awaitWorker(b,10,TimeUnit.SECONDS);
                assertEquals(first.attempt().attemptId(),second.attempt().attemptId());
                assertTrue(first.created()!=second.created());
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?",Integer.class,quizId));
                asLearner();
                var result=at(now.plusSeconds(1)).submit(courseId,quizId,first.attempt().attemptId(),answers(true));
                assertEquals(new BigDecimal("50.00"),result.scorePercentage());
                assertEquals(2,at(now.plusSeconds(2)).start(courseId,quizId).attempt().attemptNumber());
                asOwner();
                assertTrue(live.hasSubmittedAttempts(courseId));
                assertThrows(com.codemastery.common.exception.BusinessRuleException.class,
                        ()->quizService.update(courseId,quizId,new QuizService.QuizInput("Changed","practice",60,List.of(q1))));
            }
        }

        @Test void exactDeadlineAndLogicalExpiryUseOnlyTheLastCommittedSavedMasks() {
            asLearner();var attempt=at(now).start(courseId,quizId).attempt();
            at(now.plusSeconds(59).plusNanos(999999000)).saveAnswers(courseId,quizId,attempt.attemptId(),answers(true));
            assertThrows(com.codemastery.common.exception.BusinessRuleException.class,
                    ()->at(attempt.expiresAt()).saveAnswers(courseId,quizId,attempt.attemptId(),answers(false)));
            assertThrows(com.codemastery.common.exception.BusinessRuleException.class,
                    ()->at(attempt.expiresAt()).submit(courseId,quizId,attempt.attemptId(),answers(false)));
            // No identity/publication/membership is needed by internal persisted-overdue cleanup.
            jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?",courseId);
            jdbc.update("UPDATE quizzes SET publication_status='hidden' WHERE id=?",quizId);
            jdbc.update("UPDATE enrollments SET status='left' WHERE user_id=?",learner);
            jdbc.update("UPDATE users SET account_status='locked' WHERE id=?",learner);
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
            at(now.plusSeconds(3600)).finalizeExpired(attempt.attemptId());
            at(now.plusSeconds(3601)).finalizeExpired(attempt.attemptId());
            asOwner();var result=snapshot(()->live.readOwnedResult(courseId,quizId,attempt.attemptId()));
            assertEquals(attempt.expiresAt(),result.submittedAt());assertEquals(new BigDecimal("50.00"),result.scorePercentage());
            assertArrayEquals(new Boolean[]{true,false},attemptRepository.findAnswersInPositionOrder(attempt.attemptId()).getFirst().selected_options());
        }

        @Test void failureAfterFlushedAnswerWritesRollsBackMasksScoreAndTerminalTime() {
            asLearner();var attempt=at(now).start(courseId,quizId).attempt();
            com.codemastery.modules.assessment.infrastructure.persistence.repository.AttemptRepositoryImpl target =
                    org.springframework.test.util.AopTestUtils.getUltimateTargetObject(attemptRepository);
            var spy=org.mockito.Mockito.spy(target);
            org.mockito.Mockito.doAnswer(call->{ call.callRealMethod();throw new IllegalStateException("Injected after flush");})
                    .when(spy).updateAnswers(org.mockito.ArgumentMatchers.anyList());
            var failing=new com.codemastery.modules.assessment.application.service.AttemptService(spy,quizRepository,grading,access,identities,
                    guard,skillGraph,java.time.Clock.fixed(now.plusSeconds(1),java.time.ZoneOffset.UTC), eventBusContext);
            assertThrows(IllegalStateException.class,()->failing.submit(courseId,quizId,attempt.attemptId(),answers(true)));
            Attempt persisted=attemptRepository.findById(attempt.attemptId()).orElseThrow();
            assertNull(persisted.submitted_at());assertNull(persisted.score_percentage());
            for (var answer:attemptRepository.findAnswersInPositionOrder(attempt.attemptId())) {
                assertArrayEquals(new Boolean[]{false,false},answer.selected_options());assertNull(answer.is_correct());
            }
            assertEquals(new BigDecimal("50.00"),at(now.plusSeconds(2)).submit(courseId,quizId,attempt.attemptId(),answers(true)).scorePercentage());
        }

        @Test void missingCapturedRowsAndIncorrectStoredGradingNeverBecomePartialResults() {
            asLearner();var attempt=at(now).start(courseId,quizId).attempt();
            jdbc.update("DELETE FROM attempt_answers WHERE attempt_id=? AND question_id=?",attempt.attemptId(),q2);
            assertThrows(IllegalStateException.class,()->at(now.plusSeconds(1)).submit(courseId,quizId,attempt.attemptId(),
                    new com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput(List.of(
                    new com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput(q1,List.of(true,false))))));
            assertNull(attemptRepository.findById(attempt.attemptId()).orElseThrow().submitted_at());
            assertThrows(IllegalStateException.class,()->at(now.plusSeconds(60)).finalizeExpired(attempt.attemptId()));
        }

        @Test void keysetPassContinuesPastAPoisonedFirstCandidateAcrossMultiplePages() {
            asLearner();var first=at(now).start(courseId,quizId).attempt();
            UUID secondQuiz=UUID.randomUUID(),thirdQuiz=UUID.randomUUID();addQuiz(secondQuiz,"practice");addQuiz(thirdQuiz,"test");
            var second=at(now.plusSeconds(1)).start(courseId,secondQuiz).attempt();
            var third=at(now.plusSeconds(2)).start(courseId,thirdQuiz).attempt();
            jdbc.update("DELETE FROM attempt_answers WHERE attempt_id=? AND question_id=?",first.attemptId(),q2);
            var scheduler=new com.codemastery.modules.assessment.application.scheduler.AttemptAutoSubmitScheduler(
                    attemptRepository,at(now.plusSeconds(100)),1000,1,java.time.Clock.fixed(now.plusSeconds(100),java.time.ZoneOffset.UTC));
            assertEquals(2,scheduler.runPass());
            assertNull(attemptRepository.findById(first.attemptId()).orElseThrow().submitted_at());
            assertEquals(second.expiresAt(),attemptRepository.findById(second.attemptId()).orElseThrow().submitted_at());
            assertEquals(third.expiresAt(),attemptRepository.findById(third.attemptId()).orElseThrow().submitted_at());
        }

        @Test void learnerAdmissionIsRecheckedAfterWaitingForThePhysicalCourseRoot() throws Exception {
            try (var worker=new AttemptWorkers(1)) {
                var blocker=worker.blockCourseRoot();
                var waiting=worker.submit(()->{asLearner();try {return at(now).start(courseId,quizId);}
                    finally {org.springframework.security.core.context.SecurityContextHolder.clearContext();}});
                // Observe the real lock wait rather than timing a sleep.
                worker.awaitRootWait();
                try(var statement=blocker.prepareStatement("UPDATE enrollments SET status='left' WHERE user_id=?")) {statement.setObject(1,learner);statement.executeUpdate();}
                blocker.commit();
                var failure=assertThrows(java.util.concurrent.ExecutionException.class,()->awaitWorker(waiting,10,TimeUnit.SECONDS));
                assertTrue(failure.getCause() instanceof org.springframework.security.access.AccessDeniedException);
                assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?",Integer.class,quizId));
            }
        }

        @Test void manualSaveAndExpiryRacesProduceOneImmutableTerminalResult() throws Exception {
            asLearner();var attempt=at(now).start(courseId,quizId).attempt();
            try(var workers=new AttemptWorkers(3)) {
                var barrier=new java.util.concurrent.CyclicBarrier(3);
                var manual=workers.submit(()->{asLearner();try {barrier.await(5,TimeUnit.SECONDS);
                    return at(now.plusSeconds(59)).submit(courseId,quizId,attempt.attemptId(),answers(true));
                    }finally {org.springframework.security.core.context.SecurityContextHolder.clearContext();}});
                var save=workers.submitWithoutTransaction(()->{asLearner();try {barrier.await(5,TimeUnit.SECONDS);
                    try {workers.inTransaction(()->{at(now.plusSeconds(59)).saveAnswers(courseId,quizId,attempt.attemptId(),answers(false));return null;});}
                    catch(com.codemastery.common.exception.BusinessRuleException terminal) {assertEquals(org.springframework.http.HttpStatus.CONFLICT,terminal.getStatus());}
                    return null;
                    }finally {org.springframework.security.core.context.SecurityContextHolder.clearContext();}});
                var expiry=workers.submit(()->{barrier.await(5,TimeUnit.SECONDS);at(attempt.expiresAt()).finalizeExpired(attempt.attemptId());return null;});
                var manualResult=awaitWorker(manual,10,TimeUnit.SECONDS);awaitWorker(save,10,TimeUnit.SECONDS);awaitWorker(expiry,10,TimeUnit.SECONDS);
                asLearner();var repeated=at(now.plusSeconds(61)).submit(courseId,quizId,attempt.attemptId(),answers(false));
                assertEquals(manualResult,repeated);
                assertTrue(Set.of(now.plusSeconds(59),attempt.expiresAt()).contains(repeated.submittedAt()));
                assertEquals(repeated.scorePercentage(),snapshot(()->live.readResult(courseId,quizId,attempt.attemptId())).scorePercentage());
            }
        }

        @Test void firstAttemptRereadsDefinitionsCommittedByTheRootHolder() throws Exception {
            // AS06's authoring fixture is canonical 1..N; separate AS08 cases retain legacy gaps.
            jdbc.update("UPDATE quiz_questions SET position=2 WHERE quiz_id=? AND question_id=?",quizId,q2);
            try(var worker=new AttemptWorkers(1)) {
                asOwner();
                java.util.concurrent.atomic.AtomicReference<java.util.concurrent.Future<com.codemastery.modules.assessment.application.service.AttemptService.StartOutcome>> waiting=
                        new java.util.concurrent.atomic.AtomicReference<>();
                guard.withCourseConfigurationWrite(courseId,()->{
                    waiting.set(worker.submit(()->{asLearner();try{return at(now).start(courseId,quizId);}
                        finally{org.springframework.security.core.context.SecurityContextHolder.clearContext();}}));
                    worker.awaitRootWait();
                    quizService.publish(courseId,quizId,false);
                    quizService.update(courseId,quizId,new QuizService.QuizInput("Replacement","test",120,List.of(q2)));
                    quizService.publish(courseId,quizId,true);
                    return null;
                });
                var captured=awaitWorker(waiting.get(),10,TimeUnit.SECONDS).attempt();
                assertEquals(List.of(q2),captured.questions().stream().map(com.codemastery.modules.assessment.application.service.AttemptService.AttemptQuestionView::questionId).toList());
                assertEquals(now.plusSeconds(120),captured.expiresAt());
            }
        }

        @Test void explicitStatementDeadlineRollsBackAWaitingAttemptAndReleasesItsConnection() throws Exception {
            try(var worker=new AttemptWorkers(1)) {
                var blocker=worker.blockCourseRoot();
                var waiting=worker.submit(()->{asLearner();try{
                    TransactionTemplate tx=new TransactionTemplate(transactionManager);tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
                    return tx.execute(status->{jdbc.execute("SET LOCAL statement_timeout='1000ms'");return at(now).start(courseId,quizId);});
                    }finally{org.springframework.security.core.context.SecurityContextHolder.clearContext();}});
                var failure=assertThrows(java.util.concurrent.ExecutionException.class,()->awaitWorker(waiting,5,TimeUnit.SECONDS));
                assertTrue(failure.getCause() instanceof org.springframework.dao.DataAccessException);
                assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM attempts WHERE quiz_id=?",Integer.class,quizId));
                blocker.rollback();asLearner();assertTrue(at(now).start(courseId,quizId).created());
            }
        }

        void terminal(UUID quiz,int number,Instant start,Instant submitted,boolean first,boolean second) {
            UUID attempt=UUID.randomUUID();
            jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)",attempt,learner,quiz,number,
                    java.time.OffsetDateTime.ofInstant(start,java.time.ZoneOffset.UTC),java.time.OffsetDateTime.ofInstant(start.plusSeconds(60),java.time.ZoneOffset.UTC),
                    java.time.OffsetDateTime.ofInstant(submitted,java.time.ZoneOffset.UTC),BigDecimal.valueOf((first?50:0)+(second?50:0)));
            jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,1,ARRAY[?,false],?)",UUID.randomUUID(),attempt,q1,first,first);
            jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,3,ARRAY[?,false],?)",UUID.randomUUID(),attempt,q2,second,second);
        }

        @Test void diagnosticOfferStartResumeExpiryAndOneTimeCompletionShareTheApprovedGate() {
            UUID diagnostic=UUID.randomUUID(),other=UUID.randomUUID();addQuiz(diagnostic,"diagnostic");addQuiz(other,"diagnostic");
            jdbc.update("UPDATE quizzes SET title='A diagnostic' WHERE id=?",diagnostic);
            jdbc.update("UPDATE quizzes SET title='Z diagnostic' WHERE id=?",other);
            asLearner();assertEquals(diagnostic,snapshot(()->live.readMyPlacementQuizId(courseId)));
            var started=at(now).start(courseId,diagnostic).attempt();
            assertFalse(at(now.plusSeconds(1)).start(courseId,diagnostic).created());
            assertEquals(diagnostic,snapshot(()->live.readMyPlacementQuizId(courseId)));
            assertThrows(com.codemastery.common.exception.BusinessRuleException.class,()->at(now.plusSeconds(1)).start(courseId,other));
            var overdue=at(now.plusSeconds(60));
            assertNull(snapshot(()->overdue.readMyPlacementQuizId(courseId)));
            assertThrows(com.codemastery.common.exception.BusinessRuleException.class,()->overdue.start(courseId,diagnostic));
            overdue.finalizeExpired(started.attemptId());
            assertNull(snapshot(()->live.readMyPlacementQuizId(courseId)));
            assertThrows(com.codemastery.common.exception.BusinessRuleException.class,()->at(now.plusSeconds(61)).start(courseId,diagnostic));
        }

        @Test void concurrentDifferentDiagnosticStartsCaptureOnlyOneQuizForTheLearner() throws Exception {
            UUID first=UUID.randomUUID(),second=UUID.randomUUID();addQuiz(first,"diagnostic");addQuiz(second,"diagnostic");
            try(var workers=new AttemptWorkers(2)) {
                var barrier=new java.util.concurrent.CyclicBarrier(2);
                java.util.function.Function<UUID,java.util.concurrent.Callable<Boolean>> call=id->()->{
                    asLearner();try {barrier.await(5,TimeUnit.SECONDS);workers.inTransaction(()->at(now).start(courseId,id));return true;}
                    catch(com.codemastery.common.exception.BusinessRuleException conflict){assertEquals(org.springframework.http.HttpStatus.CONFLICT,conflict.getStatus());return false;}
                    finally{org.springframework.security.core.context.SecurityContextHolder.clearContext();}};
                var a=workers.submitWithoutTransaction(call.apply(first));var b=workers.submitWithoutTransaction(call.apply(second));
                assertTrue(awaitWorker(a,10,TimeUnit.SECONDS)!=awaitWorker(b,10,TimeUnit.SECONDS));
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM attempts WHERE user_id=?",Integer.class,learner));
            }
        }

        @Test void missingFrozenMembershipCannotSilentlyTurnCapturedEvidenceIntoUnknown() {
            asLearner();var attempt=at(now).start(courseId,quizId).attempt();
            at(now.plusSeconds(1)).submit(courseId,quizId,attempt.attemptId(),answers(true));
            jdbc.update("DELETE FROM quiz_questions WHERE quiz_id=?",quizId);
            assertThrows(IllegalStateException.class,()->snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))));
        }

        @Test void admittedSelfEvidenceNeverAcceptsAnotherRoleOrLeftMembershipAndAncestryIsNotAnOpenRead() {
            assertThrows(IllegalStateException.class,()->skillGraph.requireAssessmentSkillsInCourse(courseId,Set.of(skillId)));
            asOwner();
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    ()->snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))));
            asLearner();
            jdbc.update("UPDATE enrollments SET status='left' WHERE user_id=?",learner);
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    ()->snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))));
            assertThrows(IllegalStateException.class,()->snapshot(()->{skillGraph.requireAssessmentSkillsInCourse(courseId,Set.of(UUID.randomUUID()));return null;}));
        }

        @Test void tupleTieBreakersHiddenQuizzesDiagnosticsAndPairAveragesKeepTheirDistinctSemantics() {
            UUID highQuiz=UUID.fromString("ffffffff-ffff-ffff-ffff-fffffffffff0"),diagnostic=UUID.randomUUID();
            addQuiz(highQuiz,"test");addQuiz(diagnostic,"diagnostic");
            terminal(quizId,1,now,now.plusSeconds(10),false,false);
            terminal(highQuiz,1,now,now.plusSeconds(10),true,true);
            terminal(highQuiz,2,now,now.plusSeconds(10),true,false);
            asLearner();
            var latest=snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))).bySkill().get(skillId);
            assertEquals(highQuiz,latest.quizId());assertEquals(2,latest.attemptNumber());
            terminal(quizId,2,now.plusSeconds(1),now.plusSeconds(10),false,false);
            assertEquals(quizId,snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))).bySkill().get(skillId).quizId());
            terminal(diagnostic,1,now.plusSeconds(2),now.plusSeconds(11),true,true);
            jdbc.update("UPDATE quizzes SET publication_status='hidden' WHERE course_id=?",courseId);
            assertEquals(diagnostic,snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))).bySkill().get(skillId).quizId());
            var outcome=snapshot(()->live.readQuizOutcome(courseId,Set.of(learner)));
            assertEquals(2,outcome.scoredLearnerQuizPairs());assertEquals(new BigDecimal("25.00"),outcome.averageQuizScore());
            assertEquals(0,snapshot(()->live.readQuizOutcome(courseId,Set.of(foreignLearner))).scoredLearnerQuizPairs());
        }

        @Test void submissionMarkerIsBoundOnlyToThisCallbackThreadCourseAndPhysicalTransaction() {
            asLearner();var attempt=at(now).start(courseId,quizId).attempt();
            var observed=new java.util.concurrent.atomic.AtomicBoolean();
            var inspector=new com.codemastery.modules.assessment.application.service.QuizGradingService(){
                @Override public Grade grade(List<GradingItem> items) {
                    assertTrue(live.readLatestSkillEvidence(courseId,learner,Set.of(skillId)).bySkill().isEmpty());
                    assertThrows(IllegalStateException.class,()->live.readLatestSkillEvidence(UUID.randomUUID(),learner,Set.of(skillId)));
                    TransactionTemplate fresh=new TransactionTemplate(transactionManager);
                    fresh.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
                    fresh.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
                    assertThrows(IllegalStateException.class,()->fresh.execute(status->live.readLatestSkillEvidence(courseId,learner,Set.of(skillId))));
                    try(var worker=new AttemptWorkers(1)) {
                        var failure=assertThrows(java.util.concurrent.ExecutionException.class,()->awaitWorker(worker.submitWithoutTransaction(
                                ()->live.readLatestSkillEvidence(courseId,learner,Set.of(skillId))),5,TimeUnit.SECONDS));
                        assertTrue(failure.getCause() instanceof IllegalStateException);
                    }
                    observed.set(true);return super.grade(items);
                }
            };
            var service=new com.codemastery.modules.assessment.application.service.AttemptService(attemptRepository,quizRepository,inspector,
                    access,identities,guard,skillGraph,java.time.Clock.fixed(now.plusSeconds(1),java.time.ZoneOffset.UTC), eventBusContext);
            service.submit(courseId,quizId,attempt.attemptId(),answers(true));assertTrue(observed.get());
            assertThrows(IllegalStateException.class,()->live.readLatestSkillEvidence(courseId,learner,Set.of(skillId)));
        }

        @Test void realRuntimeMatrixPermitsOnlyTheImplementedAttemptOperations() throws Exception {
            String role="as08_"+UUID.randomUUID().toString().replace("-", "");
            jdbc.execute("CREATE ROLE "+role+" NOLOGIN");
            try {
                jdbc.execute("GRANT USAGE ON SCHEMA public TO "+role);
                String script=java.nio.file.Files.readString(java.nio.file.Path.of("..","infrastructure","vm","deploy.sh"));
                String matrix=script.split("RUNTIME_PRIVILEGE_MATRIX='\n",2)[1].split("\n'",2)[0];
                for(String line:matrix.split("\n")) {
                    String[] fields=line.trim().split("\\s+");
                    if(!fields[1].equals("-")) jdbc.execute("GRANT "+fields[1]+" ON TABLE public."+fields[0]+" TO "+role);
                    if(!fields[2].equals("-")) jdbc.execute("GRANT "+fields[2].replace('+',',')+" ON TABLE public."+fields[0]+" TO "+role);
                }
                asLearner();TransactionTemplate tx=new TransactionTemplate(transactionManager);
                tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
                var attempt=tx.execute(status->{jdbc.execute("SET LOCAL ROLE "+role);return at(now).start(courseId,quizId).attempt();});
                var result=tx.execute(status->{jdbc.execute("SET LOCAL ROLE "+role);return at(now.plusSeconds(1)).submit(courseId,quizId,attempt.attemptId(),answers(true));});
                assertEquals(new BigDecimal("50.00"),result.scorePercentage());
                TransactionTemplate report=new TransactionTemplate(transactionManager);report.setReadOnly(true);
                report.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
                var outcome=report.execute(status->{jdbc.execute("SET LOCAL ROLE "+role);
                    return live.readQuizOutcome(courseId,Set.of(learner,foreignLearner));}); // AS17 CT13 read under r15
                assertEquals(new com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome(
                        courseId,1L,new BigDecimal("50.00")),outcome);
                for(String forbidden:List.of("UPDATE public.attempts SET expires_at=expires_at WHERE false",
                        "UPDATE public.attempt_answers SET question_id=question_id WHERE false",
                        "DELETE FROM public.attempts WHERE false", "DELETE FROM public.attempt_answers WHERE false")) {
                    var failure=assertThrows(org.springframework.dao.DataAccessException.class,
                            ()->tx.execute(status->{jdbc.execute("SET LOCAL ROLE "+role);jdbc.execute(forbidden);return null;}));
                    assertTrue(failure.getMostSpecificCause() instanceof java.sql.SQLException sql && "42501".equals(sql.getSQLState()));
                }
            } finally {
                jdbc.execute("DROP OWNED BY "+role);jdbc.execute("DROP ROLE "+role);
            }
        }

        @Test void incompatibleOuterTransactionsAndStartOrSaveDoNotGrantEvidenceExecution() {
            asLearner();TransactionTemplate rr=new TransactionTemplate(transactionManager);rr.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            assertThrows(IllegalStateException.class,()->rr.execute(status->at(now).start(courseId,quizId)));
            assertThrows(IllegalStateException.class,()->live.readLatestSkillEvidence(courseId,learner,Set.of(skillId)));
            guard.withLearnerAssessmentWrite(courseId,()->{
                assertThrows(IllegalStateException.class,()->live.readLatestSkillEvidence(courseId,learner,Set.of(skillId)));return null;});
            assertThrows(org.springframework.transaction.IllegalTransactionStateException.class,()->live.readQuizOutcome(courseId,Set.of(learner)));
            assertThrows(org.springframework.transaction.IllegalTransactionStateException.class,()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId)));
        }

        @Test void latestEvidenceAndReportingUseAuthoritativeTupleCountsAndLatestPairMean() {
            asLearner();var a=at(now).start(courseId,quizId).attempt();at(now.plusSeconds(1)).submit(courseId,quizId,a.attemptId(),answers(true));
            var b=at(now.plusSeconds(2)).start(courseId,quizId).attempt();at(now.plusSeconds(3)).submit(courseId,quizId,b.attemptId(),answers(false));
            var evidence=snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId,UUID.randomUUID())));
            assertEquals(Set.of(skillId),evidence.bySkill().keySet());assertEquals(b.attemptId(),evidence.bySkill().get(skillId).attemptId());
            assertEquals(0,evidence.bySkill().get(skillId).correctCount());assertEquals(2,evidence.bySkill().get(skillId).totalCount());
            var outcome=snapshot(()->live.readQuizOutcome(courseId,Set.of(learner)));
            assertEquals(1,outcome.scoredLearnerQuizPairs());assertEquals(new BigDecimal("0.00"),outcome.averageQuizScore());
            assertNull(snapshot(()->live.readQuizOutcome(courseId,Set.of())).averageQuizScore());
            jdbc.update("UPDATE attempt_answers SET is_correct=true WHERE attempt_id=? AND question_id=?",b.attemptId(),q1);
            assertThrows(IllegalStateException.class,()->snapshot(()->live.readMyLatestSkillEvidence(courseId,Set.of(skillId))));
        }

        @Test void httpSecurityClosedBodiesNoStoreAndResultConfidentialityUseTheRealStack() throws Exception {
            var mvc=org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(web)
                    .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity()).build();
            String path="/api/courses/"+courseId+"/quizzes/"+quizId+"/attempts";
            String learnerToken=bearer(learner),ownerToken=bearer(owner),foreignToken=bearer(foreignLearner),adminToken=bearer(admin);
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isUnauthorized())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control","no-store"));
            for(String token:List.of(ownerToken,adminToken)) mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                    .header("Authorization","Bearer "+token)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
            var started=mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path).header("Authorization","Bearer "+learnerToken))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated()).andReturn();
            var json=tools.jackson.databind.json.JsonMapper.builder().build();String id=json.readTree(started.getResponse().getContentAsString()).get("attemptId").asString();
            String valid="{\"answers\":[{\"questionId\":\""+q1+"\",\"selectedOptions\":[true,false]},{\"questionId\":\""+q2+"\",\"selectedOptions\":[false,false]}]}";
            for(String body:List.of(valid+" {}",valid.replace("{\"answers\":","{\"answers\":[],\"answers\":"),
                    valid.replace("true","\"true\""),valid.replace(q1.toString(),"1-1-1-1-1"),valid.replace(q2.toString(),q1.toString()),
                    valid.replace("true","null"))) {
                mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(path+"/"+id+"/answers")
                        .header("Authorization","Bearer "+learnerToken).contentType("application/json").content(body))
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest())
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control","no-store"));
            }
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path+"/"+id).header("Authorization","Bearer "+foreignToken))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isNotFound());
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path+"/"+id+"/submission")
                    .header("Authorization","Bearer "+learnerToken).contentType("application/json").content(valid))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.scorePercentage").value(50))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.answers[0].correctOptions").doesNotExist());
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path+"?size=1&page=0&page=1").header("Authorization","Bearer "+learnerToken))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
            jdbc.update("UPDATE users SET account_status='locked' WHERE id=?",learner);
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+learnerToken))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isUnauthorized());
        }

        @Test void admittedEvidenceAndPagesExecuteWithOnlyExistingCt17ReadPrivileges() {
            terminal(quizId, 1, now, now.plusSeconds(1), true, false);
            String role = "as16_read_" + UUID.randomUUID().toString().replace("-", "");
            jdbc.execute("CREATE ROLE " + role + " NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
            try {
                jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
                // A SELECT-only subset of deploy.sh's unchanged CT17 matrix, including the r15 rows.
                jdbc.execute("GRANT SELECT ON public.courses, public.enrollments, public.chapters, public.lessons, "
                        + "public.learning_materials, public.skills, public.quizzes, public.questions, "
                        + "public.quiz_questions, public.attempts, public.attempt_answers TO " + role);
                asOwner();
                snapshot(() -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                    assertEquals(1L, live.listLearnerAttemptsForOwner(courseId, learner, 0, 20).totalElements());
                    assertEquals(new BigDecimal("50.00"), live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId))
                            .bySkill().get(skillId).scorePercentage());
                    return null;
                });
                asLearner();
                snapshot(() -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    assertEquals(new BigDecimal("50.00"), live.readMyLatestSkillEvidence(courseId, Set.of(skillId))
                            .bySkill().get(skillId).scorePercentage());
                    return null;
                });
            } finally {
                jdbc.execute("DROP OWNED BY " + role);
                jdbc.execute("DROP ROLE " + role);
            }
        }

        @Test void ownerReadsRejectActualIncompatibleTransactionsBeforeCourseAdmission() {
            // Use an absent Course to prove the transaction guard precedes even the CT03 lookup.
            UUID absent = UUID.randomUUID();
            asOwner();
            for (int isolation : List.of(TransactionDefinition.ISOLATION_READ_COMMITTED,
                    TransactionDefinition.ISOLATION_REPEATABLE_READ, TransactionDefinition.ISOLATION_SERIALIZABLE)) {
                for (boolean readOnly : List.of(false, true)) {
                    if (readOnly && isolation == TransactionDefinition.ISOLATION_REPEATABLE_READ) continue;
                    TransactionTemplate tx = new TransactionTemplate(transactionManager);
                    tx.setReadOnly(readOnly);
                    tx.setIsolationLevel(isolation);
                    tx.executeWithoutResult(status -> {
                        status.setRollbackOnly(); // Expected proxied denials mark the caller transaction for rollback.
                        assertThrows(IllegalStateException.class,
                                () -> live.readOwnedLatestSkillEvidence(absent, learner, Set.of(skillId)));
                        assertThrows(IllegalStateException.class,
                                () -> live.listLearnerAttemptsForOwner(absent, learner, 0, 20));
                        assertThrows(IllegalStateException.class,
                                () -> live.readMyLatestSkillEvidence(absent, Set.of(skillId)));
                    });
                }
            }
        }

        @Test void ownerReadsScopeBothLearnerAndCourseAndKeepEmptyPageMetadata() {
            terminal(quizId, 1, now, now.plusSeconds(1), true, false);
            asOwner();
            assertEquals(1L, snapshot(() -> live.listLearnerAttemptsForOwner(courseId, learner, 0, 20)).totalElements());
            var empty = snapshot(() -> live.listLearnerAttemptsForOwner(courseId, foreignLearner, 0, 20));
            assertTrue(empty.content().isEmpty());
            assertEquals(0L, empty.totalElements());
            assertEquals(0L, empty.totalPages());
            assertTrue(snapshot(() -> live.readOwnedLatestSkillEvidence(courseId, foreignLearner, Set.of(skillId)))
                    .bySkill().isEmpty());
            var beyond = snapshot(() -> live.listLearnerAttemptsForOwner(courseId, learner, Integer.MAX_VALUE, 100));
            assertTrue(beyond.content().isEmpty());
            assertEquals(1L, beyond.totalElements());
            assertEquals(1L, beyond.totalPages());
            UUID otherCourse = UUID.randomUUID();
            jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'Other AS16','Fixture','hidden',false)",
                    otherCourse, owner);
            try {
                assertEquals(0L, snapshot(() -> live.listLearnerAttemptsForOwner(otherCourse, learner, 0, 20)).totalElements());
                assertTrue(snapshot(() -> live.readOwnedLatestSkillEvidence(otherCourse, learner, Set.of(skillId)))
                        .bySkill().isEmpty());
                jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?", courseId);
                assertEquals(1L, snapshot(() -> live.listLearnerAttemptsForOwner(courseId, learner, 0, 20)).totalElements());
                assertEquals(1, snapshot(() -> live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId)))
                        .bySkill().size());
            } finally {
                jdbc.update("DELETE FROM courses WHERE id=?", otherCourse);
            }
        }

        @Test void latestEvidenceBoundsCaptureReadsAcrossBatchBoundary() {
            var attempts = new ArrayList<UUID>();
            fixtureTransaction(() -> {
                var start = now.atOffset(java.time.ZoneOffset.UTC);
                for (int i = 0; i < 101; i++) {
                    UUID skill = UUID.randomUUID(), quiz = UUID.randomUUID();
                    UUID question = UUID.randomUUID(), attempt = UUID.randomUUID();
                    batchSkillIds.add(skill);
                    attempts.add(attempt);
                    jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Batch skill')", skill, courseId);
                    jdbc.update("INSERT INTO questions VALUES (?,?,'Q','single_choice','easy',ARRAY['A','B'],ARRAY[true,false])",
                            question, skill);
                    jdbc.update("INSERT INTO quizzes VALUES (?,?,'Quiz','test',60,'hidden')", quiz, courseId);
                    jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,3)", UUID.randomUUID(), quiz, question);
                    jdbc.update("INSERT INTO attempts VALUES (?,?,?,1,?,?,?,100)", attempt, learner, quiz,
                            start, start.plusSeconds(60), start.plusSeconds(1));
                    jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,3,ARRAY[true,false],true)",
                            UUID.randomUUID(), attempt, question);
                }
            });
            asLearner();
            // Empty input needs just admission. Each nonempty batch adds four reads after selection.
            var expectedStatements = java.util.Map.of(0, 1, 1, 6, 2, 6, 100, 6, 101, 10);
            for (int n : expectedStatements.keySet()) {
                var requested = Set.copyOf(batchSkillIds.subList(0, n));
                var sql = new ArrayList<String>();
                STATEMENTS.set(sql);
                snapshot(() -> {
                    var evidence = live.readMyLatestSkillEvidence(courseId, requested).bySkill();
                    assertEquals(requested, evidence.keySet());
                    for (int i = 0; i < n; i++) {
                        var row = evidence.get(batchSkillIds.get(i));
                        assertEquals(attempts.get(i), row.attemptId());
                        assertEquals(new BigDecimal("100.00"), row.scorePercentage());
                    }
                    var stats = entityManager.unwrap(org.hibernate.Session.class).getStatistics();
                    assertEquals(0, stats.getEntityCount(), () -> "Retained entities: " + stats.getEntityKeys());
                    return null;
                });
                STATEMENTS.remove();
                assertEquals(expectedStatements.get(n), sql.size(), sql::toString);
            }
        }

        @Test void latestEvidenceReadsDistinctCapturesTogetherAndOnlyCountsEachSkillsSelectedAttempt() {
            UUID otherSkill = UUID.randomUUID(), extra = UUID.randomUUID(), newer = UUID.randomUUID();
            fixtureTransaction(() -> {
                jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Additional skill')", otherSkill, courseId);
                jdbc.update("INSERT INTO questions VALUES (?,?,'Extra','single_choice','hard',ARRAY['A','B'],ARRAY[true,false])",
                        extra, otherSkill);
                jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,5)", UUID.randomUUID(), quizId, extra);
                terminal(quizId, 1, now, now.plusSeconds(1), true, true);
                jdbc.update("INSERT INTO attempt_answers SELECT ?,id,?,5,ARRAY[true,false],true FROM attempts WHERE quiz_id=?",
                        UUID.randomUUID(), extra, quizId);
                addQuiz(newer, "test");
                terminal(newer, 1, now.plusSeconds(2), now.plusSeconds(3), false, false);
            });
            try {
                asLearner();
                var sql = new ArrayList<String>();
                STATEMENTS.set(sql);
                var single = snapshot(() -> live.readMyLatestSkillEvidence(courseId, Set.of(otherSkill))).bySkill();
                assertEquals(Set.of(otherSkill), single.keySet());
                // CT03, candidates, Attempts with Quizzes, answers, memberships and skill ancestry.
                assertEquals(6, sql.size(), sql::toString);
                sql.clear();
                var both = snapshot(() -> live.readMyLatestSkillEvidence(courseId, Set.of(skillId, otherSkill))).bySkill();
                assertEquals(6, sql.size(), sql::toString);
                assertEquals(Set.of(skillId, otherSkill), both.keySet());
                assertEquals(single.get(otherSkill), both.get(otherSkill));
                assertEquals(quizId, both.get(otherSkill).quizId());
                assertEquals(new BigDecimal("100.00"), both.get(otherSkill).scorePercentage());
                assertEquals(newer, both.get(skillId).quizId());
                assertEquals(new BigDecimal("0.00"), both.get(skillId).scorePercentage());
                // The older capture still has to be valid in full, even for a skill won by the newer Quiz.
                assertEquals(1, jdbc.update("UPDATE attempt_answers SET is_correct=NULL WHERE attempt_id=? AND question_id=?",
                        both.get(otherSkill).attemptId(), q1));
                assertThrows(IllegalStateException.class,
                        () -> snapshot(() -> live.readMyLatestSkillEvidence(courseId, Set.of(skillId, otherSkill))));
            } finally {
                STATEMENTS.remove();
                fixtureTransaction(() -> {
                    jdbc.update("DELETE FROM attempt_answers WHERE question_id=?", extra);
                    jdbc.update("DELETE FROM quiz_questions WHERE question_id=?", extra);
                    jdbc.update("DELETE FROM questions WHERE id=?", extra);
                    jdbc.update("DELETE FROM skills WHERE id=?", otherSkill);
                });
            }
        }

        @Test void ownerEvidenceUsesPerSkillCountsHalfUpAndRejectsIncompleteAuthoritativeCapture() {
            UUID secondSkill = UUID.randomUUID(), absentSkill = UUID.randomUUID();
            UUID third = UUID.randomUUID(), fourth = UUID.randomUUID();
            for (UUID id : List.of(secondSkill, absentSkill)) {
                jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'AS16 extra')", id, courseId);
            }
            try {
                jdbc.update("INSERT INTO questions VALUES (?,?,'Third','single_choice','hard',ARRAY['A','B'],ARRAY[true,false])", third, skillId);
                jdbc.update("INSERT INTO questions VALUES (?,?,'Fourth','single_choice','easy',ARRAY['A','B'],ARRAY[true,false])", fourth, secondSkill);
                jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,4)", UUID.randomUUID(), quizId, third);
                jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,6)", UUID.randomUUID(), quizId, fourth);
                terminal(quizId, 1, now, now.plusSeconds(1), true, true);
                UUID attempt = jdbc.queryForObject("SELECT id FROM attempts WHERE quiz_id=?", UUID.class, quizId);
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,4,ARRAY[false,false],false)", UUID.randomUUID(), attempt, third);
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,6,ARRAY[false,false],false)", UUID.randomUUID(), attempt, fourth);
                jdbc.update("UPDATE attempts SET score_percentage=50.00 WHERE id=?", attempt);
                asOwner();
                var evidence = snapshot(() -> live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId, secondSkill, absentSkill)));
                assertEquals(Set.of(skillId, secondSkill), evidence.bySkill().keySet());
                assertEquals(2, evidence.bySkill().get(skillId).correctCount());
                assertEquals(3, evidence.bySkill().get(skillId).totalCount());
                assertEquals(new BigDecimal("66.67"), evidence.bySkill().get(skillId).scorePercentage());
                assertEquals(1, evidence.bySkill().get(secondSkill).totalCount());
                assertEquals(new BigDecimal("0.00"), evidence.bySkill().get(secondSkill).scorePercentage());
                assertThrows(UnsupportedOperationException.class, () -> evidence.bySkill().clear());
                for (String mutation : List.of(
                        "UPDATE attempt_answers SET is_correct=NULL WHERE attempt_id=? AND position=4",
                        "DELETE FROM attempt_answers WHERE attempt_id=? AND position=4",
                        "DELETE FROM quiz_questions WHERE quiz_id=(SELECT quiz_id FROM attempts WHERE id=?) AND position=4",
                        "UPDATE attempt_answers SET is_correct=true WHERE attempt_id=? AND position=4")) {
                    jdbc.update(mutation, attempt);
                    try {
                        assertThrows(IllegalStateException.class,
                                () -> snapshot(() -> live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId))));
                    } finally {
                        jdbc.update("DELETE FROM attempt_answers WHERE attempt_id=? AND position=4", attempt);
                        jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,4,ARRAY[false,false],false)", UUID.randomUUID(), attempt, third);
                        jdbc.update("DELETE FROM quiz_questions WHERE quiz_id=? AND position=4", quizId);
                        jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,4)", UUID.randomUUID(), quizId, third);
                    }
                }
            } finally {
                jdbc.update("DELETE FROM attempt_answers WHERE question_id=?", fourth);
                jdbc.update("DELETE FROM quiz_questions WHERE question_id=?", fourth);
                jdbc.update("DELETE FROM questions WHERE id=?", fourth);
                jdbc.update("DELETE FROM skills WHERE id IN (?,?)", secondSkill, absentSkill);
            }
        }

        @Test void ownedSkillEvidenceAndAttemptListEnforceOwnershipHiddenQuizzesOrderPagingAndSnapshotIsolation()
                throws Exception {
            UUID otherInstructor = user("instructor");
            UUID hiddenCourse = UUID.randomUUID();
            jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'Hidden AS16','Fixture','hidden',false)",
                    hiddenCourse, owner);
            try {
                // Missing caller transaction is rejected by Spring @Transactional(MANDATORY).
                asOwner();
                assertThrows(IllegalTransactionStateException.class,
                        () -> live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId)));
                assertThrows(IllegalTransactionStateException.class,
                        () -> live.listLearnerAttemptsForOwner(courseId, learner, 0, 20));

                // CT03 ownership rules: Admin 403, non-owner 403 on published / 404 on hidden, Learner 403.
                as(admin, com.codemastery.modules.auth.domain.model.Role.ADMIN);
                assertThrows(org.springframework.security.access.AccessDeniedException.class,
                        () -> snapshot(() -> live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId))));
                as(otherInstructor, com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR);
                assertThrows(org.springframework.security.access.AccessDeniedException.class,
                        () -> snapshot(() -> live.listLearnerAttemptsForOwner(courseId, learner, 0, 20)));
                assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                        () -> snapshot(() -> live.readOwnedLatestSkillEvidence(hiddenCourse, learner, Set.of(skillId))));
                asLearner();
                assertThrows(org.springframework.security.access.AccessDeniedException.class,
                        () -> snapshot(() -> live.listLearnerAttemptsForOwner(courseId, learner, 0, 20)));

                UUID visibleQuiz = UUID.fromString("10000000-0000-4000-8000-00000000b900");
                addQuiz(visibleQuiz, "practice");
                UUID hiddenQuiz = UUID.fromString("80000000-0000-4000-8000-00000000b901");
                addQuiz(hiddenQuiz, "diagnostic");
                jdbc.update("UPDATE quizzes SET title='Hidden Diag', publication_status='hidden' WHERE id=?", hiddenQuiz);

                UUID lowSubmitted = UUID.fromString("00000000-0000-4000-8000-00000000c901");
                UUID highSubmitted = UUID.fromString("ffffffff-0000-4000-8000-00000000c902");
                UUID olderSubmitted = UUID.randomUUID();
                UUID unsubmitted = UUID.randomUUID();

                Instant t1 = now.plusSeconds(10);
                Instant t2 = now.plusSeconds(20);
                jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)", olderSubmitted, learner, visibleQuiz, 1,
                        java.time.OffsetDateTime.ofInstant(now, java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(now.plusSeconds(60), java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(t1, java.time.ZoneOffset.UTC), new BigDecimal("50.00"));
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,1,ARRAY[true,false],true)", UUID.randomUUID(), olderSubmitted, q1);
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,3,ARRAY[false,false],false)", UUID.randomUUID(), olderSubmitted, q2);

                jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)", highSubmitted, learner, visibleQuiz, 2,
                        java.time.OffsetDateTime.ofInstant(now, java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(now.plusSeconds(60), java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(t2, java.time.ZoneOffset.UTC), new BigDecimal("100.00"));
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,1,ARRAY[true,false],true)", UUID.randomUUID(), highSubmitted, q1);
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,3,ARRAY[true,false],true)", UUID.randomUUID(), highSubmitted, q2);

                jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)", lowSubmitted, learner, hiddenQuiz, 1,
                        java.time.OffsetDateTime.ofInstant(now, java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(now.plusSeconds(60), java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(t2, java.time.ZoneOffset.UTC), new BigDecimal("0.00"));
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,1,ARRAY[false,false],false)", UUID.randomUUID(), lowSubmitted, q1);
                jdbc.update("INSERT INTO attempt_answers VALUES (?,?,?,3,ARRAY[false,false],false)", UUID.randomUUID(), lowSubmitted, q2);

                // Unsubmitted attempt must be ignored by both owner reads.
                jdbc.update("INSERT INTO attempts (id,user_id,quiz_id,attempt_number,started_at,expires_at) VALUES (?,?,?,3,?,?)",
                        unsubmitted, learner, visibleQuiz,
                        java.time.OffsetDateTime.ofInstant(t2, java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(t2.plusSeconds(60), java.time.ZoneOffset.UTC));

                asOwner();
                try (var worker = new AttemptWorkers(1)) {
                    TransactionTemplate rr = new TransactionTemplate(transactionManager);
                    rr.setReadOnly(true);
                    rr.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
                    rr.executeWithoutResult(status -> {
                        assertEquals("repeatable read", jdbc.queryForObject("SHOW transaction_isolation", String.class));
                        assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
                        var evidence = live.readOwnedLatestSkillEvidence(
                                courseId, learner, Set.of(skillId, UUID.randomUUID()));
                        assertEquals(Set.of(skillId), evidence.bySkill().keySet());
                        // hiddenQuiz (8000...) beats visibleQuiz by CAST(quiz_id AS text) COLLATE "C".
                        assertEquals(lowSubmitted, evidence.bySkill().get(skillId).attemptId());
                        assertEquals(new BigDecimal("0.00"), evidence.bySkill().get(skillId).scorePercentage());

                        var page0 = live.listLearnerAttemptsForOwner(courseId, learner, 0, 2);
                        assertEquals(3L, page0.totalElements());
                        assertEquals(2L, page0.totalPages());
                        assertEquals(List.of(
                                new com.codemastery.modules.assessment.application.service.AttemptService.LearnerAttemptSummary(
                                        lowSubmitted, hiddenQuiz, "Hidden Diag", "diagnostic", 1, t2, new BigDecimal("0.00")),
                                new com.codemastery.modules.assessment.application.service.AttemptService.LearnerAttemptSummary(
                                        highSubmitted, visibleQuiz, "Timed quiz", "practice", 2, t2, new BigDecimal("100.00"))),
                                page0.content());

                        var page1 = live.listLearnerAttemptsForOwner(courseId, learner, 1, 2);
                        assertEquals(List.of(
                                new com.codemastery.modules.assessment.application.service.AttemptService.LearnerAttemptSummary(
                                        olderSubmitted, visibleQuiz, "Timed quiz", "practice", 1, t1, new BigDecimal("50.00"))),
                                page1.content());

                        // Concurrent committed attempt remains invisible inside the active REPEATABLE READ snapshot.
                        try {
                            awaitWorker(worker.submit(() -> {
                                terminal(visibleQuiz, 4, t1, t2.plusSeconds(30), true, true);
                                return null;
                            }), 10, TimeUnit.SECONDS);
                        } catch (Exception e) {
                            throw new IllegalStateException(e);
                        }
                        assertEquals(3L, live.listLearnerAttemptsForOwner(courseId, learner, 0, 20).totalElements());
                        assertEquals(page0, live.listLearnerAttemptsForOwner(courseId, learner, 0, 2));
                        assertEquals(evidence, live.readOwnedLatestSkillEvidence(courseId, learner, evidence.bySkill().keySet()));
                    });
                }
                assertEquals(4L, snapshot(() -> live.listLearnerAttemptsForOwner(courseId, learner, 0, 20)).totalElements());
                assertEquals(4, snapshot(() -> live.readOwnedLatestSkillEvidence(courseId, learner, Set.of(skillId)))
                        .bySkill().get(skillId).attemptNumber());
            } finally {
                jdbc.update("DELETE FROM courses WHERE id=?", hiddenCourse);
                jdbc.update("DELETE FROM users WHERE id=?", otherInstructor);
            }
        }

        @Autowired
        private org.springframework.context.ConfigurableApplicationContext eventBusContext;

        /** A scoped producer probe, never a production subscriber or AD13/CT28 acceptance double. */
        final class QuizEventProbe implements
                org.springframework.context.ApplicationListener<org.springframework.context.PayloadApplicationEvent<?>>,
                AutoCloseable {
            final List<com.codemastery.modules.assessment.application.event.QuizSubmittedEvent> events =
                    new java.util.concurrent.CopyOnWriteArrayList<>();
            final List<Integer> completions = new java.util.concurrent.CopyOnWriteArrayList<>();
            volatile java.util.function.Predicate<com.codemastery.modules.assessment.application.event.QuizSubmittedEvent>
                    failWhen = event -> false;
            volatile java.util.function.Consumer<com.codemastery.modules.assessment.application.event.QuizSubmittedEvent>
                    onEvent = event -> {};

            QuizEventProbe() { eventBusContext.addApplicationListener(this); }

            @Override public void onApplicationEvent(org.springframework.context.PayloadApplicationEvent<?> payload) {
                if (!(payload.getPayload() instanceof com.codemastery.modules.assessment.application.event.QuizSubmittedEvent event)
                        || !courseId.equals(event.courseId())) return;
                assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
                assertFalse(TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                assertEquals(TransactionDefinition.ISOLATION_READ_COMMITTED,
                        TransactionSynchronizationManager.getCurrentTransactionIsolationLevel());
                assertEquals(learner, event.learnerId());
                assertEquals(List.of(q1, q2), event.answers().stream()
                        .map(com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence::questionId).toList());
                assertEquals(List.of(1, 3), event.answers().stream()
                        .map(com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence::position).toList());
                assertTrue(event.answers().stream().allMatch(answer -> skillId.equals(answer.skillId())));
                // Uses the real execution-only seam while the marker and held Course root are active.
                var latest = live.readLatestSkillEvidence(courseId, learner, Set.of(skillId)).bySkill().get(skillId);
                org.junit.jupiter.api.Assertions.assertNotNull(latest);
                var stored = attemptRepository.findById(event.attemptId()).orElseThrow();
                assertEquals(stored.submitted_at(), event.submittedAt());
                assertEquals(stored.started_at(), event.startedAt());
                assertEquals(stored.expires_at(), event.expiresAt());
                assertEquals(stored.attempt_number(), event.attemptNumber());
                var answers = attemptRepository.findAnswersInPositionOrder(event.attemptId());
                for (int i = 0; i < answers.size(); i++) {
                    assertEquals(answers.get(i).is_correct(), event.answers().get(i).correct());
                }
                // An independent physical connection cannot see the terminal write yet, and NOWAIT
                // proves the Course root is still held at publication, not merely earlier in the call.
                try (var connection = dataSource.getConnection()) {
                    connection.setAutoCommit(false);
                    try {
                        try (var statement = connection.prepareStatement("SELECT submitted_at FROM attempts WHERE id=?")) {
                            statement.setObject(1, event.attemptId());
                            try (var row = statement.executeQuery()) {
                                assertTrue(row.next()); assertNull(row.getTimestamp(1));
                            }
                        }
                        try (var statement = connection.prepareStatement("SELECT id FROM courses WHERE id=? FOR UPDATE NOWAIT")) {
                            statement.setObject(1, courseId);
                            SQLException locked = assertThrows(SQLException.class, () -> statement.executeQuery().close());
                            assertEquals("55P03", locked.getSQLState());
                        }
                    } finally { connection.rollback(); }
                } catch (SQLException failure) { throw new IllegalStateException(failure); }
                events.add(event);
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override public void afterCompletion(int status) { completions.add(status); }
                });
                onEvent.accept(event);
                if (failWhen.test(event)) throw new IllegalStateException("test-scoped synchronous listener failure");
            }

            @Override public void close() {
                eventBusContext.removeApplicationListener(this);
                assertFalse(((org.springframework.context.support.AbstractApplicationContext) eventBusContext)
                        .getApplicationListeners().contains(this));
            }
        }

        void assertCommittedMasks(UUID attemptId, boolean firstCorrect, boolean submitted) {
            // Each repository call runs outside the completed producer transaction.
            Attempt stored = attemptRepository.findById(attemptId).orElseThrow();
            assertEquals(submitted, stored.submitted_at() != null);
            assertEquals(submitted ? new BigDecimal(firstCorrect ? "50.00" : "0.00") : null, stored.score_percentage());
            var answers = attemptRepository.findAnswersInPositionOrder(attemptId);
            assertArrayEquals(new Boolean[] {firstCorrect, false}, answers.getFirst().selected_options());
            assertArrayEquals(new Boolean[] {false, false}, answers.getLast().selected_options());
            assertEquals(submitted ? firstCorrect : null, answers.getFirst().is_correct());
            assertEquals(submitted ? false : null, answers.getLast().is_correct());
        }

        @Test
        void manualSubmitAndExpiryPublishValidatedQuizSubmittedEventOnceAfterFlushingAndRollbackOnListenerFailure() {
            try (var probe = new QuizEventProbe()) {
                asLearner();
                var first = at(now).start(courseId, quizId).attempt();
                at(now).saveAnswers(courseId, quizId, first.attemptId(), answers(false));
                snapshot(() -> at(now).read(courseId, quizId, first.attemptId()));
                snapshot(() -> at(now).history(courseId, quizId, 0, 20));
                assertThrows(com.codemastery.common.exception.BusinessRuleException.class,
                        () -> snapshot(() -> at(now).readResult(courseId, quizId, first.attemptId())));
                assertTrue(probe.events.isEmpty());
                Thread producerThread = Thread.currentThread();
                probe.onEvent = event -> assertEquals(producerThread, Thread.currentThread());
                var submitted = at(now.plusSeconds(1)).submit(courseId, quizId, first.attemptId(), answers(true));
                assertEquals(1, probe.events.size());
                assertEquals(first.attemptId(), probe.events.getFirst().attemptId());
                assertEquals(submitted.submittedAt(), probe.events.getFirst().submittedAt());
                assertEquals("practice", probe.events.getFirst().quizKind());
                assertEquals(List.of(true, false), probe.events.getFirst().answers().stream()
                        .map(com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence::correct).toList());
                assertCommittedMasks(first.attemptId(), true, true);
                at(now.plusSeconds(2)).submit(courseId, quizId, first.attemptId(), answers(false));
                assertEquals(1, probe.events.size());

                var second = at(now.plusSeconds(3)).start(courseId, quizId).attempt();
                at(now.plusSeconds(4)).saveAnswers(courseId, quizId, second.attemptId(), answers(true));
                at(second.expiresAt()).finalizeExpired(second.attemptId());
                assertEquals(2, probe.events.size());
                assertEquals(second.attemptId(), probe.events.get(1).attemptId());
                assertEquals(second.expiresAt(), probe.events.get(1).submittedAt());
                assertCommittedMasks(second.attemptId(), true, true);
                at(second.expiresAt().plusSeconds(1)).finalizeExpired(second.attemptId());
                assertEquals(2, probe.events.size());

                var third = at(now.plusSeconds(70)).start(courseId, quizId).attempt();
                at(now.plusSeconds(71)).saveAnswers(courseId, quizId, third.attemptId(), answers(false));
                probe.failWhen = event -> true;
                assertThrows(IllegalStateException.class,
                        () -> at(now.plusSeconds(72)).submit(courseId, quizId, third.attemptId(), answers(true)));
                assertCommittedMasks(third.attemptId(), false, false);
                assertThrows(IllegalStateException.class, () -> live.readLatestSkillEvidence(courseId, learner, Set.of(skillId)));
                probe.failWhen = event -> false;
                at(now.plusSeconds(73)).submit(courseId, quizId, third.attemptId(), answers(true));
                assertCommittedMasks(third.attemptId(), true, true);
                assertEquals(List.of(TransactionSynchronization.STATUS_COMMITTED, TransactionSynchronization.STATUS_COMMITTED,
                        TransactionSynchronization.STATUS_ROLLED_BACK, TransactionSynchronization.STATUS_COMMITTED), probe.completions);
                assertEquals(4, probe.events.size(), "One failed invocation is not a second committed transition");
            }
        }

        @Test
        void springManagedProducerUsesTheRequiredContextPublisher() {
            try (var probe = new QuizEventProbe()) {
                asLearner();
                var attempt = live.start(courseId, quizId).attempt();
                var result = live.submit(courseId, quizId, attempt.attemptId(), answers(true));
                assertEquals(1, probe.events.size());
                assertEquals(result.submittedAt(), probe.events.getFirst().submittedAt());
                assertEquals(List.of(TransactionSynchronization.STATUS_COMMITTED), probe.completions);
                assertCommittedMasks(attempt.attemptId(), true, true);
            }
        }

        @Test
        void schedulerRetriesRolledBackPublicationAndGradesLatestCommittedOtherTabMasks() {
            try (var probe = new QuizEventProbe()) {
                asLearner();
                var attempt = at(now).start(courseId, quizId).attempt();
                at(now.plusSeconds(1)).saveAnswers(courseId, quizId, attempt.attemptId(), answers(false));
                at(now.plusSeconds(2)).saveAnswers(courseId, quizId, attempt.attemptId(), answers(true)); // another tab's N
                probe.failWhen = event -> attempt.attemptId().equals(event.attemptId());
                assertThrows(IllegalStateException.class,
                        () -> at(now.plusSeconds(3)).submit(courseId, quizId, attempt.attemptId(), answers(false))); // A's M
                assertCommittedMasks(attempt.attemptId(), true, false);
                UUID otherQuiz = UUID.randomUUID(); addQuiz(otherQuiz, "test");
                var other = at(now).start(courseId, otherQuiz).attempt();
                var scheduler = new com.codemastery.modules.assessment.application.scheduler.AttemptAutoSubmitScheduler(
                        attemptRepository, at(now.plusSeconds(100)), 1000, 1,
                        java.time.Clock.fixed(now.plusSeconds(100), java.time.ZoneOffset.UTC));
                assertEquals(1, scheduler.runPass());
                assertCommittedMasks(attempt.attemptId(), true, false);
                assertCommittedMasks(other.attemptId(), false, true);
                assertEquals(0, scheduler.runPass());
                assertCommittedMasks(attempt.attemptId(), true, false);
                probe.failWhen = event -> false;
                assertEquals(1, scheduler.runPass());
                assertCommittedMasks(attempt.attemptId(), true, true);
                assertEquals(attempt.expiresAt(), probe.events.getLast().submittedAt());
                assertEquals(0, scheduler.runPass());
                assertEquals(5, probe.events.size());
                assertEquals(3, Collections.frequency(probe.completions, TransactionSynchronization.STATUS_ROLLED_BACK));
                assertEquals(2, Collections.frequency(probe.completions, TransactionSynchronization.STATUS_COMMITTED));
            }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings = {"answers", "terminal", "readback"})
        void persistenceOrIncompleteRefreshedGradingFailsClosedWithoutPublication(String fault) {
            try (var probe = new QuizEventProbe()) {
                asLearner();
                var attempt = at(now).start(courseId, quizId).attempt();
                at(now.plusSeconds(1)).saveAnswers(courseId, quizId, attempt.attemptId(), answers(true));
                com.codemastery.modules.assessment.infrastructure.persistence.repository.AttemptRepositoryImpl target =
                        org.springframework.test.util.AopTestUtils.getUltimateTargetObject(attemptRepository);
                var spy = org.mockito.Mockito.spy(target);
                if (fault.equals("terminal")) {
                    org.mockito.Mockito.doAnswer(call -> {
                        call.callRealMethod(); throw new IllegalStateException("test failure after terminal flush");
                    }).when(spy).save(org.mockito.ArgumentMatchers.any());
                } else {
                    org.mockito.Mockito.doAnswer(call -> {
                        call.callRealMethod();
                        if (fault.equals("answers")) throw new IllegalStateException("test failure after answer flush");
                        // Simulate an inconsistent persisted row with a stale managed entity present.
                        jdbc.update("UPDATE attempt_answers SET is_correct=NULL WHERE attempt_id=? AND question_id=?", attempt.attemptId(), q1);
                        return null;
                    }).when(spy).updateAnswers(org.mockito.ArgumentMatchers.anyList());
                }
                var service = new com.codemastery.modules.assessment.application.service.AttemptService(spy, quizRepository,
                        grading, access, identities, guard, skillGraph,
                        java.time.Clock.fixed(now.plusSeconds(2), java.time.ZoneOffset.UTC), eventBusContext);
                assertThrows(IllegalStateException.class, () -> service.submit(courseId, quizId, attempt.attemptId(), answers(false)));
                assertTrue(probe.events.isEmpty());
                assertCommittedMasks(attempt.attemptId(), true, false);
                at(now.plusSeconds(3)).submit(courseId, quizId, attempt.attemptId(), answers(true));
                assertCommittedMasks(attempt.attemptId(), true, true);
                assertEquals(1, probe.events.size());
            }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings = {"duplicate", "manualFirst", "expiryFirst"})
        void concurrentTerminalWritersPublishOneCommittedTransition(String order) throws Exception {
            asLearner();
            var attempt = at(now).start(courseId, quizId).attempt();
            at(now.plusSeconds(1)).saveAnswers(courseId, quizId, attempt.attemptId(), answers(true));
            var entered = new java.util.concurrent.CountDownLatch(1);
            var release = new java.util.concurrent.CountDownLatch(1);
            try (var probe = new QuizEventProbe(); var workers = new AttemptWorkers(2)) {
                probe.onEvent = event -> {
                    entered.countDown();
                    try { assertTrue(release.await(5, TimeUnit.SECONDS)); }
                    catch (InterruptedException failure) { Thread.currentThread().interrupt(); throw new IllegalStateException(failure); }
                };
                java.util.concurrent.Callable<Object> manual = () -> {
                    asLearner(); return at(now.plusSeconds(2)).submit(courseId, quizId, attempt.attemptId(), answers(false));
                };
                java.util.concurrent.Callable<Object> expiry = () -> {
                    at(attempt.expiresAt()).finalizeExpired(attempt.attemptId()); return null;
                };
                var first = workers.submit(order.equals("expiryFirst") ? expiry : manual);
                try {
                    assertTrue(entered.await(5, TimeUnit.SECONDS));
                    var second = workers.submit(order.equals("manualFirst") ? expiry : manual);
                    workers.awaitRootWait();
                    release.countDown();
                    awaitWorker(first, 10, TimeUnit.SECONDS);
                    awaitWorker(second, 10, TimeUnit.SECONDS);
                } finally { release.countDown(); }
                assertEquals(1, probe.events.size());
                assertEquals(List.of(TransactionSynchronization.STATUS_COMMITTED), probe.completions);
                assertCommittedMasks(attempt.attemptId(), order.equals("expiryFirst"), true);
                assertEquals(order.equals("expiryFirst") ? attempt.expiresAt() : now.plusSeconds(2), probe.events.getFirst().submittedAt());
                at(now.plusSeconds(100)).submit(courseId, quizId, attempt.attemptId(), answers(false));
                at(now.plusSeconds(100)).finalizeExpired(attempt.attemptId());
                assertEquals(1, probe.events.size());
            }
        }

        @Autowired
        private com.codemastery.modules.assessment.application.service.QuestionBankService liveQuestionBank;

        @Test
        void as18CoverageReadsEnforceCt40ScopeExecutionMarkerIntegrityAndZeroCountsInPostgresql() {
            UUID emptySkill = UUID.randomUUID();
            UUID foreignCourse = UUID.randomUUID();
            UUID foreignSkill = UUID.randomUUID();
            UUID unusedQ = UUID.randomUUID();
            // AS18-IR-01: one setup transaction, so a failed statement leaves no row for the teardown to trip over.
            fixtureTransaction(() -> {
                jdbc.update("INSERT INTO skills (id, course_id, name) VALUES (?, ?, ?)", emptySkill, courseId, "Arrays");
                jdbc.update("INSERT INTO courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                                + "VALUES (?, ?, 'Foreign AS18', 'Fixture', 'published', false)",
                        foreignCourse, owner);
                jdbc.update("INSERT INTO skills (id, course_id, name) VALUES (?, ?, ?)", foreignSkill, foreignCourse, "Recursion");
                questionRepository.save(new Question(unusedQ, skillId, "Unused hard question", "single_choice", "hard",
                        new String[] {"A", "B"}, new Boolean[] {true, false}));
            });

            try {
                assertThrows(IllegalStateException.class,
                        () -> liveQuestionBank.readCoverageForExecution(courseId, Set.of(skillId)));
                assertThrows(IllegalStateException.class,
                        () -> snapshot(() -> liveQuestionBank.readCoverageForExecution(courseId, Set.of(skillId))));
                asLearner();
                guard.withLearnerAssessmentWrite(courseId, () -> {
                    assertThrows(IllegalStateException.class,
                            () -> liveQuestionBank.readCoverageForExecution(courseId, Set.of(skillId)));
                    return null;
                });

                assertThrows(org.springframework.security.access.AccessDeniedException.class,
                        () -> snapshot(() -> liveQuestionBank.readCoverage(courseId, Set.of(skillId))));

                asOwner();
                var emptySnapshot = liveQuestionBank.readCoverage(courseId, Set.of());
                assertEquals(courseId, emptySnapshot.courseId());
                assertEquals(java.util.Map.of(), emptySnapshot.questionCounts());

                var ownerSnapshot = liveQuestionBank.readCoverage(courseId, Set.of(skillId, emptySkill));
                assertEquals(java.util.Map.of(skillId, 3L, emptySkill, 0L), ownerSnapshot.questionCounts());
                assertThrows(UnsupportedOperationException.class, () -> ownerSnapshot.questionCounts().clear());
                assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId, foreignSkill)));

                try (var probe = new QuizEventProbe()) {
                    List<com.codemastery.modules.assessment.application.service.QuestionBankService.CoverageSnapshot> inExecution =
                            new ArrayList<>();
                    probe.onEvent = event -> {
                        assertThrows(IllegalStateException.class,
                                () -> liveQuestionBank.readCoverageForExecution(foreignCourse, Set.of(foreignSkill)));
                        assertThrows(IllegalStateException.class,
                                () -> liveQuestionBank.readCoverageForExecution(courseId, Set.of(foreignSkill)));
                        assertEquals(java.util.Map.of(),
                                liveQuestionBank.readCoverageForExecution(courseId, Set.of()).questionCounts());
                        inExecution.add(liveQuestionBank.readCoverageForExecution(courseId, Set.of(skillId, emptySkill)));
                    };
                    asLearner();
                    var attempt = at(now).start(courseId, quizId).attempt();
                    at(now.plusSeconds(1)).submit(courseId, quizId, attempt.attemptId(), answers(true));
                    assertEquals(1, inExecution.size());
                    assertEquals(java.util.Map.of(skillId, 3L, emptySkill, 0L), inExecution.getFirst().questionCounts());
                }

                assertThrows(IllegalStateException.class,
                        () -> liveQuestionBank.readCoverageForExecution(courseId, Set.of(skillId)));

                jdbc.update("UPDATE public.questions SET options = ARRAY['   ', 'B'] WHERE id=?", unusedQ);
                asOwner();
                assertThrows(IllegalStateException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId)));
            } finally {
                jdbc.update("DELETE FROM questions WHERE id=?", unusedQ);
                jdbc.update("DELETE FROM skills WHERE id=?", emptySkill);
                jdbc.update("DELETE FROM skills WHERE id=?", foreignSkill);
                jdbc.update("DELETE FROM courses WHERE id=?", foreignCourse);
            }
        }
        /**
         * AS18-IR-01: runs fixture setup or cleanup as one bounded physical transaction that commits before
         * any worker needs its rows, so a failed statement rolls back every earlier fixture statement.
         * AS18-IR-03: the outer {@code deleteAttemptFixtures} teardown uses the same bounds.
         */
        void fixtureTransaction(Runnable work) {
            requireSharedPostgresqlIsolation();
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive(),
                    "Fixture setup or cleanup must own and commit its physical transaction");
            TransactionTemplate tx = new TransactionTemplate(transactionManager);
            tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
            tx.setTimeout(10);
            tx.executeWithoutResult(status -> {
                assertTrue(status.isNewTransaction());
                // Cleanup can never become the unbounded DELETE courses wait of AS18-IR-02.
                jdbc.execute("SET LOCAL lock_timeout='5000ms'");
                jdbc.execute("SET LOCAL statement_timeout='8000ms'");
                work.run();
            });
        }

        /** AS18 fixture beyond the AS08 Course: every kind/difficulty, reuse, hidden and unused membership. */
        final class CoverageFixture implements AutoCloseable {
            final UUID emptySkill = UUID.randomUUID(), foreignCourse = UUID.randomUUID(), foreignSkill = UUID.randomUUID();
            final UUID hiddenQuiz = UUID.randomUUID(), unusedTrueFalse = UUID.randomUUID(), hiddenOnlyMultiple = UUID.randomUUID();
            final UUID unusedSingle = UUID.randomUUID(), foreignQuestion = UUID.randomUUID();

            CoverageFixture() { this((fixture, milestone) -> {}); }

            /** {@code afterMilestone} runs inside the setup transaction; only AS18-IR-01 regressions inject faults. */
            CoverageFixture(java.util.function.BiConsumer<CoverageFixture, String> afterMilestone) {
                fixtureTransaction(() -> {
                    jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Arrays')", emptySkill, courseId);
                    afterMilestone.accept(this, "extraSkill");
                    jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) "
                            + "VALUES (?,?,'Foreign AS18','Fixture','published',false)", foreignCourse, owner);
                    afterMilestone.accept(this, "foreignCourse");
                    jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Recursion')", foreignSkill, foreignCourse);
                    afterMilestone.accept(this, "foreignSkill");
                    jdbc.update("INSERT INTO questions VALUES (?,?,'Unused','true_false','hard',ARRAY['True','False'],ARRAY[false,true])",
                            unusedTrueFalse, skillId);
                    afterMilestone.accept(this, "question");
                    jdbc.update("INSERT INTO questions VALUES (?,?,'Hidden only','multiple_choice','medium',ARRAY['A','B','C'],ARRAY[true,false,true])",
                            hiddenOnlyMultiple, skillId);
                    jdbc.update("INSERT INTO questions VALUES (?,?,'Unused single','single_choice','medium',ARRAY['A','B'],ARRAY[false,true])",
                            unusedSingle, skillId);
                    jdbc.update("INSERT INTO questions VALUES (?,?,'Foreign','single_choice','easy',ARRAY['A','B'],ARRAY[true,false])",
                            foreignQuestion, foreignSkill);
                    // q1 is reused by the published AS08 quiz and this hidden quiz; it must count once.
                    jdbc.update("INSERT INTO quizzes VALUES (?,?,'Hidden AS18','test',60,'hidden')", hiddenQuiz, courseId);
                    afterMilestone.accept(this, "hiddenQuiz");
                    jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,1)", UUID.randomUUID(), hiddenQuiz, q1);
                    afterMilestone.accept(this, "membership");
                    jdbc.update("INSERT INTO quiz_questions VALUES (?,?,?,2)", UUID.randomUUID(), hiddenQuiz, hiddenOnlyMultiple);
                });
            }

            /** q1, q2 (published), unusedTrueFalse, hiddenOnlyMultiple and unusedSingle. */
            java.util.Map<UUID, Long> expected() { return java.util.Map.of(skillId, 5L, emptySkill, 0L); }

            /** Every row this fixture owns, as seen by the caller's connection. */
            int ownedRows() {
                return jdbc.queryForObject("SELECT (SELECT count(*) FROM courses WHERE id=?)"
                        + " + (SELECT count(*) FROM skills WHERE id IN (?,?) OR course_id=?)"
                        + " + (SELECT count(*) FROM questions WHERE id IN (?,?,?,?) OR skill_id IN (?,?))"
                        + " + (SELECT count(*) FROM quizzes WHERE id=? OR course_id=?)"
                        + " + (SELECT count(*) FROM quiz_questions WHERE quiz_id=?)", Integer.class,
                        foreignCourse, emptySkill, foreignSkill, foreignCourse,
                        unusedTrueFalse, hiddenOnlyMultiple, unusedSingle, foreignQuestion, emptySkill, foreignSkill,
                        hiddenQuiz, foreignCourse, hiddenQuiz);
            }

            /**
             * Deletes every fixture-owned row, including Questions workers authored in its skills, FK-safely in one
             * bounded transaction. Call it only after worker quiescence (see {@link CoverageWorkerRun}).
             */
            @Override public void close() {
                fixtureTransaction(this::deleteOwnedRows);
            }

            /** The FK-safe deletes of {@link #close()}, for a caller that already owns the bounded transaction. */
            void deleteOwnedRows() {
                jdbc.update("DELETE FROM quiz_questions WHERE quiz_id=?", hiddenQuiz);
                jdbc.update("DELETE FROM quizzes WHERE id=?", hiddenQuiz);
                jdbc.update("DELETE FROM questions WHERE id IN (?,?,?,?) OR skill_id IN (?,?)",
                        unusedTrueFalse, hiddenOnlyMultiple, unusedSingle, foreignQuestion, emptySkill, foreignSkill);
                jdbc.update("DELETE FROM skills WHERE id IN (?,?)", emptySkill, foreignSkill);
                jdbc.update("DELETE FROM courses WHERE id=?", foreignCourse);
            }
        }

        /** A single bounded count on a fresh pooled connection, outside any caller transaction or snapshot. */
        int independentCount(String sql, Object... arguments) throws SQLException {
            try (var connection = dataSource.getConnection(); var statement = connection.prepareStatement(sql)) {
                statement.setQueryTimeout(5);
                for (int index = 0; index < arguments.length; index++) statement.setObject(index + 1, arguments[index]);
                try (var row = statement.executeQuery()) {
                    assertTrue(row.next());
                    return row.getInt(1);
                }
            }
        }

        void execute(java.sql.Connection connection, String sql) throws SQLException {
            try (var statement = connection.createStatement()) {
                statement.setQueryTimeout(5);
                statement.execute(sql);
            }
        }

        /**
         * AS18-IR-02: owns one {@link CoverageFixture} and its {@link AttemptWorkers}. {@link #close()} first runs
         * {@code AttemptWorkers.close()} (stop admission, release the blocker, cancel, bounded termination and
         * completion checks), then deletes fixture rows only once the executor has terminated, every started worker
         * transaction has completed and no tracked backend has an open transaction, lock wait or lock. Ordering
         * resources in try-with-resources is not enough: Java still closes the fixture after a worker cleanup failure.
         * AS18-IR-03: the run registers with the enclosing test once its workers exist, and records its outcome in
         * {@link #lifecycle}, which the outer {@code deleteAttemptFixtures} teardown obeys.
         */
        final class CoverageWorkerRun implements AutoCloseable {
            final CoverageFixture fixture;
            final AttemptWorkers workers;
            final Set<Integer> recoveredPids = new java.util.concurrent.CopyOnWriteArraySet<>();
            volatile boolean fixtureCleanupStarted;
            volatile List<Integer> completionsAtGate;
            volatile WorkerRunLifecycle lifecycle = WorkerRunLifecycle.OPEN;
            /** AS18-IR-03 regression seam only: makes the real gate report unconfirmed quiescence. */
            volatile boolean forceUnconfirmedQuiescence;
            private boolean closed, interrupted;
            private IllegalStateException cleanupFailure;

            CoverageWorkerRun(int size) {
                fixture = new CoverageFixture(); // Atomic: a failed setup leaves nothing to clean.
                AttemptWorkers created;
                try { created = new AttemptWorkers(size, false); }
                catch (RuntimeException | Error failure) {
                    try { fixture.close(); } catch (RuntimeException | Error cleanup) { failure.addSuppressed(cleanup); }
                    throw failure;
                }
                workers = created;
                // Registered before any worker can be submitted, so every later exit reaches the outer gate.
                workerRuns.add(this);
            }

            @Override public synchronized void close() { close(true); }

            private synchronized void close(boolean cleanFixture) {
                if (closed) {
                    if (cleanupFailure != null) throw cleanupFailure;
                    return;
                }
                closed = true;
                lifecycle = WorkerRunLifecycle.CLOSING;
                interrupted = Thread.interrupted();
                List<Throwable> failures = new ArrayList<>();
                try {
                    try { workers.close(); } catch (Throwable failure) { failures.add(failure); }
                    interrupted |= Thread.interrupted(); // AttemptWorkers.close() restores the caller's flag.
                    if (!quiescent(failures)) recover(failures);
                    if (quiescent(failures)) {
                        completionsAtGate = workers.transactions.stream().map(outcome -> outcome.completion).toList();
                        lifecycle = WorkerRunLifecycle.QUIESCENT;
                        if (cleanFixture) {
                            fixtureCleanupStarted = true;
                            try {
                                fixture.close();
                                lifecycle = WorkerRunLifecycle.CLEANED;
                            } catch (Throwable failure) { failures.add(failure); }
                        }
                    } else {
                        lifecycle = WorkerRunLifecycle.WITHHELD;
                        failures.add(new IllegalStateException("AS18 fixture cleanup withheld: workers are not quiescent"));
                    }
                    if (!failures.isEmpty()) {
                        cleanupFailure = new IllegalStateException("AS18 coverage cleanup failed", failures.getFirst());
                        failures.stream().skip(1).forEach(cleanupFailure::addSuppressed);
                        throw cleanupFailure;
                    }
                } finally {
                    if (interrupted) Thread.currentThread().interrupt();
                }
            }

            /**
             * AS18-IR-03: settles this run for the outer teardown and reports whether destructive cleanup is safe.
             * A run the test never closed is closed here (its failure is new and is reported). A run that did not
             * reach the gate, or withheld its cleanup, is safe only if the real gate now confirms quiescence;
             * otherwise its cleanup failure explains the withheld outer cleanup. Bounded: {@link #close()} is.
             */
            synchronized boolean settleForTeardown(List<Throwable> failures) {
                if (lifecycle == WorkerRunLifecycle.OPEN) {
                    // Outer-owned fixture deletion waits for every direct and managed owner to settle.
                    try { close(false); } catch (Throwable failure) { failures.add(failure); }
                }
                if (lifecycle == WorkerRunLifecycle.QUIESCENT || lifecycle == WorkerRunLifecycle.CLEANED) return true;
                List<Throwable> recheck = new ArrayList<>();
                if (quiescent(recheck)) return true;
                failures.addAll(recheck);
                if (cleanupFailure == null) failures.add(new IllegalStateException("AS18 worker run " + lifecycle + " is not quiescent"));
                else if (!failures.contains(cleanupFailure)) failures.add(cleanupFailure);
                return false;
            }

            /** Gate for destructive cleanup: actual termination and database quiescence, never Future cancellation. */
            boolean quiescent(List<Throwable> failures) {
                if (forceUnconfirmedQuiescence) return false;
                if (!workers.executor.isTerminated()) return false;
                if (workers.transactions.stream().anyMatch(outcome -> outcome.completion == null)) return false;
                try {
                    for (int pid : workers.backendPids) {
                        if (independentCount("SELECT count(*) FROM pg_stat_activity WHERE pid=? AND pid<>pg_backend_pid() "
                                + "AND (xact_start IS NOT NULL OR wait_event_type='Lock')", pid) != 0) return false;
                        if (independentCount("SELECT count(*) FROM pg_locks WHERE pid=? AND pid<>pg_backend_pid() "
                                + "AND locktype IN ('relation','tuple','transactionid','advisory')", pid) != 0) return false;
                    }
                    return true;
                } catch (Throwable failure) {
                    failures.add(failure);
                    return false;
                }
            }

            /**
             * Bounded recovery in the disposable Testcontainers database: terminate only this run's tracked worker
             * backends that still hold a transaction or wait on a lock, then wait for the executor once more.
             * Recovery is always reported as a failure, so the test cannot pass through it.
             */
            void recover(List<Throwable> failures) {
                try {
                    for (int pid : workers.backendPids) {
                        // CASE fixes the evaluation order: the predicate is checked before any termination.
                        if (independentCount("SELECT (CASE WHEN EXISTS (SELECT 1 FROM pg_stat_activity WHERE pid=? "
                                + "AND pid<>pg_backend_pid() AND (xact_start IS NOT NULL OR wait_event_type='Lock')) "
                                + "THEN pg_terminate_backend(?) ELSE false END)::int", pid, pid) == 1) recoveredPids.add(pid);
                    }
                } catch (Throwable failure) { failures.add(failure); }
                long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
                while (!workers.executor.isTerminated() && System.nanoTime() < deadline) {
                    try { workers.executor.awaitTermination(Math.max(1, deadline - System.nanoTime()), TimeUnit.NANOSECONDS); }
                    catch (InterruptedException failure) { interrupted = true; }
                }
                failures.add(new IllegalStateException("AS18 recovery terminated worker backends " + recoveredPids));
            }
        }

        /** A worker body that authors through the production {@code QuestionBankService.create} guard chain. */
        java.util.concurrent.Callable<UUID> authoring(org.springframework.security.core.Authentication authentication,
                UUID course, UUID skill, String prompt, Runnable afterCreate) {
            return () -> {
                // AttemptWorkers.submitWithoutTransaction clears the worker's context afterwards.
                org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(authentication);
                UUID id = liveQuestionBank.create(course, new com.codemastery.modules.assessment.application.service
                        .QuestionBankService.QuestionInput(skill, prompt, "single_choice", "easy",
                        List.of("A", "B"), List.of(true, false))).id();
                afterCreate.run(); // The Course root and the uncommitted Question stay held until the worker completes.
                return id;
            };
        }

        /** A blocker owned by AttemptWorkers, whose close() rolls it back before cancelling any worker. */
        void advisoryBlocker(AttemptWorkers workers, int key) throws SQLException {
            workers.blocker = dataSource.getConnection();
            workers.blockerPid = workers.blocker.unwrap(org.postgresql.PGConnection.class).getBackendPID();
            workers.blocker.setAutoCommit(false);
            execute(workers.blocker, "SELECT pg_advisory_xact_lock(318, " + key + ")");
        }

        /** Proves from an independent connection that another transaction holds this Course root row. */
        void assertRootHeldElsewhere(UUID course) throws SQLException {
            try (var connection = dataSource.getConnection();
                 var statement = connection.prepareStatement("SELECT id FROM courses WHERE id=? FOR UPDATE NOWAIT")) {
                statement.setQueryTimeout(5);
                statement.setObject(1, course);
                assertEquals("55P03", assertThrows(SQLException.class, statement::executeQuery).getSQLState());
            }
        }

        /** The AS08 Course is untouched: one owned Course (no leaked foreign Course), its skill, q1/q2 and quiz. */
        void assertPrimaryFixtureIntact() {
            assertEquals(List.of(courseId), jdbc.queryForList("SELECT id FROM courses WHERE instructor_id=?", UUID.class, owner));
            assertEquals(List.of(skillId), jdbc.queryForList("SELECT id FROM skills WHERE course_id=?", UUID.class, courseId));
            assertEquals(Set.of(q1, q2), Set.copyOf(jdbc.queryForList("SELECT id FROM questions WHERE skill_id=?", UUID.class, skillId)));
            assertEquals(List.of(quizId), jdbc.queryForList("SELECT id FROM quizzes WHERE course_id=?", UUID.class, courseId));
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM quiz_questions WHERE quiz_id=?", Integer.class, quizId));
        }

        /** A later valid fixture, owner coverage read and guarded same-Course authoring all still work. */
        void assertSubsequentCoverageFixtureAndAuthoringWork() {
            try (var again = new CoverageFixture()) {
                asOwner();
                Set<UUID> readiness = Set.of(skillId, again.emptySkill);
                assertEquals(again.expected(), liveQuestionBank.readCoverage(courseId, readiness).questionCounts());
                UUID created = authoringNow(courseId, skillId, "Subsequent AS18");
                assertEquals(java.util.Map.of(skillId, 6L, again.emptySkill, 0L),
                        liveQuestionBank.readCoverage(courseId, readiness).questionCounts());
                assertEquals(skillId, jdbc.queryForObject("SELECT skill_id FROM questions WHERE id=?", UUID.class, created));
            }
        }

        UUID authoringNow(UUID course, UUID skill, String prompt) {
            try {
                return authoring(org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication(),
                        course, skill, prompt, () -> {}).call();
            } catch (Exception failure) { throw new IllegalStateException(failure); }
        }

        void assertNoForeignKeyFailure(Throwable failure) {
            var seen = Collections.newSetFromMap(new java.util.IdentityHashMap<Throwable, Boolean>());
            for (Throwable current = failure; current != null && seen.add(current); current = current.getCause()) {
                if (current instanceof SQLException sql && "23503".equals(sql.getSQLState())) {
                    throw new AssertionError("A worker wrote against deleted fixture rows", failure);
                }
            }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings = {"extraSkill", "foreignCourse", "foreignSkill", "question", "hiddenQuiz", "membership"})
        void as18FailedCoverageFixtureSetupRollsBackEveryFixtureRowAndKeepsTheCourseUsable(String milestone) {
            var partial = new java.util.concurrent.atomic.AtomicReference<CoverageFixture>();
            var visibleInSetup = new java.util.concurrent.atomic.AtomicInteger(-1);
            List<String> reached = new ArrayList<>();
            var failure = assertThrows(Throwable.class, () -> new CoverageFixture((fixture, current) -> {
                partial.set(fixture);
                reached.add(current);
                if (current.equals(milestone)) {
                    visibleInSetup.set(fixture.ownedRows()); // The setup transaction's own uncommitted rows.
                    // A real PostgreSQL CHECK violation (SQLSTATE 23514) inside the same physical transaction.
                    jdbc.update("INSERT INTO questions VALUES (?,?,'Injected AS18','as18_injected','easy',ARRAY['A','B'],ARRAY[true,false])",
                            UUID.randomUUID(), skillId);
                }
            }));
            requireExpectedFailure(org.springframework.dao.DataIntegrityViolationException.class, failure);
            SQLException sql = null;
            for (Throwable current = failure; current != null; current = current.getCause()) {
                if (current instanceof SQLException found) sql = found;
            }
            org.junit.jupiter.api.Assertions.assertNotNull(sql, () -> "No SQL cause: " + failure);
            assertEquals("23514", sql.getSQLState());
            assertTrue(sql.getMessage().contains("ck_questions_kind"), sql::getMessage);
            assertEquals(milestone, reached.getLast());
            assertTrue(visibleInSetup.get() > 0, "the injected failure must follow at least one fixture insert");
            // Independent autocommit reads: nothing the failed setup wrote survived.
            assertEquals(0, partial.get().ownedRows());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM questions WHERE prompt='Injected AS18'", Integer.class));
            assertPrimaryFixtureIntact();
            assertSubsequentCoverageFixtureAndAuthoringWork();
            // deleteAttemptFixtures then removes the primary Course; any leaked row would fail it on an FK.
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings = {"timeout", "workerFailure", "assertion", "interruption", "cleanupFailure"})
        void as18WorkerFailurePathsAreBoundedAndCleanFixturesOnlyAfterWorkerQuiescence(String path) throws Exception {
            long started = System.nanoTime();
            var run = new CoverageWorkerRun(2);
            asOwner();
            var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            UUID foreignCourse = run.fixture.foreignCourse, foreignSkill = run.fixture.foreignSkill;
            try {
                var failure = assertThrows(Throwable.class, () -> {
                    try (run) {
                        switch (path) {
                            case "timeout" -> {
                                // D1: the worker holds the foreign Course root and its uncommitted Question, then waits.
                                advisoryBlocker(run.workers, 1);
                                var task = run.workers.submit(authoring(authentication, foreignCourse, foreignSkill, "Late AS18",
                                        () -> jdbc.execute("SELECT pg_advisory_xact_lock(318, 1)")));
                                run.workers.awaitRootWait();
                                assertRootHeldElsewhere(foreignCourse);
                                awaitWorker(task, 200, TimeUnit.MILLISECONDS);
                                throw new AssertionError("Worker did not hold the Course root");
                            }
                            case "workerFailure" -> {
                                // D2: the action fails after the worker's transaction wrote a Question under the root.
                                var task = run.workers.submit(authoring(authentication, foreignCourse, foreignSkill, "Failed AS18", () -> {
                                    throw new IllegalStateException("Injected AS18 worker failure");
                                }));
                                awaitWorker(task, 10, TimeUnit.SECONDS);
                                throw new AssertionError("Injected worker failure was lost");
                            }
                            default -> {
                                // D3/D4/D6: the main thread fails while a same-Course worker waits for the root.
                                run.workers.blockCourseRoot();
                                if (path.equals("cleanupFailure")) run.workers.blocker = rollbackThenFail(run.workers.blocker, false);
                                var task = run.workers.submit(authoring(authentication, courseId, skillId, "Late AS18", () -> {}));
                                run.workers.awaitRootWait();
                                assertFalse(task.isDone());
                                if (path.equals("interruption")) {
                                    Thread.currentThread().interrupt();
                                    awaitWorker(task, 1, TimeUnit.SECONDS);
                                    throw new AssertionError("Future ignored caller interruption");
                                }
                                org.junit.jupiter.api.Assertions.fail("Injected AS18 orchestration failure");
                            }
                        }
                    }
                });
                boolean interrupted = Thread.currentThread().isInterrupted();
                if (path.equals("cleanupFailure")) {
                    // D6: the expected primary cannot conceal the blocker's rollback failure.
                    var rejected = assertThrows(AssertionError.class,
                            () -> requireExpectedFailure(org.opentest4j.AssertionFailedError.class, failure));
                    assertTrue(rejected.getCause() == failure);
                    assertEquals(1, failure.getSuppressed().length);
                    var cleanup = failure.getSuppressed()[0];
                    assertEquals("AS18 coverage cleanup failed", cleanup.getMessage());
                    assertEquals("AS08 cleanup failed", cleanup.getCause().getMessage());
                    assertEquals("IR296", ((SQLException) cleanup.getCause().getCause()).getSQLState());
                    assertEquals(0, cleanup.getSuppressed().length, "only the injected rollback fault may surface");
                } else {
                    requireExpectedFailure(switch (path) {
                        case "timeout" -> java.util.concurrent.TimeoutException.class;
                        case "workerFailure" -> java.util.concurrent.ExecutionException.class;
                        case "interruption" -> InterruptedException.class;
                        default -> org.opentest4j.AssertionFailedError.class;
                    }, failure);
                    if (path.equals("workerFailure")) {
                        assertTrue(failure.getCause() instanceof IllegalStateException);
                        assertEquals("Injected AS18 worker failure", failure.getCause().getMessage());
                    }
                }
                assertEquals(path.equals("interruption"), interrupted);
            } finally {
                Thread.interrupted(); // The runner must not inherit the deliberately injected interruption.
            }
            assertTrue(System.nanoTime() - started < TimeUnit.SECONDS.toNanos(20));
            assertWorkerResourcesReleased(run.workers);
            assertEquals(1, run.workers.transactions.size());
            var outcome = run.workers.transactions.getFirst();
            assertEquals(CommitAdmission.CANCELLED, outcome.admission);
            assertEquals(TransactionSynchronization.STATUS_ROLLED_BACK, outcome.completion);
            assertNoForeignKeyFailure(outcome.actionFailure);
            assertTrue(run.recoveredPids.isEmpty());
            assertTrue(run.fixtureCleanupStarted);
            assertEquals(List.of(TransactionSynchronization.STATUS_ROLLED_BACK), run.completionsAtGate);
            assertEquals(0, run.fixture.ownedRows());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM questions WHERE prompt IN ('Late AS18','Failed AS18')", Integer.class));
            assertPrimaryFixtureIntact();
            assertSubsequentCoverageFixtureAndAuthoringWork();
        }

        @Test
        void as18FixtureCleanupWaitsForAnAdmittedWorkerCommitBeforeDeletingFixtureRows() throws Exception {
            long started = System.nanoTime();
            var run = new CoverageWorkerRun(1);
            asOwner();
            var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            var admitted = new java.util.concurrent.CountDownLatch(1);
            var cleanupFailure = new java.util.concurrent.atomic.AtomicReference<Throwable>();
            Thread closer = new Thread(() -> {
                try { run.close(); } catch (Throwable failure) { cleanupFailure.set(failure); }
            }, "as18-coverage-cleanup");
            try (var holder = dataSource.getConnection()) {
                execute(holder, "SELECT pg_advisory_lock(318, 5)");
                Throwable primary = null;
                try {
                    // D5: admission wins, then the real commit waits on a PostgreSQL lock this test holds.
                    run.workers.afterCommitAdmission = () -> {
                        admitted.countDown();
                        jdbc.execute("SELECT pg_advisory_xact_lock(318, 5)");
                    };
                    var task = run.workers.submit(authoring(authentication, run.fixture.foreignCourse, run.fixture.foreignSkill,
                            "Admitted AS18", () -> {}));
                    assertTrue(admitted.await(5, TimeUnit.SECONDS));
                    run.workers.awaitRootWait();
                    assertEquals(CommitAdmission.ADMITTED, run.workers.transactions.getFirst().admission);
                    closer.start();
                    org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(3))
                            .until(() -> run.workers.stopping.get() && task.isCancelled());
                    // A cancelled Future is not completion: the fixture must still be intact and untouched.
                    assertTrue(closer.isAlive());
                    assertFalse(run.fixtureCleanupStarted);
                    assertNull(run.workers.transactions.getFirst().completion);
                    assertEquals(1, independentCount("SELECT count(*) FROM courses WHERE id=?", run.fixture.foreignCourse));
                    assertEquals(0, independentCount("SELECT count(*) FROM questions WHERE prompt='Admitted AS18'"));
                    execute(holder, "SELECT pg_advisory_unlock(318, 5)");
                    closer.join(15000);
                    assertFalse(closer.isAlive(), "AS18 cleanup did not terminate");
                    assertNull(cleanupFailure.get(), () -> "Cleanup failed: " + cleanupFailure.get());
                    assertEquals(TransactionSynchronization.STATUS_COMMITTED, run.workers.transactions.getFirst().completion);
                    assertTrue(run.fixtureCleanupStarted);
                    assertEquals(List.of(TransactionSynchronization.STATUS_COMMITTED), run.completionsAtGate);
                } catch (Exception | Error failure) {
                    primary = failure;
                    throw failure;
                } finally {
                    List<Throwable> secondary = new ArrayList<>();
                    try { execute(holder, "SELECT pg_advisory_unlock_all()"); } catch (Throwable failure) { secondary.add(failure); }
                    try {
                        if (closer.getState() == Thread.State.NEW) run.close();
                        else { closer.join(15000); assertFalse(closer.isAlive()); }
                    } catch (Throwable failure) {
                        if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
                        secondary.add(failure);
                    }
                    if (primary != null) {
                        if (cleanupFailure.get() != null) secondary.add(cleanupFailure.get());
                        secondary.forEach(primary::addSuppressed);
                    } else if (!secondary.isEmpty()) {
                        var failure = new IllegalStateException("AS18 admitted-commit cleanup failed", secondary.getFirst());
                        secondary.stream().skip(1).forEach(failure::addSuppressed);
                        throw failure;
                    }
                }
            }
            assertTrue(System.nanoTime() - started < TimeUnit.SECONDS.toNanos(20));
            assertWorkerResourcesReleased(run.workers);
            // The committed worker Question belonged to the fixture's skill and was deleted with it, FK-safely.
            assertEquals(0, run.fixture.ownedRows());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM questions WHERE prompt='Admitted AS18'", Integer.class));
            assertPrimaryFixtureIntact();
            assertSubsequentCoverageFixtureAndAuthoringWork();
        }

        @Test
        void as18NonCooperativeWorkerIsTerminatedBeforeFixtureCleanupAndCannotPass() throws Exception {
            long started = System.nanoTime();
            var run = new CoverageWorkerRun(1);
            asOwner();
            var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            Throwable primary;
            try (var holder = dataSource.getConnection()) {
                execute(holder, "SELECT pg_advisory_lock(318, 6)");
                try {
                    primary = assertThrows(org.opentest4j.AssertionFailedError.class, () -> {
                        try (run) {
                            run.workers.submit(authoring(authentication, run.fixture.foreignCourse, run.fixture.foreignSkill,
                                    "Runaway AS18", () -> {
                                // A runaway worker lifts its own bounds and waits beyond the AttemptWorkers deadline.
                                var connection = org.springframework.jdbc.datasource.DataSourceUtils.getConnection(dataSource);
                                try (var statement = connection.createStatement()) {
                                    statement.execute("SET LOCAL statement_timeout=0");
                                    statement.execute("SET LOCAL lock_timeout=0");
                                    statement.execute("SELECT pg_advisory_xact_lock(318, 6)");
                                } catch (SQLException failure) { throw new IllegalStateException(failure); }
                            }));
                            run.workers.awaitRootWait();
                            org.junit.jupiter.api.Assertions.fail("Injected AS18 failure with a runaway worker");
                        }
                    });
                } finally {
                    execute(holder, "SELECT pg_advisory_unlock_all()");
                }
            }
            assertTrue(System.nanoTime() - started < TimeUnit.SECONDS.toNanos(25));
            assertEquals(1, primary.getSuppressed().length);
            var cleanup = primary.getSuppressed()[0];
            assertEquals("AS18 coverage cleanup failed", cleanup.getMessage());
            assertEquals("AS08 cleanup failed", cleanup.getCause().getMessage());
            assertEquals("AS08 workers exceeded the cleanup deadline", cleanup.getCause().getCause().getMessage());
            assertTrue(java.util.Arrays.stream(cleanup.getSuppressed()).anyMatch(failure ->
                    failure.getMessage().startsWith("AS18 recovery terminated worker backends")));
            assertThrows(AssertionError.class, () -> requireExpectedFailure(org.opentest4j.AssertionFailedError.class, primary));
            assertEquals(run.workers.backendPids, run.recoveredPids);
            assertTrue(run.fixtureCleanupStarted);
            var outcome = run.workers.transactions.getFirst();
            assertEquals(CommitAdmission.CANCELLED, outcome.admission);
            org.junit.jupiter.api.Assertions.assertNotEquals(TransactionSynchronization.STATUS_COMMITTED, outcome.completion);
            assertWorkerResourcesReleased(run.workers);
            assertEquals(0, run.fixture.ownedRows());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM questions WHERE prompt='Runaway AS18'", Integer.class));
            assertPrimaryFixtureIntact();
            assertSubsequentCoverageFixtureAndAuthoringWork();
        }

        /** Every primary-fixture row, as an independent committed read. */
        int primaryFixtureRows() throws SQLException {
            return independentCount("SELECT (SELECT count(*) FROM courses WHERE id=?) + (SELECT count(*) FROM skills WHERE id=?)"
                    + " + (SELECT count(*) FROM questions WHERE id IN (?,?)) + (SELECT count(*) FROM quizzes WHERE id=?)"
                    + " + (SELECT count(*) FROM quiz_questions WHERE quiz_id=?) + (SELECT count(*) FROM enrollments WHERE course_id=?)"
                    + " + (SELECT count(*) FROM users WHERE id IN (?,?,?,?))",
                    courseId, skillId, q1, q2, quizId, quizId, courseId, owner, learner, foreignLearner, admin);
        }

        static final int PRIMARY_FIXTURE_ROWS = 1 + 1 + 2 + 1 + 2 + 2 + 4;

        @Test
        void as18Ir03OuterTeardownWithholdsCleanupAndFailsClosedWhileWorkerQuiescenceIsUnconfirmed() throws Exception {
            assertNull(isolationLoss());
            var run = new CoverageWorkerRun(1);
            asOwner();
            var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            var recorded = new java.util.concurrent.atomic.AtomicReference<Throwable>();
            try {
                // Simulated lifecycle state, not a stuck PostgreSQL worker: the real close(), gate and teardown run,
                // but the gate reports unconfirmed quiescence. The worker itself really commits and terminates.
                run.forceUnconfirmedQuiescence = true;
                Throwable primary = assertThrows(org.opentest4j.AssertionFailedError.class, () -> {
                    try (run) {
                        awaitWorker(run.workers.submit(authoring(authentication, run.fixture.foreignCourse,
                                run.fixture.foreignSkill, "Withheld AS18", () -> {})), 10, TimeUnit.SECONDS);
                        org.junit.jupiter.api.Assertions.fail("Injected AS18-IR-03 primary failure");
                    }
                });
                assertEquals(WorkerRunLifecycle.WITHHELD, run.lifecycle);
                assertFalse(run.fixtureCleanupStarted);
                assertEquals(1, primary.getSuppressed().length);
                var runFailure = primary.getSuppressed()[0];
                assertEquals("AS18 coverage cleanup failed", runFailure.getMessage());
                assertTrue(java.util.Arrays.stream(runFailure.getSuppressed()).anyMatch(failure ->
                        "AS18 fixture cleanup withheld: workers are not quiescent".equals(failure.getMessage())));
                int fixtureRows = run.fixture.ownedRows();
                assertTrue(fixtureRows > 0);

                // The real JUnit teardown path, invoked directly: it must not bypass the run's withheld cleanup.
                try { deleteAttemptFixtures(); } catch (Throwable failure) { recorded.set(failure); }
                Throwable withheld = recorded.get();
                org.junit.jupiter.api.Assertions.assertNotNull(withheld, "outer teardown ignored an unconfirmed worker run");
                assertEquals(IllegalStateException.class, withheld.getClass());
                assertTrue(withheld.getMessage().startsWith(
                        "AS18 outer fixture cleanup withheld: worker quiescence was not established"), withheld::getMessage);
                org.junit.jupiter.api.Assertions.assertSame(runFailure, withheld.getCause());
                org.junit.jupiter.api.Assertions.assertNotSame(primary, withheld);
                // The primary stays identifiable and still cannot conceal its own cleanup failure.
                assertThrows(AssertionError.class,
                        () -> requireExpectedFailure(org.opentest4j.AssertionFailedError.class, primary));
                assertEquals("Injected AS18-IR-03 primary failure", primary.getMessage());

                // Fail closed: the shared-database guard every later integration test runs now refuses.
                org.junit.jupiter.api.Assertions.assertSame(withheld, isolationLoss());
                var refused = assertThrows(IllegalStateException.class,
                        AssessmentPersistenceIntegrationTest.this::requireSharedPostgresqlIsolation);
                org.junit.jupiter.api.Assertions.assertSame(withheld, refused.getCause());

                // Nothing destructive ran: independent committed reads still see every row, the worker's included.
                assertEquals(PRIMARY_FIXTURE_ROWS, primaryFixtureRows());
                assertEquals(fixtureRows, run.fixture.ownedRows());
                assertEquals(1, independentCount("SELECT count(*) FROM questions WHERE prompt='Withheld AS18'"));
                assertWorkerResourcesReleased(run.workers);
                assertEquals(CommitAdmission.ADMITTED, run.workers.transactions.getFirst().admission);
                assertEquals(TransactionSynchronization.STATUS_COMMITTED, run.workers.transactions.getFirst().completion);
                assertTrue(run.recoveredPids.isEmpty());
            } finally {
                // Restore the simulated state; the JUnit teardown then re-checks the real gate and cleans every row.
                run.forceUnconfirmedQuiescence = false;
                clearSimulatedIsolationLoss(recorded.get());
            }
            assertNull(isolationLoss());
        }

        @Test
        void as18Ir03OuterTeardownClosesAnUnclosedWorkerRunAndDeletesOnlyOwnedRowsAfterQuiescence() throws Exception {
            UUID otherOwner = user("instructor"), otherCourse = UUID.randomUUID(), otherSkill = UUID.randomUUID();
            fixtureTransaction(() -> {
                jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) "
                        + "VALUES (?,?,'Unrelated AS18','Fixture','published',false)", otherCourse, otherOwner);
                jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Unrelated')", otherSkill, otherCourse);
            });
            try {
                var run = new CoverageWorkerRun(1);
                asOwner();
                var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
                UUID written = awaitWorker(run.workers.submit(authoring(authentication, courseId, skillId, "Settled AS18", () -> {})),
                        10, TimeUnit.SECONDS);
                // The test leaves without closing the run; registration still brings it to the outer gate.
                assertEquals(List.of(run), workerRuns);
                assertEquals(WorkerRunLifecycle.OPEN, run.lifecycle);
                assertFalse(run.workers.executor.isShutdown());

                deleteAttemptFixtures();

                assertEquals(WorkerRunLifecycle.CLEANED, run.lifecycle);
                assertEquals(List.of(TransactionSynchronization.STATUS_COMMITTED), run.completionsAtGate);
                assertWorkerResourcesReleased(run.workers);
                assertNull(isolationLoss());
                // Independent committed reads: every owned row is gone, the worker's committed Question included ...
                assertEquals(0, run.fixture.ownedRows());
                assertEquals(0, primaryFixtureRows());
                assertEquals(0, independentCount("SELECT count(*) FROM questions WHERE id=? OR skill_id=?", written, skillId));
                // ... and another instructor's Course and Skill are untouched.
                assertEquals(2, independentCount("SELECT (SELECT count(*) FROM courses WHERE id=?) + (SELECT count(*) FROM skills WHERE id=?)",
                        otherCourse, otherSkill));
            } finally {
                fixtureTransaction(() -> {
                    jdbc.update("DELETE FROM skills WHERE id=?", otherSkill);
                    jdbc.update("DELETE FROM courses WHERE id=?", otherCourse);
                    jdbc.update("DELETE FROM users WHERE id=?", otherOwner);
                });
            }
        }

        @Test
        void as18Ir03FailedOuterCleanupRollsBackAtomicallyAndFailsLaterIntegrationTestsClosed() throws Exception {
            assertNull(isolationLoss());
            assertTrue(workerRuns.isEmpty()); // The ordinary teardown path, without any worker run.
            // The shape of the reported failed-recovery probe: an unowned Skill still references the primary Course.
            UUID stray = UUID.randomUUID();
            jdbc.update("INSERT INTO skills (id,course_id,name) VALUES (?,?,'Unowned AS18')", stray, courseId);
            var recorded = new java.util.concurrent.atomic.AtomicReference<Throwable>();
            try {
                try { deleteAttemptFixtures(); } catch (Throwable failure) { recorded.set(failure); }
                Throwable failure = recorded.get();
                org.junit.jupiter.api.Assertions.assertNotNull(failure, "a failed outer cleanup must not pass");
                assertTrue(failure.getMessage().startsWith("Outer fixture cleanup failed and was rolled back"), failure::getMessage);
                SQLException sql = null;
                for (Throwable current = failure; current != null; current = current.getCause()) {
                    if (current instanceof SQLException found) sql = found;
                }
                org.junit.jupiter.api.Assertions.assertNotNull(sql, () -> "No SQL cause: " + failure);
                assertEquals("23503", sql.getSQLState());
                assertTrue(sql.getMessage().contains("fk_skills_course_id"), sql::getMessage);

                org.junit.jupiter.api.Assertions.assertSame(failure, isolationLoss());
                var refused = assertThrows(IllegalStateException.class,
                        AssessmentPersistenceIntegrationTest.this::requireSharedPostgresqlIsolation);
                org.junit.jupiter.api.Assertions.assertSame(failure, refused.getCause());
                // Atomic: the deletes before the failing DELETE courses (Quiz, memberships, Questions, Skill,
                // enrollments) were rolled back with it, so no partially deleted fixture is left behind.
                assertEquals(PRIMARY_FIXTURE_ROWS, primaryFixtureRows());
                assertEquals(1, independentCount("SELECT count(*) FROM skills WHERE id=?", stray));
            } finally {
                jdbc.update("DELETE FROM skills WHERE id=?", stray);
                clearSimulatedIsolationLoss(recorded.get());
            }
            assertNull(isolationLoss());
        }

        <T> T inTransaction(boolean readOnly, int isolation, java.util.function.Supplier<T> action) {
            TransactionTemplate tx = new TransactionTemplate(transactionManager);
            tx.setReadOnly(readOnly); tx.setIsolationLevel(isolation);
            return tx.execute(status -> action.get());
        }

        <T> RuntimeException failureOnAnotherThread(java.util.function.Supplier<T> action) {
            var result = java.util.concurrent.CompletableFuture.supplyAsync(() -> {
                try { action.get(); return null; }
                catch (RuntimeException failure) { return failure; }
            });
            try { return result.get(10, TimeUnit.SECONDS); }
            catch (Exception failure) { throw new IllegalStateException(failure); }
        }

        @Test
        void as18OwnerCoverageCountsTheCompleteValidPopulationAndFailsClosedInPostgresql() {
            try (var fixture = new CoverageFixture()) {
                asLearner();
                assertThrows(org.springframework.security.access.AccessDeniedException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId)));
                as(admin, com.codemastery.modules.auth.domain.model.Role.ADMIN);
                assertThrows(org.springframework.security.access.AccessDeniedException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId)));

                asOwner();
                var empty = liveQuestionBank.readCoverage(courseId, Set.of());
                assertEquals(courseId, empty.courseId());
                assertEquals(java.util.Map.of(), empty.questionCounts());
                var owner = liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.emptySkill));
                assertEquals(courseId, owner.courseId());
                assertEquals(fixture.expected(), owner.questionCounts());
                assertThrows(UnsupportedOperationException.class, () -> owner.questionCounts().clear());
                assertEquals(java.util.Map.of(fixture.emptySkill, 0L),
                        liveQuestionBank.readCoverage(courseId, Set.of(fixture.emptySkill)).questionCounts());
                // Foreign and unknown skills are concealed after admission; the other Course is not visible.
                assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.foreignSkill)));
                assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(UUID.randomUUID())));
                assertEquals(java.util.Map.of(fixture.foreignSkill, 1L),
                        liveQuestionBank.readCoverage(fixture.foreignCourse, Set.of(fixture.foreignSkill)).questionCounts());

                // Joined contexts: an owner snapshot and the Course-root write unit are coherent; others are refused.
                assertEquals(fixture.expected(), snapshot(() -> liveQuestionBank.readCoverage(courseId,
                        Set.of(skillId, fixture.emptySkill))).questionCounts());
                assertEquals(fixture.expected(), guard.withCourseConfigurationWrite(courseId, () -> {
                    assertFalse(TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                    return liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.emptySkill));
                }).questionCounts());
                assertThrows(IllegalStateException.class, () -> inTransaction(true,
                        TransactionDefinition.ISOLATION_READ_COMMITTED, () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId))));
                assertThrows(IllegalStateException.class, () -> inTransaction(true,
                        TransactionDefinition.ISOLATION_DEFAULT, () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId))));
                assertThrows(IllegalStateException.class, () -> inTransaction(false,
                        TransactionDefinition.ISOLATION_REPEATABLE_READ, () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId))));

                // A definition PostgreSQL accepts (V004 has no option-text check) but data-model §11 rejects.
                assertEquals(1, jdbc.update("UPDATE public.questions SET options=ARRAY['   ','B'] WHERE id=?", fixture.unusedSingle));
                assertThrows(IllegalStateException.class,
                        () -> liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.emptySkill)));
                assertEquals(java.util.Map.of(fixture.emptySkill, 0L),
                        liveQuestionBank.readCoverage(courseId, Set.of(fixture.emptySkill)).questionCounts());
            }
        }

        @Test
        void as18ExecutionCoverageRunsOnlyInsideSubmissionAndExpiryScopesInPostgresql() {
            try (var fixture = new CoverageFixture(); var probe = new QuizEventProbe()) {
                Set<UUID> readiness = Set.of(skillId, fixture.emptySkill);
                // B6-V09 outside the callback: no transaction, owner snapshot, a held root without the marker.
                assertThrows(IllegalStateException.class, () -> liveQuestionBank.readCoverageForExecution(courseId, readiness));
                assertThrows(IllegalStateException.class,
                        () -> snapshot(() -> liveQuestionBank.readCoverageForExecution(courseId, readiness)));
                assertThrows(IllegalStateException.class, () -> inTransaction(false,
                        TransactionDefinition.ISOLATION_READ_COMMITTED, () -> liveQuestionBank.readCoverageForExecution(courseId, readiness)));
                asOwner();
                guard.withCourseConfigurationWrite(courseId, () -> {
                    assertThrows(IllegalStateException.class, () -> liveQuestionBank.readCoverageForExecution(courseId, readiness));
                    return null;
                });
                asLearner();
                guard.withLearnerAssessmentWrite(courseId, () -> {
                    assertThrows(IllegalStateException.class, () -> liveQuestionBank.readCoverageForExecution(courseId, readiness));
                    return null;
                });

                List<com.codemastery.modules.assessment.application.service.QuestionBankService.CoverageSnapshot> observed =
                        new java.util.concurrent.CopyOnWriteArrayList<>();
                probe.onEvent = event -> {
                    assertThrows(IllegalStateException.class,
                            () -> liveQuestionBank.readCoverageForExecution(fixture.foreignCourse, Set.of(fixture.foreignSkill)));
                    assertThrows(IllegalStateException.class,
                            () -> liveQuestionBank.readCoverageForExecution(courseId, Set.of(skillId, fixture.foreignSkill)));
                    assertTrue(failureOnAnotherThread(() -> liveQuestionBank.readCoverageForExecution(courseId, readiness))
                            instanceof IllegalStateException);
                    TransactionTemplate requiresNew = new TransactionTemplate(transactionManager);
                    requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
                    requiresNew.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
                    assertThrows(IllegalStateException.class,
                            () -> requiresNew.execute(status -> liveQuestionBank.readCoverageForExecution(courseId, readiness)));
                    TransactionTemplate suspended = new TransactionTemplate(transactionManager);
                    suspended.setPropagationBehavior(TransactionDefinition.PROPAGATION_NOT_SUPPORTED);
                    assertThrows(IllegalStateException.class,
                            () -> suspended.execute(status -> liveQuestionBank.readCoverageForExecution(courseId, readiness)));
                    assertEquals(java.util.Map.of(), liveQuestionBank.readCoverageForExecution(courseId, Set.of()).questionCounts());
                    observed.add(liveQuestionBank.readCoverageForExecution(courseId, readiness));
                };

                var manual = at(now).start(courseId, quizId).attempt();
                at(now.plusSeconds(1)).submit(courseId, quizId, manual.attemptId(), answers(true));
                assertEquals(1, observed.size());
                assertEquals(courseId, observed.getFirst().courseId());
                assertEquals(fixture.expected(), observed.getFirst().questionCounts());
                assertThrows(IllegalStateException.class, () -> liveQuestionBank.readCoverageForExecution(courseId, readiness));

                // Actorless expiry follows the same scope with no security context at all.
                probe.onEvent = event -> observed.add(liveQuestionBank.readCoverageForExecution(courseId, readiness));
                var expiring = at(now.plusSeconds(2)).start(courseId, quizId).attempt();
                org.springframework.security.core.context.SecurityContextHolder.clearContext();
                at(expiring.expiresAt().plusSeconds(1)).finalizeExpired(expiring.attemptId());
                assertEquals(2, observed.size());
                assertEquals(fixture.expected(), observed.getLast().questionCounts());
                org.junit.jupiter.api.Assertions.assertNotNull(
                        attemptRepository.findById(expiring.attemptId()).orElseThrow().submitted_at());

                // A listener failure after a successful read rolls the unit back and leaves no scope behind.
                asLearner();
                probe.onEvent = event -> observed.add(liveQuestionBank.readCoverageForExecution(courseId, readiness));
                probe.failWhen = event -> true;
                var failing = at(now.plusSeconds(100)).start(courseId, quizId).attempt();
                assertThrows(IllegalStateException.class,
                        () -> at(now.plusSeconds(101)).submit(courseId, quizId, failing.attemptId(), answers(true)));
                assertEquals(3, observed.size());
                assertNull(jdbc.queryForObject("SELECT submitted_at FROM attempts WHERE id=?", java.sql.Timestamp.class,
                        failing.attemptId()));
                assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
                assertTrue(TransactionSynchronizationManager.getResourceMap().isEmpty());
                assertThrows(IllegalStateException.class, () -> liveQuestionBank.readCoverageForExecution(courseId, readiness));

                // A stored corrupt definition fails the execution read, so the submission commits nothing.
                probe.failWhen = event -> false;
                assertEquals(1, jdbc.update("UPDATE public.questions SET options=ARRAY['A','   '] WHERE id=?", fixture.unusedSingle));
                assertThrows(IllegalStateException.class,
                        () -> at(now.plusSeconds(102)).submit(courseId, quizId, failing.attemptId(), answers(true)));
                assertNull(jdbc.queryForObject("SELECT submitted_at FROM attempts WHERE id=?", java.sql.Timestamp.class,
                        failing.attemptId()));
            }
        }

        @Test
        void as18CoverageReadsUseTheQualifiedRuntimeRoleWithoutNewPrivileges() throws Exception {
            String role = "as18_" + UUID.randomUUID().toString().replace("-", "");
            jdbc.execute("CREATE ROLE " + role + " NOLOGIN");
            try (var fixture = new CoverageFixture(); var probe = new QuizEventProbe()) {
                jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
                String script = java.nio.file.Files.readString(java.nio.file.Path.of("..", "infrastructure", "vm", "deploy.sh"));
                String matrix = script.split("RUNTIME_PRIVILEGE_MATRIX='\n", 2)[1].split("\n'", 2)[0];
                for (String line : matrix.split("\n")) {
                    String[] fields = line.trim().split("\\s+");
                    if (!fields[1].equals("-")) jdbc.execute("GRANT " + fields[1] + " ON TABLE public." + fields[0] + " TO " + role);
                    if (!fields[2].equals("-")) jdbc.execute("GRANT " + fields[2].replace('+', ',') + " ON TABLE public." + fields[0] + " TO " + role);
                }
                Set<UUID> readiness = Set.of(skillId, fixture.emptySkill);
                asOwner();
                assertEquals(fixture.expected(), snapshot(() -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                    return liveQuestionBank.readCoverage(courseId, readiness);
                }).questionCounts());

                List<java.util.Map<UUID, Long>> observed = new java.util.concurrent.CopyOnWriteArrayList<>();
                probe.onEvent = event -> {
                    assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                    observed.add(liveQuestionBank.readCoverageForExecution(courseId, readiness).questionCounts());
                };
                asLearner();
                TransactionTemplate tx = new TransactionTemplate(transactionManager);
                tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
                var attempt = tx.execute(status -> { jdbc.execute("SET LOCAL ROLE " + role); return at(now).start(courseId, quizId).attempt(); });
                tx.execute(status -> { jdbc.execute("SET LOCAL ROLE " + role);
                    return at(now.plusSeconds(1)).submit(courseId, quizId, attempt.attemptId(), answers(true)); });
                assertEquals(List.of(fixture.expected()), observed);
            } finally {
                jdbc.execute("DROP OWNED BY " + role); jdbc.execute("DROP ROLE " + role);
            }
        }

        @Test
        void as18GuardedReadinessReadSerializesSameCourseAuthoringAndIsolatesOtherCourses() throws Exception {
            // AS18-IR-02: workers own their physical transactions; fixture rows are deleted only after quiescence.
            var run = new CoverageWorkerRun(2);
            try (run) {
                var fixture = run.fixture;
                asOwner();
                var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
                java.util.concurrent.atomic.AtomicReference<java.util.concurrent.Future<UUID>> sameCourse =
                        new java.util.concurrent.atomic.AtomicReference<>();
                java.util.concurrent.atomic.AtomicReference<UUID> otherCourseQuestion = new java.util.concurrent.atomic.AtomicReference<>();
                var held = guard.withCourseConfigurationWrite(courseId, () -> {
                    var before = liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.emptySkill));
                    int holder = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                    sameCourse.set(run.workers.submit(authoring(authentication, courseId, skillId, "Concurrent", () -> {})));
                    // Poll from an independent connection: pg_stat_activity is snapshotted per transaction.
                    org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(10)).until(() -> independentCount(
                            "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND ?=ANY(pg_blocking_pids(pid))",
                            holder) == 1);
                    assertFalse(sameCourse.get().isDone());
                    try {
                        otherCourseQuestion.set(awaitWorker(run.workers.submit(authoring(authentication, fixture.foreignCourse,
                                fixture.foreignSkill, "Other Course", () -> {})), 10, TimeUnit.SECONDS));
                    } catch (Exception failure) { throw new IllegalStateException(failure); }
                    assertEquals(before, liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.emptySkill)));
                    assertFalse(sameCourse.get().isDone());
                    return before;
                });
                assertEquals(fixture.expected(), held.questionCounts());
                UUID created = awaitWorker(sameCourse.get(), 10, TimeUnit.SECONDS);
                assertEquals(java.util.Map.of(skillId, 6L, fixture.emptySkill, 0L),
                        liveQuestionBank.readCoverage(courseId, Set.of(skillId, fixture.emptySkill)).questionCounts());
                assertEquals(java.util.Map.of(fixture.foreignSkill, 2L),
                        liveQuestionBank.readCoverage(fixture.foreignCourse, Set.of(fixture.foreignSkill)).questionCounts());
                assertEquals(skillId, jdbc.queryForObject("SELECT skill_id FROM questions WHERE id=?", UUID.class, created));
                assertEquals(fixture.foreignSkill, jdbc.queryForObject("SELECT skill_id FROM questions WHERE id=?", UUID.class,
                        otherCourseQuestion.get()));
            }
            assertWorkerResourcesReleased(run.workers);
            assertTrue(run.workers.transactions.stream().allMatch(outcome -> outcome.admission == CommitAdmission.ADMITTED));
            assertEquals(List.of(TransactionSynchronization.STATUS_COMMITTED, TransactionSynchronization.STATUS_COMMITTED),
                    run.completionsAtGate);
            assertEquals(0, run.fixture.ownedRows());
        }

        @Test
        void ct13QuizOutcomeAggregatesMultiLearnerLatestPairsHalfUpAndIgnoresUnsubmittedAndHiddenCourseFilter() {
            UUID hiddenTestQuiz = UUID.randomUUID();
            UUID diagnosticQuiz = UUID.randomUUID();
            addQuiz(hiddenTestQuiz, "test");
            addQuiz(diagnosticQuiz, "diagnostic");

            // Learner 1: quizId latest is 50.00 (supersedes older 100.00); hiddenTestQuiz is 100.00; diagnostic 0.00 excluded.
            terminal(quizId, 1, now, now.plusSeconds(10), true, true);
            terminal(quizId, 2, now.plusSeconds(20), now.plusSeconds(30), true, false);
            terminal(hiddenTestQuiz, 1, now, now.plusSeconds(10), true, true);
            terminal(diagnosticQuiz, 1, now.plusSeconds(40), now.plusSeconds(50), false, false);

            // Second joined learner: 50.00 on quizId, plus an unsubmitted attempt on hiddenTestQuiz (must not count).
            jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)",
                    UUID.randomUUID(), foreignLearner, quizId, 1,
                    java.time.OffsetDateTime.ofInstant(now, java.time.ZoneOffset.UTC),
                    java.time.OffsetDateTime.ofInstant(now.plusSeconds(60), java.time.ZoneOffset.UTC),
                    java.time.OffsetDateTime.ofInstant(now.plusSeconds(15), java.time.ZoneOffset.UTC),
                    new BigDecimal("50.00"));
            jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)",
                    UUID.randomUUID(), foreignLearner, hiddenTestQuiz, 1,
                    java.time.OffsetDateTime.ofInstant(now, java.time.ZoneOffset.UTC),
                    java.time.OffsetDateTime.ofInstant(now.plusSeconds(60), java.time.ZoneOffset.UTC),
                    null, null);

            jdbc.update("UPDATE quizzes SET publication_status='hidden' WHERE id=?", hiddenTestQuiz);
            jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?", courseId);

            // (50.00 + 100.00 + 50.00) / 3 = 66.666... -> HALF_UP 66.67 over hidden Course and hidden test Quiz.
            var combined = snapshot(() -> live.readQuizOutcome(courseId, Set.of(learner, foreignLearner)));
            assertEquals(courseId, combined.courseId());
            assertEquals(3L, combined.scoredLearnerQuizPairs());
            assertEquals(new BigDecimal("66.67"), combined.averageQuizScore());

            var singleLearner = snapshot(() -> live.readQuizOutcome(courseId, Set.of(foreignLearner)));
            assertEquals(1L, singleLearner.scoredLearnerQuizPairs());
            assertEquals(new BigDecimal("50.00"), singleLearner.averageQuizScore());

            var emptyPopulation = snapshot(() -> live.readQuizOutcome(courseId, Set.of()));
            assertEquals(0L, emptyPopulation.scoredLearnerQuizPairs());
            assertNull(emptyPopulation.averageQuizScore());
        }

        /** AS17 fixture: one persisted Attempt row; a null {@code submitted} leaves it unsubmitted. */
        void persistedAttempt(UUID user, UUID quiz, int number, Instant start, Instant submitted, String score) {
            jdbc.update("INSERT INTO attempts VALUES (?,?,?,?,?,?,?,?)", UUID.randomUUID(), user, quiz, number,
                    java.time.OffsetDateTime.ofInstant(start, java.time.ZoneOffset.UTC),
                    java.time.OffsetDateTime.ofInstant(start.plusSeconds(60), java.time.ZoneOffset.UTC),
                    submitted == null ? null : java.time.OffsetDateTime.ofInstant(submitted, java.time.ZoneOffset.UTC),
                    submitted == null ? null : new BigDecimal(score));
        }

        @Test
        void as17QuizOutcomeSelectsTheTupleLatestSubmittedPairScopesTheCourseAndRoundsAMidpointHalfUp() {
            // Equal submitted_at: the later started_at (#1, 33.33) outranks the higher attempt_number
            // and higher score (#2, 100.00); a later unsubmitted #3 cannot displace it (ADR005 §6.1).
            persistedAttempt(learner, quizId, 1, now.plusSeconds(10), now.plusSeconds(30), "33.33");
            persistedAttempt(learner, quizId, 2, now, now.plusSeconds(30), "100.00");
            persistedAttempt(learner, quizId, 3, now.plusSeconds(40), null, null);
            persistedAttempt(foreignLearner, quizId, 1, now, now.plusSeconds(20), "0.00");

            UUID outsider = user("learner");
            UUID otherCourse = UUID.randomUUID();
            UUID otherQuiz = UUID.randomUUID();
            jdbc.update("INSERT INTO courses (id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'Other AS17','Fixture','published',false)",
                    otherCourse, owner);
            jdbc.update("INSERT INTO quizzes VALUES (?,?,'Other quiz','practice',60,'published')", otherQuiz, otherCourse);
            try {
                persistedAttempt(learner, otherQuiz, 1, now, now.plusSeconds(50), "100.00");
                persistedAttempt(outsider, otherQuiz, 1, now, now.plusSeconds(50), "100.00");
                persistedAttempt(outsider, quizId, 1, now, null, null);

                // (33.33 + 0.00) / 2 = 16.665 -> HALF_UP 16.67 (HALF_EVEN or truncation would give 16.66;
                // number-first or highest-score selection 50.00; every submitted attempt 44.44).
                assertEquals(new com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome(
                                courseId, 2L, new BigDecimal("16.67")),
                        snapshot(() -> live.readQuizOutcome(courseId, Set.of(learner, foreignLearner))));
                // A populated learner whose only rows are another Course's or unsubmitted has no pair.
                var noPair = snapshot(() -> live.readQuizOutcome(courseId, Set.of(outsider)));
                assertEquals(0L, noPair.scoredLearnerQuizPairs());
                assertNull(noPair.averageQuizScore());
                // The other Course counts only its own Quiz; 100.00 is a valid upper bound.
                assertEquals(new com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome(
                                otherCourse, 2L, new BigDecimal("100.00")),
                        snapshot(() -> live.readQuizOutcome(otherCourse, Set.of(learner, outsider, foreignLearner))));
            } finally {
                jdbc.update("DELETE FROM attempts WHERE user_id=? OR quiz_id=?", outsider, otherQuiz);
                jdbc.update("DELETE FROM quizzes WHERE id=?", otherQuiz);
                jdbc.update("DELETE FROM courses WHERE id=?", otherCourse);
                jdbc.update("DELETE FROM users WHERE id=?", outsider);
            }
        }

        @Test
        void as17QuizOutcomeOnlyJoinsTheCallersReadOnlyRepeatableReadSnapshotAndKeepsItStable() {
            persistedAttempt(learner, quizId, 1, now, now.plusSeconds(10), "50.00");
            Set<UUID> population = Set.of(learner, foreignLearner);

            // Real proxies: MANDATORY joins any outer transaction, so the snapshot guard must reject these.
            TransactionTemplate readWrite = new TransactionTemplate(transactionManager);
            readWrite.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            assertThrows(IllegalStateException.class,
                    () -> readWrite.execute(status -> live.readQuizOutcome(courseId, population)));
            TransactionTemplate readCommitted = new TransactionTemplate(transactionManager);
            readCommitted.setReadOnly(true);
            readCommitted.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
            assertThrows(IllegalStateException.class,
                    () -> readCommitted.execute(status -> live.readQuizOutcome(courseId, population)));

            var inSnapshot = snapshot(() -> {
                assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
                var first = live.readQuizOutcome(courseId, population);
                try { // Another connection commits a new pair while the caller's snapshot is open.
                    java.util.concurrent.CompletableFuture.runAsync(() -> persistedAttempt(
                            foreignLearner, quizId, 1, now, now.plusSeconds(20), "100.00")).get(10, TimeUnit.SECONDS);
                } catch (Exception failure) {
                    throw new IllegalStateException(failure);
                }
                assertEquals(first, live.readQuizOutcome(courseId, population));
                return first;
            });
            assertEquals(new com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome(
                    courseId, 1L, new BigDecimal("50.00")), inSnapshot);
            assertEquals(new com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome(
                    courseId, 2L, new BigDecimal("75.00")), snapshot(() -> live.readQuizOutcome(courseId, population)));
        }
    }

}
