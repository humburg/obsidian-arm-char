import type {
	Art,
	Form,
	Realm,
	RealmAlignment,
	Technique,
} from '../shared/types';
import type {
	DerivedArt,
	DerivedCastingTraits,
	DerivedCharacterSummary,
} from './types';

export {
	parseGuidelineEntries,
	type ParsedGuidelineDocument,
	type ParsedGuidelineEntry,
	type ParsedGuidelineGroup,
} from './spontaneous-guidelines';

export interface SpellParameterOption {
	name: string;
	magnitude: number;
	intellegoOnly?: boolean;
	isContainer?: boolean;
}

/** Ars Magica Definitive Edition core Ranges legal for spontaneous casting (DE p. 303). */
export const SPONTANEOUS_RANGES: readonly SpellParameterOption[] = [
	{ name: 'Personal', magnitude: 0 },
	{ name: 'Touch', magnitude: 1 },
	{ name: 'Eye', magnitude: 1 },
	{ name: 'Voice', magnitude: 2 },
	{ name: 'Sight', magnitude: 3 },
	{ name: 'Arcane Connection', magnitude: 4 },
];

/** Ars Magica Definitive Edition core Durations legal for spontaneous casting (Ritual-only Year omitted, DE p. 304). */
export const SPONTANEOUS_DURATIONS: readonly SpellParameterOption[] = [
	{ name: 'Momentary', magnitude: 0 },
	{ name: 'Concentration', magnitude: 1 },
	{ name: 'Diameter', magnitude: 1 },
	{ name: 'Sun', magnitude: 2 },
	{ name: 'Ring', magnitude: 2 },
	{ name: 'Moon', magnitude: 3 },
];

/** Ars Magica Definitive Edition core Targets legal for spontaneous casting (Ritual-only Boundary omitted, DE p. 305–306). */
export const SPONTANEOUS_TARGETS: readonly SpellParameterOption[] = [
	{ name: 'Individual', magnitude: 0 },
	{ name: 'Circle', magnitude: 0, isContainer: true },
	{ name: 'Taste', magnitude: 0, intellegoOnly: true },
	{ name: 'Part', magnitude: 1 },
	{ name: 'Touch', magnitude: 1, intellegoOnly: true },
	{ name: 'Group', magnitude: 2 },
	{ name: 'Room', magnitude: 2, isContainer: true },
	{ name: 'Smell', magnitude: 2, intellegoOnly: true },
	{ name: 'Structure', magnitude: 3, isContainer: true },
	{ name: 'Hearing', magnitude: 3, intellegoOnly: true },
	{ name: 'Vision', magnitude: 4, intellegoOnly: true },
];

/** Returns spontaneous-legal Target options for a Technique (sensory targets for Intellego only). */
export function getSpontaneousTargets(
	technique: Technique,
): readonly SpellParameterOption[] {
	if (technique === 'Intellego') {
		return SPONTANEOUS_TARGETS;
	}
	return SPONTANEOUS_TARGETS.filter((option) => !option.intellegoOnly);
}

export function findRangeOption(name: string): SpellParameterOption {
	return (
		SPONTANEOUS_RANGES.find(
			(opt) => opt.name.toLowerCase() === name.trim().toLowerCase(),
		) ?? SPONTANEOUS_RANGES[0]!
	);
}

export function findDurationOption(name: string): SpellParameterOption {
	return (
		SPONTANEOUS_DURATIONS.find(
			(opt) => opt.name.toLowerCase() === name.trim().toLowerCase(),
		) ?? SPONTANEOUS_DURATIONS[0]!
	);
}

export function findTargetOption(
	name: string,
	technique: Technique = 'Intellego',
): SpellParameterOption {
	const options = getSpontaneousTargets(technique);
	return (
		options.find(
			(opt) => opt.name.toLowerCase() === name.trim().toLowerCase(),
		) ?? options[0]!
	);
}

/** Returns true for Ranges beyond Touch (Eye, Voice, Sight, Arcane Connection) per Short-Ranged Magic (DE p. 147). */
export function isRangeGreaterThanTouch(rangeName: string): boolean {
	return (
		rangeName === 'Eye' ||
		rangeName === 'Voice' ||
		rangeName === 'Sight' ||
		rangeName === 'Arcane Connection'
	);
}

export type SpontaneousCastingMode = 'standard' | 'fast' | 'ceremonial';
export type WordsOptionId = 'loud' | 'firm' | 'quiet' | 'none';
export type GesturesOptionId = 'exaggerated' | 'bold' | 'subtle' | 'none';
export type CeremonialSpaceId =
	| 'none'
	| 'temporary'
	| 'natural'
	| 'designed'
	| 'laboratory'
	| 'dedicated';

export interface WordsOption {
	id: WordsOptionId;
	label: string;
	modifier: number;
	voiceRangePaces: number;
}

export interface GesturesOption {
	id: GesturesOptionId;
	label: string;
	modifier: number;
}

export interface CeremonialPropOption {
	bonus: number;
	label: string;
}

export interface CeremonialSpaceOption {
	id: CeremonialSpaceId;
	label: string;
	minutesPerMag: number;
	choreographyMinutesPerMag: number;
}

/** DE p. 217 Words modifiers & Voice range distances. */
export const WORDS_OPTIONS: readonly WordsOption[] = [
	{ id: 'loud', label: 'Loud', modifier: 1, voiceRangePaces: 50 },
	{ id: 'firm', label: 'Firm (standard)', modifier: 0, voiceRangePaces: 15 },
	{ id: 'quiet', label: 'Quiet', modifier: -5, voiceRangePaces: 5 },
	{ id: 'none', label: 'None (silent)', modifier: -10, voiceRangePaces: 0 },
];

/** DE p. 217 Gestures modifiers. */
export const GESTURES_OPTIONS: readonly GesturesOption[] = [
	{ id: 'exaggerated', label: 'Exaggerated', modifier: 1 },
	{ id: 'bold', label: 'Bold (standard)', modifier: 0 },
	{ id: 'subtle', label: 'Subtle', modifier: -2 },
	{ id: 'none', label: 'None (still)', modifier: -5 },
];

/** DE p. 218 Ceremonial casting prop bonuses by size. */
export const CEREMONIAL_PROP_OPTIONS: readonly CeremonialPropOption[] = [
	{ bonus: 0, label: 'None (+0)' },
	{ bonus: 1, label: 'Tiny / gemstones (+1)' },
	{ bonus: 2, label: 'Small (+2)' },
	{ bonus: 3, label: 'Medium (+3)' },
	{ bonus: 4, label: 'Large (+4)' },
	{ bonus: 5, label: 'Immovable (+5)' },
];

/** DE p. 218 & p. 100 (Mystical Choreography) Ceremonial prepared spaces. */
export const CEREMONIAL_SPACE_OPTIONS: readonly CeremonialSpaceOption[] = [
	{
		id: 'none',
		label: 'Unprepared (15 min/mag)',
		minutesPerMag: 15,
		choreographyMinutesPerMag: 5,
	},
	{
		id: 'temporary',
		label: 'Temporary space (12 min/mag)',
		minutesPerMag: 12,
		choreographyMinutesPerMag: 1,
	},
	{
		id: 'natural',
		label: 'Naturally suited (9 min/mag)',
		minutesPerMag: 9,
		choreographyMinutesPerMag: 1,
	},
	{
		id: 'designed',
		label: 'Designed space (6 min/mag)',
		minutesPerMag: 6,
		choreographyMinutesPerMag: 1,
	},
	{
		id: 'laboratory',
		label: 'Laboratory (3 min/mag)',
		minutesPerMag: 3,
		choreographyMinutesPerMag: 1,
	},
	{
		id: 'dedicated',
		label: 'Dedicated room (1 min/mag)',
		minutesPerMag: 1,
		choreographyMinutesPerMag: 1,
	},
];

/** Maximum spell level allowed for spontaneous casting in Ars Magica Definitive Edition (DE p. 311). */
export const MAX_SPONTANEOUS_LEVEL = 50;

/**
 * Applies Ars Magica Definitive Edition magnitude scaling to a base level (DE p. 302–303):
 * - Between Levels 1 and 5, 1 magnitude = 1 level.
 * - Above Level 5, 1 magnitude = 5 levels.
 * Clamps the resulting level to a minimum of 1.
 */
export function addMagnitudes(baseLevel: number, magnitudes: number): number {
	const safeBase = Math.max(
		1,
		Number.isFinite(baseLevel) ? Math.trunc(baseLevel) : 1,
	);
	const steps = Number.isFinite(magnitudes) ? Math.trunc(magnitudes) : 0;

	let level = safeBase;
	if (steps > 0) {
		for (let i = 0; i < steps; i++) {
			level = level < 5 ? level + 1 : level + 5;
		}
	} else if (steps < 0) {
		for (let i = 0; i < -steps; i++) {
			if (level <= 1) {
				return 1;
			}
			level = level <= 5 ? level - 1 : Math.max(1, level - 5);
		}
	}

	return Math.max(1, level);
}

/**
 * Returns whether an integer result can actually be rolled on an Ars Magica stress die (DE p. 7):
 * 0 (no botch), 2–9 directly, or 2^m * k (m >= 1, k in 2..10) on exploding 1s.
 */
export function isAchievableStressDie(value: number): boolean {
	if (!Number.isInteger(value) || value < 0) {
		return false;
	}
	if (value === 0 || (value >= 2 && value <= 9)) {
		return true;
	}
	if (value < 2) {
		return false;
	}
	let n = value;
	let doublings = 0;
	while (n % 2 === 0 && n > 10) {
		n /= 2;
		doublings += 1;
	}
	if (doublings === 0 && n === 10) {
		return true; // 1 followed by 5
	}
	return doublings > 0 && n >= 2 && n <= 10;
}

/** Returns the smallest achievable Ars Magica stress die value >= `needed` (DE p. 7). */
export function nextAchievableStressDie(needed: number): number {
	const target = Math.max(0, Math.ceil(Number.isFinite(needed) ? needed : 0));
	let candidate = target;
	while (!isAchievableStressDie(candidate)) {
		candidate += 1;
	}
	return candidate;
}

export const EMPTY_CASTING_TRAITS: DerivedCastingTraits = {
	diedneMagic: false,
	difficultSpontaneous: false,
	weakSpontaneous: false,
	ceremonialSpontaneous: false,
	lifeLinkedSpontaneous: false,
	spellImprovisation: false,
	unpredictableMagic: false,
	cautiousSorcerer: false,
	quietMagicCount: 0,
	subtleMagic: false,
	deftForms: [],
	mysticalChoreography: false,
	shortRangedMagic: false,
	hasMagicalFocus: false,
	cyclicMagicPositive: false,
	cyclicMagicNegative: false,
	specialCircumstances: false,
	deleteriousCircumstances: false,
	chaoticMagic: false,
};

export interface SpontaneousCastingContext {
	technique: Technique;
	form: Form;
	arts: Record<Art, Pick<DerivedArt, 'effectiveScore' | 'isDeficient'>>;
	stamina: number;
	quickness: number;
	encumbrance: number;
	woundPenalty: number;
	fatiguePenalty: number;
	totalPenalty: number;
	fatigueLevel: number;
	isUnconscious: boolean;
	isIncapacitated: boolean;
	finesse: number;
	artesLiberales: number;
	philosophiae: number;
	hasArtesLiberalesXp: boolean;
	hasPhilosophiaeXp: boolean;
	penetration: number;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	realmAlignment: RealmAlignment;
	castingTraits: DerivedCastingTraits;
}

/** Builds a `SpontaneousCastingContext` from a `DerivedCharacterSummary` and session aura state. */
export function createSpontaneousContext(
	technique: Technique,
	form: Form,
	derived: DerivedCharacterSummary,
	auraRating: number,
	auraType: Realm,
	auraModifier: number,
	realmAlignment: RealmAlignment,
): SpontaneousCastingContext {
	return {
		technique,
		form,
		arts: derived.arts,
		stamina: derived.characteristics.sta.effectiveScore,
		quickness: derived.characteristics.qik.effectiveScore,
		encumbrance: derived.combat.encumbrance,
		woundPenalty: derived.wounds.penalty,
		fatiguePenalty: derived.fatigue.isUnconscious ? 0 : derived.fatigue.penalty,
		totalPenalty: derived.totalPenalty,
		fatigueLevel: derived.fatigue.effectiveLevel,
		isUnconscious: derived.fatigue.isUnconscious,
		isIncapacitated: derived.wounds.isIncapacitated,
		finesse: derived.hermetic.finesse,
		artesLiberales: derived.hermetic.artesLiberales,
		philosophiae: derived.hermetic.philosophiae,
		hasArtesLiberalesXp: derived.hermetic.hasArtesLiberalesXp,
		hasPhilosophiaeXp: derived.hermetic.hasPhilosophiaeXp,
		penetration: derived.hermetic.penetration,
		auraRating,
		auraType,
		auraModifier,
		realmAlignment,
		castingTraits: derived.castingTraits,
	};
}

export interface SpontaneousDesignInput {
	baseLevel: number;
	baseRange?: SpellParameterOption;
	baseDuration?: SpellParameterOption;
	baseTarget?: SpellParameterOption;
	guidelineRequiresRitual?: boolean;
	range: SpellParameterOption;
	duration: SpellParameterOption;
	target: SpellParameterOption;
	additionalMagnitudes: number;
	techniqueRequisites?: readonly Technique[];
	formRequisites?: readonly Form[];
	castingMode?: SpontaneousCastingMode;
	words?: WordsOptionId;
	gestures?: GesturesOptionId;
	techniqueVisPawns?: number;
	formVisPawns?: number;
	ceremonialPropBonus?: number;
	ceremonialSpace?: CeremonialSpaceId;
	applyMagicalFocus?: boolean;
	applyCyclicPositive?: boolean;
	applyCyclicNegative?: boolean;
	applySpecialCircumstances?: boolean;
	applyDeleteriousCircumstances?: boolean;
	similarSpellMagnitude?: number;
	desiredPenetration?: number;
	penetrationMultiplier?: number;
	isForeignRegio?: boolean;
}

export interface SpontaneousValidationIssue {
	severity: 'error' | 'warning';
	code: string;
	message: string;
}

export interface LifeLinkedForecast {
	totalAtZeroDie: number;
	shortfallAtZeroDie: number;
	fatigueLevelsAtZeroDie: number;
	remainingFatigueLevels: number;
	woundDamageOverSoakAtZeroDie: number;
}

export interface SpontaneousSpellDesign {
	baseLevel: number;
	baseRange: SpellParameterOption;
	baseDuration: SpellParameterOption;
	baseTarget: SpellParameterOption;
	range: SpellParameterOption;
	duration: SpellParameterOption;
	target: SpellParameterOption;
	rangeDeltaMag: number;
	durationDeltaMag: number;
	targetDeltaMag: number;
	additionalMagnitudes: number;
	totalMagnitudes: number;
	finalLevel: number;
	finalMagnitude: number;

	// Effective Arts, Requisites & Divisors
	techniqueRequisites: Technique[];
	formRequisites: Form[];
	effectiveTechniqueScore: number;
	effectiveFormScore: number;
	lowestApplicableArt: number;
	deficientArts: Art[];
	deficientDivisor: number;
	shortRangedApplied: boolean;
	deleteriousApplied: boolean;
	totalHalvingDivisor: number;

	// Casting Options & Score Breakdown
	castingMode: SpontaneousCastingMode;
	canUseCeremonial: boolean;
	ceremonialMinutesPerMag: number;
	ceremonialTotalMinutes: number;
	ceremonialPropBonus: number;
	ceremonialAbilityBonus: number;
	fastCastPenalty: number;
	fastCastingSpeedBase: number;
	words: WordsOptionId;
	gestures: GesturesOptionId;
	wordsModifier: number;
	gesturesModifier: number;
	effectiveVoiceRangePaces: number;
	maxTechniqueVisPawns: number;
	maxFormVisPawns: number;
	techniqueVisPawns: number;
	formVisPawns: number;
	visBonus: number;
	magicalFocusBonus: number;
	situationalScoreBonus: number;
	castingScore: number;
	castingTotalBonus: number;

	// Penetration & Targets
	penetrationBonus: number;
	desiredPenetration: number;
	targetCastingTotal: number;

	// Validation
	issues: SpontaneousValidationIssue[];
	hasBlockingIssue: boolean;
	exceedsSpontaneousLimit: boolean;

	// Non-Fatiguing Outcome
	noFatigueAvailable: boolean;
	noFatigueDivisor: number;
	noFatigueRawTotal: number;
	noFatigueTotal: number;
	canCastWithoutFatigue: boolean;
	noFatiguePenetration: number | null;
	noFatigueRequiresBotchCheck: boolean;

	// Diedne Non-Fatiguing (÷ 2 with stress die)
	diedneNoFatigueAvailable: boolean;
	diedneNoFatigueDivisor: number;
	diedneNoFatigueNeededDie: number;
	diedneNoFatigueAchievableDie: number;

	// Fatiguing Outcome
	fatigueAvailable: boolean;
	diedneFatigueArtBonus: number;
	fatigueCastingScore: number;
	fatigueDivisor: number;
	fatigueBaseTotal: number;
	neededStressDie: number;
	achievableStressDie: number;
	lifeLinkedForecast: LifeLinkedForecast | null;

	// Botch Dice
	isForeignAura: boolean;
	stressBotchDice: number;
	noFatigueBotchDice: number;
}

function computeWordsAndGestures(
	wordsId: WordsOptionId,
	gesturesId: GesturesOptionId,
	castingMode: SpontaneousCastingMode,
	primaryForm: Form,
	traits: DerivedCastingTraits,
): {
	words: WordsOptionId;
	gestures: GesturesOptionId;
	wordsModifier: number;
	gesturesModifier: number;
	voiceRangePaces: number;
} {
	if (castingMode === 'ceremonial') {
		return {
			words: 'loud',
			gestures: 'exaggerated',
			wordsModifier: 0,
			gesturesModifier: 0,
			voiceRangePaces: 50,
		};
	}

	// Fast casting cannot gain +1/+1 from Loud/Exaggerated (DE p. 217)
	const effectiveWordsId: WordsOptionId =
		castingMode === 'fast' && wordsId === 'loud' ? 'firm' : wordsId;
	const effectiveGesturesId: GesturesOptionId =
		castingMode === 'fast' && gesturesId === 'exaggerated'
			? 'bold'
			: gesturesId;

	const wordsOpt =
		WORDS_OPTIONS.find((w) => w.id === effectiveWordsId) ?? WORDS_OPTIONS[1]!;
	const gesturesOpt =
		GESTURES_OPTIONS.find((g) => g.id === effectiveGesturesId) ??
		GESTURES_OPTIONS[1]!;

	const hasDeftForm = traits.deftForms.includes(primaryForm);

	let wordsModifier = wordsOpt.modifier;
	if (wordsModifier < 0) {
		if (hasDeftForm || traits.quietMagicCount >= 2) {
			wordsModifier = 0;
		} else if (traits.quietMagicCount === 1) {
			wordsModifier = effectiveWordsId === 'quiet' ? 0 : -5;
		}
	}

	let gesturesModifier = gesturesOpt.modifier;
	if (gesturesModifier < 0 && (hasDeftForm || traits.subtleMagic)) {
		gesturesModifier = 0;
	}

	return {
		words: effectiveWordsId,
		gestures: effectiveGesturesId,
		wordsModifier,
		gesturesModifier,
		voiceRangePaces: wordsOpt.voiceRangePaces,
	};
}

/**
 * Computes full Ars Magica Definitive Edition spontaneous spell level, validation checks,
 * requisites, casting options (Words/Gestures, Raw Vis, Fast Casting, Ceremonial Casting),
 * Virtue/Flaw modifiers, No-Fatigue / Diedne / Fatiguing / Life-Linked feasibility,
 * Penetration, and Botch Dice.
 */
export function computeSpontaneousDesign(
	input: SpontaneousDesignInput,
	context: SpontaneousCastingContext,
): SpontaneousSpellDesign {
	const traits = context.castingTraits;
	const baseLevel = Math.max(
		1,
		Number.isFinite(input.baseLevel) ? Math.trunc(input.baseLevel) : 1,
	);
	const baseRange = input.baseRange ?? SPONTANEOUS_RANGES[0]!;
	const baseDuration = input.baseDuration ?? SPONTANEOUS_DURATIONS[0]!;
	const baseTarget = input.baseTarget ?? SPONTANEOUS_TARGETS[0]!;
	const additionalMagnitudes = Number.isFinite(input.additionalMagnitudes)
		? Math.trunc(input.additionalMagnitudes)
		: 0;

	const rangeDeltaMag = input.range.magnitude - baseRange.magnitude;
	const durationDeltaMag = input.duration.magnitude - baseDuration.magnitude;
	const targetDeltaMag = input.target.magnitude - baseTarget.magnitude;
	const totalMagnitudes =
		rangeDeltaMag + durationDeltaMag + targetDeltaMag + additionalMagnitudes;

	const finalLevel = addMagnitudes(baseLevel, totalMagnitudes);
	const finalMagnitude = Math.ceil(finalLevel / 5);

	// Requisites & Effective Arts (DE p. 311–312)
	const techniqueRequisites = Array.from(
		new Set((input.techniqueRequisites ?? []).filter((t) => t !== context.technique)),
	);
	const formRequisites = Array.from(
		new Set((input.formRequisites ?? []).filter((f) => f !== context.form)),
	);
	const allTechniques: Technique[] = [context.technique, ...techniqueRequisites];
	const allForms: Form[] = [context.form, ...formRequisites];

	const effectiveTechniqueScore = Math.min(
		...allTechniques.map((t) => context.arts[t].effectiveScore),
	);
	const effectiveFormScore = Math.min(
		...allForms.map((f) => context.arts[f].effectiveScore),
	);
	const lowestApplicableArt = Math.min(
		effectiveTechniqueScore,
		effectiveFormScore,
	);

	// Strict DE p. 125 & p. 312: each Deficient Art (primary or requisite) halves totals
	const deficientArts: Art[] = [...allTechniques, ...allForms].filter(
		(art) => context.arts[art].isDeficient,
	);
	const deficientDivisor =
		deficientArts.length > 0 ? 2 ** deficientArts.length : 1;

	const shortRangedApplied =
		traits.shortRangedMagic && isRangeGreaterThanTouch(input.range.name);
	const deleteriousApplied =
		traits.deleteriousCircumstances &&
		Boolean(input.applyDeleteriousCircumstances);
	const totalHalvingDivisor =
		deficientDivisor *
		(shortRangedApplied ? 2 : 1) *
		(deleteriousApplied ? 2 : 1);

	// Casting mode & Ceremonial eligibility (DE p. 217–218)
	const canUseCeremonial =
		context.hasArtesLiberalesXp || context.hasPhilosophiaeXp;
	const castingMode: SpontaneousCastingMode = traits.ceremonialSpontaneous
		? 'ceremonial'
		: (input.castingMode ?? 'standard');

	const spaceOpt =
		CEREMONIAL_SPACE_OPTIONS.find(
			(s) => s.id === (input.ceremonialSpace ?? 'none'),
		) ?? CEREMONIAL_SPACE_OPTIONS[0]!;
	const ceremonialMinutesPerMag = traits.mysticalChoreography
		? spaceOpt.choreographyMinutesPerMag
		: spaceOpt.minutesPerMag;
	const ceremonialTotalMinutes =
		castingMode === 'ceremonial' ? finalMagnitude * ceremonialMinutesPerMag : 0;
	const ceremonialPropBonus =
		castingMode === 'ceremonial'
			? Math.max(
					0,
					Math.min(5, Math.trunc(input.ceremonialPropBonus ?? 0)),
				)
			: 0;
	const ceremonialAbilityBonus =
		castingMode === 'ceremonial' && canUseCeremonial
			? context.artesLiberales + context.philosophiae
			: 0;

	const fastCastPenalty = castingMode === 'fast' ? -10 : 0;
	const fastCastingSpeedBase = context.quickness + context.finesse;

	// Words & Gestures (DE p. 216–217)
	const wg = computeWordsAndGestures(
		input.words ?? 'firm',
		input.gestures ?? 'bold',
		castingMode,
		context.form,
		traits,
	);

	// Raw Vis boosting (DE p. 216, 217, 312 — primary Arts only, not allowed in Fast Casting)
	const maxTechniqueVisPawns = Math.max(
		0,
		context.arts[context.technique].effectiveScore,
	);
	const maxFormVisPawns = Math.max(
		0,
		context.arts[context.form].effectiveScore,
	);
	const techniqueVisPawns =
		castingMode === 'fast'
			? 0
			: Math.max(
					0,
					Math.min(
						maxTechniqueVisPawns,
						Math.trunc(input.techniqueVisPawns ?? 0),
					),
				);
	const formVisPawns =
		castingMode === 'fast'
			? 0
			: Math.max(
					0,
					Math.min(maxFormVisPawns, Math.trunc(input.formVisPawns ?? 0)),
				);
	const visBonus = (techniqueVisPawns + formVisPawns) * 2;

	// Situational Virtue/Flaw modifiers to Casting Score (divided per DE p. 214)
	const magicalFocusBonus =
		traits.hasMagicalFocus && input.applyMagicalFocus ? lowestApplicableArt : 0;
	const situationalScoreBonus =
		(traits.cyclicMagicPositive && input.applyCyclicPositive ? 3 : 0) +
		(traits.cyclicMagicNegative && input.applyCyclicNegative ? -3 : 0) +
		(traits.specialCircumstances && input.applySpecialCircumstances ? 3 : 0);

	// Casting Score (DE p. 213–214)
	const castingScore =
		effectiveTechniqueScore +
		effectiveFormScore +
		context.stamina -
		context.encumbrance +
		context.auraModifier +
		context.totalPenalty +
		magicalFocusBonus +
		wg.wordsModifier +
		wg.gesturesModifier +
		visBonus +
		ceremonialAbilityBonus +
		ceremonialPropBonus +
		fastCastPenalty +
		situationalScoreBonus;

	// Undivided bonus to Casting Total (Spell Improvisation / Faerie-Raised Magic, DE p. 132, 214)
	const castingTotalBonus = traits.spellImprovisation
		? Math.max(0, Math.trunc(input.similarSpellMagnitude ?? 0))
		: 0;

	// Penetration (DE p. 215, 219–220)
	const penetrationMultiplier = Math.max(
		1,
		Math.trunc(input.penetrationMultiplier ?? 1),
	);
	const penetrationBonus = context.penetration * penetrationMultiplier;
	const desiredPenetration = Math.max(
		0,
		Math.trunc(input.desiredPenetration ?? 0),
	);
	const targetCastingTotal =
		desiredPenetration > 0
			? finalLevel + Math.max(0, desiredPenetration - penetrationBonus)
			: finalLevel;

	// Validation issues (DE p. 217, 301–311, 403–405)
	const issues: SpontaneousValidationIssue[] = [];
	const exceedsSpontaneousLimit = finalLevel > MAX_SPONTANEOUS_LEVEL;

	if (context.isIncapacitated) {
		issues.push({
			severity: 'error',
			code: 'incapacitated',
			message: 'Incapacitated characters cannot cast spells.',
		});
	}
	if (context.isUnconscious) {
		issues.push({
			severity: 'error',
			code: 'unconscious',
			message: 'Unconscious characters cannot cast spells.',
		});
	}
	if (traits.difficultSpontaneous && traits.weakSpontaneous) {
		issues.push({
			severity: 'error',
			code: 'cannot-cast-spontaneous',
			message:
				'Difficult Spontaneous Magic + Weak Spontaneous Magic prevents casting any spontaneous spells.',
		});
	}
	if (exceedsSpontaneousLimit) {
		issues.push({
			severity: 'error',
			code: 'exceeds-level-50',
			message:
				'Spells above Level 50 require a Ritual and cannot be cast spontaneously.',
		});
	}
	if (input.guidelineRequiresRitual) {
		issues.push({
			severity: 'error',
			code: 'ritual-guideline',
			message:
				'This guideline requires a Ritual and cannot be replicated with spontaneous magic, even ceremonially.',
		});
	}
	if (input.range.name === 'Personal' && input.target.isContainer) {
		issues.push({
			severity: 'error',
			code: 'personal-container',
			message:
				'Personal Range spells can never have a container Target (Circle, Room, or Structure).',
		});
	}
	if (castingMode === 'ceremonial' && !canUseCeremonial) {
		issues.push({
			severity: 'error',
			code: 'ceremonial-no-xp',
			message:
				'Ceremonial Casting requires experience points in Artes Liberales or Philosophiae.',
		});
	}

	// Advisory warnings
	if (context.technique === 'Creo' && input.duration.name === 'Momentary') {
		issues.push({
			severity: 'warning',
			code: 'creo-momentary',
			message:
				'Momentary Creo spells that create lasting things require a Ritual (non-lasting flashes/effects are allowed spontaneously).',
		});
	}
	if (
		context.technique === 'Creo' &&
		(input.target.isContainer || input.target.name === 'Part')
	) {
		issues.push({
			severity: 'warning',
			code: 'creo-target',
			message:
				'Creo creation spells must target Individual or Group (not Part, Circle, Room, or Structure), unless improving/healing an existing target.',
		});
	}
	if (input.range.name === 'Voice' && wg.voiceRangePaces === 0) {
		issues.push({
			severity: 'warning',
			code: 'silent-voice-range',
			message:
				'Casting a Voice Range spell silently limits its range to 0 paces (caster only).',
		});
	}
	const isDefaultBaseRdt =
		baseRange.magnitude === 0 &&
		baseDuration.magnitude === 0 &&
		baseTarget.magnitude === 0;
	if (isDefaultBaseRdt && totalMagnitudes < 0) {
		issues.push({
			severity: 'warning',
			code: 'below-guideline-minimum',
			message:
				'Personal/Momentary/Individual guidelines represent the minimum level for an effect; reducing below them is only valid when adapting a higher-R/D/T spell.',
		});
	}
	if (
		!context.isIncapacitated &&
		context.woundPenalty <= -1 &&
		!traits.weakSpontaneous
	) {
		issues.push({
			severity: 'warning',
			code: 'wounded-fatigue-casting',
			message:
				'Injured characters who cast Fatigue-costing spells outside combat must make an immediate Recovery roll for their worst wound.',
		});
	}
	if (traits.chaoticMagic) {
		issues.push({
			severity: 'warning',
			code: 'chaotic-magic',
			message:
				'Chaotic Magic: you must declare your target level (including Penetration); missing or exceeding it by more than 1 level causes uncontrolled effects.',
		});
	}

	const hasBlockingIssue = issues.some((i) => i.severity === 'error');

	// Botch Dice (DE p. 88, 227, 545)
	const isForeignAura =
		context.auraRating > 0 &&
		context.auraType !== context.realmAlignment &&
		context.realmAlignment !== 'Divine' &&
		context.realmAlignment !== 'Mundane';
	const auraBotchDice = isForeignAura
		? context.auraRating * (input.isForeignRegio ? 2 : 1)
		: 0;
	const visBotchDice = techniqueVisPawns + formVisPawns;
	const fastCastBotchDice = castingMode === 'fast' ? 2 : 0;
	const rawStressBotchDice =
		1 + auraBotchDice + visBotchDice + fastCastBotchDice;
	const stressBotchDice = traits.cautiousSorcerer
		? Math.max(1, rawStressBotchDice - 3)
		: rawStressBotchDice;

	const noFatigueRequiresBotchCheck = traits.unpredictableMagic;
	const noFatigueBotchDice = noFatigueRequiresBotchCheck ? stressBotchDice : 0;

	// Non-Fatiguing Spontaneous (÷ 5)
	const noFatigueAvailable = !hasBlockingIssue && !traits.difficultSpontaneous;
	const noFatigueDivisor = 5 * totalHalvingDivisor;
	const noFatigueRawTotal =
		Math.floor(castingScore / noFatigueDivisor) + castingTotalBonus;
	const noFatigueTotal = Math.max(0, noFatigueRawTotal);
	const canCastWithoutFatigue =
		noFatigueAvailable && noFatigueRawTotal >= targetCastingTotal;
	const noFatiguePenetration = canCastWithoutFatigue
		? noFatigueRawTotal + penetrationBonus - finalLevel
		: null;

	// Diedne Non-Fatiguing (÷ 2 with stress die, DE p. 94)
	const diedneNoFatigueAvailable =
		traits.diedneMagic && !hasBlockingIssue && !traits.difficultSpontaneous;
	const diedneNoFatigueDivisor = 2 * totalHalvingDivisor;
	const diedneNoFatigueNeededDie = Math.max(
		0,
		(targetCastingTotal - castingTotalBonus) * diedneNoFatigueDivisor -
			castingScore,
	);
	const diedneNoFatigueAchievableDie = nextAchievableStressDie(
		diedneNoFatigueNeededDie,
	);

	// Fatiguing Spontaneous (÷ 2 with stress die, DE p. 94 & 214)
	const fatigueAvailable = !hasBlockingIssue && !traits.weakSpontaneous;
	const diedneFatigueArtBonus = traits.diedneMagic ? lowestApplicableArt : 0;
	const fatigueCastingScore = castingScore + diedneFatigueArtBonus;
	const fatigueDivisor = 2 * totalHalvingDivisor;
	const fatigueRawBase =
		Math.floor(fatigueCastingScore / fatigueDivisor) + castingTotalBonus;
	const fatigueBaseTotal = Math.max(0, fatigueRawBase);
	const neededStressDie = Math.max(
		0,
		(targetCastingTotal - castingTotalBonus) * fatigueDivisor -
			fatigueCastingScore,
	);
	const achievableStressDie = nextAchievableStressDie(neededStressDie);

	// Life-Linked Spontaneous Magic forecast (DE p. 116)
	let lifeLinkedForecast: LifeLinkedForecast | null = null;
	if (traits.lifeLinkedSpontaneous && fatigueAvailable) {
		const totalAtZeroDie = fatigueRawBase;
		const shortfallAtZeroDie = Math.max(0, targetCastingTotal - totalAtZeroDie);
		const fatigueLevelsAtZeroDie = 1 + Math.ceil(shortfallAtZeroDie / 5);
		const remainingFatigueLevels = Math.max(0, 5 - context.fatigueLevel);
		const spareFatigueForShortfall = Math.max(0, remainingFatigueLevels - 1);
		const woundDamageOverSoakAtZeroDie = Math.max(
			0,
			shortfallAtZeroDie - spareFatigueForShortfall * 5,
		);
		lifeLinkedForecast = {
			totalAtZeroDie,
			shortfallAtZeroDie,
			fatigueLevelsAtZeroDie,
			remainingFatigueLevels,
			woundDamageOverSoakAtZeroDie,
		};
	}

	return {
		baseLevel,
		baseRange,
		baseDuration,
		baseTarget,
		range: input.range,
		duration: input.duration,
		target: input.target,
		rangeDeltaMag,
		durationDeltaMag,
		targetDeltaMag,
		additionalMagnitudes,
		totalMagnitudes,
		finalLevel,
		finalMagnitude,

		techniqueRequisites,
		formRequisites,
		effectiveTechniqueScore,
		effectiveFormScore,
		lowestApplicableArt,
		deficientArts,
		deficientDivisor,
		shortRangedApplied,
		deleteriousApplied,
		totalHalvingDivisor,

		castingMode,
		canUseCeremonial,
		ceremonialMinutesPerMag,
		ceremonialTotalMinutes,
		ceremonialPropBonus,
		ceremonialAbilityBonus,
		fastCastPenalty,
		fastCastingSpeedBase,
		words: wg.words,
		gestures: wg.gestures,
		wordsModifier: wg.wordsModifier,
		gesturesModifier: wg.gesturesModifier,
		effectiveVoiceRangePaces: wg.voiceRangePaces,
		maxTechniqueVisPawns,
		maxFormVisPawns,
		techniqueVisPawns,
		formVisPawns,
		visBonus,
		magicalFocusBonus,
		situationalScoreBonus,
		castingScore,
		castingTotalBonus,

		penetrationBonus,
		desiredPenetration,
		targetCastingTotal,

		issues,
		hasBlockingIssue,
		exceedsSpontaneousLimit,

		noFatigueAvailable,
		noFatigueDivisor,
		noFatigueRawTotal,
		noFatigueTotal,
		canCastWithoutFatigue,
		noFatiguePenetration,
		noFatigueRequiresBotchCheck,

		diedneNoFatigueAvailable,
		diedneNoFatigueDivisor,
		diedneNoFatigueNeededDie,
		diedneNoFatigueAchievableDie,

		fatigueAvailable,
		diedneFatigueArtBonus,
		fatigueCastingScore,
		fatigueDivisor,
		fatigueBaseTotal,
		neededStressDie,
		achievableStressDie,
		lifeLinkedForecast,

		isForeignAura,
		stressBotchDice,
		noFatigueBotchDice,
	};
}
