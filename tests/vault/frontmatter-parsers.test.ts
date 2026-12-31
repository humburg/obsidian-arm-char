import { describe, expect, it } from 'vitest';
import {
	descriptionDisallowsGrogs,
	getVirtueFlawAbilityAccessChoices,
	parseReferenceFrontmatter,
} from '../../src/vault/frontmatter-parsers';
import {
	formatWikilink,
	lookupKeysForRef,
	parseWikilink,
	wikilinkDisplayLabel,
} from '../../src/vault/wikilink';

describe('obsidian-ars-magica frontmatter parsers', () => {
	it('parses Ability frontmatter (Chirurgy fixture)', () => {
		const result = parseReferenceFrontmatter(
			{ path: 'abilities/Chirurgy.md', basename: 'Chirurgy' },
			{
				name: 'Chirurgy',
				category: 'Ability',
				type: 'General',
				specialties: ['cauterization', 'diagnosis', 'binding wounds'],
				untrained: false,
				aliases: ['Chirurgy', 'Chirurgy (kie-RUHR-gee)'],
				tags: ['ability', 'general'],
			},
		);

		expect(result?.category).toBe('ability');
		if (result?.category === 'ability') {
			expect(result.name).toBe('Chirurgy');
			expect(result.abilityType).toBe('General');
			expect(result.specialties).toEqual([
				'cauterization',
				'diagnosis',
				'binding wounds',
			]);
			expect(result.untrained).toBe(false);
		}
	});

	it('parses Flaw frontmatter (Blatant Gift fixture)', () => {
		const result = parseReferenceFrontmatter(
			{ path: 'flaws/Blatant-Gift.md', basename: 'Blatant-Gift' },
			{
				name: 'Blatant Gift',
				category: 'Flaw',
				cost: 'Major',
				type: ['Hermetic'],
				properties: [],
			},
		);

		expect(result?.category).toBe('flaw');
		if (result?.category === 'flaw') {
			expect(result.cost).toBe('Major');
			expect(result.types).toEqual(['Hermetic']);
			expect(result.targetType).toBeUndefined();
		}
	});

	it('distinguishes simultaneous multi-types from exclusive type choices and multi-cost choices', () => {
		// Compendium simultaneous array (e.g. Suppressed Gift)
		const suppressedGift = parseReferenceFrontmatter(
			{ path: 'flaws/Suppressed-Gift.md', basename: 'Suppressed-Gift' },
			{
				name: 'Suppressed Gift',
				category: 'Flaw',
				cost: 'Major',
				type: ['Hermetic', 'Story'],
			},
		);
		expect(suppressedGift?.category).toBe('flaw');
		if (suppressedGift?.category === 'flaw') {
			expect(suppressedGift.fixedTypes).toEqual(['Hermetic', 'Story']);
			expect(suppressedGift.typeChoices).toEqual([]);
			expect(suppressedGift.types).toEqual(['Hermetic', 'Story']);
		}

		// Compendium "and" compound (e.g. Primogeniture Lineage)
		const primogeniture = parseReferenceFrontmatter(
			{
				path: 'flaws/Primogeniture-Lineage.md',
				basename: 'Primogeniture-Lineage',
			},
			{
				name: 'Primogeniture Lineage',
				category: 'Flaw',
				cost: 'Minor',
				type: ['Story and Hermetic'],
			},
		);
		expect(primogeniture?.category).toBe('flaw');
		if (primogeniture?.category === 'flaw') {
			expect(primogeniture.fixedTypes).toEqual(['Story', 'Hermetic']);
			expect(primogeniture.typeChoices).toEqual([]);
			expect(primogeniture.types).toEqual(['Story', 'Hermetic']);
		}

		// Compendium "or" choice (e.g. Curse of Slander) + Minor or Major cost
		const curseChoice = parseReferenceFrontmatter(
			{ path: 'flaws/Curse-of-Slander.md', basename: 'Curse-of-Slander' },
			{
				name: 'Curse of Slander',
				category: 'Flaw',
				cost: 'Minor or Major',
				type: ['General or Supernatural'],
			},
		);
		expect(curseChoice?.category).toBe('flaw');
		if (curseChoice?.category === 'flaw') {
			expect(curseChoice.costs).toEqual(['Minor', 'Major']);
			expect(curseChoice.fixedTypes).toEqual([]);
			expect(curseChoice.typeChoices).toEqual(['General', 'Supernatural']);
			expect(curseChoice.types).toEqual(['General', 'Supernatural']);
		}

		// Compendium v1.3.0 selection & incompatibility metadata
		const puissantArt = parseReferenceFrontmatter(
			{ path: 'virtues/Puissant-Art.md', basename: 'Puissant-Art' },
			{
				name: 'Puissant Art',
				category: 'Virtue',
				cost: 'Minor',
				type: ['Hermetic'],
				selection: 'Twice',
				selection_note: 'different Arts',
				exclusivity_group: null,
				incompatible_with: [],
				incompatibility_note: null,
			},
		);
		expect(puissantArt?.category).toBe('virtue');
		if (puissantArt?.category === 'virtue') {
			expect(puissantArt.selection).toBe('twice');
			expect(puissantArt.selectionNote).toBe('different Arts');
			expect(puissantArt.exclusivityGroup).toBeUndefined();
			expect(puissantArt.incompatibleWith).toBeUndefined();
		}

		const giantBlood = parseReferenceFrontmatter(
			{ path: 'virtues/Giant-Blood.md', basename: 'Giant-Blood' },
			{
				name: 'Giant Blood',
				category: 'Virtue',
				cost: 'Major',
				type: ['General'],
				selection: 'Once',
				exclusivity_group: 'Size',
				incompatible_with: ['[[Dwarf]]', '[[Small-Frame|Small Frame]]'],
				incompatibility_note: 'Cannot combine with other Size traits',
			},
		);
		expect(giantBlood?.category).toBe('virtue');
		if (giantBlood?.category === 'virtue') {
			expect(giantBlood.selection).toBe('once');
			expect(giantBlood.exclusivityGroup).toBe('Size');
			expect(giantBlood.incompatibleWith).toEqual([
				'[[Dwarf]]',
				'[[Small-Frame|Small Frame]]',
			]);
			expect(giantBlood.incompatibilityNote).toBe(
				'Cannot combine with other Size traits',
			);
		}
	});

	it('parses optional targetType metadata from Virtue and Flaw frontmatter', () => {
		const byField = parseReferenceFrontmatter(
			{ path: 'virtues/Custom-Art-Gift.md', basename: 'Custom-Art-Gift' },
			{
				name: 'Custom Art Gift',
				category: 'Virtue',
				cost: 'Minor',
				type: ['Hermetic'],
				target_type: 'Art',
			},
		);
		expect(byField?.category).toBe('virtue');
		if (byField?.category === 'virtue') {
			expect(byField.targetType).toBe('art');
		}

		const byChoiceType = parseReferenceFrontmatter(
			{ path: 'virtues/Focused-Talent.md', basename: 'Focused-Talent' },
			{
				name: 'Focused Talent',
				category: 'Virtue',
				cost: 'Minor',
				type: ['General'],
				choice_type: 'ability',
			},
		);
		expect(byChoiceType?.category).toBe('virtue');
		if (byChoiceType?.category === 'virtue') {
			expect(byChoiceType.targetType).toBe('ability');
		}

		const byPropertyColon = parseReferenceFrontmatter(
			{ path: 'flaws/Weak-Form.md', basename: 'Weak-Form' },
			{
				name: 'Weak Form',
				category: 'Flaw',
				cost: 'Minor',
				type: ['Hermetic'],
				properties: ['Multiple', 'target:form'],
			},
		);
		expect(byPropertyColon?.category).toBe('flaw');
		if (byPropertyColon?.category === 'flaw') {
			expect(byPropertyColon.targetType).toBe('form');
		}

		const byPropertyPhrase = parseReferenceFrontmatter(
			{
				path: 'virtues/Blessed-Trait.md',
				basename: 'Blessed-Trait',
			},
			{
				name: 'Blessed Trait',
				category: 'Virtue',
				cost: 'Minor',
				type: ['General'],
				properties: ['Choose a characteristic'],
			},
		);
		expect(byPropertyPhrase?.category).toBe('virtue');
		if (byPropertyPhrase?.category === 'virtue') {
			expect(byPropertyPhrase.targetType).toBe('characteristic');
		}
	});

	it('parses Spell frontmatter (Ball of Abysmal Flame fixture)', () => {
		const result = parseReferenceFrontmatter(
			{
				path: 'spells/Ball-of-Abysmal-Flame.md',
				basename: 'Ball-of-Abysmal-Flame',
			},
			{
				name: 'Ball of Abysmal Flame',
				category: 'Spell',
				technique: 'Creo',
				form: 'Ignem',
				arts: 'CrIg',
				level: 35,
				technique_requisites: [],
				form_requisites: [],
				range: 'Voice',
				duration: 'Momentary',
				target: 'Individual',
				ritual: false,
				base_level: 25,
				range_magnitude: 2,
				duration_magnitude: 0,
				target_magnitude: 0,
				additional_magnitudes: 0,
				total_magnitudes: 2,
				guideline: '[[Creo-Ignem-Guidelines#Level 25]]',
			},
		);

		expect(result?.category).toBe('spell');
		if (result?.category === 'spell') {
			expect(result.level).toBe(35);
			expect(result.isGeneral).toBe(false);
			expect(result.ritual).toBe(false);
			expect(result.technique).toBe('Creo');
			expect(result.form).toBe('Ignem');
			expect(result.guideline).toBe('[[Creo-Ignem-Guidelines#Level 25]]');
		}
	});

	it('parses General spells and tags spells above level 50 as rituals', () => {
		const aegis = parseReferenceFrontmatter(
			{
				path: 'spells/Aegis-of-the-Hearth.md',
				basename: 'Aegis-of-the-Hearth',
			},
			{
				name: 'Aegis of the Hearth',
				category: 'Spell',
				technique: 'Rego',
				form: 'Vim',
				arts: 'ReVi',
				level: 'General',
				range: 'Touch',
				duration: 'Year',
				target: 'Boundary',
				ritual: true,
				base_level: 'General',
				range_magnitude: 1,
				duration_magnitude: 4,
				target_magnitude: 4,
				additional_magnitudes: 0,
				total_magnitudes: 9,
			},
		);

		expect(aegis?.category).toBe('spell');
		if (aegis?.category === 'spell') {
			expect(aegis.level).toBeNull();
			expect(aegis.isGeneral).toBe(true);
			expect(aegis.ritual).toBe(true);
			expect(aegis.totalMagnitudes).toBe(9);
		}

		const genShorthand = parseReferenceFrontmatter(
			{
				path: 'spells/Demons-Eternal-Oblivion.md',
				basename: 'Demons-Eternal-Oblivion',
			},
			{
				name: "Demon's Eternal Oblivion",
				category: 'Spell',
				technique: 'Perdo',
				form: 'Vim',
				arts: 'PeVi',
				level: 'Gen',
				range: 'Voice',
				duration: 'Momentary',
				target: 'Individual',
				ritual: false,
				range_magnitude: 2,
				total_magnitudes: 2,
			},
		);

		expect(genShorthand?.category).toBe('spell');
		if (genShorthand?.category === 'spell') {
			expect(genShorthand.level).toBeNull();
			expect(genShorthand.isGeneral).toBe(true);
			expect(genShorthand.ritual).toBe(false);
		}

		const highLevel = parseReferenceFrontmatter(
			{
				path: 'spells/Grand-Spell.md',
				basename: 'Grand-Spell',
			},
			{
				name: 'Grand Spell',
				category: 'Spell',
				technique: 'Creo',
				form: 'Ignem',
				arts: 'CrIg',
				level: 55,
				ritual: false,
			},
		);

		expect(highLevel?.category).toBe('spell');
		if (highLevel?.category === 'spell') {
			expect(highLevel.level).toBe(55);
			expect(highLevel.isGeneral).toBe(false);
			expect(highLevel.ritual).toBe(true);
		}
	});

	it('parses Armor and Weapon frontmatter fixtures accurately', () => {
		const armor = parseReferenceFrontmatter(
			{ path: 'equipment/armor/Chain-Mail.md', basename: 'Chain-Mail' },
			{
				name: 'Chain Mail',
				category: 'Armor',
				partial_prot: 6,
				partial_load: 4,
				full_prot: 9,
				full_load: 6,
				cost: 'Expensive',
			},
		);
		expect(armor?.category).toBe('armor');
		if (armor?.category === 'armor') {
			expect(armor.partialProt).toBe(6);
			expect(armor.fullLoad).toBe(6);
		}

		const bow = parseReferenceFrontmatter(
			{
				path: 'equipment/missile-weapons/Short-Bow.md',
				basename: 'Short-Bow',
			},
			{
				name: 'Short Bow',
				category: 'Missile Weapon',
				ability: 'Bows',
				init: -1,
				atk: 3,
				dfn: 0,
				dam: 6,
				range: 15,
				strength: -1,
				load: 2,
				cost: 'Standard',
				two_handed: true,
				footnote: 'Requires two free hands to load and fire.',
			},
		);
		expect(bow?.category).toBe('missile-weapon');
		if (bow?.category === 'missile-weapon') {
			expect(bow.weaponKind).toBe('missile');
			expect(bow.ability).toBe('Bows');
			expect(bow.strength).toBe(-1);
			expect(bow.range).toBe(15);
			expect(bow.twoHanded).toBe(true);
		}

		const teeth = parseReferenceFrontmatter(
			{ path: 'equipment/natural-weapons/Teeth.md', basename: 'Teeth' },
			{
				name: 'Teeth',
				category: 'Natural Weapon',
				ability: '[[Brawl]]',
				init: 0,
				atk: 3,
				dfn: 1,
				dam: 1,
			},
		);
		expect(teeth?.category).toBe('natural-weapon');
		if (teeth?.category === 'natural-weapon') {
			expect(teeth.ability).toBe('Brawl');
			expect(teeth.strength).toBeNull();
			expect(teeth.load).toBeNull();
		}
	});

	it('detects grog-disallowed traits from markdown descriptions and optional frontmatter', () => {
		expect(
			descriptionDisallowsGrogs(
				'---\nname: "Temporal Influence"\n---\n# Temporal Influence\n\nGrogs may not take this Virtue.',
			),
		).toBe(true);
		expect(
			descriptionDisallowsGrogs('You lead outlaws. Grogs may not take this Flaw.'),
		).toBe(true);
		expect(
			descriptionDisallowsGrogs('Magi and Grogs may not take this Virtue.'),
		).toBe(true);
		expect(
			descriptionDisallowsGrogs('This trait cannot be taken by grogs.'),
		).toBe(true);
		expect(
			descriptionDisallowsGrogs('Not available to grogs in standard sagas.'),
		).toBe(true);

		// Positive / incidental grog mentions must not trigger false positives
		expect(
			descriptionDisallowsGrogs('You may be a grog, or a specialist, or a manager.'),
		).toBe(false);
		expect(
			descriptionDisallowsGrogs('This Virtue may be taken by any grog or covenfolk.'),
		).toBe(false);
		expect(
			descriptionDisallowsGrogs('This Flaw may only be taken by grogs.'),
		).toBe(false);
		expect(
			descriptionDisallowsGrogs('Grogs may take the Minor version.'),
		).toBe(false);

		const byBool = parseReferenceFrontmatter(
			{ path: 'virtues/Custom-Lord.md', basename: 'Custom-Lord' },
			{
				name: 'Custom Lord',
				category: 'Virtue',
				cost: 'Minor',
				type: ['Social Status'],
				grogs_allowed: false,
			},
		);
		expect(byBool?.category === 'virtue' && byBool.grogDisallowed).toBe(true);

		const byAllowed = parseReferenceFrontmatter(
			{ path: 'flaws/Custom-Oath.md', basename: 'Custom-Oath' },
			{
				name: 'Custom Oath',
				category: 'Flaw',
				cost: 'Minor',
				type: ['General'],
				allowed_character_types: ['Magus', 'Companion'],
			},
		);
		expect(byAllowed?.category === 'flaw' && byAllowed.grogDisallowed).toBe(
			true,
		);

		const byProperty = parseReferenceFrontmatter(
			{ path: 'virtues/Custom-Rank.md', basename: 'Custom-Rank' },
			{
				name: 'Custom Rank',
				category: 'Virtue',
				cost: 'Minor',
				type: ['General'],
				properties: ['Not for Grogs'],
			},
		);
		expect(byProperty?.category === 'virtue' && byProperty.grogDisallowed).toBe(
			true,
		);
	});

	it('parses Virtue and Flaw ability-access frontmatter metadata (types, specific abilities, notes)', () => {
		const educated = parseReferenceFrontmatter(
			{ path: 'virtues/Educated.md', basename: 'Educated' },
			{
				name: 'Educated',
				category: 'Virtue',
				cost: 'Minor',
				type: ['General'],
				unlocks_ability_types: ['Academic'],
				unlocks_abilities: [],
				unlocks_ability_types_note: null,
			},
		);
		expect(educated?.category).toBe('virtue');
		if (educated?.category === 'virtue') {
			expect(educated.unlocksAbilityTypes).toEqual(['Academic']);
			expect(educated.unlocksAbilities).toBeUndefined();
			expect(educated.unlocksAbilityTypesNote).toBeUndefined();
			expect(getVirtueFlawAbilityAccessChoices(educated)).toEqual([]);
		}

		const custos = parseReferenceFrontmatter(
			{ path: 'virtues/Custos.md', basename: 'Custos' },
			{
				name: 'Custos',
				category: 'Virtue',
				cost: 'Free',
				type: ['Social Status'],
				unlocks_ability_types: ['Martial', 'Academic', 'Arcane'],
				unlocks_abilities: [],
				unlocks_ability_types_note: 'Choose one',
			},
		);
		expect(custos?.category).toBe('virtue');
		if (custos?.category === 'virtue') {
			// Canonical ordering Academic, Arcane, Martial
			expect(custos.unlocksAbilityTypes).toEqual([
				'Academic',
				'Arcane',
				'Martial',
			]);
			expect(custos.unlocksAbilityTypesNote).toBe('Choose one');
			expect(getVirtueFlawAbilityAccessChoices(custos)).toEqual([
				'Academic',
				'Arcane',
				'Martial',
			]);
		}

		const secondSight = parseReferenceFrontmatter(
			{ path: 'virtues/Second-Sight.md', basename: 'Second-Sight' },
			{
				name: 'Second Sight',
				category: 'Virtue',
				cost: 'Minor',
				type: ['Supernatural'],
				unlocks_ability_types: ['Supernatural'],
				unlocks_abilities: ['[[abilities/Second-Sight|Second Sight]]'],
				unlocks_ability_types_note: null,
			},
		);
		expect(secondSight?.category).toBe('virtue');
		if (secondSight?.category === 'virtue') {
			expect(secondSight.unlocksAbilityTypes).toEqual(['Supernatural']);
			expect(secondSight.unlocksAbilities).toEqual([
				'[[abilities/Second-Sight|Second Sight]]',
			]);
			expect(getVirtueFlawAbilityAccessChoices(secondSight)).toEqual([]);
		}

		const outlawLeader = parseReferenceFrontmatter(
			{ path: 'flaws/Outlaw-Leader.md', basename: 'Outlaw-Leader' },
			{
				name: 'Outlaw Leader',
				category: 'Flaw',
				cost: 'Minor',
				type: ['Social Status'],
				unlocks_ability_types: ['Martial'],
				unlocks_abilities: [],
				unlocks_ability_types_note: null,
			},
		);
		expect(outlawLeader?.category).toBe('flaw');
		if (outlawLeader?.category === 'flaw') {
			expect(outlawLeader.unlocksAbilityTypes).toEqual(['Martial']);
			expect(outlawLeader.unlocksAbilities).toBeUndefined();
		}

		const magicalBlood = parseReferenceFrontmatter(
			{ path: 'virtues/Magical-Blood.md', basename: 'Magical-Blood' },
			{
				name: 'Magical Blood',
				category: 'Virtue',
				cost: 'Major',
				type: ['Supernatural'],
				unlocks_ability_types: ['Supernatural'],
				unlocks_abilities: [],
				unlocks_ability_types_note:
					'Magic Spirit bloodline only; one Minor Supernatural Ability',
			},
		);
		expect(magicalBlood?.category).toBe('virtue');
		if (magicalBlood?.category === 'virtue') {
			expect(magicalBlood.unlocksAbilityTypes).toEqual(['Supernatural']);
			expect(magicalBlood.unlocksAbilities).toBeUndefined();
			expect(magicalBlood.unlocksAbilityTypesNote).toBe(
				'Magic Spirit bloodline only; one Minor Supernatural Ability',
			);
			expect(getVirtueFlawAbilityAccessChoices(magicalBlood)).toEqual([]);
		}

		// Explicit empty unlocks_ability_types is preserved as [] (distinguished from legacy undefined)
		const privileged = parseReferenceFrontmatter(
			{
				path: 'virtues/Privileged-Upbringing.md',
				basename: 'Privileged-Upbringing',
			},
			{
				name: 'Privileged Upbringing',
				category: 'Virtue',
				cost: 'Minor',
				type: ['General'],
				unlocks_ability_types: [],
				unlocks_abilities: [],
				unlocks_ability_types_note: null,
			},
		);
		expect(privileged?.category).toBe('virtue');
		if (privileged?.category === 'virtue') {
			expect(privileged.unlocksAbilityTypes).toEqual([]);
			expect(privileged.unlocksAbilities).toBeUndefined();
		}

		const legacy = parseReferenceFrontmatter(
			{ path: 'virtues/Legacy-Trait.md', basename: 'Legacy-Trait' },
			{
				name: 'Legacy Trait',
				category: 'Virtue',
				cost: 'Minor',
				type: ['General'],
			},
		);
		expect(legacy?.category).toBe('virtue');
		if (legacy?.category === 'virtue') {
			expect(legacy.unlocksAbilityTypes).toBeUndefined();
		}
	});
});

describe('wikilink helpers', () => {
	it('parses target, subpath, and alias', () => {
		expect(
			parseWikilink('[[Creo-Ignem-Guidelines#Level 25|Creo Ignem Base 25]]'),
		).toEqual({
			raw: '[[Creo-Ignem-Guidelines#Level 25|Creo Ignem Base 25]]',
			target: 'Creo-Ignem-Guidelines',
			subpath: 'Level 25',
			alias: 'Creo Ignem Base 25',
		});
	});

	it('formats wikilinks and derives display labels and lookup keys', () => {
		expect(formatWikilink('Ball-of-Abysmal-Flame.md')).toBe(
			'[[Ball-of-Abysmal-Flame]]',
		);
		expect(wikilinkDisplayLabel('[[Ball-of-Abysmal-Flame]]')).toBe(
			'Ball of Abysmal Flame',
		);
		expect(lookupKeysForRef('[[spells/Ball-of-Abysmal-Flame]]')).toEqual([
			'spells/ball-of-abysmal-flame',
			'ball-of-abysmal-flame',
			'ball of abysmal flame',
		]);
	});
});
