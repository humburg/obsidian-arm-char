import type { CrossEntityContext } from '../../core/entity-types';
import { DEFAULT_OPTIONAL_RULES } from '../../settings/types';
import {
	getVirtueFlawAbilityAccessChoices,
	getVirtueFlawCosts,
	getVirtueFlawTypeInfo,
	normalizeAbilityAccessCategory,
} from '../../vault/frontmatter-parsers';
import type {
	AbilityAccessCategory,
	FlawRef,
	ReferenceLookup,
	VirtueRef,
} from '../../vault/reference-types';
import { lookupKeysForRef, wikilinkDisplayLabel } from '../../vault/wikilink';
import {
	CHARACTERISTIC_KEYS,
	FORMS,
	TECHNIQUES,
	type Art,
	type CharacterType,
	type CharacteristicKey,
	type Form,
	type Realm,
	type RealmAlignment,
	type Technique,
} from '../shared/types';
import { scoreFromXp, xpToNextScore } from '../shared/xp-pyramid';
import {
	extractGroupAbilityValueFromRef,
	formatGroupAbilityName,
	getAbilityInstanceKey,
	getSpecializedGroupAbilityMatchKeys,
	parseAbilityGroupTemplate,
	resolveAbilityGroupTemplate,
} from './ability-groups';
import { applyVirtueFlawCompatibilityChecks } from './virtue-flaw-compatibility';
import { evaluateCharacterTypeTraitWarnings } from './virtue-flaw-restrictions';
import {
	matchCanonicalArt,
	matchCanonicalCharacteristicKey,
	resolveTargetPresentation,
	resolveVirtueFlawTargetSpec,
} from './virtue-flaw-targets';
import {
	attachAbilityGearBonuses,
	computeArmorSummary,
	computeBruiseSummary,
	computeGearAndVis,
	computeWeaponsDerived,
	getMountGaitEffects,
	resolveValidWeaponAmmo,
	roundLoad,
} from './equipment-rules';
import { computeSoakSummary } from './soak';
import type {
	CharacterData,
	DerivedAbility,
	DerivedArt,
	DerivedCastingTraits,
	DerivedCharacterSummary,
	DerivedCharacteristic,
	DerivedCombatSummary,
	DerivedFatigueSummary,
	DerivedFormResistance,
	DerivedHermeticTotals,
	DerivedMagicResistance,
	DerivedSpell,
	DerivedVirtueFlaw,
	DerivedWoundRanges,
	DerivedWoundSummary,
	FatigueLevelInfo,
	MountGait,
	VirtueFlawEntry,
} from './types';

export const ALL_ARTS: readonly Art[] = [...TECHNIQUES, ...FORMS];

export interface CharacteristicMeta {
	key: CharacteristicKey;
	label: string;
	abbr: string;
}

export const CHARACTERISTIC_META: readonly CharacteristicMeta[] = [
	{ key: 'int', label: 'Intelligence', abbr: 'Int' },
	{ key: 'per', label: 'Perception', abbr: 'Per' },
	{ key: 'str', label: 'Strength', abbr: 'Str' },
	{ key: 'sta', label: 'Stamina', abbr: 'Sta' },
	{ key: 'pre', label: 'Presence', abbr: 'Pre' },
	{ key: 'com', label: 'Communication', abbr: 'Com' },
	{ key: 'dex', label: 'Dexterity', abbr: 'Dex' },
	{ key: 'qik', label: 'Quickness', abbr: 'Qik' },
];

export const FATIGUE_LEVELS: readonly FatigueLevelInfo[] = [
	{ level: 0, label: 'Fresh', penalty: 0, recovery: '' },
	{ level: 1, label: 'Winded', penalty: 0, recovery: '2 min' },
	{ level: 2, label: 'Weary', penalty: -1, recovery: '10 min' },
	{ level: 3, label: 'Tired', penalty: -3, recovery: '30 min' },
	{ level: 4, label: 'Dazed', penalty: -5, recovery: '1 hr' },
	{ level: 5, label: 'Unconscious', penalty: null, recovery: '2 hr' },
];

const GENERIC_TARGETS = new Set([
	'ability',
	'art',
	'technique',
	'form',
	'characteristic',
	'[ability]',
	'[art]',
	'[technique]',
	'[form]',
	'[characteristic]',
	'(ability)',
	'(art)',
	'(technique)',
	'(form)',
	'(characteristic)',
	'an ability',
	'an art',
	'a technique',
	'a form',
	'a characteristic',
]);

function normalizeNameKey(value: string): string {
	return wikilinkDisplayLabel(value).trim().toLowerCase();
}

function virtueFlawPoints(cost: string | null): number {
	if (!cost) {
		return 0;
	}
	const lower = cost.trim().toLowerCase();
	if (lower === 'major') {
		return 3;
	}
	if (lower === 'minor') {
		return 1;
	}
	return 0;
}

function extractVirtueTarget(
	entry: VirtueFlawEntry,
	resolvedName: string,
	prefix: string,
): string | null {
	if (entry.target && entry.target.trim().length > 0) {
		return entry.target.trim();
	}
	const lower = resolvedName.trim().toLowerCase();
	if (!lower.startsWith(prefix)) {
		return null;
	}
	const rest = lower.slice(prefix.length).trim();
	if (!rest || GENERIC_TARGETS.has(rest)) {
		return null;
	}
	return rest;
}

function addTargetMatchKeys(
	targetSet: Set<string>,
	rawTarget: string,
	refs: ReferenceLookup,
): void {
	const abilityRef = refs.getAbility(rawTarget);
	const template = abilityRef
		? parseAbilityGroupTemplate(abilityRef.name)
		: null;
	const extractedDetail = template
		? extractGroupAbilityValueFromRef(rawTarget, template)
		: undefined;

	if (abilityRef && template && extractedDetail) {
		targetSet.add(getAbilityInstanceKey(rawTarget, refs, extractedDetail));
		for (const key of getSpecializedGroupAbilityMatchKeys(
			template,
			extractedDetail,
		)) {
			targetSet.add(key);
		}
		const normalized = normalizeNameKey(rawTarget);
		if (normalized) {
			targetSet.add(normalized);
		}
		return;
	}

	const normalized = normalizeNameKey(rawTarget);
	if (normalized) {
		targetSet.add(normalized);
	}
	for (const key of lookupKeysForRef(rawTarget)) {
		targetSet.add(key);
	}
	if (abilityRef) {
		if (template) {
			targetSet.add(getAbilityInstanceKey(rawTarget, refs, ''));
		}
		targetSet.add(abilityRef.name.trim().toLowerCase());
		targetSet.add(abilityRef.basename.toLowerCase());
		for (const alias of abilityRef.aliases) {
			targetSet.add(alias.trim().toLowerCase());
		}
	}
}

function collectVirtueModifiers(
	virtues: readonly DerivedVirtueFlaw[],
	entries: readonly VirtueFlawEntry[],
	refs: ReferenceLookup,
): { affinities: Set<string>; puissants: Set<string> } {
	const affinities = new Set<string>();
	const puissants = new Set<string>();

	for (let i = 0; i < virtues.length; i++) {
		const derived = virtues[i];
		const raw = entries[i];
		if (!derived || !raw) {
			continue;
		}
		const lower = derived.displayName.trim().toLowerCase();
		if (lower.startsWith('affinity with')) {
			const target = extractVirtueTarget(
				raw,
				derived.displayName,
				'affinity with',
			);
			if (target) {
				addTargetMatchKeys(affinities, target, refs);
			}
		} else if (lower.startsWith('puissant')) {
			const target = extractVirtueTarget(raw, derived.displayName, 'puissant');
			if (target) {
				addTargetMatchKeys(puissants, target, refs);
			}
		}
	}

	return { affinities, puissants };
}

function collectDeficientArts(
	flaws: readonly DerivedVirtueFlaw[],
	entries: readonly VirtueFlawEntry[],
): Set<Art> {
	const deficient = new Set<Art>();

	for (let i = 0; i < flaws.length; i++) {
		const derived = flaws[i];
		const raw = entries[i];
		if (!derived || !raw) {
			continue;
		}
		const lower = derived.displayName.trim().toLowerCase();
		if (!lower.includes('deficient')) {
			continue;
		}

		if (derived.targetKind === 'technique' || lower.startsWith('deficient technique')) {
			const rawTarget = raw.target?.trim();
			if (rawTarget) {
				const tech = matchTechnique(wikilinkDisplayLabel(rawTarget));
				if (tech) {
					deficient.add(tech);
				}
			}
			continue;
		}

		if (derived.targetKind === 'form' || lower.startsWith('deficient form')) {
			const rawTarget = raw.target?.trim();
			if (rawTarget) {
				const form = matchForm(wikilinkDisplayLabel(rawTarget));
				if (form) {
					deficient.add(form);
				}
			}
			continue;
		}

		const target = extractVirtueTarget(raw, derived.displayName, 'deficient');
		if (target) {
			const art = matchCanonicalArt(target);
			if (art) {
				deficient.add(art);
			}
		}
	}

	return deficient;
}

function collectCastingTraits(
	virtues: readonly DerivedVirtueFlaw[],
	virtueEntries: readonly VirtueFlawEntry[],
	flaws: readonly DerivedVirtueFlaw[],
	flawEntries: readonly VirtueFlawEntry[],
): DerivedCastingTraits {
	const deftFormSet = new Set<Form>();
	const traits: DerivedCastingTraits = {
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
		potentMagic: [],
		cyclicMagicPositive: false,
		cyclicMagicNegative: false,
		specialCircumstances: false,
		deleteriousCircumstances: false,
		chaoticMagic: false,
	};

	for (let i = 0; i < virtues.length; i++) {
		const derived = virtues[i];
		const raw = virtueEntries[i];
		if (!derived || !raw) {
			continue;
		}
		const lower = derived.displayName.trim().toLowerCase();
		if (lower === 'diedne magic') {
			traits.diedneMagic = true;
		} else if (
			lower === 'life-linked spontaneous magic' ||
			lower === 'life linked spontaneous magic'
		) {
			traits.lifeLinkedSpontaneous = true;
		} else if (
			lower === 'spell improvisation' ||
			lower === 'faerie-raised magic' ||
			lower === 'faerie raised magic'
		) {
			traits.spellImprovisation = true;
		} else if (lower === 'cautious sorcerer') {
			traits.cautiousSorcerer = true;
		} else if (lower.startsWith('quiet magic')) {
			const doubled = /\b(?:x2|twice)\b|\(x2\)/i.test(
				`${derived.displayName} ${raw.notes ?? ''}`,
			);
			traits.quietMagicCount = Math.min(
				2,
				traits.quietMagicCount + (doubled ? 2 : 1),
			);
		} else if (lower === 'subtle magic') {
			traits.subtleMagic = true;
		} else if (lower.startsWith('deft form')) {
			const targetText =
				raw.target?.trim() ||
				extractVirtueTarget(raw, derived.displayName, 'deft form') ||
				'';
			const form = matchForm(wikilinkDisplayLabel(targetText));
			if (form) {
				deftFormSet.add(form);
			}
		} else if (lower === 'mystical choreography') {
			traits.mysticalChoreography = true;
		} else if (
			lower.startsWith('major magical focus') ||
			lower.startsWith('minor magical focus') ||
			lower === 'mythic blood'
		) {
			traits.hasMagicalFocus = true;
			const label =
				raw.target?.trim() ||
				(lower === 'mythic blood'
					? ''
					: derived.displayName
							.replace(/^(?:major|minor)\s+magical\s+focus\s*/i, '')
							.replace(/^\((.+)\)$/, '$1')
							.trim());
			if (label && !traits.magicalFocusLabel) {
				traits.magicalFocusLabel = label;
			}
		} else if (
			lower.startsWith('potent magic') ||
			lower.startsWith('minor potent magic') ||
			lower.startsWith('major potent magic')
		) {
			const isMajor =
				lower.startsWith('major potent magic') ||
				(derived.cost ?? '').trim().toLowerCase() === 'major' ||
				derived.points >= 3;
			const targetLabel =
				raw.target?.trim() ||
				derived.displayName
					.replace(/^(?:(?:major|minor)\s+)?potent\s+magic\s*/i, '')
					.replace(/^\((.+)\)$/, '$1')
					.trim() ||
				undefined;
			traits.potentMagic.push({
				...(targetLabel ? { targetLabel } : {}),
				cost: isMajor ? 'Major' : 'Minor',
				bonus: isMajor ? 6 : 3,
			});
		} else if (lower.startsWith('cyclic magic')) {
			if (!lower.includes('negative')) {
				traits.cyclicMagicPositive = true;
			}
		} else if (lower.startsWith('special circumstances')) {
			traits.specialCircumstances = true;
		}
	}

	for (let i = 0; i < flaws.length; i++) {
		const derived = flaws[i];
		const raw = flawEntries[i];
		if (!derived || !raw) {
			continue;
		}
		const lower = derived.displayName.trim().toLowerCase();
		if (lower === 'difficult spontaneous magic') {
			traits.difficultSpontaneous = true;
		} else if (lower === 'weak spontaneous magic') {
			traits.weakSpontaneous = true;
		} else if (lower === 'ceremonial spontaneous magic') {
			traits.ceremonialSpontaneous = true;
		} else if (lower === 'unpredictable magic') {
			traits.unpredictableMagic = true;
		} else if (
			lower === 'short-ranged magic' ||
			lower === 'short ranged magic'
		) {
			traits.shortRangedMagic = true;
		} else if (lower.startsWith('cyclic magic')) {
			if (!lower.includes('positive')) {
				traits.cyclicMagicNegative = true;
			}
		} else if (lower.startsWith('deleterious circumstances')) {
			traits.deleteriousCircumstances = true;
		} else if (lower === 'chaotic magic') {
			traits.chaoticMagic = true;
		}
	}

	traits.deftForms = Array.from(deftFormSet);
	return traits;
}

const MAX_CHARACTERISTIC_VF_STACKS = 2;

function resolveCharacteristicModifierTarget(
	derived: DerivedVirtueFlaw,
	raw: VirtueFlawEntry,
	prefix: 'great' | 'poor',
): CharacteristicKey | null {
	const lower = derived.displayName.trim().toLowerCase();
	if (!lower.startsWith(prefix)) {
		return null;
	}
	if (derived.targetKind === 'characteristic') {
		return raw.target ? matchCanonicalCharacteristicKey(raw.target) : null;
	}
	const rest = extractVirtueTarget(raw, derived.displayName, prefix);
	return rest ? matchCanonicalCharacteristicKey(rest) : null;
}

/**
 * Applies Great Characteristic (+1, requires base +3 or higher, max 2 per characteristic)
 * and Poor Characteristic (-1, requires base -3 or lower, max 2 per characteristic),
 * attaching prerequisite warnings to entries whose requirements are not met.
 */
function applyCharacteristicVirtueFlaws(
	state: CharacterData,
	virtues: DerivedVirtueFlaw[],
	flaws: DerivedVirtueFlaw[],
): Record<CharacteristicKey, DerivedCharacteristic> {
	const bonusByKey = {} as Record<CharacteristicKey, number>;
	const greatCounts = {} as Record<CharacteristicKey, number>;
	const poorCounts = {} as Record<CharacteristicKey, number>;
	for (const key of CHARACTERISTIC_KEYS) {
		bonusByKey[key] = 0;
		greatCounts[key] = 0;
		poorCounts[key] = 0;
	}

	for (let i = 0; i < virtues.length; i++) {
		const derived = virtues[i];
		const raw = state.virtues[i];
		if (!derived || !raw) {
			continue;
		}
		const charKey = resolveCharacteristicModifierTarget(derived, raw, 'great');
		if (!charKey) {
			continue;
		}
		const baseScore = state.characteristics[charKey].score;
		if (baseScore < 3) {
			derived.prerequisiteWarning = 'Requires +3 or higher';
		} else if (greatCounts[charKey] >= MAX_CHARACTERISTIC_VF_STACKS) {
			derived.prerequisiteWarning = 'Maximum 2 per characteristic';
		} else {
			greatCounts[charKey] += 1;
			bonusByKey[charKey] += 1;
		}
	}

	for (let i = 0; i < flaws.length; i++) {
		const derived = flaws[i];
		const raw = state.flaws[i];
		if (!derived || !raw) {
			continue;
		}
		const charKey = resolveCharacteristicModifierTarget(derived, raw, 'poor');
		if (!charKey) {
			continue;
		}
		const baseScore = state.characteristics[charKey].score;
		if (baseScore > -3) {
			derived.prerequisiteWarning = 'Requires -3 or lower';
		} else if (poorCounts[charKey] >= MAX_CHARACTERISTIC_VF_STACKS) {
			derived.prerequisiteWarning = 'Maximum 2 per characteristic';
		} else {
			poorCounts[charKey] += 1;
			bonusByKey[charKey] -= 1;
		}
	}

	const characteristics = {} as Record<
		CharacteristicKey,
		DerivedCharacteristic
	>;
	for (const key of CHARACTERISTIC_KEYS) {
		const entry = state.characteristics[key];
		const virtueFlawBonus = bonusByKey[key];
		characteristics[key] = {
			key,
			baseScore: entry.score,
			virtueFlawBonus,
			effectiveScore: entry.score + virtueFlawBonus,
			agingPoints: entry.agingPoints,
			description: entry.description,
		};
	}

	return characteristics;
}

const REALM_INTERACTION_MULTIPLIERS: Record<Realm, Record<Realm, number>> = {
	Magic: { Magic: 1, Faerie: 0.5, Divine: -3, Infernal: -1 },
	Faerie: { Magic: 0.5, Faerie: 1, Divine: -4, Infernal: -2 },
	Divine: { Magic: 0, Faerie: 0, Divine: 1, Infernal: 0 },
	Infernal: { Magic: -1, Faerie: -1, Divine: -5, Infernal: 1 },
};

/**
 * Computes the effective ArM5 Realm Interaction Table (p. 183) modifier for an aura rating (0–10),
 * aura realm type, and character realm alignment. Half-aura bonuses round down.
 */
export function computeAuraModifier(
	auraRating: number,
	auraType: Realm,
	realmAlignment: RealmAlignment,
): number {
	if (!Number.isFinite(auraRating)) {
		return 0;
	}
	const rating = Math.max(0, Math.trunc(auraRating));
	if (rating === 0 || realmAlignment === 'Mundane') {
		return 0;
	}
	const multiplier = REALM_INTERACTION_MULTIPLIERS[realmAlignment][auraType];
	const result = Math.floor(rating * multiplier);
	return result === 0 ? 0 : result;
}

/** Formats a Deficient Art / halving divisor as a compact fraction label (`½`, `¼`, `⅛`, `1/16`). */
export function formatHalvingFraction(divisor: number): string {
	if (divisor <= 1) {
		return '1';
	}
	if (divisor === 2) {
		return '½';
	}
	if (divisor === 4) {
		return '¼';
	}
	if (divisor === 8) {
		return '⅛';
	}
	return `1/${divisor}`;
}

/**
 * Computes a spell's Casting Total for a given effective Aura modifier, strictly stacking
 * Deficient Art halving per Deficient Art (`÷ 2^n`, rounded down, DE p. 125 & p. 312).
 */
export function computeSpellCastingTotal(
	spell: Pick<DerivedSpell, 'unhalvedBaseCastingTotal' | 'isDeficient'> & {
		deficientArts?: readonly Art[];
	},
	auraModifier: number,
): number | null {
	if (spell.unhalvedBaseCastingTotal === null) {
		return null;
	}
	const total = spell.unhalvedBaseCastingTotal + auraModifier;
	const deficientCount =
		spell.deficientArts !== undefined
			? spell.deficientArts.length
			: spell.isDeficient
				? 1
				: 0;
	const divisor = deficientCount > 0 ? 2 ** deficientCount : 1;
	return divisor > 1 ? Math.floor(total / divisor) : total;
}

/** Computes Size-dependent ArM5 wound ranges (Size 0 -> 1-5, 6-10, 11-15, 16-20, 21+). */
export function computeWoundRanges(size: number): DerivedWoundRanges {
	const step = Math.max(1, 5 + Math.trunc(size));
	return {
		step,
		light: `1–${step}`,
		medium: `${step + 1}–${step * 2}`,
		heavy: `${step * 2 + 1}–${step * 3}`,
		incapacitated: `${step * 3 + 1}–${step * 4}`,
		dead: `${step * 4 + 1}+`,
	};
}

/** Computes ArM5 Burden from total Load using the triangular Load table (0->0, 1->1, 2-3->2, 4-6->3, ...). */
export function computeBurden(totalLoad: number): number {
	const normalized = Math.max(0, totalLoad);
	if (normalized <= 0) {
		return 0;
	}
	return Math.ceil((Math.sqrt(1 + 8 * normalized) - 1) / 2);
}

/**
 * Computes ArM5 Definitive Edition Encumbrance from Burden and Strength (DE p. 403):
 * Zero Burden always yields zero Encumbrance; if Strength is zero or negative,
 * Encumbrance equals Burden.
 */
export function computeEncumbrance(burden: number, strength: number): number {
	if (burden <= 0) {
		return 0;
	}
	return Math.max(0, burden - Math.max(0, strength));
}

function matchTechnique(name: string): Technique | null {
	const lower = name.trim().toLowerCase();
	for (const tech of TECHNIQUES) {
		if (tech.toLowerCase() === lower) {
			return tech;
		}
	}
	return null;
}

function matchForm(name: string): Form | null {
	const lower = name.trim().toLowerCase();
	for (const form of FORMS) {
		if (form.toLowerCase() === lower) {
			return form;
		}
	}
	return null;
}

function matchParmaSpecialtyForm(specialty: string | undefined): Form | null {
	if (!specialty) {
		return null;
	}
	const cleaned = wikilinkDisplayLabel(specialty).trim();
	if (!cleaned) {
		return null;
	}
	const exact = matchForm(cleaned);
	if (exact) {
		return exact;
	}
	const lower = cleaned.toLowerCase();
	const matched = FORMS.filter((form) =>
		new RegExp(`\\b${form.toLowerCase()}\\b`).test(lower),
	);
	return matched.length === 1 ? (matched[0] ?? null) : null;
}

/** Formats signed numbers cleanly for ArM5 display (+3, 0, -1). */
export function formatSigned(value: number): string {
	return value > 0 ? `+${value}` : String(value);
}

function matchChoiceOption(
	raw: string | undefined,
	options: readonly string[],
): string | null {
	const trimmed = raw?.trim();
	if (!trimmed) {
		return null;
	}
	const lower = trimmed.toLowerCase();
	const exact = options.find((opt) => opt.toLowerCase() === lower);
	return exact ?? trimmed;
}

function deriveVirtueFlawEntry(
	kind: 'virtue' | 'flaw',
	entry: VirtueFlawEntry,
	index: number,
	refNote: VirtueRef | FlawRef | undefined,
	refs: ReferenceLookup,
	characterType: CharacterType,
): DerivedVirtueFlaw {
	const availableCosts = refNote ? getVirtueFlawCosts(refNote) : [];
	const typeInfo = refNote
		? getVirtueFlawTypeInfo(refNote)
		: { fixedTypes: [], typeChoices: [], allTypes: [] };
	const availableTypes = typeInfo.typeChoices;
	const requiresCostChoice = availableCosts.length > 1;
	const requiresTypeChoice = typeInfo.typeChoices.length > 1;

	const chosenCost = matchChoiceOption(entry.cost, availableCosts);
	const resolvedCost =
		chosenCost ?? (!requiresCostChoice ? (availableCosts[0] ?? null) : null);
	const isCostMissing = requiresCostChoice && !resolvedCost;

	const chosenType = matchChoiceOption(entry.type, availableTypes);
	const resolvedTypes: string[] = [...typeInfo.fixedTypes];
	if (requiresTypeChoice) {
		if (
			chosenType &&
			!resolvedTypes.some((t) => t.toLowerCase() === chosenType.toLowerCase())
		) {
			resolvedTypes.push(chosenType);
		}
	} else if (chosenType && resolvedTypes.length === 0) {
		resolvedTypes.push(chosenType);
	}
	const isTypeMissing = requiresTypeChoice && !chosenType;

	const availableAbilityAccessChoices = refNote
		? getVirtueFlawAbilityAccessChoices(refNote)
		: [];
	const requiresAbilityAccessChoice = availableAbilityAccessChoices.length > 1;
	const rawChosenAccess = normalizeAbilityAccessCategory(entry.abilityAccess);
	const chosenAbilityAccess: AbilityAccessCategory | undefined =
		rawChosenAccess &&
		(!requiresAbilityAccessChoice ||
			availableAbilityAccessChoices.includes(rawChosenAccess))
			? rawChosenAccess
			: undefined;
	const isAbilityAccessMissing =
		requiresAbilityAccessChoice && !chosenAbilityAccess;

	const displayName = refNote?.name ?? wikilinkDisplayLabel(entry.ref);
	const points = virtueFlawPoints(resolvedCost);
	const { targetKind, requiresTarget } = resolveVirtueFlawTargetSpec(
		displayName,
		refNote,
	);
	const hasTarget = Boolean(entry.target && entry.target.trim().length > 0);
	const presentation = resolveTargetPresentation(entry.target, targetKind, refs);
	const restrictionWarnings = evaluateCharacterTypeTraitWarnings(
		kind,
		{
			displayName,
			cost: resolvedCost,
			points,
			types: resolvedTypes,
		},
		characterType,
		refNote,
	);

	return {
		index,
		ref: entry.ref,
		displayName,
		cost: resolvedCost,
		availableCosts,
		requiresCostChoice,
		isCostMissing,
		points,
		types: resolvedTypes,
		availableTypes,
		requiresTypeChoice,
		isTypeMissing,
		availableAbilityAccessChoices,
		requiresAbilityAccessChoice,
		isAbilityAccessMissing,
		...(chosenAbilityAccess ? { chosenAbilityAccess } : {}),
		target: entry.target,
		targetKind,
		requiresTarget,
		isTargetMissing: requiresTarget && !hasTarget,
		selectionWarnings: [],
		restrictionWarnings,
		targetDisplayLabel: presentation.displayLabel,
		targetLinkRef: presentation.linkRef,
		notes: entry.notes,
		resolved: Boolean(refNote),
	};
}

/**
 * Computes all derived Ars Magica 5th Edition character totals from persisted state and vault references.
 */
export function computeCharacterDerived(
	state: CharacterData,
	refs: ReferenceLookup,
	_linked: CrossEntityContext,
): DerivedCharacterSummary {
	const virtues: DerivedVirtueFlaw[] = state.virtues.map((entry, index) =>
		deriveVirtueFlawEntry(
			'virtue',
			entry,
			index,
			refs.getVirtue(entry.ref),
			refs,
			state.characterType,
		),
	);

	const flaws: DerivedVirtueFlaw[] = state.flaws.map((entry, index) =>
		deriveVirtueFlawEntry(
			'flaw',
			entry,
			index,
			refs.getFlaw(entry.ref),
			refs,
			state.characterType,
		),
	);

	applyVirtueFlawCompatibilityChecks(
		state.virtues,
		virtues,
		state.flaws,
		flaws,
		refs,
	);

	const virtuePoints = virtues.reduce((sum, v) => sum + v.points, 0);
	const flawPoints = flaws.reduce((sum, f) => sum + f.points, 0);

	const characteristics = applyCharacteristicVirtueFlaws(
		state,
		virtues,
		flaws,
	);

	const { affinities, puissants } = collectVirtueModifiers(
		virtues,
		state.virtues,
		refs,
	);
	const deficientArtsSet = collectDeficientArts(flaws, state.flaws);
	const castingTraits = collectCastingTraits(
		virtues,
		state.virtues,
		flaws,
		state.flaws,
	);

	// Abilities
	const abilityByName = new Map<string, DerivedAbility>();
	const abilities: DerivedAbility[] = state.abilities.map((entry, index) => {
		const refNote = refs.getAbility(entry.ref);
		const groupTemplate = resolveAbilityGroupTemplate(entry.ref, refNote);
		const detail =
			entry.detail !== undefined
				? entry.detail
				: groupTemplate
					? extractGroupAbilityValueFromRef(entry.ref, groupTemplate)
					: undefined;
		const trimmedDetail = detail?.trim();
		const displayName = groupTemplate
			? formatGroupAbilityName(groupTemplate, detail)
			: (refNote?.name ?? wikilinkDisplayLabel(entry.ref));
		const baseName =
			refNote?.name ?? groupTemplate?.templateName ?? displayName;
		const nameKey = displayName.trim().toLowerCase();
		const refKey = normalizeNameKey(entry.ref);
		const candidateKeys = new Set<string>();

		if (groupTemplate && trimmedDetail) {
			candidateKeys.add(getAbilityInstanceKey(entry.ref, refs, trimmedDetail));
			candidateKeys.add(nameKey);
			if (refKey) {
				candidateKeys.add(refKey);
			}
			for (const key of getSpecializedGroupAbilityMatchKeys(
				groupTemplate,
				trimmedDetail,
			)) {
				candidateKeys.add(key);
			}
		} else {
			candidateKeys.add(nameKey);
			if (refKey) {
				candidateKeys.add(refKey);
			}
			for (const key of lookupKeysForRef(entry.ref)) {
				candidateKeys.add(key);
			}
			if (refNote) {
				if (groupTemplate) {
					candidateKeys.add(getAbilityInstanceKey(entry.ref, refs, ''));
				}
				candidateKeys.add(refNote.name.trim().toLowerCase());
				candidateKeys.add(refNote.basename.toLowerCase());
				for (const alias of refNote.aliases) {
					candidateKeys.add(alias.trim().toLowerCase());
				}
			}
		}

		let hasAffinity = false;
		let hasPuissant = false;
		for (const key of candidateKeys) {
			if (affinities.has(key)) {
				hasAffinity = true;
			}
			if (puissants.has(key)) {
				hasPuissant = true;
			}
		}

		const baseScore = scoreFromXp(entry.xp, 5, hasAffinity);
		const puissantBonus = hasPuissant ? 2 : 0;
		const effectiveScore = baseScore + puissantBonus;
		const xpToNext = xpToNextScore(entry.xp, 5, hasAffinity);

		const derivedAbility: DerivedAbility = {
			index,
			ref: entry.ref,
			displayName,
			baseName,
			groupTemplate,
			...(detail !== undefined && detail.length > 0 ? { detail } : {}),
			abilityType: refNote?.abilityType ?? null,
			xp: entry.xp,
			baseScore,
			puissantBonus,
			effectiveScore,
			hasAffinity,
			xpToNext,
			specialty: entry.specialty,
			suggestedSpecialties: refNote?.specialties ?? [],
			gearBonuses: [],
			notes: entry.notes,
			resolved: Boolean(refNote),
		};

		for (const key of candidateKeys) {
			abilityByName.set(key, derivedAbility);
		}

		return derivedAbility;
	});

	const lookupAbility = (name: string): DerivedAbility | undefined => {
		const key = normalizeNameKey(name);
		if (!key) {
			return undefined;
		}
		return abilityByName.get(key);
	};

	const lookupAbilityScore = (name: string): number =>
		lookupAbility(name)?.effectiveScore ?? 0;

	// Magical Arts
	const arts = {} as Record<Art, DerivedArt>;
	for (const art of ALL_ARTS) {
		const xp = state.arts[art]?.xp ?? 0;
		const key = art.toLowerCase();
		const hasAffinity = affinities.has(key);
		const hasPuissant = puissants.has(key);
		const baseScore = scoreFromXp(xp, 1, hasAffinity);
		const puissantBonus = hasPuissant ? 3 : 0;
		arts[art] = {
			art,
			xp,
			baseScore,
			puissantBonus,
			effectiveScore: baseScore + puissantBonus,
			hasAffinity,
			isDeficient: deficientArtsSet.has(art),
			xpToNext: xpToNextScore(xp, 1, hasAffinity),
		};
	}

	const optionalRules = _linked.optionalRules ?? DEFAULT_OPTIONAL_RULES;

	// Wounds & Optional Lords of Men Bruises
	const woundRanges = computeWoundRanges(state.size);
	const { light, medium, heavy, incapacitated } = state.status.wounds;
	const woundPenalty = -(
		Math.max(0, light) * 1 +
		Math.max(0, medium) * 3 +
		Math.max(0, heavy) * 5
	);
	const wounds: DerivedWoundSummary = {
		ranges: woundRanges,
		penalty: woundPenalty,
		isIncapacitated: incapacitated > 0,
	};

	const bruises = computeBruiseSummary(
		state.status.bruises,
		woundRanges,
		optionalRules.lordsOfMen.nonLethalCombat,
	);

	// Fatigue
	const clampedFatigue = Math.max(
		0,
		Math.min(5, Math.trunc(state.status.fatigueLevel)),
	);
	const clampedLongTerm = Math.max(
		0,
		Math.min(5, Math.trunc(state.status.longTermFatigue)),
	);
	const effectiveFatigueLevel = Math.max(clampedFatigue, clampedLongTerm);
	const fatigueInfo =
		FATIGUE_LEVELS[effectiveFatigueLevel] ?? FATIGUE_LEVELS[0]!;
	const fatiguePenalty = fatigueInfo.penalty ?? -5;
	const fatigue: DerivedFatigueSummary = {
		level: clampedFatigue,
		effectiveLevel: effectiveFatigueLevel,
		longTermLevel: clampedLongTerm,
		label: fatigueInfo.label,
		penalty: fatiguePenalty,
		isUnconscious: effectiveFatigueLevel >= 5,
		recovery: fatigueInfo.recovery,
	};

	const totalPenalty =
		woundPenalty + bruises.penalty + (fatigue.isUnconscious ? 0 : fatiguePenalty);

	// Armor, Gear, Vis & Combat Totals
	const armorSummary = computeArmorSummary(
		state.equipment.armor,
		refs,
		optionalRules,
	);
	const armor = armorSummary.items;
	const armorProtection = armorSummary.protection;
	const armorLoad = armorSummary.load;

	const gearSummary = computeGearAndVis(
		state.equipment.gear,
		refs,
		state.equipment.rawVis,
	);
	const visLoad = gearSummary.vis.visLoad;
	attachAbilityGearBonuses(abilities, gearSummary.carriedBonusGear, refs);

	const rawWeaponRefs = state.equipment.weapons.map((entry) =>
		refs.getWeapon(entry.ref),
	);
	const weaponLoad = roundLoad(
		state.equipment.weapons.reduce((sum, entry, index) => {
			const refNote = rawWeaponRefs[index];
			if (!entry.equipped || !refNote || refNote.load === null) {
				return sum;
			}
			const validAmmo = resolveValidWeaponAmmo(refNote, entry.ammoRef, refs);
			const effLoad = Math.max(
				0,
				roundLoad(refNote.load + (validAmmo?.load ?? 0)),
			);
			return sum + effLoad;
		}, 0),
	);

	const miscLoad = roundLoad(Math.max(0, state.equipment.miscLoad));
	const totalLoad = roundLoad(
		armorLoad + weaponLoad + gearSummary.gearLoad + visLoad + miscLoad,
	);
	const burden = computeBurden(totalLoad);
	const combatLoad = roundLoad(gearSummary.combatGearLoad + visLoad + miscLoad);
	const combatBurden = computeBurden(combatLoad);
	const str = characteristics.str.effectiveScore;
	const sta = characteristics.sta.effectiveScore;
	const dex = characteristics.dex.effectiveScore;
	const qik = characteristics.qik.effectiveScore;
	const per = characteristics.per.effectiveScore;
	const int = characteristics.int.effectiveScore;
	const encumbrance = computeEncumbrance(burden, str);
	const combatEncumbrance = computeEncumbrance(combatBurden, str);

	const rideAbility = lookupAbility('Ride');
	const hasRideAbility = Boolean(rideAbility);
	const rideScore = rideAbility?.effectiveScore ?? 0;
	const lordsOfMenMountedCombat = optionalRules.lordsOfMen.mountedCombat;
	const mountedActive = hasRideAbility && Boolean(state.status.mounted);
	const mountUntrained =
		lordsOfMenMountedCombat && Boolean(state.status.mountUntrained);
	const mountGait: MountGait =
		lordsOfMenMountedCombat && mountedActive && state.status.mountGait
			? state.status.mountGait
			: 'stationary';
	const gaitEffects = getMountGaitEffects(mountGait);
	const mountedBonus =
		mountedActive && !mountUntrained
			? Math.min(3, Math.max(0, rideScore))
			: 0;
	const mountedMissileAttackPenalty =
		lordsOfMenMountedCombat && mountedActive
			? gaitEffects.missileAttackPenalty
			: 0;
	const mountedMissileDefenseAdvisory =
		lordsOfMenMountedCombat && mountedActive
			? gaitEffects.missileDefenseAdvisory
			: 0;

	const soakSummary = computeSoakSummary({
		sta,
		armorProtection,
		arts,
		virtues,
		virtueEntries: state.virtues,
		customModifiers: state.equipment.combatStatModifiers,
		berserkRequested: Boolean(state.status.berserk),
	});

	const combat: DerivedCombatSummary = {
		soak: soakSummary.soak,
		permanentSoak: soakSummary.permanentSoak,
		armorProtection,
		rawArmorProtection: armorSummary.rawProtection,
		virtueSoakBonus: soakSummary.virtueSoakBonus,
		customPermanentSoakBonus: soakSummary.customPermanentSoakBonus,
		activeSituationalSoakBonus: soakSummary.activeSituationalSoakBonus,
		hasBerserk: soakSummary.hasBerserk,
		berserkActive: soakSummary.berserkActive,
		berserkAttackBonus: soakSummary.berserkAttackBonus,
		berserkDefensePenalty: soakSummary.berserkDefensePenalty,
		berserkSoakBonus: soakSummary.berserkSoakBonus,
		lordsOfMenArmorEnabled: optionalRules.lordsOfMen.armor,
		lordsOfMenCrossbowsEnabled: optionalRules.lordsOfMen.crossbows,
		hasRideAbility,
		lordsOfMenMountedCombat,
		mountedActive,
		rideScore,
		mountUntrained,
		mountGait,
		mountedBonus,
		mountedMissileAttackPenalty,
		mountedMissileDefenseAdvisory,
		helmetPerceptionPenalty: armorSummary.helmetPerceptionPenalty,
		armorWarnings: armorSummary.warnings,
		initModifier: soakSummary.initModifier,
		attackModifier: soakSummary.attackModifier,
		defenseModifier: soakSummary.defenseModifier,
		damageModifier: soakSummary.damageModifier,
		combatModifiers: soakSummary.combatModifiers,
		soakModifiers: soakSummary.soakModifiers,
		situationalSoakTraits: soakSummary.situationalSoakTraits,
		formSoaks: soakSummary.formSoaks,
		formSoakByForm: soakSummary.formSoakByForm,
		armorLoad,
		rawArmorLoad: armorSummary.rawLoad,
		weaponLoad,
		gearLoad: gearSummary.gearLoad,
		combatGearLoad: gearSummary.combatGearLoad,
		visLoad,
		miscLoad,
		totalLoad,
		burden,
		encumbrance,
		combatLoad,
		combatBurden,
		combatEncumbrance,
	};

	// Weapons
	const weapons = computeWeaponsDerived({
		entries: state.equipment.weapons,
		rawWeaponRefs,
		refs,
		lookupAbility,
		str,
		dex,
		qik,
		encumbrance,
		combatEncumbrance,
		berserkAttackBonus: soakSummary.berserkAttackBonus,
		berserkDefensePenalty: soakSummary.berserkDefensePenalty,
		initModifier: soakSummary.initModifier,
		attackModifier: soakSummary.attackModifier,
		defenseModifier: soakSummary.defenseModifier,
		damageModifier: soakSummary.damageModifier,
		lordsOfMenMountedCombat,
		mountedActive,
		mountedBonus,
		mountedMissileAttackPenalty,
	});

	// Hermetic Totals & Magic Resistance
	const finesse = lookupAbilityScore('Finesse');
	const awareness = lookupAbilityScore('Awareness');
	const concentration = lookupAbilityScore('Concentration');
	const parmaAbility = lookupAbility('Parma Magica');
	const parmaMagica = parmaAbility?.effectiveScore ?? 0;
	const magicTheory = lookupAbilityScore('Magic Theory');
	const artesLiberalesAbility = lookupAbility('Artes Liberales');
	const philosophiaeAbility = lookupAbility('Philosophiae');
	const artesLiberales = artesLiberalesAbility?.effectiveScore ?? 0;
	const philosophiae = philosophiaeAbility?.effectiveScore ?? 0;
	const penetration = lookupAbilityScore('Penetration');
	const hasArtesLiberalesXp =
		(artesLiberalesAbility?.xp ?? 0) > 0 || artesLiberales > 0;
	const hasPhilosophiaeXp =
		(philosophiaeAbility?.xp ?? 0) > 0 || philosophiae > 0;

	const parmaBase = parmaMagica * 5;
	const rawParmaSpecialty = parmaAbility?.specialty?.trim();
	const activeParmaSpecialty =
		parmaMagica > 0 && rawParmaSpecialty ? rawParmaSpecialty : undefined;
	const parmaSpecialtyForm = matchParmaSpecialtyForm(activeParmaSpecialty);

	const formResistances = {} as Record<Form, DerivedFormResistance>;
	for (const form of FORMS) {
		const formScore = arts[form].effectiveScore;
		const specialtyBonus = parmaSpecialtyForm === form ? 5 : 0;
		formResistances[form] = {
			form,
			formScore,
			parmaResistance: parmaBase,
			specialtyBonus,
			total: parmaBase + formScore + specialtyBonus,
		};
	}

	const magicResistance: DerivedMagicResistance = {
		parmaScore: parmaMagica,
		parmaBase,
		parmaSpecialty: activeParmaSpecialty,
		parmaSpecialtyForm,
		forms: formResistances,
	};

	const hermetic: DerivedHermeticTotals = {
		finesse,
		awareness,
		concentration,
		parmaMagica,
		magicTheory,
		artesLiberales,
		philosophiae,
		penetration,
		hasArtesLiberalesXp,
		hasPhilosophiaeXp,
		fastCastingSpeed: qik + finesse,
		determiningEffect: per + awareness,
		baseTargeting: per + finesse,
		concentrationTotal: sta + concentration,
		magicResistance: parmaBase,
		multipleCasting: int + finesse,
		basicLabTotal: int + magicTheory,
	};

	// Spells
	const hasMajorPotent = castingTraits.potentMagic.some(
		(p) => p.cost === 'Major',
	);
	const hasMinorPotent = castingTraits.potentMagic.some(
		(p) => p.cost === 'Minor',
	);
	const spells: DerivedSpell[] = state.spells.map((entry, index) => {
		const refNote = refs.getSpell(entry.ref);
		const masteryScore = scoreFromXp(entry.masteryXp, 5);
		const masteryXpToNext = xpToNextScore(entry.masteryXp, 5);
		const entryLevel =
			entry.level !== undefined &&
			Number.isFinite(entry.level) &&
			entry.level >= 1
				? Math.trunc(entry.level)
				: null;
		const magicalFocus = Boolean(entry.magicalFocus);
		const potentMagic = entry.potentMagic;
		const potentMagicBonus = !potentMagic
			? 0
			: potentMagic === 'major'
				? hasMajorPotent
					? 6
					: hasMinorPotent
						? 3
						: 0
				: hasMinorPotent || hasMajorPotent
					? 3
					: 0;

		if (!refNote) {
			return {
				index,
				ref: entry.ref,
				displayName: wikilinkDisplayLabel(entry.ref),
				technique: '',
				form: '',
				arts: '',
				level: entryLevel,
				isGeneral: false,
				techniqueRequisites: [],
				formRequisites: [],
				range: '',
				duration: '',
				target: '',
				ritual: entryLevel !== null && entryLevel > 50,
				masteryXp: entry.masteryXp,
				masteryScore,
				masteryXpToNext,
				masteryAbilities: entry.masteryAbilities,
				techniqueScore: null,
				formScore: null,
				magicalFocus,
				magicalFocusBonus: 0,
				...(potentMagic ? { potentMagic } : {}),
				potentMagicBonus,
				...(entry.creationStage ? { creationStage: entry.creationStage } : {}),
				isDeficient: false,
				deficientArts: [],
				unhalvedBaseCastingTotal: null,
				baseCastingTotal: null,
				notes: entry.notes,
				resolved: false,
			};
		}

		const effectiveLevel = entryLevel ?? refNote.level;
		const isRitual =
			refNote.ritual || (effectiveLevel !== null && effectiveLevel > 50);

		const techNames = [refNote.technique, ...refNote.techniqueRequisites];
		const matchedTechs = techNames
			.map(matchTechnique)
			.filter((t): t is Technique => t !== null);
		const techScores = matchedTechs.map((t) => arts[t].effectiveScore);
		const techniqueScore =
			techScores.length > 0 ? Math.min(...techScores) : null;

		const formNames = [refNote.form, ...refNote.formRequisites];
		const matchedForms = formNames
			.map(matchForm)
			.filter((f): f is Form => f !== null);
		const formScores = matchedForms.map((f) => arts[f].effectiveScore);
		const formScore = formScores.length > 0 ? Math.min(...formScores) : null;

		const magicalFocusBonus =
			magicalFocus &&
			castingTraits.hasMagicalFocus &&
			techniqueScore !== null &&
			formScore !== null
				? Math.min(techniqueScore, formScore)
				: 0;

		const deficientArts = Array.from(
			new Set<Art>(
				[...matchedTechs, ...matchedForms].filter((art) =>
					deficientArtsSet.has(art),
				),
			),
		);
		const isDeficient = deficientArts.length > 0;

		const ritualBonus = isRitual ? artesLiberales + philosophiae : 0;
		const unhalvedBaseCastingTotal =
			techniqueScore !== null && formScore !== null
				? techniqueScore +
					formScore +
					magicalFocusBonus +
					potentMagicBonus +
					sta -
					encumbrance +
					totalPenalty +
					masteryScore +
					ritualBonus
				: null;
		const baseCastingTotal = computeSpellCastingTotal(
			{ unhalvedBaseCastingTotal, isDeficient, deficientArts },
			0,
		);

		return {
			index,
			ref: entry.ref,
			displayName: refNote.name,
			technique: refNote.technique,
			form: refNote.form,
			arts: refNote.arts,
			level: effectiveLevel,
			isGeneral: refNote.isGeneral,
			techniqueRequisites: refNote.techniqueRequisites,
			formRequisites: refNote.formRequisites,
			range: refNote.range,
			duration: refNote.duration,
			target: refNote.target,
			ritual: isRitual,
			masteryXp: entry.masteryXp,
			masteryScore,
			masteryXpToNext,
			masteryAbilities: entry.masteryAbilities,
			techniqueScore,
			formScore,
			magicalFocus,
			magicalFocusBonus,
			...(potentMagic ? { potentMagic } : {}),
			potentMagicBonus,
			...(entry.creationStage ? { creationStage: entry.creationStage } : {}),
			isDeficient,
			deficientArts,
			unhalvedBaseCastingTotal,
			baseCastingTotal,
			notes: entry.notes,
			resolved: true,
		};
	});

	return {
		warpingScore: scoreFromXp(state.status.warpingXp, 5),
		warpingXpToNext: xpToNextScore(state.status.warpingXp, 5),
		decrepitudeScore: scoreFromXp(state.status.decrepitudeXp, 5),
		decrepitudeXpToNext: xpToNextScore(state.status.decrepitudeXp, 5),
		totalPenalty,
		characteristics,
		virtues,
		flaws,
		virtuePoints,
		flawPoints,
		abilities,
		arts,
		wounds,
		bruises,
		fatigue,
		armor,
		weapons,
		gear: gearSummary.items,
		vis: gearSummary.vis,
		combat,
		hermetic,
		castingTraits,
		magicResistance,
		spells,
	};
}
