package com.codemastery.integration;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import com.codemastery.modules.auth.api.dto.AuthRequests.LoginRequest;
import com.codemastery.modules.auth.api.dto.AuthRequests.PasswordResetRequest;
import com.codemastery.modules.auth.api.dto.AuthRequests.RegisterRequest;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider;
import com.codemastery.modules.auth.application.service.RefreshSessionService;
import com.codemastery.modules.auth.application.service.PasswordResetService.ResetEmailDelivery;
import com.codemastery.modules.auth.api.dto.AuthRequests;
import com.codemastery.modules.auth.application.service.PasswordResetService.ResetEmailMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.filter.DelegatingFilterProxy;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.context.ApplicationEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.context.PayloadApplicationEvent;
import org.springframework.context.event.ApplicationEventMulticaster;
import org.springframework.mock.http.MockHttpInputMessage;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerAdapter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/** Actual registration, login rejection and persistence over the configured Auth stack. */
@Import({AuthorizationIntegrationTest.RequiredDependencyHealth.class, RegistrationMailbox.class})
class AuthorizationIntegrationTest extends AbstractIntegrationTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final BCryptPasswordEncoder PASSWORDS =
            new BCryptPasswordEncoder(BCryptPasswordEncoder.BCryptVersion.$2B, 14);
    private static final String JWT_SECRET = ephemeralSecret();
    private static final String OTP_SECRET = ephemeralSecret();
    /** Test-only contributor proving a DOWN dependency is aggregated, not concealed, by the probe. */
    private static final AtomicReference<Health> REQUIRED_DEPENDENCY = new AtomicReference<>(Health.up().build());

    @TestConfiguration(proxyBeanMethods = false)
    static class RequiredDependencyHealth {
        @Bean
        HealthIndicator requiredDependencyHealthIndicator() {
            return REQUIRED_DEPENDENCY::get;
        }
    }

    @Autowired
    private WebApplicationContext context;

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("accountJsonConverter")
    private HttpMessageConverter<Object> accountConverter;

    private MockMvc mvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private JwtTokenProvider tokens;

    @Autowired
    private javax.sql.DataSource dataSource;

    // Reset only after the real asynchronous FIFO has settled, including failed test bodies.
    @MockitoBean(reset = org.springframework.test.context.bean.override.mockito.MockReset.NONE)
    private ResetEmailDelivery resetEmailDelivery;

    @Autowired
    private com.codemastery.modules.auth.application.service.AuthService authService;

    @Autowired
    private RefreshSessionService refreshSessions;

    @Autowired
    private com.codemastery.modules.auth.domain.repository.UserRepository userRepository;

    @Autowired
    private org.springframework.transaction.PlatformTransactionManager transactionManager;

    private final Set<String> testEmails = ConcurrentHashMap.newKeySet();

    @BeforeEach
    void configureMockMvcWithProductionSecurityChain() {
        mvc = webAppContextSetup(context)
                .addFilters(new DelegatingFilterProxy("springSecurityFilterChain", context))
                .build();
    }

    private static String ephemeralSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    @DynamicPropertySource
    static void provideEphemeralJwtSecret(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> JWT_SECRET);
        registry.add("REGISTRATION_EMAIL_ENABLED", () -> "true");
        registry.add("REGISTRATION_OTP_SECRET", () -> OTP_SECRET);
        registry.add("AUTH_EMAIL_DAILY_LIMIT", () -> "100000");
        registry.add("AUTH_EMAIL_MONTHLY_LIMIT", () -> "10000000");
        registry.add("AUTH_EMAIL_RECOVERY_DAILY_RESERVE", () -> "1000");
        registry.add("AUTH_EMAIL_RECOVERY_MONTHLY_RESERVE", () -> "10000");
        // F02 forces 11 concurrent issuance transactions plus one lock holder.
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "20");
    }

    @AfterEach
    void cleanCommittedUsersAndSecurityContext() {
        try {
            releaseResources(this::settleRegistrationWork, this::settleRecoveryWork);
            cleanupSharedPostgresql(() -> {
                org.mockito.Mockito.reset(resetEmailDelivery);
                for (String email : testEmails) {
                    jdbc.update("DELETE FROM public.registration_challenges WHERE email=?", email);
                    RegistrationMailbox.CODES.remove(email);
                    jdbc.update("DELETE FROM public.password_reset_tokens WHERE user_id IN "
                            + "(SELECT id FROM public.users WHERE email = ?)", email);
                    jdbc.update("DELETE FROM public.refresh_tokens WHERE session_id IN (SELECT s.id FROM "
                            + "public.refresh_sessions s JOIN public.users u ON u.id = s.user_id WHERE u.email = ?)", email);
                    jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id IN "
                            + "(SELECT id FROM public.users WHERE email = ?)", email);
                    jdbc.update("DELETE FROM public.users WHERE email = ?", email);
                }
                testEmails.clear();
            });
        } finally {
            REQUIRED_DEPENDENCY.set(Health.up().build());
            SecurityContextHolder.clearContext();
        }
    }

    // Retain ownership while the context is open: quarantine may close it before another cleanup.
    private java.util.concurrent.ExecutorService recoveryWorker;

    @Autowired
    void retainRecoveryWorker(com.codemastery.modules.auth.application.service.PasswordResetService bean) {
        Object service = org.springframework.test.util.AopTestUtils.getUltimateTargetObject(bean);
        recoveryWorker = (java.util.concurrent.ExecutorService)
                org.springframework.test.util.ReflectionTestUtils.getField(service, "executor");
    }

    private java.util.concurrent.ExecutorService registrationWorker;
    @Autowired void retainRegistrationWorker(com.codemastery.modules.auth.application.service.AuthEmailService bean) {
        Object service=org.springframework.test.util.AopTestUtils.getUltimateTargetObject(bean);
        registrationWorker=(java.util.concurrent.ExecutorService)org.springframework.test.util.ReflectionTestUtils.getField(service,"executor");
    }
    private void settleRegistrationWork() {
        RegistrationMailbox.settle(registrationWorker,java.time.Duration.ofSeconds(20),
                () -> ((org.springframework.context.ConfigurableApplicationContext)context).close());
    }

    private void settleRecoveryWork() {
        settleRecoveryWorker(recoveryWorker, java.time.Duration.ofSeconds(20),
                () -> ((org.springframework.context.ConfigurableApplicationContext) context).close());
    }

    /** A completed queue marker proves the entire previous runnable returned, unlike a delivery latch. */
    private static void settleRecoveryWorker(java.util.concurrent.ExecutorService worker,
                                             java.time.Duration budget, Runnable quarantine) {
        boolean interrupted = Thread.interrupted();
        try {
            if (isolationLoss() != null) {
                // Release even an already quarantined context; never submit more work or reset mocks.
                releaseResources(quarantine, () -> shutdownWorkers(worker));
                return;
            }
            settleReusableRecoveryWorker(worker, budget, quarantine);
        } finally {
            if (interrupted) Thread.currentThread().interrupt();
        }
    }

    private static void settleReusableRecoveryWorker(java.util.concurrent.ExecutorService worker,
                                                      java.time.Duration budget, Runnable quarantine) {
        boolean interrupted = false;
        try {
            var marker = worker.submit(() -> { });
            long deadline = System.nanoTime() + budget.toNanos();
            while (true) {
                try {
                    marker.get(Math.max(0, deadline - System.nanoTime()), TimeUnit.NANOSECONDS);
                    return;
                } catch (InterruptedException signal) { interrupted = true; }
            }
        } catch (Exception failure) {
            var loss = new IllegalStateException("Recovery worker settlement unproved; context quarantined", failure);
            recordIsolationLoss(loss);
            try { releaseResources(quarantine, () -> shutdownWorkers(worker)); }
            catch (RuntimeException | Error secondary) { loss.addSuppressed(secondary); }
            throw loss;
        } finally {
            if (interrupted) Thread.currentThread().interrupt();
        }
    }

    @Test
    void registrationPersistsCanonicalLearnerAndVerifiableBcryptHash() throws Exception {
        String email = newEmail();
        String password = syntheticPassword();
        testEmails.add(email);

        MvcResult result = register(Map.of(
                "email", "  " + email.toUpperCase(Locale.ROOT) + "\t",
                "password", password,
                "displayName", "  QA01 Synthetic Learner  "))
                .andExpect(status().isCreated())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.displayName").value("QA01 Synthetic Learner"))
                .andExpect(jsonPath("$.role").value("Learner"))
                .andExpect(jsonPath("$.accessToken").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andReturn();

        JsonNode response = JSON.readTree(result.getResponse().getContentAsString());
        UUID id = UUID.fromString(response.get("id").asString());
        assertEquals(1L, userCount(email));
        assertEquals(email, jdbc.queryForObject(
                "SELECT email FROM public.users WHERE id = ?", String.class, id));
        assertEquals("QA01 Synthetic Learner", jdbc.queryForObject(
                "SELECT display_name FROM public.users WHERE id = ?", String.class, id));
        assertEquals("learner", jdbc.queryForObject(
                "SELECT role FROM public.users WHERE id = ?", String.class, id));
        assertEquals("active", jdbc.queryForObject(
                "SELECT account_status FROM public.users WHERE id = ?", String.class, id));

        String storedHash = jdbc.queryForObject(
                "SELECT password_hash FROM public.users WHERE id = ?", String.class, id);
        assertTrue(storedHash.startsWith("$2b$14$"));
        assertNotEquals(password, storedHash);
        assertTrue(PASSWORDS.matches(password, storedHash));
    }

    @Test
    void registrationRejectsUnpairedSurrogateDisplayNameWithoutPersistence() throws Exception {
        String email = newEmail();
        testEmails.add(email);
        // Send the ASCII JSON escape itself; constructing request bytes from an unpaired
        // Java surrogate would replace it before the production JSON decoder sees it.
        String json = proofJson(email, syntheticPassword(), "Synthetic Learner")
                .replace("Synthetic Learner", "Synthetic \\ud800");
        MvcResult result = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json)).andReturn();
        List<String> stored = jdbc.queryForList(
                "SELECT display_name FROM public.users WHERE email=?", String.class, email);
        org.junit.jupiter.api.Assertions.assertAll(
                () -> assertEquals(400, result.getResponse().getStatus()),
                () -> assertTrue(stored.isEmpty(), "Invalid display names must not create an account"),
                () -> {
                    if (!stored.isEmpty()) {
                        assertEquals("Synthetic " + (char) 0xD800, stored.getFirst(),
                                "An accepted display name must never be silently replaced in PostgreSQL");
                    }
                });
    }

    @Test
    void registrationRejectsNonShortestUtf8WithoutPersistence() throws Exception {
        String email = newEmail();
        testEmails.add(email);
        String[] parts = proofJson(email, syntheticPassword(), "Synthetic #").split("#", -1);
        assertEquals(2, parts.length);
        byte[] prefix = parts[0].getBytes(StandardCharsets.UTF_8);
        byte[] suffix = parts[1].getBytes(StandardCharsets.UTF_8);
        byte[] json = java.nio.ByteBuffer.allocate(prefix.length + 2 + suffix.length)
                .put(prefix).put((byte) 0xC1).put((byte) 0xA1).put(suffix).array();
        // C1 A1 is an invalid non-shortest encoding of 'a'. Jackson's byte parser
        // accepts it unless the HTTP boundary validates UTF-8 before deserialization.
        MvcResult result = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json)).andReturn();
        org.junit.jupiter.api.Assertions.assertAll(
                () -> assertEquals(400, result.getResponse().getStatus()),
                () -> assertEquals("no-store", result.getResponse().getHeader("Cache-Control")),
                () -> assertEquals(0L, userCount(email)));
    }

    @Test
    void loginRejectsNonShortestUtf8WithoutIssuingSession() throws Exception {
        String email = newEmail();
        String password = "a".repeat(15);
        testEmails.add(email);
        register(Map.of("email", email, "password", password, "displayName", "Synthetic Learner"))
                .andExpect(status().isCreated());
        UUID userId = jdbc.queryForObject("SELECT id FROM public.users WHERE email = ?", UUID.class, email);
        byte[] prefix = ("{\"email\":\"" + email + "\",\"password\":\"" + "a".repeat(14))
                .getBytes(StandardCharsets.UTF_8);
        byte[] json = java.nio.ByteBuffer.allocate(prefix.length + 4)
                .put(prefix).put((byte) 0xC1).put((byte) 0xA1).put((byte) '\"').put((byte) '}').array();
        MvcResult result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json)).andReturn();
        org.junit.jupiter.api.Assertions.assertAll(
                () -> assertEquals(400, result.getResponse().getStatus()),
                () -> assertEquals("no-store", result.getResponse().getHeader("Cache-Control")),
                () -> assertEquals(0L, jdbc.queryForObject(
                        "SELECT count(*) FROM public.refresh_sessions WHERE user_id = ?", Long.class, userId)));
    }

    @Test
    void accountHttpBindingPreservesValidUnicodeCredentialsAndTrailingSpaces() throws Exception {
        String email = newEmail();
        String password = "\uFFFD\uD83D\uDE00" + " ".repeat(13);
        String name = "Synthetic \uFFFD\uD83D\uDE00";
        testEmails.add(email);
        register(Map.of("email", email, "password", password, "displayName", name))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.displayName").value(name));
        String hash = jdbc.queryForObject("SELECT password_hash FROM public.users WHERE email = ?", String.class, email);
        assertTrue(PASSWORDS.matches(password, hash));
        assertFalse(PASSWORDS.matches(password.strip(), hash));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsBytes(Map.of("email", email, "password", password))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.user.displayName").value(name));
    }

    @ParameterizedTest
    @CsvSource({
            "UTF-8, false, application/json", "UTF-8, true, application/json",
            "UTF-16, false, application/json;charset=UTF-16", "UTF-16BE, false, application/json",
            "UTF-16LE, false, application/json", "UTF-16LE, true, application/json",
            "UTF-32BE, false, application/json", "UTF-32LE, false, application/json",
            "UTF-32BE, true, application/json", "UTF-32LE, true, application/json",
            "UTF-16BE, false, application/json;charset=UTF-32LE",
            "US-ASCII, false, application/json;charset=US-ASCII",
            "ISO-8859-1, false, application/json;charset=ISO-8859-1",
            "UTF-8, false, application/vnd.codemastery+json"})
    void accountHttpBindingPreservesExistingJsonEncodingCompatibility(String encoding, boolean bom,
                                                                      String contentType) throws Exception {
        String email = newEmail();
        String password = "a".repeat(15);
        testEmails.add(email);
        var charset = Charset.forName(encoding);
        String prefix = bom ? "\uFEFF" : "";
        String name = switch (encoding) {
            case "US-ASCII" -> "Learner";
            case "ISO-8859-1" -> "René";
            default -> "René 🌱";
        };
        byte[] registerJson = (prefix + JSON.writeValueAsString(withRegistrationProof(Map.of(
                "email", email, "password", password, "displayName", name)))).getBytes(charset);
        byte[] loginJson = (prefix + JSON.writeValueAsString(Map.of("email", email, "password", password)))
                .getBytes(charset);
        mvc.perform(post("/api/auth/register").contentType(contentType).content(registerJson))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.displayName").value(name));
        mvc.perform(post("/api/auth/login").contentType(contentType).content(loginJson))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
    }

    @ParameterizedTest
    @CsvSource({"UTF-32BE,2", "UTF-32LE,2", "UTF-16BE,2", "UTF-8,2", "GB18030,1"})
    void accountBindingRejectsExtraLeadingCharacters(String encoding, int markers) throws Exception {
        String email = newEmail();
        testEmails.add(email);
        var charset = Charset.forName(encoding);
        String prefix = "\uFEFF".repeat(markers);
        byte[] registration = (prefix + proofJson(email, syntheticPassword(), "Synthetic Learner")).getBytes(charset);
        byte[] login = (prefix + JSON.writeValueAsString(Map.of("email", email, "password", syntheticPassword())))
                .getBytes(charset);
        String media = "application/vnd.codemastery+json;charset=" + encoding;
        mvc.perform(post("/api/auth/register").contentType(media).content(registration))
                .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
        mvc.perform(post("/api/auth/login").contentType(media).content(login))
                .andExpect(status().isBadRequest()).andExpect(header().doesNotExist("Set-Cookie"));
        assertEquals(0L, userCount(email));
    }

    @ParameterizedTest
    @ValueSource(strings = {"UTF-32BE", "UTF-32LE"})
    void accountBindingRequiresCompleteUtf32Scalars(String encoding) throws Exception {
        String email = newEmail();
        testEmails.add(email);
        String json = proofJson(email, syntheticPassword(), "XX");
        byte[] valid = json.getBytes(Charset.forName(encoding));
        byte[] surrogateWords = valid.clone();
        int offset = (json.indexOf("\"XX\"") + 1) * Integer.BYTES;
        assertTrue(offset > 0);
        ByteBuffer.wrap(surrogateWords).order(encoding.endsWith("BE") ? ByteOrder.BIG_ENDIAN : ByteOrder.LITTLE_ENDIAN)
                .putInt(offset, Character.MIN_HIGH_SURROGATE).putInt(offset + Integer.BYTES, Character.MIN_LOW_SURROGATE);
        // Also consume and reject an incomplete word after an otherwise complete JSON object.
        for (byte[] invalid : List.of(surrogateWords, java.util.Arrays.copyOf(valid, valid.length + 1))) {
            mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(invalid))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(header().doesNotExist("Set-Cookie"));
            assertEquals(0L, userCount(email));
        }
    }

    @Test
    void accountConverterPrecedesTheDefaultForOnlyTheTwoJsonRequestTypes() {
        var converters = context.getBean(RequestMappingHandlerAdapter.class).getMessageConverters();
        for (var media : List.of(MediaType.APPLICATION_JSON, MediaType.valueOf("application/vnd.codemastery+json"))) {
            for (var type : List.of(RegisterRequest.class, LoginRequest.class)) {
                assertSame(accountConverter, converters.stream().filter(c -> c.canRead(type, media)).findFirst().orElseThrow());
                assertFalse(accountConverter.canWrite(type, media));
                assertFalse(accountConverter.canRead(type, MediaType.TEXT_PLAIN));
            }
            assertFalse(accountConverter.canRead(byte[].class, media));
            assertFalse(accountConverter.canRead(PasswordResetRequest.class, media));
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"UTF-8", "UTF-16BE", "UTF-16LE", "UTF-32BE", "UTF-32LE"})
    void accountBindingHandlesFragmentedCharactersWithoutClosingTheServletStream(String encoding) throws Exception {
        var request = new LoginRequest(newEmail(), "🌱" + " ".repeat(14));
        byte[] wire = ("\uFEFF" + JSON.writeValueAsString(request)).getBytes(Charset.forName(encoding));
        var fragmented = new java.io.ByteArrayInputStream(wire) {
            @Override public int available() { return 0; }
            @Override public int read(byte[] target, int offset, int length) {
                return super.read(target, offset, Math.min(1, length));
            }
            @Override public void close() { throw new AssertionError("The servlet owns the request stream"); }
        };
        var input = new MockHttpInputMessage(fragmented);
        input.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        assertEquals(request, accountConverter.read(LoginRequest.class, input));
    }

    @ParameterizedTest
    @ValueSource(strings = {"UTF-8", "US-ASCII"})
    void accountBindingKeepsTheMappersPropertyNameByteLimit(String encoding) throws Exception {
        int limit = context.getBean(JsonMapper.class).tokenStreamFactory().streamReadConstraints().getMaxNameLength();
        String key = (encoding.equals("UTF-8") ? "é" : "\\u00e9").repeat(limit / 2 + 1);
        var result = mvc.perform(post("/api/auth/register").contentType("application/json;charset=" + encoding)
                        .content(("{\"" + key + "\":null}").getBytes(Charset.forName(encoding))))
                .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store")).andReturn();
        org.junit.jupiter.api.Assertions.assertInstanceOf(tools.jackson.core.exc.StreamConstraintsException.class,
                org.springframework.core.NestedExceptionUtils.getMostSpecificCause(result.getResolvedException()));
    }

    @Test
    void accountBindingKeepsEscapedInvalidPasswordsOnTheirCredentialFailurePaths() throws Exception {
        String email = newEmail();
        testEmails.add(email);
        String password = syntheticPassword();
        String fields = "{\"email\":\"" + email + "\",\"password\":\"" + password + "\\ud800\"";
        // A lossy UTF-8 conversion would turn the unpaired surrogate into the real password's '?'.
        String valid = proofJson(email, password + "?", "Learner");
        var registration = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(valid.replace(password + "?", password + "\\ud800")))
                .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store")).andReturn();
        assertEquals(0L, userCount(email));
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(valid))
                .andExpect(status().isCreated());
        var login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(fields + "}"))
                .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().doesNotExist("Set-Cookie")).andReturn();
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsBytes(Map.of("email", email, "password", password + "?"))))
                .andExpect(status().isOk());
        assertFalse(registration.getResponse().getContentAsString().contains(password));
        assertFalse(login.getResponse().getContentAsString().contains(password));
    }

    @ParameterizedTest
    @ValueSource(strings = {"unknown", "typed", "trailing", "unsupported-charset", "text-plain"})
    void accountHttpBindingRetainsDtoAndMediaValidation(String malformed) throws Exception {
        String email = newEmail();
        testEmails.add(email);
        String json = proofJson(email, "a".repeat(15), "Synthetic Learner");
        json = switch (malformed) {
            case "unknown" -> json.substring(0, json.length() - 1) + ",\"role\":\"Administrator\"}";
            case "typed" -> json.replace("\"displayName\":\"Synthetic Learner\"", "\"displayName\":7");
            case "trailing" -> json + " {}";
            default -> json;
        };
        String media = switch (malformed) {
            case "unsupported-charset" -> "application/json;charset=not-a-charset";
            case "text-plain" -> "text/plain";
            default -> "application/json";
        };
        MvcResult result = mvc.perform(post("/api/auth/register").header("Content-Type", media)
                        .content(json.getBytes(StandardCharsets.UTF_8))).andReturn();
        if (media.equals("application/json")) {
            org.junit.jupiter.api.Assertions.assertInstanceOf(
                    org.springframework.http.converter.HttpMessageNotReadableException.class, result.getResolvedException());
        }
        org.junit.jupiter.api.Assertions.assertAll(
                () -> assertEquals(media.equals("application/json") ? 400 : 415, result.getResponse().getStatus()),
                () -> assertEquals("no-store", result.getResponse().getHeader("Cache-Control")),
                () -> assertEquals(0L, userCount(email)));
    }

    @Test
    void passwordResetStoresOnlyDigestConsumesTokenAndRequiresOrdinarySignIn() throws Exception {
        String email = newEmail();
        String oldPassword = syntheticPassword();
        String newPassword = syntheticPassword();
        testEmails.add(email);
        register(Map.of("email", email, "password", oldPassword, "displayName", "QA01 Reset Learner"))
                .andExpect(status().isCreated());

        UUID userId = jdbc.queryForObject("SELECT id FROM public.users WHERE email = ?", UUID.class, email);
        UUID sessionBeforeReset = UUID.randomUUID();
        jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) "
                + "VALUES (?,?,now(),now() + interval '1 hour')", sessionBeforeReset, userId);
        String bearerIssuedBeforeReset = tokens.createToken(userId, sessionBeforeReset);
        CountDownLatch delivered = new CountDownLatch(1);
        AtomicReference<ResetEmailMessage> message = new AtomicReference<>();
        doAnswer(invocation -> {
            message.set(invocation.getArgument(0));
            delivered.countDown();
            return null;
        }).when(resetEmailDelivery).send(any(ResetEmailMessage.class));

        mvc.perform(post("/api/auth/password-reset-requests").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(Map.of("email", email))))
                .andExpect(status().isAccepted())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.message")
                        .value("If an account matches, a password reset link will be sent."));
        assertTrue(delivered.await(10, TimeUnit.SECONDS), "Reset email should be delivered asynchronously");

        String link = message.get().resetLink();
        String capability = link.substring(link.indexOf("#token=") + "#token=".length());
        byte[] digest = java.security.MessageDigest.getInstance("SHA-256")
                .digest(java.util.Base64.getUrlDecoder().decode(capability));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.password_reset_tokens "
                + "WHERE user_id = (SELECT id FROM public.users WHERE email = ?) AND token_digest = ?",
                Integer.class, email, digest));

        mvc.perform(post("/api/auth/password-resets").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(Map.of("token", capability, "password", newPassword))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.message")
                        .value("Password reset. Sign in with your new password."))
                .andExpect(jsonPath("$.accessToken").doesNotExist());

        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.password_reset_tokens "
                + "WHERE user_id = (SELECT id FROM public.users WHERE email = ?)", Integer.class, email));
        String storedHash = jdbc.queryForObject(
                "SELECT password_hash FROM public.users WHERE email = ?", String.class, email);
        assertTrue(PASSWORDS.matches(newPassword, storedHash));
        assertFalse(PASSWORDS.matches(oldPassword, storedHash));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(Map.of("email", email, "password", oldPassword))))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(Map.of("email", email, "password", newPassword))))
                .andExpect(status().isOk());
        // ADR014 §6 supersedes the ADR006 9.4 residual: the reset revoked every refresh
        // session in its transaction, so a session-bound bearer issued before it is rejected.
        mvc.perform(get("/api/me/courses").header("Authorization", "Bearer " + bearerIssuedBeforeReset))
                .andExpect(status().isUnauthorized());
        assertEquals(Boolean.TRUE, jdbc.queryForObject("SELECT revoked_at IS NOT NULL FROM public.refresh_sessions "
                + "WHERE id = ?", Boolean.class, sessionBeforeReset));
    }

    /** ADR014: a session-bound bearer for an existing account (one unrevoked refresh session). */
    private String sessionToken(UUID userId) {
        UUID session = UUID.randomUUID();
        jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) "
                + "VALUES (?,?,now(),now() + interval '1 hour')", session, userId);
        return tokens.createToken(userId, session);
    }

    private static final String RESET_ACK = "{\"message\":\"If an account matches, a password reset link will be sent.\"}";

    private String requestReset(String email) throws Exception {
        return mvc.perform(post("/api/auth/password-reset-requests").contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(Map.of("email", email))))
                .andExpect(status().isAccepted())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsString();
    }

    private org.springframework.test.web.servlet.ResultActions confirmReset(String capability, String password)
            throws Exception {
        return mvc.perform(post("/api/auth/password-resets").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("token", capability, "password", password))));
    }

    /** Captures every delivered reset message; the FIFO single worker makes a later sentinel a drain barrier. */
    private List<ResetEmailMessage> captureDeliveries(CountDownLatch delivered) {
        List<ResetEmailMessage> messages = java.util.Collections.synchronizedList(new ArrayList<>());
        doAnswer(invocation -> {
            messages.add(invocation.getArgument(0));
            delivered.countDown();
            return null;
        }).when(resetEmailDelivery).send(any(ResetEmailMessage.class));
        return messages;
    }

    private static String capabilityOf(ResetEmailMessage message) {
        String link = message.resetLink();
        return link.substring(link.indexOf("#token=") + "#token=".length());
    }

    private static byte[] sha256(byte[] value) throws Exception {
        return java.security.MessageDigest.getInstance("SHA-256").digest(value);
    }

    /** Inserts an active account with a known password and one valid stored capability; returns the capability. */
    private String storedCapability(UUID userId) throws Exception {
        byte[] raw = new byte[32];
        new SecureRandom().nextBytes(raw);
        jdbc.update("INSERT INTO public.password_reset_tokens (id,user_id,token_digest,issued_at,expires_at) "
                        + "VALUES (?,?,?,now() - interval '1 minute',now() + interval '29 minutes')",
                UUID.randomUUID(), userId, sha256(raw));
        return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    }

    private UUID insertActiveAccountWithPassword(String email, String password) {
        UUID id = UUID.randomUUID();
        testEmails.add(email);
        jdbc.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) "
                + "VALUES (?,?,?,'QA01 Reset Fixture','learner','active')", id, email, PASSWORDS.encode(password));
        return id;
    }

    private String storedHash(UUID userId) {
        return jdbc.queryForObject("SELECT password_hash FROM public.users WHERE id = ?", String.class, userId);
    }

    private int resetTokenCount(UUID userId) {
        return jdbc.queryForObject("SELECT count(*) FROM public.password_reset_tokens WHERE user_id = ?",
                Integer.class, userId);
    }

    @Test
    void unknownLockedActiveAndRepeatedRequestsAreIndistinguishableAndOnlyEligibleOnesIssue() throws Exception {
        CountDownLatch delivered = new CountDownLatch(2);
        List<ResetEmailMessage> messages = captureDeliveries(delivered);
        String activeEmail = newEmail();
        UUID active = insertActiveAccountWithPassword(activeEmail, syntheticPassword());
        UUID locked = insertUser("learner", "locked");
        String lockedEmail = jdbc.queryForObject("SELECT email FROM public.users WHERE id = ?", String.class, locked);
        String sentinelEmail = newEmail();
        UUID sentinel = insertActiveAccountWithPassword(sentinelEmail, syntheticPassword());

        List<String> bodies = List.of(requestReset(newEmail()), requestReset(lockedEmail),
                requestReset(activeEmail), requestReset(activeEmail.toUpperCase(Locale.ROOT)),
                requestReset(sentinelEmail));
        bodies.forEach(body -> assertEquals(RESET_ACK, body));
        // FIFO single worker: the sentinel's delivery proves every earlier request was processed.
        assertTrue(delivered.await(20, TimeUnit.SECONDS), "active and sentinel deliveries");

        assertEquals(List.of(activeEmail, sentinelEmail), messages.stream().map(ResetEmailMessage::recipient).toList());
        assertEquals(1, resetTokenCount(active), "the PT1M repeat issued nothing new");
        assertEquals(0, resetTokenCount(locked));
        assertEquals(1, resetTokenCount(sentinel));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.password_reset_tokens WHERE user_id = ? "
                + "AND token_digest = ?", Integer.class, active,
                sha256(java.util.Base64.getUrlDecoder().decode(capabilityOf(messages.get(0))))));
        assertEquals(Duration.ofMinutes(30), Duration.ofSeconds(jdbc.queryForObject(
                "SELECT extract(epoch FROM expires_at - issued_at)::bigint FROM public.password_reset_tokens WHERE user_id = ?",
                Long.class, active)));
    }

    @Test
    void deliveryRunsOnlyAfterCommitAndWithoutHoldingTheUserLock() throws Exception {
        String email = newEmail();
        UUID userId = insertActiveAccountWithPassword(email, syntheticPassword());
        CountDownLatch delivered = new CountDownLatch(1);
        AtomicReference<String> observed = new AtomicReference<>();
        doAnswer(invocation -> {
            try {
                int visible = resetTokenCount(userId);
                // NOWAIT fails at once (55P03) if the worker still held the User row lock.
                jdbc.queryForList("SELECT id FROM public.users WHERE id = ? FOR UPDATE NOWAIT", userId);
                observed.set("committed=" + visible + ",unlocked");
            } catch (RuntimeException failure) {
                observed.set("failure:" + failure.getClass().getSimpleName());
            } finally {
                delivered.countDown();
            }
            return null;
        }).when(resetEmailDelivery).send(any(ResetEmailMessage.class));

        requestReset(email);

        assertTrue(delivered.await(20, TimeUnit.SECONDS));
        assertEquals("committed=1,unlocked", observed.get());
    }

    @Test
    void concurrentConfirmationsOfOneCapabilityProduceExactlyOneSuccess() throws Exception {
        String email = newEmail();
        String original = syntheticPassword();
        UUID userId = insertActiveAccountWithPassword(email, original);
        String capability = storedCapability(userId);
        List<String> passwords = List.of(syntheticPassword(), syntheticPassword());
        ExecutorService executor = boundedWorkers(Executors.newFixedThreadPool(2));
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (String password : passwords) {
                results.add(executor.submit(() -> {
                    ready.countDown();
                    assertTrue(start.await(10, TimeUnit.SECONDS));
                    return confirmReset(capability, password).andReturn().getResponse().getStatus();
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            List<Integer> statuses = new ArrayList<>(List.of(results.get(0).get(60, TimeUnit.SECONDS),
                    results.get(1).get(60, TimeUnit.SECONDS)));
            statuses.sort(Integer::compareTo);

            assertEquals(List.of(200, 400), statuses);
            assertEquals(0, resetTokenCount(userId));
            String hash = storedHash(userId);
            assertFalse(PASSWORDS.matches(original, hash));
            assertEquals(1, passwords.stream().filter(password -> PASSWORDS.matches(password, hash)).count());
        } finally {
            start.countDown();
            shutdownWorkers(executor, java.time.Duration.ofSeconds(10));
        }
    }

    @Test
    void failedCapabilityConsumptionRollsBackThePasswordChange() throws Exception {
        String email = newEmail();
        String original = syntheticPassword();
        UUID userId = insertActiveAccountWithPassword(email, original);
        String capability = storedCapability(userId);
        // Test-only fault injection on the real schema: deleting this user's capability fails
        // after the password-hash UPDATE has already run inside the confirmation transaction.
        jdbc.execute("CREATE FUNCTION public.qa01_fail_reset_consumption() RETURNS trigger LANGUAGE plpgsql AS "
                + "$$BEGIN IF OLD.user_id = '" + userId + "'::uuid THEN RAISE EXCEPTION 'synthetic consumption failure'; "
                + "END IF; RETURN OLD; END$$");
        jdbc.execute("CREATE TRIGGER qa01_fail_reset_consumption BEFORE DELETE ON public.password_reset_tokens "
                + "FOR EACH ROW EXECUTE FUNCTION public.qa01_fail_reset_consumption()");
        try {
            String body = confirmReset(capability, syntheticPassword())
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.detail").value("An unexpected error occurred."))
                    .andReturn().getResponse().getContentAsString();
            assertFalse(body.contains("synthetic consumption failure"));
        } finally {
            jdbc.execute("DROP TRIGGER qa01_fail_reset_consumption ON public.password_reset_tokens");
            jdbc.execute("DROP FUNCTION public.qa01_fail_reset_consumption()");
        }

        assertTrue(PASSWORDS.matches(original, storedHash(userId)), "password update rolled back");
        assertEquals(1, resetTokenCount(userId), "capability still present after rollback");
        confirmReset(capability, syntheticPassword()).andExpect(status().isOk());
    }

    @Test
    void confirmationRechecksTheCapabilityAfterWaitingForTheUserLock() throws Exception {
        String email = newEmail();
        String original = syntheticPassword();
        UUID userId = insertActiveAccountWithPassword(email, original);
        String capability = storedCapability(userId);
        byte[] replacement = sha256(UUID.randomUUID().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        ExecutorService executor = boundedWorkers(Executors.newSingleThreadExecutor());
        try (java.sql.Connection lockHolder = dataSource.getConnection()) {
            lockHolder.setAutoCommit(false);
            try (var lock = lockHolder.prepareStatement("SELECT id FROM public.users WHERE id = ? FOR UPDATE")) {
                lock.setObject(1, userId);
                lock.executeQuery().close();
            }
            Future<Integer> confirmation = executor.submit(() ->
                    confirmReset(capability, syntheticPassword()).andReturn().getResponse().getStatus());
            // Condition wait (not an ordering sleep): the confirmation has resolved the digest
            // and is now blocked on the User row lock held above.
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
            while (jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' "
                    + "AND query LIKE '%FROM public.users WHERE id = $1 FOR UPDATE%'", Integer.class) == 0) {
                assertFalse(confirmation.isDone(), "confirmation finished without waiting for the User lock");
                assertTrue(System.nanoTime() < deadline, "confirmation never waited for the User lock");
                Thread.onSpinWait();
            }
            // A competing eligible request replaces the sole capability under the same User lock.
            try (var replace = lockHolder.prepareStatement(
                    "DELETE FROM public.password_reset_tokens WHERE user_id = ?")) {
                replace.setObject(1, userId);
                replace.executeUpdate();
            }
            try (var insert = lockHolder.prepareStatement("INSERT INTO public.password_reset_tokens "
                    + "(id,user_id,token_digest,issued_at,expires_at) VALUES (?,?,?,now(),now() + interval '30 minutes')")) {
                insert.setObject(1, UUID.randomUUID());
                insert.setObject(2, userId);
                insert.setBytes(3, replacement);
                insert.executeUpdate();
            }
            lockHolder.commit();

            assertEquals(400, confirmation.get(30, TimeUnit.SECONDS));
        } finally {
            shutdownWorkers(executor);
        }
        assertTrue(PASSWORDS.matches(original, storedHash(userId)));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.password_reset_tokens WHERE user_id = ? "
                + "AND token_digest = ?", Integer.class, userId, replacement));
    }

    @Test
    void expiredFutureLockedAndReusedCapabilitiesShareTheGenericErrorAndChangeNothing() throws Exception {
        String original = syntheticPassword();
        UUID expired = insertActiveAccountWithPassword(newEmail(), original);
        UUID future = insertActiveAccountWithPassword(newEmail(), original);
        UUID locked = insertActiveAccountWithPassword(newEmail(), original);
        String expiredCapability = storedCapability(expired);
        String futureCapability = storedCapability(future);
        String lockedCapability = storedCapability(locked);
        jdbc.update("UPDATE public.password_reset_tokens SET issued_at = now() - interval '31 minutes', "
                + "expires_at = now() - interval '1 minute' WHERE user_id = ?", expired);
        jdbc.update("UPDATE public.password_reset_tokens SET issued_at = now() + interval '5 minutes', "
                + "expires_at = now() + interval '35 minutes' WHERE user_id = ?", future);
        jdbc.update("UPDATE public.users SET account_status = 'locked' WHERE id = ?", locked);

        for (String capability : List.of(expiredCapability, futureCapability, lockedCapability,
                java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(new byte[32]))) {
            String body = confirmReset(capability, syntheticPassword())
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.detail").value("Reset link is invalid or expired."))
                    .andExpect(jsonPath("$.errors").doesNotExist())
                    .andReturn().getResponse().getContentAsString();
            assertFalse(body.contains(capability));
        }
        for (UUID userId : List.of(expired, future, locked)) {
            assertTrue(PASSWORDS.matches(original, storedHash(userId)));
            assertEquals(1, resetTokenCount(userId));
        }
        assertEquals("locked", jdbc.queryForObject("SELECT account_status FROM public.users WHERE id = ?",
                String.class, locked), "recovery never unlocks an account");
    }

    @ParameterizedTest
    @ValueSource(strings = {"short-password", "invalid-email", "blank-display-name"})
    void invalidRegistrationReturnsSafeProblemAndDoesNotPersist(String invalidField) throws Exception {
        String email = newEmail();
        String password = syntheticPassword();
        String displayName = "QA01 Synthetic Learner";
        String submittedEmail = email;

        switch (invalidField) {
            case "short-password" -> password = "a".repeat(14);
            case "invalid-email" -> submittedEmail = "qa01-invalid-" + UUID.randomUUID();
            case "blank-display-name" -> displayName = "   ";
            default -> throw new IllegalArgumentException("Unexpected test case");
        }
        testEmails.add(submittedEmail);

        MvcResult result = register(Map.of(
                "email", submittedEmail,
                "password", password,
                "displayName", displayName))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("about:blank"))
                .andExpect(jsonPath("$.title").value("Bad Request"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.detail").value("The request is invalid."))
                .andExpect(jsonPath("$.instance").value("/api/auth/register"))
                .andReturn();

        assertFalse(result.getResponse().getContentAsString().contains(password));
        assertEquals(0L, userCount(submittedEmail));
    }

    @ParameterizedTest
    @CsvSource({"role,admin", "accountStatus,active", "accountStatus,locked"})
    void registrationRejectsCallerSuppliedRoleOrStatus(String forbiddenProperty, String suppliedValue)
            throws Exception {
        String email = newEmail();
        testEmails.add(email);
        Map<String, String> request = new HashMap<>(Map.of(
                "email", email,
                "password", syntheticPassword(),
                "displayName", "QA01 Synthetic Learner"));
        request.put(forbiddenProperty, suppliedValue);

        register(request)
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));
        assertEquals(0L, userCount(email));
    }

    @ParameterizedTest
    @ValueSource(strings = {"wrong-password", "unknown-user"})
    void invalidCredentialsReturnGeneric401WithoutChangingAccounts(String scenario) throws Exception {
        String email = newEmail();
        String password = syntheticPassword();
        String submittedPassword = syntheticPassword();
        testEmails.add(email);
        assertNotEquals(password, submittedPassword);

        if ("wrong-password".equals(scenario)) {
            register(Map.of("email", email, "password", password, "displayName", "QA01 Login Learner"))
                    .andExpect(status().isCreated());
        }
        List<Map<String, Object>> before = jdbc.queryForList(
                "SELECT id, email, password_hash, display_name, role, account_status "
                        + "FROM public.users WHERE email = ?", email);
        assertEquals("wrong-password".equals(scenario) ? 1 : 0, before.size());
        if ("wrong-password".equals(scenario)) {
            assertEquals("active", before.getFirst().get("account_status"));
            assertTrue(PASSWORDS.matches(password, (String) before.getFirst().get("password_hash")));
        }

        MvcResult result = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(Map.of("email", email, "password", submittedPassword))))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("WWW-Authenticate", "Bearer"))
                .andExpect(jsonPath("$.type").value("about:blank"))
                .andExpect(jsonPath("$.title").value("Unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.detail").value("Authentication failed."))
                .andExpect(jsonPath("$.instance").value("/api/auth/login"))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertEquals(Set.of("type", "title", "status", "detail", "instance"),
                Set.copyOf(JSON.readTree(body).propertyNames()));
        assertFalse(body.contains(email));
        assertFalse(body.contains(password));
        assertFalse(body.contains(submittedPassword));
        assertEquals(before, jdbc.queryForList(
                "SELECT id, email, password_hash, display_name, role, account_status "
                        + "FROM public.users WHERE email = ?", email));
    }

    @Test
    void duplicateWithoutProofIsGenericAndDoesNotChangeTheAccount() throws Exception {
        String email = newEmail();
        String password = syntheticPassword();
        testEmails.add(email);

        register(Map.of("email", email, "password", password, "displayName", "Original QA01 Learner"))
                .andExpect(status().isCreated());
        String originalHash = jdbc.queryForObject(
                "SELECT password_hash FROM public.users WHERE email = ?", String.class, email);

        MvcResult duplicate = register(Map.of(
                "email", "  " + email.toUpperCase(Locale.ROOT) + " ",
                "password", syntheticPassword(),
                "displayName", "Replacement QA01 Learner"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("about:blank"))
                .andExpect(jsonPath("$.title").value("Bad Request"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.detail").value("Verification code is invalid or expired. Request a new code if needed."))
                .andExpect(jsonPath("$.instance").value("/api/auth/register"))
                .andReturn();

        assertFalse(duplicate.getResponse().getContentAsString().contains(password));
        assertEquals(1L, userCount(email));
        assertEquals(originalHash, jdbc.queryForObject(
                "SELECT password_hash FROM public.users WHERE email = ?", String.class, email));
        assertEquals("Original QA01 Learner", jdbc.queryForObject(
                "SELECT display_name FROM public.users WHERE email = ?", String.class, email));
    }

    @Test
    void concurrentCanonicalRegistrationsConsumeOneProofAndCreateOnlyOneAccount() throws Exception {
        String email = newEmail();
        String password = syntheticPassword();
        testEmails.add(email);
        String firstBody = JSON.writeValueAsString(withRegistrationProof(Map.of(
                "email", email, "password", password, "displayName", "QA01 Concurrent Learner")));
        String secondBody = JSON.writeValueAsString(withRegistrationProof(Map.of(
                "email", " " + email.toUpperCase(Locale.ROOT) + " ",
                "password", password, "displayName", "QA01 Concurrent Learner")));

        ExecutorService executor = boundedWorkers(Executors.newFixedThreadPool(2));
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        Callable<Integer> firstRequest = concurrentRegistration(ready, start, firstBody);
        Callable<Integer> secondRequest = concurrentRegistration(ready, start, secondBody);
        try {
            Future<Integer> first = executor.submit(firstRequest);
            Future<Integer> second = executor.submit(secondRequest);
            assertTrue(ready.await(10, TimeUnit.SECONDS), "Both registration requests should be ready");
            start.countDown();

            List<Integer> statuses = new ArrayList<>(List.of(
                    first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS)));
            statuses.sort(Integer::compareTo);
            assertEquals(201, statuses.getFirst());
            assertEquals(400, statuses.getLast(), "The consumed proof must be rejected without an account probe");
            assertEquals(1L, userCount(email));
            String storedHash = jdbc.queryForObject(
                    "SELECT password_hash FROM public.users WHERE email = ?", String.class, email);
            assertTrue(PASSWORDS.matches(password, storedHash));
        } finally {
            start.countDown();
            shutdownWorkers(executor, java.time.Duration.ofSeconds(10));
        }
    }

    @Test
    void anonymousPrivateHealthProbeReturnsNondetailedUp() throws Exception {
        String body = mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andReturn().getResponse().getContentAsString();

        // deploy.sh wait_backend_health accepts only HTTP 200 containing this exact compact token.
        assertTrue(body.contains("\"status\":\"UP\""), body);
        assertNondetailedHealth(body);
    }

    @Test
    void privateHealthProbeReportsDownDependencyAs503WithoutDetails() throws Exception {
        REQUIRED_DEPENDENCY.set(Health.down().withDetail("cause", "synthetic-dependency-diagnostic").build());

        String body = mvc.perform(get("/actuator/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"))
                .andReturn().getResponse().getContentAsString();

        assertNondetailedHealth(body);
        assertFalse(body.contains("synthetic-dependency-diagnostic"));
        assertFalse(body.contains("\"status\":\"UP\""));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator", "/actuator/health/", "/actuator/health/liveness",
            "/actuator/health/readiness", "/actuator/health/db", "/actuator/info", "/actuator/metrics",
            "/v3/api-docs", "/swagger-ui.html"})
    void otherManagementAndDocumentationSurfacesStayDenied(String path) throws Exception {
        mvc.perform(get(path))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("WWW-Authenticate", "Bearer"));
        mvc.perform(get(path).header("Authorization", "Bearer " + sessionToken(insertUser("learner", "active"))))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"POST", "PUT", "DELETE"})
    void healthPermitIsLimitedToGet(String method) throws Exception {
        String body = mvc.perform(request(HttpMethod.valueOf(method), "/actuator/health"))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("\"status\":\"UP\""));
    }

    @Test
    void recoveryMediaTypesAndUnlistedApiPathsReachTheProductionHandlersInTheFullContext() throws Exception {
        // Test-only controllers must not be component-scanned into the application context, or a
        // catch-all fixture would answer these permitted paths and hide the production 415.
        for (String path : List.of("/api/auth/password-reset-requests", "/api/auth/password-resets")) {
            mvc.perform(post(path).contentType(MediaType.TEXT_PLAIN).content("{}"))
                    .andExpect(status().isUnsupportedMediaType())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.detail").value("The request media type is not supported."));
        }
        String valid = sessionToken(insertUser("learner", "active"));
        // An operation that is not explicitly listed stays deny-by-default, even for a valid bearer.
        mvc.perform(get("/api/au07-unlisted-probe").header("Authorization", "Bearer " + valid))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void protectedOperationStillRequiresValidBearerForActiveAccount() throws Exception {
        String valid = sessionToken(insertUser("learner", "active"));
        String tampered = valid.substring(0, valid.length() - 2) + (valid.endsWith("AA") ? "BB" : "AA");
        List<String> rejected = List.of("not-a-jwt", tampered,
                tokens.createToken(UUID.randomUUID(), UUID.randomUUID()), sessionToken(insertUser("learner", "locked")));

        mvc.perform(get("/api/me/courses"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("WWW-Authenticate", "Bearer"));
        for (String token : rejected) {
            mvc.perform(get("/api/me/courses").header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
        mvc.perform(get("/api/me/courses").header("Authorization", "Bearer " + valid))
                .andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"instructor", "admin"})
    void learnerOnlyOperationRejectsOtherRolesWith403(String role) throws Exception {
        mvc.perform(get("/api/me/courses")
                        .header("Authorization", "Bearer " + sessionToken(insertUser(role, "active"))))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    /**
     * CT23 question bank (ADR007 §§4, 7) through the production security chain, CT03 and CT18:
     * Instructor-only routing, Course ownership, closed bodies and no-store on every outcome. An
     * admitted owner's request runs through the real CT40 producer ({@code SkillGraphService}, AD07
     * #165) and the CO14 Course guard (#177).
     */
    @Nested
    class QuestionBankEndpoints {

        private final List<UUID> courses = new ArrayList<>();
        private UUID owner;
        private UUID course;
        private UUID hiddenCourse;
        private UUID skill;
        private UUID question;

        @BeforeEach
        void fixtures() {
            owner = insertUser("instructor", "active");
            course = insertCourse(owner, "published");
            hiddenCourse = insertCourse(owner, "hidden");
            skill = UUID.randomUUID();
            jdbc.update("INSERT INTO public.skills (id, course_id, name) VALUES (?, ?, 'QA01 skill')", skill, course);
            question = UUID.randomUUID();
            jdbc.update("INSERT INTO public.questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                    + "VALUES (?, ?, 'Stored prompt', 'single_choice', 'easy', ARRAY['A','B'], ARRAY[true,false])",
                    question, skill);
        }

        @AfterEach
        void removeFixtures() {
            requireSharedPostgresqlIsolation();
            for (UUID id : courses) {
                jdbc.update("DELETE FROM public.questions WHERE skill_id IN (SELECT id FROM public.skills WHERE course_id = ?)", id);
                jdbc.update("DELETE FROM public.skills WHERE course_id = ?", id);
                jdbc.update("DELETE FROM public.courses WHERE id = ?", id);
            }
            courses.clear();
        }

        private UUID insertCourse(UUID instructor, String status) {
            UUID id = UUID.randomUUID();
            courses.add(id);
            jdbc.update("INSERT INTO public.courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                    + "VALUES (?, ?, 'QA01 question bank', 'CT23 fixture', ?, false)", id, instructor, status);
            return id;
        }

        private String validBody() {
            return "{\"skillId\":\"" + skill + "\",\"prompt\":\"Predict the output\",\"kind\":\"single_choice\","
                    + "\"difficulty\":\"easy\",\"options\":[\"1\",\"2\"],\"correctOptions\":[true,false]}";
        }

        /** The five operations against one Course; bodies are valid unless the caller replaces them. */
        private List<org.springframework.test.web.servlet.RequestBuilder> operations(UUID courseId, String bearer) {
            List<org.springframework.test.web.servlet.RequestBuilder> requests = new ArrayList<>();
            String base = "/api/courses/" + courseId + "/questions";
            for (var builder : List.of(
                    get(base),
                    get(base + "/" + question),
                    post(base).contentType(MediaType.APPLICATION_JSON).content(validBody()),
                    request(HttpMethod.PUT, base + "/" + question).contentType(MediaType.APPLICATION_JSON).content(validBody()),
                    request(HttpMethod.DELETE, base + "/" + question))) {
                requests.add(bearer == null ? builder : builder.header("Authorization", "Bearer " + bearer));
            }
            return requests;
        }

        private String bank() {
            return jdbc.queryForObject("SELECT string_agg(id::text || prompt || kind, ',' ORDER BY id) FROM public.questions "
                    + "WHERE skill_id = ?", String.class, skill);
        }

        @Test
        void questionRepositorySupportsLongOffsetsWithoutJpaIntegerPagination() {
            var repository = context.getBean(
                    com.codemastery.modules.assessment.domain.repository.QuestionRepository.class);
            var snapshot = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
            snapshot.setReadOnly(true);
            snapshot.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            snapshot.executeWithoutResult(tx -> {
                assertEquals(List.of(question), repository.findPageInSkills(List.of(skill), 0, 100).stream()
                        .map(com.codemastery.modules.assessment.domain.model.Question::id).toList());
                for (int[] request : List.of(new int[]{Integer.MAX_VALUE - 1, 1},
                        new int[]{Integer.MAX_VALUE, 1}, new int[]{21_474_837, 100})) {
                    assertTrue(repository.findPageInSkills(List.of(skill), request[0], request[1]).isEmpty());
                }
            });
        }

        @Test
        void unauthenticatedRequestsAre401WithNoStoreAndNoEffect() throws Exception {
            String before = bank();
            for (var request : operations(course, null)) {
                mvc.perform(request)
                        .andExpect(status().isUnauthorized())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            }
            assertEquals(before, bank());
        }

        @ParameterizedTest
        @ValueSource(strings = {"learner", "admin"})
        void learnersAndAdministratorsAre403BeforeAnyHandler(String role) throws Exception {
            String bearer = sessionToken(insertUser(role, "active"));
            String before = bank();
            for (var request : operations(course, bearer)) {
                mvc.perform(request)
                        .andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            }
            assertEquals(before, bank());
        }

        @Test
        void nonOwningInstructorIs403OnAPublishedCourseAnd404OnHiddenOrMissingOnes() throws Exception {
            String other = sessionToken(insertUser("instructor", "active"));
            String before = bank();
            for (var request : operations(course, other)) {
                mvc.perform(request).andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            for (UUID unavailable : List.of(hiddenCourse, UUID.randomUUID())) {
                for (var request : operations(unavailable, other)) {
                    mvc.perform(request).andExpect(status().isNotFound())
                            .andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(jsonPath("$.detail").value("The requested resource is unavailable."));
                }
            }
            // A malformed body never overtakes CT03: the non-owner still receives 403.
            mvc.perform(post("/api/courses/{c}/questions", course).header("Authorization", "Bearer " + other)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"unknown\":true}"))
                    .andExpect(status().isForbidden());
            // A form-encoded body is body input, not a query: it is 400 only after CT03 admits the owner,
            // while a genuine URI query stays 400 before CT03, even for a non-owner.
            String owned = sessionToken(owner);
            for (String path : List.of("POST /api/courses/{c}/questions", "PUT /api/courses/{c}/questions/{q}")) {
                String[] route = path.split(" ");
                for (String bearer : List.of(other, owned)) {
                    mvc.perform(request(HttpMethod.valueOf(route[0]), route[1], course, question)
                                    .header("Authorization", "Bearer " + bearer)
                                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("prompt=Pick"))
                            .andExpect(bearer.equals(other) ? status().isForbidden() : status().isBadRequest())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
                mvc.perform(request(HttpMethod.valueOf(route[0]), route[1] + "?x=1", course, question)
                                .header("Authorization", "Bearer " + other)
                                .contentType(MediaType.APPLICATION_JSON).content("{}"))
                        .andExpect(status().isBadRequest());
            }
            mvc.perform(post("/api/courses/{c}/questions", hiddenCourse).header("Authorization", "Bearer " + other)
                            .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("prompt=Pick"))
                    .andExpect(status().isNotFound());
            assertEquals(before, bank());
        }

        @Test
        void malformedPathQueryAndMediaTypeAre400ForTheOwner() throws Exception {
            String bearer = sessionToken(owner);
            for (String uri : List.of("/api/courses/not-a-uuid/questions", "/api/courses/" + course + "/questions/1-1-1-1-1",
                    "/api/courses/" + course + "/questions?skillId=" + skill, "/api/courses/" + course + "/questions?difficulty=easy",
                    "/api/courses/" + course + "/questions?page=-1", "/api/courses/" + course + "/questions?size=101",
                    "/api/courses/" + course + "/questions?page=2147483648", "/api/courses/" + course + "/questions/" + question + "?x=1")) {
                mvc.perform(get(uri).header("Authorization", "Bearer " + bearer))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            mvc.perform(post("/api/courses/{c}/questions", course).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.TEXT_PLAIN).content(validBody()))
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id = ?", Integer.class, skill));
        }

        @Test
        void malformedUtf8JsonIsRejectedAfterCourseAdmission() throws Exception {
            String path = "/api/courses/" + course + "/questions";
            String owned = sessionToken(owner);
            String outsider = sessionToken(insertUser("instructor", "active"));
            byte[] malformed = validBody().replace("Predict the output", "Predict x(")
                    .getBytes(java.nio.charset.StandardCharsets.UTF_8);
            int invalidByte = validBody().replace("Predict the output", "Predict x(").indexOf("x(");
            malformed[invalidByte] = (byte) 0xC3; // A UTF-8 lead byte followed by ASCII '(' is invalid.
            assertThrows(java.nio.charset.CharacterCodingException.class,
                    () -> java.nio.charset.StandardCharsets.UTF_8.newDecoder()
                            .decode(java.nio.ByteBuffer.wrap(malformed)));

            mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(malformed))
                    .andExpect(status().isUnauthorized());
            mvc.perform(post(path).header("Authorization", "Bearer " + outsider)
                            .contentType(MediaType.APPLICATION_JSON).content(malformed))
                    .andExpect(status().isForbidden())
                    .andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(post("/api/courses/{c}/questions", hiddenCourse)
                            .header("Authorization", "Bearer " + outsider)
                            .contentType(MediaType.APPLICATION_JSON).content(malformed))
                    .andExpect(status().isNotFound())
                    .andExpect(header().string("Cache-Control", "no-store"));

            // A genuine Unicode replacement character is valid data; it must remain distinct
            // from accepting a malformed byte sequence and silently manufacturing that character.
            String validUnicode = validBody().replace("Predict the output", "Predict \uFFFD(");
            mvc.perform(post(path).header("Authorization", "Bearer " + owned)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validUnicode.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.prompt").value("Predict \uFFFD("));

            String before = bank();
            mvc.perform(post(path).header("Authorization", "Bearer " + owned)
                            .contentType(MediaType.APPLICATION_JSON).content(malformed))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(header().string("Cache-Control", "no-store"));
            assertEquals(before, bank(), "Malformed JSON bytes must not create a modified Question");
        }

        @Test
        void ownerBodiesOutsideTheClosedContractAre400WithNoEffect() throws Exception {
            String bearer = sessionToken(owner);
            String valid = validBody();
            List<String> invalid = List.of(
                    valid.replace("}", ",\"extra\":1}"),
                    valid.replace("\"kind\"", "\"prompt\":\"dup\",\"kind\""),
                    valid.replace("\"Predict the output\"", "123"),
                    valid.replace("[true,false]", "[\"true\",\"false\"]"),
                    valid.replace("[true,false]", "[1,0]"),
                    valid.replace("[\"1\",\"2\"]", "[1,2]"),
                    valid.replace("\"Predict the output\"", "null"),
                    valid.replace(",\"difficulty\":\"easy\"", ""),
                    valid.replace("\"single_choice\"", "\"essay\""),
                    valid.replace("\"easy\"", "\"Easy\""),
                    valid.replace("[true,false]", "[true,true]"),
                    valid.replace("[true,false]", "[true]"),
                    valid.replace("\"Predict the output\"", "\"   \""),
                    valid.replace("\"Predict the output\"", "\"Predict \\ud800\""),
                    valid.replace("\"single_choice\"", "\"true_false\""),
                    valid + " {}",
                    "{",
                    "");
            String before = bank();
            for (String body : invalid) {
                for (var request : List.of(post("/api/courses/{c}/questions", course),
                        request(HttpMethod.PUT, "/api/courses/{c}/questions/{q}", course, question))) {
                    mvc.perform(request.header("Authorization", "Bearer " + bearer)
                                    .contentType(MediaType.APPLICATION_JSON).content(body))
                            .andExpect(status().isBadRequest())
                            .andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
                }
            }
            assertEquals(before, bank());
        }

        /**
         * Text PostgreSQL cannot store faithfully is 400 (NUL, an unpaired surrogate in the prompt or an
         * option); a supplementary character round-trips exactly. Raw bytes that are not UTF-8 are never a
         * 5xx and never store a value other than the one echoed to the caller.
         */
        @Test
        void unicodeBodiesAreStoredExactlyAsEchoedOrRejected() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course + "/questions";
            String before = bank();
            for (String body : List.of(validBody().replace("Predict the output", "Predict \\u0000"),
                    validBody().replace("[\"1\",\"2\"]", "[\"1\",\"\\udc00\"]"),
                    validBody().replace("[\"1\",\"2\"]", "[\"1\",\"\\ud83d\\ud83d\"]"))) {
                mvc.perform(post(base).header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(body))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            assertEquals(before, bank());

            String supplementary = "x \u2265 1 \uD83D\uDE42";
            String created = mvc.perform(post(base).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validBody().replace("Predict the output", supplementary).replace("\"2\"]", "\"\uD835\uDC65\"]")
                                    .getBytes(StandardCharsets.UTF_8)))
                    .andExpect(status().isCreated())
                    .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            JsonNode echoed = JSON.readTree(created);
            UUID createdId = UUID.fromString(echoed.get("id").asString());
            assertEquals(supplementary, echoed.get("prompt").asString());
            assertEquals(supplementary, jdbc.queryForObject("SELECT prompt FROM public.questions WHERE id = ?", String.class, createdId));
            assertEquals("\uD835\uDC65", jdbc.queryForObject("SELECT options[2] FROM public.questions WHERE id = ?", String.class, createdId));

            byte[] prefix = "{\"skillId\":\"".concat(skill.toString()).concat("\",\"prompt\":\"P ").getBytes(StandardCharsets.UTF_8);
            byte[] suffix = "\",\"kind\":\"single_choice\",\"difficulty\":\"easy\",\"options\":[\"1\",\"2\"],\"correctOptions\":[true,false]}"
                    .getBytes(StandardCharsets.UTF_8);
            for (byte[] raw : List.of(new byte[] {(byte) 0xC3, 0x28}, new byte[] {(byte) 0xED, (byte) 0xA0, (byte) 0x80},
                    new byte[] {(byte) 0xF4, (byte) 0x90, (byte) 0x80, (byte) 0x80}, new byte[] {(byte) 0xFF})) {
                byte[] body = new byte[prefix.length + raw.length + suffix.length];
                System.arraycopy(prefix, 0, body, 0, prefix.length);
                System.arraycopy(raw, 0, body, prefix.length, raw.length);
                System.arraycopy(suffix, 0, body, prefix.length + raw.length, suffix.length);
                var response = mvc.perform(post(base).header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(body))
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andReturn().getResponse();
                int status = response.getStatus();
                assertTrue(status == 201 || status == 400, "raw bytes " + HexFormat.of().formatHex(raw) + " gave " + status);
                if (status == 201) {
                    JsonNode stored = JSON.readTree(response.getContentAsString(StandardCharsets.UTF_8));
                    String prompt = stored.get("prompt").asString();
                    assertTrue(prompt.codePoints().noneMatch(c -> c >= Character.MIN_SURROGATE && c <= Character.MAX_SURROGATE), prompt);
                    assertEquals(prompt, jdbc.queryForObject("SELECT prompt FROM public.questions WHERE id = ?", String.class,
                            UUID.fromString(stored.get("id").asString())));
                }
            }
        }

        /** CT23.questions: a QuizQuestion or AttemptAnswer reference freezes and protects the definition. */
        @Test
        void referencedQuestionsConflictOverHttpAndKeepTheirDefinition() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course + "/questions/" + question;
            UUID quiz = UUID.randomUUID(), attempt = UUID.randomUUID(), learner = insertUser("learner", "active");
            try {
                jdbc.update("INSERT INTO public.quizzes (id, course_id, title, kind, time_limit_seconds, publication_status) "
                        + "VALUES (?, ?, 'Referencing quiz', 'practice', 60, 'hidden')", quiz, course);
                jdbc.update("INSERT INTO public.quiz_questions (id, quiz_id, question_id, position) VALUES (?, ?, ?, 1)",
                        UUID.randomUUID(), quiz, question);
                String before = bank();
                // Membership alone: the unused definition may still be replaced, but not deleted.
                mvc.perform(request(HttpMethod.DELETE, base).header("Authorization", "Bearer " + bearer))
                        .andExpect(status().isConflict())
                        .andExpect(header().string("Cache-Control", "no-store"));
                assertEquals(before, bank());
                mvc.perform(request(HttpMethod.PUT, base).header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(validBody()))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.prompt").value("Predict the output"));

                // An AttemptAnswer makes every definition field immutable, and the delete stays refused.
                jdbc.update("INSERT INTO public.attempts (id, user_id, quiz_id, attempt_number, started_at, expires_at) "
                        + "VALUES (?, ?, ?, 1, now(), now() + interval '5 minutes')", attempt, learner, quiz);
                jdbc.update("INSERT INTO public.attempt_answers (id, attempt_id, question_id, position, selected_options) "
                        + "VALUES (?, ?, ?, 1, ARRAY[false,false])", UUID.randomUUID(), attempt, question);
                String used = bank();
                mvc.perform(request(HttpMethod.PUT, base).header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(validBody().replace("Predict the output", "Changed")))
                        .andExpect(status().isConflict());
                mvc.perform(request(HttpMethod.DELETE, base).header("Authorization", "Bearer " + bearer))
                        .andExpect(status().isConflict());
                assertEquals(used, bank());
                // The used definition stays readable by its owner, key included.
                mvc.perform(get(base).header("Authorization", "Bearer " + bearer))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.correctOptions[0]").value(true));
            } finally {
                jdbc.update("DELETE FROM public.attempt_answers WHERE attempt_id = ?", attempt);
                jdbc.update("DELETE FROM public.attempts WHERE id = ?", attempt);
                jdbc.update("DELETE FROM public.quiz_questions WHERE quiz_id = ?", quiz);
                jdbc.update("DELETE FROM public.quizzes WHERE id = ?", quiz);
            }
        }

        /** AD07's CT40 producer and CO14's guard are integrated: the owner's operations reach real rows. */
        @Test
        void admittedOwnerOperationsUseTheRealCt40ProducerAndCourseGuard() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course + "/questions";
            mvc.perform(get(base).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(1))
                    .andExpect(jsonPath("$.content[0].id").value(question.toString()));
            mvc.perform(get(base + "/" + question).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.correctOptions[0]").value(true));

            String created = mvc.perform(post(base).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON).content(validBody()))
                    .andExpect(status().isCreated())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.skillId").value(skill.toString()))
                    .andReturn().getResponse().getContentAsString();
            UUID createdId = UUID.fromString(JSON.readTree(created).get("id").asString());
            assertEquals(skill, jdbc.queryForObject("SELECT skill_id FROM public.questions WHERE id = ?", UUID.class, createdId));

            // A skill of another Course (even the same owner's) is the producer's concealed 404 and writes nothing.
            UUID foreignSkill = UUID.randomUUID();
            jdbc.update("INSERT INTO public.skills (id, course_id, name) VALUES (?, ?, 'Foreign skill')", foreignSkill, hiddenCourse);
            String before = bank();
            for (var request : List.of(post(base), request(HttpMethod.PUT, base + "/" + createdId))) {
                mvc.perform(request.header("Authorization", "Bearer " + bearer).contentType(MediaType.APPLICATION_JSON)
                                .content(validBody().replace(skill.toString(), foreignSkill.toString())))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.detail").value("The requested resource is unavailable."));
            }
            assertEquals(before, bank());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id = ?", Integer.class, foreignSkill));

            mvc.perform(request(HttpMethod.PUT, base + "/" + createdId).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON).content(validBody().replace("Predict the output", "Replaced")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.prompt").value("Replaced"));
            mvc.perform(request(HttpMethod.DELETE, base + "/" + createdId).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(createdId.toString()));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE id = ?", Integer.class, createdId));
            jdbc.update("DELETE FROM public.skills WHERE id = ?", foreignSkill);
        }
    }

    /** Unconfigured delivery: the rest of the backend runs; recovery acknowledges but never issues. */
    @Nested
    @TestPropertySource(properties = {"codemastery.security.password-reset.smtp-host=",
            "codemastery.security.password-reset.smtp-password=<SET_ME_SMTP_PASSWORD>"})
    class UnconfiguredRecoveryDelivery {

        @Autowired
        private com.codemastery.common.config.AppConfig.PasswordResetActivation activation;

        @Test
        void unrelatedOperationsAndHealthWorkWhileRecoveryIssuesNothing() throws Exception {
            assertFalse(activation.isActive(), "this context must run with recovery delivery inactive");
            assertTrue(activation.inactiveReason().endsWith("SMTP_HOST"), activation.inactiveReason());
            mvc.perform(get("/actuator/health")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("UP"));
            String email = newEmail();
            String password = syntheticPassword();
            testEmails.add(email);
            // Existing accounts remain usable; disabled transport must not create an
            // unverified replacement account through the newly proof-required API.
            jdbc.update("INSERT INTO public.users VALUES (?,?,?,?,?,?)", UUID.randomUUID(), email,
                    PASSWORDS.encode(password), "QA01 Existing Account", "learner", "active");
            mvc.perform(post("/api/auth/registration-email-requests").contentType(MediaType.APPLICATION_JSON)
                    .content(JSON.writeValueAsString(Map.of("email",newEmail()))))
                    .andExpect(status().isServiceUnavailable());
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(JSON.writeValueAsString(Map.of("email", email, "password", password))))
                    .andExpect(status().isOk());

            assertEquals(RESET_ACK, requestReset(email));
            assertEquals(RESET_ACK, requestReset(newEmail()));

            UUID userId = jdbc.queryForObject("SELECT id FROM public.users WHERE email = ?", UUID.class, email);
            assertEquals(0, resetTokenCount(userId));
            org.mockito.Mockito.verifyNoInteractions(resetEmailDelivery);
        }
    }

    /**
     * ADR014 refresh sessions over the real security chain and PostgreSQL: cookie issuance,
     * rotation, replay and grace, concurrency, logout, revocation and CSRF/Origin rules.
     * The test CORS origin is the HTTP loopback default, so the cookie is {@code cm_refresh}.
     */
    @Nested
    class RefreshSessions {

        private static final String ORIGIN = "http://localhost:5173";
        private static final String COOKIE = "cm_refresh";

        private record Signed(String accessToken, String refreshToken, UUID userId) { }

        private Signed signIn(String email, String password) throws Exception {
            MvcResult result = mvc.perform(post("/api/auth/login").header("Origin", ORIGIN)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(JSON.writeValueAsString(Map.of("email", email, "password", password))))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andReturn();
            JsonNode body = JSON.readTree(result.getResponse().getContentAsString());
            return new Signed(body.get("accessToken").asString(), cookieValue(result),
                    UUID.fromString(body.get("user").get("id").asString()));
        }

        private Signed newSession() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            insertActiveAccountWithPassword(email, password);
            return signIn(email, password);
        }

        private org.springframework.test.web.servlet.ResultActions refresh(String token) throws Exception {
            var request = post("/api/auth/refresh").header("Origin", ORIGIN);
            if (token != null) {
                request.cookie(new jakarta.servlet.http.Cookie(COOKIE, token));
            }
            return mvc.perform(request);
        }

        private String cookieValue(MvcResult result) {
            String header = result.getResponse().getHeader("Set-Cookie");
            assertTrue(header != null && header.startsWith(COOKIE + "="), "refresh cookie issued");
            return header.substring(COOKIE.length() + 1, header.indexOf(';'));
        }

        private int protectedStatus(String accessToken) throws Exception {
            return mvc.perform(get("/api/me/courses").header("Authorization", "Bearer " + accessToken))
                    .andReturn().getResponse().getStatus();
        }

        private UUID sessionOf(String refreshToken) throws Exception {
            return jdbc.queryForObject("SELECT session_id FROM public.refresh_tokens WHERE token_digest = ?",
                    UUID.class, sha256(java.util.Base64.getUrlDecoder().decode(refreshToken)));
        }

        private boolean revoked(UUID session) {
            return Boolean.TRUE.equals(jdbc.queryForObject(
                    "SELECT revoked_at IS NOT NULL FROM public.refresh_sessions WHERE id = ?", Boolean.class, session));
        }

        @Test
        void loginIssuesAnHttpOnlyCookieStoresOnlyItsDigestAndBindsTheAccessToken() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            insertActiveAccountWithPassword(email, password);
            MvcResult result = mvc.perform(post("/api/auth/login").header("Origin", ORIGIN)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(JSON.writeValueAsString(Map.of("email", email, "password", password))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.tokenType").value("Bearer"))
                    .andExpect(jsonPath("$.expiresIn").value(900))
                    .andReturn();
            String setCookie = result.getResponse().getHeader("Set-Cookie");
            assertTrue(setCookie.matches("cm_refresh=[A-Za-z0-9_-]{43}; Path=/; Max-Age=86400; Expires=.+; HttpOnly; SameSite=Strict"),
                    setCookie);
            assertFalse(setCookie.contains("Domain"));
            JsonNode body = JSON.readTree(result.getResponse().getContentAsString());
            assertEquals(Set.of("accessToken", "tokenType", "expiresIn", "user"), Set.copyOf(body.propertyNames()));
            assertFalse(result.getResponse().getContentAsString().contains(cookieValue(result)));

            UUID userId = UUID.fromString(body.get("user").get("id").asString());
            UUID session = sessionOf(cookieValue(result));
            assertEquals(userId, jdbc.queryForObject("SELECT user_id FROM public.refresh_sessions WHERE id = ?",
                    UUID.class, session));
            assertEquals(Boolean.TRUE, jdbc.queryForObject("SELECT expires_at = created_at + interval '7 days' "
                    + "FROM public.refresh_sessions WHERE id = ?", Boolean.class, session));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_tokens WHERE token_digest = ?",
                    Integer.class, (Object) cookieValue(result).getBytes(java.nio.charset.StandardCharsets.US_ASCII)));
            assertEquals(session, tokens.parse(body.get("accessToken").asString()).sessionId());
            assertEquals(200, protectedStatus(body.get("accessToken").asString()));
        }

        @Test
        void refreshRotatesTheTokenKeepsTheSessionAndReturnsTheLoginRepresentation() throws Exception {
            Signed first = newSession();
            MvcResult rotated = refresh(first.refreshToken())
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.user.id").value(first.userId().toString()))
                    .andReturn();
            String next = cookieValue(rotated);
            assertNotEquals(first.refreshToken(), next);
            UUID session = sessionOf(first.refreshToken());
            assertEquals(session, sessionOf(next));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.refresh_tokens WHERE session_id = ? "
                    + "AND consumed_at IS NULL", Integer.class, session));
            String access = JSON.readTree(rotated.getResponse().getContentAsString()).get("accessToken").asString();
            assertEquals(200, protectedStatus(access));
            assertEquals(200, protectedStatus(first.accessToken()));
            refresh(next).andExpect(status().isOk());
        }

        @Test
        void reuseInsideTheGraceWindowIsRejectedWithoutRevokingTheFamily() throws Exception {
            Signed first = newSession();
            String next = cookieValue(refresh(first.refreshToken()).andExpect(status().isOk()).andReturn());
            MvcResult reused = refresh(first.refreshToken()).andExpect(status().isUnauthorized())
                    .andExpect(header().string("WWW-Authenticate", "Bearer"))
                    .andExpect(header().doesNotExist("Set-Cookie")).andReturn();
            assertFalse(reused.getResponse().getContentAsString().contains(first.refreshToken()));
            assertFalse(revoked(sessionOf(next)));
            refresh(next).andExpect(status().isOk());
        }

        @ParameterizedTest
        @ValueSource(booleans = {false, true})
        void replayAfterTheGraceWindowRevokesTheFamilyAndItsAccessTokens(boolean expired) throws Exception {
            String email = newEmail(), password = syntheticPassword();
            insertActiveAccountWithPassword(email, password);
            Signed first = signIn(email, password);
            Signed other = signIn(email, password);
            UUID family = sessionOf(first.refreshToken());
            assertNotEquals(family, sessionOf(other.refreshToken()));
            MvcResult rotated = refresh(first.refreshToken()).andExpect(status().isOk()).andReturn();
            String next = cookieValue(rotated);
            String nextAccess = JSON.readTree(rotated.getResponse().getContentAsString()).get("accessToken").asString();
            assertEquals(family, sessionOf(next));

            // Age the whole rotation together. Both tokens must fit the same seven-day session.
            assertEquals(2, jdbc.update("""
                    WITH fixture AS (
                        SELECT now() - CASE WHEN ? THEN interval '24 hours 5 seconds' ELSE interval '1 minute' END AS issued,
                               now() - interval '31 seconds' AS rotated
                    ), aged AS (
                        UPDATE refresh_sessions SET created_at=issued, expires_at=issued + interval '168 hours'
                        FROM fixture WHERE id=? RETURNING id, issued, rotated
                    )
                    UPDATE refresh_tokens t SET
                        issued_at = CASE WHEN consumed_at IS NULL THEN rotated ELSE issued END,
                        consumed_at = CASE WHEN consumed_at IS NOT NULL THEN rotated END,
                        expires_at = CASE WHEN consumed_at IS NULL THEN rotated ELSE issued END + interval '24 hours'
                    FROM aged WHERE t.session_id = aged.id
                    """, expired, family));
            assertEquals(expired, jdbc.queryForObject("""
                    SELECT p.expires_at <= now() FROM refresh_sessions s
                    JOIN refresh_tokens p ON p.session_id=s.id
                    JOIN refresh_tokens n ON n.session_id=s.id
                    WHERE s.id=? AND p.token_digest=? AND n.token_digest=?
                        AND s.created_at=p.issued_at AND p.issued_at <= p.consumed_at AND p.consumed_at < p.expires_at
                        AND p.consumed_at <= now() - interval '30 seconds' AND n.issued_at=p.consumed_at
                        AND n.consumed_at IS NULL AND now() < n.expires_at AND n.expires_at <= s.expires_at
                    """, Boolean.class, family, sha256(java.util.Base64.getUrlDecoder().decode(first.refreshToken())),
                    sha256(java.util.Base64.getUrlDecoder().decode(next))));
            assertFalse(revoked(family));
            assertEquals(family, tokens.parse(first.accessToken()).sessionId());
            assertEquals(family, tokens.parse(nextAccess).sessionId());
            assertEquals(200, protectedStatus(first.accessToken()));
            assertEquals(200, protectedStatus(nextAccess));
            refresh(first.refreshToken()).andExpect(status().isUnauthorized())
                    .andExpect(header().string("Cache-Control", "no-store")).andExpect(header().doesNotExist("Set-Cookie"));
            assertTrue(revoked(family));
            refresh(next).andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("Set-Cookie"));
            assertEquals(401, protectedStatus(first.accessToken()));
            assertEquals(401, protectedStatus(nextAccess));
            assertFalse(revoked(sessionOf(other.refreshToken())));
            assertEquals(200, protectedStatus(other.accessToken()));
            refresh(other.refreshToken()).andExpect(status().isOk());
        }

        @Test
        void concurrentRefreshesOfOneTokenProduceExactlyOneRotationAndNoRevocation() throws Exception {
            Signed first = newSession();
            int callers = 6;
            ExecutorService pool = boundedWorkers(Executors.newFixedThreadPool(callers));
            try {
                CountDownLatch ready = new CountDownLatch(callers), start = new CountDownLatch(1);
                List<Future<MvcResult>> results = new ArrayList<>();
                for (int i = 0; i < callers; i++) {
                    results.add(pool.submit(() -> {
                        ready.countDown();
                        start.await(10, TimeUnit.SECONDS);
                        return refresh(first.refreshToken()).andReturn();
                    }));
                }
                assertTrue(ready.await(10, TimeUnit.SECONDS));
                start.countDown();
                List<MvcResult> done = new ArrayList<>();
                for (Future<MvcResult> result : results) {
                    done.add(result.get(30, TimeUnit.SECONDS));
                }
                assertEquals(1, done.stream().filter(r -> r.getResponse().getStatus() == 200).count());
                assertEquals(callers - 1, done.stream().filter(r -> r.getResponse().getStatus() == 401).count());
                UUID session = sessionOf(first.refreshToken());
                assertFalse(revoked(session));
                assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM public.refresh_tokens WHERE session_id = ?",
                        Integer.class, session));
                String winner = done.stream().filter(r -> r.getResponse().getStatus() == 200)
                        .map(this::cookieValue).findFirst().orElseThrow();
                refresh(winner).andExpect(status().isOk());
            } finally {
                shutdownWorkers(pool);
            }
        }

        @Test
        void logoutRevokesTheSessionAndItsAccessTokensAndAlwaysDeletesTheCookie() throws Exception {
            Signed first = newSession();
            String cleared = mvc.perform(post("/api/auth/logout").header("Origin", ORIGIN)
                            .cookie(new jakarta.servlet.http.Cookie(COOKIE, first.refreshToken())))
                    .andExpect(status().isNoContent())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andReturn().getResponse().getHeader("Set-Cookie");
            assertTrue(cleared.startsWith("cm_refresh=; Path=/; Max-Age=0;") && cleared.contains("HttpOnly")
                    && cleared.contains("SameSite=Strict"), cleared);
            assertTrue(revoked(sessionOf(first.refreshToken())));
            assertEquals(401, protectedStatus(first.accessToken()));
            refresh(first.refreshToken()).andExpect(status().isUnauthorized());
            for (String value : new String[]{null, "malformed", first.refreshToken()}) {
                var request = post("/api/auth/logout").header("Origin", ORIGIN);
                if (value != null) {
                    request.cookie(new jakarta.servlet.http.Cookie(COOKIE, value));
                }
                mvc.perform(request).andExpect(status().isNoContent()).andExpect(header().exists("Set-Cookie"));
            }
        }

        @Test
        void missingMalformedUnknownExpiredAndAmbiguousCookiesFailClosedWithoutSettingACookie() throws Exception {
            Signed first = newSession();
            for (String token : new String[]{null, "", "short", first.refreshToken() + "A",
                    first.refreshToken().substring(0, 42) + "!", java.util.Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(new byte[32])}) {
                refresh(token).andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("Set-Cookie"));
            }
            mvc.perform(post("/api/auth/refresh").header("Origin", ORIGIN)
                            .cookie(new jakarta.servlet.http.Cookie(COOKIE, first.refreshToken()),
                                    new jakarta.servlet.http.Cookie(COOKIE, first.refreshToken())))
                    .andExpect(status().isUnauthorized());
            jdbc.update("UPDATE public.refresh_tokens SET issued_at = issued_at - interval '25 hours', "
                    + "expires_at = expires_at - interval '24 hours' WHERE session_id = ?", sessionOf(first.refreshToken()));
            refresh(first.refreshToken()).andExpect(status().isUnauthorized());
            assertFalse(revoked(sessionOf(first.refreshToken())));

            Signed second = newSession();
            jdbc.update("UPDATE public.refresh_sessions SET created_at = created_at - interval '8 days', "
                    + "expires_at = expires_at - interval '7 days' WHERE id = ?", sessionOf(second.refreshToken()));
            refresh(second.refreshToken()).andExpect(status().isUnauthorized());
            assertEquals(401, protectedStatus(second.accessToken()));
        }

        @Test
        void lockedAccountsCannotRefreshAndTheirSessionIsRevoked() throws Exception {
            Signed first = newSession();
            jdbc.update("UPDATE public.users SET account_status = 'locked' WHERE id = ?", first.userId());
            refresh(first.refreshToken()).andExpect(status().isUnauthorized());
            assertTrue(revoked(sessionOf(first.refreshToken())));
            jdbc.update("UPDATE public.users SET account_status = 'active' WHERE id = ?", first.userId());
            refresh(first.refreshToken()).andExpect(status().isUnauthorized());
            assertEquals(401, protectedStatus(first.accessToken()));
        }

        @Test
        void refreshReturnsTheCurrentRoleAfterARoleChange() throws Exception {
            Signed first = newSession();
            jdbc.update("UPDATE public.users SET role = 'instructor' WHERE id = ?", first.userId());
            refresh(first.refreshToken()).andExpect(status().isOk()).andExpect(jsonPath("$.user.role").value("Instructor"));
            assertEquals(403, protectedStatus(first.accessToken()));
        }

        @Test
        void loginReplacementRevokesThePresentedSessionAndOldSessionsBeyondTheCapAreRevoked() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, password);
            Signed first = signIn(email, password);
            List<UUID> older = new ArrayList<>();
            for (int i = 0; i < 10; i++) {
                UUID session = UUID.randomUUID();
                older.add(session);
                jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) VALUES "
                        + "(?,?,now() - make_interval(hours => ?),now() + interval '1 day')", session, userId, 20 - i);
            }
            MvcResult replaced = mvc.perform(post("/api/auth/login").header("Origin", ORIGIN)
                            .cookie(new jakarta.servlet.http.Cookie(COOKIE, first.refreshToken()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(JSON.writeValueAsString(Map.of("email", email, "password", password))))
                    .andExpect(status().isOk()).andReturn();
            assertTrue(revoked(sessionOf(first.refreshToken())));
            assertTrue(revoked(older.getFirst()), "oldest session beyond the cap of 10 is revoked");
            assertEquals(10, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ? "
                    + "AND revoked_at IS NULL", Integer.class, userId));
            refresh(cookieValue(replaced)).andExpect(status().isOk());
        }

        @Test
        void cookieOperationsRejectUntrustedOriginsAndCrossSiteFetchMetadata() throws Exception {
            Signed first = newSession();
            jakarta.servlet.http.Cookie cookie = new jakarta.servlet.http.Cookie(COOKIE, first.refreshToken());
            for (String path : List.of("/api/auth/refresh", "/api/auth/logout")) {
                mvc.perform(post(path).cookie(cookie)).andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.detail").value("Access is denied."));
                mvc.perform(post(path).cookie(cookie).header("Origin", "https://attacker.example.test"))
                        .andExpect(status().isForbidden());
                mvc.perform(post(path).cookie(cookie).header("Origin", "null")).andExpect(status().isForbidden());
                mvc.perform(post(path).cookie(cookie).header("Origin", ORIGIN).header("Sec-Fetch-Site", "cross-site"))
                        .andExpect(status().isForbidden());
                mvc.perform(post(path).cookie(cookie).header("Origin", ORIGIN).header("Sec-Fetch-Mode", "navigate"))
                        .andExpect(status().isForbidden());
            }
            assertFalse(revoked(sessionOf(first.refreshToken())));
            refresh(first.refreshToken()).andExpect(status().isOk());
            mvc.perform(post("/api/auth/refresh").header("Origin", ORIGIN).header("Sec-Fetch-Site", "same-site")
                    .header("Sec-Fetch-Mode", "cors").cookie(cookie)).andExpect(status().isUnauthorized());

            String email = newEmail(), password = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, password);
            mvc.perform(post("/api/auth/login").header("Origin", "https://attacker.example.test")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(JSON.writeValueAsString(Map.of("email", email, "password", password))))
                    .andExpect(status().isForbidden());
            mvc.perform(post("/api/auth/login").header("Sec-Fetch-Site", "cross-site")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(JSON.writeValueAsString(Map.of("email", email, "password", password))))
                    .andExpect(status().isForbidden());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ?",
                    Integer.class, userId));
        }

        @Test
        void signInPurgesExpiredSessionsWithTheirTokensAndKeepsLiveOnes() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, password);
            UUID expired = UUID.randomUUID(), live = UUID.randomUUID();
            jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) VALUES "
                    + "(?,?,now() - interval '9 days',now() - interval '2 days'),"
                    + "(?,?,now() - interval '1 day',now() + interval '6 days')", expired, userId, live, userId);
            jdbc.update("INSERT INTO public.refresh_tokens (id,session_id,token_digest,issued_at,expires_at) "
                    + "VALUES (?,?,?,now() - interval '9 days',now() - interval '8 days')",
                    UUID.randomUUID(), expired, sha256(new byte[]{1}));
            signIn(email, password);
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE id = ?",
                    Integer.class, expired));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_tokens WHERE session_id = ?",
                    Integer.class, expired));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE id = ?",
                    Integer.class, live));
        }

        @Test
        void trustedOriginsMatchIgnoringAsciiCaseLikeCors() throws Exception {
            Signed first = newSession();
            mvc.perform(post("/api/auth/refresh").header("Origin", "HTTP://LOCALHOST:5173")
                            .cookie(new jakarta.servlet.http.Cookie(COOKIE, first.refreshToken())))
                    .andExpect(status().isOk());
        }

        // ---- Independent-review remediation F01–F03 (ADR014 §15): forced interleavings. ----

        @Test void failedLockFixtureConstructionReturnsItsConnection() throws Exception {
            var pool = dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class);
            int active = pool.getHikariPoolMXBean().getActiveConnections();
            assertEquals("22012", assertThrows(java.sql.SQLException.class,
                    () -> new HeldLock("SELECT 1/0")).getSQLState());
            assertEquals(active, pool.getHikariPoolMXBean().getActiveConnections(),
                    "A constructor that fails cannot rely on try-with-resources to close its connection");
            assertEquals(1, jdbc.queryForObject("SELECT 1", Integer.class));
        }

        /** A row lock held on a separate connection; closing it commits (or rolls back) and releases. */
        private final class HeldLock implements AutoCloseable {
            private final java.sql.Connection connection;

            HeldLock(String sql, Object... ids) throws Exception {
                connection = dataSource.getConnection();
                try {
                    connection.setAutoCommit(false);
                    try (var statement = connection.prepareStatement(sql)) {
                        for (int i = 0; i < ids.length; i++) {
                            statement.setObject(i + 1, ids[i]);
                        }
                        statement.executeQuery().close();
                    }
                } catch (Exception | Error failure) {
                    try { connection.close(); } catch (Exception close) { failure.addSuppressed(close); }
                    throw failure;
                }
            }

            void execute(String sql, Object... values) throws Exception {
                try (var statement = connection.prepareStatement(sql)) {
                    for (int i = 0; i < values.length; i++) {
                        statement.setObject(i + 1, values[i]);
                    }
                    statement.executeUpdate();
                }
            }

            @Override
            public void close() throws Exception {
                try {
                    connection.commit();
                } finally {
                    connection.close();
                }
            }
        }

        /** Waits (bounded) until PostgreSQL reports at least {@code count} backends blocked on a lock. */
        private void awaitLockWaiters(int count) throws Exception {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
            while (jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
                    + "AND wait_event_type = 'Lock'", Integer.class) < count) {
                assertTrue(System.nanoTime() < deadline, "expected " + count + " lock waiters");
                Thread.onSpinWait();
            }
        }

        private int activeSessions(UUID userId) {
            return jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ? "
                    + "AND revoked_at IS NULL AND expires_at > now()", Integer.class, userId);
        }

        private org.springframework.test.web.servlet.ResultActions login(String email, String password, String cookie)
                throws Exception {
            var request = post("/api/auth/login").header("Origin", ORIGIN).contentType(MediaType.APPLICATION_JSON)
                    .content(JSON.writeValueAsString(Map.of("email", email, "password", password)));
            if (cookie != null) {
                request.cookie(new jakarta.servlet.http.Cookie(COOKIE, cookie));
            }
            return mvc.perform(request);
        }

        @Test
        void f01AResetCommittedAfterVerificationRejectsTheStaleSignIn() throws Exception {
            String email = newEmail(), oldPassword = syntheticPassword(), newPassword = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, oldPassword);
            com.codemastery.modules.auth.domain.model.User verified = authService.authenticate(email, oldPassword);
            confirmReset(storedCapability(userId), newPassword).andExpect(status().isOk());
            assertThrows(org.springframework.security.authentication.BadCredentialsException.class,
                    () -> refreshSessions.start(verified, java.util.Optional.empty()));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ?",
                    Integer.class, userId));
        }

        @Test
        void f01BResetCommittingWhileIssuanceWaitsForTheAccountLockRejectsIt() throws Exception {
            String email = newEmail(), oldPassword = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, oldPassword);
            com.codemastery.modules.auth.domain.model.User verified = authService.authenticate(email, oldPassword);
            ExecutorService pool = boundedWorkers(Executors.newSingleThreadExecutor());
            try {
                Future<?> issuance;
                try (HeldLock reset = new HeldLock("SELECT id FROM public.users WHERE id = ? FOR UPDATE", userId)) {
                    issuance = pool.submit(() -> refreshSessions.start(verified, java.util.Optional.empty()));
                    awaitLockWaiters(1);
                    // The holder now commits exactly what a reset commits: a new hash.
                    reset.execute("UPDATE public.users SET password_hash = ? WHERE id = ?",
                            PASSWORDS.encode(syntheticPassword()), userId);
                }
                var failure = assertThrows(java.util.concurrent.ExecutionException.class,
                        () -> issuance.get(30, TimeUnit.SECONDS));
                assertTrue(failure.getCause() instanceof org.springframework.security.authentication.BadCredentialsException);
            } finally {
                shutdownWorkers(pool);
            }
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ?",
                    Integer.class, userId));
        }

        @Test
        void f01CIssuanceCommittingBeforeAWaitingResetIsRevokedByIt() throws Exception {
            String email = newEmail(), oldPassword = syntheticPassword(), newPassword = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, oldPassword);
            Signed earlier = signIn(email, oldPassword);
            UUID earlierSession = sessionOf(earlier.refreshToken());
            String capability = storedCapability(userId);
            ExecutorService pool = boundedWorkers(Executors.newFixedThreadPool(2));
            try {
                Future<MvcResult> signIn;
                Future<Integer> reset;
                // Holding the earlier session row stops the sign-in after it took the account lock
                // (its login-replacement revoke waits); the reset then queues on the account lock.
                try (HeldLock ignored = new HeldLock("SELECT id FROM public.refresh_sessions WHERE id = ? FOR UPDATE",
                        earlierSession)) {
                    signIn = pool.submit(() -> login(email, oldPassword, earlier.refreshToken()).andReturn());
                    awaitLockWaiters(1);
                    reset = pool.submit(() -> confirmReset(capability, newPassword).andReturn().getResponse().getStatus());
                    awaitLockWaiters(2);
                }
                MvcResult issued = signIn.get(30, TimeUnit.SECONDS);
                assertEquals(200, issued.getResponse().getStatus());
                assertEquals(200, reset.get(30, TimeUnit.SECONDS));
                UUID issuedSession = sessionOf(cookieValue(issued));
                assertTrue(revoked(issuedSession), "the reset revokes the session issued just before it");
                refresh(cookieValue(issued)).andExpect(status().isUnauthorized());
                String access = JSON.readTree(issued.getResponse().getContentAsString()).get("accessToken").asString();
                assertEquals(401, protectedStatus(access));
            } finally {
                shutdownWorkers(pool);
            }
        }

        @Test
        void f01DAccountLockedAfterVerificationRejectsIssuance() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, password);
            com.codemastery.modules.auth.domain.model.User verified = authService.authenticate(email, password);
            jdbc.update("UPDATE public.users SET account_status = 'locked' WHERE id = ?", userId);
            assertThrows(org.springframework.security.authentication.BadCredentialsException.class,
                    () -> refreshSessions.start(verified, java.util.Optional.empty()));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ?",
                    Integer.class, userId));
        }

        @Test
        void rotationQueuedTogetherWithAResetEndsRevokedWhicheverRunsFirst() throws Exception {
            String email = newEmail(), oldPassword = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, oldPassword);
            Signed first = signIn(email, oldPassword);
            UUID session = sessionOf(first.refreshToken());
            String capability = storedCapability(userId);
            ExecutorService pool = boundedWorkers(Executors.newFixedThreadPool(2));
            try {
                Future<MvcResult> rotation;
                Future<Integer> reset;
                try (HeldLock ignored = new HeldLock("SELECT id FROM public.refresh_sessions WHERE id = ? FOR UPDATE", session)) {
                    rotation = pool.submit(() -> refresh(first.refreshToken()).andReturn());
                    awaitLockWaiters(1);
                    reset = pool.submit(() -> confirmReset(capability, syntheticPassword()).andReturn().getResponse().getStatus());
                    awaitLockWaiters(2);
                }
                MvcResult rotated = rotation.get(30, TimeUnit.SECONDS);
                assertEquals(200, reset.get(30, TimeUnit.SECONDS));
                assertTrue(revoked(session));
                if (rotated.getResponse().getStatus() == 200) {
                    refresh(cookieValue(rotated)).andExpect(status().isUnauthorized());
                    String access = JSON.readTree(rotated.getResponse().getContentAsString()).get("accessToken").asString();
                    assertEquals(401, protectedStatus(access));
                } else {
                    assertEquals(401, rotated.getResponse().getStatus());
                }
                assertEquals(401, protectedStatus(first.accessToken()));
            } finally {
                shutdownWorkers(pool);
            }
        }

        @Test
        void clockRollbackStillRevokesPresentedSession() {
            UUID userId = insertUser("learner", "active");
            var account = userRepository.findById(userId).orElseThrow();
            Instant issuedAt = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
            var issued = clockedSessions(issuedAt).start(account, java.util.Optional.empty());
            var afterRollback = clockedSessions(issuedAt.minusSeconds(5));

            afterRollback.end(java.util.Optional.of(issued.refreshToken()));
            afterRollback.end(java.util.Optional.of(issued.refreshToken()));

            assertEquals(issuedAt, jdbc.queryForObject(
                    "SELECT revoked_at FROM public.refresh_sessions WHERE id = ?",
                    java.sql.Timestamp.class, issued.sessionId()).toInstant());
            assertTrue(userRepository.findSessionUser(userId, issued.sessionId(), issuedAt).isEmpty());
        }

        @Test
        void clockRollbackCapRevokesOlderSessionsAndRetainsNewIssuance() {
            UUID userId = insertUser("learner", "active");
            var account = userRepository.findById(userId).orElseThrow();
            Instant issuedAt = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
            var beforeRollback = clockedSessions(issuedAt);
            for (int i = 0; i < RefreshSessionService.MAX_ACTIVE_SESSIONS; i++) {
                beforeRollback.start(account, java.util.Optional.empty());
            }

            var issued = clockedSessions(issuedAt.minusSeconds(5))
                    .start(account, java.util.Optional.empty());

            assertFalse(revoked(issued.sessionId()), "the new session survives cap enforcement");
            assertEquals(RefreshSessionService.MAX_ACTIVE_SESSIONS, activeSessions(userId));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions "
                    + "WHERE user_id = ? AND revoked_at = created_at", Integer.class, userId));
        }

        private RefreshSessionService clockedSessions(Instant instant) {
            return new RefreshSessionService(userRepository, transactionManager,
                    java.time.Clock.fixed(instant, java.time.ZoneOffset.UTC),
                    new io.micrometer.core.instrument.simple.SimpleMeterRegistry());
        }

        // ---- Second independent-review remediation N01 (ADR014 §16). ----

        @Test
        void n01DelayedIssuanceReturnsASessionItsOwnCapEnforcementDidNotRevoke() throws Exception {
            String emailA = newEmail(), emailB = newEmail(), password = syntheticPassword();
            insertActiveAccountWithPassword(emailA, password);
            UUID userB = insertActiveAccountWithPassword(emailB, password);
            Signed cookieOfA = signIn(emailA, password);
            UUID sessionA = sessionOf(cookieOfA.refreshToken());
            com.codemastery.modules.auth.domain.model.User verifiedB = authService.authenticate(emailB, password);
            ExecutorService pool = boundedWorkers(Executors.newSingleThreadExecutor());
            RefreshSessionService.IssuedSession delayed;
            try {
                Future<RefreshSessionService.IssuedSession> waiting;
                // The sign-in to B presenting A's cookie waits on A's session row (cross-account
                // replacement) while ten other sign-ins to B commit.
                try (HeldLock ignored = new HeldLock("SELECT id FROM public.refresh_sessions WHERE id = ? FOR UPDATE",
                        sessionA)) {
                    waiting = pool.submit(() -> refreshSessions.start(verifiedB,
                            java.util.Optional.of(cookieOfA.refreshToken())));
                    awaitLockWaiters(1);
                    for (int i = 0; i < 10; i++) {
                        refreshSessions.start(verifiedB, java.util.Optional.empty());
                    }
                }
                delayed = waiting.get(30, TimeUnit.SECONDS);
            } finally {
                shutdownWorkers(pool);
            }
            assertFalse(revoked(delayed.sessionId()), "issuance must not revoke the session it returns");
            refresh(delayed.refreshToken()).andExpect(status().isOk());
            assertEquals(RefreshSessionService.MAX_ACTIVE_SESSIONS, activeSessions(userB));
            assertTrue(revoked(sessionA));
            // A later, separately committed sign-in revokes the then-oldest session as usual.
            UUID oldest = jdbc.queryForObject("SELECT id FROM public.refresh_sessions WHERE user_id = ? "
                    + "AND revoked_at IS NULL ORDER BY created_at, id LIMIT 1", UUID.class, userB);
            refreshSessions.start(verifiedB, java.util.Optional.empty());
            assertTrue(revoked(oldest));
            assertEquals(RefreshSessionService.MAX_ACTIVE_SESSIONS, activeSessions(userB));
        }

        @Test
        void n01CapNeverSelectsTheIssuingSessionEvenOnATimestampTie() throws Exception {
            UUID userId = insertUser("learner", "active");
            Instant tie = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
            List<UUID> sessions = new ArrayList<>();
            for (int i = 0; i < 11; i++) {
                UUID session = UUID.randomUUID();
                sessions.add(session);
                jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) VALUES (?,?,?,?)",
                        session, userId, java.sql.Timestamp.from(tie), java.sql.Timestamp.from(tie.plus(Duration.ofDays(7))));
            }
            for (UUID candidate : sessions) {
                jdbc.update("UPDATE public.refresh_sessions SET revoked_at = NULL WHERE user_id = ?", userId);
                Integer revokedRows = new org.springframework.transaction.support.TransactionTemplate(transactionManager)
                        .execute(status -> userRepository.revokeRefreshSessionsBeyond(userId,
                                RefreshSessionService.MAX_ACTIVE_SESSIONS, tie, candidate));
                assertEquals(1, revokedRows);
                assertFalse(revoked(candidate), "the issuing session is never a cap candidate");
            }
            assertEquals(RefreshSessionService.MAX_ACTIVE_SESSIONS, activeSessions(userId));
        }

        @Test
        void f02ElevenConcurrentIssuancesFromNoSessionKeepExactlyTenActive() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, password);
            com.codemastery.modules.auth.domain.model.User verified = authService.authenticate(email, password);
            int callers = 11;
            ExecutorService pool = boundedWorkers(Executors.newFixedThreadPool(callers));
            try {
                List<Future<?>> issued = new ArrayList<>();
                // All 11 transactions queue on the same lock and are released together.
                try (HeldLock ignored = new HeldLock("SELECT id FROM public.users WHERE id = ? FOR UPDATE", userId)) {
                    for (int i = 0; i < callers; i++) {
                        issued.add(pool.submit(() -> refreshSessions.start(verified, java.util.Optional.empty())));
                    }
                    awaitLockWaiters(callers);
                }
                for (Future<?> result : issued) {
                    result.get(60, TimeUnit.SECONDS);
                }
            } finally {
                shutdownWorkers(pool);
            }
            assertEquals(RefreshSessionService.MAX_ACTIVE_SESSIONS, activeSessions(userId));
            assertEquals(callers, jdbc.queryForObject("SELECT count(*) FROM public.refresh_sessions WHERE user_id = ?",
                    Integer.class, userId));
        }

        @Test
        void f02ConcurrentReplacementsAboveTheCapLeaveAtMostTenActive() throws Exception {
            String email = newEmail(), password = syntheticPassword();
            UUID userId = insertActiveAccountWithPassword(email, password);
            Signed a = signIn(email, password), b = signIn(email, password);
            for (int i = 0; i < 10; i++) {
                jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) VALUES "
                        + "(?,?,now() - make_interval(hours => ?),now() + interval '1 day')", UUID.randomUUID(), userId, 30 - i);
            }
            ExecutorService pool = boundedWorkers(Executors.newFixedThreadPool(2));
            try {
                List<Future<Integer>> results = new ArrayList<>();
                try (HeldLock ignored = new HeldLock("SELECT id FROM public.users WHERE id = ? FOR UPDATE", userId)) {
                    for (Signed presented : List.of(a, b)) {
                        results.add(pool.submit(() -> login(email, password, presented.refreshToken())
                                .andReturn().getResponse().getStatus()));
                    }
                    awaitLockWaiters(2);
                }
                for (Future<Integer> result : results) {
                    assertEquals(200, result.get(60, TimeUnit.SECONDS));
                }
            } finally {
                shutdownWorkers(pool);
            }
            assertTrue(revoked(sessionOf(a.refreshToken())));
            assertTrue(revoked(sessionOf(b.refreshToken())));
            assertEquals(RefreshSessionService.MAX_ACTIVE_SESSIONS, activeSessions(userId));
        }

        @Test
        void f03OppositeCrossAccountReplacementsBothSucceedWithoutDeadlock() throws Exception {
            String emailA = newEmail(), emailB = newEmail(), password = syntheticPassword();
            UUID userA = insertActiveAccountWithPassword(emailA, password);
            UUID userB = insertActiveAccountWithPassword(emailB, password);
            Signed cookieOfA = signIn(emailA, password), cookieOfB = signIn(emailB, password);
            UUID sessionA = sessionOf(cookieOfA.refreshToken()), sessionB = sessionOf(cookieOfB.refreshToken());
            ExecutorService pool = boundedWorkers(Executors.newFixedThreadPool(2));
            try {
                Future<Integer> browserX, browserY;
                // Holding both old session rows makes the two sign-ins overlap: the previous design
                // then locked A's then B's sessions in X and B's then A's in Y (PostgreSQL 40P01).
                try (HeldLock ignored = new HeldLock("SELECT id FROM public.refresh_sessions WHERE id IN (?, ?) "
                        + "ORDER BY id FOR UPDATE", sessionA, sessionB)) {
                    browserX = pool.submit(() -> login(emailA, password, cookieOfB.refreshToken())
                            .andReturn().getResponse().getStatus());
                    browserY = pool.submit(() -> login(emailB, password, cookieOfA.refreshToken())
                            .andReturn().getResponse().getStatus());
                    awaitLockWaiters(2);
                }
                assertEquals(200, browserX.get(60, TimeUnit.SECONDS));
                assertEquals(200, browserY.get(60, TimeUnit.SECONDS));
            } finally {
                shutdownWorkers(pool);
            }
            assertTrue(revoked(sessionA));
            assertTrue(revoked(sessionB));
            assertEquals(1, activeSessions(userA));
            assertEquals(1, activeSessions(userB));
        }

        @Test
        void onlyCookieOperationsAdmitCredentialedCorsForTheConfiguredOrigin() throws Exception {
            mvc.perform(options("/api/auth/refresh").header("Origin", ORIGIN)
                            .header("Access-Control-Request-Method", "POST"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Origin", ORIGIN))
                    .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
            mvc.perform(options("/api/auth/refresh").header("Origin", ORIGIN)
                            .header("Access-Control-Request-Method", "POST")
                            .header("Access-Control-Request-Headers", "Authorization"))
                    .andExpect(status().isForbidden());
            mvc.perform(options("/api/me/courses").header("Origin", ORIGIN)
                            .header("Access-Control-Request-Method", "GET")
                            .header("Access-Control-Request-Headers", "Authorization"))
                    .andExpect(status().isOk())
                    .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
        }
    }

    /**
     * CT23 quiz composition, publication and reads (ADR007 §§5–7, B3-O01/O03) through the production
     * security chain, CT03, CT18 and PostgreSQL: Learner-only list, Instructor-only authoring and owner
     * reads, Course ownership/membership precedence, closed bodies and no-store on every outcome. The
     * Course guard (CO14 #177) and CT40 producer (AD07 #165) are absent, so an admitted owner's write
     * fails closed with a safe 500 and no effect; reads run against real rows seeded here.
     */
    @Nested
    class QuizEndpoints {

        private final List<UUID> courses = new ArrayList<>();
        private UUID owner;
        private UUID course;
        private UUID hiddenCourse;
        private UUID skill;
        private UUID q1;
        private UUID q2;
        private UUID quiz;

        @BeforeEach
        void fixtures() {
            owner = insertUser("instructor", "active");
            course = insertCourse(owner, "published");
            hiddenCourse = insertCourse(owner, "hidden");
            skill = UUID.randomUUID();
            jdbc.update("INSERT INTO public.skills (id, course_id, name) VALUES (?, ?, 'QA01 quiz skill')", skill, course);
            q1 = insertQuestion("Prompt one", "ARRAY[true,false]");
            q2 = insertQuestion("Prompt two", "ARRAY[false,true]");
            quiz = insertQuiz(course, "Loops", "hidden", q2, q1);
        }

        @AfterEach
        void removeFixtures() {
            requireSharedPostgresqlIsolation();
            // Memberships first: a quiz may reference a question of another fixture Course.
            for (UUID id : courses) {
                jdbc.update("DELETE FROM public.quiz_questions WHERE quiz_id IN (SELECT id FROM public.quizzes WHERE course_id = ?)", id);
                jdbc.update("DELETE FROM public.quizzes WHERE course_id = ?", id);
            }
            for (UUID id : courses) {
                jdbc.update("DELETE FROM public.questions WHERE skill_id IN (SELECT id FROM public.skills WHERE course_id = ?)", id);
                jdbc.update("DELETE FROM public.skills WHERE course_id = ?", id);
                jdbc.update("DELETE FROM public.enrollments WHERE course_id = ?", id);
                jdbc.update("DELETE FROM public.courses WHERE id = ?", id);
            }
            courses.clear();
        }

        private UUID insertCourse(UUID instructor, String status) {
            UUID id = UUID.randomUUID();
            courses.add(id);
            jdbc.update("INSERT INTO public.courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                    + "VALUES (?, ?, 'QA01 quizzes', 'CT23 fixture', ?, false)", id, instructor, status);
            return id;
        }

        private UUID insertQuestion(String prompt, String key) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO public.questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                    + "VALUES (?, ?, ?, 'single_choice', 'easy', ARRAY['A','B'], " + key + ")", id, skill, prompt);
            return id;
        }

        private UUID insertQuiz(UUID courseId, String title, String status, UUID... members) {
            return insertQuiz(UUID.randomUUID(), courseId, title, status, members);
        }

        private UUID insertQuiz(UUID id, UUID courseId, String title, String status, UUID... members) {
            jdbc.update("INSERT INTO public.quizzes (id, course_id, title, kind, time_limit_seconds, publication_status) "
                    + "VALUES (?, ?, ?, 'practice', 600, ?)", id, courseId, title, status);
            for (int index = 0; index < members.length; index++) {
                jdbc.update("INSERT INTO public.quiz_questions (id, quiz_id, question_id, position) VALUES (?, ?, ?, ?)",
                        UUID.randomUUID(), id, members[index], index + 1);
            }
            return id;
        }

        private void enrol(UUID learner, UUID courseId, String status) {
            jdbc.update("INSERT INTO public.enrollments (id, user_id, course_id, status) VALUES (?, ?, ?, ?)",
                    UUID.randomUUID(), learner, courseId, status);
        }

        private String validBody() {
            return "{\"title\":\"Loops II\",\"kind\":\"test\",\"timeLimitSeconds\":120,\"questionIds\":[\"" + q1 + "\"]}";
        }

        @Test
        void quizUtf8JsonIsRejectedAfterCourseAdmissionWithoutChangingValidUnicode() throws Exception {
            String owned = sessionToken(owner);
            String outsider = sessionToken(insertUser("instructor", "active"));
            String template = validBody().replace("Loops II", "X(");
            byte[] malformed = template.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            malformed[template.indexOf("X(")] = (byte) 0xC3;
            for (String route : List.of("POST /quizzes", "PUT /quizzes/" + quiz)) {
                String[] operation = route.split(" ");
                for (UUID scope : List.of(course, hiddenCourse)) {
                    mvc.perform(request(HttpMethod.valueOf(operation[0]),
                                    "/api/courses/" + scope + operation[1])
                                    .header("Authorization", "Bearer " + outsider)
                                    .contentType(MediaType.APPLICATION_JSON).content(malformed))
                            .andExpect(scope.equals(course) ? status().isForbidden() : status().isNotFound())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
                mvc.perform(request(HttpMethod.valueOf(operation[0]), "/api/courses/" + course + operation[1])
                                .header("Authorization", "Bearer " + owned)
                                .contentType(MediaType.APPLICATION_JSON).content(malformed))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id=?", Integer.class, course));
            assertEquals("Loops", jdbc.queryForObject("SELECT title FROM public.quizzes WHERE id=?", String.class, quiz));
            mvc.perform(post("/api/courses/{c}/quizzes", course).header("Authorization", "Bearer " + owned)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validBody().replace("Loops II", "\uFFFD\uD83D\uDE00")
                                    .getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.title").value("\uFFFD\uD83D\uDE00"));
        }

        @ParameterizedTest
        @ValueSource(strings = {"answers", "submission"})
        void attemptAnswerBodiesRejectOverlongUtf8WithoutSavingOrSubmitting(String operation) throws Exception {
            UUID learner = insertUser("learner", "active");
            enrol(learner, course, "active");
            String bearer = sessionToken(learner);
            UUID fixedQuestion = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
            jdbc.update("INSERT INTO public.questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                            + "VALUES (?, ?, 'UTF8 prompt', 'single_choice', 'easy', ARRAY['A','B'], ARRAY[true,false])",
                    fixedQuestion, skill);
            UUID live = insertQuiz(course, "UTF8 attempts", "published", fixedQuestion);
            String base = "/api/courses/" + course + "/quizzes/" + live + "/attempts";
            MvcResult started = mvc.perform(post(base).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isCreated()).andReturn();
            UUID attempt = UUID.fromString(JSON.readTree(started.getResponse().getContentAsString())
                    .get("attemptId").asString());
            var submissions = new java.util.concurrent.atomic.AtomicInteger();
            ApplicationListener<ApplicationEvent> observer = event -> {
                if (event instanceof PayloadApplicationEvent<?> payload && payload.getPayload() instanceof
                        QuizSubmittedEvent submitted && submitted.attemptId().equals(attempt)) {
                    submissions.incrementAndGet();
                }
            };
            var multicaster = context.getBean("applicationEventMulticaster", ApplicationEventMulticaster.class);
            multicaster.addApplicationListener(observer);
            try {
                String json = "{\"answers\":[{\"questionId\":\"" + fixedQuestion
                        + "\",\"selectedOptions\":[true,false]}]}";
                int replaced = json.indexOf(fixedQuestion.toString());
                byte[] before = json.substring(0, replaced).getBytes(StandardCharsets.UTF_8);
                byte[] after = json.substring(replaced + 1).getBytes(StandardCharsets.UTF_8);
                byte[] malformed = java.nio.ByteBuffer.allocate(before.length + 2 + after.length)
                        .put(before).put((byte) 0xC1).put((byte) 0xA1).put(after).array();
                MvcResult result = mvc.perform(request(operation.equals("answers") ? HttpMethod.PUT : HttpMethod.POST,
                                base + "/" + attempt + "/" + operation)
                                .header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(malformed)).andReturn();
                org.junit.jupiter.api.Assertions.assertAll(
                        () -> assertEquals(400, result.getResponse().getStatus()),
                        () -> assertEquals("no-store", result.getResponse().getHeader("Cache-Control")),
                        () -> assertEquals(0, submissions.get()),
                        () -> assertEquals(Boolean.TRUE, jdbc.queryForObject(
                                "SELECT submitted_at IS NULL AND score_percentage IS NULL FROM public.attempts WHERE id = ?",
                                Boolean.class, attempt)),
                        () -> assertEquals(Boolean.TRUE, jdbc.queryForObject(
                                "SELECT selected_options = ARRAY[false,false] AND is_correct IS NULL "
                                        + "FROM public.attempt_answers WHERE attempt_id = ?",
                                Boolean.class, attempt)));
                mvc.perform(put(base + "/" + attempt + "/answers").header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(json))
                        .andExpect(status().isOk());
                assertEquals(Boolean.TRUE, jdbc.queryForObject(
                        "SELECT selected_options = ARRAY[true,false] FROM public.attempt_answers WHERE attempt_id = ?",
                        Boolean.class, attempt));
                // The pre-decoder byte parser accepted exactly one leading UTF-8 signature.
                byte[] withBom = ("\uFEFF" + json).getBytes(StandardCharsets.UTF_8);
                mvc.perform(request(operation.equals("answers") ? HttpMethod.PUT : HttpMethod.POST,
                                base + "/" + attempt + "/" + operation)
                                .header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(withBom))
                        .andExpect(status().isOk());
                assertEquals(operation.equals("submission"), jdbc.queryForObject(
                        "SELECT submitted_at IS NOT NULL FROM public.attempts WHERE id = ?", Boolean.class, attempt));
                assertEquals(operation.equals("submission") ? 1 : 0, submissions.get());
            } finally {
                multicaster.removeApplicationListener(observer);
                jdbc.update("DELETE FROM public.notifications WHERE user_id = ?", learner);
                jdbc.update("DELETE FROM public.attempt_answers WHERE attempt_id = ?", attempt);
                jdbc.update("DELETE FROM public.attempts WHERE id = ?", attempt);
            }
        }

        @Test
        void attemptFormBodyDoesNotPreemptCourseAdmission() throws Exception {
            UUID member = insertUser("learner", "active");
            enrol(member, course, "active");
            String admitted = sessionToken(member);
            String outsider = sessionToken(insertUser("learner", "active"));
            UUID attempt = UUID.randomUUID();
            for (String route : List.of("POST /attempts", "PUT /attempts/" + attempt + "/answers",
                    "POST /attempts/" + attempt + "/submission")) {
                String[] operation = route.split(" ");
                for (UUID scope : List.of(course, hiddenCourse)) {
                    mvc.perform(request(HttpMethod.valueOf(operation[0]),
                                    "/api/courses/" + scope + "/quizzes/" + quiz + operation[1])
                                    .header("Authorization", "Bearer " + outsider)
                                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("answers=invalid"))
                            .andExpect(scope.equals(course) ? status().isForbidden() : status().isNotFound())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
                mvc.perform(request(HttpMethod.valueOf(operation[0]),
                                "/api/courses/" + course + "/quizzes/" + quiz + operation[1])
                                .header("Authorization", "Bearer " + admitted)
                                .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("answers=invalid"))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
                mvc.perform(request(HttpMethod.valueOf(operation[0]),
                                "/api/courses/" + course + "/quizzes/" + quiz + operation[1] + "?unexpected=1")
                                .header("Authorization", "Bearer " + outsider)
                                .contentType(MediaType.APPLICATION_JSON).content("{}"))
                        .andExpect(status().isBadRequest());
            }
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.attempts WHERE quiz_id=?", Integer.class, quiz));
        }

        /** The six Instructor operations against one Course; bodies are valid. */
        private List<org.springframework.test.web.servlet.RequestBuilder> instructorOperations(UUID courseId, String bearer) {
            String base = "/api/courses/" + courseId;
            return authorized(bearer, List.of(
                    get(base + "/owned-quizzes"),
                    get(base + "/quizzes/" + quiz),
                    post(base + "/quizzes").contentType(MediaType.APPLICATION_JSON).content(validBody()),
                    request(HttpMethod.PUT, base + "/quizzes/" + quiz).contentType(MediaType.APPLICATION_JSON).content(validBody()),
                    request(HttpMethod.DELETE, base + "/quizzes/" + quiz),
                    request(HttpMethod.PUT, base + "/quizzes/" + quiz + "/publication")
                            .contentType(MediaType.APPLICATION_JSON).content("{\"publicationStatus\":\"published\"}")));
        }

        private List<org.springframework.test.web.servlet.RequestBuilder> authorized(String bearer,
                List<org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder> builders) {
            List<org.springframework.test.web.servlet.RequestBuilder> requests = new ArrayList<>();
            for (var builder : builders) {
                requests.add(bearer == null ? builder : builder.header("Authorization", "Bearer " + bearer));
            }
            return requests;
        }

        private org.springframework.test.web.servlet.RequestBuilder learnerList(UUID courseId, String bearer) {
            return authorized(bearer, List.of(get("/api/courses/" + courseId + "/quizzes"))).getFirst();
        }

        private String quizState() {
            return jdbc.queryForObject("SELECT coalesce(string_agg(q.id::text || q.title || q.kind || q.time_limit_seconds "
                    + "|| q.publication_status || coalesce(m.members, ''), ',' ORDER BY q.id), '') FROM public.quizzes q "
                    + "LEFT JOIN (SELECT quiz_id, string_agg(question_id::text || ':' || position, ';' ORDER BY position) members "
                    + "FROM public.quiz_questions GROUP BY quiz_id) m ON m.quiz_id = q.id WHERE q.course_id IN (?, ?)",
                    String.class, course, hiddenCourse);
        }

        @Test
        void unauthenticatedRequestsAre401WithNoStoreAndNoEffect() throws Exception {
            String before = quizState();
            List<org.springframework.test.web.servlet.RequestBuilder> requests = new ArrayList<>(instructorOperations(course, null));
            requests.add(learnerList(course, null));
            for (var request : requests) {
                mvc.perform(request)
                        .andExpect(status().isUnauthorized())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            }
            assertEquals(before, quizState());
        }

        @Test
        void routesAdmitOnlyTheirRoleBeforeAnyHandler() throws Exception {
            String before = quizState();
            UUID enrolled = insertUser("learner", "active");
            enrol(enrolled, course, "active");
            String learner = sessionToken(enrolled);
            String admin = sessionToken(insertUser("admin", "active"));
            for (var request : instructorOperations(course, learner)) {
                mvc.perform(request).andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            List<org.springframework.test.web.servlet.RequestBuilder> adminRequests = new ArrayList<>(instructorOperations(course, admin));
            adminRequests.add(learnerList(course, admin));
            for (var request : adminRequests) {
                mvc.perform(request).andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            // The owning Instructor has no Learner list access either.
            mvc.perform(learnerList(course, sessionToken(owner))).andExpect(status().isForbidden())
                    .andExpect(header().string("Cache-Control", "no-store"));
            assertEquals(before, quizState());
        }

        @Test
        void nonOwningInstructorIs403OnAPublishedCourseAnd404OnHiddenOrMissingOnes() throws Exception {
            String other = sessionToken(insertUser("instructor", "active"));
            String before = quizState();
            for (var request : instructorOperations(course, other)) {
                mvc.perform(request).andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            for (UUID unavailable : List.of(hiddenCourse, UUID.randomUUID())) {
                for (var request : instructorOperations(unavailable, other)) {
                    mvc.perform(request).andExpect(status().isNotFound())
                            .andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(jsonPath("$.detail").value("The requested resource is unavailable."));
                }
            }
            // A malformed body never overtakes CT03: the non-owner still receives 403.
            mvc.perform(post("/api/courses/{c}/quizzes", course).header("Authorization", "Bearer " + other)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"unknown\":true}"))
                    .andExpect(status().isForbidden());
            mvc.perform(request(HttpMethod.PUT, "/api/courses/{c}/quizzes/{q}/publication", course, quiz)
                            .header("Authorization", "Bearer " + other)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"published\":true}"))
                    .andExpect(status().isForbidden());
            // A form-encoded body is body input, not a query: it is 400 only after CT03 admits the owner.
            String owned = sessionToken(owner);
            for (String path : List.of("POST /api/courses/{c}/quizzes", "PUT /api/courses/{c}/quizzes/{q}",
                    "PUT /api/courses/{c}/quizzes/{q}/publication")) {
                String[] route = path.split(" ");
                for (String bearer : List.of(other, owned)) {
                    mvc.perform(request(HttpMethod.valueOf(route[0]), route[1], course, quiz)
                                    .header("Authorization", "Bearer " + bearer)
                                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("publicationStatus=published"))
                            .andExpect(bearer.equals(other) ? status().isForbidden() : status().isBadRequest())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
            }
            mvc.perform(post("/api/courses/{c}/quizzes", hiddenCourse).header("Authorization", "Bearer " + other)
                            .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("title=Draft"))
                    .andExpect(status().isNotFound());
            assertEquals(before, quizState());
        }

        @Test
        void malformedPathQueryAndMediaTypeAre400ForTheOwner() throws Exception {
            String bearer = sessionToken(owner);
            for (String uri : List.of("/api/courses/not-a-uuid/owned-quizzes", "/api/courses/" + course + "/quizzes/1-1-1-1-1",
                    "/api/courses/" + course + "/owned-quizzes?published=true", "/api/courses/" + course + "/owned-quizzes?page=-1",
                    "/api/courses/" + course + "/owned-quizzes?size=101", "/api/courses/" + course + "/owned-quizzes?size=0",
                    "/api/courses/" + course + "/owned-quizzes?page=2147483648", "/api/courses/" + course + "/owned-quizzes?page=1&page=2",
                    "/api/courses/" + course + "/quizzes/" + quiz + "?x=1")) {
                mvc.perform(get(uri).header("Authorization", "Bearer " + bearer))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            mvc.perform(post("/api/courses/{c}/quizzes", course).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.TEXT_PLAIN).content(validBody()))
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id = ?", Integer.class, course));
        }

        @Test
        void ownerBodiesOutsideTheClosedContractAre400WithNoEffect() throws Exception {
            String bearer = sessionToken(owner);
            String valid = validBody();
            List<String> invalidWrites = List.of(
                    valid.replace("}", ",\"extra\":1}"),
                    valid.replace("\"kind\"", "\"title\":\"dup\",\"kind\""),
                    valid.replace("120", "\"120\""),
                    valid.replace("120", "1.5"),
                    valid.replace("120", "0"),
                    valid.replace("120", "2147483648"),
                    valid.replace("\"test\"", "\"exam\""),
                    valid.replace("\"Loops II\"", "\"   \""),
                    valid.replace("\"Loops II\"", "\"Loops \\ud800\""),
                    valid.replace("\"Loops II\"", "null"),
                    valid.replace(",\"timeLimitSeconds\":120", ""),
                    valid.replace("[\"" + q1 + "\"]", "[\"" + q1 + "\",\"" + q1 + "\"]"),
                    valid.replace("[\"" + q1 + "\"]", "[null]"),
                    valid + " {}",
                    "{",
                    "");
            String before = quizState();
            for (String body : invalidWrites) {
                for (var request : List.of(post("/api/courses/{c}/quizzes", course),
                        request(HttpMethod.PUT, "/api/courses/{c}/quizzes/{q}", course, quiz))) {
                    mvc.perform(request.header("Authorization", "Bearer " + bearer)
                                    .contentType(MediaType.APPLICATION_JSON).content(body))
                            .andExpect(status().isBadRequest())
                            .andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
                }
            }
            for (String body : List.of("{\"published\":true}", "{\"publicationStatus\":\"PUBLISHED\"}",
                    "{\"publicationStatus\":true}", "{\"publicationStatus\":\"hidden\",\"x\":1}", "{}", "")) {
                mvc.perform(request(HttpMethod.PUT, "/api/courses/{c}/quizzes/{q}/publication", course, quiz)
                                .header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content(body))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            assertEquals(before, quizState());
        }

        /** AD07's CT40 producer scopes membership and publication inside CO14's guard. */
        @Test
        void membershipAndPublicationUseTheRealCt40ProducerAndReachTheLearner() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course;
            String created = mvc.perform(post(base + "/quizzes").header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON).content(validBody()))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.questions[0].question.id").value(q1.toString()))
                    .andReturn().getResponse().getContentAsString();
            UUID composed = UUID.fromString(JSON.readTree(created).get("id").asString());
            mvc.perform(request(HttpMethod.PUT, base + "/quizzes/" + composed).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"Ordered\",\"kind\":\"practice\",\"timeLimitSeconds\":90,\"questionIds\":[\""
                                    + q2 + "\",\"" + q1 + "\"]}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.questions[0].position").value(1))
                    .andExpect(jsonPath("$.questions[0].question.id").value(q2.toString()))
                    .andExpect(jsonPath("$.questions[1].question.id").value(q1.toString()));

            // A question of another Course is the same concealed 404 and writes nothing.
            UUID foreignSkill = UUID.randomUUID(), foreignQuestion = UUID.randomUUID();
            jdbc.update("INSERT INTO public.skills (id, course_id, name) VALUES (?, ?, 'Foreign skill')", foreignSkill, hiddenCourse);
            jdbc.update("INSERT INTO public.questions (id, skill_id, prompt, kind, difficulty, options, correct_options) "
                    + "VALUES (?, ?, 'Foreign prompt', 'single_choice', 'easy', ARRAY['A','B'], ARRAY[true,false])",
                    foreignQuestion, foreignSkill);
            String before = quizState();
            mvc.perform(post(base + "/quizzes").header("Authorization", "Bearer " + bearer).contentType(MediaType.APPLICATION_JSON)
                            .content(validBody().replace(q1.toString(), foreignQuestion.toString())))
                    .andExpect(status().isNotFound());
            assertEquals(before, quizState());

            mvc.perform(request(HttpMethod.PUT, base + "/quizzes/" + composed + "/publication").header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"publicationStatus\":\"published\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.published").value(true));
            mvc.perform(request(HttpMethod.PUT, base + "/quizzes/" + composed).header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON).content(validBody()))
                    .andExpect(status().isConflict());

            UUID learner = insertUser("learner", "active");
            enrol(learner, course, "active");
            String page = mvc.perform(learnerList(course, sessionToken(learner)))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            JsonNode listed = JSON.readTree(page).get("content");
            assertEquals(1, listed.size());
            assertEquals(composed.toString(), listed.get(0).get("id").asString());
            assertEquals(2, listed.get(0).get("questionCount").asInt());
            assertFalse(page.contains("correctOptions") || page.contains("Prompt"), page);
            jdbc.update("DELETE FROM public.enrollments WHERE user_id = ?", learner);
            jdbc.update("DELETE FROM public.questions WHERE id = ?", foreignQuestion);
            jdbc.update("DELETE FROM public.skills WHERE id = ?", foreignSkill);
        }

        /** Writes that need no question scope run in CO14's Course-root unit against real rows. */
        @Test
        void guardOnlyWritesCommitThroughTheCourseRootUnit() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course;
            UUID live = insertQuiz(course, "Live", "published", q1);

            String created = mvc.perform(post(base + "/quizzes").header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"Draft\",\"kind\":\"practice\",\"timeLimitSeconds\":60,\"questionIds\":[]}"))
                    .andExpect(status().isCreated())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.published").value(false))
                    .andExpect(jsonPath("$.questionCount").value(0))
                    .andReturn().getResponse().getContentAsString();
            UUID draft = UUID.fromString(JSON.readTree(created).get("id").asString());
            assertEquals("hidden", jdbc.queryForObject("SELECT publication_status FROM public.quizzes WHERE id = ? AND course_id = ?",
                    String.class, draft, course));

            // Hiding is idempotent and never touches membership; a published quiz is frozen against deletion.
            for (UUID target : List.of(quiz, live)) {
                mvc.perform(request(HttpMethod.PUT, base + "/quizzes/" + target + "/publication")
                                .header("Authorization", "Bearer " + bearer)
                                .contentType(MediaType.APPLICATION_JSON).content("{\"publicationStatus\":\"hidden\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.published").value(false));
            }
            assertEquals("hidden", jdbc.queryForObject("SELECT publication_status FROM public.quizzes WHERE id = ?", String.class, live));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quiz_questions WHERE quiz_id = ?", Integer.class, live));
            UUID frozen = insertQuiz(course, "Frozen", "published", q2);
            mvc.perform(request(HttpMethod.DELETE, base + "/quizzes/" + frozen).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isConflict());

            mvc.perform(request(HttpMethod.DELETE, base + "/quizzes/" + quiz).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(quiz.toString()))
                    .andExpect(jsonPath("$.questions[0].question.id").value(q2.toString()));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE id = ?", Integer.class, quiz));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.quiz_questions WHERE quiz_id = ?", Integer.class, quiz));
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE id IN (?, ?)", Integer.class, q1, q2));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quiz_questions WHERE quiz_id = ?", Integer.class, frozen));
        }

        @Test
        void ownerReadsReturnRealRowsInCollateCThenUuidOrderWithKeys() throws Exception {
            UUID low = UUID.fromString("00000000-0000-0000-0000-000000000001");
            UUID high = UUID.fromString("ffffffff-ffff-ffff-ffff-fffffffffffe");
            insertQuiz(high, course, "Same", "published");
            insertQuiz(low, course, "Same", "hidden");
            insertQuiz(course, "😀 emoji", "hidden");
            insertQuiz(course, "� replacement", "hidden");
            insertQuiz(course, "apple", "published", q1);
            insertQuiz(hiddenCourse, "Elsewhere", "published");
            String bearer = sessionToken(owner);

            String page = mvc.perform(get("/api/courses/{c}/owned-quizzes", course).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.totalElements").value(6))
                    .andExpect(jsonPath("$.totalPages").value(1))
                    .andReturn().getResponse().getContentAsString();
            JsonNode content = JSON.readTree(page).get("content");
            List<String> titles = new ArrayList<>();
            content.forEach(item -> titles.add(item.get("title").asString()));
            // Byte order: "L" < "S" < "a" < U+FFFD (EF BF BD) < U+1F600 (F0 9F 98 80); equal titles by UUID.
            assertEquals(List.of("Loops", "Same", "Same", "apple", "� replacement", "😀 emoji"), titles);
            assertEquals(low.toString(), content.get(1).get("id").asString());
            assertEquals(high.toString(), content.get(2).get("id").asString());
            JsonNode loops = content.get(0);
            assertEquals(2, loops.get("questionCount").asInt());
            assertEquals(q2.toString(), loops.get("questions").get(0).get("question").get("id").asString());
            assertEquals(1, loops.get("questions").get(0).get("position").asInt());
            assertEquals("[false,true]", loops.get("questions").get(0).get("question").get("correctOptions").toString());
            assertEquals(Set.of("id", "courseId", "title", "kind", "timeLimitSeconds", "published", "questionCount", "questions"),
                    Set.copyOf(loops.propertyNames()));

            mvc.perform(get("/api/courses/{c}/owned-quizzes?page=1&size=4", course).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.content.length()").value(2))
                    .andExpect(jsonPath("$.content[0].title").value("� replacement"))
                    .andExpect(jsonPath("$.totalElements").value(6))
                    .andExpect(jsonPath("$.totalPages").value(2));
            mvc.perform(get("/api/courses/{c}/owned-quizzes?page=9", course).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.content.length()").value(0))
                    .andExpect(jsonPath("$.totalElements").value(6));

            mvc.perform(get("/api/courses/{c}/quizzes/{q}", course, quiz).header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.published").value(false))
                    .andExpect(jsonPath("$.questions[1].position").value(2))
                    .andExpect(jsonPath("$.questions[1].question.id").value(q1.toString()))
                    .andExpect(jsonPath("$.questions[1].question.correctOptions[0]").value(true));
            // A quiz of another Course, or no quiz at all, is the same safe 404 under this Course.
            UUID foreignQuiz = jdbc.queryForObject("SELECT id FROM public.quizzes WHERE course_id = ?", UUID.class, hiddenCourse);
            for (UUID unavailable : List.of(foreignQuiz, UUID.randomUUID())) {
                mvc.perform(get("/api/courses/{c}/quizzes/{q}", course, unavailable).header("Authorization", "Bearer " + bearer))
                        .andExpect(status().isNotFound())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.detail").value("The requested resource is unavailable."));
            }
        }

        @Test
        void learnerListShowsOnlyPublishedQuizzesOfAnAdmittedCourseWithoutKeys() throws Exception {
            UUID published = insertQuiz(course, "Arrays", "published", q1, q2);
            insertQuiz(course, "Zero", "published");
            insertQuiz(hiddenCourse, "Hidden course quiz", "published");
            UUID active = insertUser("learner", "active");
            UUID completed = insertUser("learner", "active");
            UUID left = insertUser("learner", "active");
            UUID stranger = insertUser("learner", "active");
            enrol(active, course, "active");
            enrol(completed, course, "completed");
            enrol(left, course, "left");
            enrol(active, hiddenCourse, "active");

            for (UUID learner : List.of(active, completed)) {
                String body = mvc.perform(learnerList(course, sessionToken(learner)))
                        .andExpect(status().isOk())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.totalElements").value(2))
                        .andExpect(jsonPath("$.content[0].id").value(published.toString()))
                        .andExpect(jsonPath("$.content[0].questionCount").value(2))
                        .andExpect(jsonPath("$.content[0].published").value(true))
                        .andExpect(jsonPath("$.content[1].title").value("Zero"))
                        .andExpect(jsonPath("$.content[1].questionCount").value(0))
                        .andReturn().getResponse().getContentAsString();
                JsonNode first = JSON.readTree(body).get("content").get(0);
                assertEquals(Set.of("id", "courseId", "title", "kind", "timeLimitSeconds", "published", "questionCount"),
                        Set.copyOf(first.propertyNames()));
                assertFalse(body.contains("Loops") || body.contains("Prompt") || body.contains("correctOptions"));
            }
            for (UUID denied : List.of(left, stranger)) {
                mvc.perform(learnerList(course, sessionToken(denied)))
                        .andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            mvc.perform(learnerList(hiddenCourse, sessionToken(active)))
                    .andExpect(status().isNotFound())
                    .andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(get("/api/courses/{c}/quizzes?size=1&page=1", course).header("Authorization", "Bearer " + sessionToken(active)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.content[0].title").value("Zero"))
                    .andExpect(jsonPath("$.totalPages").value(2));
            mvc.perform(get("/api/courses/{c}/quizzes?sort=title", course).header("Authorization", "Bearer " + sessionToken(active)))
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"));
        }
    }

    /** Only the aggregate status and probe group names; no components, details or diagnostics. */
    private static void assertNondetailedHealth(String body) {
        JsonNode health = JSON.readTree(body);
        assertEquals(Set.of("status", "groups"), Set.copyOf(health.propertyNames()));
        assertEquals("[\"liveness\",\"readiness\"]", health.get("groups").toString());
    }

    @Nested
    class NotificationEndpoints {

        private static final String PATH = "/api/me/notifications";
        private final List<UUID> notices = new ArrayList<>();

        @AfterEach
        void removeNotices() {
            requireSharedPostgresqlIsolation();
            for (UUID notice : notices) {
                jdbc.update("DELETE FROM public.notifications WHERE id = ?", notice);
            }
        }

        @ParameterizedTest
        @ValueSource(strings = {"learner", "instructor", "admin"})
        void allFourOperationsAreAvailableToEachActiveRole(String role) throws Exception {
            UUID user = insertUser(role, "active");
            UUID mine = notice(user);
            UUID second = notice(user);
            UUID foreignOwner = insertUser("learner", "active");
            UUID foreign = notice(foreignOwner);
            String bearer = "Bearer " + sessionToken(user);

            String body = mvc.perform(get(PATH).header("Authorization", bearer).param("userId", foreignOwner.toString()))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.size").value(20)).andExpect(jsonPath("$.totalElements").value(2))
                    .andReturn().getResponse().getContentAsString();
            var page = JSON.readTree(body);
            assertEquals(Set.of("content", "page", "size", "totalElements", "totalPages"), Set.copyOf(page.propertyNames()));
            var firstRow = page.get("content").get(0);
            assertEquals(Set.of("id", "message", "read", "createdAt"), Set.copyOf(firstRow.propertyNames()));
            assertEquals(List.of(mine, second).stream().map(UUID::toString).max(String::compareTo).orElseThrow(),
                    firstRow.get("id").asString());

            for (int attempt = 0; attempt < 2; attempt++) {
                mvc.perform(put(PATH + "/" + mine + "/read").header("Authorization", bearer)
                                .contentType(MediaType.TEXT_PLAIN).content("{ignored"))
                        .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.id").value(mine.toString())).andExpect(jsonPath("$.read").value(true));
            }
            mvc.perform(get(PATH + "/unread-count").header("Authorization", bearer))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(content().json("{\"unreadCount\":1}",
                            org.springframework.test.json.JsonCompareMode.STRICT));
            mvc.perform(get(PATH).param("unreadOnly", "true").param("size", "1").header("Authorization", bearer))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                    .andExpect(jsonPath("$.content[0].id").value(second.toString()));
            for (int pageNumber : List.of(2, Integer.MAX_VALUE)) {
                mvc.perform(get(PATH).param("page", Integer.toString(pageNumber)).param("size", "100")
                                .header("Authorization", bearer))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.content").isEmpty())
                        .andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.totalPages").value(1));
            }
            for (int marked : List.of(1, 0)) {
                mvc.perform(put(PATH + "/read-all").header("Authorization", bearer)
                                .contentType(MediaType.APPLICATION_JSON).content("{ignored"))
                        .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().json("{\"markedCount\":" + marked + "}",
                                org.springframework.test.json.JsonCompareMode.STRICT));
            }
            assertEquals(Boolean.TRUE, jdbc.queryForObject(
                    "SELECT is_read FROM public.notifications WHERE id = ?", Boolean.class, second));
            assertEquals(Boolean.FALSE, jdbc.queryForObject(
                    "SELECT is_read FROM public.notifications WHERE id = ?", Boolean.class, foreign));
        }

        @Test
        void authenticationPrecedesValidationAndUsesCurrentAccountAndSession() throws Exception {
            UUID user = insertUser("learner", "active");
            String bearer = "Bearer " + sessionToken(user);
            UUID revokedUser = insertUser("learner", "active");
            String revoked = "Bearer " + sessionToken(revokedUser);
            jdbc.update("UPDATE public.users SET account_status='locked' WHERE id=?", user);
            jdbc.update("UPDATE public.refresh_sessions SET revoked_at=now() WHERE user_id=?", revokedUser);
            for (String auth : List.of("", "Bearer invalid", bearer, revoked)) {
                for (var operation : List.of(get(PATH).param("page", "invalid"), get(PATH + "/unread-count"),
                        put(PATH + "/invalid/read"), put(PATH + "/read-all"))) {
                    mvc.perform(operation.header("Authorization", auth))
                            .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                            .andExpect(jsonPath("$.detail").value("Authentication failed."));
                }
            }
        }

        @Test
        void malformedInputsReturnSafe400AndUnapprovedRoutesStayDenied() throws Exception {
            String bearer = "Bearer " + sessionToken(insertUser("admin", "active"));
            for (var operation : List.of(get(PATH).param("unreadOnly", "on"), get(PATH).param("unreadOnly", ""),
                    get(PATH).param("unreadOnly", "true", "false"), get(PATH).param("page", "0x10"),
                    get(PATH).param("page", "-1"), get(PATH).param("page", "2147483648"),
                    get(PATH).param("size", "0"), get(PATH).param("size", "101"), put(PATH + "/1-2-3-4-5/read"))) {
                mvc.perform(operation.header("Authorization", bearer)).andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                        .andExpect(jsonPath("$.type").value("about:blank"));
            }
            for (var operation : List.of(post(PATH), put(PATH), get(PATH + "/read-all"),
                    request(HttpMethod.DELETE, PATH + "/" + UUID.randomUUID()), get(PATH + "/unknown"))) {
                mvc.perform(operation.header("Authorization", bearer)).andExpect(status().isForbidden());
            }
        }

        @Test
        void missingAndForeignIdsHaveIdenticalProblemDetailsApartFromTheRequestPath() throws Exception {
            UUID foreign = notice(insertUser("learner", "active"));
            String bearer = "Bearer " + sessionToken(insertUser("instructor", "active"));
            UUID missing = UUID.randomUUID();
            var responses = new ArrayList<String>();
            for (UUID id : List.of(foreign, missing)) {
                String path = PATH + "/" + id + "/read";
                responses.add(mvc.perform(put(path).header("Authorization", bearer))
                        .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                        .andExpect(jsonPath("$.instance").value(path)).andReturn().getResponse().getContentAsString()
                        .replace(path, PATH));
            }
            assertEquals(JSON.readTree(responses.getFirst()), JSON.readTree(responses.getLast()));
        }

        private UUID notice(UUID user) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO public.notifications (id,user_id,message,is_read,created_at) "
                    + "VALUES (?,?,'Plain text <a>',false,'2026-11-25T01:00:00.123456Z')", id, user);
            notices.add(id);
            return id;
        }
    }

    /**
     * CT31.read (ADR012 sections 7.3 and 12, B7-O12; IN10 #184) through the production security chain:
     * 401 authentication, then 400 malformed query values, then the role 403 before any lookup; no-store
     * on every outcome; only the approved row fields; other methods stay default-denied.
     */
    @Nested
    class AuditLogReadEndpoint {
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        org.springframework.transaction.PlatformTransactionManager auditTransactions;
        @AfterEach void restoreTransactionManager() { org.mockito.Mockito.reset(auditTransactions); }

        @Test void acquisitionCannotPreemptAuditRoleAdmission() throws Exception {
            String auth="Bearer "+sessionToken(insertUser("learner","active"));
            rejectExplicitAdminTransactions(auditTransactions);
            mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isForbidden())
                    .andExpect(header().string("Cache-Control","no-store"));
        }

        private static final String PATH = "/api/admin/audit-logs";
        private final List<UUID> actors = new ArrayList<>();
        private UUID admin;

        @BeforeEach
        void fixtures() {
            admin = insertUser("admin", "active");
            actors.add(admin);
            jdbc.update("INSERT INTO public.audit_logs (id,actor_id,action,target_type,target_reference,occurred_at) "
                    + "VALUES (?,?,'user_locked','user',?,'2026-11-18T01:00:00.123456Z')",
                    UUID.randomUUID(), admin, UUID.randomUUID().toString());
        }

        @AfterEach
        void removeFixtures() {
            requireSharedPostgresqlIsolation();
            for (UUID actor : actors) {
                jdbc.update("DELETE FROM public.audit_logs WHERE actor_id = ?", actor);
            }
            actors.clear();
        }

        @Test
        void unauthenticatedRequestsAre401BeforeQueryValidation() throws Exception {
            for (String query : List.of("", "?size=0", "?action=nope")) {
                mvc.perform(get(PATH + query))
                        .andExpect(status().isUnauthorized())
                        .andExpect(header().string("Cache-Control", "no-store"));
                mvc.perform(get(PATH + query).header("Authorization", "Bearer not-a-jwt"))
                        .andExpect(status().isUnauthorized())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            mvc.perform(get(PATH).header("Authorization", "Bearer " + sessionToken(insertUser("admin", "locked"))))
                    .andExpect(status().isUnauthorized());
        }

        @ParameterizedTest
        @ValueSource(strings = {"learner", "instructor"})
        void otherRolesAre403ButMalformedQueryValuesAre400First(String role) throws Exception {
            String bearer = "Bearer " + sessionToken(insertUser(role, "active"));
            for (String query : List.of("", "?actorId=" + admin + "&size=100", "?action=user_locked&targetType=user")) {
                mvc.perform(get(PATH + query).header("Authorization", bearer))
                        .andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            }
            for (String query : List.of("?size=0", "?action=nope", "?actorId=x", "?occurredFrom=yesterday", "?sort=id")) {
                mvc.perform(get(PATH + query).header("Authorization", bearer))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
        }

        @Test
        void aDemotedAdministratorsTokenIsRejectedByTheCurrentRole() throws Exception {
            UUID demoted = insertUser("admin", "active");
            String bearer = "Bearer " + sessionToken(demoted);
            mvc.perform(get(PATH).header("Authorization", bearer)).andExpect(status().isOk());

            jdbc.update("UPDATE public.users SET role = 'instructor' WHERE id = ?", demoted);

            mvc.perform(get(PATH).header("Authorization", bearer))
                    .andExpect(status().isForbidden())
                    .andExpect(header().string("Cache-Control", "no-store"));
        }

        @Test
        void administratorsReadOnlyTheApprovedFieldsWithNoStore() throws Exception {
            String body = mvc.perform(get(PATH).param("actorId", admin.toString())
                            .header("Authorization", "Bearer " + sessionToken(admin)))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andReturn().getResponse().getContentAsString();

            var page = JSON.readTree(body);
            assertEquals(Set.of("content", "page", "size", "totalElements", "totalPages"), Set.copyOf(page.propertyNames()));
            assertEquals(1, page.get("content").size());
            var row = page.get("content").get(0);
            assertEquals(Set.of("id", "actorId", "actorDisplayName", "action", "targetType", "targetReference", "occurredAt"),
                    Set.copyOf(row.propertyNames()));
            assertEquals("QA01 Role Fixture", row.get("actorDisplayName").asString());
            assertEquals("2026-11-18T01:00:00.123456Z", row.get("occurredAt").asString());
            assertFalse(body.contains("@example.test"), "no email");
            assertFalse(body.contains("active"), "no account status");
        }

        @ParameterizedTest
        @ValueSource(strings = {
                "size=0", "size=101", "page=-1", "page=1.5", "page=99999999999", "sort=id", "unknown=1",
                "action=user_locked&action=user_unlocked", "action=", "actorId=not-a-uuid", "targetReference=12345",
                "action=nope", "action=USER_LOCKED", "targetType=group", "targetType=User", "occurredFrom=yesterday",
                "occurredFrom=2026-11-18T01:00Z", "occurredFrom=2026-11-18T01:00:00.1234567Z",
                "occurredFrom=2026-11-18T02:00:00Z&occurredTo=2026-11-18T01:00:00Z",
                "occurredFrom=2026-11-18T01:00:00Z&occurredTo=2026-11-18T01:00:00Z"})
        void administratorsGet400WithNoStoreForInvalidQueries(String query) throws Exception {
            mvc.perform(get(PATH + "?" + query).header("Authorization", "Bearer " + sessionToken(admin)))
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }

        @ParameterizedTest
        @ValueSource(strings = {"POST", "PUT", "PATCH", "DELETE", "HEAD"})
        void otherMethodsStayDeniedEvenForAdministrators(String method) throws Exception {
            mvc.perform(request(HttpMethod.valueOf(method), PATH).header("Authorization", "Bearer " + sessionToken(admin)))
                    .andExpect(status().isForbidden());
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.audit_logs WHERE actor_id = ?",
                    Integer.class, admin));
        }
    }

    /**
     * CT10.rest (ADR010 §§8, 10, 12, 14; AS09 #160) owning Instructor assignment authoring and
     * owner reads through the production security chain and PostgreSQL.
     */
    @Nested
    class AssignmentAuthoringEndpoints {

        private final List<UUID> courses = new ArrayList<>();
        private UUID owner;
        private UUID course;
        private UUID hiddenCourse;
        private UUID chapter;
        private UUID lesson;
        private UUID assignment;

        @BeforeEach
        void fixtures() {
            owner = insertUser("instructor", "active");
            course = insertCourse(owner, "published");
            hiddenCourse = insertCourse(owner, "hidden");
            chapter = UUID.randomUUID();
            lesson = UUID.randomUUID();
            jdbc.update("INSERT INTO public.chapters (id, course_id, title, position) VALUES (?, ?, 'Ch 1', 1)",
                    chapter, course);
            jdbc.update("INSERT INTO public.lessons (id, chapter_id, title, content_markdown, position, publication_status) "
                    + "VALUES (?, ?, 'Lesson 1', 'Body', 1, 'hidden')", lesson, chapter);
            assignment = insertAssignment(UUID.randomUUID(), course, lesson, "Loops Lab", "hidden");
        }

        @AfterEach
        void removeFixtures() {
            requireSharedPostgresqlIsolation();
            for (UUID id : courses) {
                jdbc.update("DELETE FROM public.submissions WHERE assignment_id IN "
                        + "(SELECT id FROM public.assignments WHERE course_id = ?)", id);
                jdbc.update("DELETE FROM public.assignments WHERE course_id = ?", id);
                jdbc.update("DELETE FROM public.lessons WHERE chapter_id IN "
                        + "(SELECT id FROM public.chapters WHERE course_id = ?)", id);
                jdbc.update("DELETE FROM public.chapters WHERE course_id = ?", id);
                jdbc.update("DELETE FROM public.enrollments WHERE course_id = ?", id);
                jdbc.update("DELETE FROM public.courses WHERE id = ?", id);
            }
            courses.clear();
        }

        private UUID insertCourse(UUID instructor, String status) {
            UUID id = UUID.randomUUID();
            courses.add(id);
            jdbc.update("INSERT INTO public.courses (id, instructor_id, title, description, publication_status, adaptive_enabled) "
                    + "VALUES (?, ?, 'QA01 assignments', 'CT10 fixture', ?, false)", id, instructor, status);
            return id;
        }

        private UUID insertAssignment(UUID id, UUID courseId, UUID lessonId, String title, String status) {
            jdbc.update("INSERT INTO public.assignments (id, course_id, lesson_id, title, instructions, deadline_at, publication_status) "
                            + "VALUES (?, ?, ?, ?, 'Write code and submit.', '2026-12-01T12:00:00.123456Z', ?)",
                    id, courseId, lessonId, title, status);
            return id;
        }

        private String validBody() {
            return "{\"title\":\"Arrays Project\",\"instructions\":\"Submit PDF or ZIP.\",\"deadlineAt\":\"2026-12-10T23:59:00.123456Z\",\"lessonId\":\""
                    + lesson + "\"}";
        }

        private List<org.springframework.test.web.servlet.RequestBuilder> ownerOperations(UUID courseId, String bearer) {
            String base = "/api/courses/" + courseId;
            List<org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder> builders = List.of(
                    get(base + "/owned-assignments"),
                    get(base + "/owned-assignments/" + assignment),
                    post(base + "/assignments").contentType(MediaType.APPLICATION_JSON).content(validBody()),
                    request(HttpMethod.PUT, base + "/owned-assignments/" + assignment)
                            .contentType(MediaType.APPLICATION_JSON).content(validBody()),
                    request(HttpMethod.PUT, base + "/owned-assignments/" + assignment + "/publication")
                            .contentType(MediaType.APPLICATION_JSON).content("{\"publicationStatus\":\"published\"}"));
            List<org.springframework.test.web.servlet.RequestBuilder> requests = new ArrayList<>();
            for (var builder : builders) {
                requests.add(bearer == null ? builder : builder.header("Authorization", "Bearer " + bearer));
            }
            return requests;
        }

        @Test
        void stage1ToStage4PrecedenceHoldsAcrossRolesMediaTypesPathsScopesAndBodies() throws Exception {
            for (var req : ownerOperations(course, null)) {
                mvc.perform(req)
                        .andExpect(status().isUnauthorized())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }

            String learner = sessionToken(insertUser("learner", "active"));
            String admin = sessionToken(insertUser("admin", "active"));
            String otherInstructor = sessionToken(insertUser("instructor", "active"));
            String ownerToken = sessionToken(owner);

            // Stage 2 precedes Stage 3: a Learner with wrong media type gets 415, and with bad UUID/query gets 400.
            mvc.perform(post("/api/courses/{c}/assignments", course)
                            .header("Authorization", "Bearer " + learner)
                            .contentType(MediaType.TEXT_PLAIN)
                            .content(validBody()))
                    .andExpect(status().isUnsupportedMediaType())
                    .andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(get("/api/courses/not-a-uuid/owned-assignments")
                            .header("Authorization", "Bearer " + learner))
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(get("/api/courses/{c}/owned-assignments?size=0", course)
                            .header("Authorization", "Bearer " + learner))
                    .andExpect(status().isBadRequest())
                    .andExpect(header().string("Cache-Control", "no-store"));

            // Stage 3 precedes Stage 4: wrong role or non-owner gets 403/404 even when JSON body is malformed.
            for (String denied : List.of(learner, admin, otherInstructor)) {
                for (var req : ownerOperations(course, denied)) {
                    mvc.perform(req)
                            .andExpect(status().isForbidden())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
                mvc.perform(post("/api/courses/{c}/assignments", course)
                                .header("Authorization", "Bearer " + denied)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{"))
                        .andExpect(status().isForbidden());
            }
            for (UUID concealed : List.of(hiddenCourse, UUID.randomUUID())) {
                for (var req : ownerOperations(concealed, otherInstructor)) {
                    mvc.perform(req)
                            .andExpect(status().isNotFound())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
            }

            // Stage 3 assignment scope precedes Stage 4 body validation for the owner.
            UUID foreignAssignment = insertAssignment(UUID.randomUUID(), hiddenCourse, null, "Foreign", "hidden");
            for (UUID outOfScope : List.of(foreignAssignment, UUID.randomUUID())) {
                mvc.perform(request(HttpMethod.PUT, "/api/courses/{c}/owned-assignments/{a}", course, outOfScope)
                                .header("Authorization", "Bearer " + ownerToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{"))
                        .andExpect(status().isNotFound())
                        .andExpect(header().string("Cache-Control", "no-store"));
                mvc.perform(request(HttpMethod.PUT, "/api/courses/{c}/owned-assignments/{a}/publication", course, outOfScope)
                                .header("Authorization", "Bearer " + ownerToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{"))
                        .andExpect(status().isNotFound())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }

            // Stage 4 invalid JSON / sub-microsecond precision / blank text are 400 for the owner.
            for (String invalid : List.of(
                    "{}",
                    validBody().replace("123456Z", "1234567Z"),
                    validBody().replace("\"Arrays Project\"", "\"   \""),
                    validBody().replace("\"Submit PDF or ZIP.\"", "\"   \""))) {
                mvc.perform(post("/api/courses/{c}/assignments", course)
                                .header("Authorization", "Bearer " + ownerToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(invalid))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }

            // Foreign or missing lessonId is 404.
            UUID foreignChapter = UUID.randomUUID(), foreignLesson = UUID.randomUUID();
            jdbc.update("INSERT INTO public.chapters (id, course_id, title, position) VALUES (?, ?, 'Foreign Ch', 1)",
                    foreignChapter, hiddenCourse);
            jdbc.update("INSERT INTO public.lessons (id, chapter_id, title, content_markdown, position, publication_status) "
                    + "VALUES (?, ?, 'Foreign Lesson', 'Body', 1, 'published')", foreignLesson, foreignChapter);
            for (UUID unavailableLesson : List.of(foreignLesson, UUID.randomUUID())) {
                mvc.perform(post("/api/courses/{c}/assignments", course)
                                .header("Authorization", "Bearer " + ownerToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validBody().replace(lesson.toString(), unavailableLesson.toString())))
                        .andExpect(status().isNotFound())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
        }

        @Test
        void historicalAssignmentDeadlinesCreateReplaceAndReadWithExactSqlInstants() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course;
            for (String input : List.of("0000-01-01T00:00:00Z", "1500-03-10T00:00:00Z",
                    "1582-10-04T23:59:59.999999Z", "1582-10-15T00:00:00.000001Z",
                    "2026-12-01T10:00:00.123456+07:00", "9999-12-31T23:59:59.999999Z")) {
                Instant expected = java.time.OffsetDateTime.parse(input).toInstant();
                java.math.BigDecimal epoch = java.math.BigDecimal.valueOf(expected.getEpochSecond())
                        .add(java.math.BigDecimal.valueOf(expected.getNano(), 9));
                String body = "{\"title\":\"Historical\",\"instructions\":\"I\",\"deadlineAt\":\"" + input + "\",\"lessonId\":null}";
                String created = mvc.perform(post(base + "/assignments")
                                .header("Authorization", "Bearer " + bearer).contentType(MediaType.APPLICATION_JSON).content(body))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.deadlineAt").value(expected.toString()))
                        .andReturn().getResponse().getContentAsString();
                UUID id = UUID.fromString(JSON.readTree(created).get("id").asString());
                for (UUID persisted : List.of(id, assignment)) {
                    if (persisted.equals(assignment)) {
                        mvc.perform(request(HttpMethod.PUT, base + "/owned-assignments/" + assignment)
                                        .header("Authorization", "Bearer " + bearer).contentType(MediaType.APPLICATION_JSON).content(body))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.deadlineAt").value(expected.toString()));
                    }
                    assertEquals(0, epoch.compareTo(jdbc.queryForObject(
                            "SELECT extract(epoch FROM deadline_at) FROM assignments WHERE id = ?",
                            java.math.BigDecimal.class, persisted)), input);
                    mvc.perform(get(base + "/owned-assignments/" + persisted).header("Authorization", "Bearer " + bearer))
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.deadlineAt").value(expected.toString()));
                }
            }
        }

        @Test
        void createReadReplacePublishAndListReturnCommittedRowsInCollateCOrderWithCounts() throws Exception {
            String bearer = sessionToken(owner);
            String base = "/api/courses/" + course;

            String createdJson = mvc.perform(post(base + "/assignments")
                            .header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"  Past Due Lab  \",\"instructions\":\"  Keep indent\\n\",\"deadlineAt\":\"2020-01-15T08:30:00+02:00\",\"lessonId\":null}"))
                    .andExpect(status().isCreated())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.title").value("Past Due Lab"))
                    .andExpect(jsonPath("$.instructions").value("  Keep indent\n"))
                    .andExpect(jsonPath("$.deadlineAt").value("2020-01-15T06:30:00Z"))
                    .andExpect(jsonPath("$.lessonId").value(org.hamcrest.Matchers.nullValue()))
                    .andExpect(jsonPath("$.publicationStatus").value("hidden"))
                    .andExpect(jsonPath("$.submissionCount").value(0))
                    .andExpect(jsonPath("$.gradedCount").value(0))
                    .andReturn().getResponse().getContentAsString();
            UUID createdId = UUID.fromString(JSON.readTree(createdJson).get("id").asString());

            UUID learnerA = insertUser("learner", "active");
            UUID learnerB = insertUser("learner", "active");
            jdbc.update("INSERT INTO public.submissions (id, assignment_id, user_id, object_key, original_filename, submitted_at) "
                            + "VALUES (?, ?, ?, 'submissions/00000000-0000-4000-8000-000000000010', 'a.pdf', '2026-11-20T09:00:00Z')",
                    UUID.randomUUID(), createdId, learnerA);
            jdbc.update("INSERT INTO public.submissions (id, assignment_id, user_id, object_key, original_filename, submitted_at, "
                            + "grade_percentage, feedback, graded_at) "
                            + "VALUES (?, ?, ?, 'submissions/00000000-0000-4000-8000-000000000011', 'b.zip', '2026-11-20T09:05:00Z', "
                            + "88.00, 'Solid work', '2026-11-20T10:00:00Z')",
                    UUID.randomUUID(), createdId, learnerB);

            mvc.perform(request(HttpMethod.PUT, base + "/owned-assignments/" + createdId + "/publication")
                            .header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"publicationStatus\":\"published\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.publicationStatus").value("published"))
                    .andExpect(jsonPath("$.submissionCount").value(2))
                    .andExpect(jsonPath("$.gradedCount").value(1));

            // Full replacement works even when published and with existing submissions, preserving publicationStatus.
            mvc.perform(request(HttpMethod.PUT, base + "/owned-assignments/" + createdId)
                            .header("Authorization", "Bearer " + bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validBody().replace("\"Arrays Project\"", "\"alpha lab\"")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.title").value("alpha lab"))
                    .andExpect(jsonPath("$.lessonId").value(lesson.toString()))
                    .andExpect(jsonPath("$.publicationStatus").value("published"))
                    .andExpect(jsonPath("$.submissionCount").value(2))
                    .andExpect(jsonPath("$.gradedCount").value(1));

            mvc.perform(get(base + "/owned-assignments/" + createdId)
                            .header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.title").value("alpha lab"))
                    .andExpect(jsonPath("$.submissionCount").value(2))
                    .andExpect(jsonPath("$.gradedCount").value(1));

            // COLLATE "C" ordering: 'L' ("Loops Lab") precedes 'a' ("alpha lab").
            String pageJson = mvc.perform(get(base + "/owned-assignments")
                            .header("Authorization", "Bearer " + bearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(2))
                    .andReturn().getResponse().getContentAsString();
            JsonNode items = JSON.readTree(pageJson).get("content");
            assertEquals("Loops Lab", items.get(0).get("title").asString());
            assertEquals("alpha lab", items.get(1).get("title").asString());
            assertEquals(Set.of("id", "courseId", "lessonId", "title", "instructions", "deadlineAt",
                    "publicationStatus", "submissionCount", "gradedCount"),
                    Set.copyOf(items.get(1).propertyNames()));
        }
    }

    private UUID insertUser(String role, String accountStatus) {
        UUID id = UUID.randomUUID();
        String email = newEmail();
        testEmails.add(email);
        jdbc.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) "
                + "VALUES (?,?,'not-an-authentication-fixture','QA01 Role Fixture',?,?)", id, email, role, accountStatus);
        return id;
    }

    private Callable<Integer> concurrentRegistration(CountDownLatch ready, CountDownLatch start, String body) {
        return () -> {
            ready.countDown();
            if (!start.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting to start concurrent registration");
            }
            return mvc.perform(post("/api/auth/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andReturn().getResponse().getStatus();
        };
    }

    private String proofJson(String email, String password, String name) throws Exception {
        var request = withRegistrationProof(Map.of("email", email, "password", password, "displayName", name));
        String json = JSON.writeValueAsString(request);
        assertTrue(context.getBean(jakarta.validation.Validator.class)
                .validate(JSON.readValue(json, RegisterRequest.class)).isEmpty(), "valid registration before corruption");
        return json;
    }

    private Map<String,String> withRegistrationProof(Map<String,String> request) throws Exception {
        var result=new HashMap<>(request);
        String email=new AuthRequests.PasswordResetRequest(request.get("email")).email();
        result.put("challenge", "A".repeat(43)); result.put("code", "123456");
        if (email==null || !context.getBean(jakarta.validation.Validator.class).validate(new AuthRequests.PasswordResetRequest(email)).isEmpty()
                || userCount(email)>0) return result;
        var response=mvc.perform(post("/api/auth/registration-email-requests").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("email",email)))).andExpect(status().isAccepted()).andReturn();
        result.put("challenge",JSON.readTree(response.getResponse().getContentAsString()).get("challenge").asString());
        result.put("code",RegistrationMailbox.await(email));
        return result;
    }

    private org.springframework.test.web.servlet.ResultActions register(Map<String, String> request)
            throws Exception {
        return mvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(withRegistrationProof(request))));
    }

    private long userCount(String email) {
        return jdbc.queryForObject("SELECT count(*) FROM public.users WHERE email = ?", Long.class, email);
    }

    private static String newEmail() {
        return "qa01-" + UUID.randomUUID() + "@example.test";
    }

    private static String syntheticPassword() {
        return "qa01-" + UUID.randomUUID() + "-synthetic";
    }

    @Test
    void courseAuthoringRejectsMalformedUtf8AfterAdmission() throws Exception {
        UUID owner = insertUser("instructor", "active"), other = insertUser("instructor", "active");
        UUID course = UUID.randomUUID(), hidden = UUID.randomUUID(), chapter = UUID.randomUUID(), lesson = UUID.randomUUID();
        jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) "
                + "VALUES (?,?,'Original','Description','published',false), (?,?,'Hidden','Description','hidden',false)",
                course, owner, hidden, owner);
        jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'Original chapter',1)", chapter, course);
        jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'Original lesson',1,'hidden')",
                lesson, chapter);
        try {
            String ownerToken = "Bearer " + sessionToken(owner), otherToken = "Bearer " + sessionToken(other);
            byte[] createBody = "{\"title\":\"AøB\",\"description\":\"Description\",\"prerequisiteDescription\":null}"
                    .getBytes(StandardCharsets.UTF_8);
            for (int index = 0; index < createBody.length; index++) {
                if (createBody[index] == (byte) 0xB8) createBody[index] = 0x28;
            }
            mvc.perform(post("/api/instructor/courses").header("Authorization", ownerToken)
                            .contentType(MediaType.APPLICATION_JSON).content(createBody))
                    .andExpect(status().isBadRequest());
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM courses WHERE instructor_id=?", Integer.class, owner));
            for (String route : List.of("PUT /api/instructor/courses/" + course,
                    "POST /api/instructor/courses/" + course + "/chapters",
                    "PUT /api/instructor/courses/" + course + "/lessons/" + lesson)) {
                String[] operation = route.split(" ");
                String body = operation[1].endsWith("/chapters") ? "{\"title\":\"MARKER\"}"
                        : operation[1].contains("/lessons/") ? "{\"title\":\"MARKER\",\"contentMarkdown\":null}"
                        : "{\"title\":\"MARKER\",\"description\":\"Description\",\"prerequisiteDescription\":null}";
                byte[] malformed = body.replace("MARKER", "AøB").getBytes(StandardCharsets.UTF_8);
                // U+00F8 is C3 B8; replacing its continuation byte leaves invalid C3 28.
                for (int index = 0; index < malformed.length; index++) {
                    if (malformed[index] == (byte) 0xB8) malformed[index] = 0x28;
                }
                mvc.perform(request(HttpMethod.valueOf(operation[0]), operation[1]).header("Authorization", ownerToken)
                                .contentType(MediaType.APPLICATION_JSON).content(malformed))
                        .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
                mvc.perform(request(HttpMethod.valueOf(operation[0]), operation[1]).header("Authorization", otherToken)
                                .contentType(MediaType.APPLICATION_JSON).content(malformed))
                        .andExpect(status().isForbidden());
                mvc.perform(request(HttpMethod.valueOf(operation[0]), operation[1]).contentType(MediaType.APPLICATION_JSON)
                                .content(malformed)).andExpect(status().isUnauthorized());
                if (!operation[1].contains("/lessons/")) {
                    mvc.perform(request(HttpMethod.valueOf(operation[0]), operation[1].replace(course.toString(), hidden.toString()))
                                    .header("Authorization", otherToken).contentType(MediaType.APPLICATION_JSON).content(malformed))
                            .andExpect(status().isNotFound());
                }
            }
            assertEquals("Original", jdbc.queryForObject("SELECT title FROM courses WHERE id=?", String.class, course));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM chapters WHERE course_id=?", Integer.class, course));
            assertEquals("Original lesson", jdbc.queryForObject("SELECT title FROM lessons WHERE id=?", String.class, lesson));
            String valid = "{\"title\":\"Valid � 😀\",\"description\":\"Description\",\"prerequisiteDescription\":null}";
            mvc.perform(put("/api/instructor/courses/" + course).header("Authorization", ownerToken)
                            .contentType(MediaType.APPLICATION_JSON).content(valid.getBytes(StandardCharsets.UTF_8)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Valid � 😀"));
            assertEquals("Valid � 😀", jdbc.queryForObject("SELECT title FROM courses WHERE id=?", String.class, course));
        } finally {
            cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM lessons WHERE chapter_id=?", chapter);
                jdbc.update("DELETE FROM chapters WHERE course_id=?", course);
                jdbc.update("DELETE FROM courses WHERE id IN (?,?)", course, hidden);
            });
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "/publication"})
    void co09RelationalInvalidJsonKeepsRoleConcealmentAndScopePrecedence(String suffix) throws Exception {
        UUID owner = insertUser("instructor", "active"), other = insertUser("instructor", "active");
        UUID learner = insertUser("learner", "active"), admin = insertUser("admin", "active");
        UUID course = UUID.randomUUID(), chapter = UUID.randomUUID(), lesson = UUID.randomUUID(), material = UUID.randomUUID();
        jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'CO09','Test','published',false)", course, owner);
        jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'C',1)", chapter, course);
        jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'L',1,'published')", lesson, chapter);
        jdbc.update("INSERT INTO learning_materials(id,lesson_id,title,material_type,publication_status,text_content) VALUES (?,?,'Text','text','hidden','  code')", material, lesson);
        String path = "/api/instructor/courses/" + course + "/lessons/" + lesson + "/materials/" + material + suffix;
        try {
            var before = jdbc.queryForList("SELECT * FROM learning_materials WHERE id=?", material);
            String ownerToken = sessionToken(owner), otherToken = sessionToken(other);
            for (String body : List.of("", "{}", "{")) {
                mvc.perform(request(HttpMethod.PUT, path).contentType("application/json").content(body)).andExpect(status().isUnauthorized());
                for (UUID wrongRole : List.of(learner, admin)) {
                    mvc.perform(request(HttpMethod.PUT, path.replace(course.toString(), UUID.randomUUID().toString()))
                            .header("Authorization", "Bearer " + sessionToken(wrongRole)).contentType("application/json").content(body)).andExpect(status().isForbidden());
                }
                mvc.perform(request(HttpMethod.PUT, path).header("Authorization", "Bearer " + otherToken).contentType("application/json").content(body)).andExpect(status().isForbidden());
                mvc.perform(request(HttpMethod.PUT, path).header("Authorization", "Bearer " + ownerToken).contentType("application/json").content(body)).andExpect(status().isBadRequest());
                for (UUID missing : List.of(course, lesson, material)) {
                    mvc.perform(request(HttpMethod.PUT, path.replace(missing.toString(), UUID.randomUUID().toString()))
                            .header("Authorization", "Bearer " + ownerToken).contentType("application/json").content(body)).andExpect(status().isNotFound());
                }
            }
            jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?", course);
            mvc.perform(request(HttpMethod.PUT, path).header("Authorization", "Bearer " + otherToken).contentType("application/json").content("{}")).andExpect(status().isNotFound());
            assertEquals(before, jdbc.queryForList("SELECT * FROM learning_materials WHERE id=?", material));
        } finally {
            jdbc.update("DELETE FROM learning_materials WHERE id=?", material);
            jdbc.update("DELETE FROM lessons WHERE id=?", lesson);
            jdbc.update("DELETE FROM chapters WHERE id=?", chapter);
            jdbc.update("DELETE FROM courses WHERE id=?", course);
        }
    }

    @Test void co09DownloadAuthorizationConcealmentAndScopeMatrix() throws Exception {
        UUID owner=insertUser("instructor","active"),learner=insertUser("learner","active"),admin=insertUser("admin","active"),other=insertUser("instructor","active");
        UUID course=UUID.randomUUID(),chapter=UUID.randomUUID(),lesson=UUID.randomUUID(),material=UUID.randomUUID(),enrollment=UUID.randomUUID();
        jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'CO09','Test','published',false)",course,owner);
        jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'C',1)",chapter,course);
        jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'L',1,'published')",lesson,chapter);
        jdbc.update("INSERT INTO learning_materials(id,lesson_id,title,material_type,publication_status,object_key,original_filename) VALUES (?,?,'PDF','file','published',?,'slides.pdf')",material,lesson,"materials/"+UUID.randomUUID());
        String path="/api/courses/"+course+"/lessons/"+lesson+"/materials/"+material+"/file";
        try {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            String learnerToken=sessionToken(learner), adminToken=sessionToken(admin),otherToken=sessionToken(other);
            mvc.perform(get(path).header("Authorization","Bearer "+adminToken)).andExpect(status().isForbidden());
            mvc.perform(get(path).header("Authorization","Bearer "+otherToken)).andExpect(status().isForbidden());
            mvc.perform(get(path).header("Authorization","Bearer "+learnerToken)).andExpect(status().isForbidden());
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES (?,?,?,'left')",enrollment,learner,course);
            mvc.perform(get(path).header("Authorization","Bearer "+learnerToken)).andExpect(status().isForbidden());
            jdbc.update("UPDATE enrollments SET status='active' WHERE id=?",enrollment);
            for(String target:List.of("courses","lessons","learning_materials")) {
                UUID id=target.equals("courses")?course:target.equals("lessons")?lesson:material;
                jdbc.update("UPDATE "+target+" SET publication_status='hidden' WHERE id=?",id);
                mvc.perform(get(path).header("Authorization","Bearer "+learnerToken)).andExpect(status().isNotFound());
                if(target.equals("courses"))mvc.perform(get(path).header("Authorization","Bearer "+otherToken)).andExpect(status().isNotFound());
                jdbc.update("UPDATE "+target+" SET publication_status='published' WHERE id=?",id);
            }
            mvc.perform(get(path.replace(material.toString(),UUID.randomUUID().toString())).header("Authorization","Bearer "+learnerToken)).andExpect(status().isNotFound());
            mvc.perform(get(path.replace(lesson.toString(),UUID.randomUUID().toString())).header("Authorization","Bearer "+learnerToken)).andExpect(status().isNotFound());
            String filePath="/api/instructor/courses/"+course+"/lessons/"+lesson+"/file-materials/"+UUID.randomUUID();
            mvc.perform(request(HttpMethod.PUT,filePath).header("Authorization","Bearer "+sessionToken(owner)).contentType("application/json").content("malformed")).andExpect(status().isNotFound());
            mvc.perform(get(path.replace(course.toString(),"not-a-uuid")).header("Authorization","Bearer "+adminToken)).andExpect(status().isBadRequest());
        } finally {
            jdbc.update("DELETE FROM learning_materials WHERE id=?",material);jdbc.update("DELETE FROM enrollments WHERE id=?",enrollment);
            jdbc.update("DELETE FROM lessons WHERE id=?",lesson);jdbc.update("DELETE FROM chapters WHERE id=?",chapter);jdbc.update("DELETE FROM courses WHERE id=?",course);
        }
    }
    private void rejectExplicitAdminTransactions(org.springframework.transaction.PlatformTransactionManager manager) {
        doAnswer(call -> {
            org.springframework.transaction.TransactionDefinition definition=call.getArgument(0);
            if (definition.getIsolationLevel()==org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED && !definition.isReadOnly()
                    || definition.getIsolationLevel()==org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ)
                throw new org.springframework.transaction.CannotCreateTransactionException("Sensitive acquisition failure");
            return call.callRealMethod();
        }).when(manager).getTransaction(any(org.springframework.transaction.TransactionDefinition.class));
    }

    @Nested
    class AdminUserEndpoints {
        private static final String PATH="/api/admin/users";
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean(
                reset = org.springframework.test.context.bean.override.mockito.MockReset.NONE)
        org.springframework.transaction.PlatformTransactionManager userTransactions;
        private UUID admin,target;
        @BeforeEach void fixtures() { admin=insertUser("admin","active");target=insertUser("learner","active"); }
        @AfterEach void auditCleanup() {
            settleRecoveryWork();
            cleanupSharedPostgresql(() -> {
                org.mockito.Mockito.reset(userTransactions, sessionUsers);
                jdbc.update("DELETE FROM audit_logs WHERE actor_id=?",admin);
            });
        }
        private String bearer(UUID id) {return "Bearer "+sessionToken(id);}
        private String path(Object id,String op){return PATH+"/"+id+"/"+op;}

        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean(
                reset = org.springframework.test.context.bean.override.mockito.MockReset.NONE)
        com.codemastery.modules.auth.domain.repository.UserRepository sessionUsers;

        private UUID originatingSession(String bearer) {
            return tokens.parse(bearer.substring("Bearer ".length())).sessionId();
        }

        private org.springframework.test.web.servlet.ResultActions accountStatus(String auth, String state) throws Exception {
            return mvc.perform(put(path(target, "account-status")).header("Authorization", auth)
                    .contentType("application/json").content(JSON.writeValueAsString(Map.of("accountStatus", state))));
        }

        /** Owned scope settles the real FIFO even when a delivery or the test body fails. */
        private final class RecoveryMailbox implements AutoCloseable {
            final List<ResetEmailMessage> messages = java.util.Collections.synchronizedList(new ArrayList<>());
            final Map<String, CountDownLatch> barriers = new ConcurrentHashMap<>();
            RecoveryMailbox() {
                doAnswer(call -> {
                    ResetEmailMessage message = call.getArgument(0);
                    messages.add(message);
                    CountDownLatch barrier = barriers.get(message.recipient());
                    if (barrier != null) barrier.countDown();
                    return null;
                }).when(resetEmailDelivery).send(any(ResetEmailMessage.class));
            }
            String issue(String email) throws Exception {
                CountDownLatch delivered = new CountDownLatch(1); barriers.put(email, delivered);
                assertEquals(RESET_ACK, requestReset(email));
                assertTrue(delivered.await(20, TimeUnit.SECONDS), "recovery worker delivery");
                return capabilityOf(messages.stream().filter(m -> m.recipient().equals(email)).reduce((a,b) -> b).orElseThrow());
            }
            void drain() { settleRecoveryWork(); }
            @Override public void close() { drain(); }
        }

        @Test void actualLockPermanentlyRetiresPreLockRecoveryAndAllowsFreshPostUnlockRecovery() throws Exception {
            String auth = bearer(admin), targetBearer = bearer(target), old = storedCapability(target);
            String hash = storedHash(target);
            UUID other = insertUser("learner", "active");
            String otherCapability = storedCapability(other);
            String email = jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, target);
            try (var mailbox = new RecoveryMailbox()) {
                assertEquals(1, resetTokenCount(target));
                mvc.perform(get("/api/me/notifications").header("Authorization", targetBearer)).andExpect(status().isOk());
                accountStatus(auth, "locked").andExpect(status().isOk())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.changed").value(true));
                assertEquals(0, resetTokenCount(target));
                assertEquals("locked", jdbc.queryForObject("SELECT account_status FROM users WHERE id=?", String.class, target));
                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL", Integer.class, target));
                mvc.perform(get("/api/me/notifications").header("Authorization", targetBearer)).andExpect(status().isUnauthorized());
                confirmReset(old, syntheticPassword()).andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.detail").value("Reset link is invalid or expired."));
                assertEquals(RESET_ACK, requestReset(email));
                mailbox.drain();
                assertTrue(mailbox.messages.stream().noneMatch(m -> m.recipient().equals(email)));
                accountStatus(auth, "locked").andExpect(status().isOk()).andExpect(jsonPath("$.changed").value(false));
                accountStatus(auth, "active").andExpect(status().isOk()).andExpect(jsonPath("$.changed").value(true));
                confirmReset(old, syntheticPassword()).andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.detail").value("Reset link is invalid or expired."));
                assertEquals(hash, storedHash(target));
                assertEquals(0, resetTokenCount(target));
                assertEquals(1, resetTokenCount(other));
                assertTrue(java.util.Arrays.equals(sha256(java.util.Base64.getUrlDecoder().decode(otherCapability)),
                        jdbc.queryForObject("SELECT token_digest FROM password_reset_tokens WHERE user_id=?", byte[].class, other)));
                String fresh = mailbox.issue(email), password = syntheticPassword();
                assertNotEquals(old, fresh);
                confirmReset(fresh, password).andExpect(status().isOk())
                        .andExpect(jsonPath("$.message").value("Password reset. Sign in with your new password."));
                assertTrue(PASSWORDS.matches(password, storedHash(target)));
                assertEquals(0, resetTokenCount(target));
                confirmReset(fresh, syntheticPassword()).andExpect(status().isBadRequest());
                assertEquals(List.of("user_locked", "user_unlocked"), jdbc.queryForList(
                        "SELECT action FROM audit_logs WHERE actor_id=? ORDER BY occurred_at,id", String.class, admin));
            }
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void recoveryIssuanceAndAccountLockSerializeOnTheUserRow(boolean issuanceFirst) throws Exception {
            String auth = bearer(admin), email = jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, target);
            var issued = new CountDownLatch(1); var release = new CountDownLatch(1);
            var waiter = new java.util.concurrent.atomic.AtomicInteger();
            var issuer = new java.util.concurrent.atomic.AtomicInteger();
            var pool = boundedWorkers(Executors.newFixedThreadPool(1));
            try (var mailbox = new RecoveryMailbox(); pool; AutoCloseable gate = release::countDown) {
                if (issuanceFirst) {
                    doAnswer(call -> {
                        Object result = call.callRealMethod();
                        if (target.equals(call.getArgument(0))) {
                            issuer.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                            issued.countDown();
                            assertTrue(release.await(20, TimeUnit.SECONDS), "release issuance");
                        }
                        return result;
                    }).when(sessionUsers).replaceResetToken(any(), any(), any(), any());
                    doAnswer(call -> {
                        if (target.equals(call.getArgument(0))) waiter.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                        return call.callRealMethod();
                    }).when(sessionUsers).lockAdministrationTarget(any());
                    requestReset(email); assertTrue(issued.await(20, TimeUnit.SECONDS));
                    var locking = pool.submit(() -> accountStatus(auth, "locked").andReturn());
                    blockedBy(waiter, issuer.get(), locking);
                    release.countDown();
                    assertEquals(200, locking.get(20, TimeUnit.SECONDS).getResponse().getStatus());
                } else {
                    doAnswer(call -> {
                        if (email.equals(call.getArgument(0))) waiter.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                        return call.callRealMethod();
                    }).when(sessionUsers).findByEmailForUpdate(any());
                    var outer = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
                    outer.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
                    outer.executeWithoutResult(tx -> {
                        try {
                            int holder = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                            accountStatus(auth, "locked").andExpect(status().isOk());
                            requestReset(email);
                            // Worker is asynchronous; observe its actual PostgreSQL wait on this owner.
                            blockedBy(waiter, holder, null);
                        } catch (Exception failure) { throw new IllegalStateException(failure); }
                    });
                }
                mailbox.drain();
                assertEquals("locked", jdbc.queryForObject("SELECT account_status FROM users WHERE id=?", String.class, target));
                assertEquals(0, resetTokenCount(target));
                assertEquals(issuanceFirst ? 1 : 0, mailbox.messages.stream().filter(m -> m.recipient().equals(email)).count());
                accountStatus(auth, "active").andExpect(status().isOk());
                if (issuanceFirst) {
                    String retired = capabilityOf(mailbox.messages.stream().filter(m -> m.recipient().equals(email)).findFirst().orElseThrow());
                    confirmReset(retired, syntheticPassword()).andExpect(status().isBadRequest());
                }
            }
        }

        @Test
        void unprovedRecoverySettlementQuarantinesBeforeCleanupAndPreservesPrimaryFailure() throws Exception {
            var worker = Executors.newSingleThreadExecutor();
            var active = new CountDownLatch(1); var release = new CountDownLatch(1);
            var quarantined = new java.util.concurrent.atomic.AtomicBoolean();
            var primary = new AssertionError("controlled test-body failure");
            var simulated = new AtomicReference<Throwable>();
            worker.submit(() -> {
                active.countDown();
                while (release.getCount() != 0) {
                    try { release.await(); } catch (InterruptedException ignored) { /* cancellation is not settlement */ }
                }
            });
            try {
                assertTrue(active.await(5, TimeUnit.SECONDS));
                Thread.currentThread().interrupt();
                assertSame(primary, assertThrows(AssertionError.class, () -> {
                    try (AutoCloseable scope = () -> {
                        try {
                            settleRecoveryWorker(worker, java.time.Duration.ZERO, () -> {
                                quarantined.set(true); release.countDown();
                            });
                        } catch (IllegalStateException loss) {
                            // Only this blocked worker's controlled timeout is a simulated loss.
                            if (loss.getCause() instanceof java.util.concurrent.TimeoutException) simulated.set(loss);
                            throw loss;
                        }
                    }) { throw primary; }
                }));
                assertTrue(Thread.currentThread().isInterrupted());
                assertTrue(quarantined.get()); assertTrue(worker.isTerminated());
                assertSame(simulated.get(), primary.getSuppressed()[0]);
                assertSame(simulated.get(), isolationLoss());
                var deleted = new java.util.concurrent.atomic.AtomicBoolean();
                assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(() -> deleted.set(true)));
                assertFalse(deleted.get());
                assertThrows(IllegalStateException.class,
                        () -> new IntegrationTestLifecycle() { }.requireSharedPostgresqlIsolation());
                assertEquals(org.springframework.test.context.bean.override.mockito.MockReset.NONE,
                        getClass().getDeclaredField("sessionUsers").getAnnotation(
                                org.springframework.test.context.bean.override.mockito.MockitoSpyBean.class).reset());
            } finally {
                Thread.interrupted(); release.countDown(); shutdownWorkers(worker);
                if (worker.isTerminated() && simulated.get() != null)
                    assertTrue(clearSimulatedIsolationLoss(simulated.get()));
            }
        }

        @Test
        void settledRecoveryWorkerRemainsReusableAndPreservesInterruption() {
            var worker = boundedWorkers(Executors.newSingleThreadExecutor());
            var completed = new java.util.concurrent.atomic.AtomicInteger();
            try (worker) {
                for (int i = 0; i < 2; i++) {
                    worker.submit(completed::incrementAndGet);
                    Thread.currentThread().interrupt();
                    settleRecoveryWorker(worker, java.time.Duration.ofSeconds(5),
                            () -> { throw new AssertionError("settled worker must remain reusable"); });
                    assertTrue(Thread.currentThread().isInterrupted());
                    Thread.interrupted();
                    assertEquals(i + 1, completed.get()); assertFalse(worker.isShutdown());
                }
            } finally { Thread.interrupted(); }
            assertTrue(worker.isTerminated());
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void earlierIsolationLossStillReleasesRecoveryWorkerWithoutResetOrDeletion(boolean releaseFails) throws Exception {
            var worker = Executors.newSingleThreadExecutor();
            var active = new CountDownLatch(1); var release = new CountDownLatch(1);
            var releases = new java.util.concurrent.atomic.AtomicInteger();
            var earlier = new IllegalStateException("controlled earlier isolation loss");
            var secondary = new IllegalStateException("controlled quarantine failure");
            var deleted = new java.util.concurrent.atomic.AtomicBoolean();
            var reset = new java.util.concurrent.atomic.AtomicBoolean();
            worker.submit(() -> {
                active.countDown();
                while (release.getCount() != 0) {
                    try { release.await(); } catch (InterruptedException ignored) { /* still owned */ }
                }
            });
            try {
                assertTrue(active.await(5, TimeUnit.SECONDS));
                recordIsolationLoss(earlier);
                Thread.currentThread().interrupt();
                Runnable quarantine = () -> {
                    releases.incrementAndGet(); release.countDown();
                    if (releaseFails) throw secondary;
                };
                if (releaseFails) {
                    var primary = new AssertionError("controlled test-body failure");
                    assertSame(primary, assertThrows(AssertionError.class, () -> {
                        try (AutoCloseable scope = () -> settleRecoveryWorker(worker, java.time.Duration.ZERO, quarantine)) {
                            throw primary;
                        }
                    }));
                    assertSame(secondary, primary.getSuppressed()[0]);
                } else {
                    settleRecoveryWorker(worker, java.time.Duration.ZERO, quarantine);
                }
                assertTrue(Thread.currentThread().isInterrupted());
                Thread.interrupted();
                assertEquals(1, releases.get()); assertTrue(worker.isTerminated());
                assertSame(earlier, isolationLoss());
                var refusal = assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(
                        () -> reset.set(true), () -> deleted.set(true)));
                assertSame(earlier, refusal.getCause());
                assertFalse(reset.get()); assertFalse(deleted.get());
                if (releaseFails) {
                    assertTrue(java.util.Arrays.stream(refusal.getSuppressed()).anyMatch(loss -> loss == secondary));
                    assertFalse(clearSimulatedIsolationLoss(earlier), "a second loss must survive single-identity clearing");
                }
                // Already-closed context/terminated worker: no bean lookup, submission or unsafe reset.
                settleRecoveryWorker(worker, java.time.Duration.ZERO, releases::incrementAndGet);
                assertEquals(2, releases.get()); assertTrue(worker.isTerminated());
                assertSame(earlier, isolationLoss());
                assertThrows(IllegalStateException.class,
                        () -> new IntegrationTestLifecycle() { }.requireSharedPostgresqlIsolation());
            } finally {
                Thread.interrupted(); release.countDown(); shutdownWorkers(worker);
                if (worker.isTerminated() && isolationLoss() == earlier)
                    assertTrue(clearSimulatedIsolationLosses(earlier, java.util.Set.of(earlier, secondary)));
            }
            new IntegrationTestLifecycle() { }.requireSharedPostgresqlIsolation();
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void observedOldRecoveryCannotConfirmAfterLockEvenWhenUnlockCommitsBeforeItResumes(boolean unlockFirst) throws Exception {
            String auth = bearer(admin), old = storedCapability(target), hash = storedHash(target);
            var observed = new CountDownLatch(1); var proceed = new CountDownLatch(unlockFirst ? 1 : 0);
            var waiter = new java.util.concurrent.atomic.AtomicInteger();
            doAnswer(call -> {
                if (target.equals(call.getArgument(0))) {
                    observed.countDown(); assertTrue(proceed.await(20, TimeUnit.SECONDS));
                    waiter.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                }
                return call.callRealMethod();
            }).when(sessionUsers).findByIdForUpdate(any());
            var pool = boundedWorkers(Executors.newFixedThreadPool(1));
            try {
                var outer = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
                outer.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
                Future<MvcResult> confirming;
                if (unlockFirst) {
                    confirming = pool.submit(() -> confirmReset(old, syntheticPassword()).andReturn());
                    assertTrue(observed.await(20, TimeUnit.SECONDS), "confirmation resolved the genuine old digest");
                    accountStatus(auth, "locked").andExpect(status().isOk());
                    outer.executeWithoutResult(tx -> {
                        try {
                            accountStatus(auth, "active").andExpect(status().isOk());
                            int holder = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                            proceed.countDown(); blockedBy(waiter, holder, confirming);
                        } catch (Exception failure) { throw new IllegalStateException(failure); }
                    });
                } else {
                    var pending = new AtomicReference<Future<MvcResult>>();
                    outer.executeWithoutResult(tx -> {
                        try {
                            accountStatus(auth, "locked").andExpect(status().isOk());
                            int holder = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                            pending.set(pool.submit(() -> confirmReset(old, syntheticPassword()).andReturn()));
                            blockedBy(waiter, holder, pending.get());
                        } catch (Exception failure) { throw new IllegalStateException(failure); }
                    });
                    confirming = pending.get();
                }
                var response = confirming.get(20, TimeUnit.SECONDS).getResponse();
                assertEquals(400, response.getStatus()); assertEquals("no-store", response.getHeader("Cache-Control"));
                assertEquals("Reset link is invalid or expired.", JSON.readTree(response.getContentAsString()).get("detail").asString());
                assertEquals(hash, storedHash(target)); assertEquals(0, resetTokenCount(target));
                assertEquals(unlockFirst ? "active" : "locked", jdbc.queryForObject("SELECT account_status FROM users WHERE id=?", String.class, target));
                assertEquals(unlockFirst ? 2 : 1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
            } finally { proceed.countDown(); shutdownWorkers(pool); org.mockito.Mockito.reset(sessionUsers); }
        }

        private String resetCapability() throws Exception {
            byte[] raw = new byte[32]; new SecureRandom().nextBytes(raw);
            String capability = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
            byte[] digest = java.security.MessageDigest.getInstance("SHA-256").digest(raw);
            jdbc.update("INSERT INTO password_reset_tokens(id,user_id,token_digest,issued_at,expires_at) "
                    + "VALUES(?,?,?,now()-interval '1 second',now()+interval '1 hour')", UUID.randomUUID(), admin, digest);
            return JSON.writeValueAsString(Map.of("token", capability, "password", syntheticPassword()));
        }

        private org.springframework.test.web.servlet.ResultActions mutation(String operation, String auth) throws Exception {
            String body = operation.equals("role") ? "{\"role\":\"Instructor\"}" : "{\"accountStatus\":\"locked\"}";
            return mvc.perform(put(path(target, operation)).header("Authorization", auth)
                    .contentType("application/json").content(body));
        }

        private void unchangedAndUnaudited() {
            assertEquals("learner/active", jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?", String.class, target));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
        }

        private void blockedBy(java.util.concurrent.atomic.AtomicInteger waiter, int holder,
                               java.util.concurrent.Future<?> worker) throws Exception {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
            while (System.nanoTime() < deadline) {
                if (worker != null && worker.isDone()) { worker.get(); throw new AssertionError("Worker finished before its required lock wait"); }
                if (waiter.get() != 0 && Boolean.TRUE.equals(jdbc.queryForObject(
                        "SELECT ?=ANY(pg_blocking_pids(?))", Boolean.class, holder, waiter.get()))) return;
                java.util.concurrent.locks.LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
            }
            throw new AssertionError("Worker did not block on the owned PostgreSQL lock");
        }

        @ParameterizedTest @ValueSource(strings={"role", "account-status"})
        void resetCommittedDuringMutexWaitRefusesOriginatingSession(String operation) throws Exception {
            String auth = bearer(admin), reset = resetCapability();
            UUID session = originatingSession(auth);
            var waiter = new java.util.concurrent.atomic.AtomicInteger();
            doAnswer(call -> { waiter.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class)); return call.callRealMethod(); })
                    .when(sessionUsers).lockAdministratorRows();
            try (var gate = dataSource.getConnection(); var pool = boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor())) {
                gate.setAutoCommit(false);
                int holder;
                try (var statement = gate.createStatement(); var row = statement.executeQuery(
                        "SELECT pg_backend_pid(),pg_advisory_xact_lock(1129136468,12)")) { assertTrue(row.next()); holder = row.getInt(1); }
                var request = pool.submit(() -> mutation(operation, auth).andReturn());
                try {
                    blockedBy(waiter, holder, request);
                    mvc.perform(post("/api/auth/password-resets").contentType("application/json").content(reset))
                            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
                    assertTrue(jdbc.queryForObject("SELECT revoked_at IS NOT NULL FROM refresh_sessions WHERE id=?", Boolean.class, session));
                    mvc.perform(get(PATH).header("Authorization", auth)).andExpect(status().isUnauthorized());
                    unchangedAndUnaudited();
                } finally { gate.rollback(); }
                var response = request.get(15, TimeUnit.SECONDS).getResponse();
                assertEquals(401, response.getStatus()); assertEquals("Bearer", response.getHeader("WWW-Authenticate"));
                assertEquals("no-store", response.getHeader("Cache-Control"));
                assertTrue(response.getContentAsString().contains("Authentication failed."));
                unchangedAndUnaudited();
            }
        }

        @ParameterizedTest @ValueSource(strings={"role", "account-status"})
        void mutationAuthorizedBeforeResetSerializesAndCommitsFirst(String operation) throws Exception {
            String auth = bearer(admin), reset = resetCapability(); UUID session = originatingSession(auth);
            var held = new CountDownLatch(1); var release = new CountDownLatch(1);
            var holder = new java.util.concurrent.atomic.AtomicInteger(); var waiter = new java.util.concurrent.atomic.AtomicInteger();
            doAnswer(call -> {
                Object result = call.callRealMethod(); holder.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                held.countDown(); assertTrue(release.await(20, TimeUnit.SECONDS)); return result;
            }).when(sessionUsers).findRefreshSession(session);
            doAnswer(call -> { waiter.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class)); return call.callRealMethod(); })
                    .when(sessionUsers).findByIdForUpdate(admin);
            try (var pool = boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var change = pool.submit(() -> mutation(operation, auth).andReturn());
                try {
                    assertTrue(held.await(15, TimeUnit.SECONDS));
                    var recovery = pool.submit(() -> mvc.perform(post("/api/auth/password-resets")
                            .contentType("application/json").content(reset)).andReturn());
                    blockedBy(waiter, holder.get(), recovery);
                    assertFalse(jdbc.queryForObject("SELECT revoked_at IS NOT NULL FROM refresh_sessions WHERE id=?", Boolean.class, session));
                    unchangedAndUnaudited(); release.countDown();
                    assertEquals(200, change.get(15, TimeUnit.SECONDS).getResponse().getStatus());
                    assertEquals(200, recovery.get(15, TimeUnit.SECONDS).getResponse().getStatus());
                    assertEquals(operation.equals("role") ? "instructor/active" : "learner/locked",
                            jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?", String.class, target));
                    assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                    assertTrue(jdbc.queryForObject("SELECT revoked_at IS NOT NULL FROM refresh_sessions WHERE id=?", Boolean.class, session));
                    mvc.perform(get(PATH).header("Authorization", auth)).andExpect(status().isUnauthorized());
                } finally { release.countDown(); }
            }
        }

        @ParameterizedTest @ValueSource(strings={"missing", "revoked", "expired", "mismatched", "demoted", "locked", "no-op"})
        void freshSessionAndAccountStateAfterActualLockWait(String invalidation) throws Exception {
            String auth = bearer(admin); UUID session = originatingSession(auth);
            // Another valid session must not substitute for the originating one.
            bearer(admin);
            if (invalidation.equals("no-op")) jdbc.update("UPDATE users SET role='instructor' WHERE id=?", target);
            var waiter = new java.util.concurrent.atomic.AtomicInteger();
            doAnswer(call -> { waiter.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class)); return call.callRealMethod(); })
                    .when(sessionUsers).lockAdministratorRows();
            try (var gate = dataSource.getConnection(); var pool = boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor())) {
                gate.setAutoCommit(false); int holder;
                try (var statement = gate.createStatement(); var row = statement.executeQuery(
                        "SELECT pg_backend_pid(),pg_advisory_xact_lock(1129136468,12)")) { assertTrue(row.next()); holder = row.getInt(1); }
                var request = pool.submit(() -> mutation("role", auth).andReturn());
                try {
                    blockedBy(waiter, holder, request);
                    switch (invalidation) {
                        case "missing" -> jdbc.update("DELETE FROM refresh_sessions WHERE id=?", session);
                        case "expired" -> jdbc.update("UPDATE refresh_sessions SET created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' WHERE id=?", session);
                        case "mismatched" -> jdbc.update("UPDATE refresh_sessions SET user_id=? WHERE id=?", target, session);
                        case "demoted" -> jdbc.update("UPDATE users SET role='learner' WHERE id=?", admin);
                        case "locked" -> {
                            jdbc.update("UPDATE users SET account_status='locked' WHERE id=?", admin);
                            jdbc.update("UPDATE refresh_sessions SET revoked_at=now() WHERE user_id=?", admin);
                        }
                        default -> jdbc.update("UPDATE refresh_sessions SET revoked_at=now() WHERE id=?", session);
                    }
                } finally { gate.rollback(); }
                var response = request.get(15, TimeUnit.SECONDS).getResponse();
                assertEquals(Set.of("demoted", "locked").contains(invalidation) ? 403 : 401, response.getStatus());
                assertEquals("no-store", response.getHeader("Cache-Control"));
                assertEquals(invalidation.equals("no-op") ? "instructor/active" : "learner/active",
                        jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?", String.class, target));
                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
            }
        }

        @Test void logoutAfterProtectedReadDoesNotCancelTheAuthorizedMutation() throws Exception {
            var issued=refreshSessions.start(userRepository.findById(admin).orElseThrow(), java.util.Optional.empty());
            String auth="Bearer "+tokens.createToken(admin,issued.sessionId());
            var held=new CountDownLatch(1);var release=new CountDownLatch(1);
            doAnswer(call -> {
                Object result=call.callRealMethod(); held.countDown();
                assertTrue(release.await(20,TimeUnit.SECONDS));return result;
            }).when(sessionUsers).findRefreshSession(issued.sessionId());
            try(var pool=boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor())) {
                var change=pool.submit(()->mutation("account-status",auth).andReturn());
                try {
                    assertTrue(held.await(15,TimeUnit.SECONDS));
                    // Session-only writer completes while the mutation still owns its User locks.
                    // Restore the discovery read for logout after recording the mutation's snapshot.
                    org.mockito.Mockito.doCallRealMethod().when(sessionUsers).findRefreshSession(issued.sessionId());
                    mvc.perform(post("/api/auth/logout").header("Origin","http://localhost:5173")
                                    .cookie(new jakarta.servlet.http.Cookie("cm_refresh",issued.refreshToken())))
                            .andExpect(status().isNoContent()).andExpect(header().string("Cache-Control","no-store"));
                    assertTrue(jdbc.queryForObject("SELECT revoked_at IS NOT NULL FROM refresh_sessions WHERE id=?",Boolean.class,issued.sessionId()));
                    unchangedAndUnaudited();
                } finally {release.countDown();}
                assertEquals(200,change.get(15,TimeUnit.SECONDS).getResponse().getStatus());
                assertEquals("locked",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,target));
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
                mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isUnauthorized());
            }
        }

        @Test void sessionReadFailureFailsClosedAfterAdmissionWithSafe500() throws Exception {
            String auth = bearer(admin); UUID session = originatingSession(auth);
            org.mockito.Mockito.doThrow(new org.springframework.dao.DataAccessResourceFailureException("SQL secret=do-not-disclose"))
                    .when(sessionUsers).findRefreshSession(session);
            try {
                String body = mutation("account-status", auth).andExpect(status().isInternalServerError())
                        .andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse().getContentAsString();
                assertFalse(body.contains("do-not-disclose")); unchangedAndUnaudited();
            } finally { org.mockito.Mockito.reset(sessionUsers); }
        }

        @Test void transactionSetupFailureCannotPreemptValidationOrAdministratorAdmission() throws Exception {
            String administrator=bearer(admin),learner=bearer(target);
            String instructor=bearer(insertUser("instructor","active"));
            doAnswer(call->{
                org.springframework.transaction.TransactionDefinition definition=call.getArgument(0);
                if(definition.getIsolationLevel()==org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ
                        || definition.getIsolationLevel()==org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED) {
                    throw new org.springframework.transaction.CannotCreateTransactionException("Sensitive user transaction failure");
                }
                return call.callRealMethod();
            }).when(userTransactions).getTransaction(any(org.springframework.transaction.TransactionDefinition.class));
            for(String token:List.of(administrator,learner,instructor)) {
                for(String query:List.of("size=0","size=101","page=-1","role=invalid","accountStatus=invalid")) {
                    mvc.perform(get(PATH+"?"+query).header("Authorization",token)).andExpect(status().isBadRequest())
                            .andExpect(header().string("Cache-Control","no-store"));
                }
            }
            for(String token:List.of(learner,instructor)) {
                mvc.perform(get(PATH).header("Authorization",token)).andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control","no-store"));
            }
            for(String op:List.of("role","account-status")) {
                String property=op.equals("role")?"role":"accountStatus";
                mvc.perform(put(path(target,op)).header("Authorization",administrator).contentType("application/json")
                                .content("{\""+property+"\":\"invalid\"}"))
                        .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
                String value=op.equals("role")?"Instructor":"locked";
                String body=mvc.perform(put(path(target,op)).header("Authorization",administrator).contentType("application/json")
                                .content("{\""+property+"\":\""+value+"\"}"))
                        .andExpect(status().isInternalServerError()).andExpect(header().string("Cache-Control","no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                        .andReturn().getResponse().getContentAsString();
                assertFalse(body.contains("Sensitive"));
            }
            mvc.perform(get(PATH).header("Authorization",administrator)).andExpect(status().isInternalServerError())
                    .andExpect(header().string("Cache-Control","no-store"));
            assertEquals("learner/active",jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?",String.class,target));
            assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
        }

        @Test void authenticationMediaPathQueryRoleResourceAndBodyPrecedence() throws Exception {
            for(String op:List.of("role","account-status")) {
                mvc.perform(put(path("bad",op)).contentType("text/plain").content("bad"))
                        .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control","no-store"));
                String learner=bearer(target),administrator=bearer(admin);
                mvc.perform(put(path(target,op)).header("Authorization",learner).contentType("text/plain").content("bad"))
                        .andExpect(status().isUnsupportedMediaType()).andExpect(header().string("Cache-Control","no-store"));
                mvc.perform(put(path("1-1-1-1-1",op)).header("Authorization",learner).contentType("application/json").content("bad"))
                        .andExpect(status().isBadRequest());
                mvc.perform(put(path(target,op)).param("extra","1").header("Authorization",learner).contentType("application/json").content("bad"))
                        .andExpect(status().isBadRequest());
                mvc.perform(put(path(UUID.randomUUID(),op)).header("Authorization",learner).contentType("application/json").content("bad"))
                        .andExpect(status().isForbidden());
                mvc.perform(put(path(UUID.randomUUID(),op)).header("Authorization",administrator).contentType("application/json").content("bad"))
                        .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control","no-store"));
                for(String body:List.of("", "null", "[]", "{}", "bad", "{\"role\":\"Learner\",\"role\":\"Instructor\"}","{\"role\":\"Learner\"} {}", "{\"role\":4}","{\"role\":\"admin\"}","{\"accountStatus\":\"LOCKED\"}")) {
                    mvc.perform(put(path(target,op)).header("Authorization",administrator).contentType("application/json").content(body))
                            .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
                }
                mvc.perform(put(path(target,op)).header("Authorization",administrator))
                        .andExpect(status().isUnsupportedMediaType());
            }
            assertEquals("learner/active",jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?",String.class,target));
            assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
        }

        @Test void queryValidationAndNoStoreApplyBeforeRoleAndDefaultDenyStaysClosed() throws Exception {
            String learner=bearer(target);
            for(String key:List.of("unknown","size","role","accountStatus")) {
                mvc.perform(get(PATH).param(key,key.equals("size")?"0":"invalid").header("Authorization",learner))
                        .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
            }
            mvc.perform(get(PATH).param("page","0","1").header("Authorization",learner)).andExpect(status().isBadRequest());
            mvc.perform(get(PATH).header("Authorization",learner)).andExpect(status().isForbidden());
            mvc.perform(get(PATH).header("Authorization",bearer(insertUser("instructor","active")))).andExpect(status().isForbidden());
            mvc.perform(get(PATH).param("page","2147483647").param("size","100").header("Authorization",bearer(admin)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.content").isEmpty()).andExpect(header().string("Cache-Control","no-store"));
            for(HttpMethod method:List.of(HttpMethod.POST,HttpMethod.DELETE,HttpMethod.PATCH))
                mvc.perform(request(method,PATH).header("Authorization",bearer(admin))).andExpect(status().isForbidden());
            mvc.perform(get(PATH+"/unrecognized").header("Authorization",bearer(admin))).andExpect(status().isForbidden());
        }

        @Test void auditInsertFailureReturnsSafeNoStore500AndRollsBackAccount() throws Exception {
            String fault="in11_http_"+UUID.randomUUID().toString().replace("-", "");
            try {
                jdbc.execute("CREATE FUNCTION public."+fault+"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                        +"IF NEW.actor_id='"+admin+"'::uuid THEN RAISE EXCEPTION 'SQL password=must-not-leak' USING ERRCODE='P2001'; END IF; RETURN NEW; END $$");
                jdbc.execute("CREATE TRIGGER "+fault+" BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION public."+fault+"()");
                var result=mvc.perform(put(path(target,"account-status")).header("Authorization",bearer(admin)).contentType("application/json").content("{\"accountStatus\":\"locked\"}"))
                        .andExpect(status().isInternalServerError()).andExpect(header().string("Cache-Control","no-store")).andReturn();
                assertFalse(result.getResponse().getContentAsString().contains("must-not-leak"));
                assertEquals("active",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,target));
                assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
            } finally { cleanupSharedPostgresql(()->jdbc.execute("DROP TRIGGER IF EXISTS "+fault+" ON audit_logs"),()->jdbc.execute("DROP FUNCTION IF EXISTS public."+fault+"()")); }
        }

        @Test void encodingValidationPreservesStageOrder() throws Exception {
            for(String charset:List.of("ISO-8859-1","unsupported-charset")) {
                mvc.perform(put(path(target,"role")).header("Authorization",bearer(target)).contentType("application/json;charset="+charset).content("{}"))
                        .andExpect(status().isUnsupportedMediaType());
            }
            byte[] invalid={(byte)0xff};
            mvc.perform(put(path(target,"role")).header("Authorization",bearer(target)).contentType("application/json").content(invalid)).andExpect(status().isForbidden());
            mvc.perform(put(path(UUID.randomUUID(),"role")).header("Authorization",bearer(admin)).contentType("application/json").content(invalid)).andExpect(status().isNotFound());
            mvc.perform(put(path(target,"role")).header("Authorization",bearer(admin)).contentType("application/json").content(invalid)).andExpect(status().isBadRequest());
        }

        @Test void formTransportDoesNotPreemptAuthenticationOrMediaType() throws Exception {
            var transport=webAppContextSetup(context).addFilters(context.getBean("formContentFilter",jakarta.servlet.Filter.class),
                    new DelegatingFilterProxy("springSecurityFilterChain",context)).build();
            transport.perform(put(path("bad","role")).contentType("application/x-www-form-urlencoded").content("bad=%Q"))
                    .andExpect(status().isUnauthorized());
            transport.perform(put(path(target,"role")).header("Authorization",bearer(admin)).contentType("application/x-www-form-urlencoded").content("bad=%Q"))
                    .andExpect(status().isUnsupportedMediaType());
        }

        @Test void roleChangesApplyToExistingJwtAndLockRevocationSurvivesUnlock() throws Exception {
            String administrator=bearer(admin), old=bearer(target);
            mvc.perform(put(path(target,"role")).header("Authorization",administrator).contentType("application/json").content("{\"role\":\"Administrator\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.user.role").value("Administrator")).andExpect(jsonPath("$.changed").value(true));
            mvc.perform(get(PATH).header("Authorization",old)).andExpect(status().isOk());
            mvc.perform(put(path(target,"role")).header("Authorization",administrator).contentType("application/json").content("{\"role\":\"Learner\"}"))
                    .andExpect(status().isOk());
            mvc.perform(get(PATH).header("Authorization",old)).andExpect(status().isForbidden());
            mvc.perform(put(path(target,"account-status")).header("Authorization",administrator).contentType("application/json").content("{\"accountStatus\":\"locked\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.user.accountStatus").value("locked"));
            mvc.perform(get(PATH).header("Authorization",old)).andExpect(status().isUnauthorized());
            mvc.perform(put(path(target,"account-status")).header("Authorization",administrator).contentType("application/json").content("{\"accountStatus\":\"active\"}"))
                    .andExpect(status().isOk());
            mvc.perform(get(PATH).header("Authorization",old)).andExpect(status().isUnauthorized());
            assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL",Integer.class,target));
        }
    }

    /** CT12.rest IN20 authorization, stage order, representation and cache policy. */
    @Nested
    class AdminCourseEndpoints {

        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        org.springframework.transaction.PlatformTransactionManager courseTransactions;
        @AfterEach void restoreTransactionManager() { org.mockito.Mockito.reset(courseTransactions); }

        @Test void acquisitionCannotPreemptCourseRoleAdmission() throws Exception {
            String auth=bearer(owner);
            rejectExplicitAdminTransactions(courseTransactions);
            mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isForbidden())
                    .andExpect(header().string("Cache-Control","no-store"));
        }


        private static final String PATH = "/api/admin/courses";
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.admin.application.service.AdminCourseService adminCourses;
        private UUID admin;
        private UUID owner;
        private UUID course;

        @BeforeEach void fixtures() {
            admin = insertUser("admin", "active"); owner = insertUser("instructor", "active");
            course = UUID.randomUUID();
            jdbc.update("INSERT INTO public.courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES(?,?,'IN20 HTTP','Fixture','published',false)", course, owner);
        }

        @AfterEach void removeFixtures() {
            cleanupSharedPostgresql(
                    () -> jdbc.update("DELETE FROM public.audit_logs WHERE actor_id=?", admin),
                    () -> jdbc.update("DELETE FROM public.courses WHERE id=?", course));
        }

        private String path(Object id) { return PATH + "/" + id + "/publication"; }
        private String bearer(UUID user) { return "Bearer " + sessionToken(user); }
        private static final String HIDDEN = "{\"publicationStatus\":\"hidden\"}";

        @Test void authenticationAlwaysPrecedesMediaPathQueryAndBodyValidation() throws Exception {
            for (String token : List.of("", "Bearer invalid", bearer(insertUser("admin", "locked")))) {
                mvc.perform(get(PATH).param("size", "0").header("Authorization", token))
                        .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"));
                mvc.perform(put(path("bad")).contentType("text/plain").content("invalid").header("Authorization", token))
                        .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"));
            }
            String revoked = bearer(admin);
            jdbc.update("UPDATE public.refresh_sessions SET revoked_at=clock_timestamp() WHERE user_id=?", admin);
            mvc.perform(put(path(course)).contentType("application/json").content(HIDDEN).header("Authorization", revoked))
                    .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"));
        }

        @Test void productionFormFilterDoesNotParseAdministratorPutBeforeAuthentication() throws Exception {
            var transport = webAppContextSetup(context)
                    .addFilters(context.getBean("formContentFilter", jakarta.servlet.Filter.class),
                            new DelegatingFilterProxy("springSecurityFilterChain", context)).build();
            transport.perform(put(path("bad")).contentType("application/x-www-form-urlencoded").content("bad=%Q"))
                    .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"));
            transport.perform(put(path(course)).header("Authorization", bearer(admin))
                            .contentType("application/x-www-form-urlencoded").content("bad=%Q"))
                    .andExpect(status().isUnsupportedMediaType()).andExpect(header().string("Cache-Control", "no-store"));
        }

        @ParameterizedTest @ValueSource(strings={"learner", "instructor"})
        void roleHasNoInheritanceAndPrecedesResourceLookupAndBodyRules(String role) throws Exception {
            String auth = bearer(insertUser(role, "active"));
            mvc.perform(get(PATH).header("Authorization", auth)).andExpect(status().isForbidden());
            for (Object id : List.of(course, UUID.randomUUID())) {
                mvc.perform(put(path(id)).header("Authorization", auth).contentType("application/json").content("not json"))
                        .andExpect(status().isForbidden()).andExpect(header().string("Cache-Control", "no-store"));
            }
            mvc.perform(put(path("1-1-1-1-1")).header("Authorization", auth).contentType("application/json").content(HIDDEN))
                    .andExpect(status().isBadRequest());
            mvc.perform(put(path(course)).param("unknown", "1").header("Authorization", auth).contentType("application/json").content(HIDDEN))
                    .andExpect(status().isBadRequest());
            mvc.perform(put(path(course)).header("Authorization", auth).contentType("text/plain"))
                    .andExpect(status().isUnsupportedMediaType());
            mvc.perform(get(PATH).param("query", "nul" + (char) 0).header("Authorization", auth))
                    .andExpect(status().isBadRequest());
            assertEquals("published", jdbc.queryForObject("SELECT publication_status FROM courses WHERE id=?", String.class, course));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE target_reference=?", Integer.class, course.toString()));
        }

        @ParameterizedTest @ValueSource(strings={"size=0", "size=101", "page=-1", "page=1.1", "page=2147483648", "page=", "size=+1",
                "publicationStatus=", "publicationStatus=Published", "publicationStatus=draft", "sort=id", "size=1&size=2", "query=a&query=b"})
        void malformedQueriesAre400BeforeRoleRefusal(String query) throws Exception {
            mvc.perform(get(PATH + "?" + query).header("Authorization", bearer(owner)))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }

        @Test void missingCourseWinsOverAllInvalidBodiesAndAdmissionNeverMutates() throws Exception {
            String auth = bearer(admin); UUID missing = UUID.randomUUID();
            for (String body : List.of("", "not json", "{}", "{\"publicationStatus\":\"published\"}", "{\"publicationStatus\":null}")) {
                mvc.perform(put(path(missing)).header("Authorization", auth).contentType("application/json").content(body))
                        .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control", "no-store"));
                mvc.perform(put(path(course)).header("Authorization", auth).contentType("application/json").content(body))
                        .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
            }
            assertEquals("published", jdbc.queryForObject("SELECT publication_status FROM courses WHERE id=?", String.class, course));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
        }

        @ParameterizedTest @ValueSource(strings={"{}", "[]", "null", "{\"publicationStatus\":1}", "{\"publicationStatus\":true}",
                "{\"publicationStatus\":[\"hidden\"]}", "{\"publicationStatus\":\"Hidden\"}", "{\"publicationStatus\":\"published\"}",
                "{\"publicationStatus\":\"hidden\",\"extra\":1}", "{\"publicationStatus\":\"hidden\",\"publicationStatus\":\"hidden\"}",
                "{\"publicationStatus\":\"hidden\"} {}", "{\"publicationStatus\":\"hidden\"} trailing"})
        void invalidBodyShapesAndValuesNeverWrite(String body) throws Exception {
            mvc.perform(put(path(course)).header("Authorization", bearer(admin)).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
            assertEquals("published", jdbc.queryForObject("SELECT publication_status FROM courses WHERE id=?", String.class, course));
        }

        @Test void jsonMediaTypeIsRequiredEvenWithNoBodyAndMalformedPathsAre400() throws Exception {
            String auth = bearer(admin);
            for (String type : List.of("text/plain", "application/x-www-form-urlencoded", "application/problem+json")) {
                mvc.perform(put(path(course)).header("Authorization", auth).contentType(type))
                        .andExpect(status().isUnsupportedMediaType()).andExpect(header().string("Cache-Control", "no-store"));
            }
            mvc.perform(put(path(course)).header("Authorization", auth)).andExpect(status().isUnsupportedMediaType());
            for (String id : List.of("not-a-uuid", "1-1-1-1-1", "00000000-0000-0000-0000-00000000000z")) {
                mvc.perform(put(path(id)).header("Authorization", auth).contentType("application/json").content(HIDDEN))
                        .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
            }
        }

        @Test void charsetAndMalformedMediaAreStageTwoEvenForEmptyBodiesAndRefusedRoles() throws Exception {
            for (String type : List.of("application/json; charset=not-a-charset", "application/json; charset=", "application/json; charset=\"bad", "not a media type")) {
                for (String auth : List.of("", bearer(owner), bearer(admin))) {
                    for (String body : List.of("", HIDDEN)) {
                        mvc.perform(put(path(UUID.randomUUID())).header("Authorization", auth)
                                        .header("Content-Type", type).content(body))
                                .andExpect(auth.isEmpty() ? status().isUnauthorized() : status().isUnsupportedMediaType())
                                .andExpect(header().string("Cache-Control", "no-store"))
                                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
                    }
                }
            }
        }

        @Test void encodedUuidAndQueryNamesRetainStrictAdmissionAndDefaultDeny() throws Exception {
            String encoded = course.toString().replace("-", "%2D");
            mvc.perform(put(java.net.URI.create(path(encoded))).header("Authorization", bearer(owner))
                            .contentType("application/json").content("not json"))
                    .andExpect(status().isForbidden()).andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(put(java.net.URI.create(path(encoded))).header("Authorization", bearer(admin))
                            .contentType("application/json").content(HIDDEN))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.course.courseId").value(course.toString()));
            mvc.perform(get(java.net.URI.create(PATH + "?%71uery=IN20%20HTTP&%70age=0")).header("Authorization", bearer(admin)))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.totalElements").value(1));
            mvc.perform(get(java.net.URI.create(PATH + "?page=0&%70age=1")).header("Authorization", bearer(owner)))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(put(java.net.URI.create(path(encoded) + "?%75nknown=1")).header("Authorization", bearer(owner))
                            .contentType("application/json").content(HIDDEN))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(put(java.net.URI.create(path("1%2D1%2D1%2D1%2D1"))).header("Authorization", bearer(owner))
                            .contentType("application/json").content(HIDDEN))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(put(java.net.URI.create(path(encoded) + "/extra")).header("Authorization", bearer(admin))
                            .contentType("application/json").content(HIDDEN))
                    .andExpect(status().isForbidden());
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
        }

        @Test void disappearanceAfterAdmissionIsRecheckedByTheRealMutation() throws Exception {
            org.mockito.Mockito.doAnswer(call -> {
                call.callRealMethod();
                jdbc.update("DELETE FROM courses WHERE id=?", course);
                return null;
            }).when(adminCourses).requireCourseForHiding(course);
            mvc.perform(put(path(course)).header("Authorization", bearer(admin)).contentType("application/json").content(HIDDEN))
                    .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control", "no-store"));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
        }

        @Test void successUsesExactOpenApiShapesJsonEscapesAndOneAuditForRepeatedHide() throws Exception {
            String auth = bearer(admin);
            String body = mvc.perform(get(PATH).param("query", "IN20 HTTP").header("Authorization", auth))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andReturn().getResponse().getContentAsString();
            var page = JSON.readTree(body);
            assertEquals(Set.of("content", "page", "size", "totalElements", "totalPages"), Set.copyOf(page.propertyNames()));
            assertEquals(Set.of("courseId", "title", "publicationStatus", "instructorId", "instructorDisplayName"), Set.copyOf(page.get("content").get(0).propertyNames()));
            for (boolean changed : List.of(true, false)) {
                body = mvc.perform(put(path(course.toString().toUpperCase())).header("Authorization", auth)
                                .contentType("application/json; charset=UTF-8").content("{\"publicationStatus\":\"hid\\u0064en\"}"))
                        .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.changed").value(changed)).andExpect(jsonPath("$.course.publicationStatus").value("hidden"))
                        .andReturn().getResponse().getContentAsString();
                assertEquals(Set.of("course", "changed"), Set.copyOf(JSON.readTree(body).propertyNames()));
                assertFalse(body.contains("email")); assertFalse(body.contains("accountStatus"));
            }
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
            jdbc.update("UPDATE users SET role='learner' WHERE id=?", admin);
            mvc.perform(get(PATH).header("Authorization", auth)).andExpect(status().isForbidden());
        }

        @Test void providerFailureIsSafe500WithNoStore() throws Exception {
            org.mockito.Mockito.doThrow(new IllegalStateException("synthetic SQL password=must-not-leak"))
                    .when(adminCourses).hideCourse(course);
            String body = mvc.perform(put(path(course)).header("Authorization", bearer(admin)).contentType("application/json").content(HIDDEN))
                    .andExpect(status().isInternalServerError()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andReturn().getResponse().getContentAsString();
            assertFalse(body.contains("SQL")); assertFalse(body.contains("password")); assertFalse(body.contains("Exception"));
            assertEquals("An unexpected error occurred.", JSON.readTree(body).get("detail").asString());
        }

        @Test void unimplementedAdministratorOperationsRetainDefaultDeny() throws Exception {
            String auth = bearer(admin);
            for (var req : List.of(post(PATH), request(HttpMethod.DELETE, PATH + "/" + course),
                    get(PATH + "/" + course), put(PATH + "/" + course), request(HttpMethod.DELETE,"/api/admin/users"),
                    post(path(course)), request(HttpMethod.DELETE, path(course)), request(HttpMethod.HEAD, PATH))) {
                mvc.perform(req.header("Authorization", auth)).andExpect(status().isForbidden());
            }
        }
    }

    /** IN21 B7-O12 uses the real Security/MVC stack and persisted reports. */
    @Nested
    class ContentModerationEndpoints {

        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        org.springframework.transaction.PlatformTransactionManager moderationTransactions;
        @AfterEach void restoreTransactionManager() { org.mockito.Mockito.reset(moderationTransactions); }

        @Test void acquisitionCannotPreemptModerationRoleLookupOrDecisionBody() throws Exception {
            String administrator=bearer(admin),instructor=bearer(owner);
            rejectExplicitAdminTransactions(moderationTransactions);
            mvc.perform(put(path(report)).header("Authorization",administrator).contentType("application/json").content("invalid"))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
            mvc.perform(put(path(UUID.randomUUID())).header("Authorization",administrator).contentType("application/json").content(HIDE))
                    .andExpect(status().isNotFound());
            mvc.perform(put(path(report)).header("Authorization",instructor).contentType("application/json").content(HIDE))
                    .andExpect(status().isForbidden());
            mvc.perform(get(PATH).header("Authorization",instructor)).andExpect(status().isForbidden());
            var response=mvc.perform(put(path(report)).header("Authorization",administrator).contentType("application/json").content(HIDE))
                    .andExpect(status().isInternalServerError()).andExpect(header().string("Cache-Control","no-store"))
                    .andReturn().getResponse();
            assertFalse(response.getContentAsString().contains("Sensitive"));
            assertEquals("open",jdbc.queryForObject("SELECT status FROM content_reports WHERE id=?",String.class,report));
            assertEquals("published",jdbc.queryForObject("SELECT publication_status FROM lessons WHERE id=?",String.class,lesson));
            assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
        }


        private static final String PATH="/api/admin/content-reports";
        private static final String HIDE="{\"decision\":\"hide\"}";
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.admin.application.service.ContentModerationService moderation;
        UUID admin,owner,course,chapter,lesson,report;
        @BeforeEach void fixtures() {
            admin=insertUser("admin","active");owner=insertUser("instructor","active");
            course=UUID.randomUUID();chapter=UUID.randomUUID();lesson=UUID.randomUUID();report=UUID.randomUUID();
            jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES(?,?,'IN21 HTTP','Fixture','published',false)",course,owner);
            jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES(?,?,'C',1)",chapter,course);
            jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES(?,?,'L',1,'published')",lesson,chapter);
            jdbc.update("INSERT INTO content_reports(id,reporter_id,lesson_id,reason,status,created_at) VALUES(?,?,?,' reason ','open',now())",report,owner,lesson);
        }
        @AfterEach void cleanup() {
            cleanupSharedPostgresql(()->{
                jdbc.update("DELETE FROM audit_logs WHERE actor_id=?",admin);
                jdbc.update("DELETE FROM content_reports WHERE lesson_id=?",lesson);
                jdbc.update("DELETE FROM lessons WHERE id=?",lesson);
                jdbc.update("DELETE FROM chapters WHERE id=?",chapter);
                jdbc.update("DELETE FROM courses WHERE id=?",course);
            });
        }
        String path(Object id) {return PATH+"/"+id+"/decision";}
        String bearer(UUID id) {return "Bearer "+sessionToken(id);}

        @Test void authenticationWinsOverEveryInvalidRequestIncludingLockedAndRevokedAccounts() throws Exception {
            for(String auth:List.of("","Bearer invalid",bearer(insertUser("admin","locked")))) {
                mvc.perform(get(PATH).param("size","0").header("Authorization",auth)).andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control","no-store"));
                mvc.perform(put(path("bad")).header("Authorization",auth).contentType("text/plain").content("not JSON")).andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control","no-store"));
            }
            String auth=bearer(admin);jdbc.update("UPDATE refresh_sessions SET revoked_at=now() WHERE user_id=?",admin);
            mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control","no-store"));
        }

        @ParameterizedTest @ValueSource(strings={"learner","instructor"})
        void roleFollowsSyntaxButPrecedesReportLookupAndBodyConsumption(String role) throws Exception {
            String auth=bearer(insertUser(role,"active"));
            mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isForbidden()).andExpect(header().string("Cache-Control","no-store"));
            for(UUID id:List.of(report,UUID.randomUUID()))
                mvc.perform(put(path(id)).header("Authorization",auth).contentType("application/json").content("not JSON")).andExpect(status().isForbidden()).andExpect(header().string("Cache-Control","no-store"));
            for(String id:List.of("bad","1-1-1-1-1"))
                mvc.perform(put(path(id)).header("Authorization",auth).contentType("application/json").content(HIDE)).andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
            mvc.perform(put(path(report)).queryParam("unexpected","1").header("Authorization",auth).contentType("application/json").content(HIDE)).andExpect(status().isBadRequest());
        }

        @ParameterizedTest @ValueSource(strings={"status=","status=OPEN","status=unknown","status=open&status=resolved","page=-1","page=1.1","page=2147483648","page=","size=0","size=101","size=1&size=2","sort=id"})
        void queryErrorsWinOverRoleDenial(String query) throws Exception {
            mvc.perform(get(PATH+"?"+query).header("Authorization",bearer(owner)))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }

        @Test void mediaIsRequiredEvenForEmptyRequestsAndFormFilterCannotReadBeforeAuthentication() throws Exception {
            var transport=webAppContextSetup(context).addFilters(context.getBean("formContentFilter",jakarta.servlet.Filter.class),new DelegatingFilterProxy("springSecurityFilterChain",context)).build();
            transport.perform(put(path("bad")).contentType("application/x-www-form-urlencoded").content("bad=%Q"))
                    .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control","no-store"));
            for(String auth:List.of(bearer(owner),bearer(admin))) {
                for(String type:List.of("text/plain","application/x-www-form-urlencoded","application/json; charset=invalid-charset","not a media type")) {
                    for(String body:List.of("",HIDE))
                        transport.perform(put(path(UUID.randomUUID())).header("Authorization",auth).header("Content-Type",type).content(body))
                                .andExpect(status().isUnsupportedMediaType()).andExpect(header().string("Cache-Control","no-store"));
                }
                transport.perform(put(path(report)).header("Authorization",auth)).andExpect(status().isUnsupportedMediaType()).andExpect(header().string("Cache-Control","no-store"));
            }
        }

        @ParameterizedTest @ValueSource(strings={"","invalid","{}","[]","null","{\"decision\":null}","{\"decision\":true}","{\"decision\":[\"hide\"]}",
                "{\"decision\":\"Hide\"}","{\"decision\":\"hide\",\"extra\":1}","{\"decision\":\"hide\",\"decision\":\"dismiss\"}",
                "{\"decision\":\"hide\"} {}","{\"decision\":\"hide\"} trailing"})
        void bodyIsStrictAndMissingResourcePrecedesIt(String body) throws Exception {
            String auth=bearer(admin);
            mvc.perform(put(path(UUID.randomUUID())).header("Authorization",auth).contentType("application/json").content(body))
                    .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control","no-store"));
            mvc.perform(put(path(report)).header("Authorization",auth).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
            assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
        }

        @Test void invalidUtf8IsDeferredUntilAfterRoleAndReportAdmission() throws Exception {
            byte[] body={(byte)0xc3,(byte)0x28};String auth=bearer(admin);
            mvc.perform(put(path(report)).header("Authorization",bearer(owner)).contentType("application/json").content(body)).andExpect(status().isForbidden());
            mvc.perform(put(path(UUID.randomUUID())).header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isNotFound());
            mvc.perform(put(path(report)).header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
        }

        @Test void escapedJsonEncodedPathsNullableFieldsAndDecisionShapesMatchOpenApi() throws Exception {
            String auth=bearer(admin);
            String response=mvc.perform(get(java.net.URI.create(PATH+"?%70age=0&size=1")).header("Authorization",auth))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                    .andExpect(jsonPath("$.totalElements").value(1)).andReturn().getResponse().getContentAsString();
            var page=JSON.readTree(response);assertEquals(Set.of("content","page","size","totalElements","totalPages"),Set.copyOf(page.propertyNames()));
            var row=page.get("content").get(0);
            assertEquals(Set.of("reportId","status","reason","createdAt","resolvedAt","reporterId","reporterDisplayName","targetType","postId","postContent","postAuthorId","postAuthorDisplayName","postHidden","lessonId","lessonTitle","lessonPublicationStatus","courseId","courseTitle"),Set.copyOf(row.propertyNames()));
            for(String name:List.of("resolvedAt","postId","postContent","postAuthorId","postAuthorDisplayName","postHidden"))assertTrue(row.get(name).isNull(),name);
            String encoded=report.toString().toUpperCase().replace("-","%2D");
            response=mvc.perform(put(java.net.URI.create(path(encoded))).header("Authorization",auth).contentType("application/json; charset=UTF-8").content("{\"deci\\u0073ion\":\"hi\\u0064e\"}"))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.status").value("resolved"))
                    .andExpect(jsonPath("$.resolvedReportIds[0]").value(report.toString())).andReturn().getResponse().getContentAsString();
            assertEquals(Set.of("decision","resolvedReportIds","status","resolvedAt"),Set.copyOf(JSON.readTree(response).propertyNames()));
            assertTrue(JSON.readTree(response).get("resolvedAt").isString());
            Instant.parse(JSON.readTree(response).get("resolvedAt").asString());
            mvc.perform(put(path(report)).header("Authorization",auth).contentType("application/json").content("not JSON")).andExpect(status().isBadRequest());
            mvc.perform(put(path(report)).header("Authorization",auth).contentType("application/json").content(HIDE)).andExpect(status().isConflict()).andExpect(header().string("Cache-Control","no-store"));
            assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
            mvc.perform(get(PATH).param("status","resolved").header("Authorization",auth)).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        }

        @Test void rawBodiesAreNeverConsumedForEarlierFailingStages() throws Exception {
            var reads=new java.util.concurrent.atomic.AtomicInteger();
            jakarta.servlet.Filter observer=(request,response,chain)->chain.doFilter(new jakarta.servlet.http.HttpServletRequestWrapper((jakarta.servlet.http.HttpServletRequest)request) {
                @Override public jakarta.servlet.ServletInputStream getInputStream() throws java.io.IOException {reads.incrementAndGet();return super.getInputStream();}
            },response);
            var transport=webAppContextSetup(context).addFilters(observer,context.getBean("formContentFilter",jakarta.servlet.Filter.class),new DelegatingFilterProxy("springSecurityFilterChain",context)).build();
            transport.perform(put(path(report)).contentType("application/json").content("invalid")).andExpect(status().isUnauthorized());
            transport.perform(put(path(report)).header("Authorization",bearer(owner)).contentType("application/json").content("invalid")).andExpect(status().isForbidden());
            transport.perform(put(path("bad")).header("Authorization",bearer(admin)).contentType("application/json").content("invalid")).andExpect(status().isBadRequest());
            transport.perform(put(path(UUID.randomUUID())).header("Authorization",bearer(admin)).contentType("application/json").content("invalid")).andExpect(status().isNotFound());
            assertEquals(0,reads.get());
        }

        @Test void unexpectedAndRepeatedDecisionQueriesAndUnsupportedMethodsStayDenied() throws Exception {
            String auth=bearer(admin);
            for(String query:List.of("unexpected=1","page=0","x=1&x=2","%70age=0"))
                mvc.perform(put(java.net.URI.create(path(report)+"?"+query)).header("Authorization",auth).contentType("application/json").content(HIDE))
                        .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"));
            for(var req:List.of(post(PATH),request(HttpMethod.HEAD,PATH),put(PATH),get(path(report)),post(path(report)),request(HttpMethod.DELETE,path(report)),put(path(report)+"/extra"),request(HttpMethod.DELETE,"/api/admin/users")))
                mvc.perform(req.header("Authorization",auth)).andExpect(status().isForbidden());
        }

        @Test void safeProviderFailureIs500AndNoStore() throws Exception {
            org.mockito.Mockito.doThrow(new IllegalStateException("synthetic SQL password=must-not-leak")).when(moderation).decide(org.mockito.ArgumentMatchers.eq(report),org.mockito.ArgumentMatchers.any());
            String body=mvc.perform(put(path(report)).header("Authorization",bearer(admin)).contentType("application/json").content(HIDE))
                    .andExpect(status().isInternalServerError()).andExpect(header().string("Cache-Control","no-store"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)).andReturn().getResponse().getContentAsString();
            assertEquals("An unexpected error occurred.",JSON.readTree(body).get("detail").asString());assertFalse(body.contains("password"));assertFalse(body.contains("SQL"));
        }
    }

    /** IN12 / B7-O12 through the actual JWT filter, MVC binding and real PostgreSQL providers. */
    @Nested
    class MetricsEndpoints {
        private static final String PATH = "/api/admin/metrics/courses";
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        org.springframework.transaction.PlatformTransactionManager reportingTransactions;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.course.application.service.EnrollmentService enrollments;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.assessment.application.service.AttemptService attempts;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.adaptive.application.mastery.MasteryQueryService masteries;
        private UUID admin, owner, course, skill;

        @BeforeEach void fixtures() {
            admin = insertUser("admin", "active"); owner = insertUser("instructor", "active");
            course = UUID.randomUUID(); skill = UUID.randomUUID();
            jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) "
                    + "VALUES (?,?,'IN12 <Course>','Fixture','hidden',false)", course, owner);
            jdbc.update("INSERT INTO skills(id,course_id,name) VALUES (?,?,'<Skill>')", skill, course);
        }
        @AfterEach void removeFixtures() {
            org.mockito.Mockito.reset(reportingTransactions);
            org.mockito.Mockito.reset(target(enrollments), target(attempts), target(masteries));
            cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM skills WHERE course_id=?", course);
                jdbc.update("DELETE FROM courses WHERE id=?", course);
            });
        }
        private <T> T target(T bean) { return org.springframework.test.util.AopTestUtils.getUltimateTargetObject(bean); }
        private String bearer(UUID user) { return "Bearer " + sessionToken(user); }
        private void noOwnerRead() {
            org.mockito.Mockito.verifyNoInteractions(target(enrollments), target(attempts), target(masteries));
        }
        @Test void authenticationPrecedesAllMalformedQueriesAndPathsAndSessionRefusal() throws Exception {
            String locked = bearer(insertUser("admin", "locked"));
            for (String token : List.of("", "Bearer invalid", locked)) {
                for (String route : List.of(PATH, PATH + "?size=0", PATH + "/bad", PATH + "/0-0-0-0-1")) {
                    mvc.perform(get(route).header("Authorization", token)).andExpect(status().isUnauthorized())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
            }
            noOwnerRead();
        }
        @ParameterizedTest @ValueSource(strings={"learner", "instructor"})
        void syntaxPrecedesRoleAndRolePrecedesMissingCourseOrActorlessRead(String role) throws Exception {
            String token = bearer(insertUser(role, "active"));
            for (String route : List.of(PATH, PATH + "/" + course, PATH + "/" + UUID.randomUUID())) {
                mvc.perform(get(route).header("Authorization", token)).andExpect(status().isForbidden())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            for (String route : invalidRoutes()) {
                mvc.perform(get(route).header("Authorization", token)).andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            noOwnerRead();
        }
        private List<String> invalidRoutes() {
            return List.of(PATH + "?page=-1", PATH + "?size=0", PATH + "?size=101", PATH + "?page=1.5",
                    PATH + "?page=99999999999", PATH + "?page=", PATH + "?page=0&page=1", PATH + "?sort=title",
                    PATH + "/bad", PATH + "/0-0-0-0-1", PATH + "/" + course + "?page=0");
        }
        @Test void transactionSetupFailureCannotPreemptSyntaxOrAdministratorRefusal() throws Exception {
            String administrator = bearer(admin);
            String learner = bearer(insertUser("learner", "active"));
            String instructor = bearer(owner);
            doAnswer(invocation -> {
                org.springframework.transaction.TransactionDefinition definition = invocation.getArgument(0);
                if (definition.getIsolationLevel() == org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ) {
                    throw new org.springframework.transaction.CannotCreateTransactionException("Sensitive reporting connection failure");
                }
                return invocation.callRealMethod();
            }).when(reportingTransactions).getTransaction(any(org.springframework.transaction.TransactionDefinition.class));
            for (String token : List.of(administrator, learner, instructor)) {
                for (String route : List.of(PATH + "?size=0", PATH + "?size=101", PATH + "?page=-1", PATH + "/bad")) {
                    mvc.perform(get(route).header("Authorization", token)).andExpect(status().isBadRequest())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
            }
            for (String token : List.of(learner, instructor)) {
                for (String route : List.of(PATH, PATH + "/" + course, PATH + "/" + UUID.randomUUID())) {
                    mvc.perform(get(route).header("Authorization", token)).andExpect(status().isForbidden())
                            .andExpect(header().string("Cache-Control", "no-store"));
                }
            }
            for (String route : List.of(PATH, PATH + "/" + course)) {
                String body = mvc.perform(get(route).header("Authorization", administrator))
                        .andExpect(status().isInternalServerError()).andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                        .andReturn().getResponse().getContentAsString();
                assertFalse(body.contains("Sensitive"));
            }
            noOwnerRead();
        }
        @Test void administratorValidationLookupNullPropertiesAndExactOpenApiFields() throws Exception {
            String token = bearer(admin);
            for (String route : invalidRoutes()) {
                mvc.perform(get(route).header("Authorization", token)).andExpect(status().isBadRequest())
                        .andExpect(header().string("Cache-Control", "no-store"));
            }
            noOwnerRead();
            mvc.perform(get(PATH + "/" + UUID.randomUUID()).header("Authorization", token))
                    .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control", "no-store"));
            String pageBody = mvc.perform(get(PATH).header("Authorization", token)).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andReturn().getResponse().getContentAsString();
            var page = JSON.readTree(pageBody);
            assertEquals(Set.of("content", "page", "size", "totalElements", "totalPages"), Set.copyOf(page.propertyNames()));
            var row = page.get("content").get(0);
            Set<String> rowFields = Set.of("courseId", "title", "publicationStatus", "activeEnrollments", "completedEnrollments",
                    "leftEnrollments", "joinedLearners", "completedLearners", "completionRatePercent", "scoredLearnerQuizPairs", "averageQuizScore");
            assertEquals(rowFields, Set.copyOf(row.propertyNames()));
            assertTrue(row.has("completionRatePercent") && row.get("completionRatePercent").isNull());
            assertTrue(row.has("averageQuizScore") && row.get("averageQuizScore").isNull());
            String detailBody = mvc.perform(get(PATH + "/" + course).header("Authorization", token)).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andReturn().getResponse().getContentAsString();
            var detail = JSON.readTree(detailBody);
            var detailFields = new java.util.HashSet<>(rowFields); detailFields.add("masteryDistribution");
            assertEquals(detailFields, Set.copyOf(detail.propertyNames()));
            for (String field : rowFields) assertEquals(row.get(field), detail.get(field));
            var distribution = detail.get("masteryDistribution").get(0);
            assertEquals(Set.of("skillId", "skillName", "unknown", "learning", "mastered", "weak"), Set.copyOf(distribution.propertyNames()));
            assertEquals("<Skill>", distribution.get("skillName").asString());
            assertEquals(0, distribution.get("unknown").asInt());
            assertFalse(detailBody.contains("joinedLearnerIds")); assertFalse(detailBody.contains("password"));
            mvc.perform(get(PATH).param("page", "2147483647").param("size", "100").header("Authorization", token))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.content").isEmpty()).andExpect(jsonPath("$.totalElements").value(1));
        }
        @Test void currentAuthorizationRejectsDemotionLockAndRevocationWithTheSameToken() throws Exception {
            String token = bearer(admin);
            mvc.perform(get(PATH).header("Authorization", token)).andExpect(status().isOk());
            jdbc.update("UPDATE users SET role='instructor' WHERE id=?", admin);
            for (String route : List.of(PATH, PATH + "/" + course)) {
                mvc.perform(get(route).header("Authorization", token)).andExpect(status().isForbidden());
            }
            jdbc.update("UPDATE users SET role='admin',account_status='locked' WHERE id=?", admin);
            mvc.perform(get(PATH).header("Authorization", token)).andExpect(status().isUnauthorized());
            jdbc.update("UPDATE users SET account_status='active' WHERE id=?", admin);
            String expired = bearer(admin);
            jdbc.update("UPDATE refresh_sessions SET created_at=created_at-interval '8 days', expires_at=expires_at-interval '7 days' WHERE user_id=?", admin);
            mvc.perform(get(PATH).header("Authorization", expired)).andExpect(status().isUnauthorized())
                    .andExpect(header().string("Cache-Control", "no-store"));
            // Use a fresh session to distinguish revocation from the expiry refusal above.
            String revoked = bearer(admin);
            jdbc.update("UPDATE refresh_sessions SET revoked_at=now() WHERE user_id=?", admin);
            mvc.perform(get(PATH + "/" + course).header("Authorization", revoked)).andExpect(status().isUnauthorized())
                    .andExpect(header().string("Cache-Control", "no-store"));
        }
        @Test void providerFailureIsASafe500WithNoPartialSuccessfulMetrics() throws Exception {
            org.mockito.Mockito.doThrow(new IllegalStateException("Sensitive provider detail"))
                    .when(target(attempts)).readQuizOutcome(any(), any());
            for (String route : List.of(PATH, PATH + "/" + course)) {
                String body = mvc.perform(get(route).header("Authorization", bearer(admin))).andExpect(status().isInternalServerError())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                        .andReturn().getResponse().getContentAsString();
                assertFalse(body.contains("Sensitive")); assertFalse(body.contains("Exception")); assertFalse(body.contains("content"));
            }
            org.mockito.Mockito.verifyNoInteractions(target(masteries));
        }
        @ParameterizedTest @ValueSource(strings={"POST", "PUT", "PATCH", "DELETE", "HEAD"})
        void unsupportedMethodsAndUnrelatedRoutesStayDenied(String method) throws Exception {
            String token = bearer(admin);
            for (String route : List.of(PATH, PATH + "/" + course, "/api/admin/metrics/other")) {
                mvc.perform(request(HttpMethod.valueOf(method), route).header("Authorization", token)).andExpect(status().isForbidden());
            }
            mvc.perform(get("/api/admin/metrics/other").header("Authorization", token)).andExpect(status().isForbidden());
            noOwnerRead();
        }
    }
}
