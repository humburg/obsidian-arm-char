import type { AbilityRef, ReferenceLookup } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import {
	CHARACTERISTIC_KEYS,
	FORMS,
	TECHNIQUES,
	type Art,
	type Form,
	type Technique,
} from '../shared/types';
import {
	effectiveXp,
	scoreFromXp,
	xpForScore,
	type XpMultiplier,
} from '../shared/xp-pyramid';
import { isSpecificAbilityUnlocked } from './ability-access';
import {
	extractGroupAbilityValueFromRef,
	formatGroupAbilityRef,
	getAbilityInstanceKey,
	parseAbilityGroupTemplate,
	resolveAbilityGroupTemplate,
	stripAbilityGroupParens,
} from './ability-groups';
import { computePreGameAging } from './creation-aging';
import {
	CREATION_STAGE_ORDER,
	type AbilityCategoryKey,
	type CreationStageId,
	type CreationSummary,
	type CreationValidationIssue,
	type MandatoryMilestoneStatus,
	type StageStatusSummary,
	type StartingSpellCapCheck,
} from './creation-types';
import { analyzeCreationVirtues } from './creation-virtues';
import { ALL_ARTS, computeCharacterDerived } from './rules';
import { isTraitDisallowedByDescriptionOrRule } from './virtue-flaw-restrictions';
import type {
	AbilityEntry,
	CharacterData,
	DerivedAbility,
	DerivedCharacterSummary,
	PotentMagicTier,
} from './types';
import type {
	CreationVirtueEffects,
	VirtueBonusPoolSpec,
} from './creation-types';

export const EARLY_CHILDHOOD_ABILITIES: readonly string[] = [
	'Area Lore',
	'Athletics',
	'Awareness',
	'Brawl',
	'Charm',
	'Folk Ken',
	'Guile',
	'Living Language',
	'Stealth',
	'Survival',
	'Swim',
];

export const STAGE_METADATA: Record<
	CreationStageId,
	{ label: string; shortLabel: string }
> = {
	concept: { label: '1. Concept & age', shortLabel: 'Concept' },
	'virtues-flaws': { label: '2. Virtues & flaws', shortLabel: 'Virtues' },
	characteristics: { label: '3. Characteristics', shortLabel: 'Stats' },
	'early-childhood': { label: '4. Early childhood', shortLabel: 'Childhood' },
	'later-life': { label: '5. Later life', shortLabel: 'Later life' },
	apprenticeship: { label: '6. Apprenticeship', shortLabel: 'Apprentice' },
	'post-gauntlet': {
		label: '7. Post-gauntlet & aging',
		shortLabel: 'Aging & older',
	},
	'final-touches': { label: '8. Final touches & review', shortLabel: 'Finish' },
};

/**
 * ArM5 / DE triangular Characteristic point-buy cost:
 * 0 -> 0, +1 -> 1, +2 -> 3, +3 -> 6; -1 -> -1, -2 -> -3, -3 -> -6.
 */
export function characteristicPointCost(score: number): number {
	const s = Math.trunc(score);
	const abs = Math.abs(s);
	const tri = (abs * (abs + 1)) / 2;
	return s < 0 ? -tri : tri;
}

/**
 * Returns the point cost delta to step a characteristic from `currentScore` by `+1` or `-1`.
 */
export function characteristicStepCost(
	currentScore: number,
	delta: 1 | -1,
): number {
	return (
		characteristicPointCost(currentScore + delta) -
		characteristicPointCost(currentScore)
	);
}

/**
 * Computes exact minimum total raw XP needed to achieve `targetScore` on a 1x or 5x pyramid,
 * accounting for Affinity's 1.5x (rounded up) multiplier.
 */
export function minRawXpForScore(
	targetScore: number,
	multiplier: XpMultiplier,
	hasAffinity: boolean,
): number {
	const targetEff = xpForScore(targetScore, multiplier);
	if (targetEff <= 0) {
		return 0;
	}
	if (!hasAffinity) {
		return targetEff;
	}
	let candidate = Math.floor(targetEff / 1.5);
	while (effectiveXp(candidate, true) < targetEff) {
		candidate += 1;
	}
	return candidate;
}

/**
 * Computes exact additional raw XP needed from `currentRawXp` to reach the next score level.
 */
export function additionalRawXpForNextScore(
	currentRawXp: number,
	multiplier: XpMultiplier,
	hasAffinity: boolean,
): number {
	const current = Math.max(0, Math.floor(currentRawXp));
	const currentScore = scoreFromXp(current, multiplier, hasAffinity);
	const neededTotal = minRawXpForScore(currentScore + 1, multiplier, hasAffinity);
	return Math.max(1, neededTotal - current);
}

/**
 * Computes exact raw XP to subtract from `stageXp` to drop `currentTotalRawXp`
 * to the minimum raw XP required for the next lowest score (clamped to `stageXp`
 * so earlier-stage XP is never removed).
 */
export function rawXpReductionForPrevScore(
	currentTotalRawXp: number,
	stageXp: number,
	multiplier: XpMultiplier,
	hasAffinity: boolean,
): number {
	const availableStageXp = Math.max(0, Math.floor(stageXp));
	if (availableStageXp <= 0) {
		return 0;
	}
	const total = Math.max(0, Math.floor(currentTotalRawXp));
	const currentScore = scoreFromXp(total, multiplier, hasAffinity);
	const targetScore = Math.max(0, currentScore - 1);
	const targetTotalRaw = minRawXpForScore(targetScore, multiplier, hasAffinity);
	const neededReduction = Math.max(0, total - targetTotalRaw);
	return Math.min(availableStageXp, neededReduction);
}

/**
 * ArM5 / DE maximum Ability score allowed during character creation based on age.
 * Affinity raises the cap by +2 (Puissant adds on top of base score and does not count against this cap).
 */
export function maxCreationAbilityScore(
	age: number,
	hasAffinity = false,
): number {
	const years = Math.trunc(age);
	let baseCap: number;
	if (years < 30) {
		baseCap = 5;
	} else if (years <= 35) {
		baseCap = 6;
	} else if (years <= 40) {
		baseCap = 7;
	} else if (years <= 45) {
		baseCap = 8;
	} else {
		baseCap = 9;
	}
	return hasAffinity ? baseCap + 2 : baseCap;
}

function normalizeName(value: string): string {
	return wikilinkDisplayLabel(value)
		.trim()
		.toLowerCase()
		.replace(/[-–—]+/g, ' ')
		.replace(/\s+/g, ' ');
}

function sumXpRecord(record: Record<string, number> | undefined): number {
	if (!record) {
		return 0;
	}
	let total = 0;
	for (const val of Object.values(record)) {
		if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
			total += Math.trunc(val);
		}
	}
	return total;
}

function sumArtRecord(record: Partial<Record<Art, number>> | undefined): number {
	if (!record) {
		return 0;
	}
	let total = 0;
	for (const art of ALL_ARTS) {
		const val = record[art];
		if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
			total += Math.trunc(val);
		}
	}
	return total;
}

function normalizeCategory(raw: string | null | undefined): AbilityCategoryKey {
	const lower = (raw ?? '').trim().toLowerCase();
	if (lower.includes('academic')) return 'Academic';
	if (lower.includes('martial')) return 'Martial';
	if (lower.includes('arcane')) return 'Arcane';
	if (lower.includes('supernatural')) return 'Supernatural';
	return 'General';
}

/**
 * Checks whether a given Ability name (or its linked base group note name) matches
 * the standard Early Childhood list, including "(Area) Lore", "Normandy Lore",
 * "(Living Language)", and "French".
 */
export function isEarlyChildhoodAbility(
	abilityDisplayName: string,
	baseAbilityName?: string,
): boolean {
	const candidates = [abilityDisplayName];
	if (baseAbilityName) {
		candidates.push(baseAbilityName);
	}
	return candidates.some((raw) => {
		const norm = normalizeName(stripAbilityGroupParens(raw));
		return EARLY_CHILDHOOD_ABILITIES.some((allowed) => {
			const target = allowed.toLowerCase();
			return (
				norm === target ||
				norm.startsWith(`${target}:`) ||
				norm.startsWith(`${target} (`) ||
				norm.startsWith(`${target} `)
			);
		});
	});
}

function isAbilityAllowedInPool(
	abilityName: string,
	abilityType: string | null,
	allowedCategories: readonly AbilityCategoryKey[],
	allowedAbilityNames?: readonly string[],
	baseAbilityName?: string,
): boolean {
	if (allowedAbilityNames && allowedAbilityNames.length > 0) {
		const candidates = [abilityName];
		if (baseAbilityName) {
			candidates.push(baseAbilityName);
		}
		return candidates.some((raw) => {
			const norm = normalizeName(stripAbilityGroupParens(raw));
			return allowedAbilityNames.some((allowed) => {
				const target = allowed.toLowerCase();
				return (
					norm === target ||
					norm.startsWith(`${target}:`) ||
					norm.startsWith(`${target} (`) ||
					norm.startsWith(`${target} `)
				);
			});
		});
	}
	const cat = normalizeCategory(abilityType);
	return allowedCategories.includes(cat);
}

function indefiniteArticle(word: string): string {
	return /^[aeiou]/i.test(word.trim()) ? 'an' : 'a';
}

function normalizeAbilityKeyForLookup(
	ref: string,
	refs: ReferenceLookup,
	explicitDetail?: string,
): string {
	return getAbilityInstanceKey(ref, refs, explicitDetail);
}

/**
 * Returns whether a vault Ability is legally accessible in the Add Ability modal
 * for a given character creation stage (and optional Virtue bonus pool):
 * - Early Childhood: standard 11 childhood abilities only
 * - Later Life: pre-Apprenticeship unlocked categories only (or Virtue pool restrictions); excludes Parma Magica
 * - Apprenticeship: Magus Apprenticeship unlocked categories (adds Academic & Arcane); excludes Parma Magica
 * - Post-Gauntlet: Apprenticeship unlocked categories; includes Parma Magica
 */
export function isAbilityEligibleForStage(
	ability: Pick<AbilityRef, 'name' | 'abilityType'> & { path?: string },
	stage: 'early-childhood' | 'later-life' | 'apprenticeship' | 'post-gauntlet',
	virtueEffects: Pick<
		CreationVirtueEffects,
		'unlockedCategories' | 'apprenticeshipUnlockedCategories'
	> & {
		unlockedAbilityKeys?: ReadonlySet<string>;
	},
	virtuePoolSpec?: VirtueBonusPoolSpec,
): boolean {
	const normName = normalizeName(ability.name);
	if (stage !== 'post-gauntlet' && normName === 'parma magica') {
		return false;
	}
	if (stage === 'early-childhood') {
		return isEarlyChildhoodAbility(ability.name);
	}
	if (stage === 'later-life' && virtuePoolSpec) {
		return isAbilityAllowedInPool(
			ability.name,
			ability.abilityType,
			virtuePoolSpec.allowedCategories,
			virtuePoolSpec.allowedAbilityNames,
		);
	}
	const cat = normalizeCategory(ability.abilityType);
	const allowedCats =
		stage === 'later-life'
			? virtueEffects.unlockedCategories
			: virtueEffects.apprenticeshipUnlockedCategories;
	if (allowedCats.has(cat)) {
		return true;
	}
	return isSpecificAbilityUnlocked(ability, virtueEffects.unlockedAbilityKeys);
}

/**
 * Returns all abilities from chronologically earlier stages that should appear
 * in the current stage's ability table (whether or not XP has been spent on them
 * in the current stage yet):
 * - Strictly chronological (never includes abilities first selected at later stages)
 * - Enforces stage-specific category unlocks (Academic/Arcane unlock at Apprenticeship for Magi)
 * - Excludes Parma Magica until Stage 7 (Post-Gauntlet)
 */
export function getPriorStageAbilities(
	state: CharacterData,
	derived: DerivedCharacterSummary,
	stage: 'later-life' | 'apprenticeship' | 'post-gauntlet',
	refs: ReferenceLookup,
	virtuePoolSpec?: VirtueBonusPoolSpec,
): DerivedAbility[] {
	const creation = state.creation;
	if (!creation) {
		return [];
	}

	const virtueEffects = analyzeCreationVirtues(state, derived, refs);
	const priorKeys = new Set<string>();

	const addMapKeys = (
		target: Set<string>,
		map: Record<string, number> | undefined,
	) => {
		if (!map) return;
		for (const [ref, xp] of Object.entries(map)) {
			if (xp > 0) {
				target.add(normalizeAbilityKeyForLookup(ref, refs));
			}
		}
	};

	const addNativeLanguage = (target: Set<string>) => {
		if (creation.nativeLanguageRef?.trim()) {
			target.add(normalizeAbilityKeyForLookup(creation.nativeLanguageRef, refs));
		}
	};

	const addGrantedAbilities = (target: Set<string>) => {
		for (const grant of virtueEffects.grantedAbilities) {
			const grantNote = refs.getAbility(grant.ref);
			const grantTemplate = grantNote
				? parseAbilityGroupTemplate(grantNote.name)
				: null;
			if (grantNote && grantTemplate) {
				const matchedSpecialized = derived.abilities.find((ab) => {
					const abNote = refs.getAbility(ab.ref);
					return (
						abNote?.path.toLowerCase() === grantNote.path.toLowerCase() &&
						Boolean(ab.detail?.trim())
					);
				});
				if (matchedSpecialized) {
					target.add(
						normalizeAbilityKeyForLookup(
							matchedSpecialized.ref,
							refs,
							matchedSpecialized.detail,
						),
					);
					continue;
				}
			}
			target.add(normalizeAbilityKeyForLookup(grant.ref, refs));
		}
	};

	if (stage === 'later-life') {
		addNativeLanguage(priorKeys);
		addGrantedAbilities(priorKeys);
		addMapKeys(priorKeys, creation.allocations.childhood);
		if (virtuePoolSpec) {
			addMapKeys(priorKeys, creation.allocations.laterLife);
		}
	} else if (stage === 'apprenticeship') {
		addNativeLanguage(priorKeys);
		addGrantedAbilities(priorKeys);
		addMapKeys(priorKeys, creation.allocations.childhood);
		addMapKeys(priorKeys, creation.allocations.laterLife);
		for (const poolMap of Object.values(creation.allocations.virtuePools)) {
			addMapKeys(priorKeys, poolMap);
		}
	} else {
		// post-gauntlet
		addNativeLanguage(priorKeys);
		addGrantedAbilities(priorKeys);
		addMapKeys(priorKeys, creation.allocations.childhood);
		addMapKeys(priorKeys, creation.allocations.laterLife);
		for (const poolMap of Object.values(creation.allocations.virtuePools)) {
			addMapKeys(priorKeys, poolMap);
		}
		addMapKeys(priorKeys, creation.allocations.apprenticeshipAbilities);
		if (state.characterType === 'Magus') {
			priorKeys.add(normalizeAbilityKeyForLookup('Parma Magica', refs));
		}
	}

	const allowedCats =
		stage === 'later-life'
			? virtueEffects.unlockedCategories
			: virtueEffects.apprenticeshipUnlockedCategories;

	return derived.abilities.filter((ab) => {
		const key = normalizeAbilityKeyForLookup(ab.ref, refs, ab.detail);
		if (!priorKeys.has(key)) {
			return false;
		}
		if (
			stage !== 'post-gauntlet' &&
			normalizeName(ab.displayName) === 'parma magica'
		) {
			return false;
		}
		if (virtuePoolSpec) {
			return isAbilityAllowedInPool(
				ab.displayName,
				ab.abilityType,
				virtuePoolSpec.allowedCategories,
				virtuePoolSpec.allowedAbilityNames,
				ab.baseName,
			);
		}
		const cat = normalizeCategory(ab.abilityType);
		const resolved = refs.getAbility(ab.ref);
		return (
			allowedCats.has(cat) ||
			isSpecificAbilityUnlocked(
				{ name: ab.displayName, path: resolved?.path },
				virtueEffects.unlockedAbilityKeys,
			)
		);
	});
}

/**
 * Returns the character's prior-stage abilities that do not yet have XP allocated
 * in the current stage/pool.
 */
export function getImprovableExistingAbilities(
	state: CharacterData,
	derived: DerivedCharacterSummary,
	stage: 'later-life' | 'apprenticeship' | 'post-gauntlet',
	refs: ReferenceLookup,
	virtuePoolSpec?: VirtueBonusPoolSpec,
): DerivedAbility[] {
	const creation = state.creation;
	if (!creation) {
		return [];
	}

	const currentMap =
		stage === 'later-life'
			? virtuePoolSpec
				? creation.allocations.virtuePools[virtuePoolSpec.id]
				: creation.allocations.laterLife
			: stage === 'apprenticeship'
				? creation.allocations.apprenticeshipAbilities
				: creation.allocations.postGauntletAbilities;

	const currentKeys = new Set<string>();
	if (currentMap) {
		for (const [ref, xp] of Object.entries(currentMap)) {
			if (xp > 0) {
				currentKeys.add(normalizeAbilityKeyForLookup(ref, refs));
			}
		}
	}

	return getPriorStageAbilities(state, derived, stage, refs, virtuePoolSpec).filter(
		(ab) => !currentKeys.has(normalizeAbilityKeyForLookup(ab.ref, refs, ab.detail)),
	);
}

export interface StartingSpellMaxLevelInfo {
	maxAllowedLevel: number;
	techniqueScore: number;
	formScore: number;
	magicalFocusBonus: number;
	potentMagicBonus: number;
	intelligence: number;
	magicTheory: number;
	deficientArts: Art[];
	deficientDivisor: number;
	formulaText: string;
}

export interface StartingSpellCapModifiers {
	magicalFocus?: boolean;
	potentMagic?: PotentMagicTier;
}

/**
 * Computes the maximum starting spell level allowed during Apprenticeship
 * for a given Technique, Form, optional Requisites, and optional Magical Focus / Potent Magic:
 * `min(Techniques) + min(Forms) + Focus + Potent + Int + Magic Theory + 3`,
 * halved (rounding down) for each Deficient Art involved.
 */
export function computeStartingSpellMaxLevel(
	derived: DerivedCharacterSummary,
	artsSpec: {
		technique: string;
		form: string;
		techniqueRequisites?: readonly string[];
		formRequisites?: readonly string[];
	},
	modifiers?: StartingSpellCapModifiers,
): StartingSpellMaxLevelInfo | null {
	const techNames = [artsSpec.technique, ...(artsSpec.techniqueRequisites ?? [])];
	const matchedTechs: Technique[] = [];
	for (const raw of techNames) {
		const lower = raw.trim().toLowerCase();
		const matched = TECHNIQUES.find((t) => t.toLowerCase() === lower);
		if (matched && !matchedTechs.includes(matched)) {
			matchedTechs.push(matched);
		}
	}

	const formNames = [artsSpec.form, ...(artsSpec.formRequisites ?? [])];
	const matchedForms: Form[] = [];
	for (const raw of formNames) {
		const lower = raw.trim().toLowerCase();
		const matched = FORMS.find((f) => f.toLowerCase() === lower);
		if (matched && !matchedForms.includes(matched)) {
			matchedForms.push(matched);
		}
	}

	if (matchedTechs.length === 0 || matchedForms.length === 0) {
		return null;
	}

	const techniqueScore = Math.min(
		...matchedTechs.map((t) => derived.arts[t].effectiveScore),
	);
	const formScore = Math.min(
		...matchedForms.map((f) => derived.arts[f].effectiveScore),
	);
	const magicalFocusBonus =
		modifiers?.magicalFocus && derived.castingTraits.hasMagicalFocus
			? Math.min(techniqueScore, formScore)
			: 0;
	const hasMajorPotent = derived.castingTraits.potentMagic.some(
		(p) => p.cost === 'Major',
	);
	const hasMinorPotent = derived.castingTraits.potentMagic.some(
		(p) => p.cost === 'Minor',
	);
	const potentMagicBonus = !modifiers?.potentMagic
		? 0
		: modifiers.potentMagic === 'major'
			? hasMajorPotent
				? 6
				: hasMinorPotent
					? 3
					: 0
			: hasMinorPotent || hasMajorPotent
				? 3
				: 0;
	const intelligence = derived.characteristics.int.effectiveScore;
	const magicTheory = derived.hermetic.magicTheory;
	const rawMax =
		techniqueScore +
		formScore +
		magicalFocusBonus +
		potentMagicBonus +
		intelligence +
		magicTheory +
		3;

	const deficientArts: Art[] = [...matchedTechs, ...matchedForms].filter(
		(art) => derived.arts[art].isDeficient,
	);
	const deficientDivisor =
		deficientArts.length > 0 ? 2 ** deficientArts.length : 1;
	const maxAllowedLevel =
		deficientDivisor > 1 ? Math.floor(rawMax / deficientDivisor) : rawMax;

	const techLabel = matchedTechs.map((t) => t.slice(0, 2)).join('/');
	const formLabel = matchedForms.map((f) => f.slice(0, 2)).join('/');
	const intExpr =
		intelligence >= 0 ? `+ ${intelligence}` : `− ${Math.abs(intelligence)}`;
	const focusExpr =
		magicalFocusBonus > 0 ? ` + Focus ${magicalFocusBonus}` : '';
	const potentExpr =
		potentMagicBonus > 0 ? ` + Potent ${potentMagicBonus}` : '';
	const baseExpr = `${techLabel} ${techniqueScore} + ${formLabel} ${formScore}${focusExpr}${potentExpr} ${intExpr} Int + ${magicTheory} MT + 3`;
	const formulaText =
		deficientDivisor > 1
			? `(${baseExpr}) ÷ ${deficientDivisor} = ${maxAllowedLevel} (Deficient: ${deficientArts.join(', ')})`
			: `${baseExpr} = ${maxAllowedLevel}`;

	return {
		maxAllowedLevel,
		techniqueScore,
		formScore,
		magicalFocusBonus,
		potentMagicBonus,
		intelligence,
		magicTheory,
		deficientArts,
		deficientDivisor,
		formulaText,
	};
}

/**
 * Returns a derived character summary representing the Magus at the end of Apprenticeship
 * (using base pre-aging Characteristics and excluding Post-Gauntlet Abilities/Arts),
 * while keeping all spells intact for duplicate detection. This ensures navigating between
 * Stage 6 (Apprenticeship) and Stage 7 (Post-Gauntlet & Aging) never alters Stage 6 caps
 * or milestones.
 */
export function computeApprenticeshipDerived(
	state: CharacterData,
	derived: DerivedCharacterSummary,
	refs: ReferenceLookup,
): DerivedCharacterSummary {
	const creation = state.creation;
	if (!creation || state.characterType !== 'Magus') {
		return derived;
	}

	const hasPostAbilities = Object.values(
		creation.allocations.postGauntletAbilities,
	).some((xp) => xp > 0);
	const hasPostArts = ALL_ARTS.some(
		(art) => (creation.allocations.postGauntletArts[art] ?? 0) > 0,
	);
	const hasCharDiff = CHARACTERISTIC_KEYS.some(
		(key) => state.characteristics[key].score !== creation.baseCharacteristics[key],
	);

	if (!hasPostAbilities && !hasPostArts && !hasCharDiff) {
		return derived;
	}

	const virtueEffects = analyzeCreationVirtues(state, derived, refs);
	const xpByKey = new Map<string, { ref: string; xp: number }>();
	const addAbilityXp = (rawRef: string, amount: number) => {
		if (!rawRef.trim() || amount <= 0) return;
		const key = normalizeAbilityKeyForLookup(rawRef, refs);
		const existing = xpByKey.get(key);
		if (existing) {
			existing.xp += Math.trunc(amount);
		} else {
			xpByKey.set(key, { ref: rawRef, xp: Math.trunc(amount) });
		}
	};

	if (creation.nativeLanguageRef?.trim()) {
		addAbilityXp(creation.nativeLanguageRef, 75);
	}
	for (const grant of virtueEffects.grantedAbilities) {
		const grantNote = refs.getAbility(grant.ref);
		const grantTemplate = grantNote
			? parseAbilityGroupTemplate(grantNote.name)
			: null;
		let specializedRef: string | null = null;
		if (grantNote && grantTemplate) {
			for (const ab of state.abilities) {
				const abNote = refs.getAbility(ab.ref);
				if (abNote?.path.toLowerCase() !== grantNote.path.toLowerCase()) {
					continue;
				}
				const detail =
					ab.detail !== undefined
						? ab.detail.trim()
						: extractGroupAbilityValueFromRef(ab.ref, grantTemplate);
				if (detail) {
					specializedRef = formatGroupAbilityRef(
						abNote,
						grantTemplate,
						detail,
						ab.ref,
					);
					break;
				}
			}
		}
		addAbilityXp(specializedRef ?? grant.ref, grant.xp);
	}
	for (const [ref, xp] of Object.entries(creation.allocations.childhood)) {
		addAbilityXp(ref, xp);
	}
	for (const [ref, xp] of Object.entries(creation.allocations.laterLife)) {
		addAbilityXp(ref, xp);
	}
	for (const poolSpec of virtueEffects.bonusXpPools) {
		const poolAlloc = creation.allocations.virtuePools[poolSpec.id];
		if (!poolAlloc) continue;
		for (const [ref, xp] of Object.entries(poolAlloc)) {
			addAbilityXp(ref, xp);
		}
	}
	addAbilityXp('Parma Magica', 5);
	for (const [ref, xp] of Object.entries(
		creation.allocations.apprenticeshipAbilities,
	)) {
		addAbilityXp(ref, xp);
	}

	const existingByKey = new Map<string, AbilityEntry>();
	for (const ab of state.abilities) {
		const key = normalizeAbilityKeyForLookup(ab.ref, refs, ab.detail);
		if (!existingByKey.has(key)) {
			existingByKey.set(key, ab);
		}
	}
	const gauntletAbilities: AbilityEntry[] = [];
	for (const [key, allocated] of xpByKey.entries()) {
		const existing = existingByKey.get(key);
		const effectiveRef = existing?.ref ?? allocated.ref;
		const refNote = refs.getAbility(effectiveRef);
		const groupTemplate = resolveAbilityGroupTemplate(effectiveRef, refNote);
		const detail =
			existing?.detail !== undefined
				? existing.detail
				: groupTemplate
					? extractGroupAbilityValueFromRef(effectiveRef, groupTemplate)
					: undefined;
		gauntletAbilities.push({
			ref: effectiveRef,
			...(detail !== undefined && detail.length > 0 ? { detail } : {}),
			xp: allocated.xp,
			...(existing?.specialty ? { specialty: existing.specialty } : {}),
			...(existing?.notes ? { notes: existing.notes } : {}),
		});
	}

	const gauntletArts: CharacterData['arts'] = {};
	for (const art of ALL_ARTS) {
		const appXp = Math.max(
			0,
			Math.trunc(creation.allocations.apprenticeshipArts[art] ?? 0),
		);
		if (appXp > 0) {
			gauntletArts[art] = { xp: appXp };
		}
	}

	const gauntletCharacteristics = {} as CharacterData['characteristics'];
	for (const key of CHARACTERISTIC_KEYS) {
		gauntletCharacteristics[key] = {
			...state.characteristics[key],
			score: creation.baseCharacteristics[key],
			agingPoints: 0,
		};
	}

	return computeCharacterDerived(
		{
			...state,
			characteristics: gauntletCharacteristics,
			abilities: gauntletAbilities,
			arts: gauntletArts,
		},
		refs,
		{ linkedData: {} },
	);
}

/**
 * Computes the complete Ars Magica DE character creation summary:
 * active stages, stage-by-stage budgets, remaining points, milestone checks,
 * pre-game aging summary, and non-blocking validation issues.
 */
export function computeCreationSummary(
	state: CharacterData,
	derived: DerivedCharacterSummary,
	refs: ReferenceLookup,
): CreationSummary {
	const creation = state.creation;
	if (!creation) {
		throw new Error('computeCreationSummary requires state.creation to be set');
	}

	const isMagus = state.characterType === 'Magus';
	const isGrog = state.characterType === 'Grog';
	const overrides = creation.budgetOverrides ?? {};
	const virtueEffects = analyzeCreationVirtues(state, derived, refs);
	const issues: CreationValidationIssue[] = [];

	const addIssue = (
		stage: CreationStageId,
		code: string,
		severity: 'error' | 'warning',
		message: string,
	) => {
		issues.push({ stage, code, severity, message });
	};

	// --- Stage 1: Concept & Age ---
	const age = Math.max(5, Math.trunc(state.age));
	const apprenticeshipYears = isMagus
		? Math.max(0, Math.trunc(creation.apprenticeshipYears))
		: 0;
	const apprenticeshipStartAge = isMagus
		? Math.max(5, Math.trunc(creation.apprenticeshipStartAge))
		: age;
	const gauntletAge = isMagus
		? apprenticeshipStartAge + apprenticeshipYears
		: age;

	if (!state.name.trim() || state.name.trim() === 'Unnamed Character') {
		addIssue('concept', 'missing-name', 'warning', 'Enter a character name.');
	}
	if (isMagus && !state.house.trim()) {
		addIssue('concept', 'missing-house', 'warning', 'Select a Hermetic House.');
	}
	if (isMagus && age < gauntletAge) {
		addIssue(
			'concept',
			'age-below-gauntlet',
			'warning',
			`Starting age (${age}) is younger than Gauntlet age (${gauntletAge} = ${apprenticeshipStartAge} + ${apprenticeshipYears}).`,
		);
	}

	// --- Stage 2: Virtues & Flaws ---
	const freeVirtueSet = new Set(creation.freeVirtueIndices);
	const freeFlawSet = new Set(creation.freeFlawIndices);

	const defaultVfLimit = isGrog ? 3 : 10;
	const vfLimit =
		overrides.virtueFlawLimit !== undefined
			? Math.max(0, Math.trunc(overrides.virtueFlawLimit))
			: defaultVfLimit;

	let paidVirtuePoints = 0;
	let paidFlawPoints = 0;
	let minorFlawCount = 0;
	let storyFlawCount = 0;
	let personalityFlawCount = 0;
	let majorPersonalityFlawCount = 0;
	let socialStatusCount = 0;
	let hasHermeticFlaw = false;
	let hasGift = false;
	let grogHasMajor = false;
	let nonMagusHasHermetic = false;

	for (const v of derived.virtues) {
		const normName = normalizeName(v.displayName);
		const typesLower = v.types.map((t) => normalizeName(t));
		const isFree =
			freeVirtueSet.has(v.index) ||
			(v.cost ?? '').trim().toLowerCase() === 'free' ||
			normName === 'the gift' ||
			normName === 'hermetic magus';

		if (
			normName === 'the gift' ||
			normName === 'gentle gift' ||
			normName === 'blatant gift'
		) {
			hasGift = true;
		}
		if (
			typesLower.includes('social status') ||
			typesLower.includes('status') ||
			normName === 'hermetic magus'
		) {
			socialStatusCount += 1;
		}
		if (isGrog && v.points >= 3) {
			grogHasMajor = true;
		}
		if (!isFree) {
			paidVirtuePoints += v.points;
		}
		if (
			(isGrog && (typesLower.includes('hermetic') || normName === 'hermetic magus')) ||
			(!isMagus && !hasGift && typesLower.includes('hermetic'))
		) {
			nonMagusHasHermetic = true;
		}
		if (
			isGrog &&
			(typesLower.includes('mythic companion') ||
				isTraitDisallowedByDescriptionOrRule(
					'virtue',
					v.displayName,
					refs.getVirtue(v.ref),
				))
		) {
			addIssue(
				'virtues-flaws',
				`grog-disallowed-virtue-${v.index}`,
				'warning',
				`${v.displayName} may not be taken by Grogs.`,
			);
		}
		if (v.isCostMissing) {
			addIssue(
				'virtues-flaws',
				`missing-virtue-cost-${v.index}`,
				'warning',
				`${v.displayName} requires choosing a cost (${v.availableCosts.join(' or ')}).`,
			);
		}
		if (v.isTypeMissing) {
			addIssue(
				'virtues-flaws',
				`missing-virtue-type-${v.index}`,
				'warning',
				`${v.displayName} requires choosing a type (${v.availableTypes.join(' or ')}).`,
			);
		}
		if (v.isAbilityAccessMissing) {
			addIssue(
				'virtues-flaws',
				`missing-virtue-ability-access-${v.index}`,
				'warning',
				`${v.displayName} requires choosing an ability category (${v.availableAbilityAccessChoices.join(', ')}).`,
			);
		}
		if (v.isTargetMissing) {
			addIssue(
				'virtues-flaws',
				`missing-virtue-target-${v.index}`,
				'warning',
				`${v.displayName} requires selecting a target.`,
			);
		}
		if (v.prerequisiteWarning) {
			addIssue(
				'virtues-flaws',
				`prereq-virtue-${v.index}`,
				'warning',
				`${v.displayName}: ${v.prerequisiteWarning}.`,
			);
		}
		v.selectionWarnings.forEach((warning, wIdx) => {
			addIssue(
				'virtues-flaws',
				`compat-virtue-${v.index}-${wIdx}`,
				'warning',
				`${v.displayName}: ${warning}.`,
			);
		});
	}

	for (const f of derived.flaws) {
		const normName = normalizeName(f.displayName);
		const typesLower = f.types.map((t) => normalizeName(t));
		const isFree =
			freeFlawSet.has(f.index) ||
			(f.cost ?? '').trim().toLowerCase() === 'free';

		if (normName === 'blatant gift') {
			hasGift = true;
		}

		if (
			typesLower.includes('social status') ||
			typesLower.includes('status')
		) {
			socialStatusCount += 1;
		}
		if (typesLower.includes('hermetic')) {
			hasHermeticFlaw = true;
			if (isGrog || (!isMagus && !hasGift)) {
				nonMagusHasHermetic = true;
			}
		}
		if (typesLower.includes('story')) {
			storyFlawCount += 1;
		}
		if (typesLower.includes('personality')) {
			personalityFlawCount += 1;
			if (f.points >= 3) {
				majorPersonalityFlawCount += 1;
			}
		}
		if (isGrog && f.points >= 3) {
			grogHasMajor = true;
		}
		if (
			isGrog &&
			isTraitDisallowedByDescriptionOrRule(
				'flaw',
				f.displayName,
				refs.getFlaw(f.ref),
			)
		) {
			addIssue(
				'virtues-flaws',
				`grog-disallowed-flaw-${f.index}`,
				'warning',
				`${f.displayName} may not be taken by Grogs.`,
			);
		}
		if (!isFree) {
			paidFlawPoints += f.points;
			if (f.points === 1) {
				minorFlawCount += 1;
			}
		}
		if (f.isCostMissing) {
			addIssue(
				'virtues-flaws',
				`missing-flaw-cost-${f.index}`,
				'warning',
				`${f.displayName} requires choosing a cost (${f.availableCosts.join(' or ')}).`,
			);
		}
		if (f.isTypeMissing) {
			addIssue(
				'virtues-flaws',
				`missing-flaw-type-${f.index}`,
				'warning',
				`${f.displayName} requires choosing a type (${f.availableTypes.join(' or ')}).`,
			);
		}
		if (f.isAbilityAccessMissing) {
			addIssue(
				'virtues-flaws',
				`missing-flaw-ability-access-${f.index}`,
				'warning',
				`${f.displayName} requires choosing an ability category (${f.availableAbilityAccessChoices.join(', ')}).`,
			);
		}
		if (f.isTargetMissing) {
			addIssue(
				'virtues-flaws',
				`missing-flaw-target-${f.index}`,
				'warning',
				`${f.displayName} requires selecting a target.`,
			);
		}
		if (f.prerequisiteWarning) {
			addIssue(
				'virtues-flaws',
				`prereq-flaw-${f.index}`,
				'warning',
				`${f.displayName}: ${f.prerequisiteWarning}.`,
			);
		}
		f.selectionWarnings.forEach((warning, wIdx) => {
			addIssue(
				'virtues-flaws',
				`compat-flaw-${f.index}-${wIdx}`,
				'warning',
				`${f.displayName}: ${warning}.`,
			);
		});
	}

	const maxMinorFlaws = isGrog ? 3 : 5;
	const maxStoryFlaws = isGrog ? 0 : 1;
	const maxPersonalityFlaws = isGrog ? 1 : 2;
	const balance = paidFlawPoints - paidVirtuePoints;

	if (paidFlawPoints > vfLimit) {
		addIssue(
			'virtues-flaws',
			'flaws-over-limit',
			'warning',
			`Flaw points (${paidFlawPoints}) exceed the ${state.characterType} limit of ${vfLimit}.`,
		);
	}
	if (paidVirtuePoints > vfLimit) {
		addIssue(
			'virtues-flaws',
			'virtues-over-limit',
			'warning',
			`Virtue points (${paidVirtuePoints}) exceed the ${state.characterType} limit of ${vfLimit}.`,
		);
	}
	if (paidVirtuePoints > paidFlawPoints) {
		addIssue(
			'virtues-flaws',
			'virtues-exceed-flaws',
			'warning',
			`Virtues (${paidVirtuePoints} pts) exceed Flaws (${paidFlawPoints} pts) by ${paidVirtuePoints - paidFlawPoints}.`,
		);
	}
	if (isGrog && hasGift) {
		addIssue(
			'virtues-flaws',
			'grog-has-gift',
			'warning',
			'Grogs may not have The Gift.',
		);
	}
	if (grogHasMajor) {
		addIssue(
			'virtues-flaws',
			'grog-major-vf',
			'warning',
			'Grogs may not take Major Virtues or Major Flaws.',
		);
	}
	if (minorFlawCount > maxMinorFlaws) {
		addIssue(
			'virtues-flaws',
			'too-many-minor-flaws',
			'warning',
			`Too many Minor Flaws (${minorFlawCount}; maximum ${maxMinorFlaws}).`,
		);
	}
	if (storyFlawCount > maxStoryFlaws) {
		addIssue(
			'virtues-flaws',
			'too-many-story-flaws',
			'warning',
			isGrog
				? 'Grogs may not take Story Flaws.'
				: `Too many Story Flaws (${storyFlawCount}; maximum ${maxStoryFlaws}).`,
		);
	}
	if (personalityFlawCount > maxPersonalityFlaws) {
		addIssue(
			'virtues-flaws',
			'too-many-personality-flaws',
			'warning',
			`Too many Personality Flaws (${personalityFlawCount}; maximum ${maxPersonalityFlaws}).`,
		);
	}
	if (!isGrog && majorPersonalityFlawCount > 1) {
		addIssue(
			'virtues-flaws',
			'too-many-major-personality',
			'warning',
			`At most 1 Major Personality Flaw is allowed (${majorPersonalityFlawCount} taken).`,
		);
	}
	if (socialStatusCount === 0) {
		addIssue(
			'virtues-flaws',
			'missing-social-status',
			'warning',
			'Every character needs a Social Status Virtue or Flaw (e.g. Free Man, Covenfolk, Hermetic Magus).',
		);
	} else if (socialStatusCount > 1) {
		addIssue(
			'virtues-flaws',
			'multiple-social-status',
			'warning',
			`Characters normally have only 1 Social Status (${socialStatusCount} selected).`,
		);
	}
	if (isMagus && !hasHermeticFlaw) {
		addIssue(
			'virtues-flaws',
			'magus-needs-hermetic-flaw',
			'warning',
			'Magi must take at least 1 Hermetic Flaw.',
		);
	}
	if (nonMagusHasHermetic) {
		addIssue(
			'virtues-flaws',
			'non-magus-hermetic',
			'warning',
			isGrog
				? 'Grogs may not take Hermetic Virtues or Flaws.'
				: `${state.characterType} characters cannot normally take Hermetic Virtues or Flaws without The Gift.`,
		);
	}

	// --- Stage 3: Characteristics ---
	const charBudget =
		overrides.characteristicPoints !== undefined
			? Math.trunc(overrides.characteristicPoints)
			: 7 + virtueEffects.characteristicPointModifier;

	let charSpent = 0;
	for (const key of CHARACTERISTIC_KEYS) {
		const baseScore = creation.baseCharacteristics[key] ?? 0;
		charSpent += characteristicPointCost(baseScore);
		if (baseScore > 3 || baseScore < -3) {
			addIssue(
				'characteristics',
				`char-range-${key}`,
				'warning',
				`Base ${key.toUpperCase()} (${baseScore}) is outside the standard −3 to +3 creation range (use Great/Poor Characteristic to exceed ±3).`,
			);
		}
	}
	const charRemaining = charBudget - charSpent;
	if (charRemaining < 0) {
		addIssue(
			'characteristics',
			'characteristics-overspent',
			'warning',
			`Characteristic points overspent by ${Math.abs(charRemaining)} (${charSpent} / ${charBudget}).`,
		);
	}

	// --- Stage 4: Early Childhood ---
	const childhoodBudget =
		overrides.childhoodXp !== undefined
			? Math.max(0, Math.trunc(overrides.childhoodXp))
			: 45;
	const childhoodSpent = sumXpRecord(creation.allocations.childhood);
	const childhoodRemaining = childhoodBudget - childhoodSpent;
	const nativeLanguageSet = Boolean(
		creation.nativeLanguageRef && creation.nativeLanguageRef.trim().length > 0,
	);

	if (!nativeLanguageSet) {
		addIssue(
			'early-childhood',
			'missing-native-language',
			'warning',
			'Choose a Native Language (granted free at Score 5 / 75 XP).',
		);
	}
	if (childhoodRemaining < 0) {
		addIssue(
			'early-childhood',
			'childhood-overspent',
			'warning',
			`Early Childhood XP overspent by ${Math.abs(childhoodRemaining)} (${childhoodSpent} / ${childhoodBudget}).`,
		);
	}
	for (const [ref, xp] of Object.entries(creation.allocations.childhood)) {
		if (xp <= 0) continue;
		const abRef = refs.getAbility(ref);
		const name = wikilinkDisplayLabel(ref) || abRef?.name || ref;
		if (!isEarlyChildhoodAbility(name, abRef?.name)) {
			addIssue(
				'early-childhood',
				`non-childhood-ability-${normalizeName(name)}`,
				'warning',
				`${name} is not on the standard Early Childhood ability list.`,
			);
		}
	}

	// --- Stage 5: Later Life ---
	const laterLifeYears = isMagus
		? Math.max(0, apprenticeshipStartAge - 5)
		: Math.max(0, age - 5);
	const laterLifeRate =
		overrides.laterLifeRate !== undefined
			? Math.max(0, Math.trunc(overrides.laterLifeRate))
			: virtueEffects.laterLifeXpRate;
	const laterLifeBudget = laterLifeYears * laterLifeRate;
	const laterLifeSpent = sumXpRecord(creation.allocations.laterLife);
	const laterLifeRemaining = laterLifeBudget - laterLifeSpent;

	if (laterLifeRemaining < 0) {
		addIssue(
			'later-life',
			'later-life-overspent',
			'warning',
			`Later Life XP overspent by ${Math.abs(laterLifeRemaining)} (${laterLifeSpent} / ${laterLifeBudget}).`,
		);
	}

	const virtuePools = virtueEffects.bonusXpPools.map((spec) => {
		const alloc = creation.allocations.virtuePools[spec.id] ?? {};
		const spent = sumXpRecord(alloc);
		const remaining = spec.budget - spent;
		if (remaining < 0) {
			addIssue(
				'later-life',
				`virtue-pool-overspent-${spec.id}`,
				'warning',
				`${spec.label} pool overspent by ${Math.abs(remaining)} XP (${spent} / ${spec.budget}).`,
			);
		}
		for (const [ref, xp] of Object.entries(alloc)) {
			if (xp <= 0) continue;
			const abRef = refs.getAbility(ref);
			const name = wikilinkDisplayLabel(ref) || abRef?.name || ref;
			if (
				!isAbilityAllowedInPool(
					name,
					abRef?.abilityType ?? null,
					spec.allowedCategories,
					spec.allowedAbilityNames,
					abRef?.name,
				)
			) {
				addIssue(
					'later-life',
					`virtue-pool-cat-${spec.id}-${normalizeName(name)}`,
					'warning',
					`${name} may not match the allowed categories for ${spec.label}.`,
				);
			}
		}
		return { spec, spent, remaining };
	});

	// Category unlock advisory for Later Life abilities (Magi do not gain Academic/Arcane until Apprenticeship)
	for (const [ref, xp] of Object.entries(creation.allocations.laterLife)) {
		if (xp <= 0) continue;
		const abRef = refs.getAbility(ref);
		if (!abRef) continue;
		const cat = normalizeCategory(abRef.abilityType);
		if (
			!virtueEffects.unlockedCategories.has(cat) &&
			!isSpecificAbilityUnlocked(abRef, virtueEffects.unlockedAbilityKeys)
		) {
			const magusHint =
				isMagus && (cat === 'Academic' || cat === 'Arcane')
					? ` Magi cannot access ${cat} Abilities until Apprenticeship unless unlocked by a pre-Apprenticeship Virtue.`
					: ' Normally requires an unlocking Virtue or Social Status.';
			addIssue(
				'later-life',
				`locked-cat-${normalizeName(abRef.name)}`,
				'warning',
				`${abRef.name} is ${indefiniteArticle(cat)} ${cat} Ability.${magusHint}`,
			);
		}
	}

	// --- Stage 6: Apprenticeship (Magi only) ---
	const apprenticeshipXpBudget = isMagus
		? overrides.apprenticeshipXp !== undefined
			? Math.max(0, Math.trunc(overrides.apprenticeshipXp))
			: Math.max(0, 240 + virtueEffects.apprenticeshipXpModifier)
		: 0;
	const apprenticeshipSpellLevelsBudget = isMagus
		? overrides.apprenticeshipSpellLevels !== undefined
			? Math.max(0, Math.trunc(overrides.apprenticeshipSpellLevels))
			: Math.max(0, 120 + virtueEffects.apprenticeshipSpellLevelsModifier)
		: 0;

	const apprenticeshipAbilitiesXpSpent = isMagus
		? sumXpRecord(creation.allocations.apprenticeshipAbilities)
		: 0;
	const apprenticeshipArtsXpSpent = isMagus
		? sumArtRecord(creation.allocations.apprenticeshipArts)
		: 0;
	const apprenticeshipMasteryXpSpent = isMagus
		? sumXpRecord(creation.allocations.apprenticeshipMastery)
		: 0;
	const apprenticeshipXpSpent =
		apprenticeshipAbilitiesXpSpent +
		apprenticeshipArtsXpSpent +
		apprenticeshipMasteryXpSpent;
	const apprenticeshipXpRemaining =
		apprenticeshipXpBudget - apprenticeshipXpSpent;

	// Separate Apprenticeship vs Post-Gauntlet spells cleanly
	const apprenticeshipSpells = isMagus
		? derived.spells.filter((sp) => sp.creationStage !== 'post-gauntlet')
		: [];
	const postGauntletSpells = isMagus
		? derived.spells.filter((sp) => sp.creationStage === 'post-gauntlet')
		: [];

	const apprenticeshipSpellLevelsSpent = apprenticeshipSpells.reduce(
		(sum, sp) => sum + (sp.level ?? 0),
		0,
	);
	const apprenticeshipSpellLevelsRemaining =
		apprenticeshipSpellLevelsBudget - apprenticeshipSpellLevelsSpent;

	// Post-Gauntlet
	const postGauntletYears = isMagus ? Math.max(0, age - gauntletAge) : 0;
	const postGauntletRate =
		overrides.postGauntletRate !== undefined
			? Math.max(0, Math.trunc(overrides.postGauntletRate))
			: 30;
	const postGauntletXpBudget = postGauntletYears * postGauntletRate;
	const legacyConvertedSpellLevels =
		isMagus && postGauntletYears > 0
			? Math.max(0, Math.trunc(creation.allocations.postGauntletSpellLevels))
			: 0;
	const postGauntletSpellLevelsFromSpells = postGauntletSpells.reduce(
		(sum, sp) => sum + (sp.level ?? 0),
		0,
	);
	const postGauntletSpellLevelsXpSpent =
		postGauntletSpellLevelsFromSpells + legacyConvertedSpellLevels;
	const postGauntletAbilitiesXpSpent =
		isMagus && postGauntletYears > 0
			? sumXpRecord(creation.allocations.postGauntletAbilities)
			: 0;
	const postGauntletArtsXpSpent =
		isMagus && postGauntletYears > 0
			? sumArtRecord(creation.allocations.postGauntletArts)
			: 0;
	const postGauntletMasteryXpSpent =
		isMagus && postGauntletYears > 0
			? sumXpRecord(creation.allocations.postGauntletMastery)
			: 0;
	const postGauntletXpSpent =
		postGauntletAbilitiesXpSpent +
		postGauntletArtsXpSpent +
		postGauntletMasteryXpSpent +
		postGauntletSpellLevelsXpSpent;
	const postGauntletXpRemaining = postGauntletXpBudget - postGauntletXpSpent;

	if (isMagus && apprenticeshipXpRemaining < 0) {
		addIssue(
			'apprenticeship',
			'apprenticeship-xp-overspent',
			'warning',
			`Apprenticeship XP overspent by ${Math.abs(apprenticeshipXpRemaining)} (${apprenticeshipXpSpent} / ${apprenticeshipXpBudget}).`,
		);
	}
	if (isMagus && apprenticeshipSpellLevelsRemaining < 0) {
		addIssue(
			'apprenticeship',
			'spell-levels-overspent',
			'warning',
			`Apprenticeship spell levels overspent by ${Math.abs(apprenticeshipSpellLevelsRemaining)} (${apprenticeshipSpellLevelsSpent} / ${apprenticeshipSpellLevelsBudget}).`,
		);
	}
	if (isMagus && postGauntletYears === 0 && postGauntletSpells.length > 0) {
		addIssue(
			'post-gauntlet',
			'post-gauntlet-spells-without-years',
			'warning',
			`${postGauntletSpells.length} Post-Gauntlet spell${postGauntletSpells.length === 1 ? '' : 's'} selected, but starting age (${age}) has no Post-Gauntlet years.`,
		);
	}

	// Category unlock advisory for Apprenticeship & Post-Gauntlet abilities
	if (isMagus) {
		for (const [ref, xp] of Object.entries(
			creation.allocations.apprenticeshipAbilities,
		)) {
			if (xp <= 0) continue;
			const abRef = refs.getAbility(ref);
			if (!abRef) continue;
			const cat = normalizeCategory(abRef.abilityType);
			if (
				!virtueEffects.apprenticeshipUnlockedCategories.has(cat) &&
				!isSpecificAbilityUnlocked(abRef, virtueEffects.unlockedAbilityKeys)
			) {
				addIssue(
					'apprenticeship',
					`locked-app-cat-${normalizeName(abRef.name)}`,
					'warning',
					`${abRef.name} is ${indefiniteArticle(cat)} ${cat} Ability; normally requires an unlocking Virtue or Social Status.`,
				);
			}
		}

		for (const [ref, xp] of Object.entries(
			creation.allocations.postGauntletAbilities,
		)) {
			if (xp <= 0) continue;
			const abRef = refs.getAbility(ref);
			if (!abRef) continue;
			const cat = normalizeCategory(abRef.abilityType);
			if (
				!virtueEffects.apprenticeshipUnlockedCategories.has(cat) &&
				!isSpecificAbilityUnlocked(abRef, virtueEffects.unlockedAbilityKeys)
			) {
				addIssue(
					'post-gauntlet',
					`locked-post-cat-${normalizeName(abRef.name)}`,
					'warning',
					`${abRef.name} is ${indefiniteArticle(cat)} ${cat} Ability; normally requires an unlocking Virtue or Social Status.`,
				);
			}
		}
	}

	// Parma Magica cannot be raised above Score 1 before completing Apprenticeship
	const hasParmaAllocation = (map: Record<string, number> | undefined): boolean => {
		if (!map) return false;
		for (const [ref, xp] of Object.entries(map)) {
			if (xp <= 0) continue;
			const abRef = refs.getAbility(ref);
			const name = normalizeName(abRef?.name ?? ref);
			if (name === 'parma magica') {
				return true;
			}
		}
		return false;
	};

	const parmaPreGauntletStages: CreationStageId[] = [];
	if (hasParmaAllocation(creation.allocations.childhood)) {
		parmaPreGauntletStages.push('early-childhood');
	}
	if (
		hasParmaAllocation(creation.allocations.laterLife) ||
		Object.values(creation.allocations.virtuePools).some((pool) =>
			hasParmaAllocation(pool),
		)
	) {
		parmaPreGauntletStages.push('later-life');
	}
	if (isMagus && hasParmaAllocation(creation.allocations.apprenticeshipAbilities)) {
		parmaPreGauntletStages.push('apprenticeship');
	}
	for (const stageId of parmaPreGauntletStages) {
		addIssue(
			stageId,
			`parma-before-gauntlet-${stageId}`,
			'warning',
			'Parma Magica cannot exceed Score 1 before completing Apprenticeship (raise it in Stage 7 Post-Gauntlet instead).',
		);
	}

	// Mandatory Apprenticeship Milestones (evaluated at end-of-Apprenticeship so Stage 7 changes don't drift Stage 6)
	const apprenticeshipDerived = isMagus
		? computeApprenticeshipDerived(state, derived, refs)
		: derived;
	const findDerivedAbility = (canonicalName: string) => {
		const target = normalizeName(canonicalName);
		return apprenticeshipDerived.abilities.find((ab) => {
			const norm = normalizeName(ab.displayName);
			return (
				norm === target ||
				norm.startsWith(`${target}:`) ||
				norm.startsWith(`${target} (`)
			);
		});
	};

	const milestones: MandatoryMilestoneStatus[] = [];
	if (isMagus) {
		const defs: readonly {
			id: MandatoryMilestoneStatus['id'];
			label: string;
			abilityName: string;
			requiredScore: number;
			isFree: boolean;
		}[] = [
			{
				id: 'latin',
				label: 'Latin',
				abilityName: 'Latin',
				requiredScore: 4,
				isFree: false,
			},
			{
				id: 'artes-liberales',
				label: 'Artes Liberales',
				abilityName: 'Artes Liberales',
				requiredScore: 1,
				isFree: false,
			},
			{
				id: 'magic-theory',
				label: 'Magic Theory',
				abilityName: 'Magic Theory',
				requiredScore: 3,
				isFree: false,
			},
			{
				id: 'parma-magica',
				label: 'Parma Magica',
				abilityName: 'Parma Magica',
				requiredScore: 1,
				isFree: true,
			},
		];

		for (const def of defs) {
			const ab = findDerivedAbility(def.abilityName);
			const currentScore = ab?.baseScore ?? 0;
			const currentXp = ab?.xp ?? 0;
			const hasAffinity = ab?.hasAffinity ?? false;
			const requiredXp = minRawXpForScore(def.requiredScore, 5, hasAffinity);
			const neededAdditionalRawXp = Math.max(0, requiredXp - currentXp);
			const met = currentScore >= def.requiredScore;

			milestones.push({
				id: def.id,
				label: def.label,
				abilityName: def.abilityName,
				requiredScore: def.requiredScore,
				currentScore,
				currentXp,
				neededAdditionalRawXp,
				isFree: def.isFree,
				met,
			});

			if (!met) {
				addIssue(
					'apprenticeship',
					`milestone-${def.id}`,
					'warning',
					`Apprenticeship requires ${def.label} at least Score ${def.requiredScore} (currently ${currentScore}).`,
				);
			}
		}
	}

	// Apprenticeship spell max level checks: Te + Fo + Focus + Potent + Int + Magic Theory + 3 (halved per Deficient Art)
	const spellCapChecks: StartingSpellCapCheck[] = [];
	if (isMagus) {
		for (const sp of apprenticeshipSpells) {
			const capInfo = computeStartingSpellMaxLevel(apprenticeshipDerived, sp, {
				magicalFocus: sp.magicalFocus,
				potentMagic: sp.potentMagic,
			});
			const maxAllowedLevel = capInfo?.maxAllowedLevel ?? null;
			const exceedsCap =
				sp.level !== null &&
				maxAllowedLevel !== null &&
				sp.level > maxAllowedLevel;
			spellCapChecks.push({
				spellIndex: sp.index,
				spellName: sp.displayName,
				level: sp.level,
				maxAllowedLevel,
				exceedsCap,
			});
			if (exceedsCap && maxAllowedLevel !== null) {
				addIssue(
					'apprenticeship',
					`spell-cap-${sp.index}`,
					'warning',
					`${sp.displayName} (Lvl ${sp.level}) exceeds apprenticeship spell cap ${maxAllowedLevel} (${capInfo?.formulaText ?? `${sp.technique} + ${sp.form} + Int + MT + 3`}).`,
				);
			}
		}
	}

	// --- Age-based Ability Score Cap checks ---
	const abilityCapForAge = maxCreationAbilityScore(age, false);
	for (const ab of derived.abilities) {
		const cap = maxCreationAbilityScore(age, ab.hasAffinity);
		if (ab.baseScore > cap) {
			addIssue(
				'later-life',
				`ability-cap-${ab.index}`,
				'warning',
				`${ab.displayName} base score (${ab.baseScore}) exceeds creation maximum of ${cap} for age ${age}.`,
			);
		}
	}

	// --- Stage 7: Post-Gauntlet & Pre-Game Aging ---
	const aging = computePreGameAging(
		creation.baseCharacteristics,
		age,
		creation.aging,
		virtueEffects,
	);
	const agingEnabled = aging.requiredYears.length > 0;
	const postGauntletEnabled =
		(isMagus && (postGauntletYears > 0 || postGauntletSpells.length > 0)) ||
		agingEnabled;

	if (isMagus && postGauntletYears > 0 && postGauntletXpRemaining < 0) {
		addIssue(
			'post-gauntlet',
			'post-gauntlet-overspent',
			'warning',
			`Post-Gauntlet XP overspent by ${Math.abs(postGauntletXpRemaining)} (${postGauntletXpSpent} / ${postGauntletXpBudget}).`,
		);
	}
	if (agingEnabled && aging.unrolledCount > 0) {
		addIssue(
			'post-gauntlet',
			'aging-unrolled',
			'warning',
			`${aging.unrolledCount} pre-game aging roll${aging.unrolledCount === 1 ? '' : 's'} remaining (ages ${aging.agingStartAge}–${age}).`,
		);
	}
	if (agingEnabled && aging.unresolvedChoiceCount > 0) {
		addIssue(
			'post-gauntlet',
			'aging-unresolved-choices',
			'warning',
			`${aging.unresolvedChoiceCount} aging roll${aging.unresolvedChoiceCount === 1 ? '' : 's'} still need a Characteristic chosen.`,
		);
	}
	if (agingEnabled && aging.unresolvedCrisisCount > 0) {
		addIssue(
			'post-gauntlet',
			'aging-unresolved-crisis',
			'warning',
			`${aging.unresolvedCrisisCount} Aging Cris${aging.unresolvedCrisisCount === 1 ? 'is needs' : 'es need'} a Crisis roll.`,
		);
	}
	if (aging.finalDecrepitudeScore >= 5) {
		addIssue(
			'post-gauntlet',
			'decrepitude-fatal',
			'warning',
			'Decrepitude reached 5 during pre-game aging (character is bedridden / near death).',
		);
	}

	// --- Stage 8: Final Touches ---
	if (state.personalityTraits.length === 0) {
		addIssue(
			'final-touches',
			'no-personality-traits',
			'warning',
			'Consider adding 1–3 Personality Traits (e.g. Brave +2, Loyal +2).',
		);
	} else if (
		isGrog &&
		!state.personalityTraits.some((t) =>
			normalizeName(t.name).includes('loyal'),
		)
	) {
		addIssue(
			'final-touches',
			'grog-loyal-trait',
			'warning',
			'Grogs typically have a Loyal personality trait.',
		);
	}

	// Group issues by stage
	const issuesByStage = {} as Record<CreationStageId, CreationValidationIssue[]>;
	for (const stageId of CREATION_STAGE_ORDER) {
		issuesByStage[stageId] = [];
	}
	for (const issue of issues) {
		issuesByStage[issue.stage].push(issue);
	}

	// Active stages list
	const activeStages: CreationStageId[] = CREATION_STAGE_ORDER.filter((id) => {
		if (id === 'apprenticeship') return isMagus;
		if (id === 'post-gauntlet') return postGauntletEnabled;
		return true;
	});

	// Per-stage status pills
	const totalVirtuePoolRemaining = virtuePools.reduce(
		(sum, p) => sum + p.remaining,
		0,
	);
	const totalLaterLifeRemaining = laterLifeRemaining + totalVirtuePoolRemaining;

	const stageStatuses: Record<CreationStageId, StageStatusSummary> = {
		concept: {
			id: 'concept',
			...STAGE_METADATA.concept,
			status:
				issuesByStage.concept.length > 0 ? 'warning' : 'complete',
			badgeText:
				issuesByStage.concept.length > 0
					? `${issuesByStage.concept.length} check`
					: `Age ${age}`,
		},
		'virtues-flaws': {
			id: 'virtues-flaws',
			...STAGE_METADATA['virtues-flaws'],
			status:
				issuesByStage['virtues-flaws'].length > 0
					? 'warning'
					: balance === 0
						? 'complete'
						: 'remaining',
			badgeText:
				balance > 0
					? `${balance} V left`
					: balance < 0
						? `${Math.abs(balance)} F over`
						: `${paidVirtuePoints}/${vfLimit}`,
		},
		characteristics: {
			id: 'characteristics',
			...STAGE_METADATA.characteristics,
			status:
				charRemaining < 0 || issuesByStage.characteristics.length > 0
					? 'warning'
					: charRemaining === 0
						? 'complete'
						: 'remaining',
			badgeText:
				charRemaining === 0
					? '0 left'
					: charRemaining > 0
						? `${charRemaining} left`
						: `${Math.abs(charRemaining)} over`,
		},
		'early-childhood': {
			id: 'early-childhood',
			...STAGE_METADATA['early-childhood'],
			status:
				childhoodRemaining < 0 || issuesByStage['early-childhood'].length > 0
					? 'warning'
					: childhoodRemaining === 0 && nativeLanguageSet
						? 'complete'
						: 'remaining',
			badgeText:
				childhoodRemaining === 0
					? '0 XP'
					: childhoodRemaining > 0
						? `${childhoodRemaining} XP`
						: `${Math.abs(childhoodRemaining)} over`,
		},
		'later-life': {
			id: 'later-life',
			...STAGE_METADATA['later-life'],
			status:
				laterLifeRemaining < 0 ||
				virtuePools.some((p) => p.remaining < 0) ||
				issuesByStage['later-life'].length > 0
					? 'warning'
					: totalLaterLifeRemaining === 0
						? 'complete'
						: 'remaining',
			badgeText:
				totalLaterLifeRemaining === 0
					? '0 XP'
					: totalLaterLifeRemaining > 0
						? `${totalLaterLifeRemaining} XP`
						: `${Math.abs(totalLaterLifeRemaining)} over`,
		},
		apprenticeship: {
			id: 'apprenticeship',
			...STAGE_METADATA.apprenticeship,
			status:
				apprenticeshipXpRemaining < 0 ||
				apprenticeshipSpellLevelsRemaining < 0 ||
				issuesByStage.apprenticeship.length > 0
					? 'warning'
					: apprenticeshipXpRemaining === 0 &&
						  apprenticeshipSpellLevelsRemaining === 0
						? 'complete'
						: 'remaining',
			badgeText: `${apprenticeshipXpRemaining} XP · ${apprenticeshipSpellLevelsRemaining} lvl`,
		},
		'post-gauntlet': {
			id: 'post-gauntlet',
			...STAGE_METADATA['post-gauntlet'],
			status:
				issuesByStage['post-gauntlet'].length > 0
					? 'warning'
					: postGauntletXpRemaining === 0 &&
						  aging.unrolledCount === 0 &&
						  aging.unresolvedChoiceCount === 0 &&
						  aging.unresolvedCrisisCount === 0
						? 'complete'
						: 'remaining',
			badgeText:
				agingEnabled && aging.unrolledCount > 0
					? `${aging.unrolledCount} rolls`
					: isMagus && postGauntletYears > 0
						? `${postGauntletXpRemaining} XP`
						: 'Aged',
		},
		'final-touches': {
			id: 'final-touches',
			...STAGE_METADATA['final-touches'],
			status:
				issues.length === 0 ? 'complete' : 'remaining',
			badgeText:
				issues.length === 0 ? 'Ready' : `${issues.length} note${issues.length === 1 ? '' : 's'}`,
		},
	};

	return {
		activeStages,
		stageStatuses,
		virtueEffects,
		virtuesFlaws: {
			limit: vfLimit,
			paidVirtuePoints,
			paidFlawPoints,
			balance,
			remainingVirtuePoints: Math.max(0, paidFlawPoints - paidVirtuePoints),
			minorFlawCount,
			maxMinorFlaws,
			storyFlawCount,
			maxStoryFlaws,
			personalityFlawCount,
			majorPersonalityFlawCount,
			maxPersonalityFlaws,
			hasSocialStatus: socialStatusCount > 0,
			socialStatusCount,
			hasHermeticFlaw,
			hasGift,
		},
		characteristics: {
			budget: charBudget,
			spent: charSpent,
			remaining: charRemaining,
		},
		earlyChildhood: {
			nativeLanguageSet,
			budget: childhoodBudget,
			spent: childhoodSpent,
			remaining: childhoodRemaining,
		},
		laterLife: {
			years: laterLifeYears,
			rate: laterLifeRate,
			budget: laterLifeBudget,
			spent: laterLifeSpent,
			remaining: laterLifeRemaining,
			virtuePools,
		},
		apprenticeship: {
			enabled: isMagus,
			years: apprenticeshipYears,
			xpBudget: apprenticeshipXpBudget,
			xpSpent: apprenticeshipXpSpent,
			abilitiesXpSpent: apprenticeshipAbilitiesXpSpent,
			artsXpSpent: apprenticeshipArtsXpSpent,
			masteryXpSpent: apprenticeshipMasteryXpSpent,
			xpRemaining: apprenticeshipXpRemaining,
			spellLevelsBudget: apprenticeshipSpellLevelsBudget,
			spellLevelsSpent: apprenticeshipSpellLevelsSpent,
			spellLevelsRemaining: apprenticeshipSpellLevelsRemaining,
			spellCount: apprenticeshipSpells.length,
			milestones,
			spellCapChecks,
		},
		postGauntlet: {
			enabled: postGauntletEnabled,
			years: postGauntletYears,
			rate: postGauntletRate,
			xpBudget: postGauntletXpBudget,
			xpSpent: postGauntletXpSpent,
			abilitiesXpSpent: postGauntletAbilitiesXpSpent,
			artsXpSpent: postGauntletArtsXpSpent,
			spellLevelsFromSpells: postGauntletSpellLevelsFromSpells,
			legacyConvertedSpellLevels,
			spellLevelsXpSpent: postGauntletSpellLevelsXpSpent,
			spellCount: postGauntletSpells.length,
			masteryXpSpent: postGauntletMasteryXpSpent,
			xpRemaining: postGauntletXpRemaining,
			agingEnabled,
			aging,
		},
		abilityCapForAge,
		issues,
		issuesByStage,
	};
}
