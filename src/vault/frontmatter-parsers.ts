import type {
	AbilityRef,
	AnyReferenceNote,
	ArmorRef,
	FlawRef,
	GuidelineRef,
	ReferenceCategory,
	SpellRef,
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

function parseVirtue(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): VirtueRef {
	const properties = asStringArray(fm['properties']);
	const targetType = parseVirtueFlawTargetType(fm, properties);
	return {
		...parseBase(note, fm, 'virtue'),
		category: 'virtue',
		cost: asString(fm['cost']) ?? 'Minor',
		types: asStringArray(fm['type']),
		properties,
		...(targetType ? { targetType } : {}),
	};
}

function parseFlaw(
	note: NoteIdentity,
	fm: Record<string, unknown>,
): FlawRef {
	const properties = asStringArray(fm['properties']);
	const targetType = parseVirtueFlawTargetType(fm, properties);
	return {
		...parseBase(note, fm, 'flaw'),
		category: 'flaw',
		cost: asString(fm['cost']) ?? 'Minor',
		types: asStringArray(fm['type']),
		properties,
		...(targetType ? { targetType } : {}),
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
		partialProt: asNumber(fm['partial_prot']),
		partialLoad: asNumber(fm['partial_load']),
		fullProt: asNumber(fm['full_prot']),
		fullLoad: asNumber(fm['full_load']),
		cost: asString(fm['cost']),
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
		footnote: asString(fm['footnote']),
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
	}
}
