package com.codemastery.modules.adaptive.domain.model;

/**
 * Pure domain invariants for per-Course adaptive thresholds and bank coverage floor
 * (ADR005 §6.2). All rationals are normalized by GCD; no default values exist.
 */
public record MasteryThresholds(
        int weakNumerator,
        int weakDenominator,
        int masteredNumerator,
        int masteredDenominator,
        int minimumQuestionsPerSkill) {

    public MasteryThresholds {
        validateFraction(weakNumerator, weakDenominator, "weak");
        validateFraction(masteredNumerator, masteredDenominator, "mastered");
        if (minimumQuestionsPerSkill <= 0) {
            throw new IllegalArgumentException("minimumQuestionsPerSkill must be positive");
        }

        int weakGcd = gcd(weakNumerator, weakDenominator);
        weakNumerator /= weakGcd;
        weakDenominator /= weakGcd;

        int masteredGcd = gcd(masteredNumerator, masteredDenominator);
        masteredNumerator /= masteredGcd;
        masteredDenominator /= masteredGcd;

        long left = (long) weakNumerator * masteredDenominator;
        long right = (long) masteredNumerator * weakDenominator;
        if (left >= right) {
            throw new IllegalArgumentException("weak threshold must be lower than mastered threshold");
        }
    }

    public boolean hasSameThresholds(MasteryThresholds other) {
        if (other == null) {
            return false;
        }
        return weakNumerator == other.weakNumerator
                && weakDenominator == other.weakDenominator
                && masteredNumerator == other.masteredNumerator
                && masteredDenominator == other.masteredDenominator;
    }

    private static void validateFraction(int numerator, int denominator, String label) {
        if (numerator <= 0) {
            throw new IllegalArgumentException(label + " numerator must be positive");
        }
        if (denominator <= 0) {
            throw new IllegalArgumentException(label + " denominator must be positive");
        }
        if (numerator > denominator) {
            throw new IllegalArgumentException(label + " must not exceed one");
        }
    }

    private static int gcd(int a, int b) {
        int x = a;
        int y = b;
        while (y != 0) {
            int rem = x % y;
            x = y;
            y = rem;
        }
        return x;
    }
}