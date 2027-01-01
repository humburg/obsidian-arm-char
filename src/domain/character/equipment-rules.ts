import type { OptionalRulesSettings } from '../../settings/types';
import type {
	GearRef,
	ReferenceLookup,
	WeaponRef,
} from '../../vault/reference-types';
import { lookupKeysForRef, wikilinkDisplayLabel } from '../../vault/wikilink';
import { FORMS, TECHNIQUES, type Art } from '../shared/types';
import {
	getSpecializedGroupAbilityMatchKeys,
	parseAbilityGroupTemplate,
	stripAbilityGroupParens,
} from './ability-groups';
import type {
	ArmorItemEntry,
	BruiseCounts,
	DerivedAbility,
	DerivedAbilityGearBonus,
	DerivedArmorItem,
	DerivedBruiseSummary,
	DerivedGearItem,
	DerivedRawVisEntry,
	DerivedVisArtGroup,
	DerivedVisSummary,
	DerivedWeaponItem,
	DerivedWoundRanges,
	GearItemEntry,
	MountGait,
	RawVisEntry,
	WeaponItemEntry,
} from './types';
import {
	collectWeaponCandidateNames,
	resolveWeaponSpecialty,
} from './weapon-specialty';

export interface MountGaitEffects {
	label: string;
	missileAttackPenalty: number;
	missileDefenseAdvisory: number;
	extendedActionEf: number;
}

const MOUNT_GAIT_EFFECTS: Record<MountGait, MountGaitEffects> = {
	stationary: {
		label: 'Stationary',
		missileAttackPenalty: 0,
		missileDefenseAdvisory: 0,
		extendedActionEf: 0,
	},
	walk_trot: {
		label: 'Walk/Trot',
		missileAttackPenalty: -1,
		missileDefenseAdvisory: 1,
		extendedActionEf: 6,
	},
	canter: {
		label: 'Canter',
		missileAttackPenalty: -3,
		missileDefenseAdvisory: 3,
		extendedActionEf: 9,
	},
	gallop: {
		label: 'Gallop',
		missileAttackPenalty: -6,
		missileDefenseAdvisory: 6,
		extendedActionEf: 12,
	},
};

/** Returns Lords of Men mounted movement effects for the given horse gait. */
export function getMountGaitEffects(gait: MountGait): MountGaitEffects {
	return MOUNT_GAIT_EFFECTS[gait];
}

/** Rounds floating-point load/protection totals to 2 decimal places to avoid IEEE 754 drift. */
export function roundLoad(value: number): number {
	return Math.round(value * 100) / 100;
}

/** Rounds fractional armor totals up to the next whole number safely (Lords of Men). */
export function ceilSafe(value: number): number {
	const rounded = roundLoad(value);
	return rounded <= 0 ? 0 : Math.ceil(rounded);
}

/** Formats integer or fractional load/protection values cleanly without trailing zeros. */
export function formatLoad(value: number): string {
	const rounded = roundLoad(value);
	return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/** Returns true when an armor reference note originates from Lords of Men expanded armor rules. */
export function isLordsOfMenArmor(
	armor: Pick<{ source: string | null; armorType: string }, 'source' | 'armorType'>,
): boolean {
	const typeLower = armor.armorType.trim().toLowerCase();
	return (
		(armor.source?.toLowerCase().startsWith('lords of men') ?? false) ||
		typeLower === 'helmet' ||
		typeLower === 'surcoat/greaves'
	);
}

function sanitizeCount(value: number): number {
	return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

/** Computes Lords of Men Non-Lethal Combat bruise penalties and unconsciousness state. */
export function computeBruiseSummary(
	bruises: BruiseCounts | undefined,
	ranges: DerivedWoundRanges,
	enabled: boolean,
): DerivedBruiseSummary {
	if (!enabled || !bruises) {
		return {
			enabled,
			ranges,
			penalty: 0,
			isUnconscious: false,
		};
	}
	const penalty = -(
		sanitizeCount(bruises.light) * 1 +
		sanitizeCount(bruises.medium) * 3 +
		sanitizeCount(bruises.heavy) * 5
	);
	const isUnconscious =
		sanitizeCount(bruises.incapacitated) > 0 ||
		sanitizeCount(bruises.fatal) > 0;
	return {
		enabled: true,
		ranges,
		penalty,
		isUnconscious,
	};
}

function trailingAbilityName(raw: string): string {
	const cleaned = wikilinkDisplayLabel(raw).trim();
	const part = cleaned.split(/[/\\]/).pop() ?? cleaned;
	return part.trim().toLowerCase();
}

/**
 * Resolves a weapon's `ammoRef` only when compatible: the weapon must be a non-crossbow
 * missile weapon, the ammo note must have `isAmmunition: true`, and (when both specify
 * an ability) their trailing ability names must match case-insensitively.
 */
export function resolveValidWeaponAmmo(
	weaponRef: WeaponRef | undefined,
	ammoRef: string | undefined,
	refs: ReferenceLookup,
): WeaponRef | undefined {
	if (
		!weaponRef ||
		!ammoRef ||
		weaponRef.weaponKind !== 'missile' ||
		weaponRef.strengthAddsToDamage === false
	) {
		return undefined;
	}
	const resolvedAmmo = refs.getWeapon(ammoRef);
	if (!resolvedAmmo || !resolvedAmmo.isAmmunition) {
		return undefined;
	}
	const weaponAbility = trailingAbilityName(weaponRef.ability);
	const ammoAbility = trailingAbilityName(resolvedAmmo.ability);
	if (weaponAbility && ammoAbility && weaponAbility !== ammoAbility) {
		return undefined;
	}
	return resolvedAmmo;
}

export interface ComputedArmorSummary {
	items: DerivedArmorItem[];
	rawProtection: number;
	rawLoad: number;
	protection: number;
	load: number;
	helmetPerceptionPenalty: number;
	warnings: string[];
}

/**
 * Resolves equipped armor, applies Lords of Men fractional-sum ceiling rounding,
 * aggregates advisory helmet perception penalties, and flags stacking warnings.
 */
export function computeArmorSummary(
	entries: readonly ArmorItemEntry[],
	refs: ReferenceLookup,
	optionalRules: OptionalRulesSettings,
): ComputedArmorSummary {
	const items: DerivedArmorItem[] = entries.map((entry, index) => {
		const refNote = refs.getArmor(entry.ref);
		if (!refNote) {
			return {
				index,
				ref: entry.ref,
				displayName: wikilinkDisplayLabel(entry.ref),
				armorType: 'Body Armor',
				coverage: entry.coverage,
				effectiveCoverage: entry.coverage,
				hasPartial: true,
				hasFull: true,
				isComponent: false,
				equipped: entry.equipped,
				protection: null,
				load: null,
				perceptionPenalty: null,
				source: null,
				isLordsOfMen: false,
				notes: entry.notes,
				resolved: false,
			};
		}

		const hasPartial =
			refNote.partialProt !== null || refNote.partialLoad !== null;
		const hasFull = refNote.fullProt !== null || refNote.fullLoad !== null;
		const isComponent =
			refNote.armorType === 'Helmet' ||
			refNote.armorType === 'Surcoat/Greaves' ||
			hasPartial !== hasFull;

		let effectiveCoverage: 'partial' | 'full' = entry.coverage;
		if (entry.coverage === 'full' && !hasFull && hasPartial) {
			effectiveCoverage = 'partial';
		} else if (entry.coverage === 'partial' && !hasPartial && hasFull) {
			effectiveCoverage = 'full';
		}

		const protection =
			effectiveCoverage === 'full' ? refNote.fullProt : refNote.partialProt;
		const load =
			effectiveCoverage === 'full' ? refNote.fullLoad : refNote.partialLoad;

		return {
			index,
			ref: entry.ref,
			displayName: refNote.name,
			armorType: refNote.armorType,
			coverage: entry.coverage,
			effectiveCoverage,
			hasPartial,
			hasFull,
			isComponent,
			equipped: entry.equipped,
			protection,
			load,
			perceptionPenalty: refNote.perceptionPenalty,
			source: refNote.source,
			isLordsOfMen: isLordsOfMenArmor(refNote),
			notes: entry.notes,
			resolved: true,
		};
	});

	let rawProtection = 0;
	let rawLoad = 0;
	let helmetPerceptionPenalty = 0;
	let equippedBodyArmorCount = 0;
	let hasFullBodyArmor = false;
	let hasGreavesOrJambes = false;
	let hasDisabledLoMArmor = false;

	for (const item of items) {
		if (!item.equipped) {
			continue;
		}
		if (item.protection !== null) {
			rawProtection += item.protection;
		}
		if (item.load !== null) {
			rawLoad += item.load;
		}
		if (item.perceptionPenalty !== null && item.perceptionPenalty !== 0) {
			helmetPerceptionPenalty += item.perceptionPenalty;
		}
		if (item.resolved) {
			if (item.armorType === 'Body Armor') {
				equippedBodyArmorCount += 1;
				if (item.effectiveCoverage === 'full') {
					hasFullBodyArmor = true;
				}
			}
			if (
				item.armorType === 'Surcoat/Greaves' &&
				/\b(?:greaves|jambes)\b/i.test(item.displayName)
			) {
				hasGreavesOrJambes = true;
			}
			if (!optionalRules.lordsOfMen.armor && item.isLordsOfMen) {
				hasDisabledLoMArmor = true;
			}
		}
	}

	const warnings: string[] = [];
	if (equippedBodyArmorCount > 1) {
		warnings.push('Multiple body armors equipped simultaneously.');
	}
	if (hasFullBodyArmor && hasGreavesOrJambes) {
		warnings.push(
			'Greaves/jambes are already included in full body armor (Lords of Men).',
		);
	}
	if (hasDisabledLoMArmor) {
		warnings.push(
			'Equipped armor uses Lords of Men rules (currently disabled in settings).',
		);
	}

	const roundedRawProtection = roundLoad(rawProtection);
	const roundedRawLoad = roundLoad(rawLoad);

	return {
		items,
		rawProtection: roundedRawProtection,
		rawLoad: roundedRawLoad,
		protection: ceilSafe(roundedRawProtection),
		load: ceilSafe(roundedRawLoad),
		helmetPerceptionPenalty,
		warnings,
	};
}

export interface ComputedGearSummary {
	items: DerivedGearItem[];
	gearLoad: number;
	combatGearLoad: number;
	vis: DerivedVisSummary;
	carriedBonusGear: Array<{
		ref: string;
		displayName: string;
		gearRef: GearRef;
	}>;
}

const CANONICAL_ARTS: readonly Art[] = [...TECHNIQUES, ...FORMS];
const CANONICAL_ART_BY_LOWER = new Map<string, Art>(
	CANONICAL_ARTS.map((art) => [art.toLowerCase(), art]),
);
const CANONICAL_ART_INDEX = new Map<string, number>(
	CANONICAL_ARTS.map((art, index) => [art.toLowerCase(), index]),
);

function compareVisArtGroups(
	a: DerivedVisArtGroup,
	b: DerivedVisArtGroup,
): number {
	const aIdx = CANONICAL_ART_INDEX.get(a.art.toLowerCase());
	const bIdx = CANONICAL_ART_INDEX.get(b.art.toLowerCase());
	if (aIdx !== undefined && bIdx !== undefined) {
		return aIdx - bIdx;
	}
	if (aIdx !== undefined) {
		return -1;
	}
	if (bIdx !== undefined) {
		return 1;
	}
	return a.art.localeCompare(b.art);
}

/**
 * Resolves structured non-combat gear entries (Tools & Gear, Alchemy & Medicine,
 * Things of Virtue, Equipment References, and custom items), standalone raw vis stocks,
 * carried load, and unified Vis rollup by Art.
 */
export function computeGearAndVis(
	entries: readonly GearItemEntry[],
	refs: ReferenceLookup,
	rawVisEntries: readonly RawVisEntry[] = [],
): ComputedGearSummary {
	let gearLoad = 0;
	let combatGearLoad = 0;
	let totalPawns = 0;
	let storedPawns = 0;
	let thingsOfVirtuePawns = 0;
	let visLoad = 0;
	const visArtMap = new Map<string, DerivedVisArtGroup>();
	const shapeMaterialItems: DerivedVisSummary['shapeMaterialItems'] = [];
	const apparatusItems: DerivedVisSummary['apparatusItems'] = [];
	const carriedBonusGear: ComputedGearSummary['carriedBonusGear'] = [];

	const getOrCreateVisGroup = (rawArtName: string): DerivedVisArtGroup => {
		const cleaned = wikilinkDisplayLabel(rawArtName).trim() || 'Unknown';
		const lower = cleaned.toLowerCase();
		const canonical = CANONICAL_ART_BY_LOWER.get(lower) ?? cleaned;
		let group = visArtMap.get(lower);
		if (!group) {
			group = {
				art: canonical,
				pawns: 0,
				storedPawns: 0,
				totalPawns: 0,
				entries: [],
				items: [],
			};
			visArtMap.set(lower, group);
		}
		return group;
	};

	for (let index = 0; index < rawVisEntries.length; index++) {
		const entry = rawVisEntries[index]!;
		const pawns = Number.isFinite(entry.pawns)
			? Math.max(0, Math.trunc(entry.pawns))
			: 0;
		const carried = entry.carried;
		const load =
			entry.load !== undefined && Number.isFinite(entry.load) && entry.load >= 0
				? roundLoad(entry.load)
				: null;
		const realm = entry.realm ?? 'Magic';

		if (carried && pawns > 0 && load !== null) {
			visLoad += load;
		}

		const derivedEntry: DerivedRawVisEntry = {
			index,
			art: entry.art,
			realm,
			pawns,
			...(entry.physicalForm ? { physicalForm: entry.physicalForm } : {}),
			carried,
			load,
			...(entry.notes ? { notes: entry.notes } : {}),
		};

		const group = getOrCreateVisGroup(entry.art);
		group.entries.push(derivedEntry);
		if (carried) {
			totalPawns += pawns;
			group.pawns += pawns;
		} else {
			storedPawns += pawns;
			group.storedPawns += pawns;
		}
		group.totalPawns = group.pawns + group.storedPawns;
	}

	const items: DerivedGearItem[] = entries.map((entry, index) => {
		const quantity = Math.max(0, Math.trunc(entry.quantity));
		const carried = entry.carried;
		const combatDrop = Boolean(entry.combatDrop);
		const enriched = Boolean(entry.enriched);
		const load =
			entry.load !== undefined && Number.isFinite(entry.load) && entry.load >= 0
				? roundLoad(entry.load)
				: null;

		if (carried && quantity > 0 && load !== null) {
			gearLoad += load;
			if (!combatDrop) {
				combatGearLoad += load;
			}
		}

		const gearRef = refs.getGear(entry.ref);
		if (gearRef) {
			if (carried && quantity > 0 && gearRef.ability) {
				carriedBonusGear.push({
					ref: entry.ref,
					displayName: gearRef.name,
					gearRef,
				});
			}
			if (
				carried &&
				quantity > 0 &&
				gearRef.gearType.toLowerCase() === 'alchemical apparatus'
			) {
				apparatusItems.push({
					index,
					ref: entry.ref,
					displayName: gearRef.name,
					quantity,
				});
			}
			return {
				index,
				ref: entry.ref,
				displayName: gearRef.name,
				itemKind: 'gear',
				subtypeLabel: gearRef.gearType,
				quantity,
				load,
				carried,
				combatDrop,
				enriched,
				notes: entry.notes,
				resolved: true,
				ability: gearRef.ability,
				specialty: gearRef.specialty,
				assistance: gearRef.assistance,
				bonusNote: gearRef.bonusNote,
				source: gearRef.source,
			};
		}

		const formulaRef = refs.getFormulaItem(entry.ref);
		if (formulaRef) {
			return {
				index,
				ref: entry.ref,
				displayName: formulaRef.name,
				itemKind: 'alchemy-medicine',
				subtypeLabel: formulaRef.formulaType,
				quantity,
				load,
				carried,
				combatDrop,
				enriched,
				notes: entry.notes,
				resolved: true,
				ability: formulaRef.ability,
				level: formulaRef.level,
				parameter: formulaRef.parameter,
				visCost: formulaRef.visCost,
				isPoison: formulaRef.isPoison,
				source: formulaRef.source,
			};
		}

		const tovRef = refs.getThingOfVirtue(entry.ref);
		if (tovRef) {
			if (carried && quantity > 0) {
				if (
					!enriched &&
					tovRef.visPawns !== null &&
					tovRef.visPawns > 0
				) {
					const pawns = tovRef.visPawns * quantity;
					const art = tovRef.visArt ?? 'Unknown';
					totalPawns += pawns;
					thingsOfVirtuePawns += pawns;
					const group = getOrCreateVisGroup(art);
					group.pawns += pawns;
					group.totalPawns = group.pawns + group.storedPawns;
					group.items.push({
						index,
						ref: entry.ref,
						displayName: tovRef.name,
						pawns,
						quantity,
					});
				}
				if (tovRef.shapeMaterialBonuses.length > 0) {
					shapeMaterialItems.push({
						index,
						ref: entry.ref,
						displayName: tovRef.name,
						bonuses: tovRef.shapeMaterialBonuses,
					});
				}
			}

			return {
				index,
				ref: entry.ref,
				displayName: tovRef.name,
				itemKind: 'thing-of-virtue',
				subtypeLabel: tovRef.virtueItemType,
				quantity,
				load,
				carried,
				combatDrop,
				enriched,
				notes: entry.notes,
				resolved: true,
				visPawns: tovRef.visPawns,
				visArt: tovRef.visArt,
				shapeMaterialBonuses: tovRef.shapeMaterialBonuses,
				source: tovRef.source,
			};
		}

		const eqRef = refs.getEquipmentReference(entry.ref);
		if (eqRef) {
			return {
				index,
				ref: entry.ref,
				displayName: eqRef.name,
				itemKind: 'equipment-reference',
				subtypeLabel: eqRef.referenceType,
				quantity,
				load,
				carried,
				combatDrop,
				enriched,
				notes: entry.notes,
				resolved: true,
				source: eqRef.source,
			};
		}

		return {
			index,
			ref: entry.ref,
			displayName: wikilinkDisplayLabel(entry.ref),
			itemKind: 'custom',
			subtypeLabel: 'Gear',
			quantity,
			load,
			carried,
			combatDrop,
			enriched,
			notes: entry.notes,
			resolved: false,
		};
	});

	const byArt = Array.from(visArtMap.values()).sort(compareVisArtGroups);

	return {
		items,
		gearLoad: roundLoad(gearLoad),
		combatGearLoad: roundLoad(combatGearLoad),
		vis: {
			totalPawns,
			storedPawns,
			allPawns: totalPawns + storedPawns,
			rawVisCount: rawVisEntries.length,
			visLoad: roundLoad(visLoad),
			thingsOfVirtuePawns,
			byArt,
			shapeMaterialItems,
			apparatusItems,
		},
		carriedBonusGear,
	};
}

/**
 * Attaches matching carried Gear bonuses (e.g. -3 EF Major / -1 EF Minor assistance)
 * onto each corresponding DerivedAbility entry.
 */
export function attachAbilityGearBonuses(
	abilities: DerivedAbility[],
	carriedBonusGear: ComputedGearSummary['carriedBonusGear'],
	refs: ReferenceLookup,
): void {
	if (carriedBonusGear.length === 0 || abilities.length === 0) {
		return;
	}

	const abilityKeyLookup = new Map<string, DerivedAbility[]>();
	const register = (key: string, ab: DerivedAbility) => {
		const lower = key.trim().toLowerCase();
		if (!lower) {
			return;
		}
		let list = abilityKeyLookup.get(lower);
		if (!list) {
			list = [];
			abilityKeyLookup.set(lower, list);
		}
		if (!list.includes(ab)) {
			list.push(ab);
		}
	};

	for (const ab of abilities) {
		register(ab.displayName, ab);
		register(ab.baseName, ab);
		register(stripAbilityGroupParens(ab.baseName), ab);
		if (ab.groupTemplate && ab.detail) {
			for (const key of getSpecializedGroupAbilityMatchKeys(
				ab.groupTemplate,
				ab.detail,
			)) {
				register(key, ab);
			}
		}
		const refNote = refs.getAbility(ab.ref);
		if (refNote) {
			register(refNote.name, ab);
			register(stripAbilityGroupParens(refNote.name), ab);
			register(refNote.basename, ab);
			for (const alias of refNote.aliases) {
				register(alias, ab);
			}
		}
		for (const key of lookupKeysForRef(ab.ref)) {
			register(key, ab);
		}
	}

	for (const item of carriedBonusGear) {
		const rawAbility = item.gearRef.ability;
		if (!rawAbility) {
			continue;
		}
		const targetKeys = new Set<string>(lookupKeysForRef(rawAbility));
		targetKeys.add(stripAbilityGroupParens(wikilinkDisplayLabel(rawAbility)).toLowerCase());
		const colonSpec = /^([^(]+?)\s*\(([^)]+)\)$/.exec(
			wikilinkDisplayLabel(rawAbility).trim(),
		);
		if (colonSpec?.[1] && colonSpec[2]) {
			const baseTemplate = parseAbilityGroupTemplate(
				`${colonSpec[1].trim()} (Type)`,
			);
			if (baseTemplate) {
				for (const key of getSpecializedGroupAbilityMatchKeys(
					baseTemplate,
					colonSpec[2].trim(),
				)) {
					targetKeys.add(key);
				}
			}
		}
		const resolvedAbility = refs.getAbility(rawAbility);
		if (resolvedAbility) {
			targetKeys.add(resolvedAbility.name.trim().toLowerCase());
			targetKeys.add(stripAbilityGroupParens(resolvedAbility.name).toLowerCase());
			targetKeys.add(resolvedAbility.basename.toLowerCase());
			for (const alias of resolvedAbility.aliases) {
				targetKeys.add(alias.trim().toLowerCase());
			}
		}

		const matchedAbilities = new Set<DerivedAbility>();
		for (const key of targetKeys) {
			const list = abilityKeyLookup.get(key);
			if (list) {
				for (const ab of list) {
					matchedAbilities.add(ab);
				}
			}
		}

		const bonus: DerivedAbilityGearBonus = {
			ref: item.ref,
			displayName: item.displayName,
			specialty: item.gearRef.specialty,
			assistance: item.gearRef.assistance,
			bonusNote: item.gearRef.bonusNote,
		};
		for (const ab of matchedAbilities) {
			ab.gearBonuses.push(bonus);
		}
	}
}

export interface ComputeWeaponsInput {
	entries: readonly WeaponItemEntry[];
	rawWeaponRefs: readonly (WeaponRef | undefined)[];
	refs: ReferenceLookup;
	lookupAbility: (name: string) => DerivedAbility | undefined;
	str: number;
	dex: number;
	qik: number;
	encumbrance: number;
	combatEncumbrance: number;
	berserkAttackBonus: number;
	berserkDefensePenalty: number;
	initModifier: number;
	attackModifier: number;
	defenseModifier: number;
	damageModifier: number;
	lordsOfMenMountedCombat: boolean;
	mountedActive: boolean;
	mountedBonus: number;
	mountedMissileAttackPenalty: number;
}

/**
 * Computes derived weapon combat totals including Strength-less Crossbow damage,
 * optional bow ammunition delta modifiers, and DE / Lords of Men mounted combat bonuses.
 */
export function computeWeaponsDerived(
	input: ComputeWeaponsInput,
): DerivedWeaponItem[] {
	const {
		entries,
		rawWeaponRefs,
		refs,
		lookupAbility,
		str,
		dex,
		qik,
		encumbrance,
		combatEncumbrance,
		berserkAttackBonus,
		berserkDefensePenalty,
		initModifier,
		attackModifier,
		defenseModifier,
		damageModifier,
		lordsOfMenMountedCombat,
		mountedActive,
		mountedBonus,
		mountedMissileAttackPenalty,
	} = input;

	return entries.map((entry, index) => {
		const refNote = rawWeaponRefs[index];
		const abilityName = refNote?.ability ?? '';
		const weaponAbility = abilityName ? lookupAbility(abilityName) : undefined;
		const baseAbilityScore = weaponAbility?.effectiveScore ?? 0;
		const rawWeaponSpecialty = weaponAbility?.specialty?.trim();
		const abilitySpecialty =
			baseAbilityScore > 0 && rawWeaponSpecialty
				? rawWeaponSpecialty
				: undefined;
		const weaponNames = collectWeaponCandidateNames(entry.ref, refNote);
		const { applySpecialty, isSpecialtyAuto, specialtyBonus } =
			resolveWeaponSpecialty({
				entryApplySpecialty: entry.applySpecialty,
				baseAbilityScore,
				abilitySpecialty,
				weaponNames,
			});
		const abilityScore = baseAbilityScore + specialtyBonus;

		const ammoRef = entry.ammoRef;
		const validAmmo = resolveValidWeaponAmmo(refNote, ammoRef, refs);
		const ammoDisplayName = validAmmo
			? validAmmo.name
			: ammoRef
				? wikilinkDisplayLabel(ammoRef)
				: undefined;

		const effInit =
			refNote && refNote.init !== null
				? refNote.init + (validAmmo?.init ?? 0)
				: null;
		const effAtk =
			refNote && refNote.atk !== null
				? refNote.atk + (validAmmo?.atk ?? 0)
				: null;
		const effDfn =
			refNote && refNote.dfn !== null
				? refNote.dfn + (validAmmo?.dfn ?? 0)
				: null;
		const effDam =
			refNote && refNote.dam !== null
				? refNote.dam + (validAmmo?.dam ?? 0)
				: null;
		const effRange =
			refNote && refNote.range !== null
				? Math.max(0, refNote.range + (validAmmo?.range ?? 0))
				: null;
		const strengthReq =
			refNote && refNote.strength !== null
				? refNote.strength + (validAmmo?.strength ?? 0)
				: null;
		const effLoad =
			refNote && refNote.load !== null
				? Math.max(0, roundLoad(refNote.load + (validAmmo?.load ?? 0)))
				: (refNote?.load ?? null);

		const strengthAddsToDamage = refNote?.strengthAddsToDamage ?? true;
		const isMeleeOrNatural =
			refNote?.weaponKind === 'melee' || refNote?.weaponKind === 'natural';
		const isMissile = refNote?.weaponKind === 'missile';
		const mountedAttackBonus =
			mountedActive && (!lordsOfMenMountedCombat || isMeleeOrNatural)
				? mountedBonus
				: 0;
		const mountedDefenseBonus = mountedActive ? mountedBonus : 0;
		const weaponMountedMissilePenalty =
			lordsOfMenMountedCombat && mountedActive && isMissile
				? mountedMissileAttackPenalty
				: 0;
		const lanceOnFootWarning =
			entry.equipped &&
			!mountedActive &&
			refNote?.name.trim().toLowerCase() === 'lance';

		return {
			index,
			ref: entry.ref,
			displayName: refNote?.name ?? wikilinkDisplayLabel(entry.ref),
			equipped: entry.equipped,
			weaponKind: refNote?.weaponKind ?? null,
			abilityName,
			baseAbilityScore,
			abilityScore,
			...(abilitySpecialty ? { abilitySpecialty } : {}),
			applySpecialty,
			isSpecialtyAuto,
			specialtyBonus,
			...(ammoRef ? { ammoRef } : {}),
			...(ammoDisplayName ? { ammoDisplayName } : {}),
			ammoResolved: Boolean(validAmmo),
			strengthAddsToDamage,
			mountedAttackBonus,
			mountedDefenseBonus,
			mountedMissileAttackPenalty: weaponMountedMissilePenalty,
			init:
				effInit !== null
					? qik + effInit - encumbrance + initModifier
					: null,
			atk:
				effAtk !== null
					? dex +
						abilityScore +
						effAtk -
						combatEncumbrance +
						berserkAttackBonus +
						attackModifier +
						mountedAttackBonus +
						weaponMountedMissilePenalty
					: null,
			dfn:
				effDfn !== null
					? qik +
						abilityScore +
						effDfn -
						combatEncumbrance -
						berserkDefensePenalty +
						defenseModifier +
						mountedDefenseBonus
					: null,
			dam:
				effDam !== null
					? (strengthAddsToDamage ? str : 0) + effDam + damageModifier
					: null,
			load: effLoad,
			range: effRange,
			strengthReq,
			meetsStrengthReq: strengthReq === null || str >= strengthReq,
			twoHanded: refNote?.twoHanded ?? false,
			damageTypes: refNote?.damageTypes ?? [],
			damageLevels: refNote?.damageLevels ?? null,
			availability: refNote?.availability ?? null,
			source: refNote?.source ?? null,
			lanceOnFootWarning,
			footnote: refNote?.footnote ?? null,
			notes: entry.notes,
			resolved: Boolean(refNote),
		};
	});
}
