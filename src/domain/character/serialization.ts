import type {
	CrossEntityContext,
	SerializedEntityParts,
} from '../../core/entity-types';
import type { ReferenceLookup } from '../../vault/reference-types';
import {
	CHARACTERISTIC_KEYS,
	CHARACTER_TYPES,
	FORMS,
	TECHNIQUES,
	type Art,
	type CharacterType,
} from '../shared/types';
import { scoreFromXp } from '../shared/xp-pyramid';
import { createDefaultCharacter } from './defaults';
import type {
	AbilityEntry,
	ArmorItemEntry,
	CharacterData,
	DerivedCharacterSummary,
	PersonalityTraitEntry,
	ReputationEntry,
	SpellEntry,
	VirtueFlawEntry,
	WeaponItemEntry,
} from './types';

const ALL_ARTS: readonly Art[] = [...TECHNIQUES, ...FORMS];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStr(value: unknown, fallback = ''): string {
	return typeof value === 'string' ? value : fallback;
}

function readNum(value: unknown, fallback = 0): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readCharacterType(value: unknown): CharacterType {
	if (
		typeof value === 'string' &&
		(CHARACTER_TYPES as readonly string[]).includes(value)
	) {
		return value as CharacterType;
	}
	return 'Magus';
}

function readVirtueFlawList(value: unknown): VirtueFlawEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: VirtueFlawEntry[] = [];
	for (const item of value) {
		if (typeof item === 'string') {
			list.push({ ref: item });
		} else if (isRecord(item) && typeof item['ref'] === 'string') {
			list.push({
				ref: item['ref'],
				target:
					typeof item['target'] === 'string' ? item['target'] : undefined,
				notes: typeof item['notes'] === 'string' ? item['notes'] : undefined,
			});
		}
	}
	return list;
}

function readAbilityList(value: unknown): AbilityEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: AbilityEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['ref'] === 'string') {
			list.push({
				ref: item['ref'],
				xp: readNum(item['xp'], 0),
				specialty:
					typeof item['specialty'] === 'string' ? item['specialty'] : undefined,
				notes: typeof item['notes'] === 'string' ? item['notes'] : undefined,
			});
		}
	}
	return list;
}

function readSpellList(value: unknown): SpellEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: SpellEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['ref'] === 'string') {
			const abilities = Array.isArray(item['mastery_abilities'])
				? item['mastery_abilities'].filter(
						(entry): entry is string => typeof entry === 'string',
					)
				: [];
			list.push({
				ref: item['ref'],
				masteryXp: readNum(item['mastery_xp'], 0),
				masteryAbilities: abilities,
				notes: typeof item['notes'] === 'string' ? item['notes'] : undefined,
			});
		}
	}
	return list;
}

function readArmorList(value: unknown): ArmorItemEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: ArmorItemEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['ref'] === 'string') {
			list.push({
				ref: item['ref'],
				coverage: item['coverage'] === 'full' ? 'full' : 'partial',
				equipped: item['equipped'] === true,
				notes: typeof item['notes'] === 'string' ? item['notes'] : undefined,
			});
		}
	}
	return list;
}

function readWeaponList(value: unknown): WeaponItemEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: WeaponItemEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['ref'] === 'string') {
			list.push({
				ref: item['ref'],
				equipped: item['equipped'] === true,
				notes: typeof item['notes'] === 'string' ? item['notes'] : undefined,
			});
		}
	}
	return list;
}

function readPersonalityTraits(value: unknown): PersonalityTraitEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: PersonalityTraitEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['name'] === 'string') {
			list.push({
				name: item['name'],
				score: readNum(item['score'], 0),
			});
		}
	}
	return list;
}

function readReputations(value: unknown): ReputationEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: ReputationEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['name'] === 'string') {
			list.push({
				name: item['name'],
				score: readNum(item['score'], 0),
				type: readStr(item['type'], 'Local'),
			});
		}
	}
	return list;
}

export function deserializeCharacter(
	frontmatter: Record<string, unknown>,
	data: Record<string, unknown>,
): CharacterData {
	const characterType = readCharacterType(frontmatter['character_type']);
	const base = createDefaultCharacter({
		name: readStr(frontmatter['name'], 'Unnamed Character'),
		characterType,
	});

	base.house = readStr(frontmatter['house'], '');
	base.covenant = readStr(frontmatter['covenant'], '');
	base.laboratory = readStr(frontmatter['laboratory'], '');
	base.age = readNum(frontmatter['age'], base.age);
	base.apparentAge = readNum(frontmatter['apparent_age'], base.age);
	base.size = readNum(frontmatter['size'], 0);
	base.confidenceScore = readNum(
		frontmatter['confidence_score'],
		base.confidenceScore,
	);
	base.confidencePoints = readNum(
		frontmatter['confidence_points'],
		base.confidencePoints,
	);

	const identity = isRecord(data['identity']) ? data['identity'] : {};
	base.identity = {
		bornYear:
			typeof identity['born_year'] === 'number'
				? identity['born_year']
				: undefined,
		gender: readStr(identity['gender'], ''),
		parens: readStr(identity['parens'], ''),
		sigil: readStr(identity['sigil'], ''),
	};

	const rawChars = isRecord(data['characteristics'])
		? data['characteristics']
		: {};
	for (const key of CHARACTERISTIC_KEYS) {
		const rawEntry = rawChars[key];
		if (isRecord(rawEntry)) {
			base.characteristics[key] = {
				score: readNum(rawEntry['score'], 0),
				agingPoints: readNum(rawEntry['aging_points'], 0),
			};
		} else if (typeof rawEntry === 'number') {
			base.characteristics[key] = { score: rawEntry, agingPoints: 0 };
		}
	}

	base.virtues = readVirtueFlawList(data['virtues']);
	base.flaws = readVirtueFlawList(data['flaws']);
	base.abilities = readAbilityList(data['abilities']);

	const rawArts = isRecord(data['arts']) ? data['arts'] : {};
	for (const art of ALL_ARTS) {
		const lowerKey = art.toLowerCase();
		const rawArt = rawArts[lowerKey] ?? rawArts[art];
		if (isRecord(rawArt)) {
			base.arts[art] = { xp: readNum(rawArt['xp'], 0) };
		} else if (typeof rawArt === 'number') {
			base.arts[art] = { xp: rawArt };
		}
	}

	base.spells = readSpellList(data['spells']);

	const rawEquip = isRecord(data['equipment']) ? data['equipment'] : {};
	base.equipment = {
		armor: readArmorList(rawEquip['armor']),
		weapons: readWeaponList(rawEquip['weapons']),
		miscLoad: readNum(rawEquip['misc_load'], 0),
	};

	const rawStatus = isRecord(data['status']) ? data['status'] : {};
	const rawWounds = isRecord(rawStatus['wounds']) ? rawStatus['wounds'] : {};
	base.status = {
		wounds: {
			light: readNum(rawWounds['light'], 0),
			medium: readNum(rawWounds['medium'], 0),
			heavy: readNum(rawWounds['heavy'], 0),
			incapacitated: readNum(rawWounds['incapacitated'], 0),
		},
		fatigueLevel: readNum(rawStatus['fatigue_level'], 0),
		longTermFatigue: readNum(rawStatus['long_term_fatigue'], 0),
		warpingXp: readNum(rawStatus['warping_xp'], 0),
		decrepitudeXp: readNum(rawStatus['decrepitude_xp'], 0),
	};

	base.personalityTraits = readPersonalityTraits(data['personality_traits']);
	base.reputations = readReputations(data['reputations']);

	return base;
}

export function serializeCharacter(
	state: CharacterData,
	derived: DerivedCharacterSummary,
): SerializedEntityParts {
	const characteristics: Record<string, Record<string, number>> = {};
	for (const key of CHARACTERISTIC_KEYS) {
		const entry = state.characteristics[key];
		characteristics[key] = {
			score: entry.score,
			aging_points: entry.agingPoints,
		};
	}

	const arts: Record<string, { xp: number }> = {};
	for (const art of ALL_ARTS) {
		const entry = state.arts[art];
		if (entry && entry.xp > 0) {
			arts[art.toLowerCase()] = { xp: entry.xp };
		}
	}

	const identity: Record<string, unknown> = {
		gender: state.identity.gender,
		parens: state.identity.parens,
		sigil: state.identity.sigil,
	};
	if (state.identity.bornYear !== undefined) {
		identity['born_year'] = state.identity.bornYear;
	}

	return {
		frontmatterPatch: {
			arm_sheet: 'character',
			schema_version: 1,
			category: 'Character',
			name: state.name,
			character_type: state.characterType,
			house: state.house,
			covenant: state.covenant,
			laboratory: state.laboratory,
			age: state.age,
			apparent_age: state.apparentAge,
			size: state.size,
			confidence_score: state.confidenceScore,
			confidence_points: state.confidencePoints,
			warping_score: derived.warpingScore,
			decrepitude_score: derived.decrepitudeScore,
		},
		data: {
			identity,
			characteristics,
			virtues: state.virtues.map((v) => ({
				ref: v.ref,
				...(v.target ? { target: v.target } : {}),
				...(v.notes ? { notes: v.notes } : {}),
			})),
			flaws: state.flaws.map((f) => ({
				ref: f.ref,
				...(f.target ? { target: f.target } : {}),
				...(f.notes ? { notes: f.notes } : {}),
			})),
			abilities: state.abilities.map((a) => ({
				ref: a.ref,
				xp: a.xp,
				...(a.specialty ? { specialty: a.specialty } : {}),
				...(a.notes ? { notes: a.notes } : {}),
			})),
			arts,
			spells: state.spells.map((s) => ({
				ref: s.ref,
				mastery_xp: s.masteryXp,
				mastery_abilities: s.masteryAbilities,
				...(s.notes ? { notes: s.notes } : {}),
			})),
			equipment: {
				armor: state.equipment.armor.map((a) => ({
					ref: a.ref,
					coverage: a.coverage,
					equipped: a.equipped,
					...(a.notes ? { notes: a.notes } : {}),
				})),
				weapons: state.equipment.weapons.map((w) => ({
					ref: w.ref,
					equipped: w.equipped,
					...(w.notes ? { notes: w.notes } : {}),
				})),
				misc_load: state.equipment.miscLoad,
			},
			status: {
				wounds: { ...state.status.wounds },
				fatigue_level: state.status.fatigueLevel,
				long_term_fatigue: state.status.longTermFatigue,
				warping_xp: state.status.warpingXp,
				decrepitude_xp: state.status.decrepitudeXp,
			},
			personality_traits: state.personalityTraits,
			reputations: state.reputations,
			advancement_log: state.advancementLog,
		},
	};
}

export function computeCharacterSummary(
	state: CharacterData,
	_refs: ReferenceLookup,
	_linked: CrossEntityContext,
): DerivedCharacterSummary {
	return {
		warpingScore: scoreFromXp(state.status.warpingXp, 5),
		decrepitudeScore: scoreFromXp(state.status.decrepitudeXp, 5),
	};
}
