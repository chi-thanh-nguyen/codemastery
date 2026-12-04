package com.codemastery.modules.interaction.domain.model;

import java.util.Objects;
import java.util.UUID;

/** Trusted resource identity, never a URL or an authorization grant (CT11 destinations r1). */
public record NotificationDestination(Kind kind, UUID courseId, UUID resourceId,
        UUID quizId) {
    public enum Kind { COURSE, LESSON, ASSIGNMENT, QUIZ, QUIZ_RESULT, DISCUSSION, GRADING }

    public NotificationDestination(Kind kind, UUID courseId, UUID resourceId) { this(kind, courseId, resourceId, null); }

    public NotificationDestination {
        Objects.requireNonNull(kind, "kind");
        Objects.requireNonNull(courseId, "courseId");
        if ((kind == Kind.QUIZ_RESULT) != (quizId != null)) throw new IllegalArgumentException("Only a quiz result requires a Quiz identifier");
        if ((kind == Kind.COURSE) != (resourceId == null)) {
            throw new IllegalArgumentException("Only a Course destination has no resource identifier");
        }
    }
}
