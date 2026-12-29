import type { SpellRef } from '../../vault/reference-types';
import { FORMS, TECHNIQUES, type Art, type Form, type Technique } from '../shared/types';
import { formatSigned } from './rules';
import type { DerivedArt, DerivedCharacterSummary } from './types';

export interface SpellParameterOption {
	name: string;
	magnitude: number;
	intellegoOnly?: boolean;
	isContainer?: boolean;
	ritualOnly?: boolean;
}

/** Ars Magica Definitive Edition core Ranges (DE p. 303). */
export const SPELL_RANGES: readonly SpellParameterOption[] = [
	{ name: 'Personal', magnitude: 0 },
	{ name: 'Touch', magnitude: 1 },
	{ name: 'Eye', magnitude: 1 },
	{ name: 'Voice', magnitude: 2 },
	{ name: 'Sight', magnitude: 3 },
	{ name: 'Arcane Connection', magnitude: 4 },
];

/** Ars Magica Definitive Edition core Durations (DE p. 304). Year requires a Ritual. */
export const SPELL_DURATIONS: readonly SpellParameterOption[] = [
	{ name: 'Momentary', magnitude: 0 },
	{ name: 'Concentration', magnitude: 1 },
	{ name: 'Diameter', magnitude: 1 },
	{ name: 'Sun', magnitude: 2 },
	{ name: 'Ring', magnitude: 2 },
	{ name: 'Moon', magnitude: 3 },
	{ name: 'Year', magnitude: 4, ritualOnly: true },
];

/** Ars Magica Definitive Edition core Targets (DE p. 305–306). Boundary requires a Ritual. */
export const SPELL_TARGETS: readonly SpellParameterOption[] = [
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
	{ name: 'Boundary', magnitude: 4, isContainer: true, ritualOnly: true },
];

/** Spontaneous-legal Ranges (all core Ranges). */
export const SPONTANEOUS_RANGES: readonly SpellParameterOption[] = SPELL_RANGES;

/** Spontaneous-legal Durations (Ritual-only Year omitted, DE p. 304). */
export const SPONTANEOUS_DURATIONS: readonly SpellParameterOption[] =
	SPELL_DURATIONS.filter((opt) => !opt.ritualOnly);

/** Spontaneous-legal Targets (Ritual-only Boundary omitted, DE p. 305–306). */
export const SPONTANEOUS_TARGETS: readonly SpellParameterOption[] =
	SPELL_TARGETS.filter((opt) => !opt.ritualOnly);

/** Maximum spell level allowed without a Ritual (DE p. 301, 311). */
export const MAX_NON_RITUAL_LEVEL = 50;

/** Maximum spell level allowed for spontaneous casting (DE p. 311). */
export const MAX_SPONTANEOUS_LEVEL = MAX_NON_RITUAL_LEVEL;

/** Minimum level for Ritual spells in Ars Magica Definitive Edition (DE p. 301). */
export const MIN_RITUAL_LEVEL = 20;

/** Returns legal Target options for a Technique (sensory targets for Intellego only). */
export function getSpellTargets(
	technique: Technique,
	allowRitual: boolean,
): readonly SpellParameterOption[] {
	const pool = allowRitual ? SPELL_TARGETS : SPONTANEOUS_TARGETS;
	if (technique === 'Intellego') {
		return pool;
	}
	return pool.filter((option) => !option.intellegoOnly);
}

/** Returns spontaneous-legal Target options for a Technique (sensory targets for Intellego only). */
export function getSpontaneousTargets(
	technique: Technique,
): readonly SpellParameterOption[] {
	return getSpellTargets(technique, false);
}

export function findRangeOption(name: string): SpellParameterOption {
	return (
		SPELL_RANGES.find(
			(opt) => opt.name.toLowerCase() === name.trim().toLowerCase(),
		) ?? SPELL_RANGES[0]!
	);
}

export function findDurationOption(
	name: string,
	allowRitual = false,
): SpellParameterOption {
	const pool = allowRitual ? SPELL_DURATIONS : SPONTANEOUS_DURATIONS;
	return (
		pool.find((opt) => opt.name.toLowerCase() === name.trim().toLowerCase()) ??
		pool[0]!
	);
}

export function findTargetOption(
	name: string,
	technique: Technique = 'Intellego',
	allowRitual = false,
): SpellParameterOption {
	const options = getSpellTargets(technique, allowRitual);
	return (
		options.find(
			(opt) => opt.name.toLowerCase() === name.trim().toLowerCase(),
		) ?? options[0]!
	);
}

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

export interface SpellValidationIssue {
	severity: 'error' | 'warning';
	code: string;
	message: string;
}

export interface CoreSpellDesignInput {
	technique: Technique;
	form: Form;
	baseLevel: number;
	baseRange?: SpellParameterOption;
	baseDuration?: SpellParameterOption;
	baseTarget?: SpellParameterOption;
	range: SpellParameterOption;
	duration: SpellParameterOption;
	target: SpellParameterOption;
	additionalMagnitudes: number;
	techniqueRequisites?: readonly Technique[];
	formRequisites?: readonly Form[];
	applyMagicalFocus?: boolean;
	potentMagicBonus?: number;
}

export interface CoreSpellDesignResult {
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
	rawFinalLevel: number;
	techniqueRequisites: Technique[];
	formRequisites: Form[];
	effectiveTechniqueScore: number;
	effectiveFormScore: number;
	lowestApplicableArt: number;
	deficientArts: Art[];
	deficientDivisor: number;
	structuralIssues: SpellValidationIssue[];
}

/**
 * Shared core spell parameter, magnitude, requisite, effective Art, Deficient Art,
 * and structural rule calculation used by both spontaneous and formulaic spell designers.
 */
export function computeCoreSpellParameters(
	input: CoreSpellDesignInput,
	arts: Record<Art, Pick<DerivedArt, 'effectiveScore' | 'isDeficient'>>,
): CoreSpellDesignResult {
	const baseLevel = Math.max(
		1,
		Number.isFinite(input.baseLevel) ? Math.trunc(input.baseLevel) : 1,
	);
	const baseRange = input.baseRange ?? SPELL_RANGES[0]!;
	const baseDuration = input.baseDuration ?? SPELL_DURATIONS[0]!;
	const baseTarget = input.baseTarget ?? SPELL_TARGETS[0]!;
	const additionalMagnitudes = Number.isFinite(input.additionalMagnitudes)
		? Math.trunc(input.additionalMagnitudes)
		: 0;

	const rangeDeltaMag = input.range.magnitude - baseRange.magnitude;
	const durationDeltaMag = input.duration.magnitude - baseDuration.magnitude;
	const targetDeltaMag = input.target.magnitude - baseTarget.magnitude;
	const totalMagnitudes =
		rangeDeltaMag + durationDeltaMag + targetDeltaMag + additionalMagnitudes;
	const rawFinalLevel = addMagnitudes(baseLevel, totalMagnitudes);

	// Requisites & Effective Arts (DE p. 311–312)
	const techniqueRequisites = Array.from(
		new Set(
			(input.techniqueRequisites ?? []).filter((t) => t !== input.technique),
		),
	);
	const formRequisites = Array.from(
		new Set((input.formRequisites ?? []).filter((f) => f !== input.form)),
	);
	const allTechniques: Technique[] = [input.technique, ...techniqueRequisites];
	const allForms: Form[] = [input.form, ...formRequisites];

	const effectiveTechniqueScore = Math.min(
		...allTechniques.map((t) => arts[t].effectiveScore),
	);
	const effectiveFormScore = Math.min(
		...allForms.map((f) => arts[f].effectiveScore),
	);
	const lowestApplicableArt = Math.min(
		effectiveTechniqueScore,
		effectiveFormScore,
	);

	// Strict DE p. 125 & p. 312: each Deficient Art (primary or requisite) halves totals
	const deficientArts: Art[] = [...allTechniques, ...allForms].filter(
		(art) => arts[art].isDeficient,
	);
	const deficientDivisor =
		deficientArts.length > 0 ? 2 ** deficientArts.length : 1;

	const structuralIssues: SpellValidationIssue[] = [];
	if (input.range.name === 'Personal' && input.target.isContainer) {
		structuralIssues.push({
			severity: 'error',
			code: 'personal-container',
			message:
				'Personal Range spells can never have a container Target (Circle, Room, Structure, or Boundary).',
		});
	}
	if (
		input.technique === 'Creo' &&
		(input.target.isContainer || input.target.name === 'Part')
	) {
		structuralIssues.push({
			severity: 'warning',
			code: 'creo-target',
			message:
				'Creo creation spells must target Individual or Group (not Part, Circle, Room, Structure, or Boundary), unless improving/healing an existing target.',
		});
	}
	const isDefaultBaseRdt =
		baseRange.magnitude === 0 &&
		baseDuration.magnitude === 0 &&
		baseTarget.magnitude === 0;
	if (isDefaultBaseRdt && totalMagnitudes < 0) {
		structuralIssues.push({
			severity: 'warning',
			code: 'below-guideline-minimum',
			message:
				'Personal/Momentary/Individual guidelines represent the minimum level for an effect; reducing below them is only valid when adapting a higher-R/D/T spell.',
		});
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
		rawFinalLevel,
		techniqueRequisites,
		formRequisites,
		effectiveTechniqueScore,
		effectiveFormScore,
		lowestApplicableArt,
		deficientArts,
		deficientDivisor,
		structuralIssues,
	};
}

/**
 * Formats a concise human-readable magnitude breakdown shared by spontaneous and formulaic UIs.
 */
export function formatMagnitudeBreakdown(params: {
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
	finalMagnitude: number;
	ritualFloorApplied?: boolean;
}): string {
	const hasCustomBase =
		params.baseRange.name !== 'Personal' ||
		params.baseDuration.name !== 'Momentary' ||
		params.baseTarget.name !== 'Individual';

	const parts: string[] = [
		hasCustomBase
			? `Base ${params.baseLevel} (${params.baseRange.name}/${params.baseDuration.name}/${params.baseTarget.name})`
			: `Base ${params.baseLevel}`,
	];
	if (params.rangeDeltaMag !== 0) {
		parts.push(`${formatSigned(params.rangeDeltaMag)} ${params.range.name}`);
	}
	if (params.durationDeltaMag !== 0) {
		parts.push(
			`${formatSigned(params.durationDeltaMag)} ${params.duration.name}`,
		);
	}
	if (params.targetDeltaMag !== 0) {
		parts.push(`${formatSigned(params.targetDeltaMag)} ${params.target.name}`);
	}
	if (params.additionalMagnitudes !== 0) {
		parts.push(`${formatSigned(params.additionalMagnitudes)} add.`);
	}
	const ritualNote = params.ritualFloorApplied ? ', raised to Ritual min 20' : '';
	return `${parts.join(' · ')} (${formatSigned(params.totalMagnitudes)} mag, Mag ${params.finalMagnitude}${ritualNote})`;
}

export interface FormulaicDesignContext {
	technique: Technique;
	form: Form;
	arts: Record<Art, Pick<DerivedArt, 'effectiveScore' | 'isDeficient'>>;
	intelligence: number;
	stamina: number;
	encumbrance: number;
	totalPenalty: number;
	magicTheory: number;
	artesLiberales: number;
	philosophiae: number;
	auraModifier: number;
}

export function createFormulaicContext(
	technique: Technique,
	form: Form,
	derived: DerivedCharacterSummary,
	auraModifier: number,
): FormulaicDesignContext {
	return {
		technique,
		form,
		arts: derived.arts,
		intelligence: derived.characteristics.int.effectiveScore,
		stamina: derived.characteristics.sta.effectiveScore,
		encumbrance: derived.combat.encumbrance,
		totalPenalty: derived.totalPenalty,
		magicTheory: derived.hermetic.magicTheory,
		artesLiberales: derived.hermetic.artesLiberales,
		philosophiae: derived.hermetic.philosophiae,
		auraModifier,
	};
}

export interface FormulaicDesignInput {
	baseLevel: number;
	baseRange?: SpellParameterOption;
	baseDuration?: SpellParameterOption;
	baseTarget?: SpellParameterOption;
	guidelineRequiresRitual?: boolean;
	isGeneralGuideline?: boolean;
	isRitual?: boolean;
	range: SpellParameterOption;
	duration: SpellParameterOption;
	target: SpellParameterOption;
	additionalMagnitudes: number;
	techniqueRequisites?: readonly Technique[];
	formRequisites?: readonly Form[];
	applyMagicalFocus?: boolean;
	potentMagicBonus?: number;
}

export interface FormulaicSpellDesign {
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
	rawFinalLevel: number;
	ritualFloorApplied: boolean;
	finalLevel: number;
	finalMagnitude: number;

	// Ritual status
	mandatoryRitualReasons: string[];
	mustBeRitual: boolean;
	isRitual: boolean;

	// Effective Arts & Deficient halving
	techniqueRequisites: Technique[];
	formRequisites: Form[];
	effectiveTechniqueScore: number;
	effectiveFormScore: number;
	lowestApplicableArt: number;
	deficientArts: Art[];
	deficientDivisor: number;

	// Character casting & invention preview
	magicalFocusBonus: number;
	potentMagicBonus: number;
	ritualAbilityBonus: number;
	unhalvedCastingTotal: number;
	castingTotal: number;
	autoCast: boolean;
	unhalvedLabTotal: number;
	labTotal: number;
	labTotalMargin: number;
	seasonsToInvent: number | null;

	// Validation
	issues: SpellValidationIssue[];
	hasBlockingIssue: boolean;
}

/**
 * Computes an Ars Magica Definitive Edition formulaic or ritual spell design,
 * using `addMagnitudes` for final level, enforcing automatic Ritual triggers
 * (Year duration, Boundary target, Ritual guideline, Level > 50) and the Ritual
 * Level 20 floor, computing character Casting Total & Basic Lab Total previews,
 * and emitting non-blocking warnings only where applicable.
 */
export function computeFormulaicDesign(
	input: FormulaicDesignInput,
	context: FormulaicDesignContext,
): FormulaicSpellDesign {
	const core = computeCoreSpellParameters(
		{
			technique: context.technique,
			form: context.form,
			baseLevel: input.baseLevel,
			baseRange: input.baseRange,
			baseDuration: input.baseDuration,
			baseTarget: input.baseTarget,
			range: input.range,
			duration: input.duration,
			target: input.target,
			additionalMagnitudes: input.additionalMagnitudes,
			techniqueRequisites: input.techniqueRequisites,
			formRequisites: input.formRequisites,
		},
		context.arts,
	);

	const mandatoryRitualReasons: string[] = [];
	if (core.rawFinalLevel > MAX_NON_RITUAL_LEVEL) {
		mandatoryRitualReasons.push('Level above 50');
	}
	if (input.duration.ritualOnly) {
		mandatoryRitualReasons.push(`${input.duration.name} duration`);
	}
	if (input.target.ritualOnly) {
		mandatoryRitualReasons.push(`${input.target.name} target`);
	}
	if (input.guidelineRequiresRitual) {
		mandatoryRitualReasons.push('Ritual guideline');
	}

	const mustBeRitual = mandatoryRitualReasons.length > 0;
	const isRitual = mustBeRitual || Boolean(input.isRitual);
	const ritualFloorApplied = isRitual && core.rawFinalLevel < MIN_RITUAL_LEVEL;
	const finalLevel = ritualFloorApplied ? MIN_RITUAL_LEVEL : core.rawFinalLevel;
	const finalMagnitude = Math.ceil(finalLevel / 5);

	const issues: SpellValidationIssue[] = [...core.structuralIssues];

	if (
		context.technique === 'Creo' &&
		input.duration.name === 'Momentary' &&
		!isRitual
	) {
		issues.push({
			severity: 'warning',
			code: 'creo-momentary',
			message:
				'Momentary Creo spells that create lasting things must be Rituals—enable Ritual if this effect is permanent.',
		});
	}

	if (
		input.isGeneralGuideline &&
		core.baseLevel > 5 &&
		core.baseLevel % 5 !== 0
	) {
		issues.push({
			severity: 'warning',
			code: 'general-base-multiple-of-5',
			message:
				'General guideline base levels above 5 are normally multiples of 5.',
		});
	}

	const hasBlockingIssue = issues.some((issue) => issue.severity === 'error');

	// Formulaic Casting Total (matches rules.ts computeSpellCastingTotal)
	const magicalFocusBonus = input.applyMagicalFocus
		? core.lowestApplicableArt
		: 0;
	const potentMagicBonus =
		input.potentMagicBonus && input.potentMagicBonus > 0
			? Math.trunc(input.potentMagicBonus)
			: 0;
	const ritualAbilityBonus = isRitual
		? context.artesLiberales + context.philosophiae
		: 0;
	const unhalvedCastingTotal =
		core.effectiveTechniqueScore +
		core.effectiveFormScore +
		magicalFocusBonus +
		potentMagicBonus +
		context.stamina -
		context.encumbrance +
		context.auraModifier +
		context.totalPenalty +
		ritualAbilityBonus;
	const castingTotal =
		core.deficientDivisor > 1
			? Math.floor(unhalvedCastingTotal / core.deficientDivisor)
			: unhalvedCastingTotal;
	const autoCast = castingTotal >= finalLevel;

	// Basic Lab Total for inventing this spell (DE p. 259)
	const unhalvedLabTotal =
		context.intelligence +
		context.magicTheory +
		core.effectiveTechniqueScore +
		core.effectiveFormScore +
		magicalFocusBonus +
		potentMagicBonus +
		context.auraModifier;
	const labTotal =
		core.deficientDivisor > 1
			? Math.floor(unhalvedLabTotal / core.deficientDivisor)
			: unhalvedLabTotal;
	const labTotalMargin = labTotal - finalLevel;
	const seasonsToInvent =
		labTotalMargin > 0 ? Math.ceil(finalLevel / labTotalMargin) : null;

	return {
		baseLevel: core.baseLevel,
		baseRange: core.baseRange,
		baseDuration: core.baseDuration,
		baseTarget: core.baseTarget,
		range: core.range,
		duration: core.duration,
		target: core.target,
		rangeDeltaMag: core.rangeDeltaMag,
		durationDeltaMag: core.durationDeltaMag,
		targetDeltaMag: core.targetDeltaMag,
		additionalMagnitudes: core.additionalMagnitudes,
		totalMagnitudes: core.totalMagnitudes,
		rawFinalLevel: core.rawFinalLevel,
		ritualFloorApplied,
		finalLevel,
		finalMagnitude,

		mandatoryRitualReasons,
		mustBeRitual,
		isRitual,

		techniqueRequisites: core.techniqueRequisites,
		formRequisites: core.formRequisites,
		effectiveTechniqueScore: core.effectiveTechniqueScore,
		effectiveFormScore: core.effectiveFormScore,
		lowestApplicableArt: core.lowestApplicableArt,
		deficientArts: core.deficientArts,
		deficientDivisor: core.deficientDivisor,

		magicalFocusBonus,
		potentMagicBonus,
		ritualAbilityBonus,
		unhalvedCastingTotal,
		castingTotal,
		autoCast,
		unhalvedLabTotal,
		labTotal,
		labTotalMargin,
		seasonsToInvent,

		issues,
		hasBlockingIssue,
	};
}

export interface ModifiedSpellSnapshot {
	name: string;
	technique: Technique;
	form: Form;
	baseLevel: number;
	rangeName: string;
	durationName: string;
	targetName: string;
	additionalMagnitudes: number;
	isRitual: boolean;
	techniqueRequisites: readonly Technique[];
	formRequisites: readonly Form[];
	description: string;
}

export interface ModifiedSpellBaseline extends ModifiedSpellSnapshot {
	isGeneralSource: boolean;
	customRangeOption?: SpellParameterOption;
	customDurationOption?: SpellParameterOption;
	customTargetOption?: SpellParameterOption;
}

function matchCanonicalTechnique(raw: string): Technique | null {
	const lower = raw.trim().toLowerCase();
	return TECHNIQUES.find((t) => t.toLowerCase() === lower) ?? null;
}

function matchCanonicalForm(raw: string): Form | null {
	const lower = raw.trim().toLowerCase();
	return FORMS.find((f) => f.toLowerCase() === lower) ?? null;
}

function resolveParamWithCustom(
	rawName: string,
	rawMagnitude: number | null,
	standardOptions: readonly SpellParameterOption[],
	fallbackOption: SpellParameterOption,
): { name: string; customOption?: SpellParameterOption } {
	const trimmed = rawName.trim();
	if (!trimmed) {
		return { name: fallbackOption.name };
	}
	const existing = standardOptions.find(
		(opt) => opt.name.toLowerCase() === trimmed.toLowerCase(),
	);
	if (existing) {
		return { name: existing.name };
	}
	const customOption: SpellParameterOption = {
		name: trimmed,
		magnitude:
			rawMagnitude !== null && Number.isFinite(rawMagnitude)
				? Math.trunc(rawMagnitude)
				: 0,
	};
	return { name: customOption.name, customOption };
}

function defaultGeneralBaseLevel(
	isRitual: boolean,
	totalMagnitudes: number,
): number {
	if (!isRitual) {
		return 5;
	}
	if (totalMagnitudes <= 0) {
		return MIN_RITUAL_LEVEL;
	}
	const candidates = [1, 2, 3, 4, 5, 10, 15, 20];
	for (const candidate of candidates) {
		if (addMagnitudes(candidate, totalMagnitudes) >= MIN_RITUAL_LEVEL) {
			return candidate;
		}
	}
	return MIN_RITUAL_LEVEL;
}

/**
 * Builds the pre-populated Formulaic Spell Designer state from an indexed vault spell,
 * preserving non-standard Range/Duration/Target parameters and deriving an accurate
 * starting Base Level for General or unique-base spells.
 */
export function buildModifiedSpellBaseline(
	spell: SpellRef,
	description = '',
): ModifiedSpellBaseline {
	const technique: Technique =
		matchCanonicalTechnique(spell.technique) ?? 'Creo';
	const form: Form = matchCanonicalForm(spell.form) ?? 'Animal';

	const techniqueRequisites = Array.from(
		new Set(
			spell.techniqueRequisites
				.map(matchCanonicalTechnique)
				.filter((t): t is Technique => t !== null && t !== technique),
		),
	);
	const formRequisites = Array.from(
		new Set(
			spell.formRequisites
				.map(matchCanonicalForm)
				.filter((f): f is Form => f !== null && f !== form),
		),
	);

	const targetPool = getSpellTargets(technique, true);
	const rangeResolved = resolveParamWithCustom(
		spell.range,
		spell.rangeMagnitude,
		SPELL_RANGES,
		SPELL_RANGES[0]!,
	);
	const durationResolved = resolveParamWithCustom(
		spell.duration,
		spell.durationMagnitude,
		SPELL_DURATIONS,
		SPELL_DURATIONS[0]!,
	);
	const targetResolved = resolveParamWithCustom(
		spell.target,
		spell.targetMagnitude,
		targetPool,
		targetPool[0]!,
	);

	const rangeMag =
		rangeResolved.customOption?.magnitude ??
		findRangeOption(rangeResolved.name).magnitude;
	const durationMag =
		durationResolved.customOption?.magnitude ??
		findDurationOption(durationResolved.name, true).magnitude;
	const targetMag =
		targetResolved.customOption?.magnitude ??
		findTargetOption(targetResolved.name, technique, true).magnitude;

	let additionalMagnitudes =
		spell.additionalMagnitudes !== null &&
		Number.isFinite(spell.additionalMagnitudes)
			? Math.trunc(spell.additionalMagnitudes)
			: 0;

	const totalRdtAndAdd =
		spell.totalMagnitudes !== null && Number.isFinite(spell.totalMagnitudes)
			? Math.trunc(spell.totalMagnitudes)
			: rangeMag + durationMag + targetMag + additionalMagnitudes;

	let baseLevel: number;
	if (spell.baseLevel !== null && Number.isFinite(spell.baseLevel) && spell.baseLevel >= 1) {
		baseLevel = Math.trunc(spell.baseLevel);
		// If a custom spell note omitted additional_magnitudes, infer residual magnitudes to match level
		if (
			spell.additionalMagnitudes === null &&
			spell.level !== null &&
			Number.isFinite(spell.level)
		) {
			const rdtOnly = rangeMag + durationMag + targetMag;
			const targetLvl = Math.trunc(spell.level);
			for (let delta = -10; delta <= 20; delta++) {
				if (addMagnitudes(baseLevel, rdtOnly + delta) === targetLvl) {
					additionalMagnitudes = delta;
					break;
				}
			}
		}
	} else if (spell.isGeneral) {
		baseLevel = defaultGeneralBaseLevel(spell.ritual, totalRdtAndAdd);
	} else if (spell.level !== null && Number.isFinite(spell.level)) {
		baseLevel = addMagnitudes(Math.trunc(spell.level), -totalRdtAndAdd);
	} else {
		baseLevel = 1;
	}

	return {
		name: spell.name.trim(),
		technique,
		form,
		baseLevel,
		rangeName: rangeResolved.name,
		durationName: durationResolved.name,
		targetName: targetResolved.name,
		additionalMagnitudes,
		isRitual: spell.ritual,
		techniqueRequisites,
		formRequisites,
		description: description.trim(),
		isGeneralSource: spell.isGeneral,
		...(rangeResolved.customOption
			? { customRangeOption: rangeResolved.customOption }
			: {}),
		...(durationResolved.customOption
			? { customDurationOption: durationResolved.customOption }
			: {}),
		...(targetResolved.customOption
			? { customTargetOption: targetResolved.customOption }
			: {}),
	};
}

function sameSortedStrings(
	a: readonly string[],
	b: readonly string[],
): boolean {
	if (a.length !== b.length) {
		return false;
	}
	const sa = [...a].sort();
	const sb = [...b].sort();
	return sa.every((val, idx) => val === sb[idx]);
}

function normalizeDescriptionText(text: string): string {
	return text.replace(/\r\n/g, '\n').trim();
}

/**
 * Returns true when the user has modified any spell property relative to the original
 * spell baseline. For General guideline source spells, changing only `baseLevel`
 * without altering any other definition field is treated as selecting a level of the
 * original spell rather than creating a new spell copy.
 */
export function hasModifiedSpellChanged(
	baseline: ModifiedSpellBaseline,
	current: ModifiedSpellSnapshot,
): boolean {
	if (baseline.name.trim() !== current.name.trim()) return true;
	if (baseline.technique !== current.technique) return true;
	if (baseline.form !== current.form) return true;
	if (!baseline.isGeneralSource && baseline.baseLevel !== current.baseLevel) {
		return true;
	}
	if (baseline.rangeName !== current.rangeName) return true;
	if (baseline.durationName !== current.durationName) return true;
	if (baseline.targetName !== current.targetName) return true;
	if (baseline.additionalMagnitudes !== current.additionalMagnitudes) {
		return true;
	}
	if (baseline.isRitual !== current.isRitual) return true;
	if (
		!sameSortedStrings(
			baseline.techniqueRequisites,
			current.techniqueRequisites,
		)
	) {
		return true;
	}
	if (!sameSortedStrings(baseline.formRequisites, current.formRequisites)) {
		return true;
	}
	if (
		normalizeDescriptionText(baseline.description) !==
		normalizeDescriptionText(current.description)
	) {
		return true;
	}
	return false;
}

/**
 * Suggests a concise disambiguated spell name when a modified copy still uses
 * the original spell's name and collides with an existing note.
 */
export function suggestModifiedSpellName(
	baseline: ModifiedSpellBaseline,
	current: ModifiedSpellSnapshot,
): string {
	const baseName = current.name.trim() || baseline.name.trim() || 'Custom Spell';
	const changedLabels: string[] = [];
	if (current.rangeName !== baseline.rangeName) {
		changedLabels.push(current.rangeName);
	}
	if (current.durationName !== baseline.durationName) {
		changedLabels.push(current.durationName);
	}
	if (current.targetName !== baseline.targetName) {
		changedLabels.push(current.targetName);
	}
	if (changedLabels.length > 0 && changedLabels.length <= 2) {
		return `${baseName} (${changedLabels.join(', ')})`;
	}
	if (current.technique !== baseline.technique || current.form !== baseline.form) {
		return `${baseName} (${current.technique.slice(0, 2)}${current.form.slice(0, 2)})`;
	}
	return `${baseName} (Variant)`;
}
