import { describe, expect, it } from 'vitest';
import {
	SPELL_DURATIONS,
	SPELL_RANGES,
	SPELL_TARGETS,
	SPONTANEOUS_DURATIONS,
	SPONTANEOUS_TARGETS,
	computeFormulaicDesign,
	findDurationOption,
	findRangeOption,
	findTargetOption,
	formatMagnitudeBreakdown,
	getSpellTargets,
	type FormulaicDesignContext,
} from '../../src/domain/character/spell-design';
import { FORMS, TECHNIQUES, type Art } from '../../src/domain/shared/types';
import type { DerivedArt } from '../../src/domain/character/types';

function makeArts(
	overrides: Partial<Record<Art, { score: number; deficient?: boolean }>> = {},
): Record<Art, Pick<DerivedArt, 'effectiveScore' | 'isDeficient'>> {
	const result = {} as Record<
		Art,
		Pick<DerivedArt, 'effectiveScore' | 'isDeficient'>
	>;
	for (const art of [...TECHNIQUES, ...FORMS]) {
		const spec = overrides[art];
		result[art] = {
			effectiveScore: spec?.score ?? 10,
			isDeficient: spec?.deficient ?? false,
		};
	}
	return result;
}

function makeContext(
	overrides: Partial<FormulaicDesignContext> = {},
): FormulaicDesignContext {
	return {
		technique: 'Creo',
		form: 'Ignem',
		arts: makeArts({
			Creo: { score: 12 },
			Ignem: { score: 15 },
			Rego: { score: 8 },
			Vim: { score: 10 },
		}),
		intelligence: 3,
		stamina: 2,
		encumbrance: 0,
		totalPenalty: 0,
		magicTheory: 5,
		artesLiberales: 2,
		philosophiae: 3,
		auraModifier: 3,
		...overrides,
	};
}

describe('Shared spell parameters & formulaic/ritual spell design', () => {
	it('exposes Year duration and Boundary target only for formulaic/ritual spells', () => {
		expect(SPELL_DURATIONS.some((d) => d.name === 'Year' && d.ritualOnly)).toBe(
			true,
		);
		expect(SPONTANEOUS_DURATIONS.some((d) => d.name === 'Year')).toBe(false);

		expect(
			SPELL_TARGETS.some(
				(t) => t.name === 'Boundary' && t.ritualOnly && t.isContainer,
			),
		).toBe(true);
		expect(SPONTANEOUS_TARGETS.some((t) => t.name === 'Boundary')).toBe(false);

		expect(
			getSpellTargets('Intellego', true).some((t) => t.name === 'Vision'),
		).toBe(true);
		expect(
			getSpellTargets('Creo', true).some((t) => t.name === 'Vision'),
		).toBe(false);
		expect(
			getSpellTargets('Creo', true).some((t) => t.name === 'Boundary'),
		).toBe(true);
	});

	it('computes final level with addMagnitudes, Casting Total, and Basic Lab Total', () => {
		const design = computeFormulaicDesign(
			{
				baseLevel: 10,
				range: findRangeOption('Voice'), // +2
				duration: findDurationOption('Sun', true), // +2
				target: findTargetOption('Individual', 'Creo', true), // 0
				additionalMagnitudes: 0,
			},
			makeContext(),
		);

		expect(design.finalLevel).toBe(30);
		expect(design.finalMagnitude).toBe(6);
		expect(design.isRitual).toBe(false);
		expect(design.mustBeRitual).toBe(false);
		// CT = Cr 12 + Ig 15 + Sta 2 + Aura 3 = 32
		expect(design.castingTotal).toBe(32);
		expect(design.autoCast).toBe(true);
		// Lab Total = Int 3 + MT 5 + Cr 12 + Ig 15 + Aura 3 = 38 (+8 over 30 => 4 seasons)
		expect(design.labTotal).toBe(38);
		expect(design.labTotalMargin).toBe(8);
		expect(design.seasonsToInvent).toBe(4);
	});

	it('automatically raises Ritual spells below Level 20 to Level 20 without emitting a level warning', () => {
		const design = computeFormulaicDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Touch'), // +1 => raw level 10
				duration: findDurationOption('Momentary', true),
				target: findTargetOption('Individual', 'Creo', true),
				additionalMagnitudes: 0,
				isRitual: true,
			},
			makeContext(),
		);

		expect(design.rawFinalLevel).toBe(10);
		expect(design.isRitual).toBe(true);
		expect(design.ritualFloorApplied).toBe(true);
		expect(design.finalLevel).toBe(20);
		expect(design.finalMagnitude).toBe(4);
		// Ritual CT includes AL 2 + Phil 3 => 12 + 15 + 2 + 3 + 5 = 37
		expect(design.ritualAbilityBonus).toBe(5);
		expect(design.castingTotal).toBe(37);
		// Momentary Creo warning is suppressed because Ritual is checked, and no level warning is emitted
		expect(design.issues).toEqual([]);
		expect(formatMagnitudeBreakdown(design)).toContain('raised to Ritual min 20');
	});

	it('automatically forces Ritual for Year duration, Boundary target, Ritual guideline, and Level > 50', () => {
		const yearSpell = computeFormulaicDesign(
			{
				baseLevel: 1,
				range: findRangeOption('Touch'), // +1
				duration: findDurationOption('Year', true), // +4 (Ritual)
				target: findTargetOption('Individual', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(yearSpell.mustBeRitual).toBe(true);
		expect(yearSpell.isRitual).toBe(true);
		expect(yearSpell.mandatoryRitualReasons).toContain('Year duration');
		// Base 1 + 5 magnitudes => 2,3,4,5,10 => raw 10, raised to Ritual min 20!
		expect(yearSpell.rawFinalLevel).toBe(10);
		expect(yearSpell.finalLevel).toBe(20);

		const boundarySpell = computeFormulaicDesign(
			{
				baseLevel: 10,
				range: findRangeOption('Touch'),
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Boundary', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(boundarySpell.mustBeRitual).toBe(true);
		expect(boundarySpell.mandatoryRitualReasons).toContain('Boundary target');
		expect(boundarySpell.finalLevel).toBe(45);

		const highLevelSpell = computeFormulaicDesign(
			{
				baseLevel: 35,
				range: findRangeOption('Sight'), // +3
				duration: findDurationOption('Sun', true), // +2 => +5 mag => 60
				target: findTargetOption('Individual', 'Creo', true),
				additionalMagnitudes: 0,
			},
			makeContext(),
		);
		expect(highLevelSpell.finalLevel).toBe(60);
		expect(highLevelSpell.mustBeRitual).toBe(true);
		expect(highLevelSpell.mandatoryRitualReasons).toContain('Level above 50');

		const ritualGuideline = computeFormulaicDesign(
			{
				baseLevel: 5,
				guidelineRequiresRitual: true,
				range: findRangeOption('Touch'),
				duration: findDurationOption('Momentary', true),
				target: findTargetOption('Individual', 'Creo', true),
				additionalMagnitudes: 0,
			},
			makeContext(),
		);
		expect(ritualGuideline.mustBeRitual).toBe(true);
		expect(ritualGuideline.mandatoryRitualReasons).toContain(
			'Ritual guideline',
		);
		expect(ritualGuideline.finalLevel).toBe(20);
	});

	it('blocks Personal Range with container Targets including Boundary', () => {
		const design = computeFormulaicDesign(
			{
				baseLevel: 10,
				range: SPELL_RANGES[0]!, // Personal
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Boundary', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(design.hasBlockingIssue).toBe(true);
		expect(design.issues.some((i) => i.code === 'personal-container')).toBe(
			true,
		);
	});

	it('only emits non-multiple-of-5 level warning for General guidelines with base > 5', () => {
		const generalNonMult = computeFormulaicDesign(
			{
				baseLevel: 7,
				isGeneralGuideline: true,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Individual', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(generalNonMult.hasBlockingIssue).toBe(false);
		expect(
			generalNonMult.issues.some(
				(i) => i.code === 'general-base-multiple-of-5',
			),
		).toBe(true);

		const generalBase4 = computeFormulaicDesign(
			{
				baseLevel: 4,
				isGeneralGuideline: true,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Individual', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(
			generalBase4.issues.some((i) => i.code === 'general-base-multiple-of-5'),
		).toBe(false);

		const generalMult10 = computeFormulaicDesign(
			{
				baseLevel: 10,
				isGeneralGuideline: true,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Individual', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(
			generalMult10.issues.some((i) => i.code === 'general-base-multiple-of-5'),
		).toBe(false);

		const nonGeneral = computeFormulaicDesign(
			{
				baseLevel: 7,
				isGeneralGuideline: false,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Individual', 'Rego', true),
				additionalMagnitudes: 0,
			},
			makeContext({ technique: 'Rego', form: 'Vim' }),
		);
		expect(
			nonGeneral.issues.some((i) => i.code === 'general-base-multiple-of-5'),
		).toBe(false);
	});

	it('applies requisites and stacked Deficient Art halving to both Casting Total and Lab Total', () => {
		const design = computeFormulaicDesign(
			{
				baseLevel: 10,
				range: findRangeOption('Touch'),
				duration: findDurationOption('Sun', true),
				target: findTargetOption('Individual', 'Creo', true),
				additionalMagnitudes: 0,
				techniqueRequisites: ['Rego'],
				formRequisites: ['Vim'],
			},
			makeContext({
				arts: makeArts({
					Creo: { score: 12, deficient: true },
					Rego: { score: 6 },
					Ignem: { score: 15 },
					Vim: { score: 8, deficient: true },
				}),
			}),
		);

		expect(design.effectiveTechniqueScore).toBe(6);
		expect(design.effectiveFormScore).toBe(8);
		expect(design.deficientArts).toEqual(['Creo', 'Vim']);
		expect(design.deficientDivisor).toBe(4);
		// Unhalved CT = 6 + 8 + Sta 2 + Aura 3 = 19 => floor(19 / 4) = 4
		expect(design.castingTotal).toBe(4);
		// Unhalved Lab Total = Int 3 + MT 5 + 6 + 8 + Aura 3 = 25 => floor(25 / 4) = 6
		expect(design.labTotal).toBe(6);
		expect(design.seasonsToInvent).toBeNull();
	});

	it('applies Magical Focus and Potent Magic to both Casting Total and Lab Total', () => {
		const design = computeFormulaicDesign(
			{
				baseLevel: 10,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Momentary', true),
				target: findTargetOption('Individual', 'Creo', true),
				additionalMagnitudes: 0,
				applyMagicalFocus: true,
				potentMagicBonus: 6,
			},
			makeContext({
				arts: makeArts({
					Creo: { score: 8 },
					Ignem: { score: 12 },
				}),
			}),
		);

		expect(design.magicalFocusBonus).toBe(8);
		expect(design.potentMagicBonus).toBe(6);
		// CT = Cr 8 + Ig 12 + Focus 8 + Potent 6 + Sta 2 + Aura 3 = 39
		expect(design.castingTotal).toBe(39);
		// Lab Total = Int 3 + MT 5 + Cr 8 + Ig 12 + Focus 8 + Potent 6 + Aura 3 = 45
		expect(design.labTotal).toBe(45);
	});
});
