package com.codemastery.modules.interaction.domain.model;

/** Producer-owned classification; legacy messages are never parsed or backfilled. */
public enum NotificationType { CONTENT, DEADLINE, RESULT, REPLY, RECOMMENDATION, GRADING }
