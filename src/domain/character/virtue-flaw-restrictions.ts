import {
	getVirtueFlawCosts,
	getVirtueFlawTypeInfo,
} from '../../vault/frontmatter-parsers';
import type { FlawRef, VirtueRef } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import type { CharacterType } from '../shared/types';
import type { DerivedVirtueFlaw } from './types';

export type VirtueFlawCategoryKind = 'virtue' | 'flaw';

export type VirtueFlawReference = VirtueRef | FlawRef;

export type VirtueFlawRestrictionMode = 'enforce' | 'warn';

export interface CharacterTypeVirtueFlawEligibility {
	eligible: boolean;
	allowedCosts: string[];
	fixedTypes: string[];
	allowedTypeChoices: string[];
	allTypes: string[];
	/**
	 * Populated when a multi-cost vault entry (e.g. `Minor or Major`) is narrowed
	 * to a single legal cost for the character type (e.g. `Minor` for a Grog).
	 */
	autoSelectedCost?: string;
	/**
	 * Populated when a choice-type vault entry (e.g. `Personality or Story`) is
	 * narrowed to a single legal type for the character type (e.g. `Personality`).
	 */
	autoSelectedType?: string;
}

function normalizeTraitToken(value: string): string {
	return wikilinkDisplayLabel(value)
		.trim()
		.toLowerCase()
		.replace(/[-–—]+/g, ' ')
		.replace(/\s+/g, ' ');
}

function dedupeStrings(values: readonly string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const raw of values) {
		const trimmed = raw.trim();
		if (!trimmed) continue;
		const lower = trimmed.toLowerCase();
		if (!seen.has(lower)) {
			seen.add(lower);
			result.push(trimmed);
		}
	}
	return result;
}

const GROG_DISALLOWED_VIRTUE_NAMES = new Set([
	'temporal influence',
	'blood of the nephilim',
	'apprentice',
]);

const GROG_DISALLOWED_FLAW_NAMES = new Set(['outlaw leader']);

/** Matches *The Gift*, *Gentle Gift*, and *Blatant Gift*. */
export function isGiftTraitName(name: string): boolean {
	const norm = normalizeTraitToken(name);
	return (
		norm === 'the gift' || norm === 'gentle gift' || norm === 'blatant gift'
	);
}

/** Matches the *Hermetic Magus* Social Status virtue. */
export function isHermeticMagusName(name: string): boolean {
	return normalizeTraitToken(name) === 'hermetic magus';
}

/**
 * Matches Virtues/Flaws that explicitly state in their rules/description (or
 * frontmatter) that Grogs may not take them (e.g. *Temporal Influence*,
 * *Outlaw Leader*, *Blood of the Nephilim*, *Apprentice*, or any vault note
 * flagged with `grogDisallowed`).
 */
export function isTraitDisallowedByDescriptionOrRule(
	kind: VirtueFlawCategoryKind,
	name: string,
	refNote?: Pick<VirtueFlawReference, 'grogDisallowed'>,
): boolean {
	if (refNote?.grogDisallowed) {
		return true;
	}
	const norm = normalizeTraitToken(name);
	return kind === 'virtue'
		? GROG_DISALLOWED_VIRTUE_NAMES.has(norm)
		: GROG_DISALLOWED_FLAW_NAMES.has(norm);
}

/** Grogs may take Minor Virtues/Flaws and Free Social Status traits, never Major. */
export function isGrogAllowedCost(cost: string): boolean {
	const norm = cost.trim().toLowerCase();
	return norm === 'minor' || norm === 'free';
}

/**
 * Grogs may not take Hermetic Virtues/Flaws (require The Gift), Mythic Companion
 * Virtues, or Story Flaws.
 */
export function isGrogAllowedType(
	type: string,
	kind: VirtueFlawCategoryKind,
): boolean {
	const norm = normalizeTraitToken(type);
	if (norm === 'hermetic' || norm === 'mythic companion') {
		return false;
	}
	if (kind === 'flaw' && norm === 'story') {
		return false;
	}
	return true;
}

/**
 * Evaluates whether a vault Virtue or Flaw is eligible for `characterType` when
 * creation restrictions are enforced, narrowing flexible multi-cost and multi-type
 * entries to their legal options.
 */
export function getCharacterTypeVirtueFlawEligibility(
	item: VirtueFlawReference,
	characterType?: CharacterType,
): CharacterTypeVirtueFlawEligibility {
	const rawCosts = getVirtueFlawCosts(item);
	const typeInfo = getVirtueFlawTypeInfo(item);
	const kind: VirtueFlawCategoryKind =
		item.category === 'virtue' ? 'virtue' : 'flaw';

	if (characterType !== 'Grog') {
		return {
			eligible: true,
			allowedCosts: rawCosts,
			fixedTypes: typeInfo.fixedTypes,
			allowedTypeChoices: typeInfo.typeChoices,
			allTypes: typeInfo.allTypes,
		};
	}

	if (
		isGiftTraitName(item.name) ||
		isHermeticMagusName(item.name) ||
		isTraitDisallowedByDescriptionOrRule(kind, item.name, item)
	) {
		return {
			eligible: false,
			allowedCosts: [],
			fixedTypes: [],
			allowedTypeChoices: [],
			allTypes: [],
		};
	}

	const allowedCosts = rawCosts.filter(isGrogAllowedCost);
	if (allowedCosts.length === 0) {
		return {
			eligible: false,
			allowedCosts: [],
			fixedTypes: [],
			allowedTypeChoices: [],
			allTypes: [],
		};
	}

	if (typeInfo.fixedTypes.some((t) => !isGrogAllowedType(t, kind))) {
		return {
			eligible: false,
			allowedCosts: [],
			fixedTypes: [],
			allowedTypeChoices: [],
			allTypes: [],
		};
	}

	const filteredChoices = typeInfo.typeChoices.filter((t) =>
		isGrogAllowedType(t, kind),
	);
	if (typeInfo.typeChoices.length > 0 && filteredChoices.length === 0) {
		return {
			eligible: false,
			allowedCosts: [],
			fixedTypes: [],
			allowedTypeChoices: [],
			allTypes: [],
		};
	}

	const autoSelectedCost =
		rawCosts.length > 1 && allowedCosts.length === 1
			? allowedCosts[0]
			: undefined;

	let fixedTypes = [...typeInfo.fixedTypes];
	let allowedTypeChoices: string[];
	let autoSelectedType: string | undefined;

	if (typeInfo.typeChoices.length > 1 && filteredChoices.length === 1) {
		autoSelectedType = filteredChoices[0];
		if (autoSelectedType) {
			fixedTypes = dedupeStrings([...fixedTypes, autoSelectedType]);
		}
		allowedTypeChoices = [];
	} else {
		allowedTypeChoices = filteredChoices.length > 1 ? filteredChoices : [];
	}

	const allTypes = dedupeStrings([...fixedTypes, ...allowedTypeChoices]);

	return {
		eligible: true,
		allowedCosts,
		fixedTypes,
		allowedTypeChoices,
		allTypes,
		...(autoSelectedCost ? { autoSelectedCost } : {}),
		...(autoSelectedType ? { autoSelectedType } : {}),
	};
}

/**
 * Evaluates character-type restriction warnings for a resolved Virtue or Flaw entry
 * (used on both the Character Sheet and Guided Character Creation rows).
 */
export function evaluateCharacterTypeTraitWarnings(
	kind: VirtueFlawCategoryKind,
	trait: Pick<DerivedVirtueFlaw, 'displayName' | 'cost' | 'points' | 'types'>,
	characterType: CharacterType,
	refNote?: Pick<VirtueFlawReference, 'grogDisallowed'>,
): string[] {
	if (characterType !== 'Grog') {
		return [];
	}

	const warnings: string[] = [];
	const pushUnique = (message: string) => {
		if (!warnings.includes(message)) {
			warnings.push(message);
		}
	};

	const isGift = isGiftTraitName(trait.displayName);
	const isHermeticMagus = isHermeticMagusName(trait.displayName);
	const isDisallowedByText = isTraitDisallowedByDescriptionOrRule(
		kind,
		trait.displayName,
		refNote,
	);
	const typesLower = trait.types.map((t) => normalizeTraitToken(t));
	const isMajor =
		trait.points >= 3 || (trait.cost ?? '').trim().toLowerCase() === 'major';

	if (isGift) {
		pushUnique('Grogs may not have The Gift');
	}
	if (isHermeticMagus) {
		pushUnique('Grogs may not take Hermetic Magus');
	}
	if (isMajor) {
		pushUnique('Grogs may only take Minor Virtues and Flaws');
	}
	if (kind === 'flaw' && typesLower.includes('story')) {
		pushUnique('Grogs may not take Story Flaws');
	}
	if (typesLower.includes('mythic companion')) {
		pushUnique('Grogs may not take Mythic Companion Virtues');
	}
	if (!isGift && typesLower.includes('hermetic')) {
		pushUnique('Grogs may not take Hermetic Virtues or Flaws');
	}
	if (isDisallowedByText && !isGift && !isHermeticMagus) {
		pushUnique(
			kind === 'virtue'
				? 'Grogs may not take this Virtue'
				: 'Grogs may not take this Flaw',
		);
	}

	return warnings;
}

/**
 * Evaluates non-blocking picker warning badges for a vault Virtue or Flaw candidate
 * in Edit Mode (`restrictionMode: 'warn'`). Only flags candidates that have no legal
 * Grog option (flexible traits like `Minor or Major` warn in the choice step instead).
 */
export function evaluateCandidateCharacterTypeWarnings(
	item: VirtueFlawReference,
	characterType?: CharacterType,
): string[] {
	if (characterType !== 'Grog') {
		return [];
	}

	const warnings: string[] = [];
	const pushUnique = (message: string) => {
		if (!warnings.includes(message)) {
			warnings.push(message);
		}
	};

	const kind: VirtueFlawCategoryKind =
		item.category === 'virtue' ? 'virtue' : 'flaw';
	const rawCosts = getVirtueFlawCosts(item);
	const typeInfo = getVirtueFlawTypeInfo(item);
	const isGift = isGiftTraitName(item.name);
	const isHermeticMagus = isHermeticMagusName(item.name);
	const isDisallowedByText = isTraitDisallowedByDescriptionOrRule(
		kind,
		item.name,
		item,
	);

	if (isGift) {
		pushUnique('Grogs may not have The Gift');
	}
	if (isHermeticMagus) {
		pushUnique('Grogs may not take Hermetic Magus');
	}
	if (rawCosts.length > 0 && rawCosts.every((c) => !isGrogAllowedCost(c))) {
		pushUnique('Grogs may only take Minor Virtues and Flaws');
	}

	const fixedLower = typeInfo.fixedTypes.map((t) => normalizeTraitToken(t));
	const choiceLower = typeInfo.typeChoices.map((t) => normalizeTraitToken(t));
	const allChoicesDisallowed =
		choiceLower.length > 0 &&
		typeInfo.typeChoices.every((t) => !isGrogAllowedType(t, kind));

	if (
		kind === 'flaw' &&
		(fixedLower.includes('story') ||
			(allChoicesDisallowed && choiceLower.includes('story')))
	) {
		pushUnique('Grogs may not take Story Flaws');
	}
	if (
		fixedLower.includes('mythic companion') ||
		(allChoicesDisallowed && choiceLower.includes('mythic companion'))
	) {
		pushUnique('Grogs may not take Mythic Companion Virtues');
	}
	if (
		!isGift &&
		(fixedLower.includes('hermetic') ||
			(allChoicesDisallowed && choiceLower.includes('hermetic')))
	) {
		pushUnique('Grogs may not take Hermetic Virtues or Flaws');
	}
	if (isDisallowedByText && !isGift && !isHermeticMagus) {
		pushUnique(
			kind === 'virtue'
				? 'Grogs may not take this Virtue'
				: 'Grogs may not take this Flaw',
		);
	}

	return warnings;
}

/**
 * Filters inline cost `<select>` options during Creation Mode for Grogs while
 * retaining an already-selected invalid cost so the user can see and fix it.
 */
export function filterAllowedCostsForCharacterType(
	availableCosts: readonly string[],
	currentCost: string | null,
	characterType: CharacterType,
): string[] {
	if (characterType !== 'Grog') {
		return [...availableCosts];
	}
	const currentLower = currentCost?.trim().toLowerCase() ?? '';
	return availableCosts.filter(
		(c) =>
			isGrogAllowedCost(c) ||
			(currentLower.length > 0 && c.trim().toLowerCase() === currentLower),
	);
}

/**
 * Filters inline type `<select>` options during Creation Mode for Grogs while
 * retaining an already-selected invalid type so the user can see and fix it.
 */
export function filterAllowedTypesForCharacterType(
	availableTypes: readonly string[],
	currentType: string | undefined,
	kind: VirtueFlawCategoryKind,
	characterType: CharacterType,
): string[] {
	if (characterType !== 'Grog') {
		return [...availableTypes];
	}
	const currentLower = currentType?.trim().toLowerCase() ?? '';
	return availableTypes.filter(
		(t) =>
			isGrogAllowedType(t, kind) ||
			(currentLower.length > 0 && t.trim().toLowerCase() === currentLower),
	);
}
