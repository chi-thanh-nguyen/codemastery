package com.codemastery.modules.auth.domain.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

/** Auth-private durable admission and challenge state. Callers own the transaction. */
public interface AuthEmailRepository {
    void lockEmail(String email);
    Optional<Challenge> challenge(byte[] handle);
    int activeChallenges(String email, Instant now);
    void insert(Challenge challenge);
    void reissue(byte[] handle, byte[] code, Instant issued, Instant expires);
    /** One bounded statement for every well-shaped proof; only an eligible email-bound challenge spends an allowance. */
    boolean recordVerificationAttempt(byte[] handle, String email, Instant now, byte[] limitKey, Instant window, boolean matches);
    void consumeEmail(String email);
    boolean admit(byte[] key, Instant window, int limit);
    boolean reserve(LocalDate day, boolean recovery, int daily, int monthly, int reserveDay, int reserveMonth);
    void cleanup(Instant now);

    record Challenge(byte[] handle, String email, byte[] code, Instant created, Instant issued,
                     Instant expires, Instant deadline, int sends, int failures) {
        public Challenge { handle = handle.clone(); code = code.clone(); }
        @Override public byte[] handle() { return handle.clone(); }
        @Override public byte[] code() { return code.clone(); }
        @Override public String toString() { return "Challenge[redacted]"; }
    }
}
