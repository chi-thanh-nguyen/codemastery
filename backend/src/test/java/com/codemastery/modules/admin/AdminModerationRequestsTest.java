package com.codemastery.modules.admin;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.admin.api.dto.AdminRequests.ModerationDecisionWrite;
import com.codemastery.modules.admin.api.dto.AdminRequests.ModerationReportSearch;
import org.junit.jupiter.api.Test;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** IN21 unit tests of the CT32.rest request parsing in {@code AdminRequests}: syntax only, no business rule. */
class AdminModerationRequestsTest {

    private static MultiValueMap<String, String> query(String... keyValues) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        for (int i = 0; i < keyValues.length; i += 2) {
            params.add(keyValues[i], keyValues[i + 1]);
        }
        return params;
    }

    @Test
    void anEmptyQueryLeavesEveryValueToTheServiceDefaults() {
        ModerationReportSearch search = ModerationReportSearch.parse(query());

        assertNull(search.status());
        assertNull(search.page());
        assertNull(search.size());
    }

    @Test
    void knownParametersAreParsed() {
        ModerationReportSearch search = ModerationReportSearch.parse(query("status", "resolved", "page", "2", "size", "50"));

        assertEquals("resolved", search.status());
        assertEquals(2, search.page());
        assertEquals(50, search.size());
    }

    @Test
    void unknownRepeatedBlankAndNonDigitValuesAreBadRequests() {
        assertThrows(BusinessRuleException.class, () -> ModerationReportSearch.parse(query("sort", "id")));
        assertThrows(BusinessRuleException.class, () -> {
            MultiValueMap<String, String> repeated = query("status", "open");
            repeated.add("status", "resolved");
            ModerationReportSearch.parse(repeated);
        });
        assertThrows(BusinessRuleException.class, () -> ModerationReportSearch.parse(query("status", " ")));
        assertThrows(BusinessRuleException.class, () -> ModerationReportSearch.parse(query("page", "-1")));
        assertThrows(BusinessRuleException.class, () -> ModerationReportSearch.parse(query("size", "1.5")));
        assertThrows(BusinessRuleException.class, () -> ModerationReportSearch.parse(query("page", "99999999999")));
    }

    @Test
    void theDecisionBodyIsExactlyOneStringProperty() {
        assertEquals("hide", ModerationDecisionWrite.parse("{\"decision\":\"hide\"}").requireKnown().decision());
        assertEquals("dismiss", ModerationDecisionWrite.parse(" {\n \"decision\" : \"dismiss\" } \n").requireKnown().decision());
    }

    @Test
    void anyOtherBodyShapeIsABadRequest() {
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse(null));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse(""));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("[]"));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{}"));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":1}"));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":null}"));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":\"hide\",\"extra\":1}"));
        assertThrows(BusinessRuleException.class,
                () -> ModerationDecisionWrite.parse("{\"decision\":\"hide\",\"decision\":\"dismiss\"}"));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":\"hi\\u0064e\"}"));
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":\"hide\""));
    }

    @Test
    void onlyHideAndDismissAreKnownDecisions() {
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":\"purge\"}").requireKnown());
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":\"Hide\"}").requireKnown());
        assertThrows(BusinessRuleException.class, () -> ModerationDecisionWrite.parse("{\"decision\":\"\"}").requireKnown());
    }
}
