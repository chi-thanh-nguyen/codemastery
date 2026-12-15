package com.codemastery.integration;

import com.codemastery.common.config.AppConfig;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.auth.application.service.AuthEmailService;
import com.codemastery.modules.auth.application.service.AuthService;
import com.codemastery.modules.auth.domain.repository.AuthEmailRepository;
import com.codemastery.modules.auth.domain.repository.UserRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import jakarta.validation.Validator;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.filter.DelegatingFilterProxy;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.http.MediaType;
import tools.jackson.databind.json.JsonMapper;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;

@Import({RegistrationMailbox.class, AuthEmailIntegrationTest.PrivateDatabase.class})
@TestPropertySource(properties="REGISTRATION_EMAIL_ENABLED=true")
class AuthEmailIntegrationTest extends AbstractIntegrationTest {
    private static final String OTP_KEY = randomKey();

    private static String randomKey() {
        byte[] bytes = new byte[32];
        new java.security.SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    @org.springframework.test.context.DynamicPropertySource
    static void emailKeys(org.springframework.test.context.DynamicPropertyRegistry properties) {
        String jwt = randomKey();
        properties.add("JWT_SECRET", () -> jwt);
        properties.add("REGISTRATION_OTP_SECRET", () -> OTP_KEY);
    }

    private static final String DATABASE = "auth_email_" + UUID.randomUUID().toString().replace("-", "");
    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods=false)
    static class PrivateDatabase {
        @org.springframework.context.annotation.Bean
        com.zaxxer.hikari.HikariDataSource authEmailDataSource() throws Exception {
            try (var c=java.sql.DriverManager.getConnection(POSTGRES.getJdbcUrl(),POSTGRES.getUsername(),POSTGRES.getPassword());
                 var statement=c.createStatement()) {
                var exists=statement.executeQuery("SELECT 1 FROM pg_database WHERE datname='"+DATABASE+"'");
                boolean present=exists.next(); exists.close();
                if (!present) statement.execute("CREATE DATABASE "+DATABASE);
            }
            var source=new com.zaxxer.hikari.HikariDataSource();
            source.setJdbcUrl(POSTGRES.getJdbcUrl().replace("/"+POSTGRES.getDatabaseName(),"/"+DATABASE));
            source.setUsername(POSTGRES.getUsername());source.setPassword(POSTGRES.getPassword());
            return source;
        }
    }
    private java.util.concurrent.ExecutorService registrationWorker;
    @Autowired void retainRegistrationWorker(AuthEmailService service) {
        registrationWorker=(java.util.concurrent.ExecutorService)org.springframework.test.util.ReflectionTestUtils.getField(service,"executor");
    }
    private void requireOwnedDatabase() {
        assertEquals(DATABASE,jdbc.queryForObject("SELECT current_database()",String.class));
    }
    @Autowired JdbcTemplate jdbc;
    @Autowired AuthEmailRepository state;
    @Autowired UserRepository users;
    @Autowired Validator validator;
    @Autowired PlatformTransactionManager manager;
    @Autowired AppConfig.PasswordResetActivation activation;
    @Autowired WebApplicationContext context;
    private MockMvc mvc;
    private final AtomicReference<Instant> time=new AtomicReference<>(Instant.parse("2026-12-07T12:00:00Z"));
    private final Map<String,String> delivered=new ConcurrentHashMap<>();
    private final List<String> accounts=new ArrayList<>();
    private Clock clock;
    private AuthEmailService email;
    private AuthService auth;
    private TransactionTemplate tx;
    private boolean failDelivery;
    private final java.util.concurrent.atomic.AtomicInteger registrationSubmissions=new java.util.concurrent.atomic.AtomicInteger();
    @BeforeEach void setup() {
        mvc=org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(context)
                .addFilters(new DelegatingFilterProxy("springSecurityFilterChain",context)).build();
        tx=new TransactionTemplate(manager);
        clock=new Clock() {
            public ZoneId getZone(){return ZoneOffset.UTC;}
            public Clock withZone(ZoneId zone){return this;}
            public Instant instant(){return time.get();}
        };
        email=new AuthEmailService(state,users,new AppConfig.AuthEmailSettings(true,OTP_KEY,90,2700,20,600),
                activation,message->{ registrationSubmissions.incrementAndGet(); if(failDelivery) throw new IllegalStateException("synthetic failure"); delivered.put(message.recipient(),message.code()); },
                validator,manager,new SimpleMeterRegistry(),clock,Runnable::run);
        auth=new AuthService(users,validator,email);
        requireOwnedDatabase();
        jdbc.update("DELETE FROM public.auth_email_budgets");
    }
    @AfterEach void cleanup() {
        RegistrationMailbox.settle(registrationWorker,Duration.ofSeconds(20),
                () -> ((org.springframework.context.ConfigurableApplicationContext)context).close());
        requireOwnedDatabase();
        cleanupSharedPostgresql(()->{
            for(String address:accounts) {
                jdbc.update("DELETE FROM public.registration_challenges WHERE email=?",address);
                jdbc.update("DELETE FROM public.password_reset_tokens WHERE user_id IN (SELECT id FROM users WHERE email=?)",address);
                jdbc.update("DELETE FROM public.refresh_tokens WHERE session_id IN (SELECT id FROM refresh_sessions WHERE user_id IN (SELECT id FROM users WHERE email=?))",address);
                jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id IN (SELECT id FROM users WHERE email=?)",address);
                jdbc.update("DELETE FROM public.users WHERE email=?",address);
                RegistrationMailbox.CODES.remove(address);
            }
            jdbc.update("DELETE FROM public.auth_email_limits");
            jdbc.update("DELETE FROM public.auth_email_budgets");
        });
    }
    private String address(){String value="otp-"+UUID.randomUUID()+"@example.test"; accounts.add(value); return value;}
    private String start(String address){return email.request(address,null).challenge();}
    private Object create(String address,String handle,String code){return auth.register(address,"synthetic-password-123","Synthetic Learner",handle,code);}
    private long count(String table){return jdbc.queryForObject("SELECT count(*) FROM public."+table,Long.class);}
    private void advance(long seconds){time.updateAndGet(now->now.plusSeconds(seconds));}
    @Test void registrationSettlementWaitsForBothWorkersAndQueuedDelivery() throws Exception {
        var pool=new ThreadPoolExecutor(2,2,0,TimeUnit.MILLISECONDS,new LinkedBlockingQueue<Runnable>());
        var coordinator=Executors.newSingleThreadExecutor();
        var first=new CountDownLatch(1);var second=new CountDownLatch(1);var started=new CountDownLatch(2);
        try {
            pool.submit(()->{started.countDown();first.await();return null;});
            pool.submit(()->{started.countDown();second.await();return null;});
            assertTrue(started.await(5,TimeUnit.SECONDS));
            var delivered=pool.submit(()->"delivered");
            var settling=coordinator.submit(()->RegistrationMailbox.settle(pool,Duration.ofSeconds(5),()->fail("Healthy pool quarantined")));
            first.countDown();assertEquals("delivered",delivered.get(5,TimeUnit.SECONDS));
            assertThrows(TimeoutException.class,()->settling.get(1,TimeUnit.SECONDS),"The other worker is still using its fixture");
            second.countDown();settling.get(5,TimeUnit.SECONDS);
            assertEquals("reusable",pool.submit(()->"reusable").get(5,TimeUnit.SECONDS));
        } finally {first.countDown();second.countDown();shutdownWorkers(pool);shutdownWorkers(coordinator);}
    }
    @Test void unprovedRegistrationSettlementQuarantinesAndRetiresAllWorkers() throws Exception {
        var pool=new ThreadPoolExecutor(2,2,0,TimeUnit.MILLISECONDS,new LinkedBlockingQueue<Runnable>());
        var started=new CountDownLatch(2);var gate=new CountDownLatch(1);
        var quarantined=new java.util.concurrent.atomic.AtomicBoolean();Throwable simulated=null;
        try {
            for(int n=0;n<2;n++)pool.submit(()->{started.countDown();gate.await();return null;});
            assertTrue(started.await(5,TimeUnit.SECONDS));
            simulated=assertThrows(IllegalStateException.class,()->RegistrationMailbox.settle(pool,Duration.ofSeconds(1),()->quarantined.set(true)));
            assertSame(simulated,isolationLoss());assertTrue(quarantined.get());assertTrue(pool.isTerminated());
        } finally {
            gate.countDown();shutdownWorkers(pool);
            if(simulated!=null)assertTrue(clearSimulatedIsolationLoss(simulated),"Never clear an unrelated isolation loss");
        }
    }
    @Test void createsOnlyAfterOwnershipProofAndConsumesEveryChallenge() {
        String a=address(), first=start(a), code=delivered.get(a), second=start(a);
        assertEquals(0,users.findByEmail(a).stream().count());
        assertNotEquals(first,second);
        create(a,first,code);
        assertTrue(users.findByEmail(a).isPresent());
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM public.registration_challenges WHERE email=?",Integer.class,a));
        assertThrows(BusinessRuleException.class,()->email.createVerified(a,first,code,()->"replay"));
    }
    @Test void wrongAttemptCountersCommitAndCannotBeResetByNewRequesters() {
        String a=address(), handle=start(a), correct=delivered.get(a);
        String wrong=correct.equals("000000")?"000001":"000000";
        for(int n=0;n<5;n++) assertThrows(BusinessRuleException.class,()->create(a,handle,wrong));
        assertEquals(5,jdbc.queryForObject("SELECT failures FROM public.registration_challenges WHERE email=?",Integer.class,a));
        assertThrows(BusinessRuleException.class,()->create(a,handle,correct));
        String other=start(a), otherCode=delivered.get(a);
        for(int n=0;n<5;n++) assertThrows(BusinessRuleException.class,()->create(a,other,otherCode.equals("000000")?"000001":"000000"));
        String third=start(a), thirdCode=delivered.get(a);
        assertThrows(BusinessRuleException.class,()->create(a,third,thirdCode));
        assertFalse(users.findByEmail(a).isPresent());
    }
    @Test void quotaRejectionPreservesAnEarlierValidCodeAndRecoveryReserve() {
        String a=address(), handle=start(a), code=delivered.get(a);
        jdbc.update("UPDATE public.auth_email_budgets SET registration=70,recovery=0");
        advance(61); email.request(a,handle);
        assertEquals(code,delivered.get(a));
        assertEquals(Boolean.TRUE,tx.execute(status->email.reserveRecovery(address(),time.get())));
        create(a,handle,code);
    }
    @Test void aProofCannotAuthorizeAnotherEmailAndBothOwnersCanStillFinish() {
        String a=address(),b=address(),ha=start(a),ca=delivered.get(a),hb=start(b),cb=delivered.get(b);
        assertThrows(BusinessRuleException.class,()->create(b,ha,ca));
        assertThrows(BusinessRuleException.class,()->create(a,hb,cb));
        assertTrue(users.findByEmail(a).isEmpty());assertTrue(users.findByEmail(b).isEmpty());
        create(a,ha,ca);create(b,hb,cb);
        assertTrue(users.findByEmail(a).isPresent());assertTrue(users.findByEmail(b).isPresent());
    }
    @Test void resendPreservesCommittedWrongGuesses() {
        String a=address(),handle=start(a),code=delivered.get(a);
        String wrong=code.equals("000000")?"000001":"000000";
        for(int n=0;n<3;n++) assertThrows(BusinessRuleException.class,()->create(a,handle,wrong));
        advance(61);email.request(a,handle);
        String latest=delivered.get(a),nextWrong=latest.equals("000000")?"000001":"000000";
        assertEquals(3,jdbc.queryForObject("SELECT failures FROM registration_challenges WHERE email=?",Integer.class,a));
        assertEquals(2,jdbc.queryForObject("SELECT sends FROM registration_challenges WHERE email=?",Integer.class,a));
        for(int n=0;n<2;n++) assertThrows(BusinessRuleException.class,()->create(a,handle,nextWrong));
        assertThrows(BusinessRuleException.class,()->create(a,handle,latest));
        assertTrue(users.findByEmail(a).isEmpty());
    }
    @Test void concurrentWrongGuessesCommitExactlyTheChallengeLimit() throws Exception {
        String a=address(),handle=start(a),code=delivered.get(a),wrong=code.equals("000000")?"000001":"000000";
        ExecutorService workers=Executors.newFixedThreadPool(8);
        CountDownLatch gate=new CountDownLatch(1);
        try {
            var pending=new ArrayList<Future<?>>();
            for(int n=0;n<20;n++) pending.add(workers.submit(()->{
                gate.await();assertThrows(BusinessRuleException.class,()->create(a,handle,wrong));return null;
            }));
            gate.countDown();for(Future<?> task:pending) task.get(15,TimeUnit.SECONDS);
            assertEquals(5,jdbc.queryForObject("SELECT failures FROM registration_challenges WHERE email=?",Integer.class,a));
            assertThrows(BusinessRuleException.class,()->create(a,handle,code));
            assertTrue(users.findByEmail(a).isEmpty());
        } finally {workers.shutdownNow();assertTrue(workers.awaitTermination(15,TimeUnit.SECONDS));}
    }
    @Test void monthlyAdmissionSurvivesDayRolloverAndExpiresOnlyOutsideItsWindow() {
        var day=LocalDate.ofInstant(time.get(),ZoneOffset.UTC);
        jdbc.update("INSERT INTO auth_email_budgets VALUES (?,600,2100)",day.minusDays(31));
        start(address());assertTrue(delivered.isEmpty());
        assertEquals(Boolean.FALSE,tx.execute(status->email.reserveRecovery(address(),time.get())));
        advance(86400);
        String a=address(),handle=start(a);create(a,handle,delivered.get(a));
        assertEquals(Boolean.TRUE,tx.execute(status->email.reserveRecovery(address(),time.get())));
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans={false,true})
    void deniedRecoveryIssuancePreservesThePreviouslyDeliveredToken(boolean rollingRefusal) {
        String a=address(), handle=start(a);
        create(a,handle,delivered.get(a));
        var messages=new ArrayList<com.codemastery.modules.auth.application.service.PasswordResetService.ResetEmailMessage>();
        var resets=new com.codemastery.modules.auth.application.service.PasswordResetService(users,manager,activation,
                messages::add,validator,clock,Runnable::run,new SimpleMeterRegistry());
        org.springframework.test.util.ReflectionTestUtils.setField(resets,"emailAdmission",email);
        resets.requestReset(a);
        assertEquals(1,messages.size());
        byte[] before=jdbc.queryForObject("SELECT token_digest FROM password_reset_tokens WHERE user_id=(SELECT id FROM users WHERE email=?)",byte[].class,a);
        long allowance = jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class);
        if (rollingRefusal) jdbc.update("INSERT INTO auth_email_budgets VALUES (?,2700,0)",LocalDate.ofInstant(time.get(),ZoneOffset.UTC).minusDays(1));
        else jdbc.update("UPDATE auth_email_budgets SET recovery=90,registration=0");
        advance(61);resets.requestReset(a);
        assertEquals(allowance,jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class));
        assertEquals(1,messages.size(),"Quota denial must not submit another message");
        assertArrayEquals(before,jdbc.queryForObject("SELECT token_digest FROM password_reset_tokens WHERE user_id=(SELECT id FROM users WHERE email=?)",byte[].class,a));
        String link=messages.getFirst().resetLink(),token=link.substring(link.indexOf("#token=")+7);
        resets.resetPassword(token,"replacement-synthetic-password-123");
        assertTrue(users.findResetTokenByDigest(before).isEmpty());
        assertTrue(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().matches(
                "replacement-synthetic-password-123",users.findByEmail(a).orElseThrow().passwordHash()));
    }
    @Test void hourlyRefusalPreservesTheNextHoursDailySendAllowance() {
        String a=address(),handle=start(a);advance(61);email.request(a,handle);advance(61);email.request(a,handle);
        assertEquals(3, registrationSubmissions.get());
        long allowance=jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class);
        String code=delivered.get(a);
        start(a);start(a);
        assertEquals(3, registrationSubmissions.get(), "Hourly refusal must not call delivery");
        assertEquals(allowance,jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class));
        assertEquals(1,count("registration_challenges"));
        assertEquals(code,delivered.get(a));
        assertEquals(3,jdbc.queryForObject("SELECT registration FROM auth_email_budgets",Integer.class));
        advance(3601);String next=start(a);
        assertEquals(4, registrationSubmissions.get(), "The next hour must still have daily allowance");
        assertNotEquals(handle,next);
        create(a,next,delivered.get(a));
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"90,0,0,0", "0,70,0,0", "0,0,2700,0", "0,0,0,2100"})
    void registrationQuotaRefusalAtomicallyPreservesAllowanceAndProof(int todayRecovery,int todayRegistration,int priorRecovery,int priorRegistration) {
        String a=address(),handle=start(a),code=delivered.get(a);
        byte[] digest=jdbc.queryForObject("SELECT code_digest FROM registration_challenges WHERE email=?",byte[].class,a);
        long allowance=jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class);
        var day=LocalDate.ofInstant(time.get(),ZoneOffset.UTC);
        jdbc.update("UPDATE auth_email_budgets SET recovery=?,registration=? WHERE day=?",todayRecovery,todayRegistration,day);
        jdbc.update("INSERT INTO auth_email_budgets VALUES (?,?,?)",day.minusDays(1),priorRecovery,priorRegistration);
        advance(61);email.request(a,handle);
        assertEquals(1,registrationSubmissions.get(),"Refusal must not invoke delivery");
        assertEquals(allowance,jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class));
        assertEquals(todayRecovery+priorRecovery,jdbc.queryForObject("SELECT sum(recovery) FROM auth_email_budgets",Integer.class));
        assertEquals(todayRegistration+priorRegistration,jdbc.queryForObject("SELECT sum(registration) FROM auth_email_budgets",Integer.class));
        assertArrayEquals(digest,jdbc.queryForObject("SELECT code_digest FROM registration_challenges WHERE email=?",byte[].class,a));
        assertEquals(1,jdbc.queryForObject("SELECT sends FROM registration_challenges WHERE email=?",Integer.class,a));
        create(a,handle,code);
    }
    @Test void fullQuotaAlsoPreventsRecoveryReservation() {
        jdbc.update("INSERT INTO public.auth_email_budgets VALUES ('2026-12-07',90,0)");
        assertEquals(Boolean.FALSE,tx.execute(status->email.reserveRecovery(address(),time.get())));
    }
    @Test void smtpUnknownOutcomeRetainsReservationAndRequiresDeliberateResend() {
        failDelivery=true; String a=address(),handle=start(a);
        assertEquals(1,count("registration_challenges"));
        assertEquals(1,jdbc.queryForObject("SELECT registration FROM public.auth_email_budgets",Integer.class));
        failDelivery=false; advance(61); email.request(a,handle);
        create(a,handle,delivered.get(a));
        assertEquals(2,jdbc.queryForObject("SELECT registration FROM public.auth_email_budgets",Integer.class));
    }
    @Test void codeExpiryAndAbsoluteDeadlineAreBothEnforced() {
        String a=address(),handle=start(a),old=delivered.get(a);
        advance(600); assertThrows(BusinessRuleException.class,()->create(a,handle,old));
        email.request(a,handle); advance(601); email.request(a,handle);
        String latest=delivered.get(a); advance(599);
        assertThrows(BusinessRuleException.class,()->create(a,handle,latest));
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans={false,true})
    void failureOfAccountCreationRollsBackProofConsumption(boolean afterConsumption) {
        String a=address(),handle=start(a),code=delivered.get(a);
        var proof=jdbc.queryForMap("SELECT * FROM registration_challenges WHERE email=?",a);
        long allowance=jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class);
        assertThrows(IllegalStateException.class,()->email.createVerified(a,handle,code,()->{
            var created=users.save(new com.codemastery.modules.auth.domain.model.User(UUID.randomUUID(),a,
                    (String)org.springframework.test.util.ReflectionTestUtils.getField(AuthService.class,"DUMMY_HASH"),
                    "Rollback fixture",com.codemastery.modules.auth.domain.model.Role.LEARNER,
                    com.codemastery.modules.auth.domain.model.AccountStatus.ACTIVE));
            assertTrue(users.findByEmail(a).isPresent(),"The failure must follow a real account write");
            if(afterConsumption) {
                org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                        new org.springframework.transaction.support.TransactionSynchronization() {
                            @Override public void beforeCommit(boolean readOnly) {
                                assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM registration_challenges WHERE email=?",Integer.class,a),
                                        "The commit failure must follow proof consumption");
                                throw new IllegalStateException("synthetic commit failure");
                            }
                        });
                return created;
            }
            throw new IllegalStateException("synthetic rollback");
        }));
        assertTrue(users.findByEmail(a).isEmpty(),"The failed creation must leave no partial account");
        assertEquals(allowance,jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Long.class),
                "Account-creation failure must roll back verification admission");
        var retained=jdbc.queryForMap("SELECT * FROM registration_challenges WHERE email=?",a);
        assertArrayEquals((byte[])proof.get("code_digest"),(byte[])retained.get("code_digest"));
        assertEquals(proof.get("failures"),retained.get("failures"));
        create(a,handle,code); assertTrue(users.findByEmail(a).isPresent());
    }
    @Test void concurrentProofConsumptionCreatesExactlyOneAccount() throws Exception {
        String a=address(),handle=start(a),code=delivered.get(a);
        ExecutorService workers=Executors.newFixedThreadPool(2);
        CountDownLatch start=new CountDownLatch(1);
        Callable<Boolean> call=()->{start.await();try {create(a,handle,code);return true;}catch(BusinessRuleException conflict){return false;}};
        try {
            Future<Boolean> one=workers.submit(call),two=workers.submit(call);start.countDown();
            assertNotEquals(one.get(15,TimeUnit.SECONDS),two.get(15,TimeUnit.SECONDS));
            assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM public.users WHERE email=?",Integer.class,a));
        } finally {workers.shutdownNow();assertTrue(workers.awaitTermination(15,TimeUnit.SECONDS));}
    }
    @Test void disabledRegistrationHasNoUnverifiedFallback() {
        AuthEmailService disabled=new AuthEmailService(state,users,new AppConfig.AuthEmailSettings(false,null,90,2700,20,600),
                activation,message->{throw new AssertionError("must not send");},validator,manager,new SimpleMeterRegistry(),Clock.systemUTC(),Runnable::run);
        assertEquals(503,assertThrows(BusinessRuleException.class,()->disabled.request(address(),null)).getStatus().value());
        assertEquals(503,assertThrows(BusinessRuleException.class,()->disabled.createVerified(address(),"A".repeat(43),"123456",()->"bypass")).getStatus().value());
    }
    @Test void databaseStoresNeitherPlaintextOtpNorPlaintextHandle() throws Exception {
        String a=address(),handle=start(a),code=delivered.get(a);
        var row=jdbc.queryForMap("SELECT * FROM public.registration_challenges WHERE email=?",a);
        assertEquals(32,((byte[])row.get("handle_digest")).length);
        assertEquals(32,((byte[])row.get("code_digest")).length);
        var utf8 = java.nio.charset.StandardCharsets.UTF_8;
        var sha = java.security.MessageDigest.getInstance("SHA-256");
        var mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(HexFormat.of().parseHex(OTP_KEY), "HmacSHA256"));
        byte[] payload = ("registration\0" + handle + "\0" + a + "\0" + code).getBytes(utf8);
        assertTrue(java.security.MessageDigest.isEqual(sha.digest(handle.getBytes(utf8)), (byte[])row.get("handle_digest")));
        assertTrue(java.security.MessageDigest.isEqual(mac.doFinal(payload), (byte[])row.get("code_digest")));
    }
    @Test void productionApiRequiresProofAndCreatesOnlyThroughTheGeneratedMailboxCode() throws Exception {
        String a=address();
        var json=JsonMapper.builder().build();
        var body=new HashMap<String,String>(Map.of("email",a,"password","synthetic-password-123","displayName","API Learner"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        var requested=mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/registration-email-requests")
                .header("Authorization","Bearer unrelated-invalid").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email",a))))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isAccepted())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control","no-store"))
                .andReturn();
        body.put("challenge",json.readTree(requested.getResponse().getContentAsString()).get("challenge").asString());
        String correct=RegistrationMailbox.await(a);
        body.put("code",correct.equals("000000")?"000001":"000000");
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        assertEquals(1,jdbc.queryForObject("SELECT failures FROM registration_challenges WHERE email=?",Integer.class,a));
        assertTrue(users.findByEmail(a).isEmpty());
        body.put("code",correct);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().doesNotExist("Set-Cookie"));
    }
    @Test void closedEmailApiRejectsDuplicateUnknownAndTypedInvalidBodies() throws Exception {
        for(String body:List.of("{\"email\":\"one@example.test\",\"email\":\"two@example.test\"}",
                "{\"email\":42}","{\"email\":\"one@example.test\",\"role\":\"admin\"}","{}",
                "{\"email\":\"one@example.test\"} {\"email\":\"two@example.test\"}")) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/registration-email-requests")
                    .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control","no-store"));
        }
    }
    @Test void invalidProofDoesNotRevealWhetherAnAccountExists() throws Exception {
        String existing=address(),handle=start(existing),code=delivered.get(existing);
        create(existing,handle,code);
        String response=null;
        for(String a:List.of(existing,address())) {
            var body=JsonMapper.builder().build().writeValueAsString(Map.of("email",a,"password","synthetic-password-123",
                    "displayName","API Learner","challenge","A".repeat(43),"code","123456"));
            var result=mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/register")
                    .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest()).andReturn();
            if(response==null) response=result.getResponse().getContentAsString();
            else assertEquals(response,result.getResponse().getContentAsString());
        }
    }
    /** Bounded diagnostic, never a timing threshold: only synthetic data in this class's private database. */
    @Test void samplesInvalidProofWorkWithoutSendingProviderEmail() {
        String pending=address(), handle=start(pending), correct=delivered.get(pending);
        String existing=address(), missing=address(), unknown="A".repeat(43);
        jdbc.update("INSERT INTO users VALUES (?,?,?,?,?,?)",UUID.randomUUID(),existing,
                org.springframework.test.util.ReflectionTestUtils.getField(AuthService.class,"DUMMY_HASH"),
                "Timing fixture","learner","active");
        String wrong=correct.equals("000000")?"000001":"000000";
        var samples=new TreeMap<String,List<Long>>();
        var cases=List.of("pending-wrong", "existing-unknown", "missing-unknown");
        for(int n=0;n<48;n++) {
            // Fixture setup is outside the timed operation; keep every sample below the same abuse limits.
            for(int offset=0;offset<cases.size();offset++) {
                String kind=cases.get((n+offset)%cases.size());
                jdbc.update("DELETE FROM auth_email_limits");
                jdbc.update("UPDATE registration_challenges SET failures=0 WHERE email=?",pending);
                String address=kind.equals("pending-wrong")?pending:kind.equals("existing-unknown")?existing:missing;
                long before=System.nanoTime();
                var refusal=assertThrows(BusinessRuleException.class,()->email.createVerified(address,
                        kind.equals("pending-wrong")?handle:unknown,wrong,()->{fail("Invalid proof reached account creation");return null;}));
                long elapsed=System.nanoTime()-before;
                assertEquals("Verification code is invalid or expired. Request a new code if needed.",refusal.getPublicDetail());
                if(n>=8) samples.computeIfAbsent(kind,key->new ArrayList<>()).add(elapsed);
            }
        }
        samples.forEach((kind,values)->{
            values.sort(Long::compare);
            System.out.printf(Locale.ROOT,"AUTH_PROOF_SAMPLE %s n=%d p10=%.3f median=%.3f p90=%.3f ms%n",kind,
                    values.size(),values.get(4)/1e6,values.get(20)/1e6,values.get(35)/1e6);
        });
        assertEquals(1,registrationSubmissions.get(),"Only the initial synthetic mailbox fixture is submitted");
        assertTrue(users.findByEmail(pending).isEmpty());
    }
    @Test void ineligibleProofsDoNotAllocateCountersOrSpendAnotherEmailAllowance() {
        String a=address(),handle=start(a),code=delivered.get(a),foreign=address();
        long counters=count("auth_email_limits");
        for(String owner:List.of(a,foreign)) {
            assertThrows(BusinessRuleException.class,()->email.createVerified(owner,"A".repeat(43),code,()->{fail();return null;}));
        }
        assertThrows(BusinessRuleException.class,()->email.createVerified(foreign,handle,code,()->{fail();return null;}));
        assertEquals(counters,count("auth_email_limits"));
        assertEquals(0,jdbc.queryForObject("SELECT failures FROM registration_challenges WHERE email=?",Integer.class,a));
        advance(600);
        assertThrows(BusinessRuleException.class,()->email.createVerified(a,handle,code,()->{fail();return null;}));
        assertEquals(counters,count("auth_email_limits"));
        assertEquals(0,jdbc.queryForObject("SELECT failures FROM registration_challenges WHERE email=?",Integer.class,a));
    }
    @Test void publicAcknowledgementsAndCredentialFailuresStayAccountIndependent() throws Exception {
        String existing=address(),missing=address();
        jdbc.update("INSERT INTO users VALUES (?,?,?,?,?,?)",UUID.randomUUID(),existing,
                org.springframework.test.util.ReflectionTestUtils.getField(AuthService.class,"DUMMY_HASH"),"Synthetic existing","learner","active");
        var json=JsonMapper.builder().build();
        for(String path:List.of("registration-email-requests","registration-email-resends","login")) {
            String expected=null;
            for(String a:List.of(existing,missing)) {
                var body=new HashMap<String,String>();body.put("email",a);
                if(path.endsWith("resends")) body.put("challenge","A".repeat(43));
                if(path.equals("login")) body.put("password","synthetic-wrong-password");
                var response=mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/"+path)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().is(path.equals("login")?401:202))
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control","no-store"))
                        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().doesNotExist("Set-Cookie")).andReturn();
                var value=json.readTree(response.getResponse().getContentAsString());
                if(path.endsWith("requests")) {
                    assertTrue(value.get("challenge").asString().matches("[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]"));
                    ((tools.jackson.databind.node.ObjectNode)value).remove("challenge");
                }
                if(expected==null)expected=value.toString();else assertEquals(expected,value.toString());
            }
        }
        var queued=new ArrayList<Runnable>();
        var registration=anotherInstance(OTP_KEY,queued::add);
        var recovery=new com.codemastery.modules.auth.application.service.PasswordResetService(users,manager,activation,
                message->{fail("Queued recovery must not contact a provider");},validator,clock,queued::add,new SimpleMeterRegistry());
        var timings=new TreeMap<String,List<Long>>();
        for(int n=0;n<20;n++) for(String a:n%2==0?List.of(existing,missing):List.of(missing,existing)) {
            String population=a.equals(existing)?"existing":"missing";
            for(String operation:List.of("request","resend","recovery")) {
                long before=System.nanoTime();
                if(operation.equals("recovery")) assertEquals("If an account matches, a password reset link will be sent.",recovery.requestReset(a).message());
                else assertEquals(AuthEmailService.ACK,registration.request(a,operation.equals("resend")?"A".repeat(43):null).message());
                if(n>=4)timings.computeIfAbsent(operation+"-"+population,key->new ArrayList<>()).add(System.nanoTime()-before);
            }
        }
        timings.forEach((kind,values)->{values.sort(Long::compare);System.out.printf(Locale.ROOT,
                "AUTH_ACK_SAMPLE %s n=%d median=%.3f ms%n",kind,values.size(),values.get(values.size()/2)/1e6);});
        assertEquals(120,queued.size(),"Both purposes defer account lookup and delivery to their bounded production queues");
    }
    @Test void anOuterTransactionCannotRollbackWrongAttemptAccounting() {
        String a=address(),handle=start(a),code=delivered.get(a);
        assertThrows(IllegalStateException.class,()->tx.executeWithoutResult(status->email.createVerified(a,handle,code,()->"unsupported caller")));
        create(a,handle,code); // Unsupported participation neither consumes nor bypasses proof.
    }
    private AuthEmailService anotherInstance(String key, java.util.concurrent.Executor executor) {
        return new AuthEmailService(state,users,new AppConfig.AuthEmailSettings(true,key,90,2700,20,600),activation,
                message->delivered.put(message.recipient(),message.code()),validator,manager,new SimpleMeterRegistry(),clock,executor);
    }
    @Test void rejectedAndStaleQueueWorkNeverReplacesAValidProof() {
        String a=address(),handle=start(a),code=delivered.get(a);
        var rejected=anotherInstance(OTP_KEY,task->{throw new RejectedExecutionException();});
        assertEquals(handle,rejected.request(a,handle).challenge());
        var queue=new ArrayList<Runnable>();var stale=anotherInstance(OTP_KEY,queue::add);
        String abandoned=address();stale.request(abandoned,null);advance(31);queue.getFirst().run();
        assertFalse(delivered.containsKey(abandoned));create(a,handle,code);
    }
    @Test void restartPreservesProofAndKeyRotationInvalidatesItWithoutResettingCounters() {
        String a=address(),handle=start(a),old=delivered.get(a);
        var restarted=anotherInstance(OTP_KEY,Runnable::run);
        String wrong=old.equals("000000")?"000001":"000000";
        assertThrows(BusinessRuleException.class,()->restarted.createVerified(a,handle,wrong,()->"denied"));
        var rotated=anotherInstance(randomKey(),Runnable::run);
        assertThrows(BusinessRuleException.class,()->rotated.createVerified(a,handle,old,()->"denied"));
        assertEquals(2,jdbc.queryForObject("SELECT failures FROM registration_challenges WHERE email=?",Integer.class,a));
        advance(61);rotated.request(a,handle);
        new AuthService(users,validator,rotated).register(a,"synthetic-password-123","Rotated",handle,delivered.get(a));
        assertTrue(users.findByEmail(a).isPresent());
    }
    @Nested
    @TestPropertySource(properties="AUTH_EMAIL_DAILY_LIMIT=invalid")
    class InvalidEmailBudget {
        @Test void existingLoginAndHealthContinueWhileNewRegistrationIsClosed() throws Exception {
            assertEquals(0,context.getBean(AppConfig.AuthEmailSettings.class).dailyLimit());
            String a=address();
            String password="synthetic-password-123";
            jdbc.update("INSERT INTO users VALUES (?,?,?,?,?,?)",UUID.randomUUID(),a,
                    new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder.BCryptVersion.$2B,14).encode(password),
                    "Existing Learner","learner","active");
            var json=JsonMapper.builder().build();
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/login")
                    .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("email",a,"password",password))))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/registration-email-requests")
                    .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("email",a))))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isServiceUnavailable());
        }
    }
    @Test void concurrentQuotaReservationsCannotSpendTheRecoveryReserve() throws Exception {
        var addresses=new ArrayList<String>();for(int n=0;n<80;n++) addresses.add(address());
        ExecutorService workers=Executors.newFixedThreadPool(8);
        try {
            List<Future<?>> pending=new ArrayList<>();
            for(String a:addresses) pending.add(workers.submit(()->email.request(a,null)));
            for(Future<?> task:pending) task.get(30,TimeUnit.SECONDS);
            assertEquals(70,delivered.size());
            assertEquals(70,jdbc.queryForObject("SELECT registration FROM public.auth_email_budgets",Integer.class));
            assertEquals(140,jdbc.queryForObject("SELECT sum(uses) FROM auth_email_limits",Integer.class));
            assertEquals(70,count("registration_challenges"));
            assertEquals(Boolean.TRUE,tx.execute(status->email.reserveRecovery(address(),time.get())));
        } finally {workers.shutdownNow();assertTrue(workers.awaitTermination(15,TimeUnit.SECONDS));}
    }
}
