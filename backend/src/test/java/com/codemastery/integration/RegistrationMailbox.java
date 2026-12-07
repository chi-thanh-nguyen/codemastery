package com.codemastery.integration;

import com.codemastery.modules.auth.application.service.AuthEmailService.RegistrationEmail;
import com.codemastery.modules.auth.application.service.AuthEmailService.RegistrationEmailDelivery;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import java.util.concurrent.*;

/** Test mailbox, never a verification bypass: tests obtain the actual generated OTP. */
@TestConfiguration(proxyBeanMethods=false)
public class RegistrationMailbox {
    public static final ConcurrentMap<String, BlockingQueue<String>> CODES = new ConcurrentHashMap<>();
    @Bean @Primary RegistrationEmailDelivery registrationMailboxDelivery() {
        return message -> CODES.computeIfAbsent(message.recipient(), ignored -> new LinkedBlockingQueue<>()).add(message.code());
    }
    public static String await(String email) throws InterruptedException {
        String code=CODES.computeIfAbsent(email.strip().toLowerCase(java.util.Locale.ROOT), ignored -> new LinkedBlockingQueue<>()).poll(15, TimeUnit.SECONDS);
        if (code==null) throw new AssertionError("No verification email reached the isolated test mailbox.");
        return code;
    }
}
