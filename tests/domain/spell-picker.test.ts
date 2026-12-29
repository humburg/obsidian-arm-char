import { describe, expect, it } from 'vitest';
import {
	buildKnownSpellIndex,
	evaluateGeneralSpellLevel,
	filterAndRankSpells,
	formatSpellArtsBadge,
	formatSpellMagnitudeBreakdown,
	formatSpellPickerSubtitle,
	getDefaultGeneralSpellInputLevel,
	getSpellOptionKnownStatus,
	getSpellTotalMagnitudes,
	isSpellSelectionDuplicate,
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
		isGeneral: false,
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

		const generalSpell = makeSpell({
			name: 'Aegis of the Hearth',
			technique: 'Rego',
			form: 'Vim',
			arts: 'ReVi',
			level: null,
			isGeneral: true,
			ritual: true,
		});
		expect(formatSpellArtsBadge(generalSpell)).toBe('ReVi Gen');
	});

	it('evaluates General spell levels including R/D/T magnitudes, non-blocking warnings, and >50 auto-ritual', () => {
		const deo = makeSpell({
			name: "Demon's Eternal Oblivion",
			technique: 'Perdo',
			form: 'Vim',
			arts: 'PeVi',
			level: null,
			isGeneral: true,
			ritual: false,
			range: 'Voice',
			duration: 'Momentary',
			target: 'Individual',
			rangeMagnitude: 2,
			durationMagnitude: 0,
			targetMagnitude: 0,
			additionalMagnitudes: 0,
			totalMagnitudes: 2,
		});

		expect(getSpellTotalMagnitudes(deo)).toBe(2);
		expect(formatSpellMagnitudeBreakdown(deo)).toBe('+2 Voice');
		expect(getDefaultGeneralSpellInputLevel(deo, true)).toBe(5);

		// Base 10 + 2 Voice -> Total level 20 (valid, no warnings)
		const base10 = evaluateGeneralSpellLevel(deo, '10', true);
		expect(base10).toMatchObject({
			valid: true,
			inputLevel: 10,
			appliedMagnitudes: 2,
			totalLevel: 20,
			isRitual: false,
			autoRitual: false,
			error: null,
			warnings: [],
		});

		// Base 4 + 2 Voice -> 4 -> 5 -> 10 (total level is 10, valid multiple of 5)
		const base4 = evaluateGeneralSpellLevel(deo, '4', true);
		expect(base4.totalLevel).toBe(10);
		expect(base4.warnings).toEqual([]);

		// Base 1 + 2 Voice -> Total level 3 (<= 5, valid, no warnings)
		const base1 = evaluateGeneralSpellLevel(deo, '1', true);
		expect(base1.totalLevel).toBe(3);
		expect(base1.warnings).toEqual([]);

		// Base 7 + 2 Voice -> Total level 17 (non-blocking multiple-of-5 warning, still valid!)
		const base7 = evaluateGeneralSpellLevel(deo, '7', true);
		expect(base7.valid).toBe(true);
		expect(base7.totalLevel).toBe(17);
		expect(base7.warnings).toHaveLength(1);
		expect(base7.warnings[0]).toContain('multiples of 5');

		// Base 45 + 2 Voice -> Total level 55 (> 50 => auto-tagged as Ritual even though base <= 50!)
		const base45 = evaluateGeneralSpellLevel(deo, '45', true);
		expect(base45.valid).toBe(true);
		expect(base45.totalLevel).toBe(55);
		expect(base45.isRitual).toBe(true);
		expect(base45.autoRitual).toBe(true);
		expect(base45.warnings).toHaveLength(1);
		expect(base45.warnings[0]).toContain('above 50');

		// Ritual spell with +3 magnitudes: Base 5 + 3 -> Total 20 (no <20 warning), Base 3 + 3 -> Total 10 (<20 warning)
		const ritualGeneral = makeSpell({
			name: 'Ritual General',
			technique: 'Rego',
			form: 'Vim',
			arts: 'ReVi',
			level: null,
			isGeneral: true,
			ritual: true,
			range: 'Touch',
			duration: 'Sun',
			target: 'Individual',
			rangeMagnitude: 1,
			durationMagnitude: 2,
			targetMagnitude: 0,
			totalMagnitudes: 3,
		});
		expect(getDefaultGeneralSpellInputLevel(ritualGeneral, true)).toBe(5);
		expect(evaluateGeneralSpellLevel(ritualGeneral, '5', true)).toMatchObject({
			valid: true,
			totalLevel: 20,
			isRitual: true,
			warnings: [],
		});
		const lowRitual = evaluateGeneralSpellLevel(ritualGeneral, '3', true);
		expect(lowRitual.valid).toBe(true);
		expect(lowRitual.totalLevel).toBe(10);
		expect(lowRitual.warnings).toHaveLength(1);
		expect(lowRitual.warnings[0]).toContain('at least level 20');

		// Direct total-level mode (R/D/T unchecked, e.g., Aegis of the Hearth at Level 20)
		const direct20 = evaluateGeneralSpellLevel(ritualGeneral, '20', false);
		expect(direct20).toMatchObject({
			valid: true,
			inputLevel: 20,
			appliedMagnitudes: 0,
			totalLevel: 20,
			isRitual: true,
			warnings: [],
		});

		// Invalid inputs block submission
		expect(evaluateGeneralSpellLevel(deo, '', true).valid).toBe(false);
		expect(evaluateGeneralSpellLevel(deo, '0', true).valid).toBe(false);
		expect(evaluateGeneralSpellLevel(deo, '12.5', true).valid).toBe(false);
	});

	it('flags General guideline spells that exceed an apprenticeship starting spell cap', () => {
		const deo = makeSpell({
			name: "Demon's Eternal Oblivion",
			technique: 'Perdo',
			form: 'Vim',
			arts: 'PeVi',
			level: null,
			isGeneral: true,
			ritual: false,
			range: 'Voice',
			duration: 'Momentary',
			target: 'Individual',
			rangeMagnitude: 2,
			durationMagnitude: 0,
			targetMagnitude: 0,
			additionalMagnitudes: 0,
			totalMagnitudes: 2,
		});

		const cap = {
			maxAllowedLevel: 18,
			formulaText: 'Pe 5 + Vi 5 + 2 Int + 3 MT + 3 = 18',
		};

		// Base 5 + 2 mag -> Total 15 <= 18 (within cap)
		const withinCap = evaluateGeneralSpellLevel(deo, '5', true, cap);
		expect(withinCap.valid).toBe(true);
		expect(withinCap.totalLevel).toBe(15);
		expect(withinCap.exceedsMaxLevel).toBe(false);
		expect(withinCap.warnings).toEqual([]);

		// Base 10 + 2 mag -> Total 20 > 18 (exceeds cap, non-blocking warning)
		const overCapWithRdt = evaluateGeneralSpellLevel(deo, '10', true, cap);
		expect(overCapWithRdt.valid).toBe(true);
		expect(overCapWithRdt.totalLevel).toBe(20);
		expect(overCapWithRdt.exceedsMaxLevel).toBe(true);
		expect(overCapWithRdt.warnings).toHaveLength(1);
		expect(overCapWithRdt.warnings[0]).toContain('Total level 20');
		expect(overCapWithRdt.warnings[0]).toContain('maximum of 18');

		// Same input (10) with R/D/T unchecked -> Total 10 <= 18 (clears warning)
		const underCapDirect = evaluateGeneralSpellLevel(deo, '10', false, cap);
		expect(underCapDirect.totalLevel).toBe(10);
		expect(underCapDirect.exceedsMaxLevel).toBe(false);
		expect(underCapDirect.warnings).toEqual([]);

		// Direct level 20 with R/D/T unchecked -> Total 20 > 18 (flags warning)
		const overCapDirect = evaluateGeneralSpellLevel(deo, '20', false, cap);
		expect(overCapDirect.totalLevel).toBe(20);
		expect(overCapDirect.exceedsMaxLevel).toBe(true);
		expect(overCapDirect.warnings[0]).toContain('maximum of 18');

		// Exactly at cap (18 direct) -> not over cap
		const atCap = evaluateGeneralSpellLevel(deo, '18', false, cap);
		expect(atCap.exceedsMaxLevel).toBe(false);
	});

	it('identifies already-selected fixed spells, custom spells, and General spells by level', () => {
		const deo = makeSpell({
			name: "Demon's Eternal Oblivion",
			basename: 'Demons-Eternal-Oblivion',
			technique: 'Perdo',
			form: 'Vim',
			arts: 'PeVi',
			level: null,
			isGeneral: true,
			range: 'Voice',
			duration: 'Momentary',
			target: 'Individual',
			rangeMagnitude: 2,
			totalMagnitudes: 2,
		});
		const allSpells = [...SAMPLE_SPELLS, deo];
		const lookup = {
			getSpell(ref: string) {
				const lower = ref.toLowerCase();
				return allSpells.find(
					(s) =>
						lower.includes(s.basename.toLowerCase()) ||
						lower.includes(s.name.toLowerCase()),
				);
			},
		};

		const knownSpells = [
			{
				ref: '[[Pilum-of-Fire|Pilum of Fire]]',
				displayName: 'Pilum of Fire',
				isGeneral: false,
				level: 20,
			},
			{
				ref: '[[Demons-Eternal-Oblivion]]',
				displayName: "Demon's Eternal Oblivion",
				isGeneral: true,
				level: 20,
			},
			{
				ref: '[[Demons-Eternal-Oblivion]]',
				displayName: "Demon's Eternal Oblivion",
				isGeneral: true,
				level: 10,
			},
			{
				ref: '[[My Custom Spell]]',
				displayName: 'My Custom Spell',
				isGeneral: false,
				level: null,
			},
		];

		const index = buildKnownSpellIndex(knownSpells, lookup);
		const res = filterAndRankSpells(allSpells, {
			query: '',
			technique: '',
			form: '',
		});
		const pilumOpt = res.options.find((o) => o.label === 'Pilum of Fire')!;
		const ballOpt = res.options.find(
			(o) => o.label === 'Ball of Abysmal Flame',
		)!;
		const deoOpt = res.options.find(
			(o) => o.label === "Demon's Eternal Oblivion",
		)!;

		// Fixed spell already known -> marked selected & duplicate
		expect(getSpellOptionKnownStatus(pilumOpt, index)).toEqual({
			isSelected: true,
			knownGeneralLevels: [],
		});
		expect(
			isSpellSelectionDuplicate(knownSpells, { option: pilumOpt }, lookup),
		).toBe(true);

		// Fixed spell not known -> selectable
		expect(getSpellOptionKnownStatus(ballOpt, index)).toEqual({
			isSelected: false,
			knownGeneralLevels: [],
		});
		expect(
			isSpellSelectionDuplicate(knownSpells, { option: ballOpt }, lookup),
		).toBe(false);

		// Custom spell already known -> marked selected
		const customRes = filterAndRankSpells(allSpells, {
			query: 'my custom spell',
			technique: '',
			form: '',
		});
		const customOpt = customRes.options.find((o) => o.isCustom)!;
		expect(getSpellOptionKnownStatus(customOpt, index).isSelected).toBe(true);
		expect(
			isSpellSelectionDuplicate(knownSpells, { option: customOpt }, lookup),
		).toBe(true);

		// General spell -> still selectable in list, reports sorted known levels [10, 20]
		const deoStatus = getSpellOptionKnownStatus(deoOpt, index);
		expect(deoStatus).toEqual({
			isSelected: false,
			knownGeneralLevels: [10, 20],
		});

		// General spell level evaluation blocks already-known total level (Base 10 + 2 Voice = 20)
		const dupLevel = evaluateGeneralSpellLevel(
			deo,
			'10',
			true,
			null,
			deoStatus.knownGeneralLevels,
		);
		expect(dupLevel.valid).toBe(false);
		expect(dupLevel.alreadySelectedAtLevel).toBe(true);
		expect(dupLevel.error).toContain('Already selected at level 20');
		expect(
			isSpellSelectionDuplicate(
				knownSpells,
				{ option: deoOpt, level: 20 },
				lookup,
			),
		).toBe(true);

		// Different total level (Base 15 + 2 Voice = 25) is allowed
		const newLevel = evaluateGeneralSpellLevel(
			deo,
			'15',
			true,
			null,
			deoStatus.knownGeneralLevels,
		);
		expect(newLevel.valid).toBe(true);
		expect(newLevel.alreadySelectedAtLevel).toBe(false);
		expect(newLevel.error).toBeNull();
		expect(
			isSpellSelectionDuplicate(
				knownSpells,
				{ option: deoOpt, level: 25 },
				lookup,
			),
		).toBe(false);
	});
});
