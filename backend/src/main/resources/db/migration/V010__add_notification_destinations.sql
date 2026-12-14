-- CT11 destinations r1: legacy rows stay message-only. Targets may disappear independently.
ALTER TABLE public.notifications
    ADD COLUMN destination_kind varchar(32),
    ADD COLUMN destination_course_id uuid,
    ADD COLUMN destination_resource_id uuid,
    ADD CONSTRAINT notifications_destination_shape CHECK (
        (destination_kind IS NULL AND destination_course_id IS NULL AND destination_resource_id IS NULL)
        OR
        (destination_kind IS NOT NULL AND destination_course_id IS NOT NULL AND (
            (destination_kind = 'COURSE' AND destination_resource_id IS NULL)
            OR (destination_kind IN ('LESSON', 'ASSIGNMENT', 'QUIZ_RESULT', 'DISCUSSION') AND destination_resource_id IS NOT NULL)
        ))
    );
