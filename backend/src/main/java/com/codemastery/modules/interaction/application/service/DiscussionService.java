package com.codemastery.modules.interaction.application.service;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.UserSummary;
import com.codemastery.modules.course.application.service.CourseAccessService;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.interaction.api.dto.InteractionRequests.DiscussionPostWrite;
import com.codemastery.modules.interaction.api.dto.InteractionResponses.*;
import com.codemastery.modules.interaction.domain.model.DiscussionPost;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.model.NotificationType;
import com.codemastery.modules.interaction.domain.repository.DiscussionPostRepository;
import com.codemastery.modules.interaction.domain.repository.DiscussionPostRepository.AttentionCount;
import com.codemastery.modules.interaction.domain.repository.DiscussionPostRepository.ReplyActivity;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/** CT30: admission, plain-text questions/replies and atomic Interaction-owned notification. */
@Service
public class DiscussionService {
    private final DiscussionPostRepository posts;
    private final CourseAccessService access;
    private final UserAccountService identities;
    private final CourseCatalogueService catalogue;
    private final NotificationService notifications;
    private final Clock clock;
    private final TransactionTemplate writes;
    private final TransactionTemplate reads;

    @Autowired
    public DiscussionService(DiscussionPostRepository posts, CourseAccessService access,
            UserAccountService identities, CourseCatalogueService catalogue, NotificationService notifications,
            PlatformTransactionManager transactions) {
        this(posts, access, identities, catalogue, notifications, Clock.systemUTC(), transactions);
    }

    DiscussionService(DiscussionPostRepository posts, CourseAccessService access,
            UserAccountService identities, CourseCatalogueService catalogue, NotificationService notifications, Clock clock,
            PlatformTransactionManager transactions) {
        this.posts = Objects.requireNonNull(posts);
        this.access = Objects.requireNonNull(access);
        this.identities = Objects.requireNonNull(identities);
        this.catalogue = Objects.requireNonNull(catalogue);
        this.notifications = Objects.requireNonNull(notifications);
        this.clock = Objects.requireNonNull(clock);
        writes = new TransactionTemplate(transactions);
        writes.setIsolationLevel(Isolation.READ_COMMITTED.value());
        reads = new TransactionTemplate(transactions);
        reads.setReadOnly(true);
        reads.setIsolationLevel(Isolation.REPEATABLE_READ.value());
    }

    /** CT16-TEACHING-ATTENTION: unanswered visible questions per owned Course. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<AttentionCount> teachingAttention(int page, int size) {
        UUID owner = requireRole(UserAccountService.IdentityRole.INSTRUCTOR, page, size);
        return PageResponse.from(posts.teachingAttention(owner, PageRequest.of(page, size)));
    }

    /** CT16-UP-NEXT-RESOURCES: replies to the Learner's own questions, independent of notifications. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<ReplyActivity> learnerReplies(UUID courseId, int page, int size) {
        UUID learner = requireRole(UserAccountService.IdentityRole.LEARNER, page, size);
        return PageResponse.from(posts.learnerReplies(learner, courseId, PageRequest.of(page, size)));
    }

    private UUID requireRole(UserAccountService.IdentityRole role, int page, int size) {
        PageResponse.validateRequest(page, size);
        var actor = identities.requireCurrentIdentity();
        if (actor.role() != role) {
            throw new AccessDeniedException(role == UserAccountService.IdentityRole.LEARNER
                    ? "Learner role required" : "Instructor role required");
        }
        return actor.userId();
    }

    // CT30 syntax and role checks must survive transaction acquisition failure.
    static UUID requireParticipant(UserAccountService identities) {
        var actor = identities.requireCurrentIdentity();
        if (actor.role() != UserAccountService.IdentityRole.LEARNER
                && actor.role() != UserAccountService.IdentityRole.INSTRUCTOR) {
            throw new AccessDeniedException("Access denied");
        }
        return actor.userId();
    }

    public PageResponse<DiscussionThread> list(UUID lessonId, int page, int size) {
        PageResponse.validateRequest(page, size);
        UUID actor = requireParticipant(identities);
        return reads.execute(status -> listInSnapshot(lessonId, page, size, actor));
    }

    private PageResponse<DiscussionThread> listInSnapshot(UUID lessonId, int page, int size, UUID actor) {
        requireReadSnapshot();
        access.requireLessonReadAccess(lessonId);
        var questions = posts.findVisibleQuestions(lessonId, PageRequest.of(page, size));
        var replies = posts.findVisibleReplies(questions.stream().map(DiscussionPost::getId).collect(Collectors.toSet()));
        List<DiscussionPost> all = new ArrayList<>(questions.getContent());
        all.addAll(replies);
        Map<UUID, UserSummary> names = summaries(all);
        Map<UUID, List<DiscussionReply>> grouped = new HashMap<>();
        for (var reply : replies) {
            var name = names.get(reply.getAuthorId());
            grouped.computeIfAbsent(reply.getParentPostId(), ignored -> new ArrayList<>()).add(new DiscussionReply(
                    reply.getId(), reply.getParentPostId(), reply.getAuthorId(), name == null ? null : name.displayName(),
                    role(name), actor.equals(reply.getAuthorId()), reply.getContent(), reply.getCreatedAt()));
        }
        var content = questions.stream().map(question -> {
            var name = names.get(question.getAuthorId());
            return new DiscussionThread(question.getId(), question.getAuthorId(), name == null ? null : name.displayName(),
                    role(name), actor.equals(question.getAuthorId()), question.getContent(), question.getCreatedAt(),
                    List.copyOf(grouped.getOrDefault(question.getId(), List.of())));
        }).toList();
        return new PageResponse<>(content, page, size, questions.getTotalElements());
    }

    public DiscussionPostResponse create(UUID lessonId, Supplier<DiscussionPostWrite> body) {
        UUID actor = requireParticipant(identities);
        return writes.execute(status -> createInTransaction(lessonId, body, actor));
    }

    private DiscussionPostResponse createInTransaction(UUID lessonId, Supplier<DiscussionPostWrite> body, UUID actor) {
        access.requireLessonReadAccess(lessonId);
        var write = Objects.requireNonNull(body.get());
        DiscussionPost parent = null;
        if (write.parentPostId() != null) {
            parent = posts.lockById(write.parentPostId(), false)
                    .filter(p -> lessonId.equals(p.getLessonId()) && !p.isHidden())
                    .orElseThrow(() -> new ResourceNotFoundException("Resource not available"));
            if (parent.getParentPostId() != null) {
                // Hidden ancestors remain concealed even when the supplied parent is itself a reply.
                var question = posts.findById(parent.getParentPostId());
                if (question.isEmpty() || question.get().isHidden() || !lessonId.equals(question.get().getLessonId())
                        || question.get().getParentPostId() != null)
                    throw new ResourceNotFoundException("Resource not available");
                throw BusinessRuleException.invalidField("parentPostId");
            }
        }
        if (!write.validShape()) throw new BusinessRuleException("Invalid discussion request body");
        if (!com.codemastery.modules.interaction.api.dto.InteractionRequests.isRepresentableText(write.content())
                || write.content().codePoints().allMatch(DiscussionService::whitespace))
            throw BusinessRuleException.invalidField("content");
        var post = posts.save(new DiscussionPost(UUID.randomUUID(), lessonId, actor, write.parentPostId(),
                write.content(), clock.instant().truncatedTo(ChronoUnit.MICROS), false));
        if (parent != null && !actor.equals(parent.getAuthorId())) {
            var context = catalogue.readLessonContext(lessonId)
                    .orElseThrow(() -> new IllegalStateException("Admitted Lesson context disappeared"));
            if ("published".equals(context.coursePublicationStatus()) && "published".equals(context.lessonPublicationStatus())) {
                notifications.create(List.of(new NotificationService.NewNotification(
                        NotificationService.derivedId("discussion-reply", post.getId().toString()), parent.getAuthorId(),
                        "New reply to your question in \"" + context.lessonTitle() + "\".",
                        new NotificationDestination(NotificationDestination.Kind.DISCUSSION, context.courseId(), lessonId),
                        NotificationType.REPLY)));
            } else {
                org.slf4j.LoggerFactory.getLogger(DiscussionService.class).debug("Skipped reply notification: unpublished context (count=1)");
            }
        }
        var name = summaries(List.of(post)).get(actor);
        return new DiscussionPostResponse(post.getId(), lessonId, post.getParentPostId(), actor,
                name == null ? null : name.displayName(), role(name), true, post.getContent(), post.getCreatedAt());
    }

    private Map<UUID, UserSummary> summaries(List<DiscussionPost> rows) {
        List<UUID> ids = rows.stream().map(DiscussionPost::getAuthorId).distinct().toList();
        Map<UUID, UserSummary> result = new HashMap<>();
        for (int start = 0; start < ids.size(); start += 100)
            result.putAll(identities.userSummaries(Set.copyOf(ids.subList(start, Math.min(start + 100, ids.size())))));
        return result;
    }

    private static String role(UserSummary user) {
        if (user == null) return null;
        return switch (user.role()) {
            case "learner" -> "Learner";
            case "instructor" -> "Instructor";
            case "admin" -> "Administrator";
            default -> throw new IllegalStateException("Invalid author role");
        };
    }

    private static boolean whitespace(int cp) {
        return Character.isWhitespace(cp) || Character.isSpaceChar(cp) || cp == 0x85;
    }

    /** REQUIRED must not silently inherit a weaker or writable caller snapshot (ADR012 §12). */
    private static void requireReadSnapshot() {
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()
                && (!org.springframework.transaction.support.TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                    || !Integer.valueOf(java.sql.Connection.TRANSACTION_REPEATABLE_READ).equals(
                            org.springframework.transaction.support.TransactionSynchronizationManager.getCurrentTransactionIsolationLevel()))) {
            throw new IllegalStateException("Interaction reads require a read-only REPEATABLE READ snapshot");
        }
    }
}
