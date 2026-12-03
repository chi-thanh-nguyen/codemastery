package com.codemastery.modules.admin.infrastructure.persistence.repository;

import com.codemastery.modules.admin.domain.model.AuditLog;
import com.codemastery.modules.admin.domain.repository.AuditLogRepository;
import com.codemastery.modules.admin.infrastructure.persistence.entity.AuditLogEntity;
import com.codemastery.modules.admin.infrastructure.persistence.mapper.AuditLogMapper;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Repository
public class AuditLogRepositoryImpl implements AuditLogRepository {

    private final AuditLogJpaRepository jpaRepository;
    private final AuditLogMapper mapper;

    @PersistenceContext
    private EntityManager entityManager;

    public AuditLogRepositoryImpl(AuditLogJpaRepository jpaRepository, AuditLogMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    /**
     * Inserts one row and executes the INSERT now (CT31.consistency). The caller's pending persistence-
     * context changes are flushed first, because one Hibernate flush executes queued inserts before
     * queued updates and deletes; the audit INSERT therefore always follows the caller's own writes, and
     * a failure of either surfaces to the caller instead of at commit. Never updates.
     */
    @Override
    public AuditLog append(AuditLog auditLog) {
        Objects.requireNonNull(auditLog, "auditLog");
        entityManager.flush();
        entityManager.persist(mapper.toEntity(auditLog));
        entityManager.flush();
        return auditLog;
    }

    @Override
    public Page<AuditLog> search(AuditLogFilter filter, Pageable pageable) {
        Objects.requireNonNull(filter, "filter");
        Objects.requireNonNull(pageable, "pageable");
        // SQL owns the fixed order. Never let Spring Data apply caller sorting.
        Pageable pagination = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.desc("id")));
        Specification<AuditLogEntity> matching = matching(filter);
        if (pagination.getOffset() > Integer.MAX_VALUE) {
            long total = jpaRepository.count(matching);
            return new PageImpl<>(pagination.getOffset() >= total ? List.of() : readNativePage(filter, pagination),
                    pagination, total);
        }
        return jpaRepository.findAll(matching, pagination).map(mapper::toDomain);
    }

    /** JPA's integer first-result limit must not truncate a valid CT18 long-offset page. */
    private List<AuditLog> readNativePage(AuditLogFilter filter, Pageable pageable) {
        StringBuilder sql = new StringBuilder("SELECT * FROM public.audit_logs WHERE 1=1");
        java.util.Map<String, Object> parameters = new java.util.LinkedHashMap<>();
        condition(sql, parameters, "actor_id = :actorId", "actorId", filter.actorId());
        condition(sql, parameters, "action = :action", "action", filter.action());
        condition(sql, parameters, "target_type = :targetType", "targetType", filter.targetType());
        condition(sql, parameters, "target_reference = :targetReference", "targetReference", filter.targetReference());
        condition(sql, parameters, "occurred_at >= :occurredFrom", "occurredFrom", filter.occurredFrom());
        condition(sql, parameters, "occurred_at < :occurredTo", "occurredTo", filter.occurredTo());
        sql.append(" ORDER BY occurred_at DESC, id DESC LIMIT :limit OFFSET :offset");
        var query = entityManager.createNativeQuery(sql.toString(), AuditLogEntity.class);
        parameters.forEach(query::setParameter);
        query.setParameter("limit", pageable.getPageSize());
        query.setParameter("offset", pageable.getOffset());
        List<AuditLog> result = new ArrayList<>();
        for (Object row : query.getResultList()) result.add(mapper.toDomain((AuditLogEntity) row));
        return result;
    }

    private static void condition(StringBuilder sql, java.util.Map<String, Object> parameters,
                                  String predicate, String name, Object value) {
        if (value != null) {
            sql.append(" AND ").append(predicate);
            parameters.put(name, value);
        }
    }

    private static Specification<AuditLogEntity> matching(AuditLogFilter filter) {
        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (filter.actorId() != null) {
                predicates.add(builder.equal(root.get("actorId"), filter.actorId()));
            }
            if (filter.action() != null) {
                predicates.add(builder.equal(root.get("action"), filter.action()));
            }
            if (filter.targetType() != null) {
                predicates.add(builder.equal(root.get("targetType"), filter.targetType()));
            }
            if (filter.targetReference() != null) {
                predicates.add(builder.equal(root.get("targetReference"), filter.targetReference()));
            }
            if (filter.occurredFrom() != null) {
                predicates.add(builder.greaterThanOrEqualTo(root.<Instant>get("occurredAt"), filter.occurredFrom()));
            }
            if (filter.occurredTo() != null) {
                predicates.add(builder.lessThan(root.<Instant>get("occurredAt"), filter.occurredTo()));
            }
            return builder.and(predicates.toArray(new Predicate[0]));
        };
    }
}
