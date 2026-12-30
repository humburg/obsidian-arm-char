import type { Art, CharacteristicKey, LinkRef } from '../shared/types';

export type CreationStageId =
	| 'concept'
	| 'virtues-flaws'
	| 'characteristics'
	| 'early-childhood'
	| 'later-life'
	| 'apprenticeship'
	| 'post-gauntlet'
	| 'final-touches';

export const CREATION_STAGE_ORDER: readonly CreationStageId[] = [
	'concept',
	'virtues-flaws',
	'characteristics',
	'early-childhood',
	'later-life',
	'apprenticeship',
	'post-gauntlet',
	'final-touches',
];

export interface CreationBudgetOverrides {
	characteristicPoints?: number;
	virtueFlawLimit?: number;
	childhoodXp?: number;
	laterLifeRate?: number;
	apprenticeshipXp?: number;
	apprenticeshipSpellLevels?: number;
	postGauntletRate?: number;
}

export interface CreationAllocations {
	/** XP spent in Early Childhood (45 XP pool) keyed by Ability ref/name. */
	childhood: Record<string, number>;
	/** XP spent in main Later Life pool keyed by Ability ref/name. */
	laterLife: Record<string, number>;
	/** XP spent in Virtue-granted bonus pools (poolId -> ability ref -> XP). */
	virtuePools: Record<string, Record<string, number>>;
	/** XP spent on Abilities during Apprenticeship keyed by Ability ref/name. */
	apprenticeshipAbilities: Record<string, number>;
	/** XP spent on Hermetic Arts during Apprenticeship. */
	apprenticeshipArts: Partial<Record<Art, number>>;
	/** XP spent on Spell Mastery during Apprenticeship keyed by Spell ref. */
	apprenticeshipMastery: Record<string, number>;
	/** XP spent on Abilities during Post-Gauntlet keyed by Ability ref/name. */
	postGauntletAbilities: Record<string, number>;
	/** XP spent on Hermetic Arts during Post-Gauntlet. */
	postGauntletArts: Partial<Record<Art, number>>;
	/** Post-Gauntlet XP converted 1:1 into extra spell levels. */
	postGauntletSpellLevels: number;
	/** XP spent on Spell Mastery during Post-Gauntlet keyed by Spell ref. */
	postGauntletMastery: Record<string, number>;
}

export interface CreationAgingYearEntry {
	/** Biological age at which this Winter aging roll is made (e.g. 35, 36, ...). */
	age: number;
	/** Stress die result (0, 2-9, or exploding 1s = 2, 4, 6, ...; no botch). */
	dieRoll: number;
	/** Optional player-chosen characteristic(s) for 10-12 (1 choice) or 13 / 22+ Crisis (multiple points). */
	chosenCharacteristics?: CharacteristicKey[];
	/** Optional simple die roll (1-10) for Aging Crisis resolution. */
	crisisDieRoll?: number;
	/** Optional note for this year (e.g. illness survived). */
	notes?: string;
}

export interface CreationAgingConfig {
	/** Living conditions modifier subtracted from aging rolls (e.g. 0, 1, 2). */
	livingConditionsModifier: number;
	/** Optional extra modifier (positive reduces aging total, negative increases it). */
	otherModifier: number;
	/** Age at which the character's Longevity Ritual took effect (undefined if none). */
	longevityRitualStartAge?: number;
	/** Longevity Ritual aging roll bonus (positive number subtracted from aging roll, e.g. 6 for -6). */
	longevityRitualBonus: number;
	/** Automatically grant 1 Warping Point per year the Longevity Ritual is active. */
	autoLongevityWarping: boolean;
	/** Additional pre-game Warping XP (e.g. from living in a strong Aura or Twilight). */
	extraWarpingXp: number;
	/** Per-year recorded aging rolls from agingStartAge through character.age. */
	years: CreationAgingYearEntry[];
}

export interface CharacterCreationState {
	status: 'in_progress' | 'completed';
	currentStage: CreationStageId;
	/** Age when a Magus began Apprenticeship (default 10 -> 5 yrs Later Life). */
	apprenticeshipStartAge: number;
	/** Duration of Apprenticeship in years (default 15). */
	apprenticeshipYears: number;
	/** Ref for the character's Native Language (granted 75 XP / Score 5 free). */
	nativeLanguageRef?: LinkRef;
	/** Specialty for Native Language (e.g. local dialect or prose). */
	nativeLanguageSpecialty?: string;
	/** Selected option ID when House grants a choice of free virtue (e.g. Bonisagus, Flambeau). */
	houseFreeVirtueChoice?: string;
	/** Pre-aging created base characteristic scores (so 7-pt budget remains stable after pre-game aging). */
	baseCharacteristics: Record<CharacteristicKey, number>;
	/** Indices in `state.virtues` marked as free (House package, The Gift, Hermetic Magus). */
	freeVirtueIndices: number[];
	/** Indices in `state.flaws` marked as free (e.g. Ex Miscellanea free Major non-Hermetic Flaw). */
	freeFlawIndices: number[];
	/** Whether user manually overrode Size in Final Touches (skipping auto Virtue sync). */
	manualSizeOverride?: boolean;
	/** Whether user manually overrode Confidence in Final Touches (skipping auto Virtue sync). */
	manualConfidenceOverride?: boolean;
	/** Stage-by-stage XP allocations. */
	allocations: CreationAllocations;
	/** Pre-game aging configuration and year-by-year rolls. */
	aging: CreationAgingConfig;
	/** Optional troupe house-rule overrides. */
	budgetOverrides?: CreationBudgetOverrides;
}

export type CreationIssueSeverity = 'error' | 'warning';

export interface CreationValidationIssue {
	stage: CreationStageId;
	code: string;
	severity: CreationIssueSeverity;
	message: string;
}

export type AbilityCategoryKey =
	| 'General'
	| 'Academic'
	| 'Martial'
	| 'Arcane'
	| 'Supernatural';

export interface VirtueBonusPoolSpec {
	id: string;
	label: string;
	sourceName: string;
	budget: number;
	allowedCategories: readonly AbilityCategoryKey[];
	allowedAbilityNames?: readonly string[];
}

export interface VirtueEffectCallout {
	sourceName: string;
	kind: 'virtue' | 'flaw';
	summary: string;
}

export interface GrantedAbilitySpec {
	/** Canonical wikilink ref (resolved against vault when indexed). */
	ref: LinkRef;
	/** Display name of the granted ability. */
	displayName: string;
	/** Normalized lookup key (vault path lowercase or normalized display name). */
	key: string;
	/** Free XP granted (5 XP = Score 1). */
	xp: number;
	/** Name of the Virtue or Flaw granting this ability. */
	sourceName: string;
}

export interface CreationVirtueEffects {
	characteristicPointModifier: number;
	laterLifeXpRate: number;
	laterLifeRateSource?: string;
	bonusXpPools: VirtueBonusPoolSpec[];
	/** Ability categories unlocked before Apprenticeship (used in Stage 5 Later Life). */
	unlockedCategories: Set<AbilityCategoryKey>;
	/** Ability categories unlocked during Apprenticeship and Post-Gauntlet (adds Academic & Arcane for Magi). */
	apprenticeshipUnlockedCategories: Set<AbilityCategoryKey>;
	/** Specific abilities unlocked by Virtues/Flaws (resolved vault paths and normalized names). */
	unlockedAbilityKeys: Set<string>;
	/** Human-readable display names of specifically unlocked abilities. */
	unlockedAbilityNames: string[];
	/** Specific abilities automatically granted at Score 1 (5 XP free) by Virtues/Flaws. */
	grantedAbilities: GrantedAbilitySpec[];
	apprenticeshipXpModifier: number;
	apprenticeshipSpellLevelsModifier: number;
	flawlessMagic: boolean;
	sizeModifier: number;
	confidenceScoreDefault: number;
	confidencePointsDefault: number;
	agingStartAge: number;
	agingRollBonus: number;
	unaging: boolean;
	callouts: VirtueEffectCallout[];
}

export interface AgingOutcomeSpec {
	kind: 'no_apparent_aging' | 'no_effect' | 'choice_point' | 'fixed_points' | 'crisis';
	label: string;
	apparentAgeDelta: number;
	fixedTargets: readonly CharacteristicKey[];
	choiceCount: number;
	isCrisis: boolean;
}

export interface ResolvedAgingYear {
	age: number;
	entry: CreationAgingYearEntry | null;
	ageModifier: number;
	livingConditionsModifier: number;
	longevityActive: boolean;
	longevityModifier: number;
	virtueBonus: number;
	otherModifier: number;
	totalModifier: number;
	agingTotal: number | null;
	outcome: AgingOutcomeSpec | null;
	pointsGained: number;
	requiredChoiceCount: number;
	chosenCharacteristics: CharacteristicKey[];
	characteristicDrops: CharacteristicKey[];
	decrepitudeXpAfter: number;
	decrepitudeScoreAfter: number;
	crisisTotal: number | null;
	crisisOutcomeLabel: string | null;
	needsChoice: boolean;
	needsCrisisRoll: boolean;
}

export interface PreGameAgingSummary {
	agingStartAge: number;
	requiredYears: number[];
	years: ResolvedAgingYear[];
	unrolledCount: number;
	unresolvedChoiceCount: number;
	unresolvedCrisisCount: number;
	finalCharacteristics: Record<
		CharacteristicKey,
		{ score: number; agingPoints: number; totalReduction: number }
	>;
	finalApparentAge: number;
	finalDecrepitudeXp: number;
	finalDecrepitudeScore: number;
	longevityWarpingXp: number;
	totalWarpingXp: number;
	longevityActiveAtStart: boolean;
	longevityRitualModifier: number | undefined;
}

export type StageStatusKind = 'pending' | 'remaining' | 'complete' | 'warning';

export interface StageStatusSummary {
	id: CreationStageId;
	label: string;
	shortLabel: string;
	status: StageStatusKind;
	badgeText: string;
}

export interface MandatoryMilestoneStatus {
	id: 'latin' | 'artes-liberales' | 'magic-theory' | 'parma-magica';
	label: string;
	abilityName: string;
	requiredScore: number;
	currentScore: number;
	currentXp: number;
	neededAdditionalRawXp: number;
	isFree: boolean;
	met: boolean;
}

export interface StartingSpellCapCheck {
	spellIndex: number;
	spellName: string;
	level: number | null;
	maxAllowedLevel: number | null;
	exceedsCap: boolean;
}

export interface CreationSummary {
	activeStages: CreationStageId[];
	stageStatuses: Record<CreationStageId, StageStatusSummary>;
	virtueEffects: CreationVirtueEffects;
	virtuesFlaws: {
		limit: number;
		paidVirtuePoints: number;
		paidFlawPoints: number;
		balance: number; // flawPoints - virtuePoints (0 is balanced)
		remainingVirtuePoints: number;
		minorFlawCount: number;
		maxMinorFlaws: number;
		storyFlawCount: number;
		maxStoryFlaws: number;
		personalityFlawCount: number;
		majorPersonalityFlawCount: number;
		maxPersonalityFlaws: number;
		hasSocialStatus: boolean;
		socialStatusCount: number;
		hasHermeticFlaw: boolean;
		hasGift: boolean;
	};
	characteristics: {
		budget: number;
		spent: number;
		remaining: number;
	};
	earlyChildhood: {
		nativeLanguageSet: boolean;
		budget: number;
		spent: number;
		remaining: number;
	};
	laterLife: {
		years: number;
		rate: number;
		budget: number;
		spent: number;
		remaining: number;
		virtuePools: {
			spec: VirtueBonusPoolSpec;
			spent: number;
			remaining: number;
		}[];
	};
	apprenticeship: {
		enabled: boolean;
		years: number;
		xpBudget: number;
		xpSpent: number;
		abilitiesXpSpent: number;
		artsXpSpent: number;
		masteryXpSpent: number;
		xpRemaining: number;
		spellLevelsBudget: number;
		spellLevelsSpent: number;
		spellLevelsRemaining: number;
		spellCount: number;
		milestones: MandatoryMilestoneStatus[];
		spellCapChecks: StartingSpellCapCheck[];
	};
	postGauntlet: {
		enabled: boolean;
		years: number;
		rate: number;
		xpBudget: number;
		xpSpent: number;
		abilitiesXpSpent: number;
		artsXpSpent: number;
		spellLevelsFromSpells: number;
		legacyConvertedSpellLevels: number;
		spellLevelsXpSpent: number;
		spellCount: number;
		masteryXpSpent: number;
		xpRemaining: number;
		agingEnabled: boolean;
		aging: PreGameAgingSummary;
	};
	abilityCapForAge: number;
	issues: CreationValidationIssue[];
	issuesByStage: Record<CreationStageId, CreationValidationIssue[]>;
}
