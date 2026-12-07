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
    /** Occupy every worker after earlier queued tasks; one marker cannot fence a two-worker pool. */
    public static void settle(ExecutorService worker, java.time.Duration budget, Runnable quarantine) {
        boolean interrupted=Thread.interrupted();
        if (IntegrationTestLifecycle.isolationLoss()!=null) {
            try { IntegrationTestLifecycle.releaseResources(quarantine,()->IntegrationTestLifecycle.shutdownWorkers(worker,budget)); }
            finally { if(interrupted) Thread.currentThread().interrupt(); }
            return;
        }
        CountDownLatch release=new CountDownLatch(1);
        try {
            if (!(worker instanceof ThreadPoolExecutor pool)) throw new IllegalStateException("Unrecognized registration worker");
            int count=pool.getCorePoolSize();
            if (count<1 || pool.getMaximumPoolSize()!=count) throw new IllegalStateException("Registration pool must have a fixed positive worker count");
            CountDownLatch arrived=new CountDownLatch(count);
            var markers=new java.util.ArrayList<Future<?>>();
            for(int n=0;n<count;n++) markers.add(pool.submit(()->{
                arrived.countDown();
                try { release.await(); } catch(InterruptedException cancelled) { Thread.currentThread().interrupt(); }
            }));
            long deadline=System.nanoTime()+budget.toNanos();
            while(arrived.getCount()!=0) {
                long remaining=deadline-System.nanoTime();
                if(remaining<=0) throw new TimeoutException("Registration workers did not settle");
                try { arrived.await(remaining,TimeUnit.NANOSECONDS); } catch(InterruptedException signal) { interrupted=true; }
            }
            release.countDown();
            for(var marker:markers) {
                boolean finished=false;
                while(!finished) try {
                    marker.get(Math.max(0,deadline-System.nanoTime()),TimeUnit.NANOSECONDS);finished=true;
                } catch(InterruptedException signal) { interrupted=true; }
            }
        } catch(Exception failure) {
            var loss=new IllegalStateException("Registration worker settlement unproved; context quarantined",failure);
            IntegrationTestLifecycle.recordIsolationLoss(loss);
            release.countDown();
            try { IntegrationTestLifecycle.releaseResources(quarantine,()->IntegrationTestLifecycle.shutdownWorkers(worker,budget)); }
            catch(RuntimeException|Error secondary) { loss.addSuppressed(secondary); }
            throw loss;
        } finally { release.countDown(); if(interrupted) Thread.currentThread().interrupt(); }
    }
}
