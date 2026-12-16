package com.codemastery.modules.auth.domain.repository;

import com.codemastery.modules.auth.domain.model.User;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository {

    /** Credential-free directory projection, private to Auth. */
    record DirectoryUser(UUID userId, String email, String displayName, String role, String accountStatus) {}

    java.util.List<DirectoryUser> searchUsers(String query, String role, String status, long offset, int size);
    long countUsers(String query, String role, String status);
    Optional<DirectoryUser> directoryUser(UUID id);
    /** Transaction mutex first, then a fresh ordered Administrator-row locking statement (CT12.user r3). */
    void lockAdministratorRows();
    void lockAdministrationTarget(UUID id);
    long countActiveAdministrators();
    void updateRole(UUID id, String role);
    void updateAccountStatus(UUID id, String status);


    record PublicIdentity(UUID id, String displayName, String role) {}

    java.util.List<PublicIdentity> publicIdentities(java.util.Set<UUID> ids);

    /** Historical names do not depend on the user's current role. */
    java.util.Map<UUID, String> displayNames(java.util.Set<UUID> ids);

    Optional<User> findById(UUID id);

    Optional<User> findByEmail(String email);

    User save(User user);

    /** Locks the Auth User row; every reset-capability write happens under this lock. */
    Optional<User> findByEmailForUpdate(String email);

    Optional<User> findByIdForUpdate(UUID id);

    Optional<PasswordResetToken> findResetTokenByUserId(UUID userId);

    Optional<PasswordResetToken> findResetTokenByDigest(byte[] digest);

    void replaceResetToken(UUID userId, byte[] digest, Instant issuedAt, Instant expiresAt);

    void updatePasswordHash(UUID userId, String encodedPasswordHash);

    boolean deleteResetToken(UUID userId, byte[] digest);

    /** Retires any outstanding capability under the caller's target User lock and transaction. */
    void retirePasswordResetCapability(UUID userId);

    // ---- Refresh sessions (AUTH-SESSION-2026-11-16-r1, ADR014 §4). Auth-private. ----

    /**
     * The active account bound to an unrevoked, unexpired refresh session. This is the
     * per-request access-JWT check: a revoked session ends its access JWTs immediately.
     */
    Optional<User> findSessionUser(UUID userId, UUID sessionId, Instant now);

    void insertRefreshSession(UUID sessionId, UUID userId, Instant createdAt, Instant expiresAt);

    void insertRefreshToken(UUID tokenId, UUID sessionId, byte[] digest, Instant issuedAt, Instant expiresAt);

    Optional<RefreshToken> findRefreshTokenByDigest(byte[] digest);

    /** Locks the session row; every token write of a session happens under this lock. */
    Optional<RefreshSession> findRefreshSessionForUpdate(UUID sessionId);

    /** Marks a current token consumed; false when it was already consumed. */
    boolean consumeRefreshToken(UUID tokenId, Instant consumedAt);

    /** Revokes one session; false when it was already revoked or does not exist. */
    boolean revokeRefreshSession(UUID sessionId, Instant revokedAt);

    /** Revokes every unrevoked session of the account (password reset and CT12 account lock). */
    int revokeRefreshSessionsOfUser(UUID userId, Instant revokedAt);

    /**
     * Locks the account's User row {@code FOR NO KEY UPDATE} and returns its committed state. This is
     * the per-account synchronization point of session issuance (ADR014 §15): it conflicts with
     * password reset's {@code FOR UPDATE}, CT12 status changes and other sign-ins of the account, but
     * not with foreign-key key-share checks. A sign-in never locks a second User row.
     */
    Optional<User> lockUserForSessionIssue(UUID userId);

    /** Unlocked read of one session (its owner never changes). */
    Optional<RefreshSession> findRefreshSession(UUID sessionId);

    /**
     * Keeps {@code issuing} plus the newest {@code keep - 1} other active sessions of the account and
     * revokes the rest. The issuing session is never a candidate, whatever its timestamp (N01).
     */
    int revokeRefreshSessionsBeyond(UUID userId, int keep, Instant now, UUID issuing);

    /**
     * Deletes at most {@code limit} sessions expired at {@code now}, with their tokens. Rows locked by
     * another transaction are skipped, so concurrent purges never wait for or deadlock with each other.
     */
    int deleteExpiredRefreshSessions(Instant now, int limit);

    /** Auth-private refresh-session value; never exposed by a REST/API boundary. */
    record RefreshSession(UUID id, UUID userId, Instant createdAt, Instant expiresAt, Instant revokedAt) { }

    /** Auth-private refresh-token value; the digest is copied and redacted from strings. */
    record RefreshToken(UUID id, UUID sessionId, byte[] digest, Instant issuedAt, Instant expiresAt,
                        Instant consumedAt) {
        public RefreshToken {
            digest = digest.clone();
        }

        @Override
        public byte[] digest() {
            return digest.clone();
        }

        @Override
        public String toString() {
            return "RefreshToken[id=" + id + ", sessionId=<redacted>, digest=<redacted>, issuedAt=" + issuedAt
                    + ", expiresAt=" + expiresAt + ", consumedAt=" + consumedAt + "]";
        }
    }

    /** Auth-private recovery persistence value; never exposed by a REST/API boundary. */
    record PasswordResetToken(UUID userId, byte[] digest, Instant issuedAt, Instant expiresAt) {
        public PasswordResetToken {
            digest = digest.clone();
        }

        @Override
        public byte[] digest() {
            return digest.clone();
        }

        @Override
        public String toString() {
            return "PasswordResetToken[userId=<redacted>, digest=<redacted>, issuedAt="
                    + issuedAt + ", expiresAt=" + expiresAt + "]";
        }
    }
}
