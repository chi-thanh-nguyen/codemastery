package com.codemastery.modules.assessment.infrastructure.persistence.repository;

import com.codemastery.modules.assessment.domain.repository.LearnerActivityRepository;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** CT16-UP-NEXT-RESOURCES: current membership and publication visibility apply to every branch. */
@Repository
public class LearnerActivityRepositoryImpl implements LearnerActivityRepository {
    private static final String DEADLINE = """
            SELECT x.id, c.id course_id, c.title course_title, x.id resource_id, NULL::uuid quiz_id, 'DEADLINE'::text kind, x.title, x.deadline_at occurred_at, NULL::numeric score_percentage, NULL::text body
            FROM public.assignments x
            JOIN public.courses c ON c.id=x.course_id
            JOIN public.enrollments e ON e.course_id=c.id AND e.user_id=:actor AND e.status IN ('active','completed')
            WHERE c.publication_status='published'
            AND (CAST(:course AS uuid) IS NULL OR c.id=:course)
            AND x.publication_status='published' AND (x.lesson_id IS NULL OR EXISTS (SELECT 1
            FROM public.lessons l
            JOIN public.chapters ch ON ch.id=l.chapter_id WHERE l.id=x.lesson_id AND ch.course_id=c.id AND l.publication_status='published'))
            AND x.deadline_at > CURRENT_TIMESTAMP
            AND NOT EXISTS (SELECT 1
            FROM public.submissions s WHERE s.assignment_id=x.id AND s.user_id=:actor)
            """;
    private static final String RESULT = """
            SELECT s.id, c.id course_id, c.title course_title, x.id resource_id, NULL::uuid quiz_id, 'ASSIGNMENT_RESULT'::text kind, x.title, s.graded_at occurred_at, s.grade_percentage score_percentage, s.feedback body
            FROM public.assignments x
            JOIN public.submissions s ON s.assignment_id=x.id AND s.user_id=:actor
            JOIN public.courses c ON c.id=x.course_id
            JOIN public.enrollments e ON e.course_id=c.id AND e.user_id=:actor AND e.status IN ('active','completed')
            WHERE c.publication_status='published'
            AND (CAST(:course AS uuid) IS NULL OR c.id=:course)
            AND x.publication_status='published' AND (x.lesson_id IS NULL OR EXISTS (SELECT 1
            FROM public.lessons l
            JOIN public.chapters ch ON ch.id=l.chapter_id WHERE l.id=x.lesson_id AND ch.course_id=c.id AND l.publication_status='published'))
            AND s.graded_at IS NOT NULL
            UNION ALL SELECT a.id, c.id course_id, c.title course_title, a.id resource_id, x.id quiz_id, 'QUIZ_RESULT'::text kind, x.title, a.submitted_at occurred_at, a.score_percentage, NULL::text body
            FROM public.quizzes x
            JOIN public.attempts a ON a.quiz_id=x.id AND a.user_id=:actor
            JOIN public.courses c ON c.id=x.course_id
            JOIN public.enrollments e ON e.course_id=c.id AND e.user_id=:actor AND e.status IN ('active','completed')
            WHERE c.publication_status='published'
            AND (CAST(:course AS uuid) IS NULL OR c.id=:course)
            AND x.publication_status='published'
            AND a.submitted_at IS NOT NULL
            AND NOT EXISTS (SELECT 1
            FROM public.attempts newer WHERE newer.quiz_id=x.id AND newer.user_id=:actor AND newer.submitted_at IS NOT NULL AND newer.attempt_number>a.attempt_number)
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public LearnerActivityRepositoryImpl(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Page<Row> deadlines(UUID learnerId, UUID courseId, Pageable page) {
        return read(DEADLINE, "occurred_at ASC, kind ASC, id ASC", learnerId, courseId, page);
    }

    @Override
    public Page<Row> results(UUID learnerId, UUID courseId, Pageable page) {
        return read(RESULT, "occurred_at DESC, kind ASC, id DESC", learnerId, courseId, page);
    }

    private Page<Row> read(String source, String order, UUID learnerId, UUID courseId, Pageable page) {
        var params = new MapSqlParameterSource()
                .addValue("actor", learnerId, Types.OTHER)
                .addValue("course", courseId, Types.OTHER)
                .addValue("size", page.getPageSize())
                .addValue("offset", page.getOffset());
        Long total = jdbc.queryForObject("SELECT count(*) FROM (" + source + ") activity", params, Long.class);
        List<Row> rows = jdbc.query("SELECT * FROM (" + source + ") activity ORDER BY " + order
                + " LIMIT :size OFFSET :offset", params, (rs, n) -> new Row(
                rs.getObject("id", UUID.class), rs.getObject("course_id", UUID.class),
                rs.getString("course_title"), rs.getObject("resource_id", UUID.class),
                rs.getObject("quiz_id", UUID.class), rs.getString("kind"), rs.getString("title"),
                rs.getObject("occurred_at", OffsetDateTime.class).toInstant(),
                rs.getBigDecimal("score_percentage"), rs.getString("body")));
        return new PageImpl<>(rows, page, total == null ? 0 : total);
    }
}
