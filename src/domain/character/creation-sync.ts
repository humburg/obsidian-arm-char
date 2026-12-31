import type { ReferenceLookup } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import {
	CHARACTERISTIC_KEYS,
	type CharacterType,
	type CharacteristicKey,
} from '../shared/types';
import {
	extractGroupAbilityValueFromRef,
	formatGroupAbilityRef,
	getAbilityInstanceKey,
	parseAbilityGroupTemplate,
	resolveAbilityGroupTemplate,
	resolveKnownGroupedAbilityRef,
} from './ability-groups';
import { computePreGameAging } from './creation-aging';
import {
	buildHouseFreeVirtueEntry,
	getHousePackage,
	resolveVirtueEntry,
} from './creation-houses';
import type {
	CharacterCreationState,
	CreationAgingConfig,
	CreationAllocations,
} from './creation-types';
import { analyzeCreationVirtues } from './creation-virtues';
import { ALL_ARTS, computeCharacterDerived } from './rules';
import type { AbilityEntry, CharacterData, VirtueFlawEntry } from './types';

function createEmptyAllocations(): CreationAllocations {
	return {
		childhood: {},
		laterLife: {},
		virtuePools: {},
		apprenticeshipAbilities: {},
		apprenticeshipArts: {},
		apprenticeshipMastery: {},
		postGauntletAbilities: {},
		postGauntletArts: {},
		postGauntletSpellLevels: 0,
		postGauntletMastery: {},
	};
}

export function createDefaultAgingConfig(): CreationAgingConfig {
	return {
		livingConditionsModifier: 0,
		otherModifier: 0,
		longevityRitualBonus: 0,
		autoLongevityWarping: true,
		extraWarpingXp: 0,
		years: [],
	};
}

function createZeroBaseCharacteristics(): Record<CharacteristicKey, number> {
	const result = {} as Record<CharacteristicKey, number>;
	for (const key of CHARACTERISTIC_KEYS) {
		result[key] = 0;
	}
	return result;
}

/**
 * Creates an initialized `CharacterCreationState` tailored to the character's type and House.
 */
export function createInitialCreationState(
	characterType: CharacterType,
	house?: string,
	existingCharacteristics?: CharacterData['characteristics'],
): CharacterCreationState {
	const baseCharacteristics = createZeroBaseCharacteristics();
	if (existingCharacteristics) {
		for (const key of CHARACTERISTIC_KEYS) {
			baseCharacteristics[key] = existingCharacteristics[key].score;
		}
	}

	const housePkg = characterType === 'Magus' && house ? getHousePackage(house) : null;
	const defaultHouseChoice = housePkg?.virtueChoices?.[0]?.id;

	return {
		status: 'in_progress',
		currentStage: 'concept',
		apprenticeshipStartAge: 10,
		apprenticeshipYears: 15,
		...(defaultHouseChoice ? { houseFreeVirtueChoice: defaultHouseChoice } : {}),
		baseCharacteristics,
		freeVirtueIndices: [],
		freeFlawIndices: [],
		allocations: createEmptyAllocations(),
		aging: createDefaultAgingConfig(),
	};
}

function normalizeAbilityKey(
	ref: string,
	refs: ReferenceLookup,
	explicitDetail?: string,
): string {
	return getAbilityInstanceKey(ref, refs, explicitDetail);
}

function resolveCanonicalAbilityRef(
	rawNameOrRef: string,
	refs: ReferenceLookup,
): string {
	return resolveKnownGroupedAbilityRef(rawNameOrRef, refs).ref;
}

function findExistingSpecializedRefForPath(
	pathLower: string,
	state: CharacterData,
	refs: ReferenceLookup,
): string | null {
	for (const ab of state.abilities) {
		const resolved = refs.getAbility(ab.ref);
		if (!resolved || resolved.path.toLowerCase() !== pathLower) {
			continue;
		}
		const template = parseAbilityGroupTemplate(resolved.name);
		if (!template) {
			continue;
		}
		const detail =
			ab.detail !== undefined
				? ab.detail.trim()
				: extractGroupAbilityValueFromRef(ab.ref, template);
		if (detail) {
			return formatGroupAbilityRef(resolved, template, detail, ab.ref);
		}
	}
	return null;
}

function rekeyXpRecord(
	record: Record<string, number>,
	oldKey: string,
	nextRef: string,
	refs: ReferenceLookup,
): Record<string, number> {
	let changed = false;
	const entries = Object.entries(record);
	const out: Record<string, number> = {};
	for (const [ref, xp] of entries) {
		if (getAbilityInstanceKey(ref, refs) === oldKey) {
			changed = true;
			out[nextRef] = (out[nextRef] ?? 0) + xp;
		} else {
			out[ref] = (out[ref] ?? 0) + xp;
		}
	}
	return changed ? out : record;
}

/**
 * Updates the variable part (`detail`) of a group ability across `state.abilities` and all
 * creation allocation maps (plus `nativeLanguageRef` and matching Virtue/Flaw ability targets),
 * preserving key ordering. Returns `{ state, collided }` where `collided` is true when another
 * distinct instance already uses the target key (in which case no merge is performed).
 */
export function renameCreationAbilityDetail(
	state: CharacterData,
	oldRef: string,
	nextDetail: string,
	refs: ReferenceLookup,
): { state: CharacterData; nextRef: string; collided: boolean } {
	const refNote = refs.getAbility(oldRef);
	const template = resolveAbilityGroupTemplate(oldRef, refNote);
	if (!template) {
		return { state, nextRef: oldRef, collided: false };
	}

	const oldKey = getAbilityInstanceKey(oldRef, refs);
	const nextRef = formatGroupAbilityRef(refNote, template, nextDetail, oldRef);
	const nextKey = getAbilityInstanceKey(nextRef, refs, nextDetail);
	const nextDetailOpt = nextDetail.length > 0 ? nextDetail : undefined;

	if (oldKey === nextKey) {
		const nextAbilities = state.abilities.map((ab) =>
			getAbilityInstanceKey(ab.ref, refs, ab.detail) === oldKey
				? { ...ab, ref: nextRef, detail: nextDetailOpt }
				: ab,
		);
		return {
			state: { ...state, abilities: nextAbilities },
			nextRef,
			collided: false,
		};
	}

	const creation = state.creation;
	const hasKeyInRecord = (
		record: Record<string, number> | undefined,
		targetKey: string,
	): boolean => {
		if (!record) return false;
		return Object.entries(record).some(
			([ref, xp]) => xp > 0 && getAbilityInstanceKey(ref, refs) === targetKey,
		);
	};

	const collisionInAbilities = state.abilities.some((ab) => {
		const k = getAbilityInstanceKey(ab.ref, refs, ab.detail);
		return k === nextKey && k !== oldKey;
	});
	const collisionInCreation = Boolean(
		creation &&
			((creation.nativeLanguageRef &&
				getAbilityInstanceKey(creation.nativeLanguageRef, refs) === nextKey) ||
				hasKeyInRecord(creation.allocations.childhood, nextKey) ||
				hasKeyInRecord(creation.allocations.laterLife, nextKey) ||
				Object.values(creation.allocations.virtuePools).some((pool) =>
					hasKeyInRecord(pool, nextKey),
				) ||
				hasKeyInRecord(creation.allocations.apprenticeshipAbilities, nextKey) ||
				hasKeyInRecord(creation.allocations.postGauntletAbilities, nextKey)),
	);

	if (collisionInAbilities || collisionInCreation) {
		return { state, nextRef: oldRef, collided: true };
	}

	const nextAbilities = state.abilities.map((ab) =>
		getAbilityInstanceKey(ab.ref, refs, ab.detail) === oldKey
			? { ...ab, ref: nextRef, detail: nextDetailOpt }
			: ab,
	);

	const oldExtractedDetail = extractGroupAbilityValueFromRef(oldRef, template);
	const updateTraitTargets = (
		entries: readonly VirtueFlawEntry[],
	): VirtueFlawEntry[] => {
		if (!oldExtractedDetail) {
			return [...entries];
		}
		return entries.map((entry) => {
			if (!entry.target) {
				return entry;
			}
			if (getAbilityInstanceKey(entry.target, refs) === oldKey) {
				return { ...entry, target: nextRef };
			}
			return entry;
		});
	};

	if (!creation) {
		return {
			state: {
				...state,
				abilities: nextAbilities,
				virtues: updateTraitTargets(state.virtues),
				flaws: updateTraitTargets(state.flaws),
			},
			nextRef,
			collided: false,
		};
	}

	const nextVirtuePools: Record<string, Record<string, number>> = {};
	for (const [poolId, poolMap] of Object.entries(
		creation.allocations.virtuePools,
	)) {
		nextVirtuePools[poolId] = rekeyXpRecord(poolMap, oldKey, nextRef, refs);
	}

	const nextNativeLanguageRef =
		creation.nativeLanguageRef &&
		getAbilityInstanceKey(creation.nativeLanguageRef, refs) === oldKey
			? nextRef
			: creation.nativeLanguageRef;

	return {
		state: {
			...state,
			abilities: nextAbilities,
			virtues: updateTraitTargets(state.virtues),
			flaws: updateTraitTargets(state.flaws),
			creation: {
				...creation,
				...(nextNativeLanguageRef
					? { nativeLanguageRef: nextNativeLanguageRef }
					: {}),
				allocations: {
					...creation.allocations,
					childhood: rekeyXpRecord(
						creation.allocations.childhood,
						oldKey,
						nextRef,
						refs,
					),
					laterLife: rekeyXpRecord(
						creation.allocations.laterLife,
						oldKey,
						nextRef,
						refs,
					),
					virtuePools: nextVirtuePools,
					apprenticeshipAbilities: rekeyXpRecord(
						creation.allocations.apprenticeshipAbilities,
						oldKey,
						nextRef,
						refs,
					),
					postGauntletAbilities: rekeyXpRecord(
						creation.allocations.postGauntletAbilities,
						oldKey,
						nextRef,
						refs,
					),
				},
			},
		},
		nextRef,
		collided: false,
	};
}

/**
 * Populates mandatory Magus starting traits (*The Gift*, *Hermetic Magus*, and House free Virtue)
 * cleanly when initializing a guided character or switching Houses during Stage 1.
 */
export function applyMagusStarterVirtues(
	state: CharacterData,
	refs: ReferenceLookup,
): CharacterData {
	if (!state.creation) {
		return state;
	}
	if (state.characterType !== 'Magus') {
		return state;
	}

	const isAutoStarterNote = (entry: VirtueFlawEntry): boolean => {
		const note = (entry.notes ?? '').toLowerCase();
		return (
			note.startsWith('house ') && note.endsWith('free virtue')
		);
	};

	const normalizeRefName = (ref: string): string =>
		wikilinkDisplayLabel(ref).trim().toLowerCase();

	// Keep existing non-House-auto virtues and rebuild free indices accurately
	const oldFreeSet = new Set(state.creation.freeVirtueIndices);
	const keptVirtues: VirtueFlawEntry[] = [];
	const nextFreeIndices: number[] = [];

	state.virtues.forEach((v, idx) => {
		if (isAutoStarterNote(v)) {
			return;
		}
		const newIdx = keptVirtues.length;
		keptVirtues.push(v);
		if (oldFreeSet.has(idx)) {
			nextFreeIndices.push(newIdx);
		}
	});

	const hasGift = keptVirtues.some((v) => {
		const n = normalizeRefName(v.ref);
		return n === 'the gift' || n === 'gentle gift' || n === 'blatant gift';
	});
	if (!hasGift) {
		const idx = keptVirtues.length;
		keptVirtues.push(resolveVirtueEntry('The Gift', refs));
		nextFreeIndices.push(idx);
	}

	const hasHermeticMagus = keptVirtues.some(
		(v) => normalizeRefName(v.ref) === 'hermetic magus',
	);
	if (!hasHermeticMagus) {
		const idx = keptVirtues.length;
		keptVirtues.push(resolveVirtueEntry('Hermetic Magus', refs));
		nextFreeIndices.push(idx);
	}

	const houseVirtue = buildHouseFreeVirtueEntry(
		state.house,
		state.creation.houseFreeVirtueChoice,
		refs,
	);
	if (houseVirtue) {
		const idx = keptVirtues.length;
		keptVirtues.push(houseVirtue);
		nextFreeIndices.push(idx);
	}

	return {
		...state,
		virtues: keptVirtues,
		creation: {
			...state.creation,
			freeVirtueIndices: Array.from(new Set(nextFreeIndices)).sort((a, b) => a - b),
		},
	};
}

/**
 * Removes auto-added Magus starting traits (*The Gift*, *Hermetic Magus*, and House
 * free Virtues) and re-indexes `creation.freeVirtueIndices` when switching away from Magus.
 */
export function removeMagusStarterVirtues(state: CharacterData): CharacterData {
	if (!state.creation) {
		return state;
	}

	const isAutoHouseNote = (entry: VirtueFlawEntry): boolean => {
		const note = (entry.notes ?? '').toLowerCase();
		return note.startsWith('house ') && note.endsWith('free virtue');
	};

	const normalizeRefName = (ref: string): string =>
		wikilinkDisplayLabel(ref).trim().toLowerCase();

	const oldFreeSet = new Set(state.creation.freeVirtueIndices);
	const keptVirtues: VirtueFlawEntry[] = [];
	const nextFreeIndices: number[] = [];

	state.virtues.forEach((v, idx) => {
		const norm = normalizeRefName(v.ref);
		const isMagusStarter =
			isAutoHouseNote(v) || norm === 'the gift' || norm === 'hermetic magus';
		if (isMagusStarter) {
			return;
		}
		const newIdx = keptVirtues.length;
		keptVirtues.push(v);
		if (oldFreeSet.has(idx)) {
			nextFreeIndices.push(newIdx);
		}
	});

	if (keptVirtues.length === state.virtues.length) {
		return state;
	}

	return {
		...state,
		virtues: keptVirtues,
		creation: {
			...state.creation,
			freeVirtueIndices: nextFreeIndices,
		},
	};
}

/**
 * Synchronizes all stage-based creation allocations, free starting traits (Native Language 75 XP,
 * Magus free Parma Magica 5 XP, Flawless Magic Mastery 1), Virtue-derived Size/Confidence,
 * and Pre-Game Aging outcomes onto the canonical `CharacterData` fields so the sheet is always
 * live and ready to play.
 */
export function syncCharacterFromCreation(
	state: CharacterData,
	refs: ReferenceLookup,
): CharacterData {
	const creation = state.creation;
	if (!creation) {
		return state;
	}

	const isMagus = state.characterType === 'Magus';
	const derivedBeforeSync = computeCharacterDerived(state, refs, {
		linkedData: {},
	});
	const virtueEffects = analyzeCreationVirtues(state, derivedBeforeSync, refs);

	// 1. Aggregate Ability XP across all creation stages
	const xpByKey = new Map<string, { ref: string; xp: number }>();
	const addAbilityXp = (rawRef: string, amount: number) => {
		if (!rawRef.trim() || amount <= 0) {
			return;
		}
		const canonicalRef = resolveCanonicalAbilityRef(rawRef, refs);
		const key = normalizeAbilityKey(canonicalRef, refs);
		const existing = xpByKey.get(key);
		if (existing) {
			existing.xp += Math.trunc(amount);
		} else {
			xpByKey.set(key, { ref: canonicalRef, xp: Math.trunc(amount) });
		}
	};

	// Free Native Language (75 XP = Score 5)
	if (creation.nativeLanguageRef && creation.nativeLanguageRef.trim()) {
		addAbilityXp(creation.nativeLanguageRef, 75);
	}

	// Free Virtue/Flaw-granted Abilities (Score 1 = 5 XP, e.g. Second Sight, Dowsing, Enchanting (Ability))
	for (const grant of virtueEffects.grantedAbilities) {
		const grantNote = refs.getAbility(grant.ref);
		const grantTemplate = grantNote
			? parseAbilityGroupTemplate(grantNote.name)
			: null;
		const specializedExisting =
			grantNote && grantTemplate
				? findExistingSpecializedRefForPath(
						grantNote.path.toLowerCase(),
						state,
						refs,
					)
				: null;
		addAbilityXp(specializedExisting ?? grant.ref, grant.xp);
	}

	// Early Childhood
	for (const [ref, xp] of Object.entries(creation.allocations.childhood)) {
		addAbilityXp(ref, xp);
	}

	// Later Life
	for (const [ref, xp] of Object.entries(creation.allocations.laterLife)) {
		addAbilityXp(ref, xp);
	}

	// Active Virtue Bonus Pools
	for (const poolSpec of virtueEffects.bonusXpPools) {
		const poolAlloc = creation.allocations.virtuePools[poolSpec.id];
		if (!poolAlloc) continue;
		for (const [ref, xp] of Object.entries(poolAlloc)) {
			addAbilityXp(ref, xp);
		}
	}

	// Apprenticeship Abilities + Free Parma Magica 1 (5 XP)
	if (isMagus) {
		addAbilityXp('Parma Magica', 5);
		for (const [ref, xp] of Object.entries(
			creation.allocations.apprenticeshipAbilities,
		)) {
			addAbilityXp(ref, xp);
		}
		for (const [ref, xp] of Object.entries(
			creation.allocations.postGauntletAbilities,
		)) {
			addAbilityXp(ref, xp);
		}
	}

	// Merge into state.abilities preserving detail, specialty, notes, and ordering
	const existingByKey = new Map<string, AbilityEntry>();
	const orderedKeys: string[] = [];
	for (const ab of state.abilities) {
		const key = normalizeAbilityKey(ab.ref, refs, ab.detail);
		if (!existingByKey.has(key)) {
			existingByKey.set(key, ab);
			orderedKeys.push(key);
		}
	}
	for (const key of xpByKey.keys()) {
		if (!existingByKey.has(key)) {
			orderedKeys.push(key);
		}
	}

	const nativeKey = creation.nativeLanguageRef?.trim()
		? normalizeAbilityKey(creation.nativeLanguageRef, refs)
		: null;

	const nextAbilities: AbilityEntry[] = [];
	for (const key of orderedKeys) {
		const allocated = xpByKey.get(key);
		const existing = existingByKey.get(key);
		if (!allocated) {
			// Drop abilities that no longer have any XP allocated during creation
			continue;
		}
		const effectiveRef = existing?.ref ?? allocated.ref;
		const refNote = refs.getAbility(effectiveRef);
		const groupTemplate = resolveAbilityGroupTemplate(effectiveRef, refNote);
		const detail =
			existing?.detail !== undefined
				? existing.detail
				: groupTemplate
					? extractGroupAbilityValueFromRef(effectiveRef, groupTemplate)
					: undefined;
		const specialty =
			key === nativeKey && creation.nativeLanguageSpecialty
				? creation.nativeLanguageSpecialty
				: existing?.specialty;
		nextAbilities.push({
			ref: effectiveRef,
			...(detail !== undefined && detail.length > 0 ? { detail } : {}),
			xp: allocated.xp,
			...(specialty ? { specialty } : {}),
			...(existing?.notes ? { notes: existing.notes } : {}),
		});
	}

	// 2. Aggregate Hermetic Arts XP
	const nextArts: CharacterData['arts'] = {};
	if (isMagus) {
		for (const art of ALL_ARTS) {
			const appXp = Math.max(
				0,
				Math.trunc(creation.allocations.apprenticeshipArts[art] ?? 0),
			);
			const postXp = Math.max(
				0,
				Math.trunc(creation.allocations.postGauntletArts[art] ?? 0),
			);
			const totalArtXp = appXp + postXp;
			if (totalArtXp > 0) {
				nextArts[art] = { xp: totalArtXp };
			}
		}
	}

	// 3. Sync Spell Mastery XP (Apprenticeship + Post-Gauntlet + Flawless Magic free 5 XP)
	const nextSpells = state.spells.map((sp) => {
		const appMastery = Math.max(
			0,
			Math.trunc(creation.allocations.apprenticeshipMastery[sp.ref] ?? 0),
		);
		const postMastery = Math.max(
			0,
			Math.trunc(creation.allocations.postGauntletMastery[sp.ref] ?? 0),
		);
		const paidMastery = appMastery + postMastery;
		const effectiveMasteryXp = virtueEffects.flawlessMagic
			? 5 + paidMastery * 2
			: paidMastery;
		return {
			...sp,
			masteryXp: effectiveMasteryXp,
		};
	});

	// 4. Apply Pre-Game Aging onto Characteristics, Apparent Age, Decrepitude, Warping, and Longevity Ritual
	const agingSummary = computePreGameAging(
		creation.baseCharacteristics,
		state.age,
		creation.aging,
		virtueEffects,
	);

	const nextCharacteristics = {} as CharacterData['characteristics'];
	for (const key of CHARACTERISTIC_KEYS) {
		const aged = agingSummary.finalCharacteristics[key];
		const existing = state.characteristics[key];
		nextCharacteristics[key] = {
			score: aged.score,
			agingPoints: aged.agingPoints,
			...(existing.description ? { description: existing.description } : {}),
		};
	}

	// 5. Sync Virtue-derived Size and Confidence unless user manually overrode them
	const nextSize = creation.manualSizeOverride
		? state.size
		: virtueEffects.sizeModifier;
	const nextConfidenceScore = creation.manualConfidenceOverride
		? state.confidenceScore
		: virtueEffects.confidenceScoreDefault;
	const nextConfidencePoints = creation.manualConfidenceOverride
		? state.confidencePoints
		: virtueEffects.confidencePointsDefault;

	return {
		...state,
		apparentAge: agingSummary.finalApparentAge,
		size: nextSize,
		confidenceScore: nextConfidenceScore,
		confidencePoints: nextConfidencePoints,
		characteristics: nextCharacteristics,
		abilities: nextAbilities,
		arts: nextArts,
		spells: nextSpells,
		status: {
			...state.status,
			decrepitudeXp: agingSummary.finalDecrepitudeXp,
			warpingXp: agingSummary.totalWarpingXp,
			longevityRitualModifier: agingSummary.longevityRitualModifier,
		},
	};
}

/**
 * Completes character creation, ensuring final sync is applied and either marking
 * `creation.status = 'completed'` or removing the creation breakdown cleanly.
 */
export function finalizeCreation(
	state: CharacterData,
	refs: ReferenceLookup,
	options: { removeCreationData?: boolean } = {},
): CharacterData {
	const synced = syncCharacterFromCreation(state, refs);
	if (!synced.creation) {
		return synced;
	}
	if (options.removeCreationData) {
		const { creation: _removed, ...clean } = synced;
		return {
			...clean,
			spells: clean.spells.map(({ creationStage: _stage, ...spell }) => spell),
		};
	}
	return {
		...synced,
		creation: {
			...synced.creation,
			status: 'completed',
		},
	};
}
