package com.codemastery.modules.interaction.infrastructure.persistence.repository;

import com.codemastery.modules.interaction.domain.model.Notification;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.repository.NotificationRepository;
import com.codemastery.modules.interaction.infrastructure.persistence.entity.NotificationEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.stereotype.Repository;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

/**
 * Adapter for {@link NotificationRepository} (IN07; CT11, ADR012 §§4, 19.2).
 *
 * <p>Creation is one fixed-size native {@code INSERT ... SELECT ... ON CONFLICT (id) DO NOTHING}
 * over nine bound PostgreSQL arrays, ordered by UUID in SQL. It joins the caller's transaction
 * ({@link Propagation#MANDATORY}); neither SQL length nor parameter count grows with fan-out.
 * Mark-read updates only {@code is_read}; no full-row update exists. Every read and write is
 * scoped by {@code user_id}, so a foreign row is indistinguishable from a missing one.
 */
@Repository
public class NotificationRepositoryImpl implements NotificationRepository {

    private final NotificationJpaRepository jpa;
    private final JdbcTemplate jdbc;
    private final jakarta.persistence.EntityManager entityManager;

    public NotificationRepositoryImpl(NotificationJpaRepository jpa, JdbcTemplate jdbc,
                                      jakarta.persistence.EntityManager entityManager) {
        this.jpa = Objects.requireNonNull(jpa);
        this.jdbc = Objects.requireNonNull(jdbc);
        this.entityManager = Objects.requireNonNull(entityManager);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public int insertNew(List<Notification> notifications) {
        Objects.requireNonNull(notifications, "notifications");
        if (notifications.isEmpty()) return 0;
        notifications.forEach(notification -> Objects.requireNonNull(notification, "notification"));
        // Preserve the former @Modifying(flushAutomatically=true) semantics before JDBC sees FKs.
        entityManager.flush();
        return jdbc.execute((ConnectionCallback<Integer>) connection -> {
            var arrays = new java.util.ArrayList<java.sql.Array>(9);
            try (var statement = connection.prepareStatement(
                    "INSERT INTO public.notifications (id, user_id, message, is_read, created_at, "
                            + "destination_kind, destination_course_id, destination_resource_id, destination_quiz_id, notification_type) "
                            + "SELECT id, user_id, message, false, created_at, destination_kind, destination_course_id, destination_resource_id, destination_quiz_id, notification_type FROM "
                            + "unnest(?::uuid[], ?::uuid[], ?::text[], ?::timestamptz[], ?::text[], ?::uuid[], ?::uuid[], ?::uuid[], ?::text[]) "
                            + "AS rows(id, user_id, message, created_at, destination_kind, destination_course_id, destination_resource_id, destination_quiz_id, notification_type) ORDER BY id "
                            + "ON CONFLICT (id) DO NOTHING")) {
                arrays.add(connection.createArrayOf("uuid", notifications.stream().map(Notification::getId).toArray()));
                arrays.add(connection.createArrayOf("uuid", notifications.stream().map(Notification::getUserId).toArray()));
                arrays.add(connection.createArrayOf("text", notifications.stream().map(Notification::getMessage).toArray()));
                arrays.add(connection.createArrayOf("timestamptz", notifications.stream()
                        .map(row -> row.getCreatedAt().atOffset(java.time.ZoneOffset.UTC)).toArray()));
                arrays.add(connection.createArrayOf("text", destinationColumn(notifications, d -> d.kind().name())));
                arrays.add(connection.createArrayOf("uuid", destinationColumn(notifications, NotificationDestination::courseId)));
                arrays.add(connection.createArrayOf("uuid", destinationColumn(notifications, NotificationDestination::resourceId)));
                arrays.add(connection.createArrayOf("uuid", destinationColumn(notifications, NotificationDestination::quizId)));
                arrays.add(connection.createArrayOf("text", notifications.stream()
                        .map(row -> row.getType() == null ? null : row.getType().name()).toArray()));
                for (int i = 0; i < arrays.size(); i++) statement.setArray(i + 1, arrays.get(i));
                return statement.executeUpdate();
            } finally {
                for (var array : arrays) array.free();
            }
        });
    }

    private static Object[] destinationColumn(List<Notification> rows, Function<NotificationDestination, Object> column) {
        return rows.stream().map(row -> row.getDestination() == null ? null : column.apply(row.getDestination())).toArray();
    }

    @Override
    public Page<Notification> findOwned(UUID userId, boolean unreadOnly, Pageable pageable) {
        Objects.requireNonNull(userId, "userId");
        Objects.requireNonNull(pageable, "pageable");
        // SQL owns the fixed ordering. The service keeps the results and count in one snapshot.
        Pageable unsorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
        List<Notification> rows = jpa.findOwned(userId, unreadOnly, unsorted.getPageSize(), unsorted.getOffset())
                .stream().map(NotificationRepositoryImpl::toDomain).toList();
        return PageableExecutionUtils.getPage(rows, unsorted,
                () -> unreadOnly ? jpa.countByUserIdAndReadFalse(userId) : jpa.countByUserId(userId));
    }

    @Override
    public Page<Notification> findActivity(UUID userId, Pageable pageable) {
        Objects.requireNonNull(userId, "userId");
        Objects.requireNonNull(pageable, "pageable");
        List<Notification> rows = jpa.findActivity(userId, pageable.getPageSize(), pageable.getOffset())
                .stream().map(NotificationRepositoryImpl::toDomain).toList();
        return PageableExecutionUtils.getPage(rows, pageable, () -> jpa.countActivity(userId));
    }

    @Override
    public long countUnread(UUID userId) {
        Objects.requireNonNull(userId, "userId");
        return jpa.countByUserIdAndReadFalse(userId);
    }

    @Override
    public Optional<Notification> markRead(UUID id, UUID userId) {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(userId, "userId");
        jpa.markRead(id, userId);
        // Re-read after the update: the row is returned whether it just changed or was already read.
        return jpa.findByIdAndUserId(id, userId).map(NotificationRepositoryImpl::toDomain);
    }

    @Override
    public int markAllRead(UUID userId) {
        Objects.requireNonNull(userId, "userId");
        return jpa.markAllRead(userId);
    }

    private static Notification toDomain(NotificationEntity entity) {
        return new Notification(entity.getId(), entity.getUserId(), entity.getMessage(),
                entity.isRead(), entity.getCreatedAt(), entity.getDestination(), entity.getType());
    }
}
