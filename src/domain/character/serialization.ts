import type {
	CrossEntityContext,
	SerializedEntityParts,
} from '../../core/entity-types';
import { normalizeAbilityAccessCategory } from '../../vault/frontmatter-parsers';
import type { ReferenceLookup } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import {
	CHARACTERISTIC_KEYS,
	CHARACTER_TYPES,
	REALMS,
	REALM_ALIGNMENTS,
	SEASONS,
	type Art,
	type CharacterType,
	type CharacteristicKey,
	type Realm,
	type RealmAlignment,
	type Season,
} from '../shared/types';
import {
	CREATION_STAGE_ORDER,
	type CharacterCreationState,
	type CreationAgingConfig,
	type CreationAgingYearEntry,
	type CreationAllocations,
	type CreationBudgetOverrides,
	type CreationStageId,
} from './creation-types';
import { createDefaultCharacter } from './defaults';
import { ALL_ARTS, computeCharacterDerived } from './rules';
import type {
	AbilityEntry,
	AdvancementEntry,
	ArmorItemEntry,
	BruiseCounts,
	CharacterData,
	CombatModifierEntry,
	CombatModifierTarget,
	DerivedCharacterSummary,
	GearItemEntry,
	MountGait,
	PersonalityTraitEntry,
	PotentMagicTier,
	RawVisEntry,
	ReputationEntry,
	SpellCreationStage,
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

function readMountGait(value: unknown): MountGait | undefined {
	if (
		value === 'walk_trot' ||
		value === 'canter' ||
		value === 'gallop'
	) {
		return value;
	}
	return undefined;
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
			const cost = readOptStr(item['cost']);
			const type = readOptStr(item['type']);
			const abilityAccess = normalizeAbilityAccessCategory(
				item['ability_access'],
			);
			list.push({
				ref: item['ref'],
				target: readOptStr(item['target']),
				...(cost ? { cost } : {}),
				...(type ? { type } : {}),
				...(abilityAccess ? { abilityAccess } : {}),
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
			const detail = readOptStr(item['detail']);
			list.push({
				ref: item['ref'],
				...(detail ? { detail } : {}),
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
			const magicalFocus = item['magical_focus'] === true;
			const rawPotent =
				typeof item['potent_magic'] === 'string'
					? item['potent_magic'].trim().toLowerCase()
					: '';
			const potentMagic: PotentMagicTier | undefined =
				rawPotent === 'minor' || rawPotent === 'major'
					? rawPotent
					: undefined;
			const rawCreationStage =
				typeof item['creation_stage'] === 'string'
					? item['creation_stage'].trim().toLowerCase()
					: '';
			const creationStage: SpellCreationStage | undefined =
				rawCreationStage === 'apprenticeship' ||
				rawCreationStage === 'post-gauntlet'
					? rawCreationStage
					: undefined;
			list.push({
				ref: item['ref'],
				...(level !== undefined ? { level } : {}),
				...(magicalFocus ? { magicalFocus: true } : {}),
				...(potentMagic ? { potentMagic } : {}),
				...(creationStage ? { creationStage } : {}),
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
			const applySpecialty =
				typeof item['apply_specialty'] === 'boolean'
					? item['apply_specialty']
					: undefined;
			const ammoRef = readOptStr(item['ammo_ref'])?.trim() || undefined;
			const notes = readOptStr(item['notes'])?.trim() || undefined;
			list.push({
				ref: item['ref'],
				equipped: item['equipped'] === true,
				...(applySpecialty !== undefined ? { applySpecialty } : {}),
				...(ammoRef ? { ammoRef } : {}),
				...(notes ? { notes } : {}),
			});
		}
	}
	return list;
}

function readGearList(value: unknown): GearItemEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: GearItemEntry[] = [];
	for (const item of value) {
		if (isRecord(item) && typeof item['ref'] === 'string') {
			const rawQty = readOptNum(item['quantity']);
			const quantity =
				rawQty !== undefined ? Math.max(0, Math.trunc(rawQty)) : 1;
			const rawLoad = readOptNum(item['load']);
			const load =
				rawLoad !== undefined && rawLoad >= 0 ? rawLoad : undefined;
			const notes = readOptStr(item['notes'])?.trim() || undefined;
			list.push({
				ref: item['ref'],
				quantity,
				...(load !== undefined ? { load } : {}),
				carried: item['carried'] !== false,
				...(item['combat_drop'] === true ? { combatDrop: true } : {}),
				...(item['enriched'] === true ? { enriched: true } : {}),
				...(notes ? { notes } : {}),
			});
		}
	}
	return list;
}

function readRealm(value: unknown): Realm {
	if (typeof value === 'string') {
		const lower = value.trim().toLowerCase();
		if (lower === 'faery' || lower === 'feary') {
			return 'Faerie';
		}
		const matched = REALMS.find((r) => r.toLowerCase() === lower);
		if (matched) {
			return matched;
		}
	}
	return 'Magic';
}

function readCanonicalArt(value: unknown): Art | undefined {
	if (typeof value !== 'string') {
		return undefined;
	}
	const lower = wikilinkDisplayLabel(value).trim().toLowerCase();
	if (!lower) {
		return undefined;
	}
	return ALL_ARTS.find((art) => art.toLowerCase() === lower);
}

function readRawVisList(value: unknown): RawVisEntry[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const list: RawVisEntry[] = [];
	for (const item of value) {
		if (!isRecord(item)) {
			continue;
		}
		const art = readCanonicalArt(item['art']);
		if (!art) {
			continue;
		}
		const realm = readRealm(item['realm']);
		const pawns = Math.max(0, Math.trunc(readNum(item['pawns'], 0)));
		const physicalForm = readOptStr(item['physical_form'])?.trim() || undefined;
		const rawLoad = readOptNum(item['load']);
		const load = rawLoad !== undefined && rawLoad >= 0 ? rawLoad : undefined;
		const notes = readOptStr(item['notes'])?.trim() || undefined;
		list.push({
			art,
			realm,
			pawns,
			...(physicalForm ? { physicalForm } : {}),
			carried: item['carried'] !== false,
			...(load !== undefined ? { load } : {}),
			...(notes ? { notes } : {}),
		});
	}
	return list;
}

function readBruises(value: unknown): BruiseCounts | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const bruises: BruiseCounts = {
		light: Math.max(0, Math.trunc(readNum(value['light'], 0))),
		medium: Math.max(0, Math.trunc(readNum(value['medium'], 0))),
		heavy: Math.max(0, Math.trunc(readNum(value['heavy'], 0))),
		incapacitated: Math.max(0, Math.trunc(readNum(value['incapacitated'], 0))),
		fatal: Math.max(0, Math.trunc(readNum(value['fatal'], 0))),
	};
	const total =
		bruises.light +
		bruises.medium +
		bruises.heavy +
		bruises.incapacitated +
		bruises.fatal;
	return total > 0 ? bruises : undefined;
}

const COMBAT_MODIFIER_TARGETS = new Set<CombatModifierTarget>([
	'soak',
	'init',
	'attack',
	'defense',
	'damage',
]);

function readCombatModifierTarget(value: unknown): CombatModifierTarget {
	if (typeof value === 'string') {
		const lower = value.trim().toLowerCase() as CombatModifierTarget;
		if (COMBAT_MODIFIER_TARGETS.has(lower)) {
			return lower;
		}
	}
	return 'soak';
}

function readCombatStatModifiers(
	value: unknown,
	legacySoakValue?: unknown,
): CombatModifierEntry[] {
	const rawList = Array.isArray(value)
		? value
		: Array.isArray(legacySoakValue)
			? legacySoakValue
			: null;
	if (!rawList) {
		return [];
	}
	const list: CombatModifierEntry[] = [];
	for (const item of rawList) {
		if (isRecord(item) && typeof item['label'] === 'string') {
			const permanent = item['permanent'] !== false;
			const active = !permanent && item['active'] === true;
			const notes = readOptStr(item['notes']);
			list.push({
				label: item['label'],
				target: readCombatModifierTarget(item['target']),
				bonus: Math.trunc(readNum(item['bonus'], 0)),
				permanent,
				...(active ? { active: true } : {}),
				...(notes ? { notes } : {}),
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

function readNumberMap(value: unknown): Record<string, number> {
	if (!isRecord(value)) {
		return {};
	}
	const out: Record<string, number> = {};
	for (const [k, v] of Object.entries(value)) {
		if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
			out[k] = Math.trunc(v);
		}
	}
	return out;
}

function readArtNumberMap(value: unknown): Partial<Record<Art, number>> {
	if (!isRecord(value)) {
		return {};
	}
	const out: Partial<Record<Art, number>> = {};
	for (const art of ALL_ARTS) {
		const raw = value[art.toLowerCase()] ?? value[art];
		if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
			out[art] = Math.trunc(raw);
		}
	}
	return out;
}

function readNumberArray(value: unknown): number[] {
	if (!Array.isArray(value)) {
		return [];
	}
	return value
		.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
		.map((v) => Math.trunc(v));
}

function readCharKeyArray(value: unknown): CharacteristicKey[] {
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter(
		(v): v is CharacteristicKey =>
			typeof v === 'string' &&
			(CHARACTERISTIC_KEYS as readonly string[]).includes(v),
	);
}

function readCreationStageId(value: unknown): CreationStageId {
	if (
		typeof value === 'string' &&
		(CREATION_STAGE_ORDER as readonly string[]).includes(value)
	) {
		return value as CreationStageId;
	}
	return 'concept';
}

function readCreationState(
	value: unknown,
	fallbackCharacteristics: CharacterData['characteristics'],
): CharacterCreationState | undefined {
	if (!isRecord(value)) {
		return undefined;
	}

	const status =
		value['status'] === 'completed' ? 'completed' : 'in_progress';
	const currentStage = readCreationStageId(value['current_stage']);

	const baseCharacteristics = {} as Record<CharacteristicKey, number>;
	const rawBaseChars = isRecord(value['base_characteristics'])
		? value['base_characteristics']
		: {};
	for (const key of CHARACTERISTIC_KEYS) {
		baseCharacteristics[key] = readNum(
			rawBaseChars[key],
			fallbackCharacteristics[key].score,
		);
	}

	const rawAlloc = isRecord(value['allocations']) ? value['allocations'] : {};
	const rawVirtuePools = isRecord(rawAlloc['virtue_pools'])
		? rawAlloc['virtue_pools']
		: {};
	const virtuePools: Record<string, Record<string, number>> = {};
	for (const [poolId, poolVal] of Object.entries(rawVirtuePools)) {
		const parsed = readNumberMap(poolVal);
		if (Object.keys(parsed).length > 0) {
			virtuePools[poolId] = parsed;
		}
	}

	const allocations: CreationAllocations = {
		childhood: readNumberMap(rawAlloc['childhood']),
		laterLife: readNumberMap(rawAlloc['later_life']),
		virtuePools,
		apprenticeshipAbilities: readNumberMap(rawAlloc['apprenticeship_abilities']),
		apprenticeshipArts: readArtNumberMap(rawAlloc['apprenticeship_arts']),
		apprenticeshipMastery: readNumberMap(rawAlloc['apprenticeship_mastery']),
		postGauntletAbilities: readNumberMap(rawAlloc['post_gauntlet_abilities']),
		postGauntletArts: readArtNumberMap(rawAlloc['post_gauntlet_arts']),
		postGauntletSpellLevels: Math.max(
			0,
			Math.trunc(readNum(rawAlloc['post_gauntlet_spell_levels'], 0)),
		),
		postGauntletMastery: readNumberMap(rawAlloc['post_gauntlet_mastery']),
	};

	const rawAging = isRecord(value['aging']) ? value['aging'] : {};
	const rawYears = Array.isArray(rawAging['years']) ? rawAging['years'] : [];
	const years: CreationAgingYearEntry[] = [];
	for (const item of rawYears) {
		if (!isRecord(item)) continue;
		const age = readOptNum(item['age']);
		const dieRoll = readOptNum(item['die_roll']);
		if (age === undefined || dieRoll === undefined) continue;
		const chosen = readCharKeyArray(item['chosen_characteristics']);
		const crisisDieRoll = readOptNum(item['crisis_die_roll']);
		const notes = readOptStr(item['notes']);
		years.push({
			age: Math.trunc(age),
			dieRoll: Math.trunc(dieRoll),
			...(chosen.length > 0 ? { chosenCharacteristics: chosen } : {}),
			...(crisisDieRoll !== undefined
				? { crisisDieRoll: Math.trunc(crisisDieRoll) }
				: {}),
			...(notes ? { notes } : {}),
		});
	}

	const longevityStart = readOptNum(rawAging['longevity_ritual_start_age']);
	const aging: CreationAgingConfig = {
		livingConditionsModifier: Math.trunc(
			readNum(rawAging['living_conditions_modifier'], 0),
		),
		otherModifier: Math.trunc(readNum(rawAging['other_modifier'], 0)),
		...(longevityStart !== undefined
			? { longevityRitualStartAge: Math.trunc(longevityStart) }
			: {}),
		longevityRitualBonus: Math.max(
			0,
			Math.trunc(readNum(rawAging['longevity_ritual_bonus'], 0)),
		),
		autoLongevityWarping: rawAging['auto_longevity_warping'] !== false,
		extraWarpingXp: Math.max(
			0,
			Math.trunc(readNum(rawAging['extra_warping_xp'], 0)),
		),
		years,
	};

	const rawOverrides = isRecord(value['budget_overrides'])
		? value['budget_overrides']
		: null;
	let budgetOverrides: CreationBudgetOverrides | undefined;
	if (rawOverrides) {
		const parsed: CreationBudgetOverrides = {};
		const cp = readOptNum(rawOverrides['characteristic_points']);
		const vf = readOptNum(rawOverrides['virtue_flaw_limit']);
		const ch = readOptNum(rawOverrides['childhood_xp']);
		const ll = readOptNum(rawOverrides['later_life_rate']);
		const ax = readOptNum(rawOverrides['apprenticeship_xp']);
		const as = readOptNum(rawOverrides['apprenticeship_spell_levels']);
		const pg = readOptNum(rawOverrides['post_gauntlet_rate']);
		if (cp !== undefined) parsed.characteristicPoints = Math.trunc(cp);
		if (vf !== undefined) parsed.virtueFlawLimit = Math.trunc(vf);
		if (ch !== undefined) parsed.childhoodXp = Math.trunc(ch);
		if (ll !== undefined) parsed.laterLifeRate = Math.trunc(ll);
		if (ax !== undefined) parsed.apprenticeshipXp = Math.trunc(ax);
		if (as !== undefined) parsed.apprenticeshipSpellLevels = Math.trunc(as);
		if (pg !== undefined) parsed.postGauntletRate = Math.trunc(pg);
		if (Object.keys(parsed).length > 0) {
			budgetOverrides = parsed;
		}
	}

	const nativeLanguageRef = readOptStr(value['native_language_ref']);
	const nativeLanguageSpecialty = readOptStr(
		value['native_language_specialty'],
	);
	const houseFreeVirtueChoice = readOptStr(value['house_free_virtue_choice']);

	return {
		status,
		currentStage,
		apprenticeshipStartAge: Math.max(
			5,
			Math.trunc(readNum(value['apprenticeship_start_age'], 10)),
		),
		apprenticeshipYears: Math.max(
			0,
			Math.trunc(readNum(value['apprenticeship_years'], 15)),
		),
		...(nativeLanguageRef ? { nativeLanguageRef } : {}),
		...(nativeLanguageSpecialty ? { nativeLanguageSpecialty } : {}),
		...(houseFreeVirtueChoice ? { houseFreeVirtueChoice } : {}),
		baseCharacteristics,
		freeVirtueIndices: readNumberArray(value['free_virtue_indices']),
		freeFlawIndices: readNumberArray(value['free_flaw_indices']),
		...(value['manual_size_override'] === true
			? { manualSizeOverride: true }
			: {}),
		...(value['manual_confidence_override'] === true
			? { manualConfidenceOverride: true }
			: {}),
		allocations,
		aging,
		...(budgetOverrides ? { budgetOverrides } : {}),
	};
}

function serializeCreationState(
	creation: CharacterCreationState,
): Record<string, unknown> {
	const baseChars: Record<string, number> = {};
	for (const key of CHARACTERISTIC_KEYS) {
		baseChars[key] = creation.baseCharacteristics[key];
	}

	const serializeArtMap = (
		map: Partial<Record<Art, number>>,
	): Record<string, number> => {
		const out: Record<string, number> = {};
		for (const art of ALL_ARTS) {
			const val = map[art];
			if (val && val > 0) {
				out[art.toLowerCase()] = Math.trunc(val);
			}
		}
		return out;
	};

	const serializeNumMap = (
		map: Record<string, number>,
	): Record<string, number> => {
		const out: Record<string, number> = {};
		for (const [k, v] of Object.entries(map)) {
			if (v > 0) {
				out[k] = Math.trunc(v);
			}
		}
		return out;
	};

	const virtuePools: Record<string, Record<string, number>> = {};
	for (const [poolId, poolMap] of Object.entries(
		creation.allocations.virtuePools,
	)) {
		const clean = serializeNumMap(poolMap);
		if (Object.keys(clean).length > 0) {
			virtuePools[poolId] = clean;
		}
	}

	const allocations: Record<string, unknown> = {
		childhood: serializeNumMap(creation.allocations.childhood),
		later_life: serializeNumMap(creation.allocations.laterLife),
		...(Object.keys(virtuePools).length > 0 ? { virtue_pools: virtuePools } : {}),
		apprenticeship_abilities: serializeNumMap(
			creation.allocations.apprenticeshipAbilities,
		),
		apprenticeship_arts: serializeArtMap(
			creation.allocations.apprenticeshipArts,
		),
		...(Object.keys(creation.allocations.apprenticeshipMastery).length > 0
			? {
					apprenticeship_mastery: serializeNumMap(
						creation.allocations.apprenticeshipMastery,
					),
				}
			: {}),
		...(Object.keys(creation.allocations.postGauntletAbilities).length > 0
			? {
					post_gauntlet_abilities: serializeNumMap(
						creation.allocations.postGauntletAbilities,
					),
				}
			: {}),
		...(Object.keys(creation.allocations.postGauntletArts).length > 0
			? {
					post_gauntlet_arts: serializeArtMap(
						creation.allocations.postGauntletArts,
					),
				}
			: {}),
		...(creation.allocations.postGauntletSpellLevels > 0
			? {
					post_gauntlet_spell_levels: Math.trunc(
						creation.allocations.postGauntletSpellLevels,
					),
				}
			: {}),
		...(Object.keys(creation.allocations.postGauntletMastery).length > 0
			? {
					post_gauntlet_mastery: serializeNumMap(
						creation.allocations.postGauntletMastery,
					),
				}
			: {}),
	};

	const aging: Record<string, unknown> = {
		living_conditions_modifier: creation.aging.livingConditionsModifier,
		other_modifier: creation.aging.otherModifier,
		...(creation.aging.longevityRitualStartAge !== undefined
			? { longevity_ritual_start_age: creation.aging.longevityRitualStartAge }
			: {}),
		longevity_ritual_bonus: creation.aging.longevityRitualBonus,
		auto_longevity_warping: creation.aging.autoLongevityWarping,
		extra_warping_xp: creation.aging.extraWarpingXp,
		years: creation.aging.years.map((y) => ({
			age: y.age,
			die_roll: y.dieRoll,
			...(y.chosenCharacteristics && y.chosenCharacteristics.length > 0
				? { chosen_characteristics: y.chosenCharacteristics }
				: {}),
			...(y.crisisDieRoll !== undefined
				? { crisis_die_roll: y.crisisDieRoll }
				: {}),
			...(y.notes ? { notes: y.notes } : {}),
		})),
	};

	const out: Record<string, unknown> = {
		status: creation.status,
		current_stage: creation.currentStage,
		apprenticeship_start_age: creation.apprenticeshipStartAge,
		apprenticeship_years: creation.apprenticeshipYears,
		base_characteristics: baseChars,
		free_virtue_indices: creation.freeVirtueIndices,
		free_flaw_indices: creation.freeFlawIndices,
		allocations,
		aging,
	};

	setOptionalString(out, 'native_language_ref', creation.nativeLanguageRef);
	setOptionalString(
		out,
		'native_language_specialty',
		creation.nativeLanguageSpecialty,
	);
	setOptionalString(
		out,
		'house_free_virtue_choice',
		creation.houseFreeVirtueChoice,
	);
	if (creation.manualSizeOverride) {
		out['manual_size_override'] = true;
	}
	if (creation.manualConfidenceOverride) {
		out['manual_confidence_override'] = true;
	}
	if (creation.budgetOverrides) {
		const bo: Record<string, number> = {};
		const src = creation.budgetOverrides;
		if (src.characteristicPoints !== undefined)
			bo['characteristic_points'] = src.characteristicPoints;
		if (src.virtueFlawLimit !== undefined)
			bo['virtue_flaw_limit'] = src.virtueFlawLimit;
		if (src.childhoodXp !== undefined) bo['childhood_xp'] = src.childhoodXp;
		if (src.laterLifeRate !== undefined)
			bo['later_life_rate'] = src.laterLifeRate;
		if (src.apprenticeshipXp !== undefined)
			bo['apprenticeship_xp'] = src.apprenticeshipXp;
		if (src.apprenticeshipSpellLevels !== undefined)
			bo['apprenticeship_spell_levels'] = src.apprenticeshipSpellLevels;
		if (src.postGauntletRate !== undefined)
			bo['post_gauntlet_rate'] = src.postGauntletRate;
		if (Object.keys(bo).length > 0) {
			out['budget_overrides'] = bo;
		}
	}

	return out;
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
		gear: readGearList(rawEquip['gear']),
		rawVis: readRawVisList(rawEquip['raw_vis']),
		miscLoad: readNum(rawEquip['misc_load'], 0),
		combatStatModifiers: readCombatStatModifiers(
			rawEquip['combat_stat_modifiers'],
			rawEquip['soak_modifiers'],
		),
		combatModifiers: readOptStr(rawEquip['combat_modifiers']),
		miscGear: readOptStr(rawEquip['misc_gear']),
	};

	const rawStatus = isRecord(data['status']) ? data['status'] : {};
	const rawWounds = isRecord(rawStatus['wounds']) ? rawStatus['wounds'] : {};
	const bruises = readBruises(rawStatus['bruises']);
	const berserk = rawStatus['berserk'] === true;
	const mounted = rawStatus['mounted'] === true;
	const mountUntrained = rawStatus['mount_untrained'] === true;
	const mountGait = readMountGait(rawStatus['mount_gait']);
	base.status = {
		wounds: {
			light: readNum(rawWounds['light'], 0),
			medium: readNum(rawWounds['medium'], 0),
			heavy: readNum(rawWounds['heavy'], 0),
			incapacitated: readNum(rawWounds['incapacitated'], 0),
		},
		...(bruises ? { bruises } : {}),
		fatigueLevel: readNum(rawStatus['fatigue_level'], 0),
		longTermFatigue: readNum(rawStatus['long_term_fatigue'], 0),
		...(berserk ? { berserk: true } : {}),
		...(mounted ? { mounted: true } : {}),
		...(mountUntrained ? { mountUntrained: true } : {}),
		...(mountGait ? { mountGait } : {}),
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
	base.creation = readCreationState(data['creation'], base.characteristics);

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
		armor: state.equipment.armor.map((a) => {
			const notes = a.notes?.trim();
			return {
				ref: a.ref,
				coverage: a.coverage,
				equipped: a.equipped,
				...(notes ? { notes } : {}),
			};
		}),
		weapons: state.equipment.weapons.map((w) => {
			const ammoRef = w.ammoRef?.trim();
			const notes = w.notes?.trim();
			return {
				ref: w.ref,
				equipped: w.equipped,
				...(w.applySpecialty !== undefined
					? { apply_specialty: w.applySpecialty }
					: {}),
				...(ammoRef ? { ammo_ref: ammoRef } : {}),
				...(notes ? { notes } : {}),
			};
		}),
		misc_load: state.equipment.miscLoad,
	};
	if (state.equipment.gear.length > 0) {
		equipment['gear'] = state.equipment.gear.map((g) => {
			const notes = g.notes?.trim();
			return {
				ref: g.ref,
				quantity: Math.max(0, Math.trunc(g.quantity)),
				...(g.load !== undefined && Number.isFinite(g.load) && g.load >= 0
					? { load: g.load }
					: {}),
				carried: g.carried,
				...(g.combatDrop ? { combat_drop: true } : {}),
				...(g.enriched ? { enriched: true } : {}),
				...(notes ? { notes } : {}),
			};
		});
	}
	if (state.equipment.rawVis.length > 0) {
		equipment['raw_vis'] = state.equipment.rawVis.map((v) => {
			const physicalForm = v.physicalForm?.trim();
			const notes = v.notes?.trim();
			return {
				art: v.art,
				realm: v.realm,
				pawns: Math.max(0, Math.trunc(v.pawns)),
				...(physicalForm ? { physical_form: physicalForm } : {}),
				carried: v.carried,
				...(v.load !== undefined && Number.isFinite(v.load) && v.load >= 0
					? { load: v.load }
					: {}),
				...(notes ? { notes } : {}),
			};
		});
	}
	if (state.equipment.combatStatModifiers.length > 0) {
		equipment['combat_stat_modifiers'] =
			state.equipment.combatStatModifiers.map((m) => ({
				label: m.label,
				target: m.target,
				bonus: m.bonus,
				permanent: m.permanent,
				...(!m.permanent && m.active ? { active: true } : {}),
				...(m.notes ? { notes: m.notes } : {}),
			}));
	}
	setOptionalString(
		equipment,
		'combat_modifiers',
		state.equipment.combatModifiers,
	);
	setOptionalString(equipment, 'misc_gear', state.equipment.miscGear);

	const rawBruises = state.status.bruises;
	const cleanBruise = (v: number): number =>
		Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0;
	const bruises = rawBruises
		? {
				light: cleanBruise(rawBruises.light),
				medium: cleanBruise(rawBruises.medium),
				heavy: cleanBruise(rawBruises.heavy),
				incapacitated: cleanBruise(rawBruises.incapacitated),
				fatal: cleanBruise(rawBruises.fatal),
			}
		: undefined;
	const hasAnyBruise = Boolean(
		bruises &&
			(bruises.light > 0 ||
				bruises.medium > 0 ||
				bruises.heavy > 0 ||
				bruises.incapacitated > 0 ||
				bruises.fatal > 0),
	);
	const emitMountGait =
		state.status.mountGait === 'walk_trot' ||
		state.status.mountGait === 'canter' ||
		state.status.mountGait === 'gallop'
			? state.status.mountGait
			: undefined;
	const status: Record<string, unknown> = {
		wounds: { ...state.status.wounds },
		...(hasAnyBruise && bruises ? { bruises: { ...bruises } } : {}),
		fatigue_level: state.status.fatigueLevel,
		long_term_fatigue: state.status.longTermFatigue,
		...(state.status.berserk ? { berserk: true } : {}),
		...(state.status.mounted ? { mounted: true } : {}),
		...(state.status.mountUntrained ? { mount_untrained: true } : {}),
		...(emitMountGait ? { mount_gait: emitMountGait } : {}),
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
				...(v.cost ? { cost: v.cost } : {}),
				...(v.type ? { type: v.type } : {}),
				...(v.abilityAccess ? { ability_access: v.abilityAccess } : {}),
				...(v.notes ? { notes: v.notes } : {}),
			})),
			flaws: state.flaws.map((f) => ({
				ref: f.ref,
				...(f.target ? { target: f.target } : {}),
				...(f.cost ? { cost: f.cost } : {}),
				...(f.type ? { type: f.type } : {}),
				...(f.abilityAccess ? { ability_access: f.abilityAccess } : {}),
				...(f.notes ? { notes: f.notes } : {}),
			})),
			abilities: state.abilities.map((a) => ({
				ref: a.ref,
				...(a.detail?.trim() ? { detail: a.detail.trim() } : {}),
				xp: a.xp,
				...(a.specialty ? { specialty: a.specialty } : {}),
				...(a.notes ? { notes: a.notes } : {}),
			})),
			arts,
			spells: state.spells.map((s) => ({
				ref: s.ref,
				...(s.level !== undefined ? { level: s.level } : {}),
				...(s.magicalFocus ? { magical_focus: true } : {}),
				...(s.potentMagic ? { potent_magic: s.potentMagic } : {}),
				...(s.creationStage === 'post-gauntlet'
					? { creation_stage: s.creationStage }
					: {}),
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
			...(state.creation
				? { creation: serializeCreationState(state.creation) }
				: {}),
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
