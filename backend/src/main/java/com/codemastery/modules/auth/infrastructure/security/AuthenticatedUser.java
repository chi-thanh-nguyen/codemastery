package com.codemastery.modules.auth.infrastructure.security;

import com.codemastery.modules.auth.domain.model.Role;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Auth-internal Spring Security principal. This is not the cross-module CT01.identity
 * facade; that remains {@code UserAccountService.CurrentIdentity} in application code.
 */
public record AuthenticatedUser(UUID userId, Role role, UUID sessionId) implements UserDetails {

    /** Identity-only fixtures/consumers retain CT01; this cannot authorize a CT12 write. */
    public AuthenticatedUser(UUID userId, Role role) {
        this(userId, role, null);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() {
        return "";
    }

    @Override
    public String getUsername() {
        return userId.toString();
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return true;
    }
}
