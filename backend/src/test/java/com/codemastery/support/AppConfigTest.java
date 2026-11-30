package com.codemastery.support;

import com.codemastery.common.config.AppConfig;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.jdbc.autoconfigure.DataSourceProperties;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.boot.env.YamlPropertySourceLoader;

import static org.junit.jupiter.api.Assertions.*;

class AppConfigTest {

    private static ApplicationContextRunner isolatedRunner() {
        return new ApplicationContextRunner().withInitializer(context -> {
            var sources = context.getEnvironment().getPropertySources();
            sources.remove(org.springframework.core.env.StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
            sources.remove(org.springframework.core.env.StandardEnvironment.SYSTEM_PROPERTIES_PROPERTY_SOURCE_NAME);
        });
    }

    private final ApplicationContextRunner runner = isolatedRunner().withUserConfiguration(AppConfig.class)
            .withPropertyValues("app.quiz.auto-submit.enabled=false", "app.quiz.auto-submit.delay-ms=1000",
                    "app.quiz.auto-submit.batch-size=2", "app.deadline-reminder.enabled=false",
                    "app.deadline-reminder.delay-ms=1000", "app.deadline-reminder.lead-minutes=90",
                    "app.deadline-reminder.batch-size=2");

    @Test
    void quizExpiryInputsAreMandatoryEvenWhenSchedulingIsDisabled() {
        var valid = new java.util.LinkedHashMap<String, String>();
        valid.put("app.quiz.auto-submit.enabled", "false");
        valid.put("app.quiz.auto-submit.delay-ms", "1000");
        valid.put("app.quiz.auto-submit.batch-size", "2");
        valid.put("app.deadline-reminder.enabled", "false");
        valid.put("app.deadline-reminder.delay-ms", "1000");
        valid.put("app.deadline-reminder.lead-minutes", "90");
        valid.put("app.deadline-reminder.batch-size", "2");
        for (String property : List.of("enabled", "delay-ms", "batch-size")) {
            var missing = new java.util.LinkedHashMap<>(valid);
            String key = "app.quiz.auto-submit." + property;
            missing.remove(key);
            isolatedRunner().withUserConfiguration(AppConfig.class)
                    .withPropertyValues(missing.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).toArray(String[]::new))
                    .run(context -> assertNotNull(context.getStartupFailure(), "missing " + key));
        }
        for (String property : List.of("enabled", "delay-ms", "batch-size")) {
            for (String value : property.equals("enabled") ? List.of("", "yes", "1", "TRUE")
                    : List.of("", "0", "-1", "1.0", "2147483648", "+1", "${UNSET}")) {
                runner.withPropertyValues("app.quiz.auto-submit." + property + "=" + value)
                        .run(context -> assertNotNull(context.getStartupFailure(), property + ":" + value));
            }
        }
        runner.withPropertyValues("app.quiz.auto-submit.delay-ms=2147483647", "app.quiz.auto-submit.batch-size=2147483647")
                .run(context -> assertEquals(Integer.MAX_VALUE,
                        context.getBean(AppConfig.QuizExpirySettings.class).batchSize()));
    }

    @Test
    void enabledQuizExpiryRegistersAndActuallyInvokesTheScheduledTask() throws Exception {
        var attempts = org.mockito.Mockito.mock(com.codemastery.modules.assessment.domain.repository.AttemptRepository.class);
        var service = org.mockito.Mockito.mock(com.codemastery.modules.assessment.application.service.AttemptService.class);
        var invoked = new java.util.concurrent.CountDownLatch(1);
        org.mockito.Mockito.when(attempts.findDueUnsubmitted(org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.isNull(), org.mockito.ArgumentMatchers.isNull(), org.mockito.ArgumentMatchers.eq(2)))
                .thenAnswer(call -> { invoked.countDown(); return List.of(); });
        runner.withPropertyValues("app.quiz.auto-submit.enabled=true", "app.quiz.auto-submit.delay-ms=60000")
                .withBean(com.codemastery.modules.assessment.application.scheduler.AttemptAutoSubmitScheduler.class,
                        () -> new com.codemastery.modules.assessment.application.scheduler.AttemptAutoSubmitScheduler(attempts,service,60000,2,java.time.Clock.systemUTC()))
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertEquals(1, context.getBean(org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class)
                            .getScheduledTasks().size());
                    try { assertTrue(invoked.await(5,java.util.concurrent.TimeUnit.SECONDS)); }
                    catch (InterruptedException failure) { Thread.currentThread().interrupt(); fail(failure); }
                });
        runner.run(context -> assertTrue(context.getBeansOfType(
                org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class).isEmpty()));
    }

    @Test
    void deadlineReminderInputsAreExplicitAndEagerIncludingDisabledMode() {
        for (String enabled : List.of("false", "true")) {
            var valid = new java.util.LinkedHashMap<String, String>();
            valid.put("app.quiz.auto-submit.enabled", "false");
            valid.put("app.quiz.auto-submit.delay-ms", "1000");
            valid.put("app.quiz.auto-submit.batch-size", "2");
            valid.put("app.deadline-reminder.enabled", enabled);
            valid.put("app.deadline-reminder.delay-ms", "1000");
            valid.put("app.deadline-reminder.lead-minutes", "90");
            valid.put("app.deadline-reminder.batch-size", "2");
            for (String property : List.of("enabled", "delay-ms", "lead-minutes", "batch-size")) {
                String key = "app.deadline-reminder." + property;
                var missing = new java.util.LinkedHashMap<>(valid);
                missing.remove(key);
                isolatedRunner().withUserConfiguration(AppConfig.class)
                        .withPropertyValues(missing.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).toArray(String[]::new))
                        .run(context -> assertNotNull(context.getStartupFailure(), "missing " + key));
                for (String invalid : property.equals("enabled") ? List.of("", "yes", "1", "TRUE", " false")
                        : List.of("", "0", "-1", "1.0", "2147483648", "+1", " 1", "${UNSET}", "9".repeat(100))) {
                    isolatedRunner().withUserConfiguration(AppConfig.class)
                            .withPropertyValues(valid.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).toArray(String[]::new))
                            .withInitializer(context -> context.getEnvironment().getPropertySources().addFirst(
                                    new org.springframework.core.env.MapPropertySource("invalid-case", java.util.Map.of(key, invalid))))
                            .run(context -> assertNotNull(context.getStartupFailure(), key + ":" + invalid));
                }
            }
        }
        runner.withPropertyValues("app.deadline-reminder.delay-ms=2147483647",
                "app.deadline-reminder.lead-minutes=2147483647", "app.deadline-reminder.batch-size=2147483647")
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    var settings = context.getBean(AppConfig.DeadlineReminderSettings.class);
                    assertEquals(Integer.MAX_VALUE, settings.delayMs());
                    assertEquals(Integer.MAX_VALUE, settings.leadMinutes());
                    assertEquals(Integer.MAX_VALUE, settings.batchSize());
                });
    }

    @Test
    void reminderEnvironmentInputsBindThroughTheProductionYaml() throws Exception {
        var source = new YamlPropertySourceLoader().load("production", new ClassPathResource("application.yml")).getFirst();
        isolatedRunner().withUserConfiguration(AppConfig.class)
                .withInitializer(context -> context.getEnvironment().getPropertySources().addLast(source))
                .withPropertyValues("APP_QUIZ_AUTO_SUBMIT_ENABLED=false", "APP_QUIZ_AUTO_SUBMIT_DELAY_MS=1000",
                        "APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE=2", "APP_DEADLINE_REMINDER_ENABLED=false",
                        "APP_DEADLINE_REMINDER_DELAY_MS=17", "APP_DEADLINE_REMINDER_LEAD_MINUTES=19",
                        "APP_DEADLINE_REMINDER_BATCH_SIZE=23")
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertEquals(new AppConfig.DeadlineReminderSettings(false, 17, 19, 23),
                            context.getBean(AppConfig.DeadlineReminderSettings.class));
                    assertNull(context.getEnvironment().getProperty("codemastery.interaction.deadline-reminder.fixed-delay"));
                });
    }

    @Test
    void schedulerFlagsAreIndependentAndBlockedRemindersCannotDelayQuizExpiry() {
        for (boolean reminderEnabled : List.of(false, true)) for (boolean quizEnabled : List.of(false, true)) {
            var assignments = org.mockito.Mockito.mock(com.codemastery.modules.assessment.application.service.AssignmentService.class);
            var attempts = org.mockito.Mockito.mock(com.codemastery.modules.assessment.domain.repository.AttemptRepository.class);
            var reminderEntered = new java.util.concurrent.CountDownLatch(1);
            var releaseReminder = new java.util.concurrent.CountDownLatch(1);
            var independentQuizPasses = new java.util.concurrent.CountDownLatch(2);
            var quizEntered = new java.util.concurrent.CountDownLatch(1);
            var pools = new java.util.ArrayList<java.util.concurrent.ScheduledThreadPoolExecutor>();
            org.mockito.Mockito.when(assignments.findReminderCandidates(org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.isNull(), org.mockito.ArgumentMatchers.eq(2)))
                    .thenAnswer(call -> {
                        reminderEntered.countDown();
                        assertTrue(releaseReminder.await(15, java.util.concurrent.TimeUnit.SECONDS));
                        return List.of();
                    });
            org.mockito.Mockito.when(attempts.findDueUnsubmitted(org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.isNull(), org.mockito.ArgumentMatchers.isNull(), org.mockito.ArgumentMatchers.eq(2)))
                    .thenAnswer(call -> {
                        quizEntered.countDown();
                        if (reminderEntered.getCount() == 0 && releaseReminder.getCount() == 1) independentQuizPasses.countDown();
                        return List.of();
                    });
            runner.withPropertyValues("app.deadline-reminder.enabled=" + reminderEnabled,
                            "app.quiz.auto-submit.enabled=" + quizEnabled,
                            "app.deadline-reminder.delay-ms=25", "app.quiz.auto-submit.delay-ms=25")
                    .withUserConfiguration(com.codemastery.modules.interaction.application.scheduler.DeadlineReminderScheduler.class,
                            com.codemastery.modules.assessment.application.scheduler.AttemptAutoSubmitScheduler.class)
                    .withBean(com.codemastery.modules.assessment.application.service.AssignmentService.class, () -> assignments)
                    .withBean(com.codemastery.modules.assessment.domain.repository.AttemptRepository.class, () -> attempts)
                    .withBean(com.codemastery.modules.assessment.application.service.AttemptService.class,
                            () -> org.mockito.Mockito.mock(com.codemastery.modules.assessment.application.service.AttemptService.class))
                    .withBean(com.codemastery.modules.course.application.service.EnrollmentService.class,
                            () -> org.mockito.Mockito.mock(com.codemastery.modules.course.application.service.EnrollmentService.class))
                    .withBean(com.codemastery.modules.course.application.service.CourseCatalogueService.class,
                            () -> org.mockito.Mockito.mock(com.codemastery.modules.course.application.service.CourseCatalogueService.class))
                    .withBean(com.codemastery.modules.interaction.application.service.NotificationService.class,
                            () -> org.mockito.Mockito.mock(com.codemastery.modules.interaction.application.service.NotificationService.class))
                    .withBean(org.springframework.transaction.PlatformTransactionManager.class,
                            () -> org.mockito.Mockito.mock(org.springframework.transaction.PlatformTransactionManager.class))
                    .run(context -> {
                        try {
                            assertNull(context.getStartupFailure());
                            int count = (reminderEnabled ? 1 : 0) + (quizEnabled ? 1 : 0);
                            assertEquals(count, context.getBeansOfType(org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler.class).size());
                            if (count == 0) assertTrue(context.getBeansOfType(org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class).isEmpty());
                            else assertEquals(count, context.getBean(org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class).getScheduledTasks().size());
                            for (var scheduler : context.getBeansOfType(org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler.class).values()) {
                                assertEquals(1, scheduler.getScheduledThreadPoolExecutor().getCorePoolSize());
                                pools.add(scheduler.getScheduledThreadPoolExecutor());
                            }
                            if (reminderEnabled) assertTrue(reminderEntered.await(5, java.util.concurrent.TimeUnit.SECONDS));
                            else org.mockito.Mockito.verifyNoInteractions(assignments);
                            if (quizEnabled) assertTrue(quizEntered.await(5, java.util.concurrent.TimeUnit.SECONDS));
                            else org.mockito.Mockito.verifyNoInteractions(attempts);
                            if (reminderEnabled && quizEnabled) assertTrue(independentQuizPasses.await(5, java.util.concurrent.TimeUnit.SECONDS),
                                    "quiz must keep running while the reminder pass is blocked");
                        } catch (InterruptedException failure) {
                            Thread.currentThread().interrupt(); fail(failure);
                        } finally { releaseReminder.countDown(); }
                    });
            for (var pool : pools) {
                assertTrue(pool.isShutdown());
                try { assertTrue(pool.awaitTermination(5, java.util.concurrent.TimeUnit.SECONDS)); }
                catch (InterruptedException failure) { Thread.currentThread().interrupt(); fail(failure); }
            }
        }
    }

    static String ephemeralKey() {
        byte[] key = new byte[32];
        new SecureRandom().nextBytes(key);
        return HexFormat.of().formatHex(key);
    }

    @Test
    void unusedOptionalSettingsDoNotRequireSecretsOrIntegrations() {
        runner.run(context -> {
            assertNull(context.getStartupFailure());
            assertFalse(context.getBeanFactory().containsSingleton("jwtSettings"));
            assertFalse(context.getBeanFactory().containsSingleton("corsSettings"));
            assertThrows(RuntimeException.class, () -> context.getBean(AppConfig.JwtSettings.class));
        });
    }

    @Test
    void consumesApprovedJwtAndNeverPrintsSecret() {
        String key = ephemeralKey();
        runner.withPropertyValues("codemastery.security.jwt.secret=" + key).run(context -> {
            var settings = context.getBean(AppConfig.JwtSettings.class);
            assertEquals(Duration.ofMinutes(15), settings.expiration());
            assertEquals("codemastery", settings.issuer());
            assertEquals("codemastery-api", settings.audience());
            assertArrayEquals(HexFormat.of().parseHex(key), settings.decodedSecret());
            assertFalse(settings.toString().contains(key));
        });
    }

    @Test
    void validatesKeyLengthAlphabetAndFixedIssuerWithoutDisclosingValues() {
        String key = ephemeralKey();
        for (String invalidKey : List.of(key.substring(2), key + "00", "z".repeat(64))) {
            runner.withPropertyValues("codemastery.security.jwt.secret=" + invalidKey).run(context -> {
                Throwable failure = assertThrows(RuntimeException.class,
                        () -> context.getBean(AppConfig.JwtSettings.class));
                for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
                    assertFalse(String.valueOf(cause.getMessage()).contains(invalidKey));
                }
            });
        }
        runner.withPropertyValues("codemastery.security.jwt.secret=" + key,
                "codemastery.security.jwt.issuer=another-issuer").run(context ->
                assertThrows(RuntimeException.class, () -> context.getBean(AppConfig.JwtSettings.class)));
        runner.withPropertyValues("codemastery.security.jwt.secret=" + key.toUpperCase(java.util.Locale.ROOT))
                .run(context -> assertArrayEquals(HexFormat.of().parseHex(key),
                        context.getBean(AppConfig.JwtSettings.class).decodedSecret()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "<SET_ME_LONG_RANDOM_SECRET>", "not-hex", "${JWT_SECRET}", "placeholder"})
    void rejectsConsumedMissingPlaceholderOrInvalidKey(String value) {
        runner.withPropertyValues("codemastery.security.jwt.secret=" + value).run(context ->
                assertThrows(RuntimeException.class, () -> context.getBean(AppConfig.JwtSettings.class)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"PT1H", "PT0S", "PT14M", "PT16M", "nonsense", ""})
    void rejectsOtherJwtLifetimesWithoutChangingPolicy(String value) {
        runner.withPropertyValues("codemastery.security.jwt.secret=" + ephemeralKey(),
                "codemastery.security.jwt.expiration=" + value).run(context ->
                assertThrows(RuntimeException.class, () -> context.getBean(AppConfig.JwtSettings.class)));
    }

    @Test
    void eagerConsumerFailsDuringInitialization() {
        runner.withUserConfiguration(JwtConsumer.class).run(context -> assertNotNull(context.getStartupFailure()));
    }

    @Configuration(proxyBeanMethods = false)
    static class JwtConsumer {
        @Bean
        Object consumesJwt(AppConfig.JwtSettings settings) {
            return new Object();
        }
    }

    @Test
    void loadsExistingYamlAndUsesApprovedDefaultWhileLeavingStorageUnused() throws Exception {
        var sources = new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"));
        runner.withInitializer(context -> context.getEnvironment().getPropertySources().addLast(sources.getFirst()))
                .withPropertyValues("JWT_SECRET=" + ephemeralKey()).run(context -> {
                    assertNull(context.getStartupFailure());
                    assertEquals(Duration.ofMinutes(15), context.getBean(AppConfig.JwtSettings.class).expiration());
                    assertEquals(List.of("http://localhost:5173"),
                            context.getBean(AppConfig.CorsSettings.class).allowedOrigins());
                });
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "*", "http://*.example.test", "https://example.test/path",
            "https://user@example.test", "https://example.test?query", "https://example.test#fragment",
            "http://localhost:0", "http://localhost:65536", "not-a-url", "http://localhost:5173,"})
    void rejectsMalformedConsumedCorsOrigins(String value) {
        runner.withPropertyValues("codemastery.security.cors.allowed-origins=" + value).run(context ->
                assertThrows(RuntimeException.class, () -> context.getBean(AppConfig.CorsSettings.class)));
    }

    @Test
    void allowsExplicitOriginListAndSchedulerFalseWithoutEnforcingCors() {
        runner.withPropertyValues("codemastery.security.cors.allowed-origins=http://localhost:5173, https://app.example.test",
                "codemastery.scheduling.enabled=false").run(context -> {
                    assertEquals(List.of("http://localhost:5173", "https://app.example.test"),
                            context.getBean(AppConfig.CorsSettings.class).allowedOrigins());
                    assertFalse(context.getBean(AppConfig.SchedulingSettings.class).enabled());
                });
    }

    @Test
    void rejectsInvalidConsumedSchedulerFlag() {
        runner.withPropertyValues("codemastery.scheduling.enabled=not-a-boolean").run(context ->
                assertThrows(RuntimeException.class, () -> context.getBean(AppConfig.SchedulingSettings.class)));
    }

    @Test
    void datasourceValidationAcceptsTestcontainerStyleOverrides() {
        datasource("jdbc:postgresql://localhost:51321/test?loggerLevel=OFF", "test", "ephemeral")
                .run(context -> assertNull(context.getStartupFailure()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"jdbc:postgresql://localhost:0/demo", "jdbc:postgresql://localhost:65536/demo",
            "jdbc:postgresql://localhost/", "jdbc:postgresql://<SET_ME>:5432/demo", "jdbc:h2:mem:test",
            "jdbc:postgresql://${DB_HOST}/demo"})
    void rejectsInvalidActiveDatasource(String url) {
        datasource(url, "test", "ephemeral").run(context -> assertNotNull(context.getStartupFailure()));
    }

    @Test
    void rejectsMissingAndPlaceholderActiveDatabaseCredentials() {
        datasource("jdbc:postgresql://localhost:5432/test", "test", "<SET_ME_STRONG_PASSWORD>")
                .run(context -> assertNotNull(context.getStartupFailure()));
        datasource("jdbc:postgresql://localhost:5432/test", "", "")
                .run(context -> assertNotNull(context.getStartupFailure()));
    }

    @Test
    void validatesRealBootDatasourceBindingWithoutOpeningAConnection() {
        runner.withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class))
                .withPropertyValues("spring.datasource.url=jdbc:postgresql://localhost:5432/test",
                        "spring.datasource.username=test", "spring.datasource.password=runtime-only")
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertNotNull(context.getBean(javax.sql.DataSource.class));
                });
        runner.withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class))
                .withPropertyValues("spring.datasource.url=jdbc:postgresql://localhost:5432/test",
                        "spring.datasource.username=test", "spring.datasource.password=<SET_ME_STRONG_PASSWORD>")
                .run(context -> assertNotNull(context.getStartupFailure()));
    }

    @Test
    void datasourceValidationDoesNotInventPasswordCharacterPolicy() {
        datasource("jdbc:postgresql://localhost:5432/test", "test", "runtime<special>characters")
                .run(context -> assertNull(context.getStartupFailure()));
    }

    @Test
    void rejectsInvalidEffectiveHikariOverride() {
        runner.withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class))
                .withPropertyValues("spring.datasource.url=jdbc:postgresql://localhost:5432/test",
                        "spring.datasource.username=test", "spring.datasource.password=runtime-only",
                        "spring.datasource.hikari.password=<SET_ME_STRONG_PASSWORD>")
                .run(context -> assertNotNull(context.getStartupFailure()));
    }

    private ApplicationContextRunner datasource(String url, String username, String password) {
        return runner.withUserConfiguration(DatasourceConsumer.class).withPropertyValues(
                "spring.datasource.url=" + url, "spring.datasource.username=" + username,
                "spring.datasource.password=" + password);
    }

    @Configuration(proxyBeanMethods = false)
    static class DatasourceConsumer {
        @Bean
        DataSourceProperties dataSourceProperties(Environment environment) {
            var properties = new DataSourceProperties();
            properties.setUrl(environment.getProperty("spring.datasource.url"));
            properties.setUsername(environment.getProperty("spring.datasource.username"));
            properties.setPassword(environment.getProperty("spring.datasource.password"));
            return properties;
        }
    }
}
