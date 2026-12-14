-- CT04 result routes require the authoritative Quiz as well as the Attempt identity.
ALTER TABLE public.notifications
    ADD COLUMN destination_quiz_id uuid,
    ADD CONSTRAINT notifications_destination_quiz_context CHECK (
        (destination_kind = 'QUIZ_RESULT' AND destination_quiz_id IS NOT NULL)
        OR (destination_kind IS DISTINCT FROM 'QUIZ_RESULT' AND destination_quiz_id IS NULL)
    );
