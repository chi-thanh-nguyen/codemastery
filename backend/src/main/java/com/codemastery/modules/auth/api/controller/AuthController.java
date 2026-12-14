package com.codemastery.modules.auth.api.controller;

import com.codemastery.modules.auth.api.dto.AuthRequests;
import com.codemastery.modules.auth.api.dto.AuthRequests.LoginRequest;
import com.codemastery.modules.auth.api.dto.AuthRequests.PasswordResetConfirmRequest;
import com.codemastery.modules.auth.api.dto.AuthRequests.RegisterRequest;
import com.codemastery.modules.auth.api.dto.AuthRequests.PasswordResetRequest;
import com.codemastery.modules.auth.api.dto.AuthResponse;
import com.codemastery.modules.auth.api.dto.AuthResponse.PasswordResetAcknowledgement;
import com.codemastery.modules.auth.api.dto.AuthResponse.PasswordResetCompleted;
import com.codemastery.modules.auth.api.dto.UserResponse;
import com.codemastery.modules.auth.application.service.AuthService;
import com.codemastery.modules.auth.application.service.AuthEmailService;
import com.codemastery.modules.auth.application.service.PasswordResetService;
import com.codemastery.modules.auth.application.service.RefreshSessionService;
import com.codemastery.modules.auth.application.service.RefreshSessionService.IssuedSession;
import com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider;
import com.codemastery.modules.auth.infrastructure.security.RefreshCookieSecurity;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.core.MethodParameter;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;

    private final JwtTokenProvider tokens;

    private final PasswordResetService passwordResets;

    private final RefreshSessionService sessions;

    private final RefreshCookieSecurity cookies;
    private final AuthEmailService emails;

    public AuthController(AuthService auth, JwtTokenProvider tokens, PasswordResetService passwordResets,
                          RefreshSessionService sessions, RefreshCookieSecurity cookies, AuthEmailService emails) {
        this.auth = auth;
        this.tokens = tokens;
        this.passwordResets = passwordResets;
        this.sessions = sessions;
        this.cookies = cookies;
        this.emails = emails;
    }

    /**
     * CT01 login. The JSON representation is unchanged; ADR014 adds a new refresh session,
     * its HttpOnly cookie and the session-bound access JWT. A refresh cookie the browser
     * still holds has its old session revoked (login replacement).
     */
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        var user = auth.authenticate(request.email(), request.password());
        return issued(sessions.start(user, cookies.read(http)));
    }

    /** ADR014 rotation: the cookie is the only credential; failures are the generic 401 and set no cookie. */
    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(HttpServletRequest http) {
        return issued(sessions.rotate(cookies.read(http).orElse(null)));
    }

    /** ADR014 logout: revokes the presented session (and its access JWTs); always deletes the cookie. */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest http) {
        sessions.end(cookies.read(http));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookies.clear().toString()).build();
    }

    private ResponseEntity<AuthResponse> issued(IssuedSession session) {
        var user = session.account();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,
                        cookies.issue(session.refreshToken(), session.refreshExpiresAt(), session.issuedAt()).toString())
                .body(new AuthResponse(tokens.createToken(user.id(), session.sessionId()), "Bearer", 900,
                        UserResponse.from(user)));
    }

    @PostMapping("/register")
    public ResponseEntity<UserResponse> register(@Valid @RequestBody RegisterRequest request) {
        UserResponse result = UserResponse.from(auth.register(request.email(), request.password(), request.displayName(),
                request.challenge(), request.code()));
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(result);
    }

    @PostMapping(path = "/registration-email-requests", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AuthEmailService.VerificationRequested> requestRegistrationEmail(@RequestBody byte[] json) {
        var request=AuthRequests.parseRegistrationEmailRequest(AuthRequests.requireUtf8(json), false);
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).body(emails.request(request.email(), null));
    }

    @PostMapping(path = "/registration-email-resends", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AuthEmailService.VerificationRequested> resendRegistrationEmail(@RequestBody byte[] json) {
        var request=AuthRequests.parseRegistrationEmailRequest(AuthRequests.requireUtf8(json), true);
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).body(emails.request(request.email(), request.challenge()));
    }

    /** CT02-REST: JSON-only public request; other media types are rejected with CT18 415. */
    @PostMapping(path = "/password-reset-requests", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PasswordResetAcknowledgement> requestPasswordReset(@RequestBody byte[] json) {
        PasswordResetRequest request = AuthRequests.parsePasswordResetRequest(AuthRequests.requireUtf8(json));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore())
                .body(new PasswordResetAcknowledgement(
                        passwordResets.requestReset(request.email()).message()));
    }

    /** CT02-REST: JSON-only public confirmation; never authenticates or issues a JWT. */
    @PostMapping(path = "/password-resets", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PasswordResetCompleted> confirmPasswordReset(@RequestBody byte[] json) {
        PasswordResetConfirmRequest request = AuthRequests.parsePasswordResetConfirmRequest(AuthRequests.requireUtf8(json));
        String message = passwordResets.resetPassword(request.token(), request.password()).message();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new PasswordResetCompleted(message));
    }

    /** Also covers shared MVC advice responses before writing register error bodies. */
    @ControllerAdvice
    public static class RegistrationCacheAdvice implements ResponseBodyAdvice<Object> {
        @Override
        public boolean supports(MethodParameter returnType,
                                Class<? extends HttpMessageConverter<?>> converterType) {
            return true;
        }

        @Override
        public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
                                      Class<? extends HttpMessageConverter<?>> converterType,
                                      ServerHttpRequest request, ServerHttpResponse response) {
            String path = request.getURI().getPath();
            if ("/api/auth/registration-email-requests".equals(path) || "/api/auth/registration-email-resends".equals(path)
                    || "/api/auth/register".equals(path) || "/api/auth/login".equals(path)
                    || "/api/auth/refresh".equals(path) || "/api/auth/logout".equals(path)
                    || "/api/auth/password-reset-requests".equals(path)
                    || "/api/auth/password-resets".equals(path)) {
                response.getHeaders().setCacheControl("no-store");
            }
            return body;
        }
    }
}
