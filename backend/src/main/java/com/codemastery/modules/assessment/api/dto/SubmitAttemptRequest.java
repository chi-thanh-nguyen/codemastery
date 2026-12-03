package com.codemastery.modules.assessment.api.dto;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.TokenStreamFactory;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Closed B3AnswersWrite: strict JSON/UTF-8, canonical UUID shape, no coercion or trailing content. */
public final class SubmitAttemptRequest {
    private static final JsonMapper JSON = JsonMapper.builder(JsonFactory.builder()
                    .disable(TokenStreamFactory.Feature.CHARSET_DETECTION).build())
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    private static final Pattern UUID_TEXT = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
    private SubmitAttemptRequest() {}

    public record AnswerEntryRequest(UUID questionId, List<Boolean> selectedOptions) {
        public AnswerEntryRequest { selectedOptions = List.copyOf(selectedOptions); }
    }
    public record AnswersWriteRequest(List<AnswerEntryRequest> answers) {
        public AnswersWriteRequest { answers = List.copyOf(answers); }
        public static Optional<AnswersWriteRequest> parse(byte[] bytes) {
            if (bytes == null) return Optional.empty();
            // Accept the single optional UTF-8 signature supported by the original byte parser.
            int start = bytes.length >= 3 && bytes[0] == (byte) 0xEF && bytes[1] == (byte) 0xBB
                    && bytes[2] == (byte) 0xBF ? 3 : 0;
            var input = new ByteArrayInputStream(bytes, start, bytes.length - start);
            try (var reader = new InputStreamReader(input, StandardCharsets.UTF_8.newDecoder())) {
                // Validate without retaining a whole decoded String, then apply the original byte-parser limits.
                reader.transferTo(Writer.nullWriter());
                JsonNode root = JSON.readTree(bytes, start, bytes.length - start);
                if (root == null || !root.isObject() || root.size() != 1 || !root.has("answers")
                        || !root.get("answers").isArray() || root.get("answers").isEmpty()) return Optional.empty();
                List<AnswerEntryRequest> answers = new ArrayList<>();
                Set<UUID> seen = new HashSet<>();
                for (JsonNode entry : root.get("answers")) {
                    if (!entry.isObject() || !Set.copyOf(entry.propertyNames()).equals(Set.of("questionId", "selectedOptions"))
                            || !entry.get("questionId").isString()
                            || !UUID_TEXT.matcher(entry.get("questionId").asString()).matches()
                            || !entry.get("selectedOptions").isArray()) return Optional.empty();
                    UUID id = UUID.fromString(entry.get("questionId").asString());
                    if (!seen.add(id)) return Optional.empty();
                    List<Boolean> mask = new ArrayList<>();
                    for (JsonNode value : entry.get("selectedOptions")) {
                        if (!value.isBoolean()) return Optional.empty();
                        mask.add(value.booleanValue());
                    }
                    answers.add(new AnswerEntryRequest(id, mask));
                }
                return Optional.of(new AnswersWriteRequest(answers));
            } catch (IOException | RuntimeException invalid) {
                return Optional.empty();
            }
        }
    }
}
