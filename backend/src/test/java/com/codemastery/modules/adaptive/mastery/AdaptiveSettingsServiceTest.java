package com.codemastery.modules.adaptive.mastery;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Configuration;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.ConfigurationPreconditionFailed;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.IfNoneMatch;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Policy;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.WritePreconditions;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.GraphSnapshot;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.MappingReference;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.SkillReference;
import com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.QuestionBankService;
import com.codemastery.modules.assessment.application.service.QuestionBankService.CoverageSnapshot;
import com.codemastery.modules.course.application.service.CourseManagementService;
import com.codemastery.modules.course.application.service.CourseManagementService.AdaptiveConfiguration;
import com.codemastery.modules.course.application.service.CourseStructureService;
import com.codemastery.modules.course.application.service.CourseStructureService.LessonReference;
import com.codemastery.modules.course.application.service.CourseStructureService.StructureSnapshot;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdaptiveSettingsServiceTest {

    private static final UUID COURSE = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID OTHER_COURSE = UUID.fromString("22222222-2222-2222-2222-222222222222");
    private static final UUID CHAPTER = UUID.fromString("33333333-3333-3333-3333-333333333333");
    private static final UUID LESSON_PUB = UUID.fromString("44444444-4444-4444-4444-444444444444");
    private static final UUID LESSON_HIDDEN = UUID.fromString("55555555-5555-5555-5555-555555555555");
    private static final UUID SKILL_A = UUID.fromString("aaaaaaaa-0000-0000-0000-000000000001");
    private static final UUID SKILL_B = UUID.fromString("bbbbbbbb-0000-0000-0000-000000000002");

    private static final Policy VALID_POLICY = new Policy(
            new RationalThreshold(1, 2),
            new RationalThreshold(3, 4),
            2);

    private static final Policy ALT_POLICY = new Policy(
            new RationalThreshold(1, 3),
            new RationalThreshold(4, 5),
            2);

    @Mock
    private CourseManagementService courseConfiguration;
    @Mock
    private CourseStructureService courseStructure;
    @Mock
    private SkillGraphService skillGraph;
    @Mock
    private QuestionBankService questionBank;
    @Mock
    private AttemptService attempts;
    @Mock
    private LearnerSkillMasteryRepository masteries;

    private AdaptiveSettingsService service;

    @BeforeEach
    void setUp() {
        service = new AdaptiveSettingsService(
                courseConfiguration,
                courseStructure,
                skillGraph,
                questionBank,
                attempts,
                masteries);

        lenient().when(courseConfiguration.tryWithCourseConfigurationWrite(eq(COURSE), any()))
                .thenAnswer(invocation -> {
                    Supplier<?> work = invocation.getArgument(1);
                    return work.get();
                });
    }

    @Test
    void readAllowsLegacyDisabledNullPolicyAndProducesCanonicalStrongSha256Etag() {
        when(courseConfiguration.readAdaptiveConfiguration(COURSE))
                .thenReturn(new AdaptiveConfiguration(COURSE, false, null));

        Configuration config = service.read(COURSE);

        assertAll(
                () -> assertEquals(COURSE, config.courseId()),
                () -> assertFalse(config.adaptiveEnabled()),
                () -> assertNull(config.policy()),
                () -> assertTrue(config.etag().matches("^\"sha256-[0-9a-f]{64}\"$")));
    }

    @Test
    void readNormalizesStoredRationalsAndRejectsMalformedStoredPolicy() {
        Map<String, Object> unreduced = Map.of(
                "weak", Map.of("numerator", 2, "denominator", 4),
                "mastered", Map.of("numerator", 6, "denominator", 8),
                "minimumQuestionsPerSkill", 2);
        when(courseConfiguration.readAdaptiveConfiguration(COURSE))
                .thenReturn(new AdaptiveConfiguration(COURSE, true, unreduced));

        Configuration config = service.read(COURSE);
        assertEquals(new RationalThreshold(1, 2), config.policy().weak());
        assertEquals(new RationalThreshold(3, 4), config.policy().mastered());

        Map<String, Object> extraKey = Map.of(
                "weak", Map.of("numerator", 1, "denominator", 2),
                "mastered", Map.of("numerator", 3, "denominator", 4),
                "minimumQuestionsPerSkill", 2,
                "unexpected", 1);
        when(courseConfiguration.readAdaptiveConfiguration(COURSE))
                .thenReturn(new AdaptiveConfiguration(COURSE, false, extraKey));
        assertThrows(IllegalStateException.class, () -> service.read(COURSE));
    }

    @Test
    void enablementSucceedsWhenPublishedLessonsMappedAndCoverageMeetsMinimumIgnoringUnmappedHiddenLesson() {
        AdaptiveConfiguration legacy = new AdaptiveConfiguration(COURSE, false, null);
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(legacy);
        String tag = service.read(COURSE).etag();

        when(attempts.hasSubmittedAttempts(COURSE)).thenReturn(false);
        when(skillGraph.readSkillIds(COURSE)).thenReturn(List.of(SKILL_A, SKILL_B));
        when(masteries.existsAnyForSkills(Set.of(SKILL_A, SKILL_B))).thenReturn(false);

        when(courseStructure.readStructure(COURSE)).thenReturn(new StructureSnapshot(
                COURSE,
                List.of(
                        new LessonReference(LESSON_PUB, CHAPTER, 1, 1, true),
                        new LessonReference(LESSON_HIDDEN, CHAPTER, 1, 2, false))));
        when(skillGraph.readGraph(COURSE)).thenReturn(new GraphSnapshot(
                COURSE,
                List.of(new SkillReference(SKILL_A, "A", null), new SkillReference(SKILL_B, "B", null)),
                List.of(),
                List.of(new MappingReference(LESSON_PUB, SKILL_A))));
        when(questionBank.readCoverage(COURSE, Set.of(SKILL_A, SKILL_B)))
                .thenReturn(new CoverageSnapshot(COURSE, Map.of(SKILL_A, 2L, SKILL_B, 3L)));

        Policy unreducedRequest = new Policy(
                new RationalThreshold(2, 4),
                new RationalThreshold(6, 8),
                2);

        Configuration updated = service.update(
                COURSE,
                new WritePreconditions(Set.of(tag), Optional.empty()),
                true,
                unreducedRequest);

        assertAll(
                () -> assertTrue(updated.adaptiveEnabled()),
                () -> assertEquals(new RationalThreshold(1, 2), updated.policy().weak()),
                () -> assertEquals(new RationalThreshold(3, 4), updated.policy().mastered()),
                () -> assertNotEquals(tag, updated.etag()));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> settingsCaptor = ArgumentCaptor.forClass(Map.class);
        verify(courseConfiguration).writeAdaptiveConfiguration(eq(COURSE), eq(legacy), eq(true), settingsCaptor.capture());
        assertEquals(Map.of("numerator", 1, "denominator", 2), settingsCaptor.getValue().get("weak"));
    }

    @Test
    void enablementRefusesWith409AndExplainsUnmetMappingOrCoverageConditions() {
        AdaptiveConfiguration initial = new AdaptiveConfiguration(COURSE, false, toMap(VALID_POLICY));
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(initial);
        String tag = service.read(COURSE).etag();

        when(courseStructure.readStructure(COURSE)).thenReturn(new StructureSnapshot(
                COURSE,
                List.of(new LessonReference(LESSON_PUB, CHAPTER, 1, 1, true))));
        when(skillGraph.readGraph(COURSE)).thenReturn(new GraphSnapshot(
                COURSE,
                List.of(new SkillReference(SKILL_A, "A", null)),
                List.of(),
                List.of()));
        when(questionBank.readCoverage(COURSE, Set.of(SKILL_A)))
                .thenReturn(new CoverageSnapshot(COURSE, Map.of(SKILL_A, 1L)));

        BusinessRuleException ex = assertThrows(
                BusinessRuleException.class,
                () -> service.update(COURSE, new WritePreconditions(Set.of(tag), Optional.empty()), true, VALID_POLICY));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getPublicDetail().contains("published lesson"));
        assertTrue(ex.getPublicDetail().contains("question"));
        verify(courseConfiguration, never()).writeAdaptiveConfiguration(any(), any(), anyBoolean(), any());
    }

    @Test
    void enablementFailsClosed500OnForeignOrIncompleteCoverageProviderResult() {
        AdaptiveConfiguration initial = new AdaptiveConfiguration(COURSE, false, toMap(VALID_POLICY));
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(initial);
        String tag = service.read(COURSE).etag();

        when(courseStructure.readStructure(COURSE)).thenReturn(new StructureSnapshot(
                COURSE,
                List.of(new LessonReference(LESSON_PUB, CHAPTER, 1, 1, true))));
        when(skillGraph.readGraph(COURSE)).thenReturn(new GraphSnapshot(
                COURSE,
                List.of(new SkillReference(SKILL_A, "A", null), new SkillReference(SKILL_B, "B", null)),
                List.of(),
                List.of(new MappingReference(LESSON_PUB, SKILL_A))));
        when(questionBank.readCoverage(COURSE, Set.of(SKILL_A, SKILL_B)))
                .thenReturn(new CoverageSnapshot(OTHER_COURSE, Map.of(SKILL_A, 5L, SKILL_B, 5L)));

        assertThrows(
                IllegalStateException.class,
                () -> service.update(COURSE, new WritePreconditions(Set.of(tag), Optional.empty()), true, VALID_POLICY));
        verify(courseConfiguration, never()).writeAdaptiveConfiguration(any(), any(), anyBoolean(), any());
    }

    @Test
    void disablingRequiresValidPolicyWithoutCoverageOrMappingsAndPreservesOtherChecks() {
        AdaptiveConfiguration enabled = new AdaptiveConfiguration(COURSE, true, toMap(VALID_POLICY));
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(enabled);
        String tag = service.read(COURSE).etag();

        Policy changedN = new Policy(VALID_POLICY.weak(), VALID_POLICY.mastered(), 5);
        Configuration result = service.update(
                COURSE,
                new WritePreconditions(Set.of(tag), Optional.empty()),
                false,
                changedN);

        assertFalse(result.adaptiveEnabled());
        assertEquals(5, result.policy().minimumQuestionsPerSkill());
        verifyNoInteractions(courseStructure, questionBank, attempts, masteries);
        verify(courseConfiguration).writeAdaptiveConfiguration(eq(COURSE), eq(enabled), eq(false), any());
    }

    @Test
    void thresholdChangeRefused409WhenSubmittedAttemptsOrAnyMasteryRowExist() {
        AdaptiveConfiguration current = new AdaptiveConfiguration(COURSE, false, toMap(VALID_POLICY));
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(current);
        String tag = service.read(COURSE).etag();

        when(attempts.hasSubmittedAttempts(COURSE)).thenReturn(true);
        BusinessRuleException attemptBlocked = assertThrows(
                BusinessRuleException.class,
                () -> service.update(COURSE, new WritePreconditions(Set.of(tag), Optional.empty()), false, ALT_POLICY));
        assertEquals(HttpStatus.CONFLICT, attemptBlocked.getStatus());

        when(attempts.hasSubmittedAttempts(COURSE)).thenReturn(false);
        when(skillGraph.readSkillIds(COURSE)).thenReturn(List.of(SKILL_A));
        when(masteries.existsAnyForSkills(Set.of(SKILL_A))).thenReturn(true);
        BusinessRuleException masteryBlocked = assertThrows(
                BusinessRuleException.class,
                () -> service.update(COURSE, new WritePreconditions(Set.of(tag), Optional.empty()), false, ALT_POLICY));
        assertEquals(HttpStatus.CONFLICT, masteryBlocked.getStatus());

        verify(courseConfiguration, never()).writeAdaptiveConfiguration(any(), any(), anyBoolean(), any());
    }

    @Test
    void equivalentGcdRatioIsNotTreatedAsThresholdChangeEvenWhenHistoryExists() {
        AdaptiveConfiguration current = new AdaptiveConfiguration(COURSE, false, toMap(VALID_POLICY));
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(current);
        String tag = service.read(COURSE).etag();

        Policy equivalent = new Policy(
                new RationalThreshold(2, 4),
                new RationalThreshold(6, 8),
                3);
        Configuration updated = service.update(
                COURSE,
                new WritePreconditions(Set.of(tag), Optional.empty()),
                false,
                equivalent);

        assertEquals(3, updated.policy().minimumQuestionsPerSkill());
        verifyNoInteractions(attempts, masteries);
    }

    @Test
    void preconditionsEnforceIfMatchAndIfNoneMatchBeforeHistoryReadinessOrWrites() {
        AdaptiveConfiguration current = new AdaptiveConfiguration(COURSE, false, toMap(VALID_POLICY));
        when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(current);
        String currentTag = service.read(COURSE).etag();
        String staleTag = "\"sha256-0000000000000000000000000000000000000000000000000000000000000000\"";

        // Stale or weak-only If-Match (empty strong set) -> 412
        assertThrows(ConfigurationPreconditionFailed.class, () -> service.update(
                COURSE, new WritePreconditions(Set.of(staleTag), Optional.empty()), false, VALID_POLICY));
        assertThrows(ConfigurationPreconditionFailed.class, () -> service.update(
                COURSE, new WritePreconditions(Set.of(), Optional.empty()), false, VALID_POLICY));

        // Matching If-Match + matching If-None-Match (or *) -> 412 even on no-op body
        assertThrows(ConfigurationPreconditionFailed.class, () -> service.update(
                COURSE,
                new WritePreconditions(Set.of(currentTag), Optional.of(new IfNoneMatch(false, Set.of(currentTag)))),
                false,
                VALID_POLICY));
        assertThrows(ConfigurationPreconditionFailed.class, () -> service.update(
                COURSE,
                new WritePreconditions(Set.of(currentTag), Optional.of(new IfNoneMatch(true, Set.of()))),
                false,
                VALID_POLICY));

        verifyNoInteractions(attempts, masteries, courseStructure, skillGraph, questionBank);
        verify(courseConfiguration, never()).writeAdaptiveConfiguration(any(), any(), anyBoolean(), any());

        // Matching If-Match + nonmatching or empty If-None-Match -> succeeds
        Configuration ok = service.update(
                COURSE,
                new WritePreconditions(Set.of(currentTag), Optional.of(new IfNoneMatch(false, Set.of(staleTag)))),
                false,
                VALID_POLICY);
        assertFalse(ok.adaptiveEnabled());
    }

    @Test
    void ownershipRefusalPropagatesWithoutReadsOrWrites() {
        when(courseConfiguration.readAdaptiveConfiguration(COURSE))
                .thenThrow(new AccessDeniedException("Access denied"));
        assertThrows(AccessDeniedException.class, () -> service.read(COURSE));

        when(courseConfiguration.tryWithCourseConfigurationWrite(eq(COURSE), any()))
                .thenThrow(new ResourceNotFoundException("Resource not available"));
        assertThrows(ResourceNotFoundException.class, () -> service.update(
                COURSE,
                new WritePreconditions(Set.of("\"sha256-a\""), Optional.empty()),
                false,
                VALID_POLICY));
        verifyNoInteractions(attempts, masteries, courseStructure, skillGraph, questionBank);
    }

    @Test
    void storedPolicyRejectsCoercionsAndMaximumIntegerFractionsRemainExact() {
        for (Object invalid : List.of("1", true, 1.0d, new java.math.BigDecimal("1.0"),
                new java.math.BigInteger("2147483648"), 0, -1)) {
            when(courseConfiguration.readAdaptiveConfiguration(COURSE)).thenReturn(new AdaptiveConfiguration(COURSE,
                    false, Map.of("weak", Map.of("numerator", invalid, "denominator", 2),
                            "mastered", Map.of("numerator", 3, "denominator", 4), "minimumQuestionsPerSkill", 1)));
            assertThrows(IllegalStateException.class, () -> service.read(COURSE));
        }
        int max = Integer.MAX_VALUE;
        Policy extreme = new Policy(new RationalThreshold(max-2,max), new RationalThreshold(max-1,max), max);
        assertEquals(max, extreme.minimumQuestionsPerSkill());
        assertThrows(IllegalArgumentException.class, () -> new Policy(extreme.mastered(), extreme.weak(), 1));
        assertThrows(IllegalArgumentException.class, () -> new Policy(extreme.weak(), extreme.weak(), 1));
    }

    @Test
    void coverageRequiresExactlyAllSkillsAndNonnegativeCountsIncludingUnmappedSkills() {
        when(courseConfiguration.readAdaptiveConfiguration(COURSE))
                .thenReturn(new AdaptiveConfiguration(COURSE, false, toMap(VALID_POLICY)));
        String tag = service.read(COURSE).etag();
        when(courseStructure.readStructure(COURSE)).thenReturn(new StructureSnapshot(COURSE,
                List.of(new LessonReference(LESSON_PUB, CHAPTER, 1, 1, true))));
        when(skillGraph.readGraph(COURSE)).thenReturn(new GraphSnapshot(COURSE,
                List.of(new SkillReference(SKILL_A,"A",null),new SkillReference(SKILL_B,"B",null)),
                List.of(),List.of(new MappingReference(LESSON_PUB,SKILL_A))));
        for (Map<UUID,Long> invalid : List.of(Map.<UUID,Long>of(), Map.of(SKILL_A,5L),
                Map.of(SKILL_A,5L,SKILL_B,5L,OTHER_COURSE,5L))) {
            CoverageSnapshot snapshot = new CoverageSnapshot(COURSE,invalid);
            when(questionBank.readCoverage(COURSE,Set.of(SKILL_A,SKILL_B))).thenReturn(snapshot);
            assertThrows(IllegalStateException.class, () -> service.update(COURSE,
                    new WritePreconditions(Set.of(tag),Optional.empty()),true,VALID_POLICY));
        }
        // The real producer record itself rejects null/negative counts before consumption.
        assertThrows(IllegalArgumentException.class, () -> new CoverageSnapshot(COURSE,Map.of(SKILL_A,-1L)));
        assertThrows(NullPointerException.class, () -> new CoverageSnapshot(COURSE,java.util.Collections.singletonMap(SKILL_A,null)));
        when(questionBank.readCoverage(COURSE,Set.of(SKILL_A,SKILL_B)))
                .thenReturn(new CoverageSnapshot(COURSE,Map.of(SKILL_A,5L,SKILL_B,0L)));
        BusinessRuleException insufficient=assertThrows(BusinessRuleException.class, () -> service.update(COURSE,
                new WritePreconditions(Set.of(tag),Optional.empty()),true,VALID_POLICY));
        assertEquals(HttpStatus.CONFLICT,insufficient.getStatus());
        assertTrue(insufficient.getPublicDetail().contains("1 skill(s)"));
        verify(courseConfiguration,never()).writeAdaptiveConfiguration(any(),any(),anyBoolean(),any());
    }

    private static Map<String, Object> toMap(Policy policy) {
        return Map.of(
                "weak", Map.of("numerator", policy.weak().numerator(), "denominator", policy.weak().denominator()),
                "mastered", Map.of("numerator", policy.mastered().numerator(), "denominator", policy.mastered().denominator()),
                "minimumQuestionsPerSkill", policy.minimumQuestionsPerSkill());
    }
}