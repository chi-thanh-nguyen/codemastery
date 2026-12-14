package com.codemastery.modules.interaction.api.dto;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.codemastery.modules.interaction.domain.model.Notification;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.model.NotificationType;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public final class InteractionResponses {

    private InteractionResponses() {
    }

    public record DiscussionPostResponse(UUID id, UUID lessonId, UUID parentPostId, UUID authorId,
            String authorDisplayName, String authorRole, boolean mine, String content, Instant createdAt) {}
    public record DiscussionReply(UUID id, UUID parentPostId, UUID authorId,
            String authorDisplayName, String authorRole, boolean mine, String content, Instant createdAt) {}
    public record DiscussionThread(UUID id, UUID authorId, String authorDisplayName, String authorRole,
            boolean mine, String content, Instant createdAt, java.util.List<DiscussionReply> replies) {}

    public record ContentReportReceipt(UUID id, String status, Instant createdAt) {}
    public record UnreadCountResponse(long unreadCount) {
    }

    public record MarkedCountResponse(long markedCount) {
    }

    /** CT11 destination descriptor: resource identity only, never a URL or an access grant. */
    public record NotificationDestinationResponse(
            String kind, UUID courseId, UUID resourceId, @JsonInclude(JsonInclude.Include.NON_NULL) UUID quizId) {
        static NotificationDestinationResponse from(NotificationDestination destination) {
            return destination == null ? null : new NotificationDestinationResponse(destination.kind().name(),
                    destination.courseId(), destination.resourceId(), destination.quizId());
        }
    }

    public record NotificationResponse(
            UUID id,
            String message,
            boolean read,
            Instant createdAt,
            @JsonInclude(JsonInclude.Include.NON_NULL) NotificationDestinationResponse destination,
            @JsonInclude(JsonInclude.Include.NON_NULL) NotificationType type
    ) {
        public static NotificationResponse from(Notification notification) {
            Objects.requireNonNull(notification, "notification");
            return new NotificationResponse(
                    notification.getId(),
                    notification.getMessage(),
                    notification.isRead(),
                    notification.getCreatedAt(),
                    NotificationDestinationResponse.from(notification.getDestination()),
                    notification.getType()
            );
        }
    }
}
