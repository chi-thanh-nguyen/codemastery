package com.codemastery.modules.admin;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.admin.application.service.AuditLogService;
import com.codemastery.modules.admin.application.service.UserManagementService;
import com.codemastery.modules.admin.application.service.UserManagementService.AdminUserItem;
import com.codemastery.modules.admin.application.service.UserManagementService.AdminUserOutcome;
import com.codemastery.modules.admin.domain.model.AuditAction;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.AdminUserView;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.auth.application.service.UserAccountService.UserChange;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** IN11 unit tests of {@link UserManagementService} (CT12.user, CT31); Auth and audit are doubles. */
@ExtendWith(MockitoExtension.class)
class UserManagementServiceTest {

    private static final UUID ADMIN = UUID.fromString("00000000-0000-0000-0000-0000000000ad");
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-0000000000a1");

    @Mock
    private UserAccountService accounts;
    @Mock
    private AuditLogService audit;
    @Mock
    private org.springframework.transaction.PlatformTransactionManager transactions;

    private UserManagementService service;

    @BeforeEach
    void setUp() {
        service = new UserManagementService(accounts, audit, transactions);
    }

    private void signedInAs(IdentityRole role) {
        when(accounts.requireCurrentIdentity()).thenReturn(new CurrentIdentity(ADMIN, role));
    }

    private static AdminUserView view(String role, String status) {
        return new AdminUserView(TARGET, "ada@example.test", "Ada Lovelace", role, status);
    }

    // ------------------------------------------------------------------------------- authorization

    @Test
    void nonAdministratorsAreRefusedBeforeAnyAuthOrAuditCall() {
        signedInAs(IdentityRole.INSTRUCTOR);

        assertThrows(AccessDeniedException.class, () -> service.list(null, null, null, 0, 20));
        assertThrows(AccessDeniedException.class, () -> service.changeRole(TARGET, "Learner"));
        assertThrows(AccessDeniedException.class, () -> service.changeAccountStatus(TARGET, "locked"));
        verify(accounts, never()).searchUsers(any(), any(), any(), org.mockito.ArgumentMatchers.anyInt(),
                org.mockito.ArgumentMatchers.anyInt());
        verify(accounts, never()).changeRole(any(), any());
        verify(accounts, never()).changeAccountStatus(any(), any());
        verifyNoInteractions(transactions, audit);
    }

    // ------------------------------------------------------------------------------- role change

    @Test
    void anActualRoleChangeIsAuditedAfterAuthChangedItAndReturnsTheRestVocabulary() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeRole(TARGET, "instructor")).thenReturn(new UserChange(view("instructor", "active"), true));

        AdminUserOutcome outcome = service.changeRole(TARGET, "Instructor");

        assertTrue(outcome.changed());
        assertEquals("Instructor", outcome.user().role());
        assertEquals("active", outcome.user().accountStatus());
        InOrder order = inOrder(accounts, audit);
        order.verify(accounts).changeRole(TARGET, "instructor");
        order.verify(audit).record(AuditAction.USER_ROLE_SET_INSTRUCTOR, TARGET);
    }

    @Test
    void everyRoleMapsToItsAuditCodeAndStorageLiteral() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeRole(TARGET, "learner")).thenReturn(new UserChange(view("learner", "active"), true));
        when(accounts.changeRole(TARGET, "admin")).thenReturn(new UserChange(view("admin", "active"), true));

        assertEquals("Learner", service.changeRole(TARGET, "Learner").user().role());
        assertEquals("Administrator", service.changeRole(TARGET, "Administrator").user().role());

        verify(audit).record(AuditAction.USER_ROLE_SET_LEARNER, TARGET);
        verify(audit).record(AuditAction.USER_ROLE_SET_ADMIN, TARGET);
    }

    @Test
    void aNoOpRoleChangeWritesNoAuditRow() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeRole(TARGET, "learner")).thenReturn(new UserChange(view("learner", "active"), false));

        assertFalse(service.changeRole(TARGET, "Learner").changed());
        verifyNoInteractions(audit);
    }

    @Test
    void unknownRoleVocabularyIsRejectedBeforeAuthIsCalled() {
        signedInAs(IdentityRole.ADMINISTRATOR);

        // Storage literals are internal; only the REST vocabulary is accepted.
        for (String role : new String[] {null, "", "learner", "admin", "Admin", "Teacher"}) {
            assertThrows(BusinessRuleException.class, () -> service.changeRole(TARGET, role), String.valueOf(role));
        }
        verify(accounts, never()).changeRole(any(), any());
        verifyNoInteractions(audit);
    }

    // ------------------------------------------------------------------------------- status change

    @Test
    void lockAndUnlockAreAuditedWithTheirOwnCodes() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeAccountStatus(TARGET, "locked")).thenReturn(new UserChange(view("learner", "locked"), true));
        when(accounts.changeAccountStatus(TARGET, "active")).thenReturn(new UserChange(view("learner", "active"), true));

        assertEquals("locked", service.changeAccountStatus(TARGET, "locked").user().accountStatus());
        assertEquals("active", service.changeAccountStatus(TARGET, "active").user().accountStatus());

        verify(audit).record(AuditAction.USER_LOCKED, TARGET);
        verify(audit).record(AuditAction.USER_UNLOCKED, TARGET);
    }

    @Test
    void aNoOpStatusChangeWritesNoAuditRowAndAnInvalidValueNeverReachesAuth() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeAccountStatus(TARGET, "active")).thenReturn(new UserChange(view("learner", "active"), false));

        assertFalse(service.changeAccountStatus(TARGET, "active").changed());
        for (String status : new String[] {null, "", "Locked", "disabled"}) {
            assertThrows(BusinessRuleException.class, () -> service.changeAccountStatus(TARGET, status));
        }
        verifyNoInteractions(audit);
    }

    // ------------------------------------------------------------------------------- failures

    @Test
    void authFailuresPropagateAndNothingIsAudited() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeRole(TARGET, "learner")).thenThrow(new ResourceNotFoundException("missing"));
        when(accounts.changeAccountStatus(TARGET, "locked"))
                .thenThrow(new BusinessRuleException(HttpStatus.CONFLICT, "Protected"));

        assertThrows(ResourceNotFoundException.class, () -> service.changeRole(TARGET, "Learner"));
        assertEquals(HttpStatus.CONFLICT, assertThrows(BusinessRuleException.class,
                () -> service.changeAccountStatus(TARGET, "locked")).getStatus());
        verifyNoInteractions(audit);
    }

    @Test
    void anAuditFailurePropagatesSoTheCallersTransactionRollsBackTheChange() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.changeAccountStatus(TARGET, "locked")).thenReturn(new UserChange(view("learner", "locked"), true));
        doThrow(new IllegalStateException("audit insert failed")).when(audit).record(AuditAction.USER_LOCKED, TARGET);

        assertThrows(IllegalStateException.class, () -> service.changeAccountStatus(TARGET, "locked"));
    }

    // ------------------------------------------------------------------------------- list

    @Test
    void listMapsTheRestRoleFilterToAuthLiteralsAndTheResultBack() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.searchUsers("ada", "admin", "active", 2, 50)).thenReturn(
                new PageResponse<>(List.of(view("admin", "active")), 2, 50, 101));

        PageResponse<AdminUserItem> page = service.list("ada", "Administrator", "active", 2, 50);

        assertEquals("Administrator", page.content().get(0).role());
        assertEquals(101L, page.totalElements());
        assertEquals(2, page.page());
    }

    @Test
    void listUsesTheApprovedPagingDefaults() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(accounts.searchUsers(null, null, null, 0, 20)).thenReturn(new PageResponse<>(List.of(), 0, 20, 0));

        assertEquals(0, service.list(null, null, null, null, null).content().size());
    }

    @Test
    void malformedListValuesAreRejectedBeforeTheRoleDecision() {
        // ADR012 section 12: 400 for invalid query values (stage 2) precedes the role 403 (stage 3).
        assertThrows(BusinessRuleException.class, () -> service.list(null, null, null, -1, 20));
        assertThrows(BusinessRuleException.class, () -> service.list(null, null, null, 0, 101));
        assertThrows(BusinessRuleException.class, () -> service.list(null, "learner", null, 0, 20));
        assertThrows(BusinessRuleException.class, () -> service.list(null, null, "disabled", 0, 20));
        assertThrows(BusinessRuleException.class, () -> service.list("a\u0000b", null, null, 0, 20));
        assertThrows(BusinessRuleException.class, () -> service.list("\ud800", null, null, 0, 20));
        verifyNoInteractions(transactions, accounts);
    }
}
