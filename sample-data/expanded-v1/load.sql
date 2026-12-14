-- Opt-in expanded-v1 relational authoring only. CT15-SD05-2026-12-04-r1.
-- Never seed a shared/staging/production target. Business outcomes are excluded.
\set ON_ERROR_STOP on
\set VERBOSITY terse
\set ECHO none
\set ECHO_HIDDEN off
\if :{?seed_target_system_identifier}
\else
\getenv seed_target_system_identifier CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER
\endif
BEGIN ISOLATION LEVEL READ COMMITTED;
-- Inherited search_path must not substitute identity/attestation or safety functions.
-- public is excluded: its exact-type overloads would outrank polymorphic pg_catalog
-- functions/operators (unnest, array equality). Application tables are schema-qualified.
SET LOCAL search_path = pg_catalog, pg_temp;
-- Keep literal backslashes and the exact attestation-key match independent of PGOPTIONS.
SET LOCAL standard_conforming_strings = on;

-- Verify the target before taking any lock: the connected cluster must have the
-- independently obtained system identifier, and this database must carry the
-- catalog-level disposable-target attestation bound to that identifier.
SET LOCAL codemastery.seed_expected_target = :'seed_target_system_identifier';

DO $sd05_target$
DECLARE
    expected_identifier text := current_setting('codemastery.seed_expected_target');
    actual_identifier text;
    attestation text;
BEGIN
    IF expected_identifier !~ '^[1-9][0-9]{0,19}$' THEN
        RAISE EXCEPTION 'SD05 target verification failed: malformed expected system identifier';
    END IF;

    BEGIN
        SELECT system_identifier::text INTO actual_identifier FROM pg_control_system();
    EXCEPTION WHEN OTHERS THEN
        actual_identifier := NULL;
    END;
    IF actual_identifier IS NULL THEN
        RAISE EXCEPTION 'SD05 target verification failed: cluster identity is unavailable';
    END IF;
    IF actual_identifier <> expected_identifier THEN
        RAISE EXCEPTION 'SD05 target verification failed: connected cluster is not the expected target';
    END IF;

    -- Read the stored database setting, not current_setting(): a session or
    -- PGOPTIONS value must not be able to impersonate the attestation.
    SELECT substr(setting, length('codemastery.seed_target=') + 1)
    INTO attestation
    FROM pg_catalog.pg_db_role_setting stored
    CROSS JOIN LATERAL unnest(stored.setconfig) AS setting
    WHERE stored.setdatabase = (SELECT oid FROM pg_catalog.pg_database WHERE datname = current_database())
      AND stored.setrole = 0
      AND setting LIKE 'codemastery.seed\_target=%';
    IF attestation IS DISTINCT FROM 'disposable:' || actual_identifier THEN
        RAISE EXCEPTION 'SD05 target verification failed: database is not attested as a disposable seed target';
    END IF;
END
$sd05_target$;

SET LOCAL log_min_messages = 'panic';
SET LOCAL log_statement = 'none';
SET LOCAL log_duration = off;
SET LOCAL log_min_duration_statement = -1;
SET LOCAL log_min_duration_sample = -1;
SET LOCAL log_transaction_sample_rate = 0;
SET LOCAL log_parameter_max_length = 0;
SET LOCAL log_parameter_max_length_on_error = 0;
SET LOCAL log_error_verbosity = 'terse';
SET LOCAL debug_print_parse = off;
SET LOCAL debug_print_rewritten = off;
SET LOCAL debug_print_plan = off;
SET LOCAL log_statement_stats = off;
SET LOCAL log_parser_stats = off;
SET LOCAL log_planner_stats = off;
SET LOCAL log_executor_stats = off;


-- Credentials enter SQL only after guard and transaction-local diagnostic hardening.
LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE;
-- Course-root writers take ROW SHARE: EXCLUSIVE preserves capture/readiness admission.
LOCK TABLE public.courses IN EXCLUSIVE MODE;
LOCK TABLE public.chapters, public.lessons, public.learning_materials, public.skills,
 public.skill_prerequisites, public.lesson_skills, public.questions, public.quizzes,
 public.quiz_questions, public.assignments IN SHARE ROW EXCLUSIVE MODE;
-- Freeze first-Attempt admission while comparing captured Quiz membership.
LOCK TABLE public.attempts IN SHARE MODE;
CREATE TEMP TABLE sd05_payload (value jsonb NOT NULL) ON COMMIT DROP;
INSERT INTO sd05_payload VALUES (:'expanded_payload'::jsonb);
DO $sd05_load$
DECLARE
    relation_name text;
    staging_name text;
    payload jsonb;
    has_conflict boolean;
    keys text[] := ARRAY['users','courses','chapters','lessons','learning_materials',
      'skills','skill_prerequisites','lesson_skills','questions','quizzes',
      'quiz_questions','assignments'];
BEGIN
    SELECT value INTO STRICT payload FROM pg_temp.sd05_payload;
    IF jsonb_typeof(payload) <> 'object' OR payload->>'dataset' IS DISTINCT FROM 'expanded-v1'
       OR EXISTS (SELECT 1 FROM jsonb_object_keys(payload) k WHERE k <> 'dataset' AND NOT k = ANY(keys)) THEN
       RAISE EXCEPTION 'SD05 payload schema is invalid';
    END IF;
    FOREACH relation_name IN ARRAY keys LOOP
        IF jsonb_typeof(payload->relation_name) IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'SD05 missing relational inventory';
        END IF;
        staging_name := 'sd05_' || relation_name;
        EXECUTE format('CREATE TEMP TABLE %I (LIKE public.%I INCLUDING CONSTRAINTS) ON COMMIT DROP',
                       staging_name, relation_name);
        EXECUTE format('INSERT INTO pg_temp.%I SELECT * FROM jsonb_populate_recordset(NULL::public.%I, $1)',
                       staging_name, relation_name) USING payload->relation_name;
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM pg_temp.%I GROUP BY id HAVING count(*) > 1)', staging_name)
            INTO has_conflict;
        IF has_conflict THEN RAISE EXCEPTION 'SD05 duplicate identity in inventory'; END IF;
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM pg_temp.%I s JOIN public.%I t USING(id) WHERE to_jsonb(s) IS DISTINCT FROM to_jsonb(t))',
                       staging_name, relation_name) INTO has_conflict;
        IF has_conflict THEN RAISE EXCEPTION 'SD05 existing row conflicts with expanded inventory'; END IF;

    END LOOP;
    -- CT23: an active or submitted Attempt freezes composition. Never repair a used partial Quiz.
    IF EXISTS (SELECT 1 FROM pg_temp.sd05_quiz_questions s
          WHERE NOT EXISTS (SELECT 1 FROM public.quiz_questions e
              WHERE (e.id,e.quiz_id,e.question_id,e.position)=(s.id,s.quiz_id,s.question_id,s.position))
            AND EXISTS (SELECT 1 FROM public.attempts a WHERE a.quiz_id=s.quiz_id)) THEN
        RAISE EXCEPTION 'SD05 an Attempt freezes Quiz membership; refusing to complete a used Quiz';
    END IF;
    IF EXISTS (SELECT 1 FROM public.quiz_questions e
        WHERE e.quiz_id IN (SELECT id FROM pg_temp.sd05_quizzes)
          AND NOT EXISTS (SELECT 1 FROM pg_temp.sd05_quiz_questions s WHERE s.id=e.id)) THEN
        RAISE EXCEPTION 'SD05 seeded Quiz has membership outside the approved inventory';
    END IF;
    FOREACH relation_name IN ARRAY keys LOOP
        staging_name := 'sd05_' || relation_name;
        EXECUTE format('INSERT INTO public.%I SELECT s.* FROM pg_temp.%I s WHERE NOT EXISTS (SELECT 1 FROM public.%I t WHERE t.id = s.id)',
                       relation_name, staging_name, relation_name);
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_temp.sd05_users WHERE email !~ '^[a-z0-9][a-z0-9.+_-]*@example[.]test$'
          OR role NOT IN ('learner','instructor') OR password_hash !~ '^[$]2b[$]14[$][./A-Za-z0-9]{21}[.Oeu][./A-Za-z0-9]{30}[.CGKOSWaeimquy26]$')
       OR (SELECT count(DISTINCT password_hash) FROM pg_temp.sd05_users) <> (SELECT count(*) FROM pg_temp.sd05_users) THEN
        RAISE EXCEPTION 'SD05 synthetic credentials do not satisfy the dataset contract';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_temp.sd05_assignments WHERE deadline_at <= clock_timestamp()) THEN
        RAISE EXCEPTION 'SD05 Assignment deadline expired before commit';
    END IF;
END
$sd05_load$;
COMMIT;
