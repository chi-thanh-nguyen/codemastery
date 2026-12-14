-- Task-authorized CT11 activity extension. Legacy rows keep null classification.
ALTER TABLE public.notifications
    ADD COLUMN notification_type varchar(32),
    DROP CONSTRAINT notifications_destination_shape,
    ADD CONSTRAINT notifications_destination_shape CHECK (
        (destination_kind IS NULL AND destination_course_id IS NULL AND destination_resource_id IS NULL)
        OR (destination_kind IS NOT NULL AND destination_course_id IS NOT NULL AND (
            (destination_kind = 'COURSE' AND destination_resource_id IS NULL)
            OR (destination_kind IN ('LESSON','ASSIGNMENT','QUIZ','QUIZ_RESULT','DISCUSSION','GRADING') AND destination_resource_id IS NOT NULL)
        ))
    ),
    ADD CONSTRAINT notifications_type_shape CHECK (notification_type IS NULL OR (
        destination_kind IS NOT NULL AND (
            (notification_type = 'CONTENT' AND destination_kind IN ('COURSE','LESSON','ASSIGNMENT','QUIZ'))
            OR (notification_type = 'DEADLINE' AND destination_kind = 'ASSIGNMENT')
            OR (notification_type = 'RESULT' AND destination_kind IN ('ASSIGNMENT','QUIZ_RESULT'))
            OR (notification_type = 'REPLY' AND destination_kind = 'DISCUSSION')
            OR (notification_type = 'RECOMMENDATION' AND destination_kind IN ('COURSE','LESSON'))
            OR (notification_type = 'GRADING' AND destination_kind = 'GRADING')
        )
    ));
CREATE INDEX notifications_unread_activity_idx ON public.notifications (user_id, created_at DESC, id DESC)
    WHERE is_read = false AND notification_type IS NOT NULL;
