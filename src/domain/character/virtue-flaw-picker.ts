import {
	getVirtueFlawAbilityAccessChoices,
	getVirtueFlawCosts,
	getVirtueFlawTypeInfo,
} from '../../vault/frontmatter-parsers';
import type {
	AbilityAccessCategory,
	FlawRef,
	VirtueRef,
} from '../../vault/reference-types';
import { formatWikilink, wikilinkDisplayLabel } from '../../vault/wikilink';
import type { CharacterType } from '../shared/types';
import { formatAbilityAccessSummary } from './ability-access';
import {
	getCharacterTypeVirtueFlawEligibility,
	isGrogAllowedCost,
	isGrogAllowedType,
	type CharacterTypeVirtueFlawEligibility,
} from './virtue-flaw-restrictions';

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
	abilityAccessChoices: AbilityAccessCategory[];
	autoSelectedCost?: string;
	autoSelectedType?: string;
	subtitle: string;
	isCustom: boolean;
	item?: VirtueFlawRef;
}

export interface VirtueFlawPickerSelection {
	option: VirtueFlawPickerOption;
	cost?: string;
	type?: string;
	abilityAccess?: AbilityAccessCategory;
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
 * When `characterType` is provided (e.g. `'Grog'`), ineligible items and disallowed types are excluded.
 */
export function extractVirtueFlawTypes(
	items: readonly VirtueFlawRef[],
	characterType?: CharacterType,
	kind?: VirtueFlawKind,
): string[] {
	const byLower = new Map<string, string>();
	for (const item of items) {
		const eligibility = getCharacterTypeVirtueFlawEligibility(
			item,
			characterType,
		);
		if (!eligibility.eligible) {
			continue;
		}
		for (const rawType of eligibility.allTypes) {
			const lower = rawType.toLowerCase();
			if (!byLower.has(lower)) {
				byLower.set(lower, rawType);
			}
		}
	}

	if (byLower.size === 0) {
		if (characterType === 'Grog') {
			const effectiveKind = kind ?? 'flaw';
			return DEFAULT_FALLBACK_TYPES.filter((t) =>
				isGrogAllowedType(t, effectiveKind),
			);
		}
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
 * Extracts distinct individual cost filter options (always including Minor and Major
 * unless restricted for a Grog, plus Free and any custom individual costs present in the vault).
 */
export function extractVirtueFlawCosts(
	items: readonly VirtueFlawRef[],
	characterType?: CharacterType,
): string[] {
	const byLower = new Map<string, string>(
		characterType === 'Grog'
			? [['minor', 'Minor']]
			: [
					['minor', 'Minor'],
					['major', 'Major'],
				],
	);
	for (const item of items) {
		const eligibility = getCharacterTypeVirtueFlawEligibility(
			item,
			characterType,
		);
		if (!eligibility.eligible) {
			continue;
		}
		for (const rawCost of eligibility.allowedCosts) {
			if (characterType === 'Grog' && !isGrogAllowedCost(rawCost)) {
				continue;
			}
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

export function buildVirtueFlawSearchText(
	item: VirtueFlawRef,
	eligibility?: CharacterTypeVirtueFlawEligibility,
): string {
	const costs = eligibility ? eligibility.allowedCosts : getVirtueFlawCosts(item);
	const types = eligibility
		? eligibility.allTypes
		: getVirtueFlawTypeInfo(item).allTypes;
	const unlockedAbilityNames = (item.unlocksAbilities ?? []).map((raw) =>
		wikilinkDisplayLabel(raw),
	);
	return [
		item.name,
		...item.aliases,
		...costs,
		...types,
		...item.properties,
		...(item.unlocksAbilityTypes ?? []),
		...unlockedAbilityNames,
	]
		.filter(Boolean)
		.join(' ');
}

function toPickerOption(
	item: VirtueFlawRef,
	eligibility: CharacterTypeVirtueFlawEligibility,
): VirtueFlawPickerOption {
	const abilityAccessSummary = formatAbilityAccessSummary(item);
	const subtitleParts = [
		...item.properties.slice(0, 3),
		...(abilityAccessSummary ? [abilityAccessSummary] : []),
	];
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		costs: eligibility.allowedCosts,
		types: eligibility.allTypes,
		fixedTypes: eligibility.fixedTypes,
		typeChoices: eligibility.allowedTypeChoices,
		abilityAccessChoices: getVirtueFlawAbilityAccessChoices(item),
		...(eligibility.autoSelectedCost
			? { autoSelectedCost: eligibility.autoSelectedCost }
			: {}),
		...(eligibility.autoSelectedType
			? { autoSelectedType: eligibility.autoSelectedType }
			: {}),
		subtitle: subtitleParts.join(' · '),
		isCustom: false,
		item,
	};
}

function defaultTokenScore(
	item: VirtueFlawRef,
	eligibility: CharacterTypeVirtueFlawEligibility,
	tokens: readonly string[],
): number | null {
	const haystack = buildVirtueFlawSearchText(item, eligibility).toLowerCase();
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
 * Filters indexed vault Virtues or Flaws by character-type eligibility (when `characterType`
 * is provided), individual Type, individual Cost (Minor/Major/Free), and search query,
 * ranking matches with an optional fuzzy scorer and appending a custom fallback.
 */
export function filterAndRankVirtuesFlaws(
	items: readonly VirtueFlawRef[],
	filters: VirtueFlawPickerFilters,
	kind: VirtueFlawKind,
	createScorer?: VirtueFlawScorerFactory,
	characterType?: CharacterType,
): VirtueFlawPickerResult {
	const normType = filters.type.trim().toLowerCase();
	const normCost = filters.cost.trim().toLowerCase();
	const trimmedQuery = filters.query.trim();

	const eligibleEntries: {
		item: VirtueFlawRef;
		eligibility: CharacterTypeVirtueFlawEligibility;
	}[] = [];
	for (const item of items) {
		const eligibility = getCharacterTypeVirtueFlawEligibility(
			item,
			characterType,
		);
		if (eligibility.eligible) {
			eligibleEntries.push({ item, eligibility });
		}
	}

	const filtered = eligibleEntries.filter(({ eligibility }) => {
		if (
			normCost &&
			!eligibility.allowedCosts.some((c) => c.toLowerCase() === normCost)
		) {
			return false;
		}
		if (
			normType &&
			!eligibility.allTypes.some((t) => t.toLowerCase() === normType)
		) {
			return false;
		}
		return true;
	});

	let matchedEntries: {
		item: VirtueFlawRef;
		eligibility: CharacterTypeVirtueFlawEligibility;
	}[];
	if (!trimmedQuery) {
		matchedEntries = [...filtered].sort((a, b) =>
			a.item.name.localeCompare(b.item.name),
		);
	} else if (createScorer) {
		const scorer = createScorer(trimmedQuery);
		const scored: {
			item: VirtueFlawRef;
			eligibility: CharacterTypeVirtueFlawEligibility;
			score: number;
		}[] = [];
		for (const entry of filtered) {
			const nameMatch = scorer(entry.item.name);
			const fullMatch = scorer(
				buildVirtueFlawSearchText(entry.item, entry.eligibility),
			);
			if (!nameMatch && !fullMatch) {
				continue;
			}
			const score =
				nameMatch && fullMatch
					? Math.max(nameMatch.score, fullMatch.score)
					: (nameMatch ?? fullMatch)!.score;
			scored.push({ ...entry, score });
		}
		scored.sort((a, b) => {
			if (b.score !== a.score) {
				return b.score - a.score;
			}
			return a.item.name.localeCompare(b.item.name);
		});
		matchedEntries = scored.map(({ item, eligibility }) => ({
			item,
			eligibility,
		}));
	} else {
		const tokens = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean);
		const scored: {
			item: VirtueFlawRef;
			eligibility: CharacterTypeVirtueFlawEligibility;
			score: number;
		}[] = [];
		for (const entry of filtered) {
			const score = defaultTokenScore(entry.item, entry.eligibility, tokens);
			if (score !== null) {
				scored.push({ ...entry, score });
			}
		}
		scored.sort((a, b) => {
			if (b.score !== a.score) {
				return b.score - a.score;
			}
			return a.item.name.localeCompare(b.item.name);
		});
		matchedEntries = scored.map(({ item, eligibility }) => ({
			item,
			eligibility,
		}));
	}

	const options = matchedEntries.map(({ item, eligibility }) =>
		toPickerOption(item, eligibility),
	);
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
				abilityAccessChoices: [],
				subtitle: `Add custom ${kind}`,
				isCustom: true,
			});
		}
	}

	return {
		options,
		matchedCount: matchedEntries.length,
		totalCount: eligibleEntries.length,
	};
}
