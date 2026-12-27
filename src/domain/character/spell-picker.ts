import type { SpellRef } from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';
import { FORMS, TECHNIQUES, type Form, type Technique } from '../shared/types';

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
	isCustom: boolean;
	spell?: SpellRef;
}

export interface SpellPickerResult {
	options: SpellPickerOption[];
	matchedCount: number;
	totalCount: number;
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

export function formatSpellArtsBadge(spell: SpellRef): string {
	const arts =
		spell.arts.trim() ||
		[spell.technique, spell.form]
			.map((part) => part.trim())
			.filter(Boolean)
			.join(' ');
	if (!arts) {
		return spell.level > 0 ? String(spell.level) : '';
	}
	return `${arts} ${spell.level}`;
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

export function buildSpellSearchText(spell: SpellRef): string {
	return [
		spell.name,
		...spell.aliases,
		spell.arts,
		spell.technique,
		spell.form,
		...spell.techniqueRequisites,
		...spell.formRequisites,
		String(spell.level),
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
