import type { GuidelineRef } from '../../vault/reference-types';
import {
	FORMS,
	FORM_ABBREVIATIONS,
	TECHNIQUES,
	formatTeFoCode,
	type Art,
	type Form,
	type Technique,
} from '../shared/types';
import type { DerivedCharacterSummary, DerivedSpell } from './types';

export type TeFoKey = `${Technique}:${Form}`;

export interface TeFoCastingStats {
	technique: Technique;
	form: Form;
	code: string;
	techniqueScore: number;
	formScore: number;
	stamina: number;
	encumbrance: number;
	woundPenalty: number;
	fatiguePenalty: number;
	totalPenalty: number;
	auraModifier: number;
	unhalvedTotal: number;
	isDeficient: boolean;
	deficientArts: Art[];
	deficientDivisor: number;
	isUnconscious: boolean;
	isIncapacitated: boolean;
	canCastNoFatigue: boolean;
	canCastFatigue: boolean;
	diedneMagic: boolean;
	ceremonialSpontaneous: boolean;
	baseCastingTotal: number;
	spontaneousNoFatigue: number | null;
	spontaneousFatigueBase: number | null;
}

export interface TeFoTechniqueSection {
	key: TeFoKey;
	stats: TeFoCastingStats;
	spells: DerivedSpell[];
}

export interface TeFoFormGroup {
	form: Form;
	formAbbr: string;
	formScore: number;
	isDeficient: boolean;
	totalSpells: number;
	techniques: TeFoTechniqueSection[];
}

export interface GroupedSpellsResult {
	groups: TeFoFormGroup[];
	unresolved: DerivedSpell[];
}

export interface SpellGroupingFilters {
	query: string;
	techFilter: string;
	formFilter: string;
	hideEmpty: boolean;
}

function matchCanonicalTechnique(raw: string): Technique | null {
	const lower = raw.trim().toLowerCase();
	if (!lower) {
		return null;
	}
	for (const tech of TECHNIQUES) {
		if (tech.toLowerCase() === lower) {
			return tech;
		}
	}
	return null;
}

function matchCanonicalForm(raw: string): Form | null {
	const lower = raw.trim().toLowerCase();
	if (!lower) {
		return null;
	}
	for (const form of FORMS) {
		if (form.toLowerCase() === lower) {
			return form;
		}
	}
	return null;
}

function spellMatchesQuery(spell: DerivedSpell, normalizedQuery: string): boolean {
	if (!normalizedQuery) {
		return true;
	}
	const haystack = [
		spell.displayName,
		spell.arts,
		spell.technique,
		spell.form,
		spell.notes ?? '',
		spell.masteryAbilities.join(' '),
	]
		.join(' ')
		.toLowerCase();
	return haystack.includes(normalizedQuery);
}

/**
 * Computes Base Casting Total and Spontaneous Casting summaries for a canonical Technique/Form pair,
 * following Ars Magica Definitive Edition:
 * - Casting Score = Technique + Form + Stamina - Encumbrance + Aura + Wound/Fatigue Penalties
 * - Deficient Arts stack per Art (`÷ 2^deficientArts.length`, DE p. 125)
 * - Respects Difficult / Weak / Ceremonial Spontaneous Magic and Diedne Magic
 */
export function computeTeFoCastingStats(
	technique: Technique,
	form: Form,
	derived: Pick<DerivedCharacterSummary, 'arts' | 'characteristics'> &
		Partial<
			Pick<
				DerivedCharacterSummary,
				'combat' | 'wounds' | 'fatigue' | 'totalPenalty' | 'castingTraits'
			>
		>,
	auraModifier: number,
): TeFoCastingStats {
	const techInfo = derived.arts[technique];
	const formInfo = derived.arts[form];
	const techniqueScore = techInfo.effectiveScore;
	const formScore = formInfo.effectiveScore;
	const stamina = derived.characteristics.sta.effectiveScore;
	const encumbrance = derived.combat?.encumbrance ?? 0;
	const woundPenalty = derived.wounds?.penalty ?? 0;
	const isUnconscious = derived.fatigue?.isUnconscious ?? false;
	const isIncapacitated = derived.wounds?.isIncapacitated ?? false;
	const fatiguePenalty = isUnconscious ? 0 : (derived.fatigue?.penalty ?? 0);
	const totalPenalty = derived.totalPenalty ?? woundPenalty + fatiguePenalty;

	const traits = derived.castingTraits;
	const diedneMagic = traits?.diedneMagic ?? false;
	const difficultSpontaneous = traits?.difficultSpontaneous ?? false;
	const weakSpontaneous = traits?.weakSpontaneous ?? false;
	const ceremonialSpontaneous = traits?.ceremonialSpontaneous ?? false;

	const deficientArts: Art[] = [];
	if (techInfo.isDeficient) {
		deficientArts.push(technique);
	}
	if (formInfo.isDeficient) {
		deficientArts.push(form);
	}
	const isDeficient = deficientArts.length > 0;
	const deficientDivisor = isDeficient ? 2 ** deficientArts.length : 1;

	const unhalvedTotal =
		techniqueScore +
		formScore +
		stamina -
		encumbrance +
		auraModifier +
		totalPenalty;
	const baseCastingTotal =
		deficientDivisor > 1
			? Math.floor(unhalvedTotal / deficientDivisor)
			: unhalvedTotal;

	const canAct = !isUnconscious && !isIncapacitated;
	const canCastNoFatigue = canAct && !difficultSpontaneous;
	const canCastFatigue = canAct && !weakSpontaneous;

	const spontaneousNoFatigue = canCastNoFatigue
		? Math.max(0, Math.floor(baseCastingTotal / 5))
		: null;
	const diedneFatigueBonus = diedneMagic
		? Math.min(techniqueScore, formScore)
		: 0;
	const spontaneousFatigueBase = canCastFatigue
		? Math.max(
				0,
				Math.floor(
					(unhalvedTotal + diedneFatigueBonus) / (2 * deficientDivisor),
				),
			)
		: null;

	return {
		technique,
		form,
		code: formatTeFoCode(technique, form),
		techniqueScore,
		formScore,
		stamina,
		encumbrance,
		woundPenalty,
		fatiguePenalty,
		totalPenalty,
		auraModifier,
		unhalvedTotal,
		isDeficient,
		deficientArts,
		deficientDivisor,
		isUnconscious,
		isIncapacitated,
		canCastNoFatigue,
		canCastFatigue,
		diedneMagic,
		ceremonialSpontaneous,
		baseCastingTotal,
		spontaneousNoFatigue,
		spontaneousFatigueBase,
	};
}

function normalizeGuidelineLabel(raw: string): string {
	return raw.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Finds the matching spell guidelines note for a canonical Technique/Form pair,
 * checking explicit frontmatter fields first, then TeFo code, then normalized note name.
 */
export function findGuidelineForTeFo(
	guidelines: readonly GuidelineRef[],
	technique: Technique,
	form: Form,
): GuidelineRef | undefined {
	const techLower = technique.toLowerCase();
	const formLower = form.toLowerCase();
	const codeLower = formatTeFoCode(technique, form).toLowerCase();

	const byTechForm = guidelines.find(
		(g) =>
			g.technique.trim().toLowerCase() === techLower &&
			g.form.trim().toLowerCase() === formLower,
	);
	if (byTechForm) {
		return byTechForm;
	}

	const byArtsCode = guidelines.find(
		(g) => g.arts.trim().toLowerCase() === codeLower,
	);
	if (byArtsCode) {
		return byArtsCode;
	}

	const expectedNames = new Set([
		`${techLower} ${formLower} guidelines`,
		`${techLower} ${formLower} guideline`,
		`${techLower} ${formLower}`,
	]);

	return guidelines.find(
		(g) =>
			expectedNames.has(normalizeGuidelineLabel(g.name)) ||
			expectedNames.has(normalizeGuidelineLabel(g.basename)),
	);
}

/**
 * Groups derived spells into top-level Form sections (`Animal` -> `Vim`) with
 * Technique headers (`Creo` -> `Rego`) inside each Form, applying filters and `hideEmpty`.
 */
export function groupSpellsByForm(
	derived: DerivedCharacterSummary,
	auraModifier: number,
	filters: SpellGroupingFilters,
): GroupedSpellsResult {
	const normalizedQuery = filters.query.trim().toLowerCase();
	const normalizedTechFilter = filters.techFilter.trim().toLowerCase();
	const normalizedFormFilter = filters.formFilter.trim().toLowerCase();

	const buckets = new Map<TeFoKey, DerivedSpell[]>();
	const unresolved: DerivedSpell[] = [];

	for (const spell of derived.spells) {
		const tech = matchCanonicalTechnique(spell.technique);
		const form = matchCanonicalForm(spell.form);

		if (!tech || !form) {
			if (
				normalizedTechFilter &&
				spell.technique.trim().toLowerCase() !== normalizedTechFilter
			) {
				continue;
			}
			if (
				normalizedFormFilter &&
				spell.form.trim().toLowerCase() !== normalizedFormFilter
			) {
				continue;
			}
			if (spellMatchesQuery(spell, normalizedQuery)) {
				unresolved.push(spell);
			}
			continue;
		}

		if (!spellMatchesQuery(spell, normalizedQuery)) {
			continue;
		}

		const key: TeFoKey = `${tech}:${form}`;
		const list = buckets.get(key);
		if (list) {
			list.push(spell);
		} else {
			buckets.set(key, [spell]);
		}
	}

	const groups: TeFoFormGroup[] = [];

	for (const form of FORMS) {
		if (normalizedFormFilter && form.toLowerCase() !== normalizedFormFilter) {
			continue;
		}

		const visibleTechniques: TeFoTechniqueSection[] = [];
		let totalSpells = 0;

		for (const technique of TECHNIQUES) {
			if (
				normalizedTechFilter &&
				technique.toLowerCase() !== normalizedTechFilter
			) {
				continue;
			}

			const key: TeFoKey = `${technique}:${form}`;
			const spells = buckets.get(key) ?? [];
			const stats = computeTeFoCastingStats(
				technique,
				form,
				derived,
				auraModifier,
			);

			if (filters.hideEmpty) {
				if (spells.length === 0) {
					continue;
				}
			} else if (normalizedQuery && spells.length === 0) {
				const tefoHaystack =
					`${technique} ${form} ${stats.code}`.toLowerCase();
				if (!tefoHaystack.includes(normalizedQuery)) {
					continue;
				}
			}

			totalSpells += spells.length;
			visibleTechniques.push({ key, stats, spells });
		}

		if (visibleTechniques.length === 0) {
			continue;
		}

		const formInfo = derived.arts[form];
		groups.push({
			form,
			formAbbr: FORM_ABBREVIATIONS[form],
			formScore: formInfo.effectiveScore,
			isDeficient: formInfo.isDeficient,
			totalSpells,
			techniques: visibleTechniques,
		});
	}

	return { groups, unresolved };
}
