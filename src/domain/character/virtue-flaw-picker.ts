import {
	getVirtueFlawCosts,
	getVirtueFlawTypeInfo,
} from '../../vault/frontmatter-parsers';
import type { FlawRef, VirtueRef } from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';

export type VirtueFlawKind = 'virtue' | 'flaw';

export type VirtueFlawRef = VirtueRef | FlawRef;

export interface VirtueFlawPickerFilters {
	query: string;
	type: string;
	cost: string;
}

export interface VirtueFlawSearchMatch {
	score: number;
}

export type VirtueFlawSearchScorer = (
	text: string,
) => VirtueFlawSearchMatch | null;

export type VirtueFlawScorerFactory = (query: string) => VirtueFlawSearchScorer;

export interface VirtueFlawPickerOption {
	ref: string;
	label: string;
	costs: string[];
	types: string[];
	fixedTypes: string[];
	typeChoices: string[];
	subtitle: string;
	isCustom: boolean;
	item?: VirtueFlawRef;
}

export interface VirtueFlawPickerSelection {
	option: VirtueFlawPickerOption;
	cost?: string;
	type?: string;
}

export interface VirtueFlawPickerResult {
	options: VirtueFlawPickerOption[];
	matchedCount: number;
	totalCount: number;
}

const CANONICAL_TYPE_ORDER: readonly string[] = [
	'general',
	'social status',
	'status',
	'hermetic',
	'supernatural',
	'personality',
	'story',
	'mythic companion',
	'special',
];

const DEFAULT_FALLBACK_TYPES: readonly string[] = [
	'General',
	'Social Status',
	'Hermetic',
	'Supernatural',
	'Personality',
	'Story',
];

const CANONICAL_COST_ORDER: readonly string[] = ['minor', 'major', 'free'];

/**
 * Extracts distinct individual Virtue/Flaw type labels present in the indexed vault notes,
 * ordered canonically followed alphabetically by any additional custom types.
 */
export function extractVirtueFlawTypes(
	items: readonly VirtueFlawRef[],
): string[] {
	const byLower = new Map<string, string>();
	for (const item of items) {
		for (const rawType of getVirtueFlawTypeInfo(item).allTypes) {
			const lower = rawType.toLowerCase();
			if (!byLower.has(lower)) {
				byLower.set(lower, rawType);
			}
		}
	}

	if (byLower.size === 0) {
		return [...DEFAULT_FALLBACK_TYPES];
	}

	return Array.from(byLower.entries())
		.sort(([aLower, aLabel], [bLower, bLabel]) => {
			const aRank = CANONICAL_TYPE_ORDER.indexOf(aLower);
			const bRank = CANONICAL_TYPE_ORDER.indexOf(bLower);
			if (aRank !== -1 && bRank !== -1) return aRank - bRank;
			if (aRank !== -1) return -1;
			if (bRank !== -1) return 1;
			return aLabel.localeCompare(bLabel);
		})
		.map(([, label]) => label);
}

/**
 * Extracts distinct individual cost filter options (always including Minor and Major,
 * plus Free and any custom individual costs present in the vault — never combined strings).
 */
export function extractVirtueFlawCosts(
	items: readonly VirtueFlawRef[],
): string[] {
	const byLower = new Map<string, string>([
		['minor', 'Minor'],
		['major', 'Major'],
	]);
	for (const item of items) {
		for (const rawCost of getVirtueFlawCosts(item)) {
			const lower = rawCost.toLowerCase();
			if (!byLower.has(lower)) {
				byLower.set(lower, rawCost);
			}
		}
	}

	return Array.from(byLower.entries())
		.sort(([aLower, aLabel], [bLower, bLabel]) => {
			const aRank = CANONICAL_COST_ORDER.indexOf(aLower);
			const bRank = CANONICAL_COST_ORDER.indexOf(bLower);
			if (aRank !== -1 && bRank !== -1) return aRank - bRank;
			if (aRank !== -1) return -1;
			if (bRank !== -1) return 1;
			return aLabel.localeCompare(bLabel);
		})
		.map(([, label]) => label);
}

export function buildVirtueFlawSearchText(item: VirtueFlawRef): string {
	return [
		item.name,
		...item.aliases,
		...getVirtueFlawCosts(item),
		...getVirtueFlawTypeInfo(item).allTypes,
		...item.properties,
	]
		.filter(Boolean)
		.join(' ');
}

function toPickerOption(item: VirtueFlawRef): VirtueFlawPickerOption {
	const typeInfo = getVirtueFlawTypeInfo(item);
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		costs: getVirtueFlawCosts(item),
		types: typeInfo.allTypes,
		fixedTypes: typeInfo.fixedTypes,
		typeChoices: typeInfo.typeChoices,
		subtitle: item.properties.slice(0, 3).join(' · '),
		isCustom: false,
		item,
	};
}

function defaultTokenScore(
	item: VirtueFlawRef,
	tokens: readonly string[],
): number | null {
	const haystack = buildVirtueFlawSearchText(item).toLowerCase();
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
 * Filters indexed vault Virtues or Flaws by individual Type, individual Cost (Minor/Major/Free),
 * and search query, ranking matches with an optional fuzzy scorer and appending a custom fallback.
 */
export function filterAndRankVirtuesFlaws(
	items: readonly VirtueFlawRef[],
	filters: VirtueFlawPickerFilters,
	kind: VirtueFlawKind,
	createScorer?: VirtueFlawScorerFactory,
): VirtueFlawPickerResult {
	const normType = filters.type.trim().toLowerCase();
	const normCost = filters.cost.trim().toLowerCase();
	const trimmedQuery = filters.query.trim();

	const filtered = items.filter((item) => {
		if (
			normCost &&
			!getVirtueFlawCosts(item).some((c) => c.toLowerCase() === normCost)
		) {
			return false;
		}
		if (
			normType &&
			!getVirtueFlawTypeInfo(item).allTypes.some(
				(t) => t.toLowerCase() === normType,
			)
		) {
			return false;
		}
		return true;
	});

	let matchedItems: VirtueFlawRef[];
	if (!trimmedQuery) {
		matchedItems = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
	} else if (createScorer) {
		const scorer = createScorer(trimmedQuery);
		const scored: { item: VirtueFlawRef; score: number }[] = [];
		for (const item of filtered) {
			const nameMatch = scorer(item.name);
			const fullMatch = scorer(buildVirtueFlawSearchText(item));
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
		matchedItems = scored.map((entry) => entry.item);
	} else {
		const tokens = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean);
		const scored: { item: VirtueFlawRef; score: number }[] = [];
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
		matchedItems = scored.map((entry) => entry.item);
	}

	const options = matchedItems.map(toPickerOption);
	if (trimmedQuery.length > 0) {
		const lowerQuery = trimmedQuery.toLowerCase();
		const hasExact = options.some(
			(opt) => opt.label.toLowerCase() === lowerQuery,
		);
		if (!hasExact) {
			options.push({
				ref: formatWikilink(trimmedQuery),
				label: trimmedQuery,
				costs: [],
				types: [],
				fixedTypes: [],
				typeChoices: [],
				subtitle: `Add custom ${kind}`,
				isCustom: true,
			});
		}
	}

	return {
		options,
		matchedCount: matchedItems.length,
		totalCount: items.length,
	};
}
