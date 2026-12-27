import { describe, expect, it } from 'vitest';
import {
	SPONTANEOUS_DURATIONS,
	SPONTANEOUS_RANGES,
	addMagnitudes,
	computeSpontaneousDesign,
	getSpontaneousTargets,
	parseGuidelineEntries,
} from '../../src/domain/character/spontaneous';
import type { TeFoCastingStats } from '../../src/domain/character/tefo';

function makeStats(overrides?: Partial<TeFoCastingStats>): TeFoCastingStats {
	return {
		technique: 'Creo',
		form: 'Ignem',
		code: 'CrIg',
		techniqueScore: 10,
		formScore: 15,
		stamina: 2,
		auraModifier: 0,
		unhalvedTotal: 27,
		isDeficient: false,
		deficientArts: [],
		baseCastingTotal: 27,
		spontaneousNoFatigue: 5,
		spontaneousFatigueBase: 13,
		...overrides,
	};
}

describe('Ars Magica spontaneous spell design rules', () => {
	it('scales spell levels accurately across the Level 5 magnitude boundary', () => {
		expect(addMagnitudes(1, 0)).toBe(1);
		expect(addMagnitudes(1, 1)).toBe(2);
		expect(addMagnitudes(1, 4)).toBe(5);
		expect(addMagnitudes(1, 5)).toBe(10);
		expect(addMagnitudes(3, 2)).toBe(5);
		expect(addMagnitudes(3, 3)).toBe(10);
		expect(addMagnitudes(4, 2)).toBe(10);
		expect(addMagnitudes(5, 1)).toBe(10);
		expect(addMagnitudes(5, 4)).toBe(25);
		expect(addMagnitudes(25, 2)).toBe(35);

		// Negative magnitudes & clamping at Level 1
		expect(addMagnitudes(10, -1)).toBe(5);
		expect(addMagnitudes(10, -2)).toBe(4);
		expect(addMagnitudes(5, -1)).toBe(4);
		expect(addMagnitudes(3, -10)).toBe(1);
		expect(addMagnitudes(0, 0)).toBe(1);
	});

	it('exposes spontaneous-legal R/D/T options and restricts sensory targets to Intellego', () => {
		expect(SPONTANEOUS_DURATIONS.some((d) => d.name === 'Year')).toBe(false);

		const creoTargets = getSpontaneousTargets('Creo').map((t) => t.name);
		expect(creoTargets).not.toContain('Boundary');
		expect(creoTargets).not.toContain('Taste');
		expect(creoTargets).not.toContain('Vision');
		expect(creoTargets).toContain('Individual');
		expect(creoTargets).toContain('Structure');

		const intellegoTargets = getSpontaneousTargets('Intellego').map(
			(t) => t.name,
		);
		expect(intellegoTargets).not.toContain('Boundary');
		expect(intellegoTargets).toEqual(
			expect.arrayContaining(['Taste', 'Touch', 'Smell', 'Hearing', 'Vision']),
		);
	});

	it('parses compendium guideline notes, strips block IDs and wikilinks, and ignores Known Spells base blocks', () => {
		const markdown = [
			'---',
			'name: "Creo Ignem Guidelines"',
			'category: "Spell Guidelines"',
			'technique: "Creo"',
			'form: "Ignem"',
			'arts: "CrIg"',
			'---',
			'',
			'# Creo Ignem Guidelines',
			'',
			'General notes on Ignem fire effects.',
			'',
			'### Level 1',
			'- Create a small spark or warm an object. ^crig-1-1',
			'',
			'### Level 5',
			'- Create a fire doing +10 damage. ^crig-5-1',
			'- Create light as bright as [[Direct-Sunlight|direct sunlight]] on a clear day. ^crig-5-2',
			'  Additional detail on the next line.',
			'',
			'### Level General',
			'- Create a magical fire of [[Vim]] intensity. ^crig-general-1',
			'',
			'---',
			'',
			'## Known Spells',
			'',
			'```base',
			'filters:',
			'  and:',
			'    - file.inFolder("spells")',
			'```',
			'',
			'### Level 99',
			'- Should not be parsed after Known Spells.',
		].join('\n');

		const parsed = parseGuidelineEntries(markdown);
		expect(parsed.groups).toHaveLength(3);
		expect(parsed.groups[0]).toMatchObject({
			level: 1,
			levelLabel: 'Level 1',
			isGeneral: false,
		});
		expect(parsed.groups[1]).toMatchObject({
			level: 5,
			levelLabel: 'Level 5',
			isGeneral: false,
		});
		expect(parsed.groups[2]).toMatchObject({
			level: null,
			levelLabel: 'General',
			isGeneral: true,
		});

		expect(parsed.entries.map((e) => e.description)).toEqual([
			'Create a small spark or warm an object.',
			'Create a fire doing +10 damage.',
			'Create light as bright as direct sunlight on a clear day. Additional detail on the next line.',
			'Create a magical fire of Vim intensity.',
		]);
	});

	it('computes final level, Ritual limit, No-Fatigue auto-cast, and exact Fatigue stress die', () => {
		const personal = SPONTANEOUS_RANGES.find((r) => r.name === 'Personal')!;
		const voice = SPONTANEOUS_RANGES.find((r) => r.name === 'Voice')!;
		const momentary = SPONTANEOUS_DURATIONS.find(
			(d) => d.name === 'Momentary',
		)!;
		const sun = SPONTANEOUS_DURATIONS.find((d) => d.name === 'Sun')!;
		const individual = getSpontaneousTargets('Creo').find(
			(t) => t.name === 'Individual',
		)!;
		const structure = getSpontaneousTargets('Creo').find(
			(t) => t.name === 'Structure',
		)!;

		const stats = makeStats(); // unhalvedTotal 27, NF 5, Fat base 13

		// Base 3 + Voice(+2) = Level 5 -> NF 5 auto-casts, Fatigue needs 0+ (non-botch)
		const autoNf = computeSpontaneousDesign(
			{
				baseLevel: 3,
				range: voice,
				duration: momentary,
				target: individual,
				additionalMagnitudes: 0,
			},
			stats,
		);
		expect(autoNf.totalMagnitudes).toBe(2);
		expect(autoNf.finalLevel).toBe(5);
		expect(autoNf.exceedsSpontaneousLimit).toBe(false);
		expect(autoNf.canCastWithoutFatigue).toBe(true);
		expect(autoNf.neededStressDie).toBe(0);

		// Base 5 + Voice(+2) + Sun(+2) + Add(-2) = +2 mag -> Level 15
		// Fatigue: floor((27 + die) / 2) >= 15 -> need die >= 3
		const fatigueCast = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: voice,
				duration: sun,
				target: individual,
				additionalMagnitudes: -2,
			},
			stats,
		);
		expect(fatigueCast.totalMagnitudes).toBe(2);
		expect(fatigueCast.finalLevel).toBe(15);
		expect(fatigueCast.canCastWithoutFatigue).toBe(false);
		expect(fatigueCast.fatigueDivisor).toBe(2);
		expect(fatigueCast.neededStressDie).toBe(3);

		// Deficient Art (divisor 4): unhalvedTotal 27 -> baseCastingTotal 13, NF 2
		// Level 10 requires floor((27 + die) / 4) >= 10 -> die >= 13
		const deficientStats = makeStats({
			isDeficient: true,
			deficientArts: ['Ignem'],
			baseCastingTotal: 13,
			spontaneousNoFatigue: 2,
			spontaneousFatigueBase: 6,
		});
		const deficientDesign = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: personal,
				duration: momentary,
				target: individual,
				additionalMagnitudes: 1,
			},
			deficientStats,
		);
		expect(deficientDesign.finalLevel).toBe(10);
		expect(deficientDesign.fatigueDivisor).toBe(4);
		expect(deficientDesign.neededStressDie).toBe(13);

		// Above Level 50 triggers Ritual-only limit warning
		const ritualLevel = computeSpontaneousDesign(
			{
				baseLevel: 25,
				range: voice,
				duration: sun,
				target: structure,
				additionalMagnitudes: 0,
			},
			stats,
		);
		expect(ritualLevel.finalLevel).toBe(60);
		expect(ritualLevel.exceedsSpontaneousLimit).toBe(true);
		expect(ritualLevel.canCastWithoutFatigue).toBe(false);
	});
});
