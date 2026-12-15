package com.codemastery.modules.auth.application.service;

import com.codemastery.modules.auth.domain.model.Role;
import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.auth.domain.repository.UserRepository.DirectoryUser;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.sql.Connection;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import com.codemastery.modules.auth.domain.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/** Approved CT01.identity reads and CT12.user administration; principal adaptation stays in Auth infrastructure. */
@Service
public class UserAccountService {

    /** CT01.user-summaries: callers split larger sets into chunks of at most this size. */
    private static final int MAX_USER_SUMMARY_IDS = 100;

    private final UserRepository users;
    private final Supplier<CurrentIdentity> currentIdentity;
    private final OriginatingSession originatingSession;

    /** Auth-only request-context adapter; never accepts a client-supplied session identifier. */
    @FunctionalInterface
    public interface OriginatingSession {
        UUID requireSessionId(UUID userId);
    }

    public UserAccountService(UserRepository users, Supplier<CurrentIdentity> currentIdentity) {
        this(users, currentIdentity, userId -> { throw new BadCredentialsException("Authentication failed."); });
    }

    @Autowired
    public UserAccountService(UserRepository users, Supplier<CurrentIdentity> currentIdentity,
                              OriginatingSession originatingSession) {
        this.users = Objects.requireNonNull(users);
        this.currentIdentity = Objects.requireNonNull(currentIdentity);
        this.originatingSession = Objects.requireNonNull(originatingSession);
    }

    /** Reads the identity already validated by Auth for this request; never caches or revalidates it. */
    public CurrentIdentity requireCurrentIdentity() {
        CurrentIdentity identity = currentIdentity.get();
        if (identity == null || identity.userId() == null || identity.role() == null) {
            throw new IllegalStateException("Invalid current identity provider result");
        }
        return identity;
    }

    public record CurrentIdentity(UUID userId, IdentityRole role) {}
    public enum IdentityRole { LEARNER, INSTRUCTOR, ADMINISTRATOR }

    /** Callers supply IDs from their approved published-course page/detail scope. */
    @Transactional(readOnly = true)
    public Map<UUID, String> instructorDisplayNames(Set<UUID> instructorIds) {
        Map<UUID, String> names = new HashMap<>();
        if (instructorIds.isEmpty()) return Map.of();
        for (var user : users.publicIdentities(Set.copyOf(instructorIds))) {
            if (Role.INSTRUCTOR.getCode().equals(user.role())) names.put(user.id(), user.displayName());
        }
        return Map.copyOf(names);
    }

    /**
     * CT01-LEARNER-NAMES-2026-11-12-r1: Course-only stored-name projection for an
     * owner-admitted page. Historical memberships and later role/status changes retain names.
     */
    @Transactional(readOnly = true)
    public Map<UUID, String> learnerDisplayNames(Set<UUID> learnerIds) {
        Set<UUID> ids = Set.copyOf(learnerIds);
        if (ids.size() > 100) {
            throw new IllegalArgumentException("At most 100 learner IDs per call");
        }
        Map<UUID, String> names = new HashMap<>();
        if (ids.isEmpty()) return Map.of();
        for (var user : users.publicIdentities(ids)) names.put(user.id(), user.displayName());
        return Map.copyOf(names);
    }

    /**
     * CT01.user-summaries (ADR012 section 3.4): the stored display name and current role literal
     * ({@code learner}, {@code instructor} or {@code admin}) of existing accounts. Unknown IDs are
     * omitted. Callers pass only IDs taken from rows they are returning, at most 100 per call; this
     * is not a user directory. No email, account status or credential data is returned.
     */
    @Transactional(readOnly = true)
    public Map<UUID, UserSummary> userSummaries(Set<UUID> userIds) {
        Objects.requireNonNull(userIds, "userIds");
        if (userIds.size() > MAX_USER_SUMMARY_IDS) {
            throw new IllegalArgumentException("At most " + MAX_USER_SUMMARY_IDS + " user IDs per call");
        }
        Map<UUID, UserSummary> summaries = new HashMap<>();
        if (userIds.isEmpty()) return Map.of();
        for (var user : users.publicIdentities(Set.copyOf(userIds))) {
            summaries.put(user.id(), new UserSummary(user.id(), user.displayName(), user.role()));
        }
        return Map.copyOf(summaries);
    }

    /** CT12.user directory reads share the caller's REPEATABLE READ snapshot. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<AdminUserView> searchUsers(String query, String role, String accountStatus, int page, int size) {
        requireActiveAdministrator();
        if (!TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),
                        Connection.TRANSACTION_REPEATABLE_READ)) {
            throw new IllegalStateException("User search requires a read-only REPEATABLE READ snapshot");
        }
        PageResponse.validateRequest(page, size);
        validateDirectoryText(query);
        if (role != null && !Set.of("learner", "instructor", "admin").contains(role)
                || accountStatus != null && !Set.of("active", "locked").contains(accountStatus)) {
            throw new BusinessRuleException("Invalid user filter");
        }
        String text = query == null ? null : query.strip();
        if (text != null && text.isEmpty()) text = null;
        long total = users.countUsers(text, role, accountStatus);
        return new PageResponse<>(users.searchUsers(text, role, accountStatus, (long) page * size, size)
                .stream().map(UserAccountService::view).toList(), page, size, total);
    }

    /** Stage-3 read admission only; mutation repeats all decisions under its locks. */
    @Transactional(readOnly = true)
    public void requireUserForAdministration(UUID userId) {
        requireActiveAdministrator();
        target(userId);
    }

    @Transactional(propagation = Propagation.MANDATORY, isolation = Isolation.READ_COMMITTED)
    public UserChange changeRole(UUID userId, String newRole) {
        return change(userId, newRole, true);
    }

    @Transactional(propagation = Propagation.MANDATORY, isolation = Isolation.READ_COMMITTED)
    public UserChange changeAccountStatus(UUID userId, String newStatus) {
        return change(userId, newStatus, false);
    }

    private UserChange change(UUID userId, String value, boolean roleChange) {
        CurrentIdentity actor = requireCurrentIdentity();
        if (actor.role() != IdentityRole.ADMINISTRATOR) throw new AccessDeniedException("Access denied");
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),
                        Connection.TRANSACTION_READ_COMMITTED)) {
            throw new IllegalStateException("User administration requires a READ COMMITTED write transaction");
        }
        Objects.requireNonNull(userId, "userId");
        users.lockAdministratorRows();
        users.lockAdministrationTarget(userId);
        // Fresh JDBC projections after both lock statements; no first-level entity cache.
        requireActiveAdministrator();
        requireOriginatingSession(actor.userId());
        DirectoryUser target = target(userId);
        if (value == null || !(roleChange ? Set.of("learner", "instructor", "admin")
                : Set.of("active", "locked")).contains(value)) throw new BusinessRuleException("Invalid user change");
        if (actor.userId().equals(userId)) throw new BusinessRuleException(HttpStatus.CONFLICT, "Cannot change your own account");
        boolean changed = !value.equals(roleChange ? target.role() : target.accountStatus());
        if (!changed) return new UserChange(view(target), false);
        if (target.role().equals("admin") && target.accountStatus().equals("active")
                && (roleChange ? !value.equals("admin") : value.equals("locked"))
                && users.countActiveAdministrators() <= 1) {
            throw new BusinessRuleException(HttpStatus.CONFLICT, "An active Administrator must remain");
        }
        if (roleChange) users.updateRole(userId, value);
        else {
            users.updateAccountStatus(userId, value);
            if (value.equals("locked")) {
                users.retirePasswordResetCapability(userId);
                users.revokeRefreshSessionsOfUser(userId, Instant.now().truncatedTo(ChronoUnit.MICROS));
            }
        }
        return new UserChange(view(target(userId)), true);
    }

    private void requireOriginatingSession(UUID actorId) {
        UUID sessionId = originatingSession.requireSessionId(actorId);
        if (sessionId == null) throw new BadCredentialsException("Authentication failed.");
        // Fresh READ COMMITTED statement under the actor User lock: reset cannot commit past
        // this decision. Session-only writers remain free to revoke after this statement.
        var session = users.findRefreshSession(sessionId).orElse(null);
        if (session == null || !sessionId.equals(session.id()) || !actorId.equals(session.userId())
                || session.revokedAt() != null || session.expiresAt() == null
                || !Instant.now().isBefore(session.expiresAt())) {
            throw new BadCredentialsException("Authentication failed.");
        }
    }

    private void requireActiveAdministrator() {
        CurrentIdentity actor = requireCurrentIdentity();
        if (actor.role() != IdentityRole.ADMINISTRATOR) throw new AccessDeniedException("Access denied");
        DirectoryUser stored = users.directoryUser(actor.userId()).orElse(null);
        if (stored == null || !stored.role().equals("admin") || !stored.accountStatus().equals("active")) {
            throw new AccessDeniedException("Access denied");
        }
    }

    private DirectoryUser target(UUID userId) {
        return users.directoryUser(Objects.requireNonNull(userId)).orElseThrow(
                () -> new ResourceNotFoundException("User not found"));
    }

    private static void validateDirectoryText(String text) {
        if (text == null) return;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == 0 || Character.isLowSurrogate(c)
                    || Character.isHighSurrogate(c) && (++i == text.length() || !Character.isLowSurrogate(text.charAt(i)))) {
                throw new BusinessRuleException("Invalid query");
            }
        }
    }

    private static AdminUserView view(DirectoryUser user) {
        return new AdminUserView(user.userId(), user.email(), user.displayName(), user.role(), user.accountStatus());
    }

    public record AdminUserView(UUID userId, String email, String displayName, String role, String accountStatus) {}
    public record UserChange(AdminUserView user, boolean changed) {}

    public record UserSummary(UUID userId, String displayName, String role) {}
}
