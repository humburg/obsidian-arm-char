import type { SpellRef } from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';
import { FORMS, TECHNIQUES, type Form, type Technique } from '../shared/types';
import { formatSigned } from './rules';
import { addMagnitudes } from './spell-design';
import type { PotentMagicTier } from './types';

export interface SpellPickerFilters {
	query: string;
	technique: string;
	form: string;
}

export interface SpellSearchMatch {
	score: number;
}

export type SpellSearchScorer = (text: string) => SpellSearchMatch | null;

export type SpellScorerFactory = (query: string) => SpellSearchScorer;

export interface SpellPickerOption {
	ref: string;
	label: string;
	artsBadge: string;
	subtitle: string;
	ritual: boolean;
	isGeneral: boolean;
	isCustom: boolean;
	spell?: SpellRef;
}

export interface SpellPickerSelection {
	option: SpellPickerOption;
	level?: number;
	magicalFocus?: boolean;
	potentMagic?: PotentMagicTier;
}

export interface SpellPickerResult {
	options: SpellPickerOption[];
	matchedCount: number;
	totalCount: number;
}

export interface GeneralSpellCapContext {
	maxAllowedLevel: number;
	formulaText?: string;
}

export interface GeneralSpellLevelEvaluation {
	valid: boolean;
	inputLevel: number | null;
	appliedMagnitudes: number;
	totalLevel: number | null;
	isRitual: boolean;
	autoRitual: boolean;
	exceedsMaxLevel: boolean;
	error: string | null;
	warnings: string[];
}

/**
 * Normalizes an arbitrary string to a canonical Technique or empty string.
 */
export function normalizeTechniqueFilter(raw: string): Technique | '' {
	const lower = raw.trim().toLowerCase();
	if (!lower) {
		return '';
	}
	for (const tech of TECHNIQUES) {
		if (tech.toLowerCase() === lower) {
			return tech;
		}
	}
	return '';
}

/**
 * Normalizes an arbitrary string to a canonical Form or empty string.
 */
export function normalizeFormFilter(raw: string): Form | '' {
	const lower = raw.trim().toLowerCase();
	if (!lower) {
		return '';
	}
	for (const form of FORMS) {
		if (form.toLowerCase() === lower) {
			return form;
		}
	}
	return '';
}

export function formatSpellArtsLabel(spell: SpellRef): string {
	return (
		spell.arts.trim() ||
		[spell.technique, spell.form]
			.map((part) => part.trim())
			.filter(Boolean)
			.join(' ')
	);
}

export function formatSpellArtsBadge(spell: SpellRef): string {
	const arts = formatSpellArtsLabel(spell);
	const levelText = spell.isGeneral
		? 'Gen'
		: spell.level !== null
			? String(spell.level)
			: '';
	if (!arts) {
		return levelText;
	}
	return levelText ? `${arts} ${levelText}` : arts;
}

export function formatSpellPickerSubtitle(spell: SpellRef): string {
	const parts: string[] = [];
	const rdt = [spell.range, spell.duration, spell.target]
		.map((part) => part.trim())
		.filter(Boolean)
		.join(' / ');
	if (rdt) {
		parts.push(rdt);
	}
	const requisites = [...spell.techniqueRequisites, ...spell.formRequisites]
		.map((req) => req.trim())
		.filter(Boolean);
	if (requisites.length > 0) {
		parts.push(`Req: ${requisites.join(', ')}`);
	}
	return parts.join(' · ');
}

export function getSpellTotalMagnitudes(spell: SpellRef): number {
	if (spell.totalMagnitudes !== null && Number.isFinite(spell.totalMagnitudes)) {
		return Math.trunc(spell.totalMagnitudes);
	}
	return Math.trunc(
		(spell.rangeMagnitude ?? 0) +
			(spell.durationMagnitude ?? 0) +
			(spell.targetMagnitude ?? 0) +
			(spell.additionalMagnitudes ?? 0),
	);
}

export function formatSpellMagnitudeBreakdown(spell: SpellRef): string {
	const parts: string[] = [];
	if (spell.rangeMagnitude) {
		parts.push(`${formatSigned(spell.rangeMagnitude)} ${spell.range || 'Range'}`);
	}
	if (spell.durationMagnitude) {
		parts.push(
			`${formatSigned(spell.durationMagnitude)} ${spell.duration || 'Duration'}`,
		);
	}
	if (spell.targetMagnitude) {
		parts.push(
			`${formatSigned(spell.targetMagnitude)} ${spell.target || 'Target'}`,
		);
	}
	if (spell.additionalMagnitudes) {
		parts.push(`${formatSigned(spell.additionalMagnitudes)} additional`);
	}
	return parts.join(', ');
}

export function getDefaultGeneralSpellInputLevel(
	spell: SpellRef,
	includeRdtMagnitudes: boolean,
): number {
	const totalMagnitudes = includeRdtMagnitudes
		? getSpellTotalMagnitudes(spell)
		: 0;
	if (!spell.ritual) {
		return 5;
	}
	if (totalMagnitudes <= 0) {
		return 20;
	}
	const candidates = [1, 2, 3, 4, 5, 10, 15, 20];
	for (const candidate of candidates) {
		if (addMagnitudes(candidate, totalMagnitudes) >= 20) {
			return candidate;
		}
	}
	return 20;
}

/**
 * Evaluates a user's desired level input for a General guideline spell, applying
 * R/D/T magnitudes when enabled and computing non-blocking ArM5 warnings and
 * automatic Ritual tagging (> Level 50) against the total spell level.
 */
export function evaluateGeneralSpellLevel(
	spell: SpellRef,
	rawInput: string,
	includeRdtMagnitudes: boolean,
	capContext?: GeneralSpellCapContext | null,
): GeneralSpellLevelEvaluation {
	const appliedMagnitudes = includeRdtMagnitudes
		? getSpellTotalMagnitudes(spell)
		: 0;
	const trimmed = rawInput.trim();
	if (!/^\d+$/.test(trimmed)) {
		return {
			valid: false,
			inputLevel: null,
			appliedMagnitudes,
			totalLevel: null,
			isRitual: spell.ritual,
			autoRitual: false,
			exceedsMaxLevel: false,
			error: 'Enter a whole number of 1 or higher.',
			warnings: [],
		};
	}

	const inputLevel = Number.parseInt(trimmed, 10);
	if (!Number.isSafeInteger(inputLevel) || inputLevel < 1) {
		return {
			valid: false,
			inputLevel: null,
			appliedMagnitudes,
			totalLevel: null,
			isRitual: spell.ritual,
			autoRitual: false,
			exceedsMaxLevel: false,
			error: 'Enter a whole number of 1 or higher.',
			warnings: [],
		};
	}

	const totalLevel =
		appliedMagnitudes !== 0
			? addMagnitudes(inputLevel, appliedMagnitudes)
			: inputLevel;
	const autoRitual = !spell.ritual && totalLevel > 50;
	const isRitual = spell.ritual || totalLevel > 50;
	const exceedsMaxLevel =
		capContext !== undefined &&
		capContext !== null &&
		totalLevel > capContext.maxAllowedLevel;
	const warnings: string[] = [];

	if (exceedsMaxLevel && capContext) {
		const formulaDetail = capContext.formulaText
			? ` (${capContext.formulaText})`
			: '';
		warnings.push(
			`Total level ${totalLevel} exceeds apprenticeship maximum of ${capContext.maxAllowedLevel}${formulaDetail}.`,
		);
	}
	if (isRitual && totalLevel < 20) {
		warnings.push(
			`Ritual spells are normally at least level 20 (total level is ${totalLevel}).`,
		);
	}
	if (totalLevel > 5 && totalLevel % 5 !== 0) {
		warnings.push(
			`Spell levels above 5 are normally multiples of 5 (total level is ${totalLevel}).`,
		);
	}
	if (autoRitual) {
		warnings.push(
			`Total level ${totalLevel} is above 50, so this spell will be tagged as a ritual.`,
		);
	}

	return {
		valid: true,
		inputLevel,
		appliedMagnitudes,
		totalLevel,
		isRitual,
		autoRitual,
		exceedsMaxLevel,
		error: null,
		warnings,
	};
}

export function buildSpellSearchText(spell: SpellRef): string {
	return [
		spell.name,
		...spell.aliases,
		spell.arts,
		spell.technique,
		spell.form,
		...spell.techniqueRequisites,
		...spell.formRequisites,
		spell.isGeneral
			? 'general gen'
			: spell.level !== null
				? String(spell.level)
				: '',
		spell.range,
		spell.duration,
		spell.target,
		spell.ritual ? 'ritual' : '',
	]
		.filter(Boolean)
		.join(' ');
}

function toSpellPickerOption(spell: SpellRef): SpellPickerOption {
	return {
		ref: formatWikilink(spell.basename, spell.name),
		label: spell.name,
		artsBadge: formatSpellArtsBadge(spell),
		subtitle: formatSpellPickerSubtitle(spell),
		ritual: spell.ritual,
		isGeneral: spell.isGeneral,
		isCustom: false,
		spell,
	};
}

function defaultTokenScore(spell: SpellRef, tokens: string[]): number | null {
	const haystack = buildSpellSearchText(spell).toLowerCase();
	for (const token of tokens) {
		if (!haystack.includes(token)) {
			return null;
		}
	}

	const nameLower = spell.name.toLowerCase();
	const joined = tokens.join(' ');
	if (nameLower === joined) {
		return 100;
	}
	if (nameLower.startsWith(joined)) {
		return 50;
	}
	if (nameLower.includes(joined)) {
		return 25;
	}
	return 0;
}

/**
 * Filters indexed vault spells by Technique, Form, and free-text query,
 * optionally ranking matches with a fuzzy scorer (such as Obsidian's `prepareFuzzySearch`)
 * and appending a custom spell entry fallback when no exact name matches.
 */
export function filterAndRankSpells(
	spells: readonly SpellRef[],
	filters: SpellPickerFilters,
	createScorer?: SpellScorerFactory,
): SpellPickerResult {
	const normalizedTech = filters.technique.trim().toLowerCase();
	const normalizedForm = filters.form.trim().toLowerCase();
	const trimmedQuery = filters.query.trim();

	const filtered = spells.filter((spell) => {
		if (
			normalizedTech &&
			spell.technique.trim().toLowerCase() !== normalizedTech
		) {
			return false;
		}
		if (
			normalizedForm &&
			spell.form.trim().toLowerCase() !== normalizedForm
		) {
			return false;
		}
		return true;
	});

	let matchedSpells: SpellRef[];
	if (!trimmedQuery) {
		matchedSpells = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
	} else if (createScorer) {
		const scorer = createScorer(trimmedQuery);
		const scored: { spell: SpellRef; score: number }[] = [];
		for (const spell of filtered) {
			const nameMatch = scorer(spell.name);
			const fullMatch = scorer(buildSpellSearchText(spell));
			if (!nameMatch && !fullMatch) {
				continue;
			}
			const score =
				nameMatch && fullMatch
					? Math.max(nameMatch.score, fullMatch.score)
					: (nameMatch ?? fullMatch)!.score;
			scored.push({ spell, score });
		}
		scored.sort((a, b) => {
			if (b.score !== a.score) {
				return b.score - a.score;
			}
			return a.spell.name.localeCompare(b.spell.name);
		});
		matchedSpells = scored.map((entry) => entry.spell);
	} else {
		const tokens = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean);
		const scored: { spell: SpellRef; score: number }[] = [];
		for (const spell of filtered) {
			const score = defaultTokenScore(spell, tokens);
			if (score !== null) {
				scored.push({ spell, score });
			}
		}
		scored.sort((a, b) => {
			if (b.score !== a.score) {
				return b.score - a.score;
			}
			return a.spell.name.localeCompare(b.spell.name);
		});
		matchedSpells = scored.map((entry) => entry.spell);
	}

	const options = matchedSpells.map(toSpellPickerOption);
	if (trimmedQuery.length > 0) {
		const lowerQuery = trimmedQuery.toLowerCase();
		const hasExact = options.some(
			(option) => option.label.toLowerCase() === lowerQuery,
		);
		if (!hasExact) {
			options.push({
				ref: formatWikilink(trimmedQuery),
				label: trimmedQuery,
				artsBadge: '',
				subtitle: 'Add custom spell',
				ritual: false,
				isGeneral: false,
				isCustom: true,
			});
		}
	}

	return {
		options,
		matchedCount: matchedSpells.length,
		totalCount: spells.length,
	};
}
