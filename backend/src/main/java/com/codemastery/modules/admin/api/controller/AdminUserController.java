package com.codemastery.modules.admin.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.admin.api.dto.AdminRequests;
import com.codemastery.modules.admin.api.dto.AdminRequests.AdminAccountStatusWrite;
import com.codemastery.modules.admin.api.dto.AdminRequests.AdminRoleWrite;
import com.codemastery.modules.admin.api.dto.AdminRequests.AdminUserSearch;
import com.codemastery.modules.admin.api.dto.AdminResponses.AdminUser;
import com.codemastery.modules.admin.api.dto.AdminResponses.AdminUserChange;
import com.codemastery.modules.admin.application.service.UserManagementService;
import com.codemastery.modules.admin.application.service.UserManagementService.AdminUserItem;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Objects;
import java.util.UUID;

/**
 * CT12.rest Administrator user operations (ADR012 section 10.3). Administrator only: the role is decided by
 * {@link UserManagementService}, after malformed path, query and media-type errors (stage 2) and before the body
 * rules (stage 4), as in ADR012 section 12. Responses are {@code no-store}.
 */
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private final UserManagementService users;

    public AdminUserController(UserManagementService users) {
        this.users = Objects.requireNonNull(users);
    }

    @GetMapping
    public ResponseEntity<PageResponse<AdminUser>> list(@RequestParam MultiValueMap<String, String> params) {
        AdminUserSearch search = AdminUserSearch.parse(params);
        PageResponse<AdminUserItem> result =
                users.list(search.query(), search.role(), search.accountStatus(), search.page(), search.size());
        return noStore(new PageResponse<>(result.content().stream().map(AdminUser::from).toList(),
                result.page(), result.size(), result.totalElements()));
    }

    @PutMapping(path = "/{userId}/role", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminUserChange> changeRole(@PathVariable("userId") String userIdText,
            @RequestHeader(value = "Content-Type", required = false) String contentType,
            @RequestParam MultiValueMap<String, String> params,
            @RequestBody(required = false) String json) throws HttpMediaTypeNotSupportedException {
        AdminRequests.requireUserJson(contentType);
        UUID userId = AdminRequests.userId(userIdText);
        if (!params.isEmpty()) throw new BusinessRuleException("Invalid query");
        users.requireAdministrator();
        String role = AdminRoleWrite.parse(json).role();
        return noStore(AdminUserChange.from(users.changeRole(userId, role)));
    }

    @PutMapping(path = "/{userId}/account-status", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminUserChange> changeAccountStatus(@PathVariable("userId") String userIdText,
            @RequestHeader(value = "Content-Type", required = false) String contentType,
            @RequestParam MultiValueMap<String, String> params,
            @RequestBody(required = false) String json) throws HttpMediaTypeNotSupportedException {
        AdminRequests.requireUserJson(contentType);
        UUID userId = AdminRequests.userId(userIdText);
        if (!params.isEmpty()) throw new BusinessRuleException("Invalid query");
        users.requireAdministrator();
        String accountStatus = AdminAccountStatusWrite.parse(json).accountStatus();
        return noStore(AdminUserChange.from(users.changeAccountStatus(userId, accountStatus)));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
