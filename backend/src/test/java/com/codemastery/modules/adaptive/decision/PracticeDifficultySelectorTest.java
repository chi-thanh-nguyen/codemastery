package com.codemastery.modules.adaptive.decision;

import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector;
import com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector.PracticeChoice;
import com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector.PracticeQuiz;
import com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector.PracticeSkill;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService.PracticeRecommendation;
import com.codemastery.modules.adaptive.domain.model.LessonSkill;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.Skill;
import com.codemastery.modules.adaptive.domain.repository.PathRecommendationRepository;
import com.codemastery.modules.adaptive.domain.repository.SkillRepository;
import com.codemastery.modules.assessment.application.service.QuizService;
import com.codemastery.modules.assessment.application.service.QuizService.PracticeQuizProfile;
import com.codemastery.modules.assessment.domain.model.DifficultyLevel;
import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseState;
import com.codemastery.modules.course.application.service.LessonProgressService.LessonState;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.sun.source.tree.CompilationUnitTree;
import com.sun.source.tree.IdentifierTree;
import com.sun.source.tree.MemberReferenceTree;
import com.sun.source.tree.MemberSelectTree;
import com.sun.source.tree.MethodInvocationTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.util.JavacTask;
import com.sun.source.util.TreePathScanner;
import com.sun.source.util.TreeScanner;
import com.sun.source.util.Trees;
import javax.lang.model.element.ExecutableElement;
import javax.lang.model.element.TypeElement;
import javax.lang.model.util.ElementFilter;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaFileObject;
import javax.tools.SimpleJavaFileObject;
import javax.tools.ToolProvider;
import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static com.codemastery.modules.assessment.domain.model.DifficultyLevel.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class PracticeDifficultySelectorTest {

    private static final UUID LOOPS = new UUID(0, 0x10);
    private static final UUID ARRAYS = new UUID(0, 0x11);
    // Lowercase UUID text and the signed UUID.compareTo disagree on these two: "1..." < "8..." as
    // text, while 0x8000... is a negative most-significant long and compares first when signed.
    private static final UUID TEXT_FIRST = UUID.fromString("10000000-0000-0000-0000-000000000000");
    private static final UUID SIGNED_FIRST = UUID.fromString("80000000-0000-0000-0000-000000000000");

    // B6-R11 (ADR011 §8): mapping and fallback orders.

    @Test
    void mapsAllFourMasteryStates() {
        assertEquals(EASY, PracticeDifficultySelector.targetDifficulty(MasteryState.UNKNOWN));
        assertEquals(EASY, PracticeDifficultySelector.targetDifficulty(MasteryState.WEAK));
        assertEquals(MEDIUM, PracticeDifficultySelector.targetDifficulty(MasteryState.LEARNING));
        assertEquals(HARD, PracticeDifficultySelector.targetDifficulty(MasteryState.MASTERED));
    }

    @Test
    void usesTheContractFallbackOrderForEachTarget() {
        assertEquals(List.of(EASY, MEDIUM, HARD), PracticeDifficultySelector.fallbackOrder(EASY));
        assertEquals(List.of(MEDIUM, EASY, HARD), PracticeDifficultySelector.fallbackOrder(MEDIUM));
        assertEquals(List.of(HARD, MEDIUM, EASY), PracticeDifficultySelector.fallbackOrder(HARD));
    }

    @Test
    void selectsTheFirstAvailableLevelOfTheFallbackOrder() {
        assertEquals(Optional.of(MEDIUM), PracticeDifficultySelector.selectLevel(EASY, Set.of(MEDIUM, HARD)));
        assertEquals(Optional.of(EASY), PracticeDifficultySelector.selectLevel(MEDIUM, Set.of(EASY, HARD)));
        assertEquals(Optional.of(MEDIUM), PracticeDifficultySelector.selectLevel(HARD, Set.of(EASY, MEDIUM)));
        assertEquals(Optional.of(HARD), PracticeDifficultySelector.selectLevel(MEDIUM, Set.of(HARD)));
        assertEquals(Optional.empty(), PracticeDifficultySelector.selectLevel(HARD, Set.of()));
    }

    // ADR013 §19.4 practice recommendation rule, oracles B8-P01-P06 at rule level. Profile
    // admission (hidden, test, diagnostic, foreign-skill Quizzes) belongs to Assessment's read.

    @Test
    void b8P01EachStateGetsItsTargetLevelAndReasonWithNotYetAssessedForUnknown() {
        List<PracticeQuiz> uniform = List.of(quiz(1, "Loops practice (Easy)", EASY),
                quiz(2, "Loops practice (Medium)", MEDIUM), quiz(3, "Loops practice (Hard)", HARD));

        assertChoice(MasteryState.UNKNOWN, uniform, new UUID(0, 1), EASY,
                "Recommended practice: Easy, because your skill \"Loops\" is not yet assessed.");
        assertChoice(MasteryState.WEAK, uniform, new UUID(0, 1), EASY,
                "Recommended practice: Easy, because your skill \"Loops\" is Weak.");
        assertChoice(MasteryState.LEARNING, uniform, new UUID(0, 2), MEDIUM,
                "Recommended practice: Medium, because your skill \"Loops\" is Learning.");
        assertChoice(MasteryState.MASTERED, uniform, new UUID(0, 3), HARD,
                "Recommended practice: Hard, because your skill \"Loops\" is Mastered.");
    }

    @Test
    void b8P02TheEasiestTargetGovernsAndTiesFollowTheNameOrder() {
        List<PracticeQuiz> uniform = List.of(quiz(1, "Easy set", EASY), quiz(2, "Medium set", MEDIUM));

        // The easier target wins although its skill comes last in name order.
        PracticeChoice weakest = recommend(List.of(new PracticeSkill(LOOPS, "Arrays", MasteryState.MASTERED),
                new PracticeSkill(ARRAYS, "Zulu", MasteryState.LEARNING)), uniform).orElseThrow();
        assertEquals(ARRAYS, weakest.skillId());
        assertEquals("Zulu", weakest.skillName());
        assertEquals(MEDIUM, weakest.targetDifficulty());

        UUID upper = new UUID(0, 0x20), lowerSmall = new UUID(0, 0x21), lowerLarge = new UUID(0, 0x22);
        PracticeChoice caseSensitive = recommend(List.of(new PracticeSkill(lowerSmall, "alpha", MasteryState.WEAK),
                new PracticeSkill(upper, "Zeta", MasteryState.UNKNOWN)), uniform).orElseThrow();
        assertEquals(upper, caseSensitive.skillId(), "\"Zeta\" sorts before \"alpha\" by UTF-16 code unit");
        assertEquals("Recommended practice: Easy, because your skill \"Zeta\" is not yet assessed.", caseSensitive.reason());

        PracticeChoice equalNames = recommend(List.of(new PracticeSkill(lowerLarge, "alpha", MasteryState.WEAK),
                new PracticeSkill(lowerSmall, "alpha", MasteryState.UNKNOWN)), uniform).orElseThrow();
        assertEquals(lowerSmall, equalNames.skillId());

        PracticeChoice textOrder = recommend(List.of(new PracticeSkill(SIGNED_FIRST, "alpha", MasteryState.WEAK),
                new PracticeSkill(TEXT_FIRST, "alpha", MasteryState.WEAK)), uniform).orElseThrow();
        assertEquals(TEXT_FIRST, textOrder.skillId(), "equal names fall back to lowercase UUID text, not signed order");
    }

    @Test
    void b8P03MixedDifficultyAndEmptyQuizzesAreNeverRecommended() {
        List<PracticeQuiz> profiles = List.of(quiz(1, "A mixed set", EASY, MEDIUM), quiz(2, "An empty set"),
                quiz(3, "Z hard set", HARD));

        PracticeChoice choice = recommend(List.of(new PracticeSkill(LOOPS, "Loops", MasteryState.WEAK)), profiles)
                .orElseThrow();

        assertEquals(new UUID(0, 3), choice.quizId());
        assertEquals(HARD, choice.difficulty());
        assertTrue(recommend(List.of(new PracticeSkill(LOOPS, "Loops", MasteryState.WEAK)),
                List.of(quiz(1, "A mixed set", EASY, MEDIUM, HARD))).isEmpty());
    }

    @Test
    void b8P04FallbackFollowsTheOrderAndUsesTheSecondTemplateExactlyWhenTheLevelDiffers() {
        PracticeSkill learning = new PracticeSkill(LOOPS, "Loops", MasteryState.LEARNING);

        PracticeChoice toEasy = recommend(List.of(learning), List.of(quiz(1, "Easy", EASY), quiz(2, "Hard", HARD)))
                .orElseThrow();
        assertEquals(EASY, toEasy.difficulty());
        assertEquals(MEDIUM, toEasy.targetDifficulty());
        assertTrue(toEasy.fallback());
        assertEquals("Recommended practice: Easy, because your skill \"Loops\" is Learning and no Medium practice "
                + "quiz is available for this lesson.", toEasy.reason());

        PracticeChoice toHard = recommend(List.of(learning), List.of(quiz(2, "Hard", HARD))).orElseThrow();
        assertEquals(HARD, toHard.difficulty());
        assertTrue(toHard.fallback());

        PracticeChoice weakToMedium = recommend(List.of(new PracticeSkill(LOOPS, "Loops", MasteryState.WEAK)),
                List.of(quiz(2, "Hard", HARD), quiz(3, "Medium", MEDIUM))).orElseThrow();
        assertEquals(MEDIUM, weakToMedium.difficulty());
        assertEquals("Recommended practice: Medium, because your skill \"Loops\" is Weak and no Easy practice quiz "
                + "is available for this lesson.", weakToMedium.reason());

        PracticeSkill mastered = new PracticeSkill(LOOPS, "Loops", MasteryState.MASTERED);
        PracticeChoice masteredToMedium = recommend(List.of(mastered),
                List.of(quiz(1, "Easy", EASY), quiz(3, "Medium", MEDIUM))).orElseThrow();
        assertEquals(MEDIUM, masteredToMedium.difficulty());
        assertEquals(HARD, masteredToMedium.targetDifficulty());
        assertTrue(masteredToMedium.fallback());
        assertEquals("Recommended practice: Medium, because your skill \"Loops\" is Mastered and no Hard practice "
                + "quiz is available for this lesson.", masteredToMedium.reason());

        PracticeChoice masteredToEasy = recommend(List.of(mastered), List.of(quiz(1, "Easy", EASY))).orElseThrow();
        assertEquals(EASY, masteredToEasy.difficulty());
        assertTrue(masteredToEasy.fallback());
        assertEquals("Recommended practice: Easy, because your skill \"Loops\" is Mastered and no Hard practice "
                + "quiz is available for this lesson.", masteredToEasy.reason());

        PracticeChoice exact = recommend(List.of(learning), List.of(quiz(4, "Medium", MEDIUM))).orElseThrow();
        assertFalse(exact.fallback());
        assertEquals("Recommended practice: Medium, because your skill \"Loops\" is Learning.", exact.reason());

        assertTrue(recommend(List.of(learning), List.of()).isEmpty());
    }

    @Test
    void b8P05TiesAtOneLevelAreBrokenByTitleThenUuid() {
        PracticeSkill weak = new PracticeSkill(LOOPS, "Loops", MasteryState.WEAK);

        assertEquals(new UUID(0, 9), recommend(List.of(weak),
                List.of(quiz(1, "b set", EASY), quiz(9, "B set", EASY), quiz(5, "a set", EASY))).orElseThrow().quizId());
        assertEquals(new UUID(0, 4), recommend(List.of(weak),
                List.of(quiz(7, "Same", EASY), quiz(4, "Same", EASY))).orElseThrow().quizId());
        assertEquals(TEXT_FIRST, recommend(List.of(weak), List.of(new PracticeQuiz(SIGNED_FIRST, "Same", Set.of(EASY)),
                new PracticeQuiz(TEXT_FIRST, "Same", Set.of(EASY)))).orElseThrow().quizId());
    }

    @Test
    void b8P06NoRecommendationWhenAdaptiveModeIsDisabledOrNoSkillIsMapped() {
        List<PracticeQuiz> uniform = List.of(quiz(1, "Easy", EASY));

        assertTrue(PracticeDifficultySelector.recommendPractice(false,
                List.of(new PracticeSkill(LOOPS, "Loops", MasteryState.WEAK)), uniform).isEmpty());
        assertTrue(PracticeDifficultySelector.recommendPractice(true, List.of(), uniform).isEmpty());
    }

    @Test
    void invalidInputsAreRejectedAndChoicesAreReproducible() {
        PracticeSkill weak = new PracticeSkill(LOOPS, "Loops", MasteryState.WEAK);
        List<PracticeQuiz> uniform = List.of(quiz(1, "Easy", EASY), quiz(2, "Medium", MEDIUM));

        assertEquals(recommend(List.of(weak), uniform), recommend(List.of(weak), uniform.reversed()));
        assertThrows(IllegalArgumentException.class, () -> recommend(List.of(weak, weak), uniform));
        assertThrows(IllegalArgumentException.class, () -> recommend(List.of(weak), List.of(quiz(1, "x", EASY), quiz(1, "y", HARD))));
        assertThrows(IllegalArgumentException.class, () -> recommend(Arrays.asList(weak, null), uniform));
        assertThrows(IllegalArgumentException.class, () -> new PracticeSkill(LOOPS, null, MasteryState.WEAK));
        assertThrows(IllegalArgumentException.class, () -> new PracticeQuiz(new UUID(0, 1), "x", null));
        assertThrows(IllegalArgumentException.class, () -> new PracticeSkill(LOOPS, "", MasteryState.WEAK));
        assertThrows(IllegalArgumentException.class, () -> new PracticeQuiz(new UUID(0, 1), "", Set.of(EASY)));
        assertThrows(IllegalArgumentException.class, () -> PracticeDifficultySelector.targetDifficulty(null));
        assertThrows(IllegalArgumentException.class, () -> PracticeDifficultySelector.fallbackOrder(null));
        assertThrows(IllegalArgumentException.class, () -> PracticeDifficultySelector.selectLevel(EASY, null));
        assertThrows(IllegalArgumentException.class, () -> PracticeDifficultySelector.selectLevel(null, Set.of(EASY)));
    }

    private static void assertChoice(MasteryState state, List<PracticeQuiz> profiles, UUID quiz,
                                     DifficultyLevel level, String reason) {
        PracticeChoice choice = recommend(List.of(new PracticeSkill(LOOPS, "Loops", state)), profiles).orElseThrow();
        assertEquals(quiz, choice.quizId(), state.toString());
        assertEquals(level, choice.difficulty());
        assertEquals(level, choice.targetDifficulty());
        assertFalse(choice.fallback());
        assertEquals(state, choice.skillState());
        assertEquals("Loops", choice.skillName());
        assertEquals(reason, choice.reason());
    }

    private static Optional<PracticeChoice> recommend(List<PracticeSkill> skills, List<PracticeQuiz> profiles) {
        return PracticeDifficultySelector.recommendPractice(true, skills, profiles);
    }

    private static PracticeQuiz quiz(long id, String title, DifficultyLevel... levels) {
        return new PracticeQuiz(new UUID(0, id), title, Set.of(levels));
    }

    /**
     * {@code RecommendationService.readPracticeRecommendation}: the ADR013 §19.4 REST composition over
     * test doubles of its four providers (B8-P06–P09 at service level). Real PostgreSQL, the security
     * chain and snapshot evidence are in {@code AdaptiveLearningFlowIntegrationTest}.
     */
    @Nested
    class ReadPracticeRecommendation {

        private static final UUID COURSE = new UUID(1, 1);
        private static final UUID LEARNER = new UUID(1, 2);
        private static final UUID L1 = new UUID(2, 1);
        private static final UUID L2 = new UUID(2, 2);
        private static final UUID OTHER_SKILL = new UUID(3, 3);

        private final PathRecommendationRepository history = mock(PathRecommendationRepository.class);
        private final LessonProgressService learnerStates = mock(LessonProgressService.class);
        private final SkillRepository skills = mock(SkillRepository.class);
        private final MasteryQueryService masteries = mock(MasteryQueryService.class);
        private final QuizService quizzes = mock(QuizService.class);
        private final RecommendationService service =
                new RecommendationService(history, learnerStates, skills, masteries, quizzes);

        @Test
        void composesAdmissionGraphStatesAndProfilesInOrderForExactlyTheLessonsSkills() {
            admitted(true);
            graph();
            when(masteries.readStates(LEARNER, Set.of(LOOPS, ARRAYS)))
                    .thenReturn(Map.of(LOOPS, MasteryState.MASTERED, ARRAYS, MasteryState.UNKNOWN));
            when(quizzes.readPracticeQuizProfiles(COURSE, Set.of(LOOPS, ARRAYS))).thenReturn(List.of(
                    profile(1, "A mixed set", EASY, HARD), profile(2, "Hard set", HARD),
                    profile(3, "Easy set", EASY), profile(4, "Another easy set", EASY)));

            PracticeRecommendation result = service.readPracticeRecommendation(COURSE, L1);

            assertEquals(COURSE, result.courseId());
            assertEquals(L1, result.lessonId());
            assertTrue(result.adaptiveEnabled());
            PracticeChoice choice = result.recommendation();
            assertEquals(new UUID(0, 4), choice.quizId(), "title order among the uniform Easy candidates");
            assertEquals("Another easy set", choice.quizTitle());
            assertEquals(EASY, choice.difficulty());
            assertEquals(EASY, choice.targetDifficulty());
            assertFalse(choice.fallback());
            assertEquals(ARRAYS, choice.skillId(), "the Unknown skill has the easiest target and governs");
            assertEquals("Arrays", choice.skillName());
            assertEquals(MasteryState.UNKNOWN, choice.skillState());
            assertEquals("Recommended practice: Easy, because your skill \"Arrays\" is not yet assessed.", choice.reason());

            InOrder order = inOrder(learnerStates, skills, masteries, quizzes);
            order.verify(learnerStates).readLearnerState(COURSE);
            order.verify(skills).findSkills(COURSE);
            order.verify(skills).findMappingsForSkills(Set.of(LOOPS, ARRAYS, OTHER_SKILL));
            order.verify(masteries).readStates(LEARNER, Set.of(LOOPS, ARRAYS));
            order.verify(quizzes).readPracticeQuizProfiles(COURSE, Set.of(LOOPS, ARRAYS));
            verifyNoMoreInteractions(learnerStates, skills, masteries, quizzes);
            verifyNoInteractions(history);
        }

        @Test
        void aFallbackLevelIsReportedWithTheSecondTemplate() {
            admitted(true);
            graph();
            when(masteries.readStates(LEARNER, Set.of(OTHER_SKILL))).thenReturn(Map.of(OTHER_SKILL, MasteryState.MASTERED));
            when(quizzes.readPracticeQuizProfiles(COURSE, Set.of(OTHER_SKILL)))
                    .thenReturn(List.of(profile(5, "Medium set", MEDIUM), profile(6, "Easy set", EASY)));

            PracticeChoice choice = service.readPracticeRecommendation(COURSE, L2).recommendation();

            assertEquals(MEDIUM, choice.difficulty());
            assertEquals(HARD, choice.targetDifficulty());
            assertTrue(choice.fallback());
            assertEquals("Recommended practice: Medium, because your skill \"Strings\" is Mastered and no Hard practice "
                    + "quiz is available for this lesson.", choice.reason());
        }

        @Test
        void anAdmissionFailurePropagatesBeforeAnyOtherRead() {
            when(learnerStates.readLearnerState(COURSE)).thenThrow(new AccessDeniedException("Access denied"));

            assertThrows(AccessDeniedException.class, () -> service.readPracticeRecommendation(COURSE, L1));
            verifyNoInteractions(skills, masteries, quizzes, history);
        }

        @Test
        void aLessonThatIsNotAPublishedLessonOfTheCourseIsUnavailableBeforeAnyOtherRead() {
            admitted(true);

            assertThrows(ResourceNotFoundException.class,
                    () -> service.readPracticeRecommendation(COURSE, new UUID(2, 9)));
            verifyNoInteractions(skills, masteries, quizzes, history);
        }

        @Test
        void aDisabledCourseHasNoRecommendationAndReadsNothingElse() {
            admitted(false);

            PracticeRecommendation result = service.readPracticeRecommendation(COURSE, L1);

            assertFalse(result.adaptiveEnabled());
            assertNull(result.recommendation());
            verifyNoInteractions(skills, masteries, quizzes, history);
        }

        @Test
        void aLessonWithoutMappedSkillsHasNoRecommendationAndNeverReadsStatesOrAssessment() {
            admitted(true);
            when(skills.findSkills(COURSE)).thenReturn(List.of(new Skill(LOOPS, COURSE, "Loops", null)));
            when(skills.findMappingsForSkills(Set.of(LOOPS))).thenReturn(List.of(new LessonSkill(new UUID(4, 1), L2, LOOPS)));

            PracticeRecommendation result = service.readPracticeRecommendation(COURSE, L1);

            assertTrue(result.adaptiveEnabled());
            assertNull(result.recommendation());
            verifyNoInteractions(masteries, quizzes, history);

            when(skills.findSkills(COURSE)).thenReturn(List.of());
            when(skills.findMappingsForSkills(Set.of())).thenReturn(List.of());
            assertNull(service.readPracticeRecommendation(COURSE, L1).recommendation());
            verifyNoInteractions(masteries, quizzes, history);
        }

        @Test
        void noUniformCandidateAtAnyLevelIsANullRecommendation() {
            admitted(true);
            graph();
            when(masteries.readStates(LEARNER, Set.of(OTHER_SKILL))).thenReturn(Map.of(OTHER_SKILL, MasteryState.WEAK));
            when(quizzes.readPracticeQuizProfiles(COURSE, Set.of(OTHER_SKILL)))
                    .thenReturn(List.of(profile(7, "Mixed", EASY, MEDIUM)));

            PracticeRecommendation result = service.readPracticeRecommendation(COURSE, L2);

            assertTrue(result.adaptiveEnabled());
            assertNull(result.recommendation());
        }

        @Test
        void providerAndIntegrityFailuresFailClosed() {
            when(learnerStates.readLearnerState(COURSE)).thenReturn(null);
            assertThrows(IllegalStateException.class, () -> service.readPracticeRecommendation(COURSE, L1));

            when(learnerStates.readLearnerState(COURSE)).thenReturn(state(new UUID(9, 9), true));
            assertThrows(IllegalStateException.class, () -> service.readPracticeRecommendation(COURSE, L1));

            admitted(true);
            when(skills.findSkills(COURSE)).thenReturn(List.of(new Skill(LOOPS, new UUID(9, 9), "Loops", null)));
            assertThrows(IllegalStateException.class, () -> service.readPracticeRecommendation(COURSE, L1));

            when(skills.findSkills(COURSE)).thenReturn(List.of(new Skill(LOOPS, COURSE, "Loops", null)));
            when(skills.findMappingsForSkills(Set.of(LOOPS)))
                    .thenReturn(List.of(new LessonSkill(new UUID(4, 1), L1, OTHER_SKILL)));
            assertThrows(IllegalStateException.class, () -> service.readPracticeRecommendation(COURSE, L1));

            when(skills.findMappingsForSkills(Set.of(LOOPS))).thenReturn(List.of(new LessonSkill(new UUID(4, 1), L1, LOOPS)));
            when(masteries.readStates(LEARNER, Set.of(LOOPS))).thenReturn(Map.of(LOOPS, MasteryState.WEAK));
            when(quizzes.readPracticeQuizProfiles(COURSE, Set.of(LOOPS))).thenReturn(null);
            assertThrows(IllegalStateException.class, () -> service.readPracticeRecommendation(COURSE, L1));

            assertThrows(IllegalArgumentException.class, () -> service.readPracticeRecommendation(null, L1));
            assertThrows(IllegalArgumentException.class, () -> service.readPracticeRecommendation(COURSE, null));
            verifyNoInteractions(history);
        }

        @Test
        void theReadIsOneReadOnlyRepeatableReadSnapshotThatNeverUsesThePortOrWrites() throws Exception {
            Transactional tx = RecommendationService.class
                    .getMethod("readPracticeRecommendation", UUID.class, UUID.class).getAnnotation(Transactional.class);
            assertTrue(tx.readOnly());
            assertEquals(Isolation.REPEATABLE_READ, tx.isolation());
            assertEquals(Propagation.REQUIRED, tx.propagation(), "starts the snapshot that both upstream reads join");

            // The Assessment port keeps no production caller (ADR011 §8, ADR013 §19.2); the other
            // allowlists are asserted by PracticeQuizProfilesTest and LessonProgressServiceTest.
            Set<String> names = sourceSymbols(Files.readString(Path.of("src/main/java/com/codemastery/modules/adaptive/application/"
                    + "recommendation/RecommendationService.java"))).identifiers();
            assertTrue(names.contains("readLearnerState") && names.contains("readPracticeQuizProfiles"), "executable identifiers retained");
            assertFalse(names.contains("PracticeDifficultyProvider"));
            assertFalse(names.contains("ApplicationEventPublisher"));
        }

        /** AD16 readStates takes any learner ID, so only an admitting composition may call it. */
        @Test
        void masteryStatesHaveOnlyTheApprovedAdmittingCaller() throws Exception {
            Path root = Path.of("src", "main", "java");
            Map<Path, String> sources = new LinkedHashMap<>();
            try (var files = Files.walk(root)) {
                for (Path file : files.filter(path -> path.toString().endsWith(".java")).sorted().toList()) {
                    sources.put(file, Files.readString(file));
                }
            }
            assertFalse(sources.isEmpty(), "the complete production source inventory is required");
            assertEquals(Set.of(root.resolve("com/codemastery/modules/adaptive/application/recommendation/RecommendationService.java")),
                    masteryStateCallers(sources), "Unapproved AD16 mastery state callers");
        }

        private void admitted(boolean adaptiveEnabled) {
            when(learnerStates.readLearnerState(COURSE)).thenReturn(state(COURSE, adaptiveEnabled));
        }

        private static LearnerCourseState state(UUID course, boolean adaptiveEnabled) {
            return new LearnerCourseState(course, LEARNER, new UUID(5, 1), "active", adaptiveEnabled,
                    adaptiveEnabled ? Map.of() : null,
                    List.of(new LessonState(L1, new UUID(6, 1), 1, 1, false, false),
                            new LessonState(L2, new UUID(6, 1), 1, 2, true, false)));
        }

        /** L1 maps Loops and Arrays, L2 maps Strings; a foreign Lesson's mapping is ignored. */
        private void graph() {
            when(skills.findSkills(COURSE)).thenReturn(List.of(new Skill(LOOPS, COURSE, "Loops", null),
                    new Skill(ARRAYS, COURSE, "Arrays", "Lists"), new Skill(OTHER_SKILL, COURSE, "Strings", null)));
            when(skills.findMappingsForSkills(Set.of(LOOPS, ARRAYS, OTHER_SKILL))).thenReturn(List.of(
                    new LessonSkill(new UUID(4, 1), L1, LOOPS), new LessonSkill(new UUID(4, 2), L1, ARRAYS),
                    new LessonSkill(new UUID(4, 3), L2, OTHER_SKILL), new LessonSkill(new UUID(4, 4), new UUID(2, 7), LOOPS)));
        }

        @Test
        void callerScannerHandlesLongLiteralsAndPreservesTheOtherSourceAssertions() throws Exception {
            var parsed = sourceSymbols("class C { String s = \"" + "x".repeat(100_000)
                    + "\"; void r() { masteries.readStates(a, b); } }");
            assertEquals(Set.of("readStates"), parsed.calls());
            var names = sourceSymbols("class C { String s = \"PracticeDifficultyProvider ApplicationEventPublisher\"; "
                    + "void r() { service.readLearnerState(id); service.readPracticeQuizProfiles(id, skills); } }").identifiers();
            assertTrue(names.containsAll(Set.of("readLearnerState", "readPracticeQuizProfiles")));
            assertFalse(names.contains("PracticeDifficultyProvider"));
            assertFalse(names.contains("ApplicationEventPublisher"));
            assertTrue(sourceSymbols("class C { ApplicationEventPublisher publisher; PracticeDifficultyProvider port; }")
                    .identifiers().containsAll(Set.of("ApplicationEventPublisher", "PracticeDifficultyProvider")));
        }

        @Test
        void callerScannerKeepsCallsAndReferencesOutsideEveryLiteralAndCommentKind() throws Exception {
            String source = "class C { String url = \"https://example.test/* x.readStates( */\"; "
                    + "String escaped = \"\\\" // x::readStates\"; char quote = '\"'; "
                    + "String sql = \"\"\"\n x.readStates(a, b); // \" /* bare quote \"\n\"\"\"; "
                    + "/* x::readStates */ void r() { // x.readStates(a,b)\n"
                    + "unauthorized /* comment */ . readStates(a, b); Object f = other::readStates; } }";
            assertEquals(Set.of("readStates"), sourceSymbols(source).calls());
            assertTrue(sourceSymbols("class C { String s = \"x.readStates(a,b)\"; char c = '/'; }").calls().isEmpty());
        }

        @Test
        void callerScannerUsesCompilerUnicodeTranslationAndEscapeEligibility() throws Exception {
            String slash = Character.toString(92); // Build raw escapes without this test's own Unicode translation.
            String line = slash + "u000a", quote = slash + "u0022";
            List<String> calls = List.of(
                    "service.readStates(learner, java.util.Set.of());",
                    "service /* receiver */ . /* name */ readStates(learner, java.util.Set.of());",
                    reference("service::readStates"),
                    "// physical comment " + line + " service.readStates(learner, java.util.Set.of());",
                    "service.r" + slash + "u0065adStates(learner, java.util.Set.of());",
                    "service" + slash + "u002ereadStates(learner, java.util.Set.of());",
                    reference("service" + slash + "u003a" + slash + "u003areadStates"),
                    "/* comment " + slash + "u002a" + slash + "u002f service.readStates(learner, java.util.Set.of());",
                    "// ineligible pair then eligible third " + slash.repeat(3) + "u000a service.readStates(learner, java.util.Set.of());");
            List<String> controls = List.of(
                    "// service.readStates(learner, java.util.Set.of());",
                    slash + "u002f" + slash + "u002f service.readStates(learner, java.util.Set.of());",
                    "String s = " + quote + "service.readStates(learner, java.util.Set.of());" + quote + ";",
                    "String s = \"" + slash.repeat(2) + "u000a service.readStates(learner, java.util.Set.of());\";",
                    "// ineligible escape " + slash.repeat(2) + "u000a service.readStates(learner, java.util.Set.of());",
                    "String s = \"" + slash + "u005c" + slash + "u0022\";",
                    "String s = \"\"\"\nservice.readStates(learner, java.util.Set.of());\n\"\"\";");
            Map<Path, String> sources = new LinkedHashMap<>();
            Set<Path> expected = new HashSet<>();
            int index = 0;
            for (String statement : calls) {
                String name = "Caller" + index++;
                Path file = Path.of("probe", name + ".java");
                sources.put(file, callerSource(name, statement)); expected.add(file);
            }
            for (String statement : controls) {
                String name = "Caller" + index++;
                sources.put(Path.of("probe", name + ".java"), callerSource(name, statement));
            }
            Path inherited = Path.of("probe/Inherited.java");
            sources.put(inherited, "package probe; class Inherited extends " + MasteryQueryService.class.getCanonicalName()
                    + " { Inherited() { super(null, null, null, null, null, null, null, null); } "
                    + "void r(java.util.UUID learner) { readStates(learner, java.util.Set.of()); } }");
            expected.add(inherited);
            sources.put(Path.of("probe/Unrelated.java"), "package probe; class Unrelated { void readStates() {} "
                    + "void r() { readStates(); Runnable f = this::readStates; } }");
            assertEquals(expected, masteryStateCallers(sources));
        }

        @Test
        void callerScannerRejectsParseAndResolutionErrorsRatherThanReturningAnEmptyInventory() {
            assertThrows(AssertionError.class, () -> masteryStateCallers(Map.of(Path.of("probe/Broken.java"), "class Broken {")));
            assertThrows(AssertionError.class, () -> masteryStateCallers(Map.of(Path.of("probe/Missing.java"),
                    "class Missing { void r() { absent.readStates(); } }")));
        }

        private static String reference(String expression) {
            return "java.util.function.BiFunction<java.util.UUID, java.util.Collection<java.util.UUID>, "
                    + "java.util.Map<java.util.UUID, com.codemastery.modules.adaptive.domain.model.MasteryState>> f = " + expression + ";";
        }

        private static String callerSource(String name, String statement) {
            return "package probe; class " + name + " { void r("
                    + MasteryQueryService.class.getCanonicalName() + " service, java.util.UUID learner) {\n"
                    + statement + "\n} }";
        }

        private record SourceSymbols(Set<String> identifiers, Set<String> calls) {}

        /** JDK parsing handles Unicode before comments, literals and executable tokens; no source is executed. */
        private static SourceSymbols sourceSymbols(String source) throws IOException {
            return inspectJava(Map.of(Path.of("probe/Source.java"), source), false, (task, units) -> {
                Set<String> identifiers = new HashSet<>(), calls = new HashSet<>();
                var scanner = new TreeScanner<Void, Void>() {
                    @Override public Void visitIdentifier(IdentifierTree node, Void unused) {
                        identifiers.add(node.getName().toString()); return super.visitIdentifier(node, unused);
                    }
                    @Override public Void visitMemberSelect(MemberSelectTree node, Void unused) {
                        identifiers.add(node.getIdentifier().toString()); return super.visitMemberSelect(node, unused);
                    }
                    @Override public Void visitMethodInvocation(MethodInvocationTree node, Void unused) {
                        calls.add(node.getMethodSelect() instanceof MemberSelectTree member ? member.getIdentifier().toString()
                                : ((IdentifierTree) node.getMethodSelect()).getName().toString());
                        return super.visitMethodInvocation(node, unused);
                    }
                    @Override public Void visitMemberReference(MemberReferenceTree node, Void unused) {
                        calls.add(node.getName().toString()); return super.visitMemberReference(node, unused);
                    }
                };
                units.forEach(unit -> scanner.scan(unit, null));
                return new SourceSymbols(Set.copyOf(identifiers), Set.copyOf(calls));
            });
        }

        /** Resolve the actual AD16 method, including inherited calls and member references. */
        private static Set<Path> masteryStateCallers(Map<Path, String> sources) throws IOException {
            Map<URI, Path> paths = new LinkedHashMap<>();
            sources.keySet().forEach(path -> paths.put(path.toAbsolutePath().toUri(), path));
            return inspectJava(sources, true, (task, units) -> {
                var elements = task.getElements();
                TypeElement owner = elements.getTypeElement(MasteryQueryService.class.getCanonicalName());
                assertNotNull(owner, "AD16 service must resolve");
                var methods = ElementFilter.methodsIn(owner.getEnclosedElements()).stream()
                        .filter(method -> method.getSimpleName().contentEquals("readStates")).toList();
                assertEquals(1, methods.size(), "the approved AD16 read must resolve uniquely");
                ExecutableElement target = methods.getFirst();
                Trees trees = Trees.instance(task);
                Set<Path> callers = new HashSet<>();
                var scanner = new TreePathScanner<Void, Void>() {
                    private void recordCall(boolean implicitSelfCall) {
                        if (!(trees.getElement(getCurrentPath()) instanceof ExecutableElement method)
                                || !(method.equals(target) || elements.overrides(method, target, (TypeElement) method.getEnclosingElement()))) return;
                        // Existing admitted guidance reads its own states. This is not a new external caller.
                        var enclosing = getCurrentPath().getParentPath();
                        while (enclosing != null && !(enclosing.getLeaf() instanceof MethodTree)) enclosing = enclosing.getParentPath();
                        if (implicitSelfCall && enclosing != null && trees.getElement(enclosing) instanceof ExecutableElement caller
                                && caller.getEnclosingElement().equals(owner) && caller.getSimpleName().contentEquals("readAdaptiveGuidance")) return;
                        Path path = paths.get(getCurrentPath().getCompilationUnit().getSourceFile().toUri());
                        assertNotNull(path, "every parsed caller belongs to the source inventory"); callers.add(path);
                    }
                    @Override public Void visitMethodInvocation(MethodInvocationTree node, Void unused) {
                        recordCall(node.getMethodSelect() instanceof IdentifierTree); return super.visitMethodInvocation(node, unused);
                    }
                    @Override public Void visitMemberReference(MemberReferenceTree node, Void unused) {
                        recordCall(false); return super.visitMemberReference(node, unused);
                    }
                };
                units.forEach(unit -> scanner.scan(unit, null));
                return Set.copyOf(callers);
            });
        }

        private static <T> T inspectJava(Map<Path, String> sources, boolean resolve,
                java.util.function.BiFunction<JavacTask, List<CompilationUnitTree>, T> inspect) throws IOException {
            var compiler = ToolProvider.getSystemJavaCompiler();
            assertNotNull(compiler, "Caller oracles require the project's JDK");
            var diagnostics = new DiagnosticCollector<JavaFileObject>();
            var inputs = sources.entrySet().stream().map(entry -> new SimpleJavaFileObject(entry.getKey().toAbsolutePath().toUri(), JavaFileObject.Kind.SOURCE) {
                @Override public CharSequence getCharContent(boolean ignoreEncodingErrors) { return entry.getValue(); }
            }).toList();
            try (var manager = compiler.getStandardFileManager(diagnostics, null, null)) {
                var task = (JavacTask) compiler.getTask(null, manager, diagnostics,
                        List.of("-proc:none", "-classpath", System.getProperty("java.class.path")), null, inputs);
                List<CompilationUnitTree> units = new ArrayList<>(); task.parse().forEach(units::add);
                if (resolve) task.analyze();
                assertFalse(diagnostics.getDiagnostics().stream().anyMatch(d -> d.getKind() == Diagnostic.Kind.ERROR),
                        () -> "Cannot inspect Java caller inventory: " + diagnostics.getDiagnostics());
                return inspect.apply(task, units);
            }
        }

        private static PracticeQuizProfile profile(long id, String title, DifficultyLevel... levels) {
            return new PracticeQuizProfile(new UUID(0, id), title, Set.of(levels));
        }
    }
}
