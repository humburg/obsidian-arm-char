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
	auraModifier: number;
	unhalvedTotal: number;
	isDeficient: boolean;
	deficientArts: Art[];
	baseCastingTotal: number;
	spontaneousNoFatigue: number;
	spontaneousFatigueBase: number;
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
 * including Stamina, session Aura modifier, and Deficient Art halving (applied once).
 */
export function computeTeFoCastingStats(
	technique: Technique,
	form: Form,
	derived: Pick<DerivedCharacterSummary, 'arts' | 'characteristics'>,
	auraModifier: number,
): TeFoCastingStats {
	const techInfo = derived.arts[technique];
	const formInfo = derived.arts[form];
	const techniqueScore = techInfo.effectiveScore;
	const formScore = formInfo.effectiveScore;
	const stamina = derived.characteristics.sta.effectiveScore;

	const deficientArts: Art[] = [];
	if (techInfo.isDeficient) {
		deficientArts.push(technique);
	}
	if (formInfo.isDeficient) {
		deficientArts.push(form);
	}
	const isDeficient = deficientArts.length > 0;

	const unhalvedTotal = techniqueScore + formScore + stamina + auraModifier;
	const baseCastingTotal = isDeficient
		? Math.floor(unhalvedTotal / 2)
		: unhalvedTotal;

	return {
		technique,
		form,
		code: formatTeFoCode(technique, form),
		techniqueScore,
		formScore,
		stamina,
		auraModifier,
		unhalvedTotal,
		isDeficient,
		deficientArts,
		baseCastingTotal,
		spontaneousNoFatigue: Math.floor(baseCastingTotal / 5),
		spontaneousFatigueBase: Math.floor(baseCastingTotal / 2),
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
