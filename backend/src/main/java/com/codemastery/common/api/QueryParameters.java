package com.codemastery.common.api;

import com.codemastery.common.exception.BusinessRuleException;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.util.MultiValueMap;

/** Strict CT18 query parsing: known keys only, one value per key, no clamping or coercion. */
public final class QueryParameters {
    private static final Pattern UUID_TEXT = Pattern.compile("(?i)[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");

    private QueryParameters() {
    }

    /** Validated page request; absent values use the supplied defaults. */
    public record PageRequest(int page, int size) {
        public PageRequest {
            PageResponse.validateRequest(page, size);
        }
    }

    public static void allowOnly(MultiValueMap<String, String> params, String... keys) {
        if (!Set.of(keys).containsAll(params.keySet())) throw invalid();
    }

    public static PageRequest page(MultiValueMap<String, String> params, int defaultSize) {
        return new PageRequest(number(params, "page", PageResponse.DEFAULT_PAGE), number(params, "size", defaultSize));
    }

    public static UUID optionalUuid(MultiValueMap<String, String> params, String key) {
        String value = single(params, key);
        if (value == null) return null;
        if (!UUID_TEXT.matcher(value).matches()) throw invalid();
        return UUID.fromString(value);
    }

    private static int number(MultiValueMap<String, String> params, String key, int fallback) {
        String value = single(params, key);
        if (value == null) return fallback;
        if (!value.matches("[0-9]+")) throw invalid();
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException overflow) {
            throw invalid();
        }
    }

    private static String single(MultiValueMap<String, String> params, String key) {
        var values = params.get(key);
        if (values == null) return null;
        if (values.size() != 1 || values.getFirst() == null) throw invalid();
        return values.getFirst();
    }

    private static BusinessRuleException invalid() {
        return new BusinessRuleException("Invalid query");
    }
}
