-- CT11 destinations r1: CHECK must reject orphan Quiz context, not evaluate to UNKNOWN.
-- Existing invalid rows fail validation atomically; no historical metadata is inferred or discarded.
ALTER TABLE public.notifications
    DROP CONSTRAINT notifications_destination_quiz_context,
    ADD CONSTRAINT notifications_destination_quiz_context CHECK (
        (destination_kind IS NOT DISTINCT FROM 'QUIZ_RESULT' AND destination_quiz_id IS NOT NULL)
        OR (destination_kind IS DISTINCT FROM 'QUIZ_RESULT' AND destination_quiz_id IS NULL)
    );
