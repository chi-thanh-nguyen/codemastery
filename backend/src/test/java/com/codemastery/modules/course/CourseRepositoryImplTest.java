package com.codemastery.modules.course;

import com.codemastery.modules.course.domain.model.Course;
import com.codemastery.modules.course.domain.model.PublishStatus;
import com.codemastery.modules.course.domain.model.EnrollmentStatus;
import com.codemastery.modules.course.domain.repository.CourseRepository.AccessSnapshot;
import com.codemastery.modules.course.infrastructure.persistence.entity.CourseEntity;
import com.codemastery.modules.course.infrastructure.persistence.mapper.CourseMapper;
import com.codemastery.modules.course.infrastructure.persistence.repository.CourseJpaRepository;
import com.codemastery.modules.course.infrastructure.persistence.repository.CourseRepositoryImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.Query;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class CourseRepositoryImplTest {

    @Mock
    private CourseJpaRepository jpa;

    @Mock
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Mock
    private jakarta.persistence.EntityManager entityManager;

    @Mock
    private org.springframework.transaction.PlatformTransactionManager transactionManager;

    private CourseRepositoryImpl repository;

    private static final UUID COURSE_ID = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID INSTRUCTOR_ID = UUID.fromString("00000000-0000-4000-8000-000000000002");

    @BeforeEach
    void setUp() {
        repository = new CourseRepositoryImpl(jpa, new CourseMapper(), jdbc, entityManager, transactionManager);
    }

    @Test
    void nullDetailIdDoesNotQueryPersistence() {
        assertTrue(repository.findPublishedById(null).isEmpty());
        verifyNoInteractions(jpa);
    }

    @Test
    void detailUsesPublishedPredicateAndPreservesScalarFields() {
        CourseEntity entity = course(COURSE_ID, "Published Java");
        when(jpa.findByIdAndPublicationStatus(COURSE_ID, "published")).thenReturn(Optional.of(entity));

        Course result = repository.findPublishedById(COURSE_ID).orElseThrow();

        assertEquals(new CourseMapper().toDomain(entity), result);
        assertEquals(PublishStatus.PUBLISHED, result.publicationStatus());
        verify(jpa).findByIdAndPublicationStatus(COURSE_ID, "published");
        verifyNoMoreInteractions(jpa);
    }

    @Test
    void hiddenOrMissingDetailHasTheSameEmptyRepositoryOutcome() {
        UUID missingId = UUID.fromString("00000000-0000-4000-8000-000000000099");
        when(jpa.findByIdAndPublicationStatus(COURSE_ID, "published")).thenReturn(Optional.empty());
        when(jpa.findByIdAndPublicationStatus(missingId, "published")).thenReturn(Optional.empty());

        assertTrue(repository.findPublishedById(COURSE_ID).isEmpty());
        assertTrue(repository.findPublishedById(missingId).isEmpty());
    }

    @Test
    void catalogueQueryDeclaresExactPostgresqlOrderAndMatchingCountFilter() throws Exception {
        // Contract regression only: this does not execute SQL against PostgreSQL.
        Query query = CourseJpaRepository.class.getMethod("findPublishedCatalogue", Pageable.class)
                .getAnnotation(Query.class);
        assertNotNull(query);
        assertTrue(query.nativeQuery());
        assertEquals("SELECT * FROM public.courses WHERE publication_status = 'published' "
                + "ORDER BY title COLLATE \"C\" ASC, id ASC", query.value());
        assertEquals("SELECT count(*) FROM public.courses WHERE publication_status = 'published'",
                query.countQuery());
    }

    @Test
    void nullPageableUsesApprovedDefaultPageAndSizeWithoutDynamicSort() {
        Pageable expected = PageRequest.of(0, 20);
        when(jpa.findPublishedCatalogue(expected)).thenReturn(Page.empty(expected));

        Page<Course> result = repository.findPublishedCourses(null);

        assertTrue(result.isEmpty());
        assertEquals(0, result.getTotalElements());
        verify(jpa).findPublishedCatalogue(expected);
    }

    @ParameterizedTest
    @ValueSource(strings = {"title", "id", "publicationStatus", "unsupported"})
    void callerSortIsRemovedWhilePageAndSizeArePreserved(String property) {
        Pageable expected = PageRequest.of(2, 7);
        when(jpa.findPublishedCatalogue(expected)).thenReturn(Page.empty(expected));

        repository.findPublishedCourses(PageRequest.of(2, 7, Sort.by(Sort.Direction.DESC, property)));

        verify(jpa).findPublishedCatalogue(expected);
        verifyNoMoreInteractions(jpa);
    }

    @Test
    void unpagedInputAlsoCannotAppendCallerSort() {
        when(jpa.findPublishedCatalogue(Pageable.unpaged())).thenReturn(Page.empty());

        repository.findPublishedCourses(Pageable.unpaged(Sort.by(Sort.Direction.DESC, "title")));

        verify(jpa).findPublishedCatalogue(Pageable.unpaged());
    }

    @Test
    void mappingPreservesQueryOrderUuidTiesAndCountsAcrossPageBoundaries() {
        // Already ordered query results, NOT an in-memory substitute for PostgreSQL ordering.
        List<CourseEntity> ordered = List.of(
                course(UUID.fromString("00000000-0000-0000-0000-000000000001"), "A"),
                course(UUID.fromString("7fffffff-ffff-ffff-ffff-ffffffffffff"), "A"),
                course(UUID.fromString("80000000-0000-0000-0000-000000000000"), "A"),
                course(UUID.fromString("00000000-0000-0000-0000-000000000004"), "Z"),
                course(UUID.fromString("00000000-0000-0000-0000-000000000005"), "é"));
        List<UUID> returnedIds = new ArrayList<>();
        for (int page = 0; page < 4; page++) {
            Pageable expected = PageRequest.of(page, 2);
            int start = Math.min(page * 2, ordered.size());
            int end = Math.min(start + 2, ordered.size());
            List<CourseEntity> rows = ordered.subList(start, end);
            when(jpa.findPublishedCatalogue(expected)).thenReturn(new PageImpl<>(rows, expected, 5));

            Page<Course> result = repository.findPublishedCourses(
                    PageRequest.of(page, 2, Sort.by(Sort.Direction.DESC, "title")));

            assertEquals(rows.stream().map(CourseEntity::getId).toList(),
                    result.map(Course::id).getContent());
            assertEquals(5, result.getTotalElements());
            assertEquals(3, result.getTotalPages());
            assertEquals(page, result.getNumber());
            assertEquals(2, result.getSize());
            assertTrue(result.getSort().isUnsorted());
            assertEquals(page >= 2, result.isLast());
            returnedIds.addAll(result.map(Course::id).getContent());
            verify(jpa).findPublishedCatalogue(expected);
        }
        assertEquals(ordered.stream().map(CourseEntity::getId).toList(), returnedIds);
        verifyNoMoreInteractions(jpa);
    }

    @Test
    void emptyCataloguePreservesZeroCountAndPageMetadata() {
        Pageable page = PageRequest.of(0, 2);
        when(jpa.findPublishedCatalogue(page)).thenReturn(Page.empty(page));

        Page<Course> result = repository.findPublishedCourses(page);

        assertTrue(result.isEmpty());
        assertEquals(0, result.getTotalElements());
        assertEquals(0, result.getTotalPages());
        assertEquals(page, result.getPageable());
    }

    @Test
    void persistenceFailureIsPropagatedWithoutInventingAnEmptyCatalogue() {
        var failure = new DataAccessResourceFailureException("database unavailable");
        when(jpa.findPublishedCatalogue(any())).thenThrow(failure);
        assertSame(failure, assertThrows(DataAccessResourceFailureException.class,
                () -> repository.findPublishedCourses(PageRequest.of(0, 20))));
    }

    @Test
    void courseSnapshotMapsScalarProjectionWithSingleQuery() {
        UUID lessonId = UUID.randomUUID();
        UUID materialId = UUID.randomUUID();
        var row = accessRow(lessonId, "hidden", materialId, "published", "completed");
        when(jpa.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, lessonId, materialId))
                .thenReturn(Optional.of(row));

        assertEquals(new AccessSnapshot(COURSE_ID, INSTRUCTOR_ID, PublishStatus.PUBLISHED,
                lessonId, PublishStatus.HIDDEN, materialId, PublishStatus.PUBLISHED, EnrollmentStatus.COMPLETED),
                repository.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, lessonId, materialId).orElseThrow());
        verify(jpa).findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, lessonId, materialId);
        verifyNoMoreInteractions(jpa);
    }

    @Test
    void absentDescendantsAndMembershipAreNotDefaulted() {
        var row = accessRow(null, null, null, null, null);
        when(jpa.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null))
                .thenReturn(Optional.of(row));
        assertEquals(new AccessSnapshot(COURSE_ID, INSTRUCTOR_ID, PublishStatus.PUBLISHED,
                null, null, null, null, null),
                repository.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null).orElseThrow());
    }

    @ParameterizedTest
    @ValueSource(strings = {"active", "completed", "left"})
    void lessonSnapshotUsesExactPersistedStatusCodes(String code) {
        UUID lessonId = UUID.randomUUID();
        var row = accessRow(lessonId, "published", null, null, code);
        when(jpa.findLessonAccessSnapshot(INSTRUCTOR_ID, lessonId))
                .thenReturn(Optional.of(row));
        assertEquals(EnrollmentStatus.valueOf(code.toUpperCase(java.util.Locale.ROOT)),
                repository.findLessonAccessSnapshot(INSTRUCTOR_ID, lessonId).orElseThrow().enrollmentStatus());
        verify(jpa).findLessonAccessSnapshot(INSTRUCTOR_ID, lessonId);
        verifyNoMoreInteractions(jpa);
    }

    @Test
    void bothSnapshotQueriesPreserveMissingRoot() {
        when(jpa.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null)).thenReturn(Optional.empty());
        when(jpa.findLessonAccessSnapshot(INSTRUCTOR_ID, COURSE_ID)).thenReturn(Optional.empty());
        assertTrue(repository.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null).isEmpty());
        assertTrue(repository.findLessonAccessSnapshot(INSTRUCTOR_ID, COURSE_ID).isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ACTIVE", "unknown", ""})
    void corruptMembershipIsProviderFailureNotAbsentOrAllowed(String code) {
        var row = accessRow(null, null, null, null, code);
        when(jpa.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null))
                .thenReturn(Optional.of(row));
        assertThrows(IllegalStateException.class,
                () -> repository.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null));
    }

    @Test
    void corruptRequiredFieldsAndDescendantPairsAreProviderFailures() {
        var malformed = new ArrayList<CourseJpaRepository.AccessRow>();
        var noCourse = accessRow(null, null, null, null, null);
        when(noCourse.getCourseId()).thenReturn(null);
        malformed.add(noCourse);
        var noOwner = accessRow(null, null, null, null, null);
        when(noOwner.getInstructorId()).thenReturn(null);
        malformed.add(noOwner);
        for (String code : java.util.Arrays.asList(null, "PUBLISHED", "unknown")) {
            var badStatus = accessRow(null, null, null, null, null);
            when(badStatus.getCourseStatus()).thenReturn(code);
            malformed.add(badStatus);
        }
        malformed.add(accessRow(COURSE_ID, null, null, null, null));
        malformed.add(accessRow(null, "published", null, null, null));
        malformed.add(accessRow(COURSE_ID, "published", COURSE_ID, null, null));
        malformed.add(accessRow(COURSE_ID, "published", null, "hidden", null));
        malformed.add(accessRow(null, null, COURSE_ID, "published", null));
        for (var row : malformed) {
            when(jpa.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null)).thenReturn(Optional.of(row));
            assertThrows(IllegalStateException.class,
                    () -> repository.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null));
        }
    }

    @Test
    void snapshotProviderFailuresPropagateForBothShapes() {
        var failure = new DataAccessResourceFailureException("unavailable");
        when(jpa.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null)).thenThrow(failure);
        when(jpa.findLessonAccessSnapshot(INSTRUCTOR_ID, COURSE_ID)).thenThrow(failure);
        assertSame(failure, assertThrows(DataAccessResourceFailureException.class,
                () -> repository.findCourseAccessSnapshot(INSTRUCTOR_ID, COURSE_ID, null, null)));
        assertSame(failure, assertThrows(DataAccessResourceFailureException.class,
                () -> repository.findLessonAccessSnapshot(INSTRUCTOR_ID, COURSE_ID)));
    }

    @Test
    void invalidRequiredSnapshotArgumentsNeverQueryPersistence() {
        assertThrows(NullPointerException.class,
                () -> repository.findCourseAccessSnapshot(null, COURSE_ID, null, null));
        assertThrows(NullPointerException.class,
                () -> repository.findCourseAccessSnapshot(INSTRUCTOR_ID, null, null, null));
        assertThrows(NullPointerException.class, () -> repository.findLessonAccessSnapshot(null, COURSE_ID));
        assertThrows(NullPointerException.class, () -> repository.findLessonAccessSnapshot(INSTRUCTOR_ID, null));
        verifyNoInteractions(jpa);
    }

    private static CourseJpaRepository.AccessRow accessRow(
            UUID lesson, String lessonStatus, UUID material, String materialStatus, String membership) {
        var row = mock(CourseJpaRepository.AccessRow.class);
        // Lenient projection fields permit early corruption rejection without requiring later reads.
        lenient().when(row.getCourseId()).thenReturn(COURSE_ID);
        lenient().when(row.getInstructorId()).thenReturn(INSTRUCTOR_ID);
        lenient().when(row.getCourseStatus()).thenReturn("published");
        lenient().when(row.getLessonId()).thenReturn(lesson);
        lenient().when(row.getLessonStatus()).thenReturn(lessonStatus);
        lenient().when(row.getMaterialId()).thenReturn(material);
        lenient().when(row.getMaterialStatus()).thenReturn(materialStatus);
        lenient().when(row.getEnrollmentStatus()).thenReturn(membership);
        return row;
    }

    private static CourseEntity course(UUID id, String title) {
        return new CourseEntity(id, INSTRUCTOR_ID, title, "Description", null, "published", false, null);
    }
    @Test
    void oversizedUnfilteredOffsetCountsWithoutLoadingRows() {
        var page = PageRequest.of(107374183, 20);
        when(jpa.countPublishedCatalogue()).thenReturn(5L);
        var result = repository.findPublishedCourses(page);
        assertTrue(result.isEmpty()); assertEquals(107374183, result.getNumber()); assertEquals(20, result.getSize());
        assertEquals(5, result.getTotalElements()); assertEquals(1, result.getTotalPages());
        verify(jpa).countPublishedCatalogue(); verifyNoMoreInteractions(jpa);
    }

    @Test
    void oversizedFilteredOffsetUsesTheSameSelectedPredicatesForItsCount() {
        var page = PageRequest.of(Integer.MAX_VALUE, 100);
        when(jpa.countPublishedSearch("BASICS", "described")).thenReturn(1L);
        var result = repository.searchPublishedCourses(page, "BASICS", "described");
        assertTrue(result.isEmpty()); assertEquals(Integer.MAX_VALUE, result.getNumber());
        assertEquals(1, result.getTotalElements()); assertEquals(1, result.getTotalPages());
        verify(jpa).countPublishedSearch("BASICS", "described"); verifyNoMoreInteractions(jpa);
    }

    @Test
    void oversizedOffsetInsideAnActualResultSetUsesBoundLongOffsetWithoutTruncation() {
        var page = PageRequest.of(107374183, 20);
        long total = page.getOffset() + 2;
        var rows = List.of(course(COURSE_ID, "A"), course(INSTRUCTOR_ID, "B"));
        when(jpa.countPublishedSearch("", "any")).thenReturn(total);
        when(jpa.findPublishedAtOffset("", "any", 20, 2147483660L)).thenReturn(rows);
        var result = repository.searchPublishedCourses(page, "", "any");
        assertEquals(rows.stream().map(CourseEntity::getId).toList(), result.map(Course::id).getContent());
        assertEquals(total, result.getTotalElements()); assertEquals(107374184, result.getTotalPages());
        verify(jpa).countPublishedSearch("", "any"); verify(jpa).findPublishedAtOffset("", "any", 20, 2147483660L);
        verifyNoMoreInteractions(jpa);
    }

    @Test
    void supportedJpaOffsetBoundaryRetainsOrdinaryFilteredPaginationAndIgnoresCallerSort() {
        var page = PageRequest.of(Integer.MAX_VALUE, 1);
        when(jpa.searchPublishedCatalogue(page, "", "any")).thenReturn(new PageImpl<>(List.of(), page, 2));
        var result = repository.searchPublishedCourses(PageRequest.of(Integer.MAX_VALUE, 1, Sort.by("title")), "", "any");
        assertTrue(result.isEmpty()); assertEquals(2, result.getTotalElements()); assertEquals(2, result.getTotalPages());
        verify(jpa).searchPublishedCatalogue(page, "", "any"); verifyNoMoreInteractions(jpa);
    }

    @Test
    void oversizedCountFailureDoesNotInventAnEmptyResult() {
        var failure = new DataAccessResourceFailureException("unavailable");
        when(jpa.countPublishedCatalogue()).thenThrow(failure);
        assertSame(failure, assertThrows(DataAccessResourceFailureException.class,
                () -> repository.findPublishedCourses(PageRequest.of(Integer.MAX_VALUE, 100))));
        verify(jpa).countPublishedCatalogue(); verifyNoMoreInteractions(jpa);
    }

    @Test
    void approvedLargePageIsAcceptedWithoutAnOffsetDerivedValidationCap() {
        var params = new org.springframework.util.LinkedMultiValueMap<String, String>();
        params.add("page", "107374183"); params.add("size", "20");
        var request = com.codemastery.modules.course.api.dto.CourseSearchRequest.parse(params, false);
        assertEquals(107374183, request.page()); assertEquals(20, request.size());
        assertEquals(2147483660L, PageRequest.of(request.page(), request.size()).getOffset());
    }

    @Test
    void ownerRowAndGuardOperationsRejectMissingIdentifiersBeforeIssuingSql() {
        java.util.List<org.junit.jupiter.api.function.Executable> calls = java.util.List.of(
                () -> repository.findById(null),
                () -> repository.findByInstructorId(null, org.springframework.data.domain.PageRequest.of(0, 1)),
                () -> repository.findByInstructorId(INSTRUCTOR_ID, null),
                () -> repository.insert(null),
                () -> repository.updateMetadata(null, "T", "D", null),
                () -> repository.updatePublicationStatus(COURSE_ID, null),
                () -> repository.lockCourseRoot(null),
                () -> repository.lockCourseRootNoWait(null),
                () -> repository.findAdaptiveConfiguration(null),
                () -> repository.replaceAdaptiveConfiguration(null, false, null, false, null),
                () -> repository.markCourseRootHeld(null),
                () -> repository.detachManagedCourse(null));
        for (var call : calls) {
            assertThrows(NullPointerException.class, call);
        }
        org.mockito.Mockito.verifyNoInteractions(jdbc, entityManager, jpa, transactionManager);
    }

    @Test
    void theNowaitEntryIssuesExactlyTheFailFastRowLock() {
        when(jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR UPDATE NOWAIT", UUID.class, COURSE_ID))
                .thenReturn(java.util.List.of(COURSE_ID));
        when(jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class, COURSE_ID))
                .thenReturn(java.util.List.of());
        assertTrue(repository.lockCourseRootNoWait(COURSE_ID));
        org.junit.jupiter.api.Assertions.assertFalse(repository.lockCourseRoot(COURSE_ID));
    }

    @Test
    void directWritesRequireTheCallersTransactionBeforeAnyStatement() {
        when(transactionManager.getTransaction(org.mockito.ArgumentMatchers.any()))
                .thenThrow(new org.springframework.transaction.IllegalTransactionStateException("No existing transaction"));
        java.util.List<org.junit.jupiter.api.function.Executable> writes = java.util.List.of(
                () -> repository.updateMetadata(COURSE_ID, "T", "D", null),
                () -> repository.updatePublicationStatus(COURSE_ID, com.codemastery.modules.course.domain.model.PublishStatus.HIDDEN),
                () -> repository.replaceAdaptiveConfiguration(COURSE_ID, false, null, false, null));
        for (var write : writes) {
            assertThrows(org.springframework.transaction.IllegalTransactionStateException.class, write);
        }
        org.mockito.Mockito.verifyNoInteractions(jdbc, entityManager);
    }

    @Test
    void impossibleCourseAndEnrollmentPagesStopAfterTheirMatchingCount() {
        var counted = mock(org.springframework.jdbc.core.JdbcTemplate.class, invocation -> {
            if (invocation.getMethod().getName().equals("queryForObject")) return 3L;
            if (invocation.getMethod().getName().equals("query")) {
                throw new AssertionError("An impossible page must not retrieve or aggregate data rows");
            }
            return org.mockito.Answers.RETURNS_DEFAULTS.answer(invocation);
        });
        var courses = new CourseRepositoryImpl(jpa, new CourseMapper(), counted, entityManager, transactionManager);
        var enrollments = new com.codemastery.modules.course.infrastructure.persistence.repository.EnrollmentRepositoryImpl(counted);
        for (var page : List.of(PageRequest.of(3, 1), PageRequest.of(Integer.MAX_VALUE, 100))) {
            List<Page<?>> results = List.of(
                    courses.findByInstructorId(INSTRUCTOR_ID, page),
                    courses.findForAdministration("literal_%", PublishStatus.HIDDEN, page),
                    enrollments.list(INSTRUCTOR_ID, "joined", page),
                    enrollments.activeProgress(INSTRUCTOR_ID, page, List.of(COURSE_ID)),
                    enrollments.enrollmentMetrics(page));
            for (Page<?> result : results) {
                assertTrue(result.isEmpty());
                assertEquals(3, result.getTotalElements());
                assertEquals(page.getPageNumber(), result.getNumber());
                assertEquals(page.getPageSize(), result.getSize());
            }
        }
    }

    @Test
    void possibleCourseAndEnrollmentLongOffsetPagesStillRetrieveRows() {
        var page = PageRequest.of(21_474_837, 100);
        long total = page.getOffset() + 1;
        var member = new com.codemastery.modules.course.domain.repository.EnrollmentRepository.MembershipCourse(
                COURSE_ID, "T", "D", INSTRUCTOR_ID, EnrollmentStatus.ACTIVE);
        var progress = new com.codemastery.modules.course.domain.repository.EnrollmentRepository.ProgressSummary(
                COURSE_ID, "T", 2, 1, null, null);
        var metrics = new com.codemastery.modules.course.domain.repository.EnrollmentRepository.EnrollmentMetricsRow(
                COURSE_ID, "T", "published", 1, 0, 0, 0);
        var courseRow = new CourseMapper().toDomain(course(COURSE_ID, "T"));
        var counted = mock(org.springframework.jdbc.core.JdbcTemplate.class, invocation -> {
            if (invocation.getMethod().getName().equals("queryForObject")) return total;
            if (invocation.getMethod().getName().equals("query")) {
                assertTrue(java.util.Arrays.asList(invocation.getArguments()).contains(page.getOffset()),
                        "The native query must retain the long offset");
                String sql = invocation.getArgument(0);
                if (sql.startsWith("WITH scope AS")) return List.of(metrics);
                if (sql.contains("AS total_lessons")) return List.of(progress);
                if (sql.startsWith("SELECT c.id,c.title,c.description")) return List.of(member);
                return List.of(courseRow);
            }
            return org.mockito.Answers.RETURNS_DEFAULTS.answer(invocation);
        });
        var courses = new CourseRepositoryImpl(jpa, new CourseMapper(), counted, entityManager, transactionManager);
        var enrollments = new com.codemastery.modules.course.infrastructure.persistence.repository.EnrollmentRepositoryImpl(counted);
        List<Page<?>> results = List.of(
                courses.findByInstructorId(INSTRUCTOR_ID, page),
                courses.findForAdministration("literal_%", PublishStatus.HIDDEN, page),
                enrollments.list(INSTRUCTOR_ID, "joined", page),
                enrollments.activeProgress(INSTRUCTOR_ID, page, List.of(COURSE_ID)),
                enrollments.enrollmentMetrics(page));
        assertEquals(List.of(courseRow, courseRow, member, progress, metrics),
                results.stream().map(result -> result.getContent().getFirst()).toList());
        results.forEach(result -> assertEquals(total, result.getTotalElements()));
    }
}
