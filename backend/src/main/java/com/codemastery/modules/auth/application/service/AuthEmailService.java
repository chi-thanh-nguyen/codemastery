package com.codemastery.modules.auth.application.service;

import com.codemastery.common.config.AppConfig.AuthEmailSettings;
import com.codemastery.common.config.AppConfig.PasswordResetActivation;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.auth.domain.repository.AuthEmailRepository;
import com.codemastery.modules.auth.domain.repository.AuthEmailRepository.Challenge;
import com.codemastery.modules.auth.domain.repository.UserRepository;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.annotation.PreDestroy;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.NotNull;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.concurrent.*;
import java.util.function.Supplier;

/** Two fixed Auth email purposes; no durable plaintext message or automatic SMTP replay. */
@Service
public class AuthEmailService {
    public static final String ACK = "If registration is available, a verification code will be sent. Check your inbox.";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final AuthEmailRepository state;
    private final UserRepository users;
    private final AuthEmailSettings settings;
    private final PasswordResetActivation activation;
    private final RegistrationEmailDelivery delivery;
    private final Validator validator;
    private final TransactionTemplate transactions;
    private final MeterRegistry meters;
    private final Clock clock;
    private final Executor executor;

    @Autowired
    public AuthEmailService(AuthEmailRepository state, UserRepository users, AuthEmailSettings settings,
                            PasswordResetActivation activation, RegistrationEmailDelivery delivery,
                            Validator validator, PlatformTransactionManager manager, MeterRegistry meters) {
        this(state, users, settings, activation, delivery, validator, manager, meters, Clock.systemUTC(),
                new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(64), task -> {
                    Thread t = new Thread(task, "auth-registration-email"); t.setDaemon(true); return t;
                }, new ThreadPoolExecutor.AbortPolicy()));
    }
    public AuthEmailService(AuthEmailRepository state, UserRepository users, AuthEmailSettings settings,
                            PasswordResetActivation activation, RegistrationEmailDelivery delivery,
                            Validator validator, PlatformTransactionManager manager, MeterRegistry meters,
                            Clock clock, Executor executor) {
        this.state=state; this.users=users; this.settings=settings; this.activation=activation;
        this.delivery=delivery; this.validator=validator; this.transactions=new TransactionTemplate(manager);
        this.meters=meters; this.clock=clock; this.executor=executor;
    }
    public VerificationRequested request(String email, String previousHandle) {
        String canonical = canonical(email);
        String handle = previousHandle == null ? randomHandle() : requireHandle(previousHandle);
        requireActive();
        Instant queued = clock.instant();
        try {
            executor.execute(() -> {
                if (clock.instant().isAfter(queued.plusSeconds(30))) { metric("stale"); return; }
                try { issue(canonical, handle, previousHandle != null); }
                catch (RuntimeException failure) { metric("failed"); }
            });
        } catch (RejectedExecutionException full) { metric("rejected"); }
        return new VerificationRequested(ACK, handle, 60);
    }
    private void issue(String email, String handle, boolean resend) {
        RegistrationEmail message = transactions.execute(tx -> {
            state.lockEmail(email);
            Instant now = clock.instant();
            state.cleanup(now);
            if (users.findByEmail(email).isPresent()) return null;
            byte[] id = hash(handle);
            Challenge c = state.challenge(id).orElse(null);
            if (resend && (c == null || !c.email().equals(email) || c.failures()>=5 || c.sends()>=3
                    || now.isBefore(c.issued().plusSeconds(60)) || !now.isBefore(c.deadline()))) return null;
            if (!resend && (c != null || state.activeChallenges(email, now)>=3)) return null;
            if (!state.admit(hash("registration-send:"+email), now.truncatedTo(ChronoUnit.DAYS), 5)
                    || !state.admit(hash("registration-send-hour:"+email), now.truncatedTo(ChronoUnit.HOURS), 3)
                    || !reserve(false, now)) {
                tx.setRollbackOnly(); // A declined send must not spend an earlier allowance.
                return null;
            }
            Instant deadline = resend ? c.deadline() : now.plusSeconds(1800);
            Instant expiry = now.plusSeconds(600).isBefore(deadline) ? now.plusSeconds(600) : deadline;
            String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
            byte[] digest = digest(handle, email, code);
            if (resend) state.reissue(id, digest, now, expiry);
            else state.insert(new Challenge(id, email, digest, now, now, expiry, deadline, 1, 0));
            return new RegistrationEmail(email, code);
        });
        // SMTP runs only after commit, with no database locks. Any failure/unknown acceptance
        // leaves the reserved budget and capability committed; a deliberate resend is required.
        if (message != null) { delivery.send(message); metric("submitted"); }
    }

    /** Wrong-attempt accounting commits before the public error is raised. Creation and consumption are atomic. */
    public <T> T createVerified(String email, String handle, String code, Supplier<T> create) {
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Registration requires its own transaction boundary.");
        requireActive();
        String canonical = canonical(email);
        requireHandle(handle);
        if (code == null || !code.matches("[0-9]{6}")) throw invalidProof();
        byte[] id=hash(handle), candidate=digest(handle,canonical,code), limitKey=hash("registration-verify:"+canonical);
        record Result<T>(boolean valid, T value) {}
        Result<T> result = transactions.execute(tx -> {
            state.lockEmail(canonical);
            Instant now=clock.instant();
            Challenge c=state.challenge(id).orElse(null);
            // MAC and fixed-length comparison run even for an absent/foreign proof. BCrypt stays proof-gated.
            boolean matches=MessageDigest.isEqual(candidate,c==null?new byte[32]:c.code()) && c!=null && c.email().equals(canonical);
            boolean admitted=state.recordVerificationAttempt(id,canonical,now,limitKey,now.truncatedTo(ChronoUnit.HOURS),matches);
            if (!admitted || !matches) return new Result<T>(false, null);
            T account=create.get();
            state.consumeEmail(canonical);
            return new Result<>(true, account);
        });
        if (result==null || !result.valid()) throw invalidProof();
        return result.value();
    }

    /** Called inside recovery's User-first transaction, before replacing any valid token. */
    public boolean reserveRecovery(String email, Instant now) {
        if (settings.dailyLimit() == 0) {
            meters.counter("auth.email.quota.rejected", "purpose", "recovery").increment();
            return false;
        }
        state.cleanup(now);
        return state.admit(hash("recovery-send:"+email), now.truncatedTo(ChronoUnit.DAYS), 6) && reserve(true, now);
    }
    private boolean reserve(boolean recovery, Instant now) {
        boolean admitted=state.reserve(LocalDate.ofInstant(now, ZoneOffset.UTC), recovery, settings.dailyLimit(),
                settings.monthlyLimit(), settings.recoveryDailyReserve(), settings.recoveryMonthlyReserve());
        if (!admitted) meters.counter("auth.email.quota.rejected", "purpose", recovery ? "recovery" : "registration").increment();
        return admitted;
    }
    private void requireActive() {
        if (!settings.registrationEnabled() || !activation.isActive())
            throw BusinessRuleException.withPublicDetail(HttpStatus.SERVICE_UNAVAILABLE,
                    "Registration verification unavailable.", "Account registration is temporarily unavailable. Try again later.");
    }
    private String canonical(String email) {
        String value=email==null ? null : email.strip().toLowerCase(Locale.ROOT);
        if (!validator.validate(new EmailInput(value)).isEmpty() || email==null || email.chars().anyMatch(c->c>127))
            throw new BusinessRuleException("Invalid email request.");
        return value;
    }
    private byte[] digest(String handle, String email, String code) {
        try {
            Mac mac=Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(HexFormat.of().parseHex(settings.otpSecret()), "HmacSHA256"));
            return mac.doFinal(("registration\0"+handle+"\0"+email+"\0"+code).getBytes(StandardCharsets.UTF_8));
        } catch (java.security.GeneralSecurityException failure) { throw new IllegalStateException("Required MAC unavailable."); }
    }
    private static byte[] hash(String value) {
        try { return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)); }
        catch (java.security.NoSuchAlgorithmException failure) { throw new IllegalStateException("Required digest unavailable."); }
    }
    private static String randomHandle() {
        byte[] bytes=new byte[32]; RANDOM.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
    private static String requireHandle(String value) {
        if (value==null || !value.matches("[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]")) throw invalidProof();
        return value;
    }
    private static BusinessRuleException invalidProof() {
        return BusinessRuleException.withPublicDetail("Invalid registration proof.", "Verification code is invalid or expired. Request a new code if needed.");
    }
    private void metric(String outcome) { meters.counter("auth.email.registration", "outcome", outcome).increment(); }
    @PreDestroy void close() { if (executor instanceof ThreadPoolExecutor pool) pool.shutdownNow(); }
    public interface RegistrationEmailDelivery { void send(RegistrationEmail email); }
    public record RegistrationEmail(String recipient, String code) {
        @Override public String toString() { return "RegistrationEmail[redacted]"; }
    }
    public record VerificationRequested(String message, String challenge, int retryAfterSeconds) {
        @Override public String toString() { return "VerificationRequested[redacted]"; }
    }
    private record EmailInput(@NotNull @Email @Pattern(regexp="[!-~]+") String email) {}
}
