import type { AbilityRef } from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';
import {
	parseAbilityGroupTemplate,
	stripAbilityGroupParens,
	type AbilityGroupTemplate,
} from './ability-groups';

export interface AbilityPickerFilters {
	query: string;
	type: string;
}

export interface AbilitySearchMatch {
	score: number;
}

export type AbilitySearchScorer = (text: string) => AbilitySearchMatch | null;

export type AbilityScorerFactory = (query: string) => AbilitySearchScorer;

export interface AbilityPickerOption {
	ref: string;
	label: string;
	abilityType: string;
	specialties: string[];
	untrained: boolean;
	subtitle: string;
	isCustom: boolean;
	groupTemplate: AbilityGroupTemplate | null;
	detail?: string;
	item?: AbilityRef;
}

export interface AbilityPickerResult {
	options: AbilityPickerOption[];
	matchedCount: number;
	totalCount: number;
}

const CANONICAL_ABILITY_TYPE_ORDER: readonly string[] = [
	'general',
	'academic',
	'martial',
	'arcane',
	'supernatural',
];

const DEFAULT_FALLBACK_ABILITY_TYPES: readonly string[] = [
	'General',
	'Academic',
	'Martial',
	'Arcane',
	'Supernatural',
];

/** Returns true when an Ability reference is the Lords of Men Crossbow ability. */
export function isLordsOfMenCrossbowAbility(item: AbilityRef): boolean {
	const nameLower = item.name.trim().toLowerCase();
	return (
		(nameLower === 'crossbow' || nameLower === 'crossbows') &&
		(item.source?.toLowerCase().startsWith('lords of men') ?? false)
	);
}

/**
 * Normalizes an ability type string, defaulting empty values to `'General'`.
 */
export function normalizeAbilityType(
	raw: string | null | undefined,
): string {
	const trimmed = (raw ?? '').trim();
	return trimmed.length > 0 ? trimmed : 'General';
}

/**
 * Extracts distinct ability type labels present in the indexed vault notes,
 * ordered canonically (General, Academic, Martial, Arcane, Supernatural)
 * followed alphabetically by any custom homebrew types.
 */
export function extractAbilityTypes(items: readonly AbilityRef[]): string[] {
	const byLower = new Map<string, string>();
	for (const item of items) {
		const label = normalizeAbilityType(item.abilityType);
		const lower = label.toLowerCase();
		if (!byLower.has(lower)) {
			byLower.set(lower, label);
		}
	}

	if (byLower.size === 0) {
		return [...DEFAULT_FALLBACK_ABILITY_TYPES];
	}

	return Array.from(byLower.entries())
		.sort(([aLower, aLabel], [bLower, bLabel]) => {
			const aRank = CANONICAL_ABILITY_TYPE_ORDER.indexOf(aLower);
			const bRank = CANONICAL_ABILITY_TYPE_ORDER.indexOf(bLower);
			if (aRank !== -1 && bRank !== -1) return aRank - bRank;
			if (aRank !== -1) return -1;
			if (bRank !== -1) return 1;
			return aLabel.localeCompare(bLabel);
		})
		.map(([, label]) => label);
}

/**
 * Builds the searchable text for an indexed Ability note, covering its name,
 * aliases, ability type, suggested specialties, and untrained status.
 */
export function buildAbilitySearchText(item: AbilityRef): string {
	const plainName = stripAbilityGroupParens(item.name);
	return [
		item.name,
		...(plainName !== item.name ? [plainName] : []),
		...item.aliases,
		normalizeAbilityType(item.abilityType),
		...item.specialties,
		...(item.untrained ? ['untrained'] : []),
	]
		.filter(Boolean)
		.join(' ');
}

export function toAbilityPickerOption(
	item: AbilityRef,
	formatRef?: (item: AbilityRef) => string,
): AbilityPickerOption {
	const abilityType = normalizeAbilityType(item.abilityType);
	return {
		ref: formatRef ? formatRef(item) : formatWikilink(item.basename, item.name),
		label: item.name,
		abilityType,
		specialties: item.specialties,
		untrained: item.untrained,
		subtitle: item.specialties.slice(0, 4).join(', '),
		isCustom: false,
		groupTemplate: parseAbilityGroupTemplate(item.name),
		item,
	};
}

function defaultTokenScore(
	item: AbilityRef,
	tokens: readonly string[],
): number | null {
	const haystack = buildAbilitySearchText(item).toLowerCase();
	for (const token of tokens) {
		if (!haystack.includes(token)) {
			return null;
		}
	}
	const nameLower = item.name.toLowerCase();
	const joined = tokens.join(' ');
	if (nameLower === joined) return 100;
	if (nameLower.startsWith(joined)) return 50;
	if (nameLower.includes(joined)) return 25;
	return 0;
}

/**
 * Filters indexed vault Abilities by ability type and search query, ranking
 * matches with an optional fuzzy scorer and appending a custom fallback entry
 * when no exact name match exists.
 */
export function filterAndRankAbilities(
	items: readonly AbilityRef[],
	filters: AbilityPickerFilters,
	createScorer?: AbilityScorerFactory,
	formatRef?: (item: AbilityRef) => string,
): AbilityPickerResult {
	const normType = filters.type.trim().toLowerCase();
	const trimmedQuery = filters.query.trim();

	const filtered = normType
		? items.filter(
				(item) => normalizeAbilityType(item.abilityType).toLowerCase() === normType,
			)
		: items;

	let matchedItems: AbilityRef[];
	if (!trimmedQuery) {
		matchedItems = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
	} else if (createScorer) {
		const scorer = createScorer(trimmedQuery);
		const scored: { item: AbilityRef; score: number }[] = [];
		for (const item of filtered) {
			const nameMatch = scorer(item.name);
			const fullMatch = scorer(buildAbilitySearchText(item));
			if (!nameMatch && !fullMatch) {
				continue;
			}
			const score =
				nameMatch && fullMatch
					? Math.max(nameMatch.score, fullMatch.score)
					: (nameMatch ?? fullMatch)!.score;
			scored.push({ item, score });
		}
		scored.sort((a, b) => {
			if (b.score !== a.score) {
				return b.score - a.score;
			}
			return a.item.name.localeCompare(b.item.name);
		});
		matchedItems = scored.map(({ item }) => item);
	} else {
		const tokens = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean);
		const scored: { item: AbilityRef; score: number }[] = [];
		for (const item of filtered) {
			const score = defaultTokenScore(item, tokens);
			if (score !== null) {
				scored.push({ item, score });
			}
		}
		scored.sort((a, b) => {
			if (b.score !== a.score) {
				return b.score - a.score;
			}
			return a.item.name.localeCompare(b.item.name);
		});
		matchedItems = scored.map(({ item }) => item);
	}

	const options = matchedItems.map((item) =>
		toAbilityPickerOption(item, formatRef),
	);
	if (trimmedQuery.length > 0) {
		const lowerQuery = trimmedQuery.toLowerCase();
		const hasExact = options.some(
			(opt) =>
				opt.label.toLowerCase() === lowerQuery ||
				stripAbilityGroupParens(opt.label).toLowerCase() === lowerQuery,
		);
		if (!hasExact) {
			options.push({
				ref: formatWikilink(trimmedQuery),
				label: trimmedQuery,
				abilityType: '',
				specialties: [],
				untrained: false,
				subtitle: 'Add custom ability',
				isCustom: true,
				groupTemplate: parseAbilityGroupTemplate(trimmedQuery),
			});
		}
	}

	return {
		options,
		matchedCount: matchedItems.length,
		totalCount: items.length,
	};
}
