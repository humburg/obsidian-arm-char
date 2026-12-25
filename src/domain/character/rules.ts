import type { CrossEntityContext } from '../../core/entity-types';
import type { ReferenceLookup } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import {
	FORMS,
	TECHNIQUES,
	type Art,
	type CharacteristicKey,
	type Form,
	type Technique,
} from '../shared/types';
import { scoreFromXp, xpToNextScore } from '../shared/xp-pyramid';
import type {
	CharacterData,
	DerivedAbility,
	DerivedArmorItem,
	DerivedArt,
	DerivedCharacterSummary,
	DerivedCombatSummary,
	DerivedFatigueSummary,
	DerivedHermeticTotals,
	DerivedSpell,
	DerivedVirtueFlaw,
	DerivedWeaponItem,
	DerivedWoundRanges,
	DerivedWoundSummary,
	FatigueLevelInfo,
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
	'[ability]',
	'[art]',
	'an ability',
	'an art',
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
		return normalizeNameKey(entry.target);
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

function collectVirtueModifiers(
	virtues: readonly DerivedVirtueFlaw[],
	entries: readonly VirtueFlawEntry[],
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
				affinities.add(target);
			}
		} else if (lower.startsWith('puissant')) {
			const target = extractVirtueTarget(raw, derived.displayName, 'puissant');
			if (target) {
				puissants.add(target);
			}
		}
	}

	return { affinities, puissants };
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

/** Computes ArM5 Encumbrance from Burden and Strength. Zero Burden always yields zero Encumbrance. */
export function computeEncumbrance(burden: number, strength: number): number {
	if (burden <= 0) {
		return 0;
	}
	return Math.max(0, burden - strength);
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

/** Formats signed numbers cleanly for ArM5 display (+3, 0, -1). */
export function formatSigned(value: number): string {
	return value > 0 ? `+${value}` : String(value);
}

/**
 * Computes all derived Ars Magica 5th Edition character totals from persisted state and vault references.
 */
export function computeCharacterDerived(
	state: CharacterData,
	refs: ReferenceLookup,
	_linked: CrossEntityContext,
): DerivedCharacterSummary {
	const virtues: DerivedVirtueFlaw[] = state.virtues.map((entry, index) => {
		const refNote = refs.getVirtue(entry.ref);
		const cost = refNote?.cost ?? null;
		return {
			index,
			ref: entry.ref,
			displayName: refNote?.name ?? wikilinkDisplayLabel(entry.ref),
			cost,
			points: virtueFlawPoints(cost),
			types: refNote?.types ?? [],
			target: entry.target,
			notes: entry.notes,
			resolved: Boolean(refNote),
		};
	});

	const flaws: DerivedVirtueFlaw[] = state.flaws.map((entry, index) => {
		const refNote = refs.getFlaw(entry.ref);
		const cost = refNote?.cost ?? null;
		return {
			index,
			ref: entry.ref,
			displayName: refNote?.name ?? wikilinkDisplayLabel(entry.ref),
			cost,
			points: virtueFlawPoints(cost),
			types: refNote?.types ?? [],
			target: entry.target,
			notes: entry.notes,
			resolved: Boolean(refNote),
		};
	});

	const virtuePoints = virtues.reduce((sum, v) => sum + v.points, 0);
	const flawPoints = flaws.reduce((sum, f) => sum + f.points, 0);

	const { affinities, puissants } = collectVirtueModifiers(
		virtues,
		state.virtues,
	);

	// Abilities
	const abilityScoreByName = new Map<string, number>();
	const abilities: DerivedAbility[] = state.abilities.map((entry, index) => {
		const refNote = refs.getAbility(entry.ref);
		const displayName = refNote?.name ?? wikilinkDisplayLabel(entry.ref);
		const nameKey = displayName.trim().toLowerCase();
		const refKey = normalizeNameKey(entry.ref);
		const hasAffinity = affinities.has(nameKey) || affinities.has(refKey);
		const hasPuissant = puissants.has(nameKey) || puissants.has(refKey);
		const baseScore = scoreFromXp(entry.xp, 5, hasAffinity);
		const puissantBonus = hasPuissant ? 2 : 0;
		const effectiveScore = baseScore + puissantBonus;
		const xpToNext = xpToNextScore(entry.xp, 5, hasAffinity);

		abilityScoreByName.set(nameKey, effectiveScore);
		abilityScoreByName.set(refKey, effectiveScore);
		if (refNote) {
			abilityScoreByName.set(refNote.basename.toLowerCase(), effectiveScore);
			for (const alias of refNote.aliases) {
				abilityScoreByName.set(alias.toLowerCase(), effectiveScore);
			}
		}

		return {
			index,
			ref: entry.ref,
			displayName,
			abilityType: refNote?.abilityType ?? null,
			xp: entry.xp,
			baseScore,
			puissantBonus,
			effectiveScore,
			hasAffinity,
			xpToNext,
			specialty: entry.specialty,
			suggestedSpecialties: refNote?.specialties ?? [],
			notes: entry.notes,
			resolved: Boolean(refNote),
		};
	});

	const lookupAbilityScore = (name: string): number => {
		const key = normalizeNameKey(name);
		if (!key) {
			return 0;
		}
		return abilityScoreByName.get(key) ?? 0;
	};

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
			xpToNext: xpToNextScore(xp, 1, hasAffinity),
		};
	}

	// Wounds
	const { light, medium, heavy, incapacitated } = state.status.wounds;
	const woundPenalty = -(
		Math.max(0, light) * 1 +
		Math.max(0, medium) * 3 +
		Math.max(0, heavy) * 5
	);
	const wounds: DerivedWoundSummary = {
		ranges: computeWoundRanges(state.size),
		penalty: woundPenalty,
		isIncapacitated: incapacitated > 0,
	};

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

	const totalPenalty = woundPenalty + (fatigue.isUnconscious ? 0 : fatiguePenalty);

	// Armor & Combat Totals
	const armor: DerivedArmorItem[] = state.equipment.armor.map(
		(entry, index) => {
			const refNote = refs.getArmor(entry.ref);
			const protection = refNote
				? entry.coverage === 'full'
					? refNote.fullProt
					: refNote.partialProt
				: null;
			const load = refNote
				? entry.coverage === 'full'
					? refNote.fullLoad
					: refNote.partialLoad
				: null;
			return {
				index,
				ref: entry.ref,
				displayName: refNote?.name ?? wikilinkDisplayLabel(entry.ref),
				coverage: entry.coverage,
				equipped: entry.equipped,
				protection,
				load,
				notes: entry.notes,
				resolved: Boolean(refNote),
			};
		},
	);

	const armorProtection = armor.reduce(
		(sum, item) => sum + (item.equipped && item.protection ? item.protection : 0),
		0,
	);
	const armorLoad = armor.reduce(
		(sum, item) => sum + (item.equipped && item.load ? item.load : 0),
		0,
	);

	const rawWeaponRefs = state.equipment.weapons.map((entry) =>
		refs.getWeapon(entry.ref),
	);
	const weaponLoad = state.equipment.weapons.reduce((sum, entry, index) => {
		const refNote = rawWeaponRefs[index];
		return sum + (entry.equipped && refNote?.load ? refNote.load : 0);
	}, 0);

	const miscLoad = Math.max(0, state.equipment.miscLoad);
	const totalLoad = armorLoad + weaponLoad + miscLoad;
	const burden = computeBurden(totalLoad);
	const str = state.characteristics.str.score;
	const sta = state.characteristics.sta.score;
	const dex = state.characteristics.dex.score;
	const qik = state.characteristics.qik.score;
	const per = state.characteristics.per.score;
	const int = state.characteristics.int.score;
	const encumbrance = computeEncumbrance(burden, str);

	const combat: DerivedCombatSummary = {
		soak: sta + armorProtection,
		armorProtection,
		armorLoad,
		weaponLoad,
		miscLoad,
		totalLoad,
		burden,
		encumbrance,
	};

	// Weapons
	const weapons: DerivedWeaponItem[] = state.equipment.weapons.map(
		(entry, index) => {
			const refNote = rawWeaponRefs[index];
			const abilityName = refNote?.ability ?? '';
			const abilityScore = abilityName ? lookupAbilityScore(abilityName) : 0;
			const strengthReq = refNote?.strength ?? null;

			return {
				index,
				ref: entry.ref,
				displayName: refNote?.name ?? wikilinkDisplayLabel(entry.ref),
				equipped: entry.equipped,
				weaponKind: refNote?.weaponKind ?? null,
				abilityName,
				abilityScore,
				init:
					refNote && refNote.init !== null
						? qik + refNote.init - encumbrance
						: null,
				atk:
					refNote && refNote.atk !== null
						? dex + abilityScore + refNote.atk
						: null,
				dfn:
					refNote && refNote.dfn !== null
						? qik + abilityScore + refNote.dfn
						: null,
				dam: refNote && refNote.dam !== null ? str + refNote.dam : null,
				load: refNote?.load ?? null,
				range: refNote?.range ?? null,
				strengthReq,
				meetsStrengthReq: strengthReq === null || str >= strengthReq,
				twoHanded: refNote?.twoHanded ?? false,
				footnote: refNote?.footnote ?? null,
				notes: entry.notes,
				resolved: Boolean(refNote),
			};
		},
	);

	// Hermetic Totals
	const finesse = lookupAbilityScore('Finesse');
	const awareness = lookupAbilityScore('Awareness');
	const concentration = lookupAbilityScore('Concentration');
	const parmaMagica = lookupAbilityScore('Parma Magica');
	const magicTheory = lookupAbilityScore('Magic Theory');
	const artesLiberales = lookupAbilityScore('Artes Liberales');
	const philosophiae = lookupAbilityScore('Philosophiae');

	const hermetic: DerivedHermeticTotals = {
		finesse,
		awareness,
		concentration,
		parmaMagica,
		magicTheory,
		artesLiberales,
		philosophiae,
		fastCastingSpeed: qik + finesse,
		determiningEffect: per + awareness,
		baseTargeting: per + finesse,
		concentrationTotal: sta + concentration,
		magicResistance: parmaMagica * 5,
		multipleCasting: int + finesse,
		basicLabTotal: int + magicTheory,
	};

	// Spells
	const spells: DerivedSpell[] = state.spells.map((entry, index) => {
		const refNote = refs.getSpell(entry.ref);
		const masteryScore = scoreFromXp(entry.masteryXp, 5);
		const masteryXpToNext = xpToNextScore(entry.masteryXp, 5);

		if (!refNote) {
			return {
				index,
				ref: entry.ref,
				displayName: wikilinkDisplayLabel(entry.ref),
				technique: '',
				form: '',
				arts: '',
				level: null,
				techniqueRequisites: [],
				formRequisites: [],
				range: '',
				duration: '',
				target: '',
				ritual: false,
				masteryXp: entry.masteryXp,
				masteryScore,
				masteryXpToNext,
				masteryAbilities: entry.masteryAbilities,
				techniqueScore: null,
				formScore: null,
				baseCastingTotal: null,
				notes: entry.notes,
				resolved: false,
			};
		}

		const techNames = [refNote.technique, ...refNote.techniqueRequisites];
		const techScores = techNames
			.map(matchTechnique)
			.filter((t): t is Technique => t !== null)
			.map((t) => arts[t].effectiveScore);
		const techniqueScore =
			techScores.length > 0 ? Math.min(...techScores) : null;

		const formNames = [refNote.form, ...refNote.formRequisites];
		const formScores = formNames
			.map(matchForm)
			.filter((f): f is Form => f !== null)
			.map((f) => arts[f].effectiveScore);
		const formScore = formScores.length > 0 ? Math.min(...formScores) : null;

		const ritualBonus = refNote.ritual ? artesLiberales + philosophiae : 0;
		const baseCastingTotal =
			techniqueScore !== null && formScore !== null
				? techniqueScore + formScore + sta + masteryScore + ritualBonus
				: null;

		return {
			index,
			ref: entry.ref,
			displayName: refNote.name,
			technique: refNote.technique,
			form: refNote.form,
			arts: refNote.arts,
			level: refNote.level,
			techniqueRequisites: refNote.techniqueRequisites,
			formRequisites: refNote.formRequisites,
			range: refNote.range,
			duration: refNote.duration,
			target: refNote.target,
			ritual: refNote.ritual,
			masteryXp: entry.masteryXp,
			masteryScore,
			masteryXpToNext,
			masteryAbilities: entry.masteryAbilities,
			techniqueScore,
			formScore,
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
		virtues,
		flaws,
		virtuePoints,
		flawPoints,
		abilities,
		arts,
		wounds,
		fatigue,
		armor,
		weapons,
		combat,
		hermetic,
		spells,
	};
}
