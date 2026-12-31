import { describe, expect, it } from 'vitest';
import {
	extractGroupAbilityValueFromRef,
	findGroupAbilityNoteByBaseName,
	formatGroupAbilityName,
	formatGroupAbilityRef,
	getAbilityInstanceKey,
	parseAbilityGroupTemplate,
	resolveKnownGroupedAbilityRef,
} from '../../src/domain/character/ability-groups';
import type { AbilityRef, ReferenceLookup } from '../../src/vault/reference-types';
import { lookupKeysForRef } from '../../src/vault/wikilink';

function makeAbility(
	name: string,
	basename: string,
	abilityType = 'General',
): AbilityRef {
	return {
		path: `abilities/${basename}.md`,
		basename,
		name,
		aliases: [name],
		tags: ['ability', abilityType.toLowerCase()],
		category: 'ability',
		abilityType,
		specialties: [],
		untrained: false,
	};
}

function createAbilityRefs(abilities: AbilityRef[]): ReferenceLookup {
	return {
		getAbility: (ref) => {
			const keys = new Set(lookupKeysForRef(ref));
			return abilities.find(
				(ab) =>
					keys.has(ab.path.replace(/\.md$/i, '').toLowerCase()) ||
					keys.has(ab.basename.toLowerCase()) ||
					keys.has(ab.name.toLowerCase()) ||
					ab.aliases.some((a) => keys.has(a.toLowerCase())),
			);
		},
		getVirtue: () => undefined,
		getFlaw: () => undefined,
		getSpell: () => undefined,
		getGuideline: () => undefined,
		getArmor: () => undefined,
		getWeapon: () => undefined,
		getGear: () => undefined,
		getFormulaItem: () => undefined,
		getThingOfVirtue: () => undefined,
		getEquipmentReference: () => undefined,
		listAbilities: () => abilities,
		listVirtues: () => [],
		listFlaws: () => [],
		listSpells: () => [],
		listGuidelines: () => [],
		listArmor: () => [],
		listWeapons: () => [],
		listGear: () => [],
		listFormulaItems: () => [],
		listThingsOfVirtue: () => [],
		listEquipmentReferences: () => [],
	};
}

const COMPENDIUM_GROUP_ABILITIES: AbilityRef[] = [
	makeAbility('(Area) Lore', 'Area-Lore', 'General'),
	makeAbility('(Living Language)', 'Living-Language', 'General'),
	makeAbility('(Dead Language)', 'Dead-Language', 'Academic'),
	makeAbility('(Organization) Lore', 'Organization-Lore', 'General'),
	makeAbility('(Mystery Cult) Lore', 'Mystery-Cult-Lore', 'General'),
	makeAbility('Craft (Type)', 'Craft-Type', 'General'),
	makeAbility('Profession (Type)', 'Profession-Type', 'General'),
	makeAbility('Enchanting (Ability)', 'Enchanting-Ability', 'Supernatural'),
	makeAbility('Awareness', 'Awareness', 'General'),
	makeAbility('Chirurgy', 'Chirurgy', 'General'),
];

describe('Group / parameterized ability helpers', () => {
	it('detects all 8 official compendium group templates and ignores regular abilities', () => {
		expect(parseAbilityGroupTemplate('(Area) Lore')).toEqual({
			templateName: '(Area) Lore',
			prefix: '',
			placeholder: 'Area',
			suffix: ' Lore',
			useColonSeparator: false,
		});
		expect(parseAbilityGroupTemplate('(Living Language)')).toEqual({
			templateName: '(Living Language)',
			prefix: '',
			placeholder: 'Living Language',
			suffix: '',
			useColonSeparator: false,
		});
		expect(parseAbilityGroupTemplate('(Dead Language)')).toEqual({
			templateName: '(Dead Language)',
			prefix: '',
			placeholder: 'Dead Language',
			suffix: '',
			useColonSeparator: false,
		});
		expect(parseAbilityGroupTemplate('(Organization) Lore')).toEqual({
			templateName: '(Organization) Lore',
			prefix: '',
			placeholder: 'Organization',
			suffix: ' Lore',
			useColonSeparator: false,
		});
		expect(parseAbilityGroupTemplate('(Mystery Cult) Lore')).toEqual({
			templateName: '(Mystery Cult) Lore',
			prefix: '',
			placeholder: 'Mystery Cult',
			suffix: ' Lore',
			useColonSeparator: false,
		});
		expect(parseAbilityGroupTemplate('Craft (Type)')).toEqual({
			templateName: 'Craft (Type)',
			prefix: 'Craft ',
			placeholder: 'Type',
			suffix: '',
			useColonSeparator: true,
		});
		expect(parseAbilityGroupTemplate('Profession (Type)')).toEqual({
			templateName: 'Profession (Type)',
			prefix: 'Profession ',
			placeholder: 'Type',
			suffix: '',
			useColonSeparator: true,
		});
		expect(parseAbilityGroupTemplate('Enchanting (Ability)')).toEqual({
			templateName: 'Enchanting (Ability)',
			prefix: 'Enchanting ',
			placeholder: 'Ability',
			suffix: '',
			useColonSeparator: false,
		});

		expect(parseAbilityGroupTemplate('Awareness')).toBeNull();
		expect(parseAbilityGroupTemplate('Chirurgy')).toBeNull();
		expect(parseAbilityGroupTemplate('Theology: Christian')).toBeNull();
	});

	it('formats natural display names and colon-separated Type names cleanly', () => {
		expect(
			formatGroupAbilityName(parseAbilityGroupTemplate('(Area) Lore')!, 'Normandy'),
		).toBe('Normandy Lore');
		expect(
			formatGroupAbilityName(parseAbilityGroupTemplate('(Area) Lore')!, ''),
		).toBe('(Area) Lore');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('(Living Language)')!,
				'French',
			),
		).toBe('French');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('(Dead Language)')!,
				'Latin',
			),
		).toBe('Latin');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('(Organization) Lore')!,
				'Order of Hermes',
			),
		).toBe('Order of Hermes Lore');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('(Mystery Cult) Lore')!,
				'Criamon',
			),
		).toBe('Criamon Lore');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('Craft (Type)')!,
				'Blacksmith',
			),
		).toBe('Craft: Blacksmith');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('Profession (Type)')!,
				'Scribe',
			),
		).toBe('Profession: Scribe');
		expect(
			formatGroupAbilityName(
				parseAbilityGroupTemplate('Enchanting (Ability)')!,
				'Music',
			),
		).toBe('Enchanting Music');
	});

	it('formats aliased wikilinks preserving base note links and round-trips extraction including legacy formats', () => {
		const areaNote = COMPENDIUM_GROUP_ABILITIES[0]!;
		const areaTpl = parseAbilityGroupTemplate(areaNote.name)!;
		const areaRef = formatGroupAbilityRef(areaNote, areaTpl, 'Normandy');
		expect(areaRef).toBe('[[Area-Lore|Normandy Lore]]');
		expect(extractGroupAbilityValueFromRef(areaRef, areaTpl)).toBe('Normandy');
		expect(
			extractGroupAbilityValueFromRef('[[Area-Lore|(Area) Lore]]', areaTpl),
		).toBeUndefined();
		expect(
			extractGroupAbilityValueFromRef('[[Area-Lore|Area Lore: Stonehenge]]', areaTpl),
		).toBe('Stonehenge');

		// Preserves folder path when already present in fallbackRef
		expect(
			formatGroupAbilityRef(
				areaNote,
				areaTpl,
				'Provence',
				'[[abilities/Area-Lore|(Area) Lore]]',
			),
		).toBe('[[abilities/Area-Lore|Provence Lore]]');

		const craftNote = COMPENDIUM_GROUP_ABILITIES[5]!;
		const craftTpl = parseAbilityGroupTemplate(craftNote.name)!;
		expect(formatGroupAbilityRef(craftNote, craftTpl, 'Blacksmith')).toBe(
			'[[Craft-Type|Craft: Blacksmith]]',
		);
		expect(
			extractGroupAbilityValueFromRef('[[Craft-Type|Craft: Blacksmith]]', craftTpl),
		).toBe('Blacksmith');
		expect(
			extractGroupAbilityValueFromRef('[[Craft-Type|Craft (Woodcarving)]]', craftTpl),
		).toBe('Woodcarving');
		expect(
			extractGroupAbilityValueFromRef('[[Craft-Type|Craft (Type)]]', craftTpl),
		).toBeUndefined();

		const langNote = COMPENDIUM_GROUP_ABILITIES[1]!;
		const langTpl = parseAbilityGroupTemplate(langNote.name)!;
		expect(formatGroupAbilityRef(langNote, langTpl, 'French')).toBe(
			'[[Living-Language|French]]',
		);
		expect(
			extractGroupAbilityValueFromRef('[[Living-Language|French]]', langTpl),
		).toBe('French');
		expect(
			extractGroupAbilityValueFromRef(
				'[[Living-Language|Living Language: Occitan]]',
				langTpl,
			),
		).toBe('Occitan');
		expect(
			extractGroupAbilityValueFromRef(
				'[[Living-Language|(Living Language)]]',
				langTpl,
			),
		).toBeUndefined();
	});

	it('produces distinct instance keys for multiple specialized group abilities while keeping regular abilities unified', () => {
		const refs = createAbilityRefs(COMPENDIUM_GROUP_ABILITIES);

		const normandyKey = getAbilityInstanceKey(
			'[[Area-Lore|Normandy Lore]]',
			refs,
		);
		const stonehengeKey = getAbilityInstanceKey(
			'[[Area-Lore|Stonehenge Lore]]',
			refs,
		);
		const blankAreaKey = getAbilityInstanceKey(
			'[[Area-Lore|(Area) Lore]]',
			refs,
		);

		expect(normandyKey).toBe('abilities/area-lore.md::normandy');
		expect(stonehengeKey).toBe('abilities/area-lore.md::stonehenge');
		expect(blankAreaKey).toBe('abilities/area-lore.md::');
		expect(normandyKey).not.toBe(stonehengeKey);
		expect(normandyKey).not.toBe(blankAreaKey);

		// Non-group abilities still resolve purely by note path
		expect(getAbilityInstanceKey('[[Awareness]]', refs)).toBe(
			'abilities/awareness.md',
		);
		expect(getAbilityInstanceKey('[[Awareness|Awareness]]', refs)).toBe(
			'abilities/awareness.md',
		);
	});

	it('resolves known specialized names (Latin, Order of Hermes Lore) and base group names with or without parens', () => {
		const refs = createAbilityRefs(COMPENDIUM_GROUP_ABILITIES);

		expect(findGroupAbilityNoteByBaseName('Living Language', refs)?.basename).toBe(
			'Living-Language',
		);
		expect(findGroupAbilityNoteByBaseName('Area Lore', refs)?.basename).toBe(
			'Area-Lore',
		);

		expect(resolveKnownGroupedAbilityRef('Latin', refs)).toEqual({
			ref: '[[Dead-Language|Latin]]',
			detail: 'Latin',
		});
		expect(
			resolveKnownGroupedAbilityRef('Order of Hermes Lore', refs),
		).toEqual({
			ref: '[[Organization-Lore|Order of Hermes Lore]]',
			detail: 'Order of Hermes',
		});
		expect(resolveKnownGroupedAbilityRef('Area Lore: Normandy', refs)).toEqual({
			ref: '[[Area-Lore|Normandy Lore]]',
			detail: 'Normandy',
		});
	});
});
