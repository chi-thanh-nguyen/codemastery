package com.codemastery.modules.admin.application.service;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.admin.domain.model.AuditAction;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.AdminUserView;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.auth.application.service.UserAccountService.UserChange;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Administrator user management (IN11; CT12.user, CT12.rest and CT31 in ADR012 sections 10.1, 10.3 and 7).
 *
 * <p>Admin owns only orchestration. Users are searched and changed solely through Auth's public
 * {@link UserAccountService} operations (Auth owns every lock, protection and write), and each actual change is
 * audited through {@link AuditLogService} in the same transaction. The REST role vocabulary
 * ({@code Learner}, {@code Instructor}, {@code Administrator}) is mapped one to one to Auth's storage literals
 * here; the literals stay internal and appear only in audit codes.
 */
@Service
public class UserManagementService {

    private static final Map<String, String> ROLE_LITERALS =
            Map.of("Learner", "learner", "Instructor", "instructor", "Administrator", "admin");
    private static final Map<String, String> ROLE_NAMES =
            Map.of("learner", "Learner", "instructor", "Instructor", "admin", "Administrator");
    private static final Set<String> ACCOUNT_STATUSES = Set.of("active", "locked");

    private final UserAccountService accounts;
    private final AuditLogService audit;
    private final TransactionTemplate snapshot;
    private final TransactionTemplate writes;

    public UserManagementService(UserAccountService accounts, AuditLogService audit,
                                 PlatformTransactionManager transactions) {
        this.accounts = Objects.requireNonNull(accounts);
        this.audit = Objects.requireNonNull(audit);
        this.snapshot = new TransactionTemplate(Objects.requireNonNull(transactions));
        this.snapshot.setReadOnly(true);
        this.snapshot.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        this.writes = new TransactionTemplate(transactions);
        this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    /** One row of the Administrator user list ({@code B7AdminUser}); {@code role} uses the REST vocabulary. */
    public record AdminUserItem(UUID userId, String email, String displayName, String role, String accountStatus) {}

    /** Result of a role or status change ({@code B7AdminUserChange}); {@code changed} is false for a no-op. */
    public record AdminUserOutcome(AdminUserItem user, boolean changed) {}

    /** Stage 3 role decision (ADR012 section 12): only an Administrator passes; there is no inheritance. */
    public void requireAdministrator() {
        CurrentIdentity actor = accounts.requireCurrentIdentity();
        if (actor.role() != IdentityRole.ADMINISTRATOR) {
            throw new AccessDeniedException("Access denied");
        }
    }

    /** Stage-3 resource admission through Auth; carries no mutation lock into body parsing. */
    public void requireUserForAdministration(UUID userId) {
        requireAdministrator();
        accounts.requireUserForAdministration(userId);
    }

    /**
     * Users matching the optional filters, email order. Malformed values are 400 (stage 2) before the role 403
     * (stage 3). One read-only REPEATABLE READ snapshot keeps the count and the page consistent.
     */
    public PageResponse<AdminUserItem> list(String query, String role, String accountStatus, Integer page,
                                            Integer size) {
        int pageNumber = page == null ? PageResponse.DEFAULT_PAGE : page;
        int pageSize = size == null ? PageResponse.DEFAULT_SIZE : size;
        PageResponse.validateRequest(pageNumber, pageSize);
        validateQuery(query);
        String roleLiteral = role == null ? null : ROLE_LITERALS.get(role);
        if (role != null && roleLiteral == null) {
            throw new BusinessRuleException("Invalid role");
        }
        if (accountStatus != null && !ACCOUNT_STATUSES.contains(accountStatus)) {
            throw new BusinessRuleException("Invalid account status");
        }
        requireAdministrator();

        // Transaction acquisition can fail; syntax and role admission must already be decided.
        return snapshot.execute(tx -> {
            PageResponse<AdminUserView> result =
                    accounts.searchUsers(query, roleLiteral, accountStatus, pageNumber, pageSize);
            List<AdminUserItem> items = result.content().stream().map(UserManagementService::item).toList();
            return new PageResponse<>(items, result.page(), result.size(), result.totalElements());
        });
    }

    /**
     * Changes one user's role in a single READ COMMITTED read-write transaction (CT31.consistency): Auth's public
     * operation joins it and takes its locks first (every Administrator row, then the target), and only an actual
     * change inserts the {@code user_role_set_*} audit row. Any failure rolls back both.
     */
    public AdminUserOutcome changeRole(UUID userId, String role) {
        Objects.requireNonNull(userId, "userId");
        requireAdministrator();
        String literal = role == null ? null : ROLE_LITERALS.get(role);
        if (literal == null) {
            throw new BusinessRuleException("Invalid role");
        }

        return writes.execute(tx -> {
            UserChange change = accounts.changeRole(userId, literal);
            if (change.changed()) {
                audit.record(switch (literal) {
                    case "learner" -> AuditAction.USER_ROLE_SET_LEARNER;
                    case "instructor" -> AuditAction.USER_ROLE_SET_INSTRUCTOR;
                    default -> AuditAction.USER_ROLE_SET_ADMIN;
                }, userId);
            }
            return new AdminUserOutcome(item(change.user()), change.changed());
        });
    }

    /** Locks or unlocks one account under the same rules as {@link #changeRole}; audit is {@code user_locked/unlocked}. */
    public AdminUserOutcome changeAccountStatus(UUID userId, String accountStatus) {
        Objects.requireNonNull(userId, "userId");
        requireAdministrator();
        if (accountStatus == null || !ACCOUNT_STATUSES.contains(accountStatus)) {
            throw new BusinessRuleException("Invalid account status");
        }

        return writes.execute(tx -> {
            UserChange change = accounts.changeAccountStatus(userId, accountStatus);
            if (change.changed()) {
                audit.record("locked".equals(accountStatus) ? AuditAction.USER_LOCKED : AuditAction.USER_UNLOCKED, userId);
            }
            return new AdminUserOutcome(item(change.user()), change.changed());
        });
    }

    /** Reject only text PostgreSQL cannot represent faithfully, before the stage-3 role decision. */
    private static void validateQuery(String query) {
        if (query == null) return;
        for (int i = 0; i < query.length(); i++) {
            char value = query.charAt(i);
            if (value == 0 || Character.isLowSurrogate(value)) {
                throw new BusinessRuleException("Invalid query");
            }
            if (Character.isHighSurrogate(value)
                    && (++i == query.length() || !Character.isLowSurrogate(query.charAt(i)))) {
                throw new BusinessRuleException("Invalid query");
            }
        }
    }

    private static AdminUserItem item(AdminUserView view) {
        String role = ROLE_NAMES.get(view.role());
        if (role == null) {
            throw new IllegalStateException("Unknown stored role");
        }
        return new AdminUserItem(view.userId(), view.email(), view.displayName(), role, view.accountStatus());
    }
}
