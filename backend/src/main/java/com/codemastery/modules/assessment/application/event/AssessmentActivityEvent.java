package com.codemastery.modules.assessment.application.event;

import java.util.Objects;
import java.util.UUID;

/**
 * Committed Assessment activity for Interaction task notices (CT11 destinations).
 * The event ID makes each delivery's derived notification IDs unique and replay-safe.
 */
public record AssessmentActivityEvent(UUID eventId, Kind kind, UUID courseId, UUID resourceId) {
    public enum Kind { QUIZ_PUBLISHED, ASSIGNMENT_PUBLISHED, SUBMISSION_RECEIVED }

    public AssessmentActivityEvent {
        Objects.requireNonNull(eventId, "eventId");
        Objects.requireNonNull(kind, "kind");
        Objects.requireNonNull(courseId, "courseId");
        Objects.requireNonNull(resourceId, "resourceId");
    }

    public static AssessmentActivityEvent of(Kind kind, UUID courseId, UUID resourceId) {
        return new AssessmentActivityEvent(UUID.randomUUID(), kind, courseId, resourceId);
    }
}
