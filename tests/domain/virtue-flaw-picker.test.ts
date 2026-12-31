import { describe, expect, it } from 'vitest';
import {
	extractVirtueFlawCosts,
	extractVirtueFlawTypes,
	filterAndRankVirtuesFlaws,
} from '../../src/domain/character/virtue-flaw-picker';
import {
	evaluateCandidateCharacterTypeWarnings,
	filterAllowedCostsForCharacterType,
	filterAllowedTypesForCharacterType,
} from '../../src/domain/character/virtue-flaw-restrictions';
import type { FlawRef, VirtueRef } from '../../src/vault/reference-types';

function makeVirtue(
	name: string,
	cost: string,
	types: string[],
	properties: string[] = [],
): VirtueRef {
	return {
		path: `virtues/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases: [],
		tags: [],
		category: 'virtue',
		cost,
		types,
		properties,
	};
}

function makeFlaw(
	name: string,
	cost: string,
	types: string[],
	properties: string[] = [],
): FlawRef {
	return {
		path: `flaws/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases: [],
		tags: [],
		category: 'flaw',
		cost,
		types,
		properties,
	};
}

const SAMPLE_VIRTUES: VirtueRef[] = [
	makeVirtue('Puissant Magic Theory', 'Minor', ['General']),
	makeVirtue('Skilled Parens', 'Minor', ['Hermetic']),
	makeVirtue('Flawless Magic', 'Major', ['Hermetic']),
	makeVirtue('Knight', 'Minor', ['Social Status']),
	makeVirtue('Hermetic Magus', 'Free', ['Social Status']),
	makeVirtue('Strong Faerie Blood', 'Major', ['Supernatural']),
	makeVirtue('Custom Mystery', 'Minor', ['Mystery']),
];

const SAMPLE_FLAWS: FlawRef[] = [
	makeFlaw('Driven', 'Major', ['Personality']),
	makeFlaw('Dark Secret', 'Major', ['Story']),
	makeFlaw('Deficient Technique', 'Major', ['Hermetic']),
	makeFlaw('Small Frame', 'Minor', ['General']),
	makeFlaw('Outlaw', 'Minor', ['Status']),
];

describe('Virtue & Flaw picker filtering and ranking', () => {
	it('extracts types in canonical order followed by custom types', () => {
		expect(extractVirtueFlawTypes(SAMPLE_VIRTUES)).toEqual([
			'General',
			'Social Status',
			'Hermetic',
			'Supernatural',
			'Mystery',
		]);
		expect(extractVirtueFlawTypes(SAMPLE_FLAWS)).toEqual([
			'General',
			'Status',
			'Hermetic',
			'Personality',
			'Story',
		]);
	});

	it('extracts Minor, Major, Free, and custom costs in canonical order', () => {
		expect(extractVirtueFlawCosts(SAMPLE_VIRTUES)).toEqual([
			'Minor',
			'Major',
			'Free',
		]);
		expect(extractVirtueFlawCosts(SAMPLE_FLAWS)).toEqual(['Minor', 'Major']);
	});

	it('filters by type, cost, and search query simultaneously', () => {
		const hermeticMajor = filterAndRankVirtuesFlaws(
			SAMPLE_VIRTUES,
			{ query: '', type: 'Hermetic', cost: 'Major' },
			'virtue',
		);
		expect(hermeticMajor.matchedCount).toBe(1);
		expect(hermeticMajor.totalCount).toBe(SAMPLE_VIRTUES.length);
		expect(hermeticMajor.options.map((o) => o.label)).toEqual([
			'Flawless Magic',
		]);

		const statusOnly = filterAndRankVirtuesFlaws(
			SAMPLE_VIRTUES,
			{ query: '', type: 'Social Status', cost: '' },
			'virtue',
		);
		expect(statusOnly.options.map((o) => o.label)).toEqual([
			'Hermetic Magus',
			'Knight',
		]);
	});

	it('appends a custom entry option when query has no exact match', () => {
		const res = filterAndRankVirtuesFlaws(
			SAMPLE_FLAWS,
			{ query: 'Homebrew Curse', type: 'Hermetic', cost: 'Major' },
			'flaw',
		);
		expect(res.matchedCount).toBe(0);
		expect(res.options).toHaveLength(1);
		expect(res.options[0]?.isCustom).toBe(true);
		expect(res.options[0]?.label).toBe('Homebrew Curse');
		expect(res.options[0]?.subtitle).toBe('Add custom flaw');
	});

	it('distinguishes simultaneous multi-types from choice types while matching either filter', () => {
		const multiItems: FlawRef[] = [
			makeFlaw('Suppressed Gift', 'Major', ['Hermetic', 'Story']),
			makeFlaw('Primogeniture Lineage', 'Minor', ['Story and Hermetic']),
			makeFlaw('Curse of Slander', 'Minor', ['General or Supernatural']),
		];

		expect(extractVirtueFlawTypes(multiItems)).toEqual([
			'General',
			'Hermetic',
			'Supernatural',
			'Story',
		]);

		const byHermetic = filterAndRankVirtuesFlaws(
			multiItems,
			{ query: '', type: 'Hermetic', cost: '' },
			'flaw',
		);
		expect(byHermetic.options.map((o) => o.label)).toEqual([
			'Primogeniture Lineage',
			'Suppressed Gift',
		]);
		// Simultaneous multi-types have fixedTypes and NO typeChoices
		expect(byHermetic.options[0]?.fixedTypes).toEqual(['Story', 'Hermetic']);
		expect(byHermetic.options[0]?.typeChoices).toEqual([]);
		expect(byHermetic.options[1]?.fixedTypes).toEqual(['Hermetic', 'Story']);
		expect(byHermetic.options[1]?.typeChoices).toEqual([]);

		// "or" type offers a player choice and matches either filter
		const bySupernatural = filterAndRankVirtuesFlaws(
			multiItems,
			{ query: '', type: 'Supernatural', cost: '' },
			'flaw',
		);
		expect(bySupernatural.options.map((o) => o.label)).toEqual([
			'Curse of Slander',
		]);
		expect(bySupernatural.options[0]?.fixedTypes).toEqual([]);
		expect(bySupernatural.options[0]?.typeChoices).toEqual([
			'General',
			'Supernatural',
		]);
	});

	it('splits multi-cost entries so Minor or Major matches either filter without combined cost options', () => {
		const multiCostFlaws: FlawRef[] = [
			makeFlaw('Compulsion', 'Minor or Major', ['Personality']),
			makeFlaw('Enemies', 'Minor / Major', ['Story']),
			makeFlaw('Small Frame', 'Minor', ['General']),
		];

		expect(extractVirtueFlawCosts(multiCostFlaws)).toEqual(['Minor', 'Major']);

		const minors = filterAndRankVirtuesFlaws(
			multiCostFlaws,
			{ query: '', type: '', cost: 'Minor' },
			'flaw',
		);
		expect(minors.options.map((o) => o.label)).toEqual([
			'Compulsion',
			'Enemies',
			'Small Frame',
		]);
		expect(minors.options[0]?.costs).toEqual(['Minor', 'Major']);

		const majors = filterAndRankVirtuesFlaws(
			multiCostFlaws,
			{ query: '', type: '', cost: 'Major' },
			'flaw',
		);
		expect(majors.options.map((o) => o.label)).toEqual([
			'Compulsion',
			'Enemies',
		]);
	});

	it('enforces Grog creation restrictions in picker while preserving Free Social Status and narrowing flexible choices', () => {
		const virtues: VirtueRef[] = [
			makeVirtue('The Gift', 'Free', ['Special']),
			makeVirtue('Gentle Gift', 'Major', ['Hermetic']),
			makeVirtue('Hermetic Magus', 'Free', ['Social Status']),
			makeVirtue('Covenfolk', 'Free', ['Social Status']),
			makeVirtue('Skilled Parens', 'Minor', ['Hermetic']),
			makeVirtue('Wealthy', 'Major', ['General']),
			makeVirtue('Warrior', 'Minor', ['General']),
			makeVirtue('Social Contacts', 'Minor or Major', ['General']),
		];
		const flaws: FlawRef[] = [
			makeFlaw('Blatant Gift', 'Major', ['Hermetic']),
			makeFlaw('Careless Sorcerer', 'Minor', ['Hermetic']),
			makeFlaw('Dark Secret', 'Minor', ['Story']),
			makeFlaw('Cursed Heirloom', 'Minor', ['General', 'Story']),
			makeFlaw('Dependent', 'Minor', ['Personality or Story']),
			makeFlaw('Compulsion', 'Minor or Major', ['Personality']),
			makeFlaw('Poor', 'Major', ['General']),
			makeFlaw('Small Frame', 'Minor', ['General']),
			makeFlaw('Peasant', 'Free', ['Social Status']),
		];

		// Virtue picker for Grog: hides The Gift, Gentle Gift, Hermetic Magus, Hermetic, Major-only
		expect(extractVirtueFlawCosts(virtues, 'Grog')).toEqual(['Minor', 'Free']);
		expect(extractVirtueFlawTypes(virtues, 'Grog', 'virtue')).toEqual([
			'General',
			'Social Status',
		]);
		const grogVirtues = filterAndRankVirtuesFlaws(
			virtues,
			{ query: '', type: '', cost: '' },
			'virtue',
			undefined,
			'Grog',
		);
		expect(grogVirtues.totalCount).toBe(3);
		expect(grogVirtues.options.map((o) => o.label)).toEqual([
			'Covenfolk',
			'Social Contacts',
			'Warrior',
		]);
		const socialContacts = grogVirtues.options.find(
			(o) => o.label === 'Social Contacts',
		);
		expect(socialContacts?.costs).toEqual(['Minor']);
		expect(socialContacts?.autoSelectedCost).toBe('Minor');

		// Flaw picker for Grog: hides Major-only, Hermetic, Story-fixed; narrows flexible traits
		expect(extractVirtueFlawCosts(flaws, 'Grog')).toEqual(['Minor', 'Free']);
		expect(extractVirtueFlawTypes(flaws, 'Grog', 'flaw')).toEqual([
			'General',
			'Social Status',
			'Personality',
		]);
		const grogFlaws = filterAndRankVirtuesFlaws(
			flaws,
			{ query: '', type: '', cost: '' },
			'flaw',
			undefined,
			'Grog',
		);
		expect(grogFlaws.totalCount).toBe(4);
		expect(grogFlaws.options.map((o) => o.label)).toEqual([
			'Compulsion',
			'Dependent',
			'Peasant',
			'Small Frame',
		]);
		const compulsion = grogFlaws.options.find((o) => o.label === 'Compulsion');
		expect(compulsion?.costs).toEqual(['Minor']);
		expect(compulsion?.autoSelectedCost).toBe('Minor');

		const dependent = grogFlaws.options.find((o) => o.label === 'Dependent');
		expect(dependent?.typeChoices).toEqual([]);
		expect(dependent?.types).toEqual(['Personality']);
		expect(dependent?.autoSelectedType).toBe('Personality');

		// Magus & Companion pickers remain unrestricted
		const companionFlaws = filterAndRankVirtuesFlaws(
			flaws,
			{ query: '', type: '', cost: '' },
			'flaw',
			undefined,
			'Companion',
		);
		expect(companionFlaws.totalCount).toBe(flaws.length);
	});

	it('produces non-blocking Grog candidate warnings for Edit mode without flagging flexible traits with a legal Grog option', () => {
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeVirtue('The Gift', 'Free', ['Special']),
				'Grog',
			),
		).toEqual(['Grogs may not have The Gift']);
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeVirtue('Hermetic Magus', 'Free', ['Social Status']),
				'Grog',
			),
		).toEqual(['Grogs may not take Hermetic Magus']);
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeVirtue('Wealthy', 'Major', ['General']),
				'Grog',
			),
		).toEqual(['Grogs may only take Minor Virtues and Flaws']);
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeFlaw('Dark Secret', 'Minor', ['Story']),
				'Grog',
			),
		).toEqual(['Grogs may not take Story Flaws']);
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeFlaw('Careless Sorcerer', 'Minor', ['Hermetic']),
				'Grog',
			),
		).toEqual(['Grogs may not take Hermetic Virtues or Flaws']);
		// Flexible traits with a legal Grog option do not warn in the list itself
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeFlaw('Compulsion', 'Minor or Major', ['Personality']),
				'Grog',
			),
		).toEqual([]);
		expect(
			evaluateCandidateCharacterTypeWarnings(
				makeFlaw('Dependent', 'Minor', ['Personality or Story']),
				'Grog',
			),
		).toEqual([]);
		// Inline choice filters keep currently selected invalid value so user can change it
		expect(
			filterAllowedCostsForCharacterType(['Minor', 'Major'], 'Minor', 'Grog'),
		).toEqual(['Minor']);
		expect(
			filterAllowedCostsForCharacterType(['Minor', 'Major'], 'Major', 'Grog'),
		).toEqual(['Minor', 'Major']);
		expect(
			filterAllowedTypesForCharacterType(
				['Personality', 'Story'],
				undefined,
				'flaw',
				'Grog',
			),
		).toEqual(['Personality']);
		expect(
			filterAllowedTypesForCharacterType(
				['Personality', 'Story'],
				'Story',
				'flaw',
				'Grog',
			),
		).toEqual(['Personality', 'Story']);
	});

	it('treats description-disallowed traits, Mythic Companion virtues, and Apprentice as unavailable to Grogs', () => {
		const virtues: VirtueRef[] = [
			makeVirtue('Temporal Influence', 'Minor', ['General']),
			makeVirtue('Apprentice', 'Free', ['Social Status']),
			makeVirtue('Devil Child', 'Free', ['Mythic Companion']),
			{
				...makeVirtue('Homebrew Baron', 'Minor', ['Social Status']),
				grogDisallowed: true,
			},
			makeVirtue('Warrior', 'Minor', ['General']),
		];
		const flaws: FlawRef[] = [
			makeFlaw('Outlaw Leader', 'Minor', ['Social Status']),
			{
				...makeFlaw('Homebrew Nemesis', 'Minor', ['General']),
				grogDisallowed: true,
			},
			makeFlaw('Small Frame', 'Minor', ['General']),
		];

		// Creation Mode hides all of them and removes Mythic Companion from Type options
		expect(extractVirtueFlawTypes(virtues, 'Grog', 'virtue')).toEqual([
			'General',
		]);
		const grogVirtues = filterAndRankVirtuesFlaws(
			virtues,
			{ query: '', type: '', cost: '' },
			'virtue',
			undefined,
			'Grog',
		);
		expect(grogVirtues.options.map((o) => o.label)).toEqual(['Warrior']);

		const grogFlaws = filterAndRankVirtuesFlaws(
			flaws,
			{ query: '', type: '', cost: '' },
			'flaw',
			undefined,
			'Grog',
		);
		expect(grogFlaws.options.map((o) => o.label)).toEqual(['Small Frame']);

		// Edit Mode flags each with a clear non-blocking warning
		expect(evaluateCandidateCharacterTypeWarnings(virtues[0]!, 'Grog')).toEqual([
			'Grogs may not take this Virtue',
		]);
		expect(evaluateCandidateCharacterTypeWarnings(virtues[1]!, 'Grog')).toEqual([
			'Grogs may not take this Virtue',
		]);
		expect(evaluateCandidateCharacterTypeWarnings(virtues[2]!, 'Grog')).toEqual([
			'Grogs may not take Mythic Companion Virtues',
		]);
		expect(evaluateCandidateCharacterTypeWarnings(virtues[3]!, 'Grog')).toEqual([
			'Grogs may not take this Virtue',
		]);
		expect(evaluateCandidateCharacterTypeWarnings(flaws[0]!, 'Grog')).toEqual([
			'Grogs may not take this Flaw',
		]);
		expect(evaluateCandidateCharacterTypeWarnings(flaws[1]!, 'Grog')).toEqual([
			'Grogs may not take this Flaw',
		]);
	});

	it('surfaces ability-access choices, summaries, and search matches for updated compendium traits', () => {
		const virtues: VirtueRef[] = [
			{
				...makeVirtue('Custos', 'Free', ['Social Status']),
				unlocksAbilityTypes: ['Academic', 'Arcane', 'Martial'],
				unlocksAbilityTypesNote: 'Choose one',
			},
			{
				...makeVirtue('Strong Faerie Blood', 'Major', ['Supernatural']),
				unlocksAbilityTypes: ['Supernatural'],
				unlocksAbilities: ['[[abilities/Second-Sight|Second Sight]]'],
			},
			{
				...makeVirtue('Town Magistrate', 'Minor', ['Social Status']),
				unlocksAbilityTypes: ['Academic'],
			},
		];

		const all = filterAndRankVirtuesFlaws(
			virtues,
			{ query: '', type: '', cost: '' },
			'virtue',
		);
		const custos = all.options.find((o) => o.label === 'Custos');
		expect(custos?.abilityAccessChoices).toEqual([
			'Academic',
			'Arcane',
			'Martial',
		]);
		expect(custos?.subtitle).toContain(
			'Unlocks Academic / Arcane / Martial (choose one)',
		);

		const sfb = all.options.find((o) => o.label === 'Strong Faerie Blood');
		expect(sfb?.abilityAccessChoices).toEqual([]);
		expect(sfb?.subtitle).toContain('Grants Second Sight 1');

		const magistrate = all.options.find((o) => o.label === 'Town Magistrate');
		expect(magistrate?.subtitle).toContain('Unlocks Academic');

		// Searching by unlocked ability name finds granting virtues
		const byAbility = filterAndRankVirtuesFlaws(
			virtues,
			{ query: 'Second Sight', type: '', cost: '' },
			'virtue',
		);
		expect(byAbility.options.map((o) => o.label)).toContain(
			'Strong Faerie Blood',
		);
	});
});
