import { describe, expect, it } from 'vitest';
import {
	EMPTY_CASTING_TRAITS,
	SPONTANEOUS_DURATIONS,
	addMagnitudes,
	computeSpontaneousDesign,
	findDurationOption,
	findRangeOption,
	findTargetOption,
	getSpontaneousTargets,
	isAchievableStressDie,
	nextAchievableStressDie,
	parseGuidelineEntries,
	type SpontaneousCastingContext,
} from '../../src/domain/character/spontaneous';
import { ALL_ARTS } from '../../src/domain/character/rules';

function makeContext(
	overrides?: Partial<SpontaneousCastingContext>,
): SpontaneousCastingContext {
	const arts = {} as SpontaneousCastingContext['arts'];
	for (const art of ALL_ARTS) {
		arts[art] = { effectiveScore: 0, isDeficient: false };
	}
	arts.Creo = { effectiveScore: 10, isDeficient: false };
	arts.Intellego = { effectiveScore: 8, isDeficient: false };
	arts.Muto = { effectiveScore: 6, isDeficient: false };
	arts.Perdo = { effectiveScore: 7, isDeficient: false };
	arts.Rego = { effectiveScore: 10, isDeficient: false };
	arts.Ignem = { effectiveScore: 15, isDeficient: false };
	arts.Aquam = { effectiveScore: 5, isDeficient: false };
	arts.Vim = { effectiveScore: 12, isDeficient: false };

	return {
		technique: 'Creo',
		form: 'Ignem',
		arts,
		stamina: 2,
		quickness: 1,
		encumbrance: 0,
		woundPenalty: 0,
		fatiguePenalty: 0,
		totalPenalty: 0,
		fatigueLevel: 0,
		isUnconscious: false,
		isIncapacitated: false,
		finesse: 3,
		artesLiberales: 2,
		philosophiae: 3,
		hasArtesLiberalesXp: true,
		hasPhilosophiaeXp: true,
		penetration: 2,
		auraRating: 0,
		auraType: 'Magic',
		auraModifier: 0,
		realmAlignment: 'Magic',
		castingTraits: { ...EMPTY_CASTING_TRAITS },
		...overrides,
	};
}

describe('Ars Magica Definitive Edition spontaneous spell design rules', () => {
	it('scales spell levels accurately across the Level 5 magnitude boundary including non-multiples of 5', () => {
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
		expect(addMagnitudes(7, -1)).toBe(2);
		expect(addMagnitudes(6, -1)).toBe(1);
		expect(addMagnitudes(3, -10)).toBe(1);
		expect(addMagnitudes(0, 0)).toBe(1);
	});

	it('identifies exact achievable Ars Magica stress die values', () => {
		expect(isAchievableStressDie(0)).toBe(true);
		expect(isAchievableStressDie(1)).toBe(false);
		expect(isAchievableStressDie(2)).toBe(true);
		expect(isAchievableStressDie(9)).toBe(true);
		expect(isAchievableStressDie(10)).toBe(true); // 1 -> 5
		expect(isAchievableStressDie(11)).toBe(false);
		expect(isAchievableStressDie(12)).toBe(true); // 1 -> 6
		expect(isAchievableStressDie(20)).toBe(true); // 1 -> 0(10)
		expect(isAchievableStressDie(22)).toBe(false);
		expect(isAchievableStressDie(24)).toBe(true); // 1 -> 1 -> 6

		expect(nextAchievableStressDie(0)).toBe(0);
		expect(nextAchievableStressDie(1)).toBe(2);
		expect(nextAchievableStressDie(11)).toBe(12);
		expect(nextAchievableStressDie(21)).toBe(24);
		expect(nextAchievableStressDie(44)).toBe(48);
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

	it('parses guidelines, detects (Ritual) & custom base R/D/T, and separates ### Level Notes', () => {
		const markdown = [
			'---',
			'name: "Rego Ignem Guidelines"',
			'---',
			'',
			'### Level General',
			'- Ward against beings associated with Ignem. (Touch, Ring, Circle) ^reig-general-1',
			'- Discern illusions of equal or lower level (Vision target) ^inim-general-1',
			'',
			'### Level 25',
			'- Create a fire elemental from elemental matter (Ritual) ^crig-25-2',
			'',
			'### Level Notes',
			'- Create a phenomenon slightly unnaturally: +1 magnitude ^crau-notes-1',
			'- Create a phenomenon wholly divorced from context: +4 magnitudes ^crau-notes-3',
			'',
			'## Known Spells',
			'### Level 99',
			'- Ignored after Known Spells.',
		].join('\n');

		const parsed = parseGuidelineEntries(markdown);
		expect(parsed.groups).toHaveLength(2);
		expect(parsed.entries).toHaveLength(3);
		expect(parsed.notes).toEqual([
			'Create a phenomenon slightly unnaturally: +1 magnitude',
			'Create a phenomenon wholly divorced from context: +4 magnitudes',
		]);

		expect(parsed.entries[0]).toMatchObject({
			isGeneral: true,
			requiresRitual: false,
			baseRange: 'Touch',
			baseDuration: 'Ring',
			baseTarget: 'Circle',
			hasCustomBaseRdt: true,
		});
		expect(parsed.entries[1]).toMatchObject({
			baseRange: 'Personal',
			baseDuration: 'Momentary',
			baseTarget: 'Vision',
			hasCustomBaseRdt: true,
		});
		expect(parsed.entries[2]).toMatchObject({
			level: 25,
			requiresRitual: true,
			hasCustomBaseRdt: false,
		});
	});

	it('computes custom base R/D/T deltas accurately for Ward guidelines (DE p. 306)', () => {
		const ctx = makeContext({ technique: 'Rego', form: 'Ignem' });

		// Base 15 (Touch/Ring/Circle) cast at Touch/Ring/Circle -> +0 mag -> Level 15 (NOT 30!)
		const standardWard = computeSpontaneousDesign(
			{
				baseLevel: 15,
				baseRange: findRangeOption('Touch'),
				baseDuration: findDurationOption('Ring'),
				baseTarget: findTargetOption('Circle', 'Rego'),
				range: findRangeOption('Touch'),
				duration: findDurationOption('Ring'),
				target: findTargetOption('Circle', 'Rego'),
				additionalMagnitudes: 0,
			},
			ctx,
		);
		expect(standardWard.totalMagnitudes).toBe(0);
		expect(standardWard.finalLevel).toBe(15);

		// DE p. 306 example: Personal (-1), Moon (+1), Individual (0) = 0 net mag -> still Level 15
		const personalMoonWard = computeSpontaneousDesign(
			{
				baseLevel: 15,
				baseRange: findRangeOption('Touch'),
				baseDuration: findDurationOption('Ring'),
				baseTarget: findTargetOption('Circle', 'Rego'),
				range: findRangeOption('Personal'),
				duration: findDurationOption('Moon'),
				target: findTargetOption('Individual', 'Rego'),
				additionalMagnitudes: 0,
			},
			ctx,
		);
		expect(personalMoonWard.rangeDeltaMag).toBe(-1);
		expect(personalMoonWard.durationDeltaMag).toBe(1);
		expect(personalMoonWard.targetDeltaMag).toBe(0);
		expect(personalMoonWard.totalMagnitudes).toBe(0);
		expect(personalMoonWard.finalLevel).toBe(15);
	});

	it('enforces blocking validations and advisory warnings per Definitive Edition', () => {
		const ctx = makeContext({
			technique: 'Creo',
			form: 'Ignem',
			woundPenalty: -1,
			totalPenalty: -1,
		});

		// Personal + Room container is illegal (DE p. 303); Creo + Momentary + Room emits warnings
		const personalRoom = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Personal'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Room', 'Creo'),
				additionalMagnitudes: 0,
			},
			ctx,
		);
		expect(personalRoom.hasBlockingIssue).toBe(true);
		expect(personalRoom.issues.map((i) => i.code)).toEqual(
			expect.arrayContaining([
				'personal-container',
				'creo-momentary',
				'creo-target',
				'wounded-fatigue-casting',
			]),
		);

		// Ritual guideline and Level > 50 both block spontaneous casting
		const ritualGuideline = computeSpontaneousDesign(
			{
				baseLevel: 25,
				guidelineRequiresRitual: true,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun'),
				target: findTargetOption('Structure', 'Creo'),
				additionalMagnitudes: 0,
			},
			ctx,
		);
		expect(ritualGuideline.finalLevel).toBe(60);
		expect(ritualGuideline.exceedsSpontaneousLimit).toBe(true);
		expect(ritualGuideline.issues.map((i) => i.code)).toEqual(
			expect.arrayContaining(['exceeds-level-50', 'ritual-guideline']),
		);

		// Voice range with silent casting warns about 0 paces range
		const silentVoice = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				words: 'none',
			},
			ctx,
		);
		expect(silentVoice.effectiveVoiceRangePaces).toBe(0);
		expect(silentVoice.issues.some((i) => i.code === 'silent-voice-range')).toBe(
			true,
		);
	});

	it('applies Requisites, stacked Deficient Art halving, Encumbrance, and Penalties', () => {
		const ctx = makeContext({
			technique: 'Perdo',
			form: 'Ignem',
			encumbrance: 2,
			woundPenalty: -1,
			fatiguePenalty: -1,
			totalPenalty: -2,
		});
		ctx.arts.Perdo.isDeficient = true;
		ctx.arts.Ignem.isDeficient = true;
		ctx.arts.Aquam = { effectiveScore: 5, isDeficient: true };

		// Primary Pe(7) + Ig(15), Requisite Aq(5) -> effective Form = 5
		// Deficient Arts: Perdo, Ignem, Aquam -> 3 deficient Arts -> divisor 2^3 = 8!
		// Casting Score: 7 + 5 + Sta(2) - Enc(2) - Pen(2) = 10
		const design = computeSpontaneousDesign(
			{
				baseLevel: 2,
				range: findRangeOption('Personal'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Perdo'),
				additionalMagnitudes: 0,
				formRequisites: ['Aquam'],
			},
			ctx,
		);
		expect(design.effectiveTechniqueScore).toBe(7);
		expect(design.effectiveFormScore).toBe(5);
		expect(design.deficientArts).toEqual(['Perdo', 'Ignem', 'Aquam']);
		expect(design.deficientDivisor).toBe(8);
		expect(design.castingScore).toBe(10);
		expect(design.noFatigueDivisor).toBe(40);
		expect(design.fatigueDivisor).toBe(16);
		// Level 2 requires (10 + die) / 16 >= 2 -> die >= 22 -> next achievable stress die = 24
		expect(design.neededStressDie).toBe(22);
		expect(design.achievableStressDie).toBe(24);
	});

	it('handles Words & Gestures, Raw Vis, Ceremonial Casting, and Fast Casting options (DE p. 216–218)', () => {
		const ctx = makeContext({
			castingTraits: {
				...EMPTY_CASTING_TRAITS,
				quietMagicCount: 1,
				subtleMagic: true,
				mysticalChoreography: true,
			},
		});

		// Quiet Magic (1x): Quiet -> 0, None -> -5; Subtle Magic: None -> 0
		const quietStill = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				words: 'quiet',
				gestures: 'none',
				techniqueVisPawns: 2, // +4
				formVisPawns: 1, // +2
			},
			ctx,
		);
		expect(quietStill.wordsModifier).toBe(0);
		expect(quietStill.gesturesModifier).toBe(0);
		expect(quietStill.effectiveVoiceRangePaces).toBe(5);
		expect(quietStill.visBonus).toBe(6);
		// 10 + 15 + 2 + 6(vis) = 33
		expect(quietStill.castingScore).toBe(33);
		expect(quietStill.stressBotchDice).toBe(4); // 1 base + 3 vis

		// Deft Form eliminates even silent (-10) penalty
		const deftCtx = makeContext({
			castingTraits: { ...EMPTY_CASTING_TRAITS, deftForms: ['Ignem'] },
		});
		const deftSilent = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Touch'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				words: 'none',
				gestures: 'none',
			},
			deftCtx,
		);
		expect(deftSilent.wordsModifier).toBe(0);
		expect(deftSilent.gesturesModifier).toBe(0);

		// Ceremonial Casting: +AL(2) + Phil(3) + Medium props(+3), Mystical Choreography temporary space = 1 min/mag
		const ceremonial = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Sun'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0, // Level 25 -> Mag 5
				castingMode: 'ceremonial',
				words: 'none', // Ignored in ceremonial (locked to Loud/Exaggerated, +0, 50p)
				ceremonialPropBonus: 3,
				ceremonialSpace: 'temporary',
			},
			ctx,
		);
		expect(ceremonial.finalLevel).toBe(25);
		expect(ceremonial.finalMagnitude).toBe(5);
		expect(ceremonial.ceremonialAbilityBonus).toBe(5);
		expect(ceremonial.ceremonialPropBonus).toBe(3);
		expect(ceremonial.wordsModifier).toBe(0);
		expect(ceremonial.effectiveVoiceRangePaces).toBe(50);
		expect(ceremonial.ceremonialMinutesPerMag).toBe(1);
		expect(ceremonial.ceremonialTotalMinutes).toBe(5);
		expect(ceremonial.castingScore).toBe(35); // 27 + 5 + 3

		// Fast Casting: -10 score, +2 botch dice, ignores Vis and Loud/Exaggerated +1
		const fastCast = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				castingMode: 'fast',
				words: 'loud',
				gestures: 'exaggerated',
				techniqueVisPawns: 5,
			},
			ctx,
		);
		expect(fastCast.fastCastPenalty).toBe(-10);
		expect(fastCast.words).toBe('firm');
		expect(fastCast.gestures).toBe('bold');
		expect(fastCast.wordsModifier).toBe(0);
		expect(fastCast.gesturesModifier).toBe(0);
		expect(fastCast.techniqueVisPawns).toBe(0);
		expect(fastCast.visBonus).toBe(0);
		expect(fastCast.castingScore).toBe(17); // 27 - 10
		expect(fastCast.stressBotchDice).toBe(3); // 1 base + 2 fast
		expect(fastCast.fastCastingSpeedBase).toBe(4); // Qik 1 + Fin 3
	});

	it('applies Diedne Magic, Life-Linked Spontaneous, Spell Improvisation, Short-Ranged, Focus, Cautious Sorcerer, and Penetration', () => {
		const ctx = makeContext({
			fatigueLevel: 2, // Weary -> 3 Fatigue levels left until Unconscious (Tired, Dazed, Unconscious)
			fatiguePenalty: -1,
			totalPenalty: -1,
			auraRating: 3,
			auraType: 'Divine',
			auraModifier: -9,
			castingTraits: {
				...EMPTY_CASTING_TRAITS,
				diedneMagic: true,
				lifeLinkedSpontaneous: true,
				spellImprovisation: true,
				shortRangedMagic: true,
				hasMagicalFocus: true,
				cautiousSorcerer: true,
				unpredictableMagic: true,
			},
		});

		// Cr(10) + Ig(15) + Sta(2) + Aura(-9) + Pen(-1) + Focus(+10) = 27
		// Range Voice (> Touch) -> Short-Ranged Magic halves (totalHalvingDivisor = 2)
		// Similar spell mag +3 added directly to Casting Total (undivided!)
		const design = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0, // Level 15
				applyMagicalFocus: true,
				similarSpellMagnitude: 3,
				desiredPenetration: 10, // Pen bonus = 2 * 2 = 4 -> need CT 15 + (10 - 4) = 21
				penetrationMultiplier: 2,
				isForeignRegio: true, // Divine 3 * 2 = 6 foreign aura botch dice
			},
			ctx,
		);

		expect(design.castingScore).toBe(27);
		expect(design.shortRangedApplied).toBe(true);
		expect(design.totalHalvingDivisor).toBe(2);
		expect(design.castingTotalBonus).toBe(3);
		expect(design.penetrationBonus).toBe(4);
		expect(design.targetCastingTotal).toBe(21);

		// Non-fatigue: floor(27 / 10) + 3 = 5
		expect(design.noFatigueDivisor).toBe(10);
		expect(design.noFatigueTotal).toBe(5);
		expect(design.noFatigueRequiresBotchCheck).toBe(true);

		// Diedne Non-fatigue (÷ 4): need (21 - 3) * 4 - 27 = 45 -> next achievable stress die = 48
		expect(design.diedneNoFatigueAvailable).toBe(true);
		expect(design.diedneNoFatigueDivisor).toBe(4);
		expect(design.diedneNoFatigueNeededDie).toBe(45);
		expect(design.diedneNoFatigueAchievableDie).toBe(48);

		// Fatiguing with Diedne (+10 lowest Art): fatigueCastingScore = 37, divisor = 4
		// Base at 0 die = floor(37 / 4) + 3 = 12
		// Needed die = (21 - 3) * 4 - 37 = 35 -> next achievable = 36
		expect(design.diedneFatigueArtBonus).toBe(10);
		expect(design.fatigueCastingScore).toBe(37);
		expect(design.fatigueBaseTotal).toBe(12);
		expect(design.neededStressDie).toBe(35);
		expect(design.achievableStressDie).toBe(36);

		// Life-Linked forecast at 0 die: target 21 - base 12 = shortfall 9
		// Base 1 Fatigue + ceil(9/5)=2 extra = 3 Fatigue levels; caster has 3 remaining (5 - 2 = 3),
		// spare for shortfall = 2 (covers 10 pts >= 9) -> 0 wound overflow!
		expect(design.lifeLinkedForecast).toEqual({
			totalAtZeroDie: 12,
			shortfallAtZeroDie: 9,
			fatigueLevelsAtZeroDie: 3,
			remainingFatigueLevels: 3,
			woundDamageOverSoakAtZeroDie: 0,
		});

		// Botch dice: 1 base + 6 (Divine 3 regio ×2) = 7; Cautious Sorcerer -3 = 4
		expect(design.stressBotchDice).toBe(4);
		expect(design.noFatigueBotchDice).toBe(4);
	});

	it('computes Life-Linked wound damage overflow when Fatigue runs out (DE p. 116)', () => {
		const ctx = makeContext({
			fatigueLevel: 4, // Dazed -> only 1 Fatigue level remaining (used by base cast; 0 spare)
			fatiguePenalty: -5,
			totalPenalty: -5,
			castingTraits: {
				...EMPTY_CASTING_TRAITS,
				lifeLinkedSpontaneous: true,
			},
		});
		// Score: 10 + 15 + 2 - 5 = 22 -> base at 0 die = 11
		// Level 20 -> shortfall 9, spare Fatigue = 0 -> 9 damage over Soak!
		const design = computeSpontaneousDesign(
			{
				baseLevel: 10,
				range: findRangeOption('Voice'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0, // Level 20
			},
			ctx,
		);
		expect(design.lifeLinkedForecast).toEqual({
			totalAtZeroDie: 11,
			shortfallAtZeroDie: 9,
			fatigueLevelsAtZeroDie: 3,
			remainingFatigueLevels: 1,
			woundDamageOverSoakAtZeroDie: 9,
		});
	});

	it('applies Potent Magic (+3 Minor / +6 Major) to spontaneous Casting Score and stacks with Magical Focus', () => {
		const ctx = makeContext({
			castingTraits: {
				...EMPTY_CASTING_TRAITS,
				hasMagicalFocus: true,
				potentMagic: [
					{ targetLabel: 'Fire', cost: 'Minor', bonus: 3 },
					{ targetLabel: 'Sun', cost: 'Major', bonus: 6 },
				],
			},
		});

		// Base score: Cr(10) + Ig(15) + Sta(2) = 27
		// With Focus (+10) + Major Potent (+6) = 43 -> No-Fatigue = floor(43 / 5) = 8, Fatigue base = floor(43 / 2) = 21
		const withBoth = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Personal'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				applyMagicalFocus: true,
				potentMagicBonus: 6,
			},
			ctx,
		);
		expect(withBoth.magicalFocusBonus).toBe(10);
		expect(withBoth.potentMagicBonus).toBe(6);
		expect(withBoth.castingScore).toBe(43);
		expect(withBoth.noFatigueTotal).toBe(8);
		expect(withBoth.fatigueBaseTotal).toBe(21);

		// Minor Potent (+3) only -> 27 + 3 = 30 -> No-Fatigue = 6
		const minorOnly = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Personal'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				potentMagicBonus: 3,
			},
			ctx,
		);
		expect(minorOnly.potentMagicBonus).toBe(3);
		expect(minorOnly.castingScore).toBe(30);
		expect(minorOnly.noFatigueTotal).toBe(6);

		// Gated to 0 when character lacks Potent Magic virtue
		const withoutVirtue = computeSpontaneousDesign(
			{
				baseLevel: 5,
				range: findRangeOption('Personal'),
				duration: findDurationOption('Momentary'),
				target: findTargetOption('Individual', 'Creo'),
				additionalMagnitudes: 0,
				potentMagicBonus: 6,
			},
			makeContext(),
		);
		expect(withoutVirtue.potentMagicBonus).toBe(0);
		expect(withoutVirtue.castingScore).toBe(27);
	});
});
