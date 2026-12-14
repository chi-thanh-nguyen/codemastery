#!/usr/bin/env bash
# CI regression test for job "VM deployment PostgreSQL and containment tests" (deployment-script-postgres),
# step "Exercise the runtime privilege matrix on the real schema and failure containment" in .github/workflows/ci-vm.yml.
# Body moved verbatim from that step's former inline `run:` script.
# CI runs it from the repository root, where its relative paths resolve:
#   bash infrastructure/vm/tests/test-postgres-privilege-matrix-containment.sh
set -euo pipefail
script=infrastructure/vm/deploy.sh
work="$(mktemp -d)"
suffix="${GITHUB_RUN_ID:-local}-$$"
network="codemastery-pr110-test-${suffix}"
container="${network}-postgres"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
chmod 700 "$work"
mkdir -m 700 "$work/env"
secret() { openssl rand -hex 24; }
bootstrap_password="$(secret)"
cat > "$work/env/.env" <<EOF
POSTGRES_DB=codemastery
POSTGRES_USER=cm_bootstrap
POSTGRES_PASSWORD=$bootstrap_password
DB_NAME=codemastery
DB_USER=cm_runtime
DB_PASSWORD=$(secret)
SPRING_FLYWAY_URL=jdbc:postgresql://postgres:5432/codemastery
SPRING_FLYWAY_USER=cm_migrator
SPRING_FLYWAY_PASSWORD=$(secret)
EOF
chmod 600 "$work/env/.env"
docker network create --internal "$network" >/dev/null
start_postgres() {  # a fresh, empty cluster under the same name and network alias
  docker rm -f "$container" >/dev/null 2>&1 || true
  docker run --detach --name "$container" --network "$network" --network-alias postgres \
    --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,size=256m \
    -e POSTGRES_USER=cm_bootstrap -e POSTGRES_PASSWORD="$bootstrap_password" \
    -e POSTGRES_DB=codemastery postgres:17.11-bookworm >/dev/null
  for attempt in {1..60}; do
    if docker exec "$container" pg_isready -U cm_bootstrap -d codemastery >/dev/null 2>&1; then break; fi
    sleep 1
  done
  docker exec "$container" pg_isready -U cm_bootstrap -d codemastery >/dev/null
}
start_postgres
cat > "$work/exercise-db.sh" <<'BASH'
set -Eeuo pipefail
source "$1"
ENV_FILE="$2"
pgcompose() {
  [[ "$1" == exec ]] || return 97; shift
  [[ "$1" == -T ]] && shift
  [[ "$1" == postgres ]] && shift
  docker exec -i "$PGTEST_CONTAINER" "$@"
}
COMPOSE=(pgcompose)
APP="$(env_get DB_USER)"; APP_PW="$(env_get DB_PASSWORD)"
MIG="$(env_get SPRING_FLYWAY_USER)"; MIG_PW="$(env_get SPRING_FLYWAY_PASSWORD)"
as_app() { psql_as "$APP" "$APP_PW"; }
as_mig() { psql_as "$MIG" "$MIG_PW"; }
sqlstate() { grep -Eo 'ERROR:  [0-9A-Z]{5}' | head -1 | awk '{print $2}'; }
probe() {  # label expected(ok|SQLSTATE) SQL: runs as runtime inside a rolled-back transaction
  local out rc=0 got=ok
  out="$(printf 'BEGIN;\n%s\nROLLBACK;\n' "$3" | as_app 2>&1)" || rc=$?
  [[ $rc -eq 0 ]] || got="$(printf '%s' "$out" | sqlstate)"
  [[ "$got" == "$2" ]] || { echo "PROBE FAILED: $1 (expected $2, got ${got:-error})" >&2; exit 1; }
  printf '  probe ok: %-62s %s\n' "$1" "$got"
}
expect_failure() {  # label substring command...: the command must fail and mention substring
  local label="$1" want="$2" out; shift 2
  if out="$( ("$@") 2>&1 )"; then echo "NOT REJECTED: $label" >&2; exit 1; fi
  [[ "$out" == *"$want"* ]] || { echo "WRONG REJECTION: $label"; printf '%s\n' "$out" | tail -5; exit 1; } >&2
  printf '  rejected: %-60s [%s]\n' "$label" "$want"
}
admin() { psql_admin >/dev/null; }
acl_snapshot() { psql_admin <<<"SELECT string_agg(c.relname || '=' || coalesce(c.relacl::text,'') || coalesce((SELECT string_agg(a.attname || ':' || a.attacl::text, ';' ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attacl IS NOT NULL),''), ' ' ORDER BY c.relname) FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r';"; }

echo "== fresh provisioning (no schema yet) and Flyway-equivalent migration as the migrator"
provision_db_roles >/dev/null
as_mig >/dev/null <<'SQL'
CREATE TABLE public.flyway_schema_history (installed_rank integer PRIMARY KEY, version varchar(50),
  description varchar(200) NOT NULL, type varchar(20) NOT NULL, script varchar(1000) NOT NULL,
  checksum integer, installed_by varchar(100) NOT NULL, installed_on timestamp NOT NULL DEFAULT now(),
  execution_time integer NOT NULL, success boolean NOT NULL);
SQL
n=0
for f in "$MIGRATIONS"/V*.sql; do
  n=$((n+1))
  { printf 'BEGIN;\n'; cat "$f"; printf "INSERT INTO public.flyway_schema_history VALUES (%d,'%d','m','SQL','%s',0,current_user,now(),1,true);\nCOMMIT;\n" "$n" "$n" "${f##*/}"; } | as_mig >/dev/null
done
echo "  applied $n migrations"
# The violation report is sorted and capped at 25 lines; assert an early, stable entry
# (r4 adds lesson_progress INSERT columns, which push users.email beyond the cap; r12 adds
# assignments, chapters, courses and lessons INSERT columns, which push enrollments beyond it).
expect_failure "migrated tables before hardening (no runtime grants yet)" "column privilege INSERT on public.assignments.course_id: expected true" verify_runtime_privileges complete
harden_after_migration
verify_role_separation >/dev/null
echo "  verify_role_separation: PASS (exact matrix)"

echo "== approved operations succeed as the runtime role"
probe "registration challenges: insert, resend, failed attempts, lock, consume" ok "INSERT INTO public.registration_challenges VALUES (decode(repeat('ab',32),'hex'),'fixture@example.test',decode(repeat('cd',32),'hex'),now(),now(),now()+interval '10 minutes',now()+interval '30 minutes',1,0); SELECT handle_digest FROM public.registration_challenges FOR UPDATE SKIP LOCKED; UPDATE public.registration_challenges SET code_digest=code_digest,issued_at=issued_at,expires_at=expires_at,sends=2,failures=1; DELETE FROM public.registration_challenges;"
probe "Auth email admission counters: UPSERT, read and cleanup" ok "INSERT INTO public.auth_email_limits VALUES (decode(repeat('ab',32),'hex'),now(),1) ON CONFLICT (key_digest,window_at) DO UPDATE SET uses=auth_email_limits.uses+1; SELECT * FROM public.auth_email_limits FOR UPDATE SKIP LOCKED; DELETE FROM public.auth_email_limits;"
probe "Auth email budgets: reserve, read and cleanup" ok "INSERT INTO public.auth_email_budgets VALUES (current_date,1,1); SELECT * FROM public.auth_email_budgets; UPDATE public.auth_email_budgets SET recovery=recovery+1,registration=registration+1; DELETE FROM public.auth_email_budgets;"
probe "registration challenge ownership/deadline immutable to runtime" 42501 "UPDATE public.registration_challenges SET email=email,handle_digest=handle_digest,deadline_at=deadline_at WHERE false;"
probe "admission counter identity immutable to runtime" 42501 "UPDATE public.auth_email_limits SET key_digest=key_digest,window_at=window_at WHERE false;"
probe "quota date immutable to runtime" 42501 "UPDATE public.auth_email_budgets SET day=day WHERE false;"
probe "Auth email tables cannot be truncated" 42501 "TRUNCATE public.registration_challenges,public.auth_email_limits,public.auth_email_budgets;"

admin <<'SQL'
INSERT INTO public.users VALUES ('00000000-0000-0000-0000-0000000000a1','instructor@example.test','x','Instructor','instructor','active');
INSERT INTO public.courses VALUES ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','Course','D',NULL,'published',false,NULL),
                                  ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','Empty','D',NULL,'published',false,NULL);
INSERT INTO public.chapters VALUES ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000c1','Ch',1);
INSERT INTO public.lessons VALUES ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000d1','L',NULL,1,'published');
INSERT INTO public.learning_materials VALUES ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000e1','M','file','published',NULL,'k','f.pdf',NULL);
SQL
probe "notifications: r13 ordered read, idempotent INSERT and is_read-only UPDATE" ok "
BEGIN;
INSERT INTO public.notifications (id, user_id, message, is_read, created_at)
VALUES ('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000000a1', 'Notice', false, now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.notifications (id, user_id, message, is_read, created_at)
VALUES ('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000000a1', 'Duplicate', false, now())
ON CONFLICT (id) DO NOTHING;
SELECT id, user_id, message, is_read, created_at FROM public.notifications
WHERE user_id='00000000-0000-0000-0000-0000000000a1' ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 0;
UPDATE public.notifications SET is_read=true WHERE user_id='00000000-0000-0000-0000-0000000000a1' AND is_read=false;
ROLLBACK;"
probe "users: SELECT (login, JWT account check, names)"      ok "SELECT * FROM public.users;"
probe "users: INSERT (registration)"                         ok "INSERT INTO public.users VALUES (gen_random_uuid(),'l@example.test','h','L','learner','active');"
probe "courses/chapters/lessons: catalogue and syllabus"     ok "SELECT * FROM public.courses c JOIN public.chapters ch ON ch.course_id=c.id JOIN public.lessons l ON l.chapter_id=ch.id;"
probe "courses: membership row lock (FOR UPDATE)"            ok "SELECT id FROM public.courses WHERE publication_status='published' FOR UPDATE;"
probe "learning_materials: access-snapshot columns"          ok "SELECT m.id, m.publication_status FROM public.learning_materials m WHERE m.lesson_id IS NOT NULL;"
probe "enrollments: SELECT/INSERT/UPDATE status"             ok "INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','active',NULL); UPDATE public.enrollments SET status='left' WHERE id='00000000-0000-0000-0000-0000000000b1'; SELECT * FROM public.enrollments;"
probe "users: AU07 User-first row lock (FOR UPDATE)"        ok "SELECT id FROM public.users WHERE email='instructor@example.test' FOR UPDATE;"
probe "users: AU07 reset password-hash update"               ok "UPDATE public.users SET password_hash='x' WHERE email='instructor@example.test';"
probe "password_reset_tokens: issue, re-read and consume"    ok "INSERT INTO public.password_reset_tokens VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000a1',decode(repeat('ab',32),'hex'),now(),now()+interval '30 minutes'); SELECT user_id, token_digest, issued_at, expires_at FROM public.password_reset_tokens WHERE token_digest=decode(repeat('ab',32),'hex'); DELETE FROM public.password_reset_tokens WHERE user_id='00000000-0000-0000-0000-0000000000a1' AND token_digest=decode(repeat('ab',32),'hex');"
probe "users: ADR014 sign-in account lock (FOR NO KEY UPDATE)" ok "SELECT id, password_hash, account_status FROM public.users WHERE id='00000000-0000-0000-0000-0000000000a1' FOR NO KEY UPDATE;"
probe "refresh_sessions/tokens: ADR014 sign-in, rotation, revoke, purge" ok "INSERT INTO public.refresh_sessions VALUES ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a1',now(),now()+interval '7 days',NULL); INSERT INTO public.refresh_tokens VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000a2',decode(repeat('cd',32),'hex'),now(),now()+interval '1 day',NULL); SELECT id, session_id, token_digest, issued_at, expires_at, consumed_at FROM public.refresh_tokens WHERE token_digest=decode(repeat('cd',32),'hex'); SELECT id FROM public.refresh_sessions WHERE id='00000000-0000-0000-0000-0000000000a2' FOR UPDATE; SELECT id FROM public.refresh_sessions WHERE expires_at <= now() ORDER BY expires_at, id LIMIT 100 FOR UPDATE SKIP LOCKED; UPDATE public.refresh_tokens SET consumed_at=now() WHERE session_id='00000000-0000-0000-0000-0000000000a2' AND consumed_at IS NULL; INSERT INTO public.refresh_tokens VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000a2',decode(repeat('ce',32),'hex'),now(),now()+interval '1 day',NULL); UPDATE public.refresh_sessions SET revoked_at=now() WHERE user_id='00000000-0000-0000-0000-0000000000a1' AND revoked_at IS NULL; SELECT u.id FROM public.users u JOIN public.refresh_sessions s ON s.user_id=u.id WHERE s.revoked_at IS NULL; DELETE FROM public.refresh_tokens WHERE session_id='00000000-0000-0000-0000-0000000000a2'; DELETE FROM public.refresh_sessions WHERE id='00000000-0000-0000-0000-0000000000a2';"
probe "enrollments/lesson_progress: CO08 r4 completion and visit" ok "INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','active',NULL,NULL); SELECT id FROM public.courses WHERE id='00000000-0000-0000-0000-0000000000c1' FOR UPDATE; SELECT id, status, resume_lesson_id FROM public.enrollments WHERE id='00000000-0000-0000-0000-0000000000b2' FOR UPDATE; INSERT INTO public.lesson_progress (id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000e1',true,false) ON CONFLICT (enrollment_id,lesson_id) DO UPDATE SET completed=true; INSERT INTO public.lesson_progress (id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000e1',true,false) ON CONFLICT (enrollment_id,lesson_id) DO UPDATE SET completed=true; SELECT l.id, COALESCE(p.completed,false), COALESCE(p.mastery_skipped,false) FROM public.lessons l LEFT JOIN public.lesson_progress p ON p.lesson_id=l.id AND p.enrollment_id='00000000-0000-0000-0000-0000000000b2'; UPDATE public.enrollments SET status='completed' WHERE id='00000000-0000-0000-0000-0000000000b2'; UPDATE public.enrollments SET resume_lesson_id='00000000-0000-0000-0000-0000000000e1', last_visited_at=clock_timestamp() WHERE id='00000000-0000-0000-0000-0000000000b2'; SELECT course_id, resume_lesson_id, last_visited_at FROM public.enrollments WHERE last_visited_at IS NOT NULL;"
# Accepted r4 capability (ADR012 §19.2 ceiling, docs/deployment.md r4): table-level INSERT also
# initializes mastery_skipped; the V002 check still forbids a skip without completion.
probe "lesson_progress: INSERT may set completed+skipped (accepted)" ok "INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c2','active',NULL,NULL); INSERT INTO public.lesson_progress VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000e1',true,true);"
probe "lesson_progress: skip without completion (check constraint)" 23514 "INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c2','active',NULL,NULL); INSERT INTO public.lesson_progress VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000e1',false,true);"
# r11: the same two statements as EnrollmentRepositoryImpl.markMasterySkipped, including a repeated
# conflict and the completed=false predicate. Every probe rolls back; no shared database is targeted.
for initial in absent incomplete manual; do
  co15_sql="INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000011b1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','active',NULL,NULL);"
  if [[ "$initial" != absent ]]; then
    completed=false; [[ "$initial" != manual ]] || completed=true
    co15_sql+="INSERT INTO public.lesson_progress VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000011b1','00000000-0000-0000-0000-0000000000e1',$completed,false);"
  fi
  co15_sql+="SELECT id FROM public.courses WHERE id='00000000-0000-0000-0000-0000000000c1' FOR UPDATE;
SELECT id FROM public.enrollments WHERE id='00000000-0000-0000-0000-0000000011b1' FOR UPDATE;
SELECT id FROM public.lesson_progress WHERE enrollment_id='00000000-0000-0000-0000-0000000011b1' ORDER BY lesson_id FOR UPDATE;"
  for repeat in 1 2; do
    co15_sql+="INSERT INTO public.lesson_progress (id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000011b1','00000000-0000-0000-0000-0000000000e1',true,true) ON CONFLICT (enrollment_id,lesson_id) DO NOTHING;
UPDATE public.lesson_progress SET completed=true, mastery_skipped=true WHERE enrollment_id='00000000-0000-0000-0000-0000000011b1' AND lesson_id='00000000-0000-0000-0000-0000000000e1' AND completed=false;"
  done
  want_skipped=true; [[ "$initial" != manual ]] || want_skipped=false
  co15_sql+="DO \$\$ BEGIN IF (SELECT count(*)=1 AND bool_and(completed AND mastery_skipped=$want_skipped) FROM public.lesson_progress WHERE enrollment_id='00000000-0000-0000-0000-0000000011b1') IS NOT TRUE THEN RAISE EXCEPTION 'CO15 flags or idempotency failed'; END IF; END \$\$;"
  probe "lesson_progress: CO15 r11 $initial and idempotency" ok "$co15_sql"
done
probe "skills/skill_prerequisites/lesson_skills: AD07 r5 graph commands" ok "SELECT id FROM public.courses WHERE id='00000000-0000-0000-0000-0000000000c1' FOR UPDATE; INSERT INTO public.skills VALUES ('00000000-0000-0000-0000-0000000005a1','00000000-0000-0000-0000-0000000000c1','A',NULL),('00000000-0000-0000-0000-0000000005a2','00000000-0000-0000-0000-0000000000c1','B','d'); UPDATE public.skills SET name='A2', description=NULL WHERE course_id='00000000-0000-0000-0000-0000000000c1' AND id='00000000-0000-0000-0000-0000000005a1'; INSERT INTO public.skill_prerequisites VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000005a1','00000000-0000-0000-0000-0000000005a2'); INSERT INTO public.lesson_skills VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000005a1'); SELECT id, course_id, name, description FROM public.skills WHERE course_id='00000000-0000-0000-0000-0000000000c1'; SELECT id, skill_id, prerequisite_skill_id FROM public.skill_prerequisites WHERE course_id='00000000-0000-0000-0000-0000000000c1'; SELECT id, lesson_id, skill_id FROM public.lesson_skills WHERE skill_id IN ('00000000-0000-0000-0000-0000000005a1'); DELETE FROM public.lesson_skills WHERE lesson_id='00000000-0000-0000-0000-0000000000e1' AND skill_id='00000000-0000-0000-0000-0000000005a1'; DELETE FROM public.skill_prerequisites WHERE course_id='00000000-0000-0000-0000-0000000000c1' AND skill_id='00000000-0000-0000-0000-0000000005a1' AND prerequisite_skill_id='00000000-0000-0000-0000-0000000005a2'; DELETE FROM public.skills WHERE course_id='00000000-0000-0000-0000-0000000000c1' AND id IN ('00000000-0000-0000-0000-0000000005a1','00000000-0000-0000-0000-0000000005a2');"
probe "lesson_skills: mapping a missing Lesson (FK)"           23503 "INSERT INTO public.skills VALUES ('00000000-0000-0000-0000-0000000005a3','00000000-0000-0000-0000-0000000000c1','C',NULL); INSERT INTO public.lesson_skills VALUES (gen_random_uuid(),gen_random_uuid(),'00000000-0000-0000-0000-0000000005a3');"
admin <<'SQL'
INSERT INTO public.skills VALUES ('00000000-0000-0000-0000-0000000005b1','00000000-0000-0000-0000-0000000000c1','Questioned',NULL);
INSERT INTO public.questions (id,skill_id,prompt,kind,difficulty,options,correct_options) VALUES ('00000000-0000-0000-0000-0000000005b2','00000000-0000-0000-0000-0000000005b1','P','true_false','easy',ARRAY['True','False'],ARRAY[true,false]);
INSERT INTO public.quizzes VALUES ('00000000-0000-0000-0000-0000000005b3','00000000-0000-0000-0000-0000000000c1','Q','practice',60,'hidden');
INSERT INTO public.quiz_questions VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000005b3','00000000-0000-0000-0000-0000000005b2',1);
SQL
probe "skills: deleting a skill a Question references (FK)"   23503 "DELETE FROM public.skills WHERE course_id='00000000-0000-0000-0000-0000000000c1' AND id='00000000-0000-0000-0000-0000000005b1';"
probe "questions/quiz_questions/attempt_answers: AS05 r6 question bank" ok "SELECT id FROM public.courses WHERE id='00000000-0000-0000-0000-0000000000c1' FOR UPDATE; INSERT INTO public.skills VALUES ('00000000-0000-0000-0000-0000000005c1','00000000-0000-0000-0000-0000000000c1','Tag',NULL); SELECT id FROM public.skills WHERE course_id='00000000-0000-0000-0000-0000000000c1'; INSERT INTO public.questions VALUES ('00000000-0000-0000-0000-0000000005d1','00000000-0000-0000-0000-0000000005c1','P','single_choice','easy',ARRAY['A','B'],ARRAY[true,false]); SELECT id, skill_id, prompt, kind, difficulty, options, correct_options FROM public.questions WHERE skill_id IN ('00000000-0000-0000-0000-0000000005c1') ORDER BY id LIMIT 20; SELECT count(id) FROM public.questions WHERE skill_id IN ('00000000-0000-0000-0000-0000000005c1'); SELECT * FROM public.questions WHERE id='00000000-0000-0000-0000-0000000005d1' AND skill_id IN ('00000000-0000-0000-0000-0000000005c1') FOR UPDATE; SELECT count(qq.id) FROM public.quiz_questions qq WHERE qq.question_id='00000000-0000-0000-0000-0000000005d1'; SELECT count(aa.id) FROM public.attempt_answers aa WHERE aa.question_id='00000000-0000-0000-0000-0000000005d1'; UPDATE public.questions SET correct_options=ARRAY[false,true], difficulty='hard', kind='multiple_choice', options=ARRAY['A','B'], prompt='P2', skill_id='00000000-0000-0000-0000-0000000005c1' WHERE id='00000000-0000-0000-0000-0000000005d1'; DELETE FROM public.questions WHERE id='00000000-0000-0000-0000-0000000005d1';"
probe "questions: deleting a question a Quiz references (FK)" 23503 "DELETE FROM public.questions WHERE id='00000000-0000-0000-0000-0000000005b2';"
probe "quizzes/quiz_questions/attempts: AS06 r7 quiz composition" ok "SELECT id FROM public.courses WHERE id='00000000-0000-0000-0000-0000000000c1' FOR UPDATE; SELECT count(*) FROM public.quizzes WHERE id='00000000-0000-0000-0000-0000000006a1'; INSERT INTO public.quizzes VALUES ('00000000-0000-0000-0000-0000000006a1','00000000-0000-0000-0000-0000000000c1','Quiz','practice',60,'hidden'); INSERT INTO public.quiz_questions VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000006a1','00000000-0000-0000-0000-0000000005b2',1); SELECT * FROM public.quizzes WHERE id='00000000-0000-0000-0000-0000000006a1' AND course_id='00000000-0000-0000-0000-0000000000c1' FOR UPDATE; SELECT count(a.id) FROM public.attempts a WHERE a.quiz_id='00000000-0000-0000-0000-0000000006a1'; UPDATE public.quizzes SET title='Quiz 2', kind='test', time_limit_seconds=90, publication_status='published' WHERE id='00000000-0000-0000-0000-0000000006a1' AND course_id='00000000-0000-0000-0000-0000000000c1'; SELECT q.id, q.title FROM public.quizzes q WHERE q.course_id='00000000-0000-0000-0000-0000000000c1' AND q.publication_status='published' ORDER BY q.title COLLATE \"C\", q.id LIMIT 20 OFFSET 0; SELECT count(q.id) FROM public.quizzes q WHERE q.course_id='00000000-0000-0000-0000-0000000000c1'; SELECT qq.quiz_id, qq.position, qs.id, qs.prompt, qs.correct_options FROM public.quiz_questions qq, public.questions qs WHERE qs.id=qq.question_id AND qq.quiz_id IN ('00000000-0000-0000-0000-0000000006a1') ORDER BY qq.quiz_id, qq.position; SELECT qq.quiz_id, count(qq.id) FROM public.quiz_questions qq WHERE qq.quiz_id IN ('00000000-0000-0000-0000-0000000006a1') GROUP BY qq.quiz_id; DELETE FROM public.quiz_questions WHERE quiz_id='00000000-0000-0000-0000-0000000006a1'; INSERT INTO public.quiz_questions VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000006a1','00000000-0000-0000-0000-0000000005b2',1); DELETE FROM public.quiz_questions WHERE quiz_id='00000000-0000-0000-0000-0000000006a1'; DELETE FROM public.quizzes WHERE id='00000000-0000-0000-0000-0000000006a1';"
admin <<'SQL'
INSERT INTO public.attempts VALUES ('00000000-0000-0000-0000-0000000006b1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000005b3',1,now(),now()+interval '5 minutes',NULL,NULL);
SQL
probe "quizzes: deleting a quiz an attempt references (FK)"   23503 "DELETE FROM public.quiz_questions WHERE quiz_id='00000000-0000-0000-0000-0000000005b3'; DELETE FROM public.quizzes WHERE id='00000000-0000-0000-0000-0000000005b3';"
probe "learner_skill_masteries/path_recommendations: AD06 r8 writes" ok "INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000008a1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','active',NULL,NULL); INSERT INTO public.learner_skill_masteries (id, user_id, skill_id, state) VALUES ('00000000-0000-0000-0000-0000000008b1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000005b1','learning') ON CONFLICT (user_id, skill_id) DO UPDATE SET state = EXCLUDED.state; INSERT INTO public.learner_skill_masteries (id, user_id, skill_id, state) VALUES ('00000000-0000-0000-0000-0000000008b2','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000005b1','mastered') ON CONFLICT (user_id, skill_id) DO UPDATE SET state = EXCLUDED.state; INSERT INTO public.path_recommendations (id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at) VALUES ('00000000-0000-0000-0000-0000000008c1','00000000-0000-0000-0000-0000000008a1','00000000-0000-0000-0000-0000000000e1','continue','Continue with the next lesson in the course order.','2026-11-23T01:00:00.123456Z'); INSERT INTO public.path_recommendations (id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at) VALUES ('00000000-0000-0000-0000-0000000008c2','00000000-0000-0000-0000-0000000008a1','00000000-0000-0000-0000-0000000000e1','skip','Tested out: you have mastered every skill in this lesson (\"Questioned\").','2026-11-23T01:00:00.123456Z');"
probe "path_recommendations: reusing a history id (PK)"        23505 "INSERT INTO public.enrollments VALUES ('00000000-0000-0000-0000-0000000008a1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','active',NULL,NULL); INSERT INTO public.path_recommendations (id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at) VALUES ('00000000-0000-0000-0000-0000000008c1','00000000-0000-0000-0000-0000000008a1','00000000-0000-0000-0000-0000000000e1','continue','r','2026-11-23T01:00:00Z'); INSERT INTO public.path_recommendations (id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at) VALUES ('00000000-0000-0000-0000-0000000008c1','00000000-0000-0000-0000-0000000008a1','00000000-0000-0000-0000-0000000000e1','remedial','r2','2026-11-23T01:00:01Z');"
probe "audit_logs: IN10 r10 record and filtered read" ok "INSERT INTO public.audit_logs (action, actor_id, occurred_at, target_reference, target_type, id) VALUES ('user_locked','00000000-0000-0000-0000-0000000000a1','2026-11-24T01:00:00.123456Z','00000000-0000-0000-0000-0000000000c1','user','00000000-0000-0000-0000-00000000a0a1'); SELECT a.id, a.action, a.actor_id, a.occurred_at, a.target_reference, a.target_type FROM public.audit_logs a WHERE a.actor_id='00000000-0000-0000-0000-0000000000a1' AND a.action='user_locked' AND a.target_type='user' AND a.target_reference='00000000-0000-0000-0000-0000000000c1' AND a.occurred_at>='2026-11-24T00:00:00Z' AND a.occurred_at<'2026-11-25T00:00:00Z' ORDER BY a.occurred_at DESC, a.id DESC OFFSET 0 ROWS FETCH FIRST 20 ROWS ONLY; SELECT count(a.id) FROM public.audit_logs a WHERE a.actor_id='00000000-0000-0000-0000-0000000000a1';"
probe "audit_logs: reusing an audit id (PK)"                 23505 "INSERT INTO public.audit_logs (action, actor_id, occurred_at, target_reference, target_type, id) VALUES ('user_locked','00000000-0000-0000-0000-0000000000a1',now(),'r','user','00000000-0000-0000-0000-00000000a0a2'); INSERT INTO public.audit_logs (action, actor_id, occurred_at, target_reference, target_type, id) VALUES ('course_hidden','00000000-0000-0000-0000-0000000000a1',now(),'r','course','00000000-0000-0000-0000-00000000a0a2');"
probe "audit_logs: an actor without an account (FK)"        23503 "INSERT INTO public.audit_logs (action, actor_id, occurred_at, target_reference, target_type, id) VALUES ('user_locked',gen_random_uuid(),now(),'r','user',gen_random_uuid());"
# r12: the CO06 authoring SQL (CourseRepositoryImpl, CourseContentRepositoryImpl), every statement as issued.
probe "courses/chapters/lessons: CO06 r12 authoring" ok "INSERT INTO public.courses (id, instructor_id, title, description, prerequisite_description, publication_status, adaptive_enabled, adaptive_settings) VALUES ('00000000-0000-0000-0000-0000000012c1','00000000-0000-0000-0000-0000000000a1','New','D',NULL,'hidden',false,CAST(NULL AS jsonb));
SELECT id FROM public.courses WHERE id = '00000000-0000-0000-0000-0000000012c1' FOR UPDATE;
SELECT id FROM public.courses WHERE id = '00000000-0000-0000-0000-0000000012c1' FOR UPDATE NOWAIT;
UPDATE public.courses SET title = 'T', description = 'D2', prerequisite_description = 'P' WHERE id = '00000000-0000-0000-0000-0000000012c1';
INSERT INTO public.chapters (id, course_id, title, position) SELECT '00000000-0000-0000-0000-0000000012d1', '00000000-0000-0000-0000-0000000012c1', 'A', next_position FROM (SELECT COALESCE(max(position), 0)::bigint + 1 AS next_position FROM public.chapters WHERE course_id = '00000000-0000-0000-0000-0000000012c1') next WHERE next_position <= 2147483647 RETURNING position;
INSERT INTO public.chapters (id, course_id, title, position) SELECT '00000000-0000-0000-0000-0000000012d2', '00000000-0000-0000-0000-0000000012c1', 'B', next_position FROM (SELECT COALESCE(max(position), 0)::bigint + 1 AS next_position FROM public.chapters WHERE course_id = '00000000-0000-0000-0000-0000000012c1') next WHERE next_position <= 2147483647 RETURNING position;
UPDATE public.chapters SET title = 'A2' WHERE id = '00000000-0000-0000-0000-0000000012d1' AND course_id = '00000000-0000-0000-0000-0000000012c1';
SELECT id FROM public.chapters WHERE course_id = '00000000-0000-0000-0000-0000000012c1';
SET CONSTRAINTS public.uq_chapters_course_position DEFERRED;
UPDATE public.chapters SET position = 1 WHERE id = '00000000-0000-0000-0000-0000000012d2' AND course_id = '00000000-0000-0000-0000-0000000012c1';
UPDATE public.chapters SET position = 2 WHERE id = '00000000-0000-0000-0000-0000000012d1' AND course_id = '00000000-0000-0000-0000-0000000012c1';
SET CONSTRAINTS public.uq_chapters_course_position IMMEDIATE;
INSERT INTO public.lessons (id, chapter_id, title, content_markdown, position, publication_status) SELECT '00000000-0000-0000-0000-0000000012e1', '00000000-0000-0000-0000-0000000012d1', 'L1', 'Body', next_position, 'hidden' FROM (SELECT COALESCE(max(position), 0)::bigint + 1 AS next_position FROM public.lessons WHERE chapter_id = '00000000-0000-0000-0000-0000000012d1') next WHERE next_position <= 2147483647 RETURNING position;
INSERT INTO public.lessons (id, chapter_id, title, content_markdown, position, publication_status) SELECT '00000000-0000-0000-0000-0000000012e2', '00000000-0000-0000-0000-0000000012d1', 'L2', NULL, next_position, 'hidden' FROM (SELECT COALESCE(max(position), 0)::bigint + 1 AS next_position FROM public.lessons WHERE chapter_id = '00000000-0000-0000-0000-0000000012d1') next WHERE next_position <= 2147483647 RETURNING position;
UPDATE public.lessons SET title = 'L1b', content_markdown = 'Body 2' WHERE id = '00000000-0000-0000-0000-0000000012e1' AND chapter_id = '00000000-0000-0000-0000-0000000012d1';
SELECT id FROM public.lessons WHERE chapter_id = '00000000-0000-0000-0000-0000000012d1';
SET CONSTRAINTS public.uq_lessons_chapter_position DEFERRED;
UPDATE public.lessons SET position = 1 WHERE id = '00000000-0000-0000-0000-0000000012e2' AND chapter_id = '00000000-0000-0000-0000-0000000012d1';
UPDATE public.lessons SET position = 2 WHERE id = '00000000-0000-0000-0000-0000000012e1' AND chapter_id = '00000000-0000-0000-0000-0000000012d1';
SET CONSTRAINTS public.uq_lessons_chapter_position IMMEDIATE;
UPDATE public.lessons SET publication_status = 'published' WHERE id = '00000000-0000-0000-0000-0000000012e1' AND chapter_id = '00000000-0000-0000-0000-0000000012d1';
UPDATE public.courses SET publication_status = 'published' WHERE id = '00000000-0000-0000-0000-0000000012c1';
DO \$\$ BEGIN IF (SELECT string_agg(l.title || '@' || ch.title || '.' || ch.position || '.' || l.position, ',' ORDER BY ch.position, l.position) FROM public.lessons l JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = '00000000-0000-0000-0000-0000000012c1') IS DISTINCT FROM 'L2@A2.2.1,L1b@A2.2.2' THEN RAISE EXCEPTION 'CO06 reorder failed'; END IF; END \$\$;"
probe "chapters: a duplicate sibling position (deferred unique)" 23505 "INSERT INTO public.chapters VALUES ('00000000-0000-0000-0000-0000000012d3','00000000-0000-0000-0000-0000000000c1','X',1);"
admin <<'SQL'
INSERT INTO public.users VALUES ('00000000-0000-0000-0000-0000000012b1','l1@example.test','x','L1','learner','active'), ('00000000-0000-0000-0000-0000000012b2','l2@example.test','x','L2','learner','active');
INSERT INTO public.assignments VALUES ('00000000-0000-0000-0000-0000000012a2','00000000-0000-0000-0000-0000000000c1',NULL,'Fixture','I',now(),'published');
INSERT INTO public.submissions VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000012a2','00000000-0000-0000-0000-0000000012b1','submissions/a','a.pdf',now(),NULL,NULL,NULL),
                                      (gen_random_uuid(),'00000000-0000-0000-0000-0000000012a2','00000000-0000-0000-0000-0000000012b2','submissions/b','b.zip',now(),90,'ok',now());
SQL
# r12: the AS09 owner SQL (AssignmentJpaRepository, AssignmentRepositoryImpl, SubmissionJpaRepository).
probe "assignments/submissions: AS09 r12 owner authoring and counts" ok "insert into assignments (course_id, deadline_at, instructions, lesson_id, publication_status, title, id) values ('00000000-0000-0000-0000-0000000000c1', '9999-12-31 23:59:59.999999+00', 'I', '00000000-0000-0000-0000-0000000000e1', 'hidden', 'A', '00000000-0000-0000-0000-0000000012a1');
select count(a1_0.id) > 0 from assignments a1_0 where a1_0.id = '00000000-0000-0000-0000-0000000012a1' and a1_0.course_id = '00000000-0000-0000-0000-0000000000c1';
SELECT * FROM public.assignments WHERE id = '00000000-0000-0000-0000-0000000012a1' AND course_id = '00000000-0000-0000-0000-0000000000c1' FOR UPDATE;
update assignments set lesson_id = NULL, title = 'B', instructions = 'I2', deadline_at = now() where id = '00000000-0000-0000-0000-0000000012a1' and course_id = '00000000-0000-0000-0000-0000000000c1';
update assignments set publication_status = 'published' where id = '00000000-0000-0000-0000-0000000012a1' and course_id = '00000000-0000-0000-0000-0000000000c1';
select count(a1_0.id) from assignments a1_0 where a1_0.course_id = '00000000-0000-0000-0000-0000000000c1';
SELECT * FROM public.assignments WHERE course_id = '00000000-0000-0000-0000-0000000000c1' ORDER BY title COLLATE \"C\", id LIMIT 20 OFFSET 0;
select s1_0.assignment_id, count(s1_0.id), count(s1_0.graded_at) from submissions s1_0 where s1_0.assignment_id in ('00000000-0000-0000-0000-0000000012a1', '00000000-0000-0000-0000-0000000012a2') group by s1_0.assignment_id;
DO \$\$ BEGIN IF (SELECT count(s.id) || '/' || count(s.graded_at) FROM public.submissions s WHERE s.assignment_id = '00000000-0000-0000-0000-0000000012a2') IS DISTINCT FROM '2/1' THEN RAISE EXCEPTION 'AS09 submission counts failed'; END IF; END \$\$;"
probe "assignments: a Lesson that does not exist (FK)"          23503 "insert into assignments (course_id, deadline_at, instructions, lesson_id, publication_status, title, id) values ('00000000-0000-0000-0000-0000000000c1', now(), 'I', gen_random_uuid(), 'hidden', 'A', gen_random_uuid());"
echo "== remaining allowed mutations and prohibited operations"
probe "users: change role"                                   ok "UPDATE public.users SET role='admin';"
probe "users: change email"                                  42501 "UPDATE public.users SET email='x@example.test';"
probe "users: change account status"                         ok "UPDATE public.users SET account_status='active';"
probe "users: change display name"                           42501 "UPDATE public.users SET display_name='x';"
probe "password_reset_tokens: rewrite expiry or digest"      42501 "UPDATE public.password_reset_tokens SET expires_at=expires_at;"
probe "password_reset_tokens: row lock (no UPDATE granted)"  42501 "SELECT id FROM public.password_reset_tokens FOR UPDATE;"
probe "password_reset_tokens: TRUNCATE"                      42501 "TRUNCATE public.password_reset_tokens;"
probe "refresh_sessions: extend lifetime or re-own a session" 42501 "UPDATE public.refresh_sessions SET expires_at=expires_at, user_id=user_id;"
probe "refresh_sessions: rewrite the creation time"           42501 "UPDATE public.refresh_sessions SET created_at=created_at;"
probe "refresh_tokens: rewrite digest, expiry or session"     42501 "UPDATE public.refresh_tokens SET token_digest=token_digest, expires_at=expires_at, session_id=session_id;"
probe "refresh_sessions/tokens: TRUNCATE"                     42501 "TRUNCATE public.refresh_tokens, public.refresh_sessions;"
probe "users: delete"                                        42501 "DELETE FROM public.users;"
probe "courses: AD08 settings pair (r19)" ok "UPDATE public.courses SET adaptive_enabled=true, adaptive_settings='{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":3,\"denominator\":4},\"minimumQuestionsPerSkill\":1}'::jsonb;"
probe "courses: delete"                                       42501 "DELETE FROM public.courses;"
probe "courses: change instructor ownership"                 42501 "UPDATE public.courses SET instructor_id=instructor_id;"
probe "courses: re-key a referenced Course (FK NO ACTION)"   23503 "UPDATE public.courses SET id=gen_random_uuid() WHERE id='00000000-0000-0000-0000-0000000000c1';"
probe "chapters: move to another Course or re-key"            42501 "UPDATE public.chapters SET course_id=course_id, id=id;"
probe "lessons: move to another Chapter or re-key"            42501 "UPDATE public.lessons SET chapter_id=chapter_id, id=id;"
probe "chapters/lessons: delete"                              42501 "DELETE FROM public.lessons;"
probe "chapters/lessons/courses: TRUNCATE"                    42501 "TRUNCATE public.lessons, public.chapters, public.courses CASCADE;"
probe "learning_materials: CO06 owner tree and CO03 lesson read (r12)" ok "SELECT m.id, m.lesson_id, m.title, m.material_type, m.publication_status, m.text_content, m.object_key, m.original_filename, m.external_video_url FROM public.learning_materials m JOIN public.lessons l ON l.id = m.lesson_id JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = '00000000-0000-0000-0000-0000000000c1' ORDER BY ch.position ASC, l.position ASC, m.id ASC;"
probe "learning_materials: CO09 payload update (r14)"          ok "UPDATE public.learning_materials SET title=title, object_key=object_key;"
probe "learning_materials: CO09 create (r14)"                 ok "INSERT INTO public.learning_materials SELECT * FROM public.learning_materials WHERE false;"
probe "learning_materials: immutable id/ancestry/type"       42501 "UPDATE public.learning_materials SET id=id, lesson_id=lesson_id, material_type=material_type;"
probe "learning_materials: delete or TRUNCATE"                42501 "DELETE FROM public.learning_materials;"
probe "enrollments: reassign learner/Course"                 42501 "UPDATE public.enrollments SET user_id=user_id;"
probe "enrollments: reassign Course or re-key"                42501 "UPDATE public.enrollments SET course_id=course_id, id=id;"
probe "enrollments: delete history"                          42501 "DELETE FROM public.enrollments;"
probe "lesson_progress: re-key a progress row"               42501 "UPDATE public.lesson_progress SET id=id;"
probe "lesson_progress: re-target a progress row"            42501 "UPDATE public.lesson_progress SET enrollment_id=enrollment_id, lesson_id=lesson_id;"
probe "lesson_progress: delete history"                      42501 "DELETE FROM public.lesson_progress;"
probe "lesson_progress: TRUNCATE"                            42501 "TRUNCATE public.lesson_progress;"
probe "skills: move a skill to another Course"               42501 "UPDATE public.skills SET course_id=course_id;"
probe "skill_prerequisites: rewrite an edge in place"         42501 "UPDATE public.skill_prerequisites SET skill_id=skill_id, prerequisite_skill_id=prerequisite_skill_id;"
probe "lesson_skills: rewrite a mapping in place"             42501 "UPDATE public.lesson_skills SET lesson_id=lesson_id, skill_id=skill_id;"
probe "skills/skill_prerequisites/lesson_skills: TRUNCATE"    42501 "TRUNCATE public.lesson_skills, public.skill_prerequisites, public.skills;"
probe "questions: re-key a question"                         42501 "UPDATE public.questions SET id=id;"
probe "questions: TRUNCATE"                                   42501 "TRUNCATE public.questions;"
probe "quizzes: move a quiz to another Course"               42501 "UPDATE public.quizzes SET course_id=course_id;"
probe "quizzes/quiz_questions: TRUNCATE"                      42501 "TRUNCATE public.quiz_questions, public.quizzes;"
probe "quiz_questions: rewrite membership in place"           42501 "UPDATE public.quiz_questions SET position=position, quiz_id=quiz_id;"
probe "attempts: read owners, timing or scores"               ok "SELECT user_id, started_at, expires_at, score_percentage FROM public.attempts;"
probe "attempts/answers: real capture INSERT and mutable answer writes (AS08)" ok "
INSERT INTO public.attempts (id,user_id,quiz_id,attempt_number,started_at,expires_at)
VALUES ('00000000-0000-0000-0000-0000000015a1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000005b3',2,now(),now()+interval '5 minutes');
INSERT INTO public.attempt_answers (id,attempt_id,question_id,position,selected_options)
VALUES ('00000000-0000-0000-0000-0000000015b1','00000000-0000-0000-0000-0000000015a1','00000000-0000-0000-0000-0000000005b2',1,ARRAY[false,false]);
UPDATE public.attempt_answers SET selected_options=ARRAY[true,false], is_correct=true
WHERE id='00000000-0000-0000-0000-0000000015b1';
DO \$\$ BEGIN IF (SELECT count(*) FROM public.attempt_answers WHERE id='00000000-0000-0000-0000-0000000015b1'
  AND selected_options=ARRAY[true,false] AND is_correct=true) <> 1 THEN RAISE EXCEPTION 'AS08 mutable answer write missing'; END IF; END \$\$;"
probe "attempt_answers: read captured selections"             ok "SELECT selected_options, is_correct FROM public.attempt_answers;"
# The controlled active fixture must be updated, not just a zero-row privilege probe.
# V004 requires submitted_at and score_percentage to become non-null together.
probe "attempts: write both terminal columns on the active fixture (AS08)" ok "
UPDATE public.attempts SET submitted_at=expires_at, score_percentage=100
WHERE id='00000000-0000-0000-0000-0000000006b1';
DO \$\$ BEGIN IF (SELECT count(*) FROM public.attempts WHERE id='00000000-0000-0000-0000-0000000006b1'
  AND submitted_at=expires_at AND score_percentage=100) <> 1 THEN RAISE EXCEPTION 'AS08 terminal write missing'; END IF; END \$\$;"
probe "attempts: terminal probe rolled back its fixture (AS08)" ok "
DO \$\$ BEGIN IF (SELECT count(*) FROM public.attempts WHERE id='00000000-0000-0000-0000-0000000006b1'
  AND submitted_at IS NULL AND score_percentage IS NULL) <> 1
  OR EXISTS (SELECT 1 FROM public.attempts WHERE id='00000000-0000-0000-0000-0000000015a1')
  OR EXISTS (SELECT 1 FROM public.attempt_answers WHERE id='00000000-0000-0000-0000-0000000015b1')
THEN RAISE EXCEPTION 'AS08 probe escaped rollback'; END IF; END \$\$;"
probe "attempts: delete"                                    42501 "DELETE FROM public.attempts;"
probe "attempts: immutable identity and timer"                42501 "UPDATE public.attempts SET user_id=user_id, quiz_id=quiz_id, attempt_number=attempt_number, started_at=started_at, expires_at=expires_at;"
probe "attempt_answers: immutable capture"                   42501 "UPDATE public.attempt_answers SET attempt_id=attempt_id, question_id=question_id, position=position;"
probe "attempt_answers: delete"                              42501 "DELETE FROM public.attempt_answers;"
probe "submissions: grade (r16)"                             ok "UPDATE public.submissions SET grade_percentage=100, feedback='ok', graded_at=clock_timestamp();"
probe "submissions: read files, learners or feedback (r16)"   ok "SELECT object_key, user_id, feedback FROM public.submissions;"
probe "submissions: create (r16)"                            ok "INSERT INTO public.submissions SELECT * FROM public.submissions WHERE false;"
probe "assignments: move to another Course or re-key"         42501 "UPDATE public.assignments SET course_id=course_id, id=id;"
probe "submissions: immutable IDs"                           42501 "UPDATE public.submissions SET id=id, assignment_id=assignment_id, user_id=user_id;"
probe "submissions: delete denied"                           42501 "DELETE FROM public.submissions;"
probe "assignments/submissions: delete"                       42501 "DELETE FROM public.assignments;"
probe "assignments/submissions: TRUNCATE"                     42501 "TRUNCATE public.submissions, public.assignments;"
probe "learner_skill_masteries: re-key or re-target a row"     42501 "UPDATE public.learner_skill_masteries SET id=id, user_id=user_id, skill_id=skill_id;"
probe "learner_skill_masteries: read row identifiers"          42501 "SELECT id FROM public.learner_skill_masteries;"
probe "learner_skill_masteries: delete"                        42501 "DELETE FROM public.learner_skill_masteries;"
probe "path_recommendations: read current guidance (r18)"    ok "SELECT 1 FROM public.path_recommendations;"
probe "path_recommendations: rewrite history"                 42501 "UPDATE public.path_recommendations SET reason=reason, recommended_at=recommended_at;"
probe "path_recommendations: erase history"                   42501 "DELETE FROM public.path_recommendations;"
probe "learner_skill_masteries/path_recommendations: TRUNCATE" 42501 "TRUNCATE public.path_recommendations, public.learner_skill_masteries;"
# IN06 r17: actual rows and persisted effects, all rolled back by probe().
probe "Interaction: parent SHARE, content-first lock and targeted terminal writes" ok "
INSERT INTO public.discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden)
VALUES ('00000000-0000-0000-0000-0000000017a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1',NULL,'Question',clock_timestamp(),false);
SELECT id FROM public.discussion_posts WHERE id='00000000-0000-0000-0000-0000000017a1' FOR SHARE;
INSERT INTO public.content_reports(id,reporter_id,discussion_post_id,lesson_id,reason,status,created_at,resolved_at)
VALUES ('00000000-0000-0000-0000-0000000017b1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000017a1',NULL,'Reason','open',clock_timestamp(),NULL);
SELECT id FROM public.discussion_posts WHERE id='00000000-0000-0000-0000-0000000017a1' FOR UPDATE;
SELECT id FROM public.content_reports WHERE discussion_post_id='00000000-0000-0000-0000-0000000017a1' AND status='open' ORDER BY id FOR UPDATE;
UPDATE public.discussion_posts SET is_hidden=true WHERE id='00000000-0000-0000-0000-0000000017a1';
UPDATE public.content_reports SET status='resolved',resolved_at=clock_timestamp() WHERE id='00000000-0000-0000-0000-0000000017b1';
DO \$\$ BEGIN
IF NOT (SELECT is_hidden FROM public.discussion_posts WHERE id='00000000-0000-0000-0000-0000000017a1') OR
NOT EXISTS (SELECT 1 FROM public.content_reports WHERE id='00000000-0000-0000-0000-0000000017b1' AND status='resolved' AND resolved_at IS NOT NULL)
THEN RAISE EXCEPTION 'Interaction write missing'; END IF;
END \$\$;"
[[ "$(psql_admin <<<"SELECT count(*) FROM public.discussion_posts WHERE id='00000000-0000-0000-0000-0000000017a1';")" == 0 ]]
for column in id lesson_id author_id parent_post_id content created_at; do
  probe "discussion_posts: immutable $column" 42501 "UPDATE public.discussion_posts SET $column=$column WHERE false;"
done
for column in id reporter_id discussion_post_id lesson_id reason created_at; do
  probe "content_reports: immutable $column" 42501 "UPDATE public.content_reports SET $column=$column WHERE false;"
done
for relation in discussion_posts content_reports; do
  probe "$relation: erase" 42501 "DELETE FROM public.$relation WHERE false;"
  probe "$relation: TRUNCATE" 42501 "TRUNCATE public.$relation;"
done
probe "notifications: re-key"                                42501 "UPDATE public.notifications SET id=id WHERE false;"
probe "notifications: change recipient"                      42501 "UPDATE public.notifications SET user_id=user_id WHERE false;"
probe "notifications: rewrite message"                       42501 "UPDATE public.notifications SET message=message WHERE false;"
probe "notifications: rewrite creation time"                 42501 "UPDATE public.notifications SET created_at=created_at WHERE false;"
probe "notifications: erase"                                 42501 "DELETE FROM public.notifications WHERE false;"
probe "notifications: TRUNCATE"                              42501 "TRUNCATE public.notifications;"
probe "audit_logs: rewrite (r10 grants SELECT, INSERT only)"  42501 "UPDATE public.audit_logs SET action=action, occurred_at=occurred_at;"
probe "audit_logs: erase"                                    42501 "DELETE FROM public.audit_logs;"
probe "audit_logs: TRUNCATE"                                 42501 "TRUNCATE public.audit_logs;"
probe "flyway_schema_history: read"                          42501 "SELECT 1 FROM public.flyway_schema_history;"
probe "any table: TRUNCATE"                                  42501 "TRUNCATE public.enrollments;"
probe "DDL in public"                                        42501 "CREATE TABLE public.x (id int);"

echo "== repeated provisioning is idempotent"
before="$(acl_snapshot)"
provision_db_roles >/dev/null; harden_after_migration; verify_role_separation >/dev/null
[[ "$(acl_snapshot)" == "$before" ]] || { echo "ACL changed on repeated provisioning" >&2; exit 1; }
echo "  ACLs identical after a second provision + harden + verify"

echo "== drift and escalation fail closed"
admin <<<"GRANT UPDATE, DELETE ON public.users TO $APP; GRANT UPDATE (instructor_id) ON public.courses TO $APP; GRANT SELECT ON public.submissions TO $APP;"
expect_failure "owner-granted excess before reconciliation" "table privilege UPDATE on public.users: expected false" verify_runtime_privileges complete
drift="$(harden_after_migration)"
[[ "$drift" == *"excess: column privilege UPDATE on public.courses.instructor_id: expected false"* && "$drift" == *"excess: table privilege DELETE on public.users: expected false"* ]] \
  || { echo "drift was not reported: $drift" >&2; exit 1; }
verify_runtime_privileges complete >/dev/null
echo "  owner-granted excess (table and column level) reported, revoked and re-verified"
# PUBLIC must not inherit any write permission, including r15/r16 columns.
admin <<<"GRANT DELETE ON public.submissions TO PUBLIC;"
harden_after_migration >/dev/null
expect_failure "DELETE on submissions through PUBLIC" "table privilege DELETE on public.submissions: expected false" verify_runtime_privileges complete
admin <<<"REVOKE DELETE ON public.submissions FROM PUBLIC;"
admin <<<"CREATE ROLE cm_grantor NOLOGIN; GRANT UPDATE ON public.users TO cm_grantor WITH GRANT OPTION; SET ROLE cm_grantor; GRANT UPDATE ON public.users TO $APP; RESET ROLE;"
harden_after_migration >/dev/null
expect_failure "UPDATE users from another grantor survives reset" "table privilege UPDATE on public.users: expected false" verify_runtime_privileges complete
admin <<<"REVOKE UPDATE ON public.users FROM cm_grantor CASCADE; DROP ROLE cm_grantor;"
admin <<<"CREATE ROLE cm_group NOLOGIN; GRANT SELECT ON public.audit_logs TO cm_group; GRANT cm_group TO $APP;"
expect_failure "inherited role membership (hardening)" "hardening failed" harden_after_migration
expect_failure "inherited role membership (verification)" "role elevation detected" verify_role_separation
admin <<<"REVOKE cm_group FROM $APP; GRANT cm_group TO $APP WITH INHERIT FALSE;"
expect_failure "NOINHERIT membership (SET ROLE path)" "role elevation detected" verify_role_separation
admin <<<"REVOKE cm_group FROM $APP; REVOKE ALL ON public.audit_logs FROM cm_group; DROP ROLE cm_group;"
admin <<<"CREATE ROLE cm_other NOLOGIN; GRANT SELECT ON public.users TO $APP WITH GRANT OPTION;"
as_app >/dev/null <<<"GRANT SELECT ON public.users TO cm_other;"
expect_failure "runtime passed a grant on (no CASCADE)" "hardening failed" harden_after_migration
admin <<<"REVOKE SELECT ON public.users FROM $APP CASCADE; DROP ROLE cm_other;"
harden_after_migration >/dev/null
as_mig >/dev/null <<<"CREATE TABLE public.future_table (id uuid PRIMARY KEY);"
harden_after_migration >/dev/null
expect_failure "unreviewed table from a future migration" "unexpected relation public.future_table" verify_runtime_privileges complete
[[ "$(psql_admin <<<"SELECT has_any_column_privilege('$APP','public.future_table','SELECT,INSERT,UPDATE,REFERENCES') OR has_table_privilege('$APP','public.future_table','DELETE,TRUNCATE,TRIGGER');")" == f ]] \
  || { echo "future table received runtime privileges" >&2; exit 1; }
echo "  the unreviewed table received no runtime privilege"
as_mig >/dev/null <<<'DROP TABLE public.future_table; CREATE TABLE public."QuotedTable" (id integer);'
expect_failure "unreviewed quoted identifier" "unexpected relation public.QuotedTable" verify_runtime_privileges complete
as_mig >/dev/null <<<'DROP TABLE public."QuotedTable"; CREATE SEQUENCE public.unreviewed_seq;'
expect_failure "unreviewed sequence" "unexpected relation public.unreviewed_seq" verify_runtime_privileges complete
as_mig >/dev/null <<<"DROP SEQUENCE public.unreviewed_seq; CREATE VIEW public.user_view AS SELECT id FROM public.users;"
expect_failure "unreviewed view" "unexpected relation public.user_view" verify_runtime_privileges complete
as_mig >/dev/null <<<"DROP VIEW public.user_view; CREATE FUNCTION public.f() RETURNS int LANGUAGE sql SECURITY DEFINER AS 'SELECT 1';"
expect_failure "SECURITY DEFINER routine in public" "unexpected routine public.f()" verify_runtime_privileges complete
as_mig >/dev/null <<<"DROP FUNCTION public.f(); ALTER TABLE public.users ADD COLUMN mfa_secret text;"
expect_failure "column added to a table-level grant" "columns differ from the reviewed matrix on public.users" verify_runtime_privileges complete
as_mig >/dev/null <<<"ALTER TABLE public.users DROP COLUMN mfa_secret; DROP TABLE public.audit_logs;"
expect_failure "reviewed table missing after migration" "missing reviewed table public.audit_logs" verify_runtime_privileges complete
as_mig >/dev/null <<<"CREATE VIEW public.audit_logs AS SELECT id AS actor_id FROM public.users;"
expect_failure "reviewed name replaced by a view" "unexpected relation kind for public.audit_logs" verify_runtime_privileges complete
as_mig >/dev/null <<<"DROP VIEW public.audit_logs;"
sed -n '/CREATE TABLE public.audit_logs/,$p' "$MIGRATIONS"/V006__*.sql | as_mig >/dev/null
admin <<<"ALTER DEFAULT PRIVILEGES FOR ROLE $MIG GRANT SELECT ON TABLES TO $APP;"
expect_failure "default privileges for future tables" "default privileges grant future tables to the runtime role" verify_runtime_privileges complete
admin <<<"ALTER DEFAULT PRIVILEGES FOR ROLE $MIG REVOKE SELECT ON TABLES FROM $APP;"
admin <<<"GRANT MAINTAIN ON public.users TO PUBLIC;"
expect_failure "MAINTAIN through PUBLIC" "table privilege MAINTAIN on public.users: expected false" verify_runtime_privileges complete
admin <<<"REVOKE MAINTAIN ON public.users FROM PUBLIC;"
admin <<<"ALTER TABLE public.users OWNER TO cm_bootstrap;"
expect_failure "table owned outside the migrator" "hardening failed" harden_after_migration
admin <<<"ALTER TABLE public.users OWNER TO $MIG;"
harden_after_migration; verify_role_separation >/dev/null
[[ "$(acl_snapshot)" == "$before" ]] || { echo "ACL differs from the approved state after restoration" >&2; exit 1; }
psql_admin <<'SQL'
CREATE ROLE cm_escalated NOLOGIN CREATEDB;
GRANT cm_escalated TO cm_runtime;
SQL
if role_policy_sql | psql_admin >/dev/null 2>&1; then
  echo 'Role policy accepted indirect CREATEDB membership.' >&2; exit 1
fi
psql_admin <<'SQL'
REVOKE cm_escalated FROM cm_runtime;
DROP ROLE cm_escalated;
ALTER ROLE cm_migrator CREATEDB;
SQL
if role_policy_sql | psql_admin >/dev/null 2>&1; then
  echo 'Role policy accepted a migrator with CREATEDB.' >&2; exit 1
fi
psql_admin <<'SQL'
ALTER ROLE cm_migrator NOCREATEDB;
CREATE TABLE public.owner_probe (id integer);
ALTER TABLE public.owner_probe OWNER TO cm_runtime;
SQL
if role_policy_sql | psql_admin >/dev/null 2>&1; then
  echo 'Role policy accepted an application-owned table.' >&2; exit 1
fi
if application_grants_sql | psql_admin >/dev/null 2>&1; then
  echo 'Grant policy accepted an unexpected table owner.' >&2; exit 1
fi
psql_admin <<'SQL'
ALTER TABLE public.owner_probe OWNER TO cm_migrator;
DROP TABLE public.owner_probe;
SQL
echo 'MATRIX_TESTS_PASS: exact grants, denials, idempotency, drift, escalation and ownership.'
BASH
PGTEST_CONTAINER="$container" MIGRATIONS=backend/src/main/resources/db/migration \
  bash "$work/exercise-db.sh" "$script" "$work/env/.env"

# CT17-P6 r4 upgrade path on a fresh cluster: an existing V008 database with the r3
# grants of the previous release -> exact-predecessor provisioning -> V009-V012 restarts -> V013 hardening.
cat > "$work/exercise-upgrade.sh" <<'BASH'
set -Eeuo pipefail
source "$1"
ENV_FILE="$2"
pgcompose() {
  [[ "$1" == exec ]] || return 97; shift
  [[ "$1" == -T ]] && shift
  [[ "$1" == postgres ]] && shift
  docker exec -i "$PGTEST_CONTAINER" "$@"
}
COMPOSE=(pgcompose)
APP="$(env_get DB_USER)"; APP_PW="$(env_get DB_PASSWORD)"
MIG="$(env_get SPRING_FLYWAY_USER)"; MIG_PW="$(env_get SPRING_FLYWAY_PASSWORD)"
as_app() { psql_as "$APP" "$APP_PW"; }
as_mig() { psql_as "$MIG" "$MIG_PW"; }
sqlstate() { grep -Eo 'ERROR:  [0-9A-Z]{5}' | head -1 | awk '{print $2}'; }
probe() {  # label expected(ok|SQLSTATE) SQL: runs as runtime inside a rolled-back transaction
  local out rc=0 got=ok
  out="$(printf 'BEGIN;\n%s\nROLLBACK;\n' "$3" | as_app 2>&1)" || rc=$?
  [[ $rc -eq 0 ]] || got="$(printf '%s' "$out" | sqlstate)"
  [[ "$got" == "$2" ]] || { echo "PROBE FAILED: $1 (expected $2, got ${got:-error})" >&2; exit 1; }
  printf '  probe ok: %-62s %s\n' "$1" "$got"
}
expect_failure() {  # label substring command...: the command must fail and mention substring
  local label="$1" want="$2" out; shift 2
  if out="$( ("$@") 2>&1 )"; then echo "NOT REJECTED: $label" >&2; exit 1; fi
  [[ "$out" == *"$want"* ]] || { echo "WRONG REJECTION: $label"; printf '%s\n' "$out" | tail -5; exit 1; } >&2
  printf '  rejected: %-60s [%s]\n' "$label" "$want"
}
admin() { psql_admin >/dev/null; }
acl_snapshot() { psql_admin <<<"SELECT string_agg(c.relname || '=' || coalesce(c.relacl::text,'') || coalesce((SELECT string_agg(a.attname || ':' || a.attacl::text, ';' ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attacl IS NOT NULL),''), ' ' ORDER BY c.relname) FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r';"; }
migrate_to() {  # apply pending V*.sql up to version $1 as the migrator, recorded the way Flyway records them ('009')
  local max="$1" f v rank
  for f in "$MIGRATIONS"/V*.sql; do
    v="${f##*/V}"; v="${v%%__*}"
    (( 10#$v <= max )) || continue
    [[ "$(psql_admin <<<"SELECT count(*) FROM public.flyway_schema_history WHERE version='$v';")" == 0 ]] || continue
    rank="$(psql_admin <<<'SELECT coalesce(max(installed_rank), 0) + 1 FROM public.flyway_schema_history;')"
    { printf 'BEGIN;\n'; cat "$f"; printf "INSERT INTO public.flyway_schema_history VALUES (%d,'%s','m','SQL','%s',0,current_user,now(),1,true);\nCOMMIT;\n" "$rank" "$v" "${f##*/}"; } | as_mig >/dev/null
  done
}
r3_on_v008() {  # the previous release's r3 runtime grants on V008: this release's minus the r4-only rows
  application_grants_sql present | psql_admin >/dev/null
  admin <<SQL
REVOKE UPDATE (resume_lesson_id) ON public.enrollments FROM "$APP";
REVOKE ALL ON public.lesson_progress FROM "$APP";
SQL
}

echo "== fresh provisioning and V001-V008, as the previous release left it (r3 grants)"
provision_db_roles >/dev/null
as_mig >/dev/null <<'SQL'
CREATE TABLE public.flyway_schema_history (installed_rank integer PRIMARY KEY, version varchar(50),
  description varchar(200) NOT NULL, type varchar(20) NOT NULL, script varchar(1000) NOT NULL,
  checksum integer, installed_by varchar(100) NOT NULL, installed_on timestamp NOT NULL DEFAULT now(),
  execution_time integer NOT NULL, success boolean NOT NULL);
SQL
migrate_to 8
[[ "$(psql_admin <<<"SELECT count(*) FROM pg_attribute WHERE attrelid='public.enrollments'::regclass AND attname='last_visited_at';")" == 0 ]]
r3_on_v008
probe "r3: enrollments resume pointer is not yet writable"     42501 "UPDATE public.enrollments SET resume_lesson_id=NULL WHERE false;"
probe "r3: lesson_progress is not yet readable"                42501 "SELECT 1 FROM public.lesson_progress;"
echo "  V008_BASELINE_PASS"
# The original defect: granting the whole r4 matrix before V009 runs.
out="$( { printf 'BEGIN;\n'; application_grants_sql complete; printf 'ROLLBACK;\n'; } | psql_admin 2>&1 )" && { echo "Whole-matrix grant succeeded on V008" >&2; exit 1; }
[[ "$out" == *'column "last_visited_at" of relation "enrollments" does not exist'* ]] || { echo "Unexpected V008 grant failure: $out" >&2; exit 1; }
echo "  rejected: whole r4 matrix on V008 (the pre-fix provisioning path)   [last_visited_at does not exist]"

echo "== pre-migration provisioning on the exact V008 predecessor"
provision_db_roles >/dev/null
verify_runtime_privileges present >/dev/null
probe "r4 before V009: Enrollment lock and resume pointer"      ok "SELECT id FROM public.enrollments WHERE false FOR UPDATE; UPDATE public.enrollments SET resume_lesson_id=NULL WHERE false;"
probe "r4 before V009: progress read, insert and completion"    ok "SELECT 1 FROM public.lesson_progress; INSERT INTO public.lesson_progress SELECT * FROM public.lesson_progress WHERE false; UPDATE public.lesson_progress SET completed=true WHERE false;"
probe "r11 before V009: mastery-skip column exists in V002"    ok "UPDATE public.lesson_progress SET mastery_skipped=true WHERE false;"
expect_failure "complete verification before V009" "columns differ from the reviewed matrix on public.enrollments" verify_runtime_privileges complete
before="$(acl_snapshot)"
provision_db_roles >/dev/null
[[ "$(acl_snapshot)" == "$before" ]] || { echo "ACL changed on repeated V008 provisioning" >&2; exit 1; }
echo "  repeated pre-migration provisioning leaves identical ACLs"

echo "== anything other than the exact V008 predecessor fails closed"
admin <<<"UPDATE public.flyway_schema_history SET version='9' WHERE version='008';"
expect_failure "history out of sequence (no 008)" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"UPDATE public.flyway_schema_history SET version='008' WHERE version='9';"
admin <<<"INSERT INTO public.flyway_schema_history VALUES (99,'009','m','SQL','V009__x.sql',0,'x',now(),1,false);"
expect_failure "failed V009 attempt in history" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"UPDATE public.flyway_schema_history SET success=true WHERE installed_rank=99;"
expect_failure "history claims V009 without its column" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"DELETE FROM public.flyway_schema_history WHERE installed_rank=99;"
admin <<<"DELETE FROM public.flyway_schema_history WHERE version='007';"
expect_failure "history with a missing earlier migration" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"INSERT INTO public.flyway_schema_history VALUES (7,'007','m','SQL','V007__x.sql',0,'x',now(),1,true);"
admin <<<"INSERT INTO public.flyway_schema_history VALUES (98,NULL,'r','SQL','R__x.sql',0,'x',now(),1,true);"
expect_failure "unexpected repeatable migration in history" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"DELETE FROM public.flyway_schema_history WHERE installed_rank=98;"
admin <<<"ALTER TABLE public.flyway_schema_history RENAME TO flyway_history_moved;"
expect_failure "column absent without Flyway history" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"ALTER TABLE public.flyway_history_moved RENAME TO flyway_schema_history;"
as_mig <<<"ALTER TABLE public.enrollments ADD COLUMN unexpected_column integer;"
expect_failure "unreviewed column on the predecessor" "columns differ from the reviewed matrix on public.enrollments" provision_db_roles
as_mig <<<"ALTER TABLE public.enrollments DROP COLUMN unexpected_column;"
admin <<<"GRANT DELETE ON public.submissions TO PUBLIC;"
expect_failure "excess privilege through PUBLIC on the predecessor" "table privilege DELETE on public.submissions: expected false" provision_db_roles
admin <<<"REVOKE DELETE ON public.submissions FROM PUBLIC;"
admin <<<"GRANT UPDATE (last_visited_at) ON public.enrollments TO \"$APP\";" 2>/dev/null \
  && { echo "Granted a privilege on a column that does not exist" >&2; exit 1; }
provision_db_roles >/dev/null
[[ "$(acl_snapshot)" == "$before" ]] || { echo "ACL changed after the drift cases" >&2; exit 1; }
echo "  exact predecessor restored; provisioning passes again with identical ACLs"

echo "== Flyway V009, then predecessor provisioning and visit grants"
migrate_to 9
expect_failure "complete verification before hardening" "column privilege UPDATE on public.enrollments.last_visited_at: expected true" verify_runtime_privileges complete
provision_db_roles >/dev/null
verify_runtime_privileges present >/dev/null
probe "r4 after V009: visit writes pointer and server time"     ok "UPDATE public.enrollments SET resume_lesson_id=NULL, last_visited_at=clock_timestamp() WHERE false;"
probe "r4 after V009: re-owning an Enrollment stays denied"     42501 "UPDATE public.enrollments SET user_id=user_id WHERE false;"

echo "== V009 defers exactly the destination and typed-activity columns and stays idempotent"
[[ "$(runtime_deferred_columns present)" == "ARRAY['notifications:destination_kind','notifications:destination_course_id','notifications:destination_resource_id','notifications:destination_quiz_id','notifications:notification_type']::text[]" ]]
expect_failure "complete verification on V009" "columns differ from the reviewed matrix on public.notifications" verify_runtime_privileges complete
before="$(acl_snapshot)"
provision_db_roles >/dev/null; verify_runtime_privileges present >/dev/null
[[ "$(acl_snapshot)" == "$before" ]] || { echo "ACL changed on repeated V009 provisioning" >&2; exit 1; }
as_mig <<<"ALTER TABLE public.enrollments RENAME COLUMN last_visited_at TO last_visited_at_drift;"
expect_failure "V009 recorded but its visit column absent" "PostgreSQL role provisioning failed" provision_db_roles
as_mig <<<"ALTER TABLE public.enrollments RENAME COLUMN last_visited_at_drift TO last_visited_at;"
provision_db_roles >/dev/null
echo "== V010-only restart defers exactly Quiz context and typed activity"
migrate_to 10
[[ "$(runtime_deferred_columns present)" == "ARRAY['notifications:destination_quiz_id','notifications:notification_type']::text[]" ]]
provision_db_roles >/dev/null; verify_runtime_privileges present >/dev/null
as_mig <<<"ALTER TABLE public.notifications RENAME COLUMN destination_kind TO destination_kind_drift;"
expect_failure "V010 recorded but its destination column absent" "columns differ from the reviewed matrix on public.notifications" provision_db_roles
as_mig <<<"ALTER TABLE public.notifications RENAME COLUMN destination_kind_drift TO destination_kind;"
provision_db_roles >/dev/null
echo "== V011 and V012 defer typed activity; V013 defers Auth email tables until V014"
migrate_to 11
[[ "$(runtime_deferred_columns present)" == "ARRAY['notifications:notification_type']::text[]" ]]
provision_db_roles >/dev/null
migrate_to 12
[[ "$(runtime_deferred_columns present)" == "ARRAY['notifications:notification_type']::text[]" ]]
provision_db_roles >/dev/null; verify_runtime_privileges present >/dev/null
expect_failure "complete verification on V012" "columns differ from the reviewed matrix on public.notifications" verify_runtime_privileges complete
migrate_to 13
[[ "$(runtime_deferred_columns present)" == "ARRAY[]::text[]" ]]
provision_db_roles >/dev/null; verify_runtime_privileges present >/dev/null
expect_failure "complete verification on V013" "missing reviewed table public.auth_email_budgets" verify_runtime_privileges complete
migrate_to 14
harden_after_migration
verify_role_separation >/dev/null; verify_runtime_privileges complete >/dev/null
before="$(acl_snapshot)"
provision_db_roles >/dev/null; harden_after_migration; verify_role_separation >/dev/null
[[ "$(acl_snapshot)" == "$before" ]] || { echo "ACL changed on repeated V014 provisioning" >&2; exit 1; }
as_mig <<<"ALTER TABLE public.notifications DROP COLUMN destination_quiz_id;"
expect_failure "V013 recorded but Quiz context column dropped" "columns differ from the reviewed matrix on public.notifications" provision_db_roles
echo 'UPGRADE_TESTS_PASS: V008 -> V009 -> V010/V011/V012/V013 restarts -> V014; exact grants and drift fail closed.'
BASH
start_postgres
PGTEST_CONTAINER="$container" MIGRATIONS=backend/src/main/resources/db/migration \
  bash "$work/exercise-upgrade.sh" "$script" "$work/env/.env"

# CT17-P6 r9 (ADR017) multi-version upgrade: the deployed preview holds V001-V006, so the
# current schema reaches V014 in one update. Exact successful predecessor prefixes defer
# only their missing V009/V010/V011/V013 columns; gaps, failures and empty histories fail closed.
sed -n '/^set -Eeuo pipefail$/,/^r3_on_v008() {/p' "$work/exercise-upgrade.sh" | sed '$d' > "$work/exercise-multiversion.sh"
cat >> "$work/exercise-multiversion.sh" <<'BASH'
echo "== fresh provisioning and V001-V006, as the deployed preview holds it"
provision_db_roles >/dev/null
as_mig >/dev/null <<'SQL'
CREATE TABLE public.flyway_schema_history (installed_rank integer PRIMARY KEY, version varchar(50),
  description varchar(200) NOT NULL, type varchar(20) NOT NULL, script varchar(1000) NOT NULL,
  checksum integer, installed_by varchar(100) NOT NULL, installed_on timestamp NOT NULL DEFAULT now(),
  execution_time integer NOT NULL, success boolean NOT NULL);
SQL
migrate_to 6
[[ "$(runtime_deferred_columns present)" == "ARRAY['enrollments:last_visited_at','notifications:destination_kind','notifications:destination_course_id','notifications:destination_resource_id','notifications:destination_quiz_id','notifications:notification_type']::text[]" ]]
admin <<<"CREATE SCHEMA cm_test_backup; CREATE TABLE cm_test_backup.history AS SELECT * FROM public.flyway_schema_history; DELETE FROM public.flyway_schema_history;"
expect_failure "column absent with an empty Flyway history" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"SET client_min_messages = warning; INSERT INTO public.flyway_schema_history SELECT * FROM cm_test_backup.history; DROP SCHEMA cm_test_backup CASCADE;"
provision_db_roles >/dev/null
verify_runtime_privileges present >/dev/null
probe "r9 on V006: Enrollment resume pointer before V007-V009"   ok "SELECT id FROM public.enrollments WHERE false FOR UPDATE; UPDATE public.enrollments SET resume_lesson_id=NULL WHERE false;"
probe "r11 on V006: mastery-skip column exists in V002"         ok "UPDATE public.lesson_progress SET mastery_skipped=true WHERE false;"
expect_failure "complete verification on V006" "missing reviewed table public.password_reset_tokens" verify_runtime_privileges complete
admin <<<"DELETE FROM public.flyway_schema_history WHERE version='004';"
expect_failure "V006 history with a gap (no 004)" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"INSERT INTO public.flyway_schema_history VALUES (4,'004','m','SQL','V004__x.sql',0,'x',now(),1,true);"
admin <<<"UPDATE public.flyway_schema_history SET success=false WHERE version='006';"
expect_failure "V006 history with a failed migration" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"UPDATE public.flyway_schema_history SET success=true WHERE version='006';"
admin <<<"INSERT INTO public.flyway_schema_history VALUES (99,'006','m','SQL','V006__duplicate.sql',0,'x',now(),1,true);"
expect_failure "V006 history with a duplicate version" "PostgreSQL role provisioning failed" provision_db_roles
admin <<<"DELETE FROM public.flyway_schema_history WHERE installed_rank=99;"
provision_db_roles >/dev/null
echo "== Flyway V007-V014 in one update, then hardening and complete verification"
migrate_to 14
harden_after_migration
verify_role_separation >/dev/null
verify_runtime_privileges complete >/dev/null
[[ "$(runtime_deferred_columns present)" == "ARRAY[]::text[]" ]]
probe "r9 after V009: visit writes pointer and server time"      ok "UPDATE public.enrollments SET resume_lesson_id=NULL, last_visited_at=clock_timestamp() WHERE false;"
echo 'MULTIVERSION_TESTS_PASS: V006 -> pre-migration provisioning -> V007-V014 -> exact matrix; drift fails closed.'
BASH
start_postgres
PGTEST_CONTAINER="$container" MIGRATIONS=backend/src/main/resources/db/migration \
  bash "$work/exercise-multiversion.sh" "$script" "$work/env/.env"

cat > "$work/exercise-containment.sh" <<'BASH'
set -Eeuo pipefail
source "$1"
WAIT_TIMEOUT=10
INITIALIZER_QUALIFICATION=synthetic-test
RELEASE_COMPLETE=no
stop_count=0
test_compose() {
  case "$1" in
    stop)
      stop_count=$((stop_count + 1))
      printf '%s\n' "$*" >> "$CONTAINMENT_MARKER"
      [[ "$stop_count" -ne 2 || "${TEST_STOP_FAIL:-no}" != yes ]]
      ;;
    up) return 0 ;;
    ps) printf 'synthetic-minio-init\n' ;;
    *) return 97 ;;
  esac
}
docker() { [[ "$1" == wait ]] || return 97; printf '23\n'; }
timeout() { shift; "$@"; }
assert_release_configuration() { :; }
verify_images() { :; }
verify_container_images() { :; }
provision_db_roles() { :; }
COMPOSE=(test_compose)
trap contain_failure EXIT
quiesce_application
run_provision
BASH
run_containment_case() {
  local mode="$1" marker="$work/$1.stop-log" output
  if output="$(CONTAINMENT_MARKER="$marker" TEST_STOP_FAIL="$mode" bash \
      "$work/exercise-containment.sh" "$script" 2>&1)"; then
    echo "Expected synthetic provisioning failure for stop mode $mode." >&2
    exit 1
  fi
  [[ "$output" == *"minio-init exited with code 23"* ]]
  [[ "$(wc -l < "$marker" | tr -d ' ')" == 2 ]]
  if [[ "$mode" == yes ]]; then
    [[ "$output" == *"ingress containment is NOT verified"* ]]
    echo 'CONTAINMENT_TEST_PASS: failed stop is reported as unverified.'
  else
    [[ "$output" == *"Containing application services"* ]]
    echo 'CONTAINMENT_TEST_PASS: provisioning failure stops application services.'
  fi
}
run_containment_case no
run_containment_case yes
