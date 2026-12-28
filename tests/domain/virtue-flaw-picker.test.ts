import { describe, expect, it } from 'vitest';
import {
	extractVirtueFlawCosts,
	extractVirtueFlawTypes,
	filterAndRankVirtuesFlaws,
} from '../../src/domain/character/virtue-flaw-picker';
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
});
