import { describe, expect, it } from 'vitest';
import {
	filterAndRankSpells,
	formatSpellArtsBadge,
	formatSpellPickerSubtitle,
	normalizeFormFilter,
	normalizeTechniqueFilter,
} from '../../src/domain/character/spell-picker';
import type { SpellRef } from '../../src/vault/reference-types';

function makeSpell(overrides: Partial<SpellRef> & { name: string }): SpellRef {
	const basename = overrides.basename ?? overrides.name.replace(/\s+/g, '-');
	return {
		path: `spells/${basename}.md`,
		basename,
		aliases: [],
		tags: [],
		category: 'spell',
		technique: 'Creo',
		form: 'Ignem',
		arts: 'CrIg',
		level: 10,
		techniqueRequisites: [],
		formRequisites: [],
		range: 'Voice',
		duration: 'Momentary',
		target: 'Individual',
		ritual: false,
		baseLevel: null,
		rangeMagnitude: null,
		durationMagnitude: null,
		targetMagnitude: null,
		additionalMagnitudes: null,
		totalMagnitudes: null,
		guideline: null,
		...overrides,
	};
}

const SAMPLE_SPELLS: SpellRef[] = [
	makeSpell({
		name: 'Pilum of Fire',
		technique: 'Creo',
		form: 'Ignem',
		arts: 'CrIg',
		level: 20,
		range: 'Voice',
		duration: 'Momentary',
		target: 'Individual',
	}),
	makeSpell({
		name: 'Ball of Abysmal Flame',
		technique: 'Creo',
		form: 'Ignem',
		arts: 'CrIg',
		level: 35,
		range: 'Voice',
		duration: 'Momentary',
		target: 'Individual',
	}),
	makeSpell({
		name: 'Wizard’s Sidestep',
		basename: 'Wizards-Sidestep',
		technique: 'Rego',
		form: 'Imaginem',
		arts: 'ReIm',
		level: 10,
		range: 'Personal',
		duration: 'Sun',
		target: 'Individual',
	}),
	makeSpell({
		name: 'Chirurgeon’s Healing Touch',
		basename: 'Chirurgeons-Healing-Touch',
		technique: 'Creo',
		form: 'Corpus',
		arts: 'CrCo',
		level: 20,
		range: 'Touch',
		duration: 'Momentary',
		target: 'Individual',
		ritual: true,
	}),
	makeSpell({
		name: 'Ward Against Heat and Flames',
		technique: 'Rego',
		form: 'Ignem',
		arts: 'ReIg',
		level: 25,
		formRequisites: ['Auram'],
		range: 'Touch',
		duration: 'Sun',
		target: 'Individual',
	}),
];

describe('spell-picker filtering, ranking, and formatting', () => {
	it('normalizes canonical Technique and Form filter inputs case-insensitively', () => {
		expect(normalizeTechniqueFilter('creo')).toBe('Creo');
		expect(normalizeTechniqueFilter('  REGO ')).toBe('Rego');
		expect(normalizeTechniqueFilter('unknown')).toBe('');
		expect(normalizeFormFilter('ignem')).toBe('Ignem');
		expect(normalizeFormFilter('  Corpus ')).toBe('Corpus');
		expect(normalizeFormFilter('invalid')).toBe('');
	});

	it('returns all spells sorted alphabetically when no filters are active', () => {
		const res = filterAndRankSpells(SAMPLE_SPELLS, {
			query: '',
			technique: '',
			form: '',
		});
		expect(res.totalCount).toBe(5);
		expect(res.matchedCount).toBe(5);
		expect(res.options.map((o) => o.label)).toEqual([
			'Ball of Abysmal Flame',
			'Chirurgeon’s Healing Touch',
			'Pilum of Fire',
			'Ward Against Heat and Flames',
			'Wizard’s Sidestep',
		]);
		expect(res.options.every((o) => !o.isCustom)).toBe(true);
	});

	it('filters by Technique only, Form only, and combined Technique + Form', () => {
		const creoOnly = filterAndRankSpells(SAMPLE_SPELLS, {
			query: '',
			technique: 'Creo',
			form: '',
		});
		expect(creoOnly.matchedCount).toBe(3);
		expect(creoOnly.options.map((o) => o.label)).toEqual([
			'Ball of Abysmal Flame',
			'Chirurgeon’s Healing Touch',
			'Pilum of Fire',
		]);

		const ignemOnly = filterAndRankSpells(SAMPLE_SPELLS, {
			query: '',
			technique: '',
			form: 'Ignem',
		});
		expect(ignemOnly.matchedCount).toBe(3);
		expect(ignemOnly.options.map((o) => o.label)).toEqual([
			'Ball of Abysmal Flame',
			'Pilum of Fire',
			'Ward Against Heat and Flames',
		]);

		const creoIgnem = filterAndRankSpells(SAMPLE_SPELLS, {
			query: '',
			technique: 'creo',
			form: 'IGNEM',
		});
		expect(creoIgnem.matchedCount).toBe(2);
		expect(creoIgnem.options.map((o) => o.label)).toEqual([
			'Ball of Abysmal Flame',
			'Pilum of Fire',
		]);

		const noMatches = filterAndRankSpells(SAMPLE_SPELLS, {
			query: '',
			technique: 'Perdo',
			form: 'Terram',
		});
		expect(noMatches.matchedCount).toBe(0);
		expect(noMatches.options).toEqual([]);
	});

	it('combines text query with Technique/Form filters and appends custom fallback when no exact name matches', () => {
		const res = filterAndRankSpells(SAMPLE_SPELLS, {
			query: 'flame',
			technique: 'Creo',
			form: 'Ignem',
		});
		expect(res.matchedCount).toBe(1);
		expect(res.options).toHaveLength(2);
		expect(res.options[0]?.label).toBe('Ball of Abysmal Flame');
		expect(res.options[0]?.isCustom).toBe(false);
		expect(res.options[1]?.label).toBe('flame');
		expect(res.options[1]?.ref).toBe('[[flame]]');
		expect(res.options[1]?.isCustom).toBe(true);
		expect(res.options[1]?.subtitle).toBe('Add custom spell');
	});

	it('omits custom fallback when an exact case-insensitive spell name matches', () => {
		const res = filterAndRankSpells(SAMPLE_SPELLS, {
			query: 'pilum of fire',
			technique: 'Creo',
			form: 'Ignem',
		});
		expect(res.matchedCount).toBe(1);
		expect(res.options).toHaveLength(1);
		expect(res.options[0]?.isCustom).toBe(false);
	});

	it('supports an injected fuzzy scorer and orders by descending score', () => {
		const res = filterAndRankSpells(
			SAMPLE_SPELLS,
			{ query: 'fire', technique: '', form: 'Ignem' },
			() => (text: string) => {
				if (text.includes('Pilum')) {
					return { score: 10 };
				}
				if (text.includes('Ward')) {
					return { score: 20 };
				}
				return null;
			},
		);
		expect(res.matchedCount).toBe(2);
		expect(res.options.slice(0, 2).map((o) => o.label)).toEqual([
			'Ward Against Heat and Flames',
			'Pilum of Fire',
		]);
	});

	it('formats arts badges and subtitles with R/D/T and requisites', () => {
		const ward = SAMPLE_SPELLS[4]!;
		expect(formatSpellArtsBadge(ward)).toBe('ReIg 25');
		expect(formatSpellPickerSubtitle(ward)).toBe(
			'Touch / Sun / Individual · Req: Auram',
		);

		const noArtsCode = makeSpell({
			name: 'Custom',
			arts: '',
			technique: 'Muto',
			form: 'Animal',
			level: 15,
			range: '',
			duration: '',
			target: '',
		});
		expect(formatSpellArtsBadge(noArtsCode)).toBe('Muto Animal 15');
		expect(formatSpellPickerSubtitle(noArtsCode)).toBe('');
	});
});
