/*
 * Presentation view models for the Instructor skill graph editor (S20). NOT API
 * contracts: CT05/CT40 graph and CT06 settings follow ADR005. Production settings
 * UI activation remains FE18; cycle rejection and readiness are decided by the backend.
 */
export interface EditableSkill { id: string; name: string; description: string; prerequisiteIds: string[]; questionCount: number }
/**
 * A skill as the graph canvas shows it. `questionCount` is present only when its source returns one (the
 * preview's sample data); CT05 `getOwnedSkillGraph` returns no question references, so production omits it
 * rather than showing an invented figure (DESIGN.md: no figure the named operations do not return).
 */
export type GraphSkill = Omit<EditableSkill, 'questionCount'> & { questionCount?: number };
export interface MappingLesson { id: string; title: string; chapterTitle: string; published: boolean; skillIds: string[] }
export interface ReadinessCheck { id: string; label: string; met: boolean; detail?: string }

/** AD08 wire contracts; integer bounds and rational normalization are server enforced. */
export interface AdaptiveSettingsRational { numerator: number; denominator: number }
export interface AdaptiveSettingsPolicy {
  weak: AdaptiveSettingsRational;
  mastered: AdaptiveSettingsRational;
  minimumQuestionsPerSkill: number;
}
export interface AdaptiveSettingsWrite { adaptiveEnabled: boolean; policy: AdaptiveSettingsPolicy }
/** ETag is HTTP metadata paired with GET, never a JSON field or a PUT response validator. */
export interface AdaptiveSettings { courseId: string; adaptiveEnabled: boolean; policy: AdaptiveSettingsPolicy | null }
