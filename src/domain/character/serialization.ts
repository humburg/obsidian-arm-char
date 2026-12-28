import type {
	CrossEntityContext,
	SerializedEntityParts,
} from '../../core/entity-types';
import type { ReferenceLookup } from '../../vault/reference-types';
import {
	CHARACTERISTIC_KEYS,
	CHARACTER_TYPES,
	REALM_ALIGNMENTS,
	SEASONS,
	type CharacterType,
	type RealmAlignment,
	type Season,
} from '../shared/types';
import { createDefaultCharacter } from './defaults';
import { ALL_ARTS, computeCharacterDerived } from './rules';
import type {
	AbilityEntry,
	AdvancementEntry,
	ArmorItemEntry,
	CharacterData,
	DerivedCharacterSummary,
	PersonalityTraitEntry,
	ReputationEntry,
	SpellEntry,
	VirtueFlawEntry,
	WeaponItemEntry,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStr(value: unknown, fallback = ''): string {
	return typeof value === 'string' ? value : fallback;
}

function readOptStr(value: unknown): string | undefined {
	if (typeof value !== 'string') {
		return undefined;
	}
	return value.length > 0 ? value : undefined;
}

function readNum(value: unknown, fallback = 0): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readOptNum(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value)
		? value
		: undefined;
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

function readSeason(value: unknown): Season {
	if (
		typeof value === 'string' &&
		(SEASONS as readonly string[]).includes(value)
	) {
		return value as Season;
	}
	return 'Spring';
}

function readRealmAlignment(
	value: unknown,
	fallback: RealmAlignment,
): RealmAlignment {
	if (typeof value === 'string') {
		const lower = value.trim().toLowerCase();
		const matched = REALM_ALIGNMENTS.find((r) => r.toLowerCase() === lower);
		if (matched) {
			return matched;
		}
	}
	return fallback;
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
				target: readOptStr(item['target']),
				notes: readOptStr(item['notes']),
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
				specialty: readOptStr(item['specialty']),
				notes: readOptStr(item['notes']),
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
			const rawLevel = readOptNum(item['level']);
			const level =
				rawLevel !== undefined && rawLevel >= 1
					? Math.trunc(rawLevel)
					: undefined;
			list.push({
				ref: item['ref'],
				...(level !== undefined ? { level } : {}),
				masteryXp: readNum(item['mastery_xp'], 0),
				masteryAbilities: abilities,
				notes: readOptStr(item['notes']),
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
				notes: readOptStr(item['notes']),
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
				notes: readOptStr(item['notes']),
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

function readAdvancementLog(value: unknown): AdvancementEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: AdvancementEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['activity'] === 'string') {
			list.push({
				year: readNum(item['year'], 1220),
				season: readSeason(item['season']),
				activity: item['activity'],
				sourceQuality: readOptNum(item['source_quality']),
				notes: readOptStr(item['notes']),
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
		bornYear: readOptNum(identity['born_year']),
		gender: readStr(identity['gender'], ''),
		parens: readStr(identity['parens'], ''),
		sigil: readStr(identity['sigil'], ''),
		player: readOptStr(identity['player']),
		saga: readOptStr(identity['saga']),
		birthName: readOptStr(identity['birth_name']),
		origin: readOptStr(identity['origin']),
		religion: readOptStr(identity['religion']),
		realmAlignment: readRealmAlignment(
			identity['realm_alignment'],
			base.identity.realmAlignment,
		),
		title: readOptStr(identity['title']),
		appearance: readOptStr(identity['appearance']),
		domusMagna: readOptStr(identity['domus_magna']),
		covenantOfApprenticeship: readOptStr(identity['covenant_of_apprenticeship']),
	};

	const rawChars = isRecord(data['characteristics'])
		? data['characteristics']
		: {};
	for (const key of CHARACTERISTIC_KEYS) {
		const rawEntry = rawChars[key];
		if (isRecord(rawEntry)) {
			const description = readOptStr(rawEntry['description']);
			base.characteristics[key] = {
				score: readNum(rawEntry['score'], 0),
				agingPoints: readNum(rawEntry['aging_points'], 0),
				...(description ? { description } : {}),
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
		combatModifiers: readOptStr(rawEquip['combat_modifiers']),
		miscGear: readOptStr(rawEquip['misc_gear']),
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
		agingEffects: readOptStr(rawStatus['aging_effects']),
		warpingEffects: readOptStr(rawStatus['warping_effects']),
		twilightScars: readOptStr(rawStatus['twilight_scars']),
		longevityRitualModifier: readOptNum(rawStatus['longevity_ritual_modifier']),
	};

	base.personalityTraits = readPersonalityTraits(data['personality_traits']);
	base.reputations = readReputations(data['reputations']);
	base.advancementLog = readAdvancementLog(data['advancement_log']);

	return base;
}

function setOptionalString(
	target: Record<string, unknown>,
	key: string,
	value: string | undefined,
): void {
	if (value && value.trim().length > 0) {
		target[key] = value;
	}
}

export function serializeCharacter(
	state: CharacterData,
	derived: DerivedCharacterSummary,
): SerializedEntityParts {
	const characteristics: Record<string, Record<string, unknown>> = {};
	for (const key of CHARACTERISTIC_KEYS) {
		const entry = state.characteristics[key];
		const serializedEntry: Record<string, unknown> = {
			score: entry.score,
			aging_points: entry.agingPoints,
		};
		setOptionalString(serializedEntry, 'description', entry.description);
		characteristics[key] = serializedEntry;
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
		realm_alignment: state.identity.realmAlignment,
	};
	if (state.identity.bornYear !== undefined) {
		identity['born_year'] = state.identity.bornYear;
	}
	setOptionalString(identity, 'player', state.identity.player);
	setOptionalString(identity, 'saga', state.identity.saga);
	setOptionalString(identity, 'birth_name', state.identity.birthName);
	setOptionalString(identity, 'origin', state.identity.origin);
	setOptionalString(identity, 'religion', state.identity.religion);
	setOptionalString(identity, 'title', state.identity.title);
	setOptionalString(identity, 'appearance', state.identity.appearance);
	setOptionalString(identity, 'domus_magna', state.identity.domusMagna);
	setOptionalString(
		identity,
		'covenant_of_apprenticeship',
		state.identity.covenantOfApprenticeship,
	);

	const equipment: Record<string, unknown> = {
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
	};
	setOptionalString(
		equipment,
		'combat_modifiers',
		state.equipment.combatModifiers,
	);
	setOptionalString(equipment, 'misc_gear', state.equipment.miscGear);

	const status: Record<string, unknown> = {
		wounds: { ...state.status.wounds },
		fatigue_level: state.status.fatigueLevel,
		long_term_fatigue: state.status.longTermFatigue,
		warping_xp: state.status.warpingXp,
		decrepitude_xp: state.status.decrepitudeXp,
	};
	setOptionalString(status, 'aging_effects', state.status.agingEffects);
	setOptionalString(status, 'warping_effects', state.status.warpingEffects);
	setOptionalString(status, 'twilight_scars', state.status.twilightScars);
	if (state.status.longevityRitualModifier !== undefined) {
		status['longevity_ritual_modifier'] = state.status.longevityRitualModifier;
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
				...(s.level !== undefined ? { level: s.level } : {}),
				mastery_xp: s.masteryXp,
				mastery_abilities: s.masteryAbilities,
				...(s.notes ? { notes: s.notes } : {}),
			})),
			equipment,
			status,
			personality_traits: state.personalityTraits,
			reputations: state.reputations,
			advancement_log: state.advancementLog.map((entry) => ({
				year: entry.year,
				season: entry.season,
				activity: entry.activity,
				...(entry.sourceQuality !== undefined
					? { source_quality: entry.sourceQuality }
					: {}),
				...(entry.notes ? { notes: entry.notes } : {}),
			})),
		},
	};
}

export function computeCharacterSummary(
	state: CharacterData,
	refs: ReferenceLookup,
	linked: CrossEntityContext,
): DerivedCharacterSummary {
	return computeCharacterDerived(state, refs, linked);
}
