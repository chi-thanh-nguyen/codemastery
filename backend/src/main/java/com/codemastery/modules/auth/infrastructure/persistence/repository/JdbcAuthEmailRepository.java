package com.codemastery.modules.auth.infrastructure.persistence.repository;

import com.codemastery.modules.auth.domain.repository.AuthEmailRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

@Repository
public class JdbcAuthEmailRepository implements AuthEmailRepository {
    private final JdbcTemplate jdbc;
    public JdbcAuthEmailRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override public void lockEmail(String email) {
        // Hash collisions only serialize unrelated addresses; no authorization relies on this hash.
        jdbc.queryForList("SELECT pg_advisory_xact_lock(1129136470, hashtext(?))", email);
    }
    @Override public Optional<Challenge> challenge(byte[] handle) {
        return jdbc.query("SELECT * FROM public.registration_challenges WHERE handle_digest = ?",
                (r, n) -> new Challenge(r.getBytes("handle_digest"), r.getString("email"), r.getBytes("code_digest"),
                        r.getTimestamp("created_at").toInstant(), r.getTimestamp("issued_at").toInstant(),
                        r.getTimestamp("expires_at").toInstant(), r.getTimestamp("deadline_at").toInstant(),
                        r.getInt("sends"), r.getInt("failures")), handle).stream().findFirst();
    }
    @Override public int activeChallenges(String email, Instant now) {
        return jdbc.queryForObject("SELECT count(*) FROM public.registration_challenges WHERE email = ? AND deadline_at > ?",
                Integer.class, email, Timestamp.from(now));
    }
    @Override public void insert(Challenge c) {
        jdbc.update("INSERT INTO public.registration_challenges VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                c.handle(), c.email(), c.code(), Timestamp.from(c.created()), Timestamp.from(c.issued()),
                Timestamp.from(c.expires()), Timestamp.from(c.deadline()), c.sends(), c.failures());
    }
    @Override public void reissue(byte[] handle, byte[] code, Instant issued, Instant expires) {
        jdbc.update("UPDATE public.registration_challenges SET code_digest=?, issued_at=?, expires_at=?, sends=sends+1 WHERE handle_digest=?",
                code, Timestamp.from(issued), Timestamp.from(expires), handle);
    }
    @Override public boolean recordVerificationAttempt(byte[] handle, String email, Instant now, byte[] limitKey, Instant window, boolean matches) {
        // Keep the same database round trips for unknown, foreign, expired, exhausted and wrong proofs.
        // The email advisory lock is held by the caller. Unknown inputs create no counter or challenge row.
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                WITH eligible AS MATERIALIZED (
                    SELECT handle_digest FROM public.registration_challenges
                    WHERE handle_digest=? AND email=? AND failures<5 AND issued_at<=? AND expires_at>? AND deadline_at>?
                ), admitted AS (
                    INSERT INTO public.auth_email_limits (key_digest,window_at,uses)
                    SELECT ?,?,1 WHERE EXISTS (SELECT 1 FROM eligible)
                    ON CONFLICT (key_digest,window_at) DO UPDATE SET uses=auth_email_limits.uses+1
                    WHERE auth_email_limits.uses<10 RETURNING 1
                ), failed AS (
                    UPDATE public.registration_challenges SET failures=failures+1
                    WHERE handle_digest IN (SELECT handle_digest FROM eligible)
                      AND EXISTS (SELECT 1 FROM admitted) AND NOT ? RETURNING 1
                ) SELECT EXISTS (SELECT 1 FROM admitted)
                """, Boolean.class, handle,email,Timestamp.from(now),Timestamp.from(now),Timestamp.from(now),limitKey,Timestamp.from(window),matches));
    }
    @Override public void consumeEmail(String email) {
        jdbc.update("DELETE FROM public.registration_challenges WHERE email=?", email);
    }
    @Override public boolean admit(byte[] key, Instant window, int limit) {
        return jdbc.update("INSERT INTO public.auth_email_limits VALUES (?, ?, 1) ON CONFLICT (key_digest, window_at) "
                        + "DO UPDATE SET uses=auth_email_limits.uses+1 WHERE auth_email_limits.uses<?",
                key, Timestamp.from(window), limit) == 1;
    }
    @Override public boolean reserve(LocalDate day, boolean recovery, int daily, int monthly, int reserveDay, int reserveMonth) {
        // Single global transaction mutex, acquired after eligibility and before capability writes.
        jdbc.queryForList("SELECT pg_advisory_xact_lock(1129136469, 1)");
        jdbc.update("INSERT INTO public.auth_email_budgets VALUES (?, 0, 0) ON CONFLICT DO NOTHING", day);
        var total = jdbc.queryForMap("SELECT coalesce(sum(recovery),0) AS r, coalesce(sum(registration),0) AS v "
                + "FROM public.auth_email_budgets WHERE day>=?", day.minusDays(31));
        var today = jdbc.queryForMap("SELECT recovery AS r, registration AS v FROM public.auth_email_budgets WHERE day=?", day);
        long r = ((Number) total.get("r")).longValue(), v = ((Number) total.get("v")).longValue();
        long dr = ((Number) today.get("r")).longValue(), dv = ((Number) today.get("v")).longValue();
        if (dr+dv>=daily || r+v>=monthly || !recovery && (dv>=daily-reserveDay || v>=monthly-reserveMonth)) return false;
        jdbc.update("UPDATE public.auth_email_budgets SET " + (recovery ? "recovery=recovery+1" : "registration=registration+1") + " WHERE day=?", day);
        return true;
    }
    @Override public void cleanup(Instant now) {
        // Bounded batches; expired proofs never authorize even before cleanup. No active counters are removed.
        jdbc.update("DELETE FROM public.registration_challenges WHERE handle_digest IN "
                + "(SELECT handle_digest FROM public.registration_challenges WHERE deadline_at<=? ORDER BY deadline_at,handle_digest LIMIT 100 FOR UPDATE SKIP LOCKED)", Timestamp.from(now));
        jdbc.update("DELETE FROM public.auth_email_limits WHERE (key_digest,window_at) IN "
                + "(SELECT key_digest,window_at FROM public.auth_email_limits WHERE window_at<? ORDER BY window_at,key_digest LIMIT 100 FOR UPDATE SKIP LOCKED)", Timestamp.from(now.minusSeconds(172800)));
        jdbc.update("DELETE FROM public.auth_email_budgets WHERE day<?", LocalDate.ofInstant(now, java.time.ZoneOffset.UTC).minusDays(32));
    }
}
