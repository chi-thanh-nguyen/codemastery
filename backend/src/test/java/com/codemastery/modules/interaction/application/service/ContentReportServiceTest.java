package com.codemastery.modules.interaction.application.service;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.course.application.service.CourseAccessService;
import com.codemastery.modules.interaction.domain.model.ContentReport;
import com.codemastery.modules.interaction.domain.model.DiscussionPost;
import com.codemastery.modules.interaction.domain.repository.ContentReportRepository;
import com.codemastery.modules.interaction.domain.repository.DiscussionPostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ContentReportServiceTest {

    private static final String APPROVED_EXACT_LOOKUP_CALLER =
            "com/codemastery/modules/admin/application/service/ContentModerationService.java";
    private static final Instant NOW = Instant.parse("2026-11-18T05:06:07.123456789Z");
    private static final UUID LESSON = UUID.fromString("00000000-0000-0000-0000-00000000a001");
    private static final UUID OTHER_LESSON = UUID.fromString("00000000-0000-0000-0000-00000000a002");
    private static final UUID REPORTER = UUID.fromString("00000000-0000-0000-0000-00000000b001");

    @Mock
    ContentReportRepository reports;

    @Mock
    DiscussionPostRepository posts;

    @Mock
    CourseAccessService courseAccess;

    @Mock
    UserAccountService identities;

    private ContentReportService service;

    @Mock org.springframework.transaction.PlatformTransactionManager transactions;

    @BeforeEach
    void setUp() {
        service = new ContentReportService(reports, posts, courseAccess, identities, Clock.fixed(NOW, ZoneOffset.UTC), transactions);
    }

    private void reporterIs(IdentityRole role) {
        when(identities.requireCurrentIdentity()).thenReturn(new CurrentIdentity(REPORTER, role));
    }

    private void saveEchoes() {
        when(reports.save(any(ContentReport.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private static DiscussionPost post(UUID id, UUID lesson, UUID parent, boolean hidden) {
        return new DiscussionPost(id, lesson, UUID.randomUUID(), parent, "post text", NOW, hidden);
    }

    private static Supplier<String> reason(String text) {
        return () -> text;
    }

    private ContentReport saved() {
        ArgumentCaptor<ContentReport> captor = ArgumentCaptor.forClass(ContentReport.class);
        verify(reports).save(captor.capture());
        return captor.getValue();
    }

    // ---------------------------------------------------------------- lesson target

    @Test
    void reportLessonCreatesAnOpenReportOfTheLessonForTheCurrentUser() {
        reporterIs(IdentityRole.LEARNER);
        saveEchoes();

        ContentReport returned = service.reportLesson(LESSON, reason("  Spam\n link  "));

        verify(courseAccess).requireLessonReadAccess(LESSON);
        ContentReport report = saved();
        assertAll(
                () -> assertEquals(report, returned),
                () -> assertNotNull(report.getId()),
                () -> assertEquals(REPORTER, report.getReporterId()),
                () -> assertNull(report.getDiscussionPostId()),
                () -> assertEquals(LESSON, report.getLessonId()),
                () -> assertEquals("  Spam\n link  ", report.getReason()),
                () -> assertEquals(ContentReport.Status.OPEN, report.getStatus()),
                () -> assertEquals(Instant.parse("2026-11-18T05:06:07.123456Z"), report.getCreatedAt()),
                () -> assertNull(report.getResolvedAt()));
    }

    // ---------------------------------------------------------------- post target

    @Test
    void reportPostCreatesAnOpenReportOfAVisibleQuestion() {
        UUID question = UUID.randomUUID();
        when(posts.findById(question)).thenReturn(Optional.of(post(question, LESSON, null, false)));
        reporterIs(IdentityRole.INSTRUCTOR);
        saveEchoes();

        service.reportPost(LESSON, question, reason("Off topic"));

        verify(courseAccess).requireLessonReadAccess(LESSON);
        ContentReport report = saved();
        assertAll(
                () -> assertEquals(question, report.getDiscussionPostId()),
                () -> assertNull(report.getLessonId()),
                () -> assertEquals(REPORTER, report.getReporterId()),
                () -> assertEquals(ContentReport.Status.OPEN, report.getStatus()),
                () -> assertEquals("Off topic", report.getReason()));
    }

    @Test
    void reportPostAcceptsAVisibleReplyOfAVisibleQuestion() {
        UUID question = UUID.randomUUID();
        UUID reply = UUID.randomUUID();
        when(posts.findById(reply)).thenReturn(Optional.of(post(reply, LESSON, question, false)));
        when(posts.findById(question)).thenReturn(Optional.of(post(question, LESSON, null, false)));
        reporterIs(IdentityRole.LEARNER);
        saveEchoes();

        service.reportPost(LESSON, reply, reason("Rude"));

        assertEquals(reply, saved().getDiscussionPostId());
    }

    @Test
    void reportPostConcealsEveryTargetThatIsNotAVisiblePostOfTheLesson() {
        reporterIs(IdentityRole.LEARNER);
        UUID missing = UUID.randomUUID();
        UUID otherLessonPost = UUID.randomUUID();
        UUID hidden = UUID.randomUUID();
        UUID replyUnderHidden = UUID.randomUUID();
        UUID hiddenQuestion = UUID.randomUUID();
        UUID replyUnderForeign = UUID.randomUUID();
        UUID foreignQuestion = UUID.randomUUID();
        UUID replyWithoutQuestion = UUID.randomUUID();
        UUID vanishedQuestion = UUID.randomUUID();
        when(posts.findById(missing)).thenReturn(Optional.empty());
        when(posts.findById(otherLessonPost)).thenReturn(Optional.of(post(otherLessonPost, OTHER_LESSON, null, false)));
        when(posts.findById(hidden)).thenReturn(Optional.of(post(hidden, LESSON, null, true)));
        when(posts.findById(replyUnderHidden)).thenReturn(Optional.of(post(replyUnderHidden, LESSON, hiddenQuestion, false)));
        when(posts.findById(hiddenQuestion)).thenReturn(Optional.of(post(hiddenQuestion, LESSON, null, true)));
        when(posts.findById(replyUnderForeign)).thenReturn(Optional.of(post(replyUnderForeign, LESSON, foreignQuestion, false)));
        when(posts.findById(foreignQuestion)).thenReturn(Optional.of(post(foreignQuestion, OTHER_LESSON, null, false)));
        when(posts.findById(replyWithoutQuestion)).thenReturn(Optional.of(post(replyWithoutQuestion, LESSON, vanishedQuestion, false)));
        when(posts.findById(vanishedQuestion)).thenReturn(Optional.empty());
        AtomicInteger reasonReads = new AtomicInteger();
        Supplier<String> counting = () -> {
            reasonReads.incrementAndGet();
            return "reason";
        };

        for (UUID target : List.of(missing, otherLessonPost, hidden, replyUnderHidden, replyUnderForeign, replyWithoutQuestion)) {
            assertThrows(ResourceNotFoundException.class, () -> service.reportPost(LESSON, target, counting));
        }

        assertEquals(0, reasonReads.get());
        verify(reports, never()).save(any());
        verify(identities, org.mockito.Mockito.times(6)).requireCurrentIdentity();
        org.mockito.Mockito.verifyNoMoreInteractions(identities);
    }

    // ---------------------------------------------------------------- order of decisions

    @Test
    void anAdmissionFailureStopsBeforeAnyLookupBodyReadOrWrite() {
        reporterIs(IdentityRole.LEARNER);
        doThrow(new AccessDeniedException("Access denied")).when(courseAccess).requireLessonReadAccess(LESSON);
        AtomicInteger reasonReads = new AtomicInteger();
        Supplier<String> counting = () -> {
            reasonReads.incrementAndGet();
            return "reason";
        };

        assertThrows(AccessDeniedException.class, () -> service.reportLesson(LESSON, counting));
        assertThrows(AccessDeniedException.class, () -> service.reportPost(LESSON, UUID.randomUUID(), counting));

        doThrow(new ResourceNotFoundException("Resource not available")).when(courseAccess).requireLessonReadAccess(OTHER_LESSON);
        assertThrows(ResourceNotFoundException.class, () -> service.reportLesson(OTHER_LESSON, counting));

        assertEquals(0, reasonReads.get());
        verify(identities, org.mockito.Mockito.times(3)).requireCurrentIdentity();
        org.mockito.Mockito.verifyNoMoreInteractions(identities);
        verifyNoInteractions(posts, reports);
    }

    @Test
    void theBodyIsReadOnlyAfterAdmissionAndRulesRejectBlankReasons() {
        reporterIs(IdentityRole.LEARNER);
        List<String> order = new ArrayList<>();
        doAnswer(invocation -> {
            order.add("admission");
            return null;
        }).when(courseAccess).requireLessonReadAccess(LESSON);

        for (String blank : new String[] {"", " ", "\n\t", "\u2003", "\u0085", null}) {
            BusinessRuleException thrown = assertThrows(BusinessRuleException.class, () -> service.reportLesson(LESSON, () -> {
                order.add("body");
                return blank;
            }));
            assertEquals(HttpStatus.BAD_REQUEST, thrown.getStatus());
        }

        assertEquals("admission", order.get(0));
        assertEquals("body", order.get(1));
        verify(reports, never()).save(any());
    }

    @Test
    void aShapeFailureFromTheBodySupplierPropagatesAndWritesNothing() {
        reporterIs(IdentityRole.LEARNER);
        BusinessRuleException shape = new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request");

        BusinessRuleException thrown = assertThrows(BusinessRuleException.class, () -> service.reportLesson(LESSON, () -> {
            throw shape;
        }));

        assertEquals(shape, thrown);
        verify(courseAccess).requireLessonReadAccess(LESSON);
        verify(reports, never()).save(any());
    }

    @Test
    void administratorIsRejectedBeforeAnyIntakeTransactionOrBodyRead() {
        var advice = new TransactionInterceptor();
        advice.setTransactionManager(transactions);
        advice.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        var proxy = new ProxyFactory(service);
        proxy.addAdvice(advice);
        var bean = (ContentReportService) proxy.getProxy();
        var unavailable = new CannotCreateTransactionException("fixture");
        when(transactions.getTransaction(any())).thenThrow(unavailable);
        reporterIs(IdentityRole.ADMINISTRATOR);
        Supplier<String> unread = () -> { throw new AssertionError("unexpected body read"); };
        assertThrows(AccessDeniedException.class, () -> bean.reportLesson(LESSON, unread));
        assertThrows(AccessDeniedException.class, () -> bean.reportPost(LESSON, UUID.randomUUID(), unread));
        verifyNoInteractions(transactions, posts, reports, courseAccess);

        reporterIs(IdentityRole.LEARNER);
        assertSame(unavailable, assertThrows(CannotCreateTransactionException.class, () -> bean.reportLesson(LESSON, unread)));
        assertSame(unavailable, assertThrows(CannotCreateTransactionException.class,
                () -> bean.reportPost(LESSON, UUID.randomUUID(), unread)));
        verifyNoInteractions(posts, reports, courseAccess);
    }

    @Test
    void nullArgumentsAreRejectedBeforeAnything() {
        assertThrows(NullPointerException.class, () -> service.reportLesson(null, reason("x")));
        assertThrows(NullPointerException.class, () -> service.reportLesson(LESSON, null));
        assertThrows(NullPointerException.class, () -> service.reportPost(LESSON, null, reason("x")));
        verifyNoInteractions(courseAccess, posts, reports, identities);
    }
    @Test void exactModerationLookupAdmitsAdministratorAndReadsOnlyTheSelectedIdentity() {
        reporterIs(IdentityRole.ADMINISTRATOR);
        UUID id = UUID.randomUUID(), postId = UUID.randomUUID();
        when(reports.findById(id)).thenReturn(Optional.of(new ContentReport(id, REPORTER, postId, null,
                "reason", ContentReport.Status.DISMISSED, NOW, NOW)));
        when(posts.findById(postId)).thenReturn(Optional.of(post(postId, LESSON, null, true)));
        var result = service.findReportForModeration(id).orElseThrow();
        assertEquals(new ContentReportService.ModerationTarget(id, "dismissed", "discussion_post", postId, LESSON), result);
        org.mockito.Mockito.verifyNoMoreInteractions(reports, posts);
        verifyNoInteractions(courseAccess);
    }

    @Test void exactLookupOfMissingReportIsEmptyAndDoesNotScanOrLock() {
        reporterIs(IdentityRole.ADMINISTRATOR);
        UUID id = UUID.randomUUID();
        org.junit.jupiter.api.Assertions.assertTrue(service.findReportForModeration(id).isEmpty());
        verify(reports).findById(id);
        org.mockito.Mockito.verifyNoMoreInteractions(reports);
        verifyNoInteractions(posts, courseAccess);
    }

    @Test void exactLookupRejectsOtherRolesBeforePersistence() {
        reporterIs(IdentityRole.LEARNER);
        assertThrows(AccessDeniedException.class, () -> service.findReportForModeration(UUID.randomUUID()));
        verifyNoInteractions(reports, posts, courseAccess);
    }

    @Test void exactLookupFailsClosedOnInconsistentExclusiveTargetsOrMissingPosts() {
        reporterIs(IdentityRole.ADMINISTRATOR);
        UUID id = UUID.randomUUID(), postId = UUID.randomUUID();
        for (ContentReport report : List.of(
                new ContentReport(id, REPORTER, null, null, "reason", ContentReport.Status.OPEN, NOW, null),
                new ContentReport(id, REPORTER, postId, LESSON, "reason", ContentReport.Status.OPEN, NOW, null),
                new ContentReport(id, REPORTER, postId, null, "reason", ContentReport.Status.OPEN, NOW, null))) {
            when(reports.findById(id)).thenReturn(Optional.of(report));
            assertThrows(IllegalStateException.class, () -> service.findReportForModeration(id));
        }
    }
    @Test void exactLookupHasOnlyItsNormativelyAllowlistedProductionConsumer() throws Exception {
        assertOnlyApprovedExactLookupCaller(java.nio.file.Path.of("src/main/java"));
    }

    @Test void exactLookupCallerGuardDetectsAuthorizedDirectCall(@TempDir java.nio.file.Path root) throws Exception {
        writeApprovedExactLookupCaller(root);
        assertEquals(java.util.Set.of(APPROVED_EXACT_LOOKUP_CALLER), exactLookupCallers(root));
        assertOnlyApprovedExactLookupCaller(root);
    }

    @Test void exactLookupCallerGuardRejectsUnauthorizedDirectCall(@TempDir java.nio.file.Path root) throws Exception {
        assertUnauthorizedExactLookupUsage(root, "service.findReportForModeration(id)");
    }

    @Test void exactLookupCallerGuardRejectsUnauthorizedBoundReference(@TempDir java.nio.file.Path root) throws Exception {
        assertUnauthorizedExactLookupUsage(root, "service::findReportForModeration");
    }

    @Test void exactLookupCallerGuardRejectsUnauthorizedUnboundReference(@TempDir java.nio.file.Path root) throws Exception {
        assertUnauthorizedExactLookupUsage(root, "ContentReportService::findReportForModeration");
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"direct", "bound", "unbound"})
    void exactLookupCallerGuardRejectsUnicodeEscapedUsage(String form, @TempDir java.nio.file.Path root) throws Exception {
        // Build the Java escape at runtime so this test's own compilation cannot normalize it.
        String escaped = String.valueOf((char) 92) + "u0066indReportForModeration";
        String expression = switch (form) {
            case "direct" -> "service." + escaped + "(id)";
            case "bound" -> "service::" + escaped;
            default -> "ContentReportService::" + escaped;
        };
        assertUnauthorizedExactLookupUsage(root, expression);
    }

    @Test void exactLookupCallerGuardIgnoresDeclarationsCommentsAndStrings(@TempDir java.nio.file.Path root) throws Exception {
        writeExactLookupFixture(root, "interaction/DeclarationOnly.java", """
                class DeclarationOnly {
                    // service.findReportForModeration(id); service::findReportForModeration
                    /* ContentReportService::findReportForModeration */
                    String example = "service.findReportForModeration(id); service::findReportForModeration";
                    Object findReportForModeration(Object id) { return null; }
                }
                """);
        assertEquals(java.util.Set.of(), exactLookupCallers(root));
    }

    private static void assertUnauthorizedExactLookupUsage(java.nio.file.Path root, String expression) throws Exception {
        writeApprovedExactLookupCaller(root);
        String unauthorized = "other/UnauthorizedCaller.java";
        writeExactLookupFixture(root, unauthorized, """
                class UnauthorizedCaller {
                    Object call(ContentReportService service, UUID id) { return %s; }
                }
                """.formatted(expression));
        assertEquals(java.util.Set.of(APPROVED_EXACT_LOOKUP_CALLER, unauthorized), exactLookupCallers(root));
        assertThrows(AssertionError.class, () -> assertOnlyApprovedExactLookupCaller(root));
    }

    private static void writeApprovedExactLookupCaller(java.nio.file.Path root) throws java.io.IOException {
        writeExactLookupFixture(root, APPROVED_EXACT_LOOKUP_CALLER, """
                class ContentModerationService {
                    Object call(ContentReportService service, UUID id) { return service.findReportForModeration(id); }
                }
                """);
    }

    private static void writeExactLookupFixture(java.nio.file.Path root, String relativePath, String source)
            throws java.io.IOException {
        var path = root.resolve(relativePath);
        java.nio.file.Files.createDirectories(path.getParent());
        java.nio.file.Files.writeString(path, source);
    }

    private static void assertOnlyApprovedExactLookupCaller(java.nio.file.Path root) throws java.io.IOException {
        assertEquals(java.util.Set.of(APPROVED_EXACT_LOOKUP_CALLER), exactLookupCallers(root));
    }

    // Parse-only fixtures exercise the production-source scanner without requiring symbol resolution.
    private static java.util.Set<String> exactLookupCallers(java.nio.file.Path sourceRoot) throws java.io.IOException {
        var root = sourceRoot.toAbsolutePath().normalize();
        var compiler = javax.tools.ToolProvider.getSystemJavaCompiler();
        var callers = new java.util.HashSet<String>();
        try (var paths = java.nio.file.Files.walk(root); var files = compiler.getStandardFileManager(null, null, null)) {
            // javac normalizes Unicode escapes before parsing; a raw-text prefilter can miss calls.
            var candidates = paths.filter(path -> path.toString().endsWith(".java")).toList();
            if (candidates.isEmpty()) return callers;
            var task = (com.sun.source.util.JavacTask) compiler.getTask(null, files, null,
                    List.of("-proc:none"), null, files.getJavaFileObjectsFromPaths(candidates));
            for (var unit : task.parse()) new com.sun.source.util.TreeScanner<Void, Void>() {
                @Override public Void visitMethodInvocation(com.sun.source.tree.MethodInvocationTree invocation, Void unused) {
                    var selected = invocation.getMethodSelect();
                    String method = selected instanceof com.sun.source.tree.MemberSelectTree member
                            ? member.getIdentifier().toString() : selected.toString();
                    recordUsage(method);
                    return super.visitMethodInvocation(invocation, unused);
                }
                @Override public Void visitMemberReference(com.sun.source.tree.MemberReferenceTree reference, Void unused) {
                    recordUsage(reference.getName().toString());
                    return super.visitMemberReference(reference, unused);
                }
                private void recordUsage(String method) {
                    if (method.equals("findReportForModeration")) callers.add(root.relativize(
                            java.nio.file.Path.of(unit.getSourceFile().toUri()).toAbsolutePath().normalize())
                            .toString().replace(java.io.File.separatorChar, '/'));
                }
            }.scan(unit, null);
        }
        return callers;
    }
}
