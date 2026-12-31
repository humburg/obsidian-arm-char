import type {
	AbilityAccessCategory,
	AbilityRef,
	AnyReferenceNote,
	ArmorRef,
	EquipmentReferenceRef,
	FlawRef,
	FormulaItemRef,
	GearRef,
	GuidelineRef,
	ReferenceCategory,
	SpellRef,
	ThingOfVirtueRef,
	VirtueFlawSelectionLimit,
	VirtueFlawTargetKind,
	VirtueRef,
	WeaponKind,
	WeaponRef,
} from './reference-types';
import { parseWikilink } from './wikilink';

export interface NoteIdentity {
	path: string;
	basename: string;
}

function asString(value: unknown): string | null {
	if (typeof value === 'string') {
		const trimmed = value.trim();
		return trimmed.length > 0 ? trimmed : null;
	}
	if (typeof value === 'number' || typeof value === 'boolean') {
		return String(value);
	}
	return null;
}

function asNumber(value: unknown): number | null {
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}
	if (typeof value === 'string') {
		const cleaned = value.trim().replace(/^\+/, '');
		if (cleaned.length === 0 || cleaned === '-' || cleaned === '—') {
			return null;
		}
		const parsed = Number(cleaned);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

function asBoolean(value: unknown, fallback = false): boolean {
	if (typeof value === 'boolean') {
		return value;
	}
	if (typeof value === 'string') {
		const lower = value.trim().toLowerCase();
		if (lower === 'true' || lower === 'yes') {
			return true;
		}
		if (lower === 'false' || lower === 'no') {
			return false;
		}
	}
	return fallback;
}

function asStringArray(value: unknown): string[] {
	if (Array.isArray(value)) {
		return value
			.map((item) => asString(item))
			.filter((item): item is string => item !== null);
	}
	const single = asString(value);
	return single ? [single] : [];
}

/**
 * Maps an `obsidian-ars-magica` frontmatter `category` string to a normalized `ReferenceCategory`.
 */
export function normalizeReferenceCategory(
	rawCategory: unknown,
): ReferenceCategory | null {
	const value = asString(rawCategory)?.toLowerCase();
	if (!value) {
		return null;
	}
	switch (value) {
		case 'ability':
			return 'ability';
		case 'virtue':
			return 'virtue';
		case 'flaw':
			return 'flaw';
		case 'spell':
			return 'spell';
		case 'spell guidelines':
		case 'spell guideline':
		case 'guideline':
			return 'guideline';
		case 'armor':
		case 'armour':
			return 'armor';
		case 'melee weapon':
			return 'melee-weapon';
		case 'missile weapon':
			return 'missile-weapon';
		case 'natural weapon':
			return 'natural-weapon';
		case 'gear':
			return 'gear';
		case 'alchemical reagent':
		case 'pharmaceutical theriac':
		case 'alchemy':
		case 'medicine':
			return 'alchemy-medicine';
		case 'thing of virtue':
			return 'thing-of-virtue';
		case 'equipment reference':
			return 'equipment-reference';
		default:
			return null;
	}
}

function parseBase(
	note: NoteIdentity,
	fm: Record<string, unknown>,
	category: ReferenceCategory,
) {
	const name = asString(fm['name']) ?? note.basename.replace(/-/g, ' ');
	const aliases = asStringArray(fm['aliases']);
	const tags = asStringArray(fm['tags']);
	return {
		path: note.path,
		basename: note.basename,
		name,
		aliases,
		tags,
		category,
	};
}

function parseAbility(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): AbilityRef {
	return {
		...parseBase(note, fm, 'ability'),
		category: 'ability',
		abilityType: asString(fm['type']) ?? 'General',
		specialties: asStringArray(fm['specialties']),
		untrained: asBoolean(fm['untrained'], false),
		source: asString(fm['source']),
	};
}

function normalizeTargetKindToken(
	raw: string,
): VirtueFlawTargetKind | undefined {
	const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
	switch (cleaned) {
		case 'art':
		case 'arts':
		case 'magical art':
		case 'hermetic art':
			return 'art';
		case 'technique':
		case 'techniques':
			return 'technique';
		case 'form':
		case 'forms':
			return 'form';
		case 'ability':
		case 'abilities':
			return 'ability';
		case 'characteristic':
		case 'characteristics':
			return 'characteristic';
		case 'text':
		case 'free':
		case 'free-text':
		case 'custom':
		case 'string':
			return 'text';
		default:
			return undefined;
	}
}

function parseVirtueFlawTargetType(
	fm: Record<string, unknown>,
	properties: string[],
): VirtueFlawTargetKind | undefined {
	const direct = asString(
		fm['target_type'] ?? fm['choice_type'] ?? fm['target_kind'],
	);
	if (direct) {
		const parsed = normalizeTargetKindToken(direct);
		if (parsed) {
			return parsed;
		}
	}

	for (const prop of properties) {
		const colonMatch = /^(?:target|choice|select)\s*:\s*(.+)$/i.exec(prop);
		if (colonMatch?.[1]) {
			const parsed = normalizeTargetKindToken(colonMatch[1]);
			if (parsed) {
				return parsed;
			}
		}

		const verbMatch = /^(?:choose|select|requires?)\s+(?:an?\s+)?(.+)$/i.exec(
			prop,
		);
		if (verbMatch?.[1]) {
			const parsed = normalizeTargetKindToken(verbMatch[1]);
			if (parsed) {
				return parsed;
			}
		}
	}

	return undefined;
}

const CHOICE_SEPARATOR_REGEX = /\s*(?:\/|\bor\b)\s*/i;
const SIMULTANEOUS_SEPARATOR_REGEX = /\s*(?:[,;&]|\band\b)\s*/i;
const COST_SEPARATOR_REGEX = /\s*(?:[,;/&]|\bor\b|\band\b)\s*/i;

export interface ParsedVirtueFlawTypes {
	/** Simultaneous types that always apply together (e.g. `["Hermetic", "Story"]` or `"Story and Hermetic"`). */
	fixedTypes: string[];
	/** Exclusive player-choice type options (populated only for `"or"` / `"/"` expressions like `"General or Supernatural"`). */
	typeChoices: string[];
	/** All deduplicated individual types (for filtering and display). */
	allTypes: string[];
}

function dedupePush(target: string[], seen: Set<string>, raw: string): void {
	const trimmed = raw.trim();
	if (!trimmed) return;
	const lower = trimmed.toLowerCase();
	if (!seen.has(lower)) {
		seen.add(lower);
		target.push(trimmed);
	}
}

/**
 * Parses Virtue/Flaw `type` entries while distinguishing simultaneous types
 * (`["Hermetic", "Story"]`, `"Story and Hermetic"`, `"General, Supernatural"`)
 * from exclusive player choices (`"General or Supernatural"`, `"Hermetic / General"`).
 */
export function parseVirtueFlawTypes(
	rawTypes: readonly string[],
): ParsedVirtueFlawTypes {
	const fixedTypes: string[] = [];
	const fixedSeen = new Set<string>();
	const typeChoices: string[] = [];
	const choiceSeen = new Set<string>();

	for (const raw of rawTypes) {
		const trimmed = raw.trim();
		if (!trimmed) continue;

		if (CHOICE_SEPARATOR_REGEX.test(trimmed)) {
			for (const part of trimmed.split(CHOICE_SEPARATOR_REGEX)) {
				dedupePush(typeChoices, choiceSeen, part);
			}
		} else {
			for (const part of trimmed.split(SIMULTANEOUS_SEPARATOR_REGEX)) {
				dedupePush(fixedTypes, fixedSeen, part);
			}
		}
	}

	const allTypes: string[] = [];
	const allSeen = new Set<string>();
	for (const t of fixedTypes) dedupePush(allTypes, allSeen, t);
	for (const t of typeChoices) dedupePush(allTypes, allSeen, t);

	return {
		fixedTypes,
		typeChoices: typeChoices.length > 1 ? typeChoices : [],
		allTypes,
	};
}

/**
 * Splits combined Virtue/Flaw type strings into deduplicated individual type tokens.
 */
export function splitVirtueFlawTypes(rawTypes: readonly string[]): string[] {
	return parseVirtueFlawTypes(rawTypes).allTypes;
}

/**
 * Returns simultaneous `fixedTypes`, exclusive `typeChoices`, and combined `allTypes`
 * for a Virtue or Flaw reference note.
 */
export function getVirtueFlawTypeInfo(
	ref: Pick<VirtueRef | FlawRef, 'types' | 'fixedTypes' | 'typeChoices'>,
): ParsedVirtueFlawTypes {
	if (ref.fixedTypes !== undefined || ref.typeChoices !== undefined) {
		const fixedTypes = ref.fixedTypes ?? [];
		const typeChoices = ref.typeChoices ?? [];
		const allTypes: string[] = [];
		const seen = new Set<string>();
		for (const t of fixedTypes) dedupePush(allTypes, seen, t);
		for (const t of typeChoices) dedupePush(allTypes, seen, t);
		return {
			fixedTypes,
			typeChoices: typeChoices.length > 1 ? typeChoices : [],
			allTypes,
		};
	}
	return parseVirtueFlawTypes(ref.types);
}

/**
 * Splits combined Virtue/Flaw cost strings (e.g. `"Minor or Major"`, `"Major / Minor"`,
 * `"Minor, Major"`, or YAML arrays) into deduplicated individual cost tokens.
 */
export function splitVirtueFlawCosts(rawCosts: readonly string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const raw of rawCosts) {
		for (const part of raw.split(COST_SEPARATOR_REGEX)) {
			dedupePush(result, seen, part);
		}
	}
	return result;
}

/**
 * Returns the individual cost options for a Virtue or Flaw note, falling back
 * to splitting `ref.cost` when `ref.costs` was not explicitly populated.
 */
export function getVirtueFlawCosts(
	ref: Pick<VirtueRef | FlawRef, 'cost' | 'costs'>,
): string[] {
	const base = ref.costs && ref.costs.length > 0 ? ref.costs : [ref.cost];
	return splitVirtueFlawCosts(base);
}

function parseSelectionLimit(
	raw: unknown,
): VirtueFlawSelectionLimit | undefined {
	const value = asString(raw)?.toLowerCase();
	if (value === 'once' || value === 'twice' || value === 'multiple') {
		return value;
	}
	return undefined;
}

function parseCompatibilityMeta(fm: Record<string, unknown>): {
	selection?: VirtueFlawSelectionLimit;
	selectionNote?: string;
	exclusivityGroup?: string;
	incompatibleWith?: string[];
	incompatibilityNote?: string;
} {
	const selection = parseSelectionLimit(fm['selection']);
	const selectionNote = asString(fm['selection_note']) ?? undefined;
	const exclusivityGroup = asString(fm['exclusivity_group']) ?? undefined;
	const incompatibleWith = asStringArray(fm['incompatible_with']);
	const incompatibilityNote = asString(fm['incompatibility_note']) ?? undefined;
	return {
		...(selection ? { selection } : {}),
		...(selectionNote ? { selectionNote } : {}),
		...(exclusivityGroup ? { exclusivityGroup } : {}),
		...(incompatibleWith.length > 0 ? { incompatibleWith } : {}),
		...(incompatibilityNote ? { incompatibilityNote } : {}),
	};
}

const GROG_DISALLOWED_DESCRIPTION_PATTERNS: readonly RegExp[] = [
	/\bgrogs?\s+(?:may\s+not|cannot|can't|must\s+not|are\s+not\s+allowed\s+to)\s+(?:take|have|select|choose)\s+(?:this(?:\s+(?:virtue|flaw))?|it)\b/i,
	/\b(?:may\s+not|cannot|can't)\s+be\s+taken\s+by\s+(?:[^.\n]*?\b)?grogs?\b/i,
	/\bnot\s+available\s+to\s+(?:[^.\n]*?\b)?grogs?\b/i,
	/\b(?:unavailable|forbidden|prohibited)\s+(?:to|for)\s+(?:[^.\n]*?\b)?grogs?\b/i,
	/\bnot\s+for\s+grogs?\b/i,
];

/**
 * Strips leading YAML frontmatter from a markdown note and checks whether the
 * description body states that grogs may not take this Virtue or Flaw.
 */
export function descriptionDisallowsGrogs(markdownOrBody: string): boolean {
	const body = markdownOrBody.replace(/^---\r?\n[\s\S]*?\r?\n---\s*/, '');
	return GROG_DISALLOWED_DESCRIPTION_PATTERNS.some((pattern) =>
		pattern.test(body),
	);
}

function parseGrogDisallowedFromFrontmatter(
	fm: Record<string, unknown>,
	properties: readonly string[],
): boolean {
	if (fm['grogs_allowed'] !== undefined && !asBoolean(fm['grogs_allowed'], true)) {
		return true;
	}
	if (fm['grog_allowed'] !== undefined && !asBoolean(fm['grog_allowed'], true)) {
		return true;
	}
	if (
		asBoolean(fm['grog_disallowed'], false) ||
		asBoolean(fm['no_grogs'], false)
	) {
		return true;
	}

	const disallowedFor = [
		...asStringArray(fm['disallowed_for']),
		...asStringArray(fm['excluded_character_types']),
	];
	if (disallowedFor.some((entry) => /^grogs?$/i.test(entry))) {
		return true;
	}

	const allowedTypes = [
		...asStringArray(fm['allowed_character_types']),
		...asStringArray(fm['character_types']),
	];
	if (
		allowedTypes.length > 0 &&
		!allowedTypes.some((entry) => /^grogs?$/i.test(entry))
	) {
		return true;
	}

	return properties.some(
		(prop) =>
			/^(?:no\s+grogs?|not\s+for\s+grogs?)$/i.test(prop) ||
			descriptionDisallowsGrogs(prop),
	);
}

export const ABILITY_ACCESS_CATEGORIES: readonly AbilityAccessCategory[] = [
	'Academic',
	'Arcane',
	'Martial',
	'Supernatural',
];

/**
 * Normalizes a raw frontmatter or serialized ability-access category token into
 * one of the four restricted Ars Magica Ability categories.
 */
export function normalizeAbilityAccessCategory(
	raw: unknown,
): AbilityAccessCategory | null {
	const value = asString(raw)?.toLowerCase();
	if (!value) {
		return null;
	}
	switch (value) {
		case 'academic':
			return 'Academic';
		case 'arcane':
			return 'Arcane';
		case 'martial':
			return 'Martial';
		case 'supernatural':
			return 'Supernatural';
		default:
			return null;
	}
}

/**
 * Returns true when an `unlocks_ability_types_note` indicates a player choice
 * of a single category (e.g. `"Choose one"` on Custos, Templar Specialist, Wise One).
 */
export function isAbilityAccessChoiceNote(note: string | undefined): boolean {
	return Boolean(note && /\bchoose\s+one\b/i.test(note));
}

/**
 * Returns the selectable ability-access category options for a Virtue or Flaw
 * that grants a `"Choose one"` restricted ability-type choice, or an empty array otherwise.
 */
export function getVirtueFlawAbilityAccessChoices(
	ref: Pick<VirtueRef | FlawRef, 'unlocksAbilityTypes' | 'unlocksAbilityTypesNote'>,
): AbilityAccessCategory[] {
	if (
		!ref.unlocksAbilityTypes ||
		ref.unlocksAbilityTypes.length <= 1 ||
		!isAbilityAccessChoiceNote(ref.unlocksAbilityTypesNote)
	) {
		return [];
	}
	return [...ref.unlocksAbilityTypes];
}

function parseAbilityAccessMeta(fm: Record<string, unknown>): {
	unlocksAbilityTypes?: AbilityAccessCategory[];
	unlocksAbilities?: string[];
	unlocksAbilityTypesNote?: string;
} {
	const hasTypesField =
		Object.prototype.hasOwnProperty.call(fm, 'unlocks_ability_types') &&
		fm['unlocks_ability_types'] !== undefined;
	const hasAbilitiesField =
		Object.prototype.hasOwnProperty.call(fm, 'unlocks_abilities') &&
		fm['unlocks_abilities'] !== undefined;

	const rawTypes = asStringArray(fm['unlocks_ability_types']);
	const typeSet = new Set<AbilityAccessCategory>();
	for (const raw of rawTypes) {
		const normalized = normalizeAbilityAccessCategory(raw);
		if (normalized) {
			typeSet.add(normalized);
		}
	}
	const unlocksAbilityTypes = ABILITY_ACCESS_CATEGORIES.filter((cat) =>
		typeSet.has(cat),
	);

	const unlocksAbilities: string[] = [];
	const seenAbilities = new Set<string>();
	for (const raw of asStringArray(fm['unlocks_abilities'])) {
		dedupePush(unlocksAbilities, seenAbilities, raw);
	}

	const unlocksAbilityTypesNote =
		asString(fm['unlocks_ability_types_note']) ?? undefined;

	return {
		...(hasTypesField || hasAbilitiesField ? { unlocksAbilityTypes } : {}),
		...(unlocksAbilities.length > 0 ? { unlocksAbilities } : {}),
		...(unlocksAbilityTypesNote ? { unlocksAbilityTypesNote } : {}),
	};
}

function parseVirtue(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): VirtueRef {
	const properties = asStringArray(fm['properties']);
	const targetType = parseVirtueFlawTargetType(fm, properties);
	const rawCosts = splitVirtueFlawCosts(asStringArray(fm['cost']));
	const costs = rawCosts.length > 0 ? rawCosts : ['Minor'];
	const parsedTypes = parseVirtueFlawTypes(asStringArray(fm['type']));
	const compat = parseCompatibilityMeta(fm);
	const abilityAccess = parseAbilityAccessMeta(fm);
	const grogDisallowed = parseGrogDisallowedFromFrontmatter(fm, properties);
	return {
		...parseBase(note, fm, 'virtue'),
		category: 'virtue',
		cost: costs.length === 1 ? (costs[0] ?? 'Minor') : costs.join(' / '),
		costs,
		types: parsedTypes.allTypes,
		fixedTypes: parsedTypes.fixedTypes,
		typeChoices: parsedTypes.typeChoices,
		properties,
		...(targetType ? { targetType } : {}),
		...compat,
		...abilityAccess,
		...(grogDisallowed ? { grogDisallowed: true } : {}),
	};
}

function parseFlaw(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): FlawRef {
	const properties = asStringArray(fm['properties']);
	const targetType = parseVirtueFlawTargetType(fm, properties);
	const rawCosts = splitVirtueFlawCosts(asStringArray(fm['cost']));
	const costs = rawCosts.length > 0 ? rawCosts : ['Minor'];
	const parsedTypes = parseVirtueFlawTypes(asStringArray(fm['type']));
	const compat = parseCompatibilityMeta(fm);
	const abilityAccess = parseAbilityAccessMeta(fm);
	const grogDisallowed = parseGrogDisallowedFromFrontmatter(fm, properties);
	return {
		...parseBase(note, fm, 'flaw'),
		category: 'flaw',
		cost: costs.length === 1 ? (costs[0] ?? 'Minor') : costs.join(' / '),
		costs,
		types: parsedTypes.allTypes,
		fixedTypes: parsedTypes.fixedTypes,
		typeChoices: parsedTypes.typeChoices,
		properties,
		...(targetType ? { targetType } : {}),
		...compat,
		...abilityAccess,
		...(grogDisallowed ? { grogDisallowed: true } : {}),
	};
}

function isGeneralLevelToken(value: unknown): boolean {
	const raw = asString(value);
	if (!raw) {
		return false;
	}
	const lower = raw.toLowerCase();
	return lower === 'general' || lower === 'gen';
}

function parseSpell(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): SpellRef {
	const numericLevel = asNumber(fm['level']);
	const isGeneral =
		numericLevel === null &&
		(isGeneralLevelToken(fm['level']) || isGeneralLevelToken(fm['base_level']));
	const ritual =
		asBoolean(fm['ritual'], false) ||
		(numericLevel !== null && numericLevel > 50);

	return {
		...parseBase(note, fm, 'spell'),
		category: 'spell',
		technique: asString(fm['technique']) ?? '',
		form: asString(fm['form']) ?? '',
		arts: asString(fm['arts']) ?? '',
		level: numericLevel,
		isGeneral,
		techniqueRequisites: asStringArray(fm['technique_requisites']),
		formRequisites: asStringArray(fm['form_requisites']),
		range: asString(fm['range']) ?? '',
		duration: asString(fm['duration']) ?? '',
		target: asString(fm['target']) ?? '',
		ritual,
		baseLevel: asNumber(fm['base_level']),
		rangeMagnitude: asNumber(fm['range_magnitude']),
		durationMagnitude: asNumber(fm['duration_magnitude']),
		targetMagnitude: asNumber(fm['target_magnitude']),
		additionalMagnitudes: asNumber(fm['additional_magnitudes']),
		totalMagnitudes: asNumber(fm['total_magnitudes']),
		guideline: asString(fm['guideline']),
	};
}

function parseGuideline(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): GuidelineRef {
	return {
		...parseBase(note, fm, 'guideline'),
		category: 'guideline',
		technique: asString(fm['technique']) ?? '',
		form: asString(fm['form']) ?? '',
		arts: asString(fm['arts']) ?? '',
	};
}

function parseArmor(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): ArmorRef {
	return {
		...parseBase(note, fm, 'armor'),
		category: 'armor',
		armorType: asString(fm['armor_type']) ?? 'Body Armor',
		partialProt: asNumber(fm['partial_prot']),
		partialLoad: asNumber(fm['partial_load']),
		fullProt: asNumber(fm['full_prot']),
		fullLoad: asNumber(fm['full_load']),
		perceptionPenalty: asNumber(fm['perception_penalty']),
		cost: asString(fm['cost']),
		animalOnly: asBoolean(fm['animal_only'], false),
		source: asString(fm['source']),
	};
}

function parseWeapon(
	note: NoteIdentity,
	fm: Record<string, unknown>,
	category: 'melee-weapon' | 'missile-weapon' | 'natural-weapon',
): WeaponRef {
	const weaponKind: WeaponKind =
		category === 'melee-weapon'
			? 'melee'
			: category === 'missile-weapon'
				? 'missile'
				: 'natural';

	const rawAbility = asString(fm['ability']) ?? '';
	const parsedAbility = rawAbility ? parseWikilink(rawAbility).target : '';
	const abilityBasenameLower = (
		parsedAbility.split(/[/\\]/).pop() ?? parsedAbility
	).toLowerCase();
	const footnote = asString(fm['footnote']);
	const strengthAddsToDamage =
		abilityBasenameLower !== 'crossbow' &&
		abilityBasenameLower !== 'crossbows' &&
		!/\bstrength\s+(?:does\s+not|doesn['’]t)\s+add\s+to\s+(?:the\s+)?damage\b/i.test(
			footnote ?? '',
		);

	return {
		...parseBase(note, fm, category),
		category,
		weaponKind,
		ability: parsedAbility,
		init: asNumber(fm['init']),
		atk: asNumber(fm['atk']),
		dfn: asNumber(fm['dfn']),
		dam: asNumber(fm['dam']),
		range: asNumber(fm['range']),
		strength: asNumber(fm['strength'] ?? fm['str']),
		load: asNumber(fm['load']),
		cost: asString(fm['cost']),
		twoHanded: asBoolean(fm['two_handed'], false),
		isAmmunition: asBoolean(fm['is_ammunition'], false),
		animalOnly: asBoolean(fm['animal_only'], false),
		source: asString(fm['source']),
		availability: asString(fm['availability']),
		damageTypes: asStringArray(fm['damage_types']),
		damageLevels: asNumber(fm['damage_levels']),
		strengthAddsToDamage,
		footnote,
	};
}

function parseOptionalWikilinkTarget(value: unknown): string | null {
	const raw = asString(value);
	if (!raw) {
		return null;
	}
	return parseWikilink(raw).target;
}

function normalizeAssistance(value: unknown): 'Major' | 'Minor' | null {
	const raw = asString(value)?.toLowerCase();
	if (raw === 'major') {
		return 'Major';
	}
	if (raw === 'minor') {
		return 'Minor';
	}
	return null;
}

function parseGear(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): GearRef {
	return {
		...parseBase(note, fm, 'gear'),
		category: 'gear',
		gearType: asString(fm['gear_type']) ?? 'Tool',
		ability: parseOptionalWikilinkTarget(fm['ability']),
		specialty: asString(fm['specialty']),
		assistance: normalizeAssistance(fm['assistance']),
		bonusNote: asString(fm['bonus_note']),
		source: asString(fm['source']),
	};
}

function parseFormulaItem(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): FormulaItemRef {
	const rawCategory = asString(fm['category']);
	return {
		...parseBase(note, fm, 'alchemy-medicine'),
		category: 'alchemy-medicine',
		formulaType:
			asString(fm['formula_type']) ?? rawCategory ?? 'Alchemical Reagent',
		level: asNumber(fm['level']),
		parameter: asString(fm['parameter']),
		ability: parseOptionalWikilinkTarget(fm['ability']),
		visCost: asString(fm['vis_cost']),
		isPoison: asBoolean(fm['is_poison'], false),
		source: asString(fm['source']),
	};
}

function parseThingOfVirtue(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): ThingOfVirtueRef {
	return {
		...parseBase(note, fm, 'thing-of-virtue'),
		category: 'thing-of-virtue',
		virtueItemType: asString(fm['virtue_item_type']) ?? 'Object of Virtue',
		visPawns: asNumber(fm['vis_pawns']),
		visArt: asString(fm['vis_art']),
		shapeMaterialBonuses: asStringArray(fm['shape_material_bonuses']),
		source: asString(fm['source']),
	};
}

function parseEquipmentReference(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): EquipmentReferenceRef {
	return {
		...parseBase(note, fm, 'equipment-reference'),
		category: 'equipment-reference',
		referenceType: asString(fm['reference_type']) ?? 'Reference',
		source: asString(fm['source']),
	};
}

/**
 * Parses raw YAML frontmatter from an `obsidian-ars-magica` (or homebrew) note into a typed reference record.
 */
export function parseReferenceFrontmatter(
	note: NoteIdentity,
	frontmatter: Record<string, unknown>,
	folderHint?: ReferenceCategory,
): AnyReferenceNote | null {
	const category =
		normalizeReferenceCategory(frontmatter['category']) ?? folderHint ?? null;
	if (!category) {
		return null;
	}

	switch (category) {
		case 'ability':
			return parseAbility(note, frontmatter);
		case 'virtue':
			return parseVirtue(note, frontmatter);
		case 'flaw':
			return parseFlaw(note, frontmatter);
		case 'spell':
			return parseSpell(note, frontmatter);
		case 'guideline':
			return parseGuideline(note, frontmatter);
		case 'armor':
			return parseArmor(note, frontmatter);
		case 'melee-weapon':
		case 'missile-weapon':
		case 'natural-weapon':
			return parseWeapon(note, frontmatter, category);
		case 'gear':
			return parseGear(note, frontmatter);
		case 'alchemy-medicine':
			return parseFormulaItem(note, frontmatter);
		case 'thing-of-virtue':
			return parseThingOfVirtue(note, frontmatter);
		case 'equipment-reference':
			return parseEquipmentReference(note, frontmatter);
	}
}
