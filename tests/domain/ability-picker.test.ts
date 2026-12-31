import { describe, expect, it } from 'vitest';
import {
	buildAbilitySearchText,
	extractAbilityTypes,
	filterAndRankAbilities,
	normalizeAbilityType,
} from '../../src/domain/character/ability-picker';
import type { AbilityRef } from '../../src/vault/reference-types';

function makeAbility(
	name: string,
	abilityType: string,
	specialties: string[] = [],
	untrained = false,
	aliases: string[] = [],
): AbilityRef {
	return {
		path: `abilities/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases,
		tags: [],
		category: 'ability',
		abilityType,
		specialties,
		untrained,
	};
}

const SAMPLE_ABILITIES: AbilityRef[] = [
	makeAbility('Parma Magica', 'Arcane', ['Ignem', 'Mentem', 'Corpus']),
	makeAbility('Awareness', 'General', ['alertness', 'searching'], true),
	makeAbility('Single Weapon', 'Martial', ['longsword', 'shield']),
	makeAbility('Latin', 'Academic', ['Hermetic usage', 'prose']),
	makeAbility('Second Sight', 'Supernatural', ['faeries', 'ghosts']),
	makeAbility('Chirurgy', 'General', ['cauterization', 'diagnosis'], false, [
		'Chirurgy (kie-RUHR-gee)',
	]),
	makeAbility('Magic Theory', 'Arcane', ['inventing spells', 'enchanting']),
	makeAbility('Faerie Magic', 'Mystery', ['glamours']),
];

describe('Ability picker filtering and ranking', () => {
	it('normalizes empty ability types to General', () => {
		expect(normalizeAbilityType('')).toBe('General');
		expect(normalizeAbilityType('  ')).toBe('General');
		expect(normalizeAbilityType(undefined)).toBe('General');
		expect(normalizeAbilityType(' Academic ')).toBe('Academic');
	});

	it('extracts ability types in canonical Ars Magica order followed by custom types', () => {
		expect(extractAbilityTypes(SAMPLE_ABILITIES)).toEqual([
			'General',
			'Academic',
			'Martial',
			'Arcane',
			'Supernatural',
			'Mystery',
		]);
	});

	it('falls back to standard ability types when no abilities are indexed', () => {
		expect(extractAbilityTypes([])).toEqual([
			'General',
			'Academic',
			'Martial',
			'Arcane',
			'Supernatural',
		]);
	});

	it('deduplicates ability types case-insensitively', () => {
		const dupes = [
			makeAbility('Brawl', 'General'),
			makeAbility('Athletics', 'general'),
			makeAbility('Bows', 'MARTIAL'),
		];
		expect(extractAbilityTypes(dupes)).toEqual(['General', 'MARTIAL']);
	});

	it('returns all abilities sorted alphabetically when no filters are active', () => {
		const res = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: '',
			type: '',
		});
		expect(res.matchedCount).toBe(SAMPLE_ABILITIES.length);
		expect(res.totalCount).toBe(SAMPLE_ABILITIES.length);
		expect(res.options.map((o) => o.label)).toEqual([
			'Awareness',
			'Chirurgy',
			'Faerie Magic',
			'Latin',
			'Magic Theory',
			'Parma Magica',
			'Second Sight',
			'Single Weapon',
		]);
	});

	it('filters by ability type case-insensitively', () => {
		const arcane = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: '',
			type: 'arcane',
		});
		expect(arcane.matchedCount).toBe(2);
		expect(arcane.totalCount).toBe(SAMPLE_ABILITIES.length);
		expect(arcane.options.map((o) => o.label)).toEqual([
			'Magic Theory',
			'Parma Magica',
		]);
	});

	it('matches search queries against ability names, aliases, specialties, and untrained status', () => {
		const bySpecialty = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: 'diagnosis',
			type: '',
		});
		expect(bySpecialty.matchedCount).toBe(1);
		expect(bySpecialty.options[0]?.label).toBe('Chirurgy');
		expect(bySpecialty.options[0]?.subtitle).toBe('cauterization, diagnosis');

		const byAlias = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: 'kie-ruhr-gee',
			type: 'General',
		});
		expect(byAlias.matchedCount).toBe(1);
		expect(byAlias.options[0]?.label).toBe('Chirurgy');

		const byUntrained = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: 'untrained',
			type: '',
		});
		expect(byUntrained.matchedCount).toBe(1);
		expect(byUntrained.options[0]?.label).toBe('Awareness');
		expect(byUntrained.options[0]?.untrained).toBe(true);
		expect(buildAbilitySearchText(SAMPLE_ABILITIES[1]!)).toContain('untrained');
	});

	it('combines type filter with custom fuzzy scorer and ranks higher scores first', () => {
		const scorerFactory = (query: string) => {
			const lower = query.toLowerCase();
			return (text: string) => {
				const idx = text.toLowerCase().indexOf(lower);
				if (idx === -1) return null;
				return { score: 100 - idx };
			};
		};

		const res = filterAndRankAbilities(
			SAMPLE_ABILITIES,
			{ query: 'mag', type: 'Arcane' },
			scorerFactory,
		);
		expect(res.matchedCount).toBe(2);
		expect(res.options.slice(0, 2).map((o) => o.label)).toEqual([
			'Magic Theory',
			'Parma Magica',
		]);
	});

	it('appends a custom entry option when query has no exact name match', () => {
		const res = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: 'Area Lore: Normandy',
			type: 'General',
		});
		expect(res.matchedCount).toBe(0);
		expect(res.options).toHaveLength(1);
		expect(res.options[0]).toMatchObject({
			ref: '[[Area Lore: Normandy]]',
			label: 'Area Lore: Normandy',
			subtitle: 'Add custom ability',
			isCustom: true,
		});
	});

	it('omits the custom entry option when an exact match exists', () => {
		const res = filterAndRankAbilities(SAMPLE_ABILITIES, {
			query: 'latin',
			type: 'Academic',
		});
		expect(res.matchedCount).toBe(1);
		expect(res.options).toHaveLength(1);
		expect(res.options[0]?.isCustom).toBe(false);
		expect(res.options[0]?.label).toBe('Latin');
	});

	it('matches parenthesized group abilities without typing parens and exposes groupTemplate', () => {
		const grouped = [
			...SAMPLE_ABILITIES,
			makeAbility('(Area) Lore', 'General', ['geography', 'history']),
			makeAbility('(Living Language)', 'General', ['poetry', 'slang']),
		];

		const areaRes = filterAndRankAbilities(grouped, {
			query: 'area lore',
			type: 'General',
		});
		expect(areaRes.matchedCount).toBe(1);
		expect(areaRes.options).toHaveLength(1);
		expect(areaRes.options[0]?.label).toBe('(Area) Lore');
		expect(areaRes.options[0]?.groupTemplate?.placeholder).toBe('Area');
		expect(areaRes.options[0]?.isCustom).toBe(false);

		const langRes = filterAndRankAbilities(grouped, {
			query: 'living language',
			type: '',
		});
		expect(langRes.matchedCount).toBe(1);
		expect(langRes.options[0]?.label).toBe('(Living Language)');
		expect(langRes.options[0]?.groupTemplate?.placeholder).toBe(
			'Living Language',
		);
	});
});
