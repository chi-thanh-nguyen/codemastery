package com.codemastery.modules.adaptive.mastery;

import com.codemastery.common.api.PageResponse;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import com.codemastery.modules.adaptive.application.mastery.PlacementDiagnosticService;
import com.codemastery.modules.adaptive.domain.model.*;
import com.codemastery.modules.adaptive.domain.repository.*;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.course.application.service.CourseStructureService;
import com.codemastery.modules.course.application.service.LessonProgressService;
import org.junit.jupiter.api.*;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MasteryQueryServiceTest {
    private final UUID course = new UUID(0, 1), learner = new UUID(0, 2), enrollment = new UUID(0, 3);
    private final UUID a = new UUID(0, 10), b = new UUID(0, 11), c = new UUID(0, 12), d = new UUID(0, 13);
    private final UUID lesson = new UUID(0, 20), hidden = new UUID(0, 21), chapter = new UUID(0, 22);
    private final LearnerSkillMasteryRepository mastery = mock(LearnerSkillMasteryRepository.class);
    private final LessonProgressService courses = mock(LessonProgressService.class);
    private final PlacementDiagnosticService placement = mock(PlacementDiagnosticService.class);
    private final SkillRepository skills = mock(SkillRepository.class);
    private final PathRecommendationRepository history = mock(PathRecommendationRepository.class);
    private final CourseStructureService structure = mock(CourseStructureService.class);
    private final AttemptService attempts = mock(AttemptService.class);
    private final UserAccountService identities = mock(UserAccountService.class);
    private final MasteryQueryService service = new MasteryQueryService(mastery,courses,placement,skills,history,structure,attempts,identities);

    @BeforeEach void snapshot() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.setCurrentTransactionReadOnly(true);
        TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(Isolation.REPEATABLE_READ.value());
    }
    @AfterEach void clear() { TransactionSynchronizationManager.clear(); }
    private LessonProgressService.LearnerCourseState state() {
        return new LessonProgressService.LearnerCourseState(course,learner,enrollment,"active",true,null,
                List.of(new LessonProgressService.LessonState(lesson,chapter,2,4,false,false)));
    }
    private void graph() {
        when(skills.findSkills(course)).thenReturn(List.of(new Skill(b,course,"b",null),new Skill(a,course,"A",null)));
        when(skills.findPrerequisites(course)).thenReturn(List.of(new SkillPrerequisite(UUID.randomUUID(),course,b,a)));
        when(skills.findMappingsForSkills(anyCollection())).thenReturn(List.of(new LessonSkill(UUID.randomUUID(),lesson,a),new LessonSkill(UUID.randomUUID(),hidden,a)));
        when(mastery.findStates(learner,Set.of(a,b))).thenReturn(Map.of(a,MasteryState.UNKNOWN,b,MasteryState.WEAK));
    }
    @Test void learnerMapKeepsEverySkillUnknownPrerequisiteDirectionAndPublishedCanonicalMappings() {
        graph(); when(courses.readLearnerState(course)).thenReturn(state());
        when(attempts.readMyLatestSkillEvidence(course,Set.of(a,b))).thenReturn(new AttemptService.LatestSkillEvidence(course,learner,Map.of()));
        var result=service.readMasteryMap(course);
        assertEquals(List.of(a,b),result.skills().stream().map(MasteryQueryService.MasterySkillView::id).toList());
        assertEquals(MasteryState.UNKNOWN,result.skills().get(0).state());
        assertEquals(MasteryState.WEAK,result.skills().get(1).state());
        assertEquals(List.of(a),result.skills().get(1).prerequisiteSkillIds());
        assertEquals(List.of(lesson),result.skills().getFirst().relatedLessonIds());
        assertNull(result.skills().getFirst().latestScore()); assertNull(result.skills().getFirst().latestAssessedAt());
        var ordered=inOrder(courses,structure,attempts);
        ordered.verify(courses).readLearnerState(course);
        ordered.verify(structure).requireAdmittedMappedLessonsInCourses(Map.of(course,Set.of(lesson,hidden)));
        ordered.verify(attempts).readMyLatestSkillEvidence(course,Set.of(a,b));
        verify(mastery,never()).storeState(any(),any(),any());
    }
    @Test void ownerMapUsesOwnerEvidenceAndNeverLearnerOnlyAssertion() {
        graph(); when(courses.readOwnedLearnerState(course,learner)).thenReturn(state());
        when(attempts.readOwnedLatestSkillEvidence(course,learner,Set.of(a,b))).thenReturn(new AttemptService.LatestSkillEvidence(course,learner,Map.of()));
        assertEquals(2,service.readOwnedMasteryMap(course,learner).skills().size());
        verify(structure,never()).requireLearnerMappedLessonsInCourse(any(),any());
        verify(attempts,never()).readMyLatestSkillEvidence(any(),any());
    }
    @Test void mapRejectsForeignMappingBeforeAssessmentRead() {
        graph(); when(courses.readLearnerState(course)).thenReturn(state());
        doThrow(new IllegalStateException("foreign")).when(structure).requireAdmittedMappedLessonsInCourses(anyMap());
        assertThrows(IllegalStateException.class,()->service.readMasteryMap(course)); verifyNoInteractions(attempts);
    }
    @Test void mapRejectsCycleRatherThanRenderingCorruptPersistedGraph() {
        graph(); when(courses.readLearnerState(course)).thenReturn(state());
        when(skills.findPrerequisites(course)).thenReturn(List.of(new SkillPrerequisite(UUID.randomUUID(),course,a,b),new SkillPrerequisite(UUID.randomUUID(),course,b,a)));
        assertThrows(IllegalStateException.class,()->service.readMasteryMap(course)); verifyNoInteractions(attempts);
    }
    @Test void mapRejectsDuplicateMappings() {
        graph(); when(courses.readLearnerState(course)).thenReturn(state());
        var mapping=new LessonSkill(UUID.randomUUID(),lesson,a);
        when(skills.findMappingsForSkills(anyCollection())).thenReturn(List.of(mapping,mapping));
        assertThrows(IllegalStateException.class,()->service.readMasteryMap(course));
    }
    @Test void allReportingEntriesRefuseAnIncompatibleCallerBeforeAdmissionOrQueries() {
        TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(Isolation.READ_COMMITTED.value());
        assertThrows(IllegalStateException.class,()->service.readMasteryMap(course));
        assertThrows(IllegalStateException.class,()->service.readOwnedMasteryMap(course,learner));
        assertThrows(IllegalStateException.class,()->service.listMyRecommendations(0,20));
        assertThrows(IllegalStateException.class,()->service.readMasteryDistribution(course,Set.of(learner)));
        verifyNoInteractions(courses,skills,mastery,history,attempts);
    }
    @Test void distributionCountsAllStatesImplicitUnknownAndUsesExactNameOrder() {
        UUID other=UUID.randomUUID();
        when(skills.findSkills(course)).thenReturn(List.of(new Skill(b,course,"a",null),new Skill(a,course,"Z",null),new Skill(c,course,"Z",null),new Skill(d,course,"é",null)));
        when(mastery.findStatesForLearners(Set.of(learner,other),Set.of(a,b,c,d))).thenReturn(Map.of(learner,Map.of(a,MasteryState.UNKNOWN,b,MasteryState.LEARNING,c,MasteryState.MASTERED,d,MasteryState.WEAK)));
        var result=service.readMasteryDistribution(course,Set.of(learner,other));
        assertEquals(List.of(a,c,b,d),result.stream().map(MasteryQueryService.SkillMasteryCount::skillId).toList());
        assertEquals(2,result.get(0).unknown()); assertEquals(1,result.get(1).mastered());
        assertEquals(1,result.get(2).learning()); assertEquals(1,result.get(3).weak());
        for(var count:result) assertEquals(2,count.unknown()+count.learning()+count.mastered()+count.weak());
    }
    @Test void zeroLearnersReturnsZeroCountsWithoutMasterySql() {
        when(skills.findSkills(course)).thenReturn(List.of(new Skill(a,course,"A",null)));
        assertEquals(new MasteryQueryService.SkillMasteryCount(a,"A",0,0,0,0),service.readMasteryDistribution(course,Set.of()).getFirst());
        verifyNoInteractions(mastery);
    }
    @Test void zeroSkillsReturnsEmptyDistribution() {
        when(skills.findSkills(course)).thenReturn(List.of());
        assertTrue(service.readMasteryDistribution(course,Set.of(learner)).isEmpty()); verifyNoInteractions(mastery);
    }
    @Test void homeLoadsTwoCoursesWithOneGraphPrerequisiteMappingMasteryAndHistoryRead() {
        UUID second=UUID.randomUUID(), secondEnrollment=UUID.randomUUID(), secondLesson=UUID.randomUUID();
        var refs=List.of(new LessonProgressService.LearnerCourseRef(course,"Alpha",enrollment,true,state().lessons(),Map.of(lesson,"First")),
                new LessonProgressService.LearnerCourseRef(second,"Beta",secondEnrollment,true,List.of(new LessonProgressService.LessonState(secondLesson,chapter,1,1,false,false)),Map.of(secondLesson,"Second")));
        when(courses.listMyAdaptiveEnrollments(0,20)).thenReturn(new PageResponse<>(refs,0,20,2));
        when(identities.requireCurrentIdentity()).thenReturn(new UserAccountService.CurrentIdentity(learner,UserAccountService.IdentityRole.LEARNER));
        when(skills.findSkillsForCourses(Set.of(course,second))).thenReturn(List.of(new Skill(a,course,"A",null),new Skill(b,second,"B",null)));
        when(skills.findPrerequisitesForCourses(Set.of(course,second))).thenReturn(List.of());
        when(skills.findMappingsForSkills(anyCollection())).thenReturn(List.of());
        when(mastery.findStates(learner,Set.of(a,b))).thenReturn(Map.of());
        when(history.findLatestGuidanceForEnrollments(Set.of(enrollment,secondEnrollment))).thenReturn(Map.of(enrollment,new PathRecommendation(UUID.randomUUID(),enrollment,lesson,RecommendationType.CONTINUE,"Continue with the next lesson in the course order.",Instant.EPOCH)));
        var result=service.listMyRecommendations(0,20);
        assertEquals(lesson,result.content().getFirst().recommendation().targetLessonId());
        assertEquals("First",result.content().getFirst().targetLessonTitle());
        assertNull(result.content().get(1).recommendation()); assertNull(result.content().get(1).targetLessonTitle());
        verify(skills).findSkillsForCourses(Set.of(course,second)); verify(skills).findPrerequisitesForCourses(Set.of(course,second));
        verify(skills,never()).findSkills(any()); verify(skills,never()).findPrerequisites(any());
        verify(structure).requireAdmittedMappedLessonsInCourses(Map.of(course,Set.of(),second,Set.of()));
    }
}
