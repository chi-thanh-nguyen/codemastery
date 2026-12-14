package com.codemastery.modules.admin;

import com.codemastery.modules.admin.domain.repository.AuditLogRepository.AuditLogFilter;
import com.codemastery.modules.admin.infrastructure.persistence.entity.AuditLogEntity;
import com.codemastery.modules.admin.infrastructure.persistence.mapper.AuditLogMapper;
import com.codemastery.modules.admin.infrastructure.persistence.repository.AuditLogJpaRepository;
import com.codemastery.modules.admin.infrastructure.persistence.repository.AuditLogRepositoryImpl;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** CT18/CT31 long-offset contract without constructing billions of audit fixtures. */
class AuditLogRepositoryTest {

    @ParameterizedTest
    @ValueSource(longs = {0L, 2147483699L, 2147483700L})
    void impossibleLargeOffsetPageCountsWithoutFetchingNativeData(long total) {
        var jpa = mock(AuditLogJpaRepository.class);
        var entityManager = mock(EntityManager.class);
        var repository = new AuditLogRepositoryImpl(jpa, new AuditLogMapper());
        ReflectionTestUtils.setField(repository, "entityManager", entityManager);
        var page = PageRequest.of(21474837, 100);
        when(jpa.count(any())).thenReturn(total);

        var result = repository.search(new AuditLogFilter(null, null, null, null, null, null), page);

        assertTrue(result.isEmpty());
        assertEquals(total, result.getTotalElements());
        assertEquals(page.getPageNumber(), result.getNumber());
        assertEquals(page.getPageSize(), result.getSize());
        verify(jpa).count(any());
        verifyNoInteractions(entityManager);
    }

    @Test
    void largeOffsetsReturnMatchingRowsInsteadOfFabricatingAnEmptyPage() {
        var jpa = mock(AuditLogJpaRepository.class);
        var entityManager = mock(EntityManager.class);
        var query = mock(Query.class);
        var repository = new AuditLogRepositoryImpl(jpa, new AuditLogMapper());
        ReflectionTestUtils.setField(repository, "entityManager", entityManager);
        var page = PageRequest.of(21474837, 100);
        long total = page.getOffset() + 2;
        UUID actor = UUID.randomUUID(), target = UUID.randomUUID();
        Instant from = Instant.parse("2026-12-03T01:00:00Z"), to = from.plusSeconds(60);
        var filter = new AuditLogFilter(actor, "user_locked", "user", target.toString(), from, to);
        var newest = new AuditLogEntity(UUID.randomUUID(), actor, "user_locked", "user", target.toString(), from.plusSeconds(2));
        var oldest = new AuditLogEntity(UUID.randomUUID(), actor, "user_locked", "user", target.toString(), from.plusSeconds(1));
        when(jpa.count(any())).thenReturn(total);
        when(entityManager.createNativeQuery(anyString(), eq(AuditLogEntity.class))).thenReturn(query);
        when(query.setParameter(anyString(), any())).thenReturn(query);
        when(query.getResultList()).thenReturn(List.of(newest, oldest));

        var result = repository.search(filter, page);

        assertEquals(List.of(newest.getId(), oldest.getId()), result.getContent().stream().map(row -> row.getId()).toList());
        assertEquals(total, result.getTotalElements());
        assertEquals(page.getOffset(), result.getPageable().getOffset());
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(entityManager).createNativeQuery(sql.capture(), eq(AuditLogEntity.class));
        assertTrue(sql.getValue().contains("ORDER BY occurred_at DESC, id DESC LIMIT :limit OFFSET :offset"));
        for (String predicate : List.of("actor_id = :actorId", "action = :action", "target_type = :targetType",
                "target_reference = :targetReference", "occurred_at >= :occurredFrom", "occurred_at < :occurredTo")) {
            assertTrue(sql.getValue().contains(predicate));
        }
        verify(query).setParameter("actorId", actor);
        verify(query).setParameter("action", "user_locked");
        verify(query).setParameter("targetType", "user");
        verify(query).setParameter("targetReference", target.toString());
        verify(query).setParameter("occurredFrom", from);
        verify(query).setParameter("occurredTo", to);
        verify(query).setParameter("limit", 100);
        verify(query).setParameter("offset", 2147483700L);
    }
}
