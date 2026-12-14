package com.codemastery.modules.auth;

import com.codemastery.common.config.AppConfig;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class AuthEmailSettingsTest {
    private MockEnvironment configured() {
        return new MockEnvironment().withProperty("REGISTRATION_EMAIL_ENABLED", "true")
                .withProperty("REGISTRATION_OTP_SECRET", "ab".repeat(32))
                .withProperty("codemastery.security.jwt.secret", "cd".repeat(32));
    }
    @Test void independentSecretEnablesRegistrationConfiguration() {
        assertTrue(new AppConfig().authEmailSettings(configured()).registrationEnabled());
    }
    @Test void missingKeyClosesRegistrationWithoutAnUnverifiedFallback() {
        assertFalse(new AppConfig().authEmailSettings(new MockEnvironment()
                .withProperty("REGISTRATION_EMAIL_ENABLED", "true")).registrationEnabled());
    }
    @Test void effectiveJwtKeyCannotBeReusedEvenThroughAnotherBinding() {
        assertFalse(new AppConfig().authEmailSettings(configured().withProperty("JWT_SECRET", "ef".repeat(32))
                .withProperty("codemastery.security.jwt.secret", "AB".repeat(32))).registrationEnabled());
    }
    @Test void providerSecretCannotBeReusedAndSettingsAreRedacted() {
        var settings=new AppConfig().authEmailSettings(configured().withProperty("SMTP_PASSWORD", "ab".repeat(32)));
        assertFalse(settings.registrationEnabled()); assertFalse(settings.toString().contains("ab".repeat(32)));
    }
    @Test void effectiveProviderKeyCannotBeReusedEvenThroughAnotherBinding() {
        for (String provider : java.util.List.of("ab".repeat(32), "AB".repeat(32))) {
            var settings = new AppConfig().authEmailSettings(configured()
                    .withProperty("SMTP_PASSWORD", "different-raw-setting")
                    .withProperty("codemastery.security.password-reset.smtp-password", provider));
            assertFalse(settings.registrationEnabled());
        }
    }
    @Test void malformedBudgetDisablesEmailRatherThanBreakingLoginStartup() {
        var settings=new AppConfig().authEmailSettings(configured().withProperty("AUTH_EMAIL_DAILY_LIMIT", "invalid"));
        assertFalse(settings.registrationEnabled()); assertEquals(0,settings.dailyLimit());
    }
}
