package com.codemastery.modules.adaptive.listener;

import com.codemastery.modules.adaptive.application.listener.QuizSubmittedEventListener;
import com.codemastery.modules.adaptive.application.mastery.MasteryUpdateService;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence;
import com.sun.source.tree.AnnotationTree;
import com.sun.source.tree.AssignmentTree;
import com.sun.source.tree.ClassTree;
import com.sun.source.tree.MemberSelectTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.tree.NewArrayTree;
import com.sun.source.tree.ParameterizedTypeTree;
import com.sun.source.tree.Tree;
import com.sun.source.tree.WildcardTree;
import com.sun.source.util.JavacTask;
import com.sun.source.util.TreeScanner;
import java.lang.reflect.Method;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaFileObject;
import javax.tools.SimpleJavaFileObject;
import javax.tools.ToolProvider;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.transaction.event.TransactionalEventListener;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

class QuizSubmittedEventListenerTest {

    @Test
    void usesSinglePlainSynchronousEventListenerOnQuizSubmittedEvent() throws NoSuchMethodException {
        List<Method> listenerMethods = Arrays.stream(QuizSubmittedEventListener.class.getDeclaredMethods())
                .filter(method -> method.isAnnotationPresent(EventListener.class)
                        || method.isAnnotationPresent(TransactionalEventListener.class))
                .toList();

        assertEquals(1, listenerMethods.size());
        Method handler = QuizSubmittedEventListener.class.getDeclaredMethod("onQuizSubmitted", QuizSubmittedEvent.class);
        assertNotNull(handler.getAnnotation(EventListener.class));
        assertFalse(handler.isAnnotationPresent(Async.class));
        assertFalse(handler.isAnnotationPresent(TransactionalEventListener.class));
        assertFalse(QuizSubmittedEventListener.class.isAnnotationPresent(Async.class));
    }

    @Test
    void delegatesQuizSubmittedEventToMasteryUpdateService() {
        MasteryUpdateService masteryUpdateService = mock(MasteryUpdateService.class);
        QuizSubmittedEventListener listener = new QuizSubmittedEventListener(masteryUpdateService);
        QuizSubmittedEvent event = sampleEvent();

        listener.onQuizSubmitted(event);

        verify(masteryUpdateService).applySubmittedEvidence(event);
        verifyNoMoreInteractions(masteryUpdateService);
    }

    @Test
    void propagatesOrchestrationFailureSoPublisherTransactionRollsBack() {
        MasteryUpdateService masteryUpdateService = mock(MasteryUpdateService.class);
        QuizSubmittedEventListener listener = new QuizSubmittedEventListener(masteryUpdateService);
        QuizSubmittedEvent event = sampleEvent();
        IllegalStateException failure = new IllegalStateException("Simulated step failure");
        doThrow(failure).when(masteryUpdateService).applySubmittedEvidence(event);

        IllegalStateException thrown = assertThrows(IllegalStateException.class, () -> listener.onQuizSubmitted(event));

        assertSame(failure, thrown);
        verify(masteryUpdateService).applySubmittedEvidence(event);
    }

    /**
     * ADR011 §4 / B6-V04 (source half; the PostgreSQL suite checks the live context): the only
     * in-transaction subscriber of {@code QuizSubmittedEvent} is this listener. ADR012 §9.3 later admits
     * exactly one after-commit Interaction member under its own contract. Both identities are required;
     * every additional subscriber remains unapproved.
     */
    @Test
    void productionSourcesDeclareExactlyTheApprovedQuizSubmittedEventSubscriber() throws Exception {
        Path root = Path.of("src", "main", "java", "com", "codemastery");
        Set<String> subscribers = new HashSet<>();
        try (var files = Files.walk(root)) {
            for (Path file : files.filter(path -> path.toString().endsWith(".java")).toList()) {
                String source = Files.readString(file);
                if (!source.contains("EventListener") && !source.contains("ApplicationListener")) {
                    continue;
                }
                for (String subscriber : subscribers(source)) {
                    subscribers.add(file.getFileName() + "#" + subscriber);
                }
            }
        }
        assertEquals(Set.of("QuizSubmittedEventListener.java#onQuizSubmitted@EventListener",
                "NotificationEventListener.java#onQuizSubmitted@TransactionalEventListener"), subscribers);
    }

    @ParameterizedTest
    @CsvSource({"ContentPublishedEvent,onContentPublished", "AssignmentGradedEvent,onAssignmentGraded",
            "RecommendationCreatedEvent,onRecommendationCreated"})
    void otherNotificationEventsHaveExactlyTheirApprovedProductionSubscriber(String eventType, String handler) throws Exception {
        Set<String> found = new HashSet<>();
        try (var files = Files.walk(Path.of("src/main/java"))) {
            for (var file : files.filter(path -> path.toString().endsWith(".java")).toList()) {
                String source = Files.readString(file);
                if (!source.contains("EventListener") && !source.contains("ApplicationListener")) continue;
                for (String subscriber : subscribers(source, eventType)) found.add(file.getFileName() + "#" + subscriber);
            }
        }
        assertEquals(Set.of("NotificationEventListener.java#" + handler + "@TransactionalEventListener"), found);
    }

    @Test
    void subscriberScanFindsAnnotatedMethodsAndListenerTypesButNotPublishersOrComments() throws Exception {
        assertEquals(Set.of("a@EventListener", "b@TransactionalEventListener", "zero@EventListener",
                "generic@EventListener", "class:ApplicationListener"), subscribers("""
                class Probe implements ApplicationListener<PayloadApplicationEvent<QuizSubmittedEvent>> {
                    @EventListener void a(QuizSubmittedEvent event) {}
                    @org.springframework.transaction.event.TransactionalEventListener void b(QuizSubmittedEvent e) {}
                    void publish() { publisher.publishEvent(new QuizSubmittedEvent(null)); }
                    // @EventListener void c(QuizSubmittedEvent event) {}
                    @EventListener void d(AssignmentGradedEvent event) {}
                    @org.springframework.context.event.EventListener(classes = QuizSubmittedEvent.class) void zero() {}
                    @EventListener void generic(Object event) {}
                }
                """));
    }

    @ParameterizedTest
    @CsvSource({
            "ApplicationListener, true",
            "ApplicationListener<ApplicationEvent>, true",
            "ApplicationListener<PayloadApplicationEvent>, true",
            "ApplicationListener<PayloadApplicationEvent<QuizSubmittedEvent>>, true",
            "ApplicationListener<PayloadApplicationEvent<Object>>, true",
            "ApplicationListener<PayloadApplicationEvent<?>>, true",
            "ApplicationListener<PayloadApplicationEvent<? extends QuizSubmittedEvent>>, true",
            "org.springframework.context.ApplicationListener<org.springframework.context.PayloadApplicationEvent<com.codemastery.modules.assessment.application.event.QuizSubmittedEvent>>, true",
            "ApplicationListener<PayloadApplicationEvent<AssignmentGradedEvent>>, false",
            "ApplicationListener<PayloadApplicationEvent<OtherQuizSubmittedEvent>>, false",
            "ApplicationListener<PayloadApplicationEvent<ApplicationEvent>>, false",
            "ApplicationListener<AssignmentGradedEvent>, false"
    })
    void subscriberScanDiscriminatesEachListenerType(String type, boolean expected) throws Exception {
        // Parse each declaration separately: a shared class marker in a Set must not hide false positives.
        assertEquals(expected ? Set.of("class:ApplicationListener") : Set.of(),
                subscribers("class Probe implements " + type + " {}"));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "@EventListener | true",
            "@EventListener(classes = {}) | true",
            "@EventListener(value = {}) | true",
            "@TransactionalEventListener | true",
            "@EventListener(classes = AssignmentGradedEvent.class) | false",
            "@EventListener(value = {AssignmentGradedEvent.class}) | false",
            "@EventListener(AssignmentGradedEvent.class) | false",
            "@EventListener(classes = QuizSubmittedEvent.class) | true",
            "@EventListener(value = QuizSubmittedEvent.class) | true",
            "@EventListener(com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.class) | true",
            "@EventListener({AssignmentGradedEvent.class, QuizSubmittedEvent.class}) | true",
            "@EventListener(classes = OtherQuizSubmittedEvent.class) | false",
            "@org.springframework.transaction.event.TransactionalEventListener(classes = AssignmentGradedEvent.class) | false",
            "@TransactionalEventListener(value = AssignmentGradedEvent.class) | false",
            "@TransactionalEventListener(classes = QuizSubmittedEvent.class) | true",
            "@TransactionalEventListener(QuizSubmittedEvent.class) | true"
    })
    void subscriberScanUsesExplicitSelectorsBeforeObjectParameter(String annotation, boolean expected) throws Exception {
        Set<String> found = subscribers("class Probe { " + annotation + " void handle(Object event) {} }");
        String kind = annotation.contains("TransactionalEventListener") ? "TransactionalEventListener" : "EventListener";
        assertEquals(expected ? Set.of("handle@" + kind) : Set.of(), found);
    }

    /** Conservative source tripwire, complemented by the actual multicaster oracle (including composed
     * annotations and runtime registrations). This parser alone is not proof of the subscriber set. */
    private static Set<String> subscribers(String source) throws java.io.IOException {
        return subscribers(source, "QuizSubmittedEvent");
    }

    private static Set<String> subscribers(String source, String eventType) throws java.io.IOException {
        var compiler = ToolProvider.getSystemJavaCompiler();
        assertNotNull(compiler, "Subscriber scans require the project's JDK");
        var diagnostics = new DiagnosticCollector<JavaFileObject>();
        var input = new SimpleJavaFileObject(URI.create("string:///Subscriber.java"), JavaFileObject.Kind.SOURCE) {
            @Override public CharSequence getCharContent(boolean ignoreEncodingErrors) { return source; }
        };
        try (var fileManager = compiler.getStandardFileManager(diagnostics, null, null)) {
            var task = (JavacTask) compiler.getTask(null, fileManager, diagnostics, List.of("-proc:none"), null, List.of(input));
            Set<String> found = new HashSet<>();
            var scanner = new TreeScanner<Void, Void>() {
                @Override public Void visitClass(ClassTree node, Void unused) {
                    node.getImplementsClause().stream()
                            .filter(type -> type instanceof ParameterizedTypeTree listener
                                    ? simpleName(listener.getType()).equals("ApplicationListener")
                                            && listener.getTypeArguments().stream().anyMatch(typeArgument -> acceptsEvent(typeArgument, eventType))
                                    : simpleName(type).equals("ApplicationListener"))
                            .forEach(type -> found.add("class:ApplicationListener"));
                    return super.visitClass(node, unused);
                }
                @Override public Void visitMethod(MethodTree node, Void unused) {
                    boolean takesEvent = node.getParameters().stream()
                            .anyMatch(parameter -> acceptsEvent(parameter.getType(), eventType));
                    for (AnnotationTree annotation : node.getModifiers().getAnnotations()) {
                        String name = annotation.getAnnotationType().toString();
                        String simple = name.substring(name.lastIndexOf('.') + 1);
                        if (!simple.equals("EventListener") && !simple.equals("TransactionalEventListener")) continue;
                        var selectors = new java.util.ArrayList<Tree>();
                        for (var argument : annotation.getArguments()) {
                            Tree selector = argument;
                            if (argument instanceof AssignmentTree assignment) {
                                if (!Set.of("classes", "value").contains(assignment.getVariable().toString())) continue;
                                selector = assignment.getExpression();
                            }
                            if (selector instanceof NewArrayTree array) selectors.addAll(array.getInitializers());
                            else selectors.add(selector);
                        }
                        boolean matches = selectors.isEmpty() ? takesEvent : selectors.stream().anyMatch(selector ->
                                selector instanceof MemberSelectTree literal && literal.getIdentifier().contentEquals("class")
                                        && acceptsEvent(literal.getExpression(), eventType));
                        if (matches) {
                            found.add(node.getName() + "@" + simple);
                        }
                    }
                    return super.visitMethod(node, unused);
                }
            };
            for (var unit : task.parse()) scanner.scan(unit, null);
            assertFalse(diagnostics.getDiagnostics().stream().anyMatch(d -> d.getKind() == Diagnostic.Kind.ERROR),
                    () -> "Cannot parse Java source for subscriber scan: " + diagnostics.getDiagnostics());
            return found;
        }
    }

    private static String simpleName(Tree type) {
        String name = type.toString();
        return name.substring(name.lastIndexOf('.') + 1);
    }

    private static boolean acceptsEvent(Tree type, String eventType) {
        if (type instanceof ParameterizedTypeTree wrapper) {
            return simpleName(wrapper.getType()).equals("PayloadApplicationEvent")
                    && wrapper.getTypeArguments().stream().anyMatch(typeArgument -> acceptsEventPayload(typeArgument, eventType));
        }
        return Set.of(eventType, "ApplicationEvent", "PayloadApplicationEvent", "Object").contains(simpleName(type));
    }

    private static boolean acceptsEventPayload(Tree type, String eventType) {
        if (type instanceof WildcardTree wildcard) return wildcard.getBound() == null || acceptsEventPayload(wildcard.getBound(), eventType);
        return Set.of(eventType, "Object").contains(simpleName(type));
    }

    private static QuizSubmittedEvent sampleEvent() {
        Instant startedAt = Instant.parse("2026-11-29T10:00:00Z");
        return new QuizSubmittedEvent(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "practice",
                1,
                startedAt,
                startedAt.plusSeconds(600),
                startedAt.plusSeconds(120),
                List.of(new AnswerEvidence(UUID.randomUUID(), 1, UUID.randomUUID(), true)));
    }
}
