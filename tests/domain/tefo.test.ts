import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../../src/domain/character/defaults';
import { computeCharacterDerived } from '../../src/domain/character/rules';
import {
	computeTeFoCastingStats,
	findGuidelineForTeFo,
	groupSpellsByForm,
} from '../../src/domain/character/tefo';
import { FORMS, TECHNIQUES, formatTeFoCode } from '../../src/domain/shared/types';
import type {
	FlawRef,
	GuidelineRef,
	ReferenceLookup,
	SpellRef,
} from '../../src/vault/reference-types';
import { lookupKeysForRef } from '../../src/vault/wikilink';

function createMockRefs(fixtures: {
	flaws?: FlawRef[];
	spells?: SpellRef[];
	guidelines?: GuidelineRef[];
}): ReferenceLookup {
	const findByRef = <T extends { name: string; basename: string }>(
		items: T[] | undefined,
		ref: string,
	): T | undefined => {
		if (!items) {
			return undefined;
		}
		const keys = new Set(lookupKeysForRef(ref));
		return items.find(
			(item) =>
				keys.has(item.name.toLowerCase()) ||
				keys.has(item.basename.toLowerCase()),
		);
	};

	return {
		getAbility: () => undefined,
		getVirtue: () => undefined,
		getFlaw: (ref) => findByRef(fixtures.flaws, ref),
		getSpell: (ref) => findByRef(fixtures.spells, ref),
		getGuideline: (ref) => findByRef(fixtures.guidelines, ref),
		getArmor: () => undefined,
		getWeapon: () => undefined,
		getGear: () => undefined,
		getFormulaItem: () => undefined,
		getThingOfVirtue: () => undefined,
		getEquipmentReference: () => undefined,
		listAbilities: () => [],
		listVirtues: () => [],
		listFlaws: () => fixtures.flaws ?? [],
		listSpells: () => fixtures.spells ?? [],
		listGuidelines: () => fixtures.guidelines ?? [],
		listArmor: () => [],
		listWeapons: () => [],
		listGear: () => [],
		listFormulaItems: () => [],
		listThingsOfVirtue: () => [],
		listEquipmentReferences: () => [],
	};
}

describe('TeFo codes, casting stats, guideline matching, and Form grouping', () => {
	it('formats canonical 4-letter TeFo codes for all 50 combinations', () => {
		expect(formatTeFoCode('Creo', 'Ignem')).toBe('CrIg');
		expect(formatTeFoCode('Intellego', 'Mentem')).toBe('InMe');
		expect(formatTeFoCode('Muto', 'Corpus')).toBe('MuCo');
		expect(formatTeFoCode('Perdo', 'Terram')).toBe('PeTe');
		expect(formatTeFoCode('Rego', 'Vim')).toBe('ReVi');

		const codes = new Set<string>();
		for (const tech of TECHNIQUES) {
			for (const form of FORMS) {
				codes.add(formatTeFoCode(tech, form));
			}
		}
		expect(codes.size).toBe(50);
	});

	it('computes Base CT, Spontaneous NF/Fat, Aura/Encumbrance/Penalty modifiers, and stacked Deficient halving', () => {
		const refs = createMockRefs({
			flaws: [
				{
					path: 'flaws/Deficient-Technique.md',
					basename: 'Deficient-Technique',
					name: 'Deficient Technique',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Major',
					types: ['Hermetic'],
					properties: [],
				},
				{
					path: 'flaws/Deficient-Form.md',
					basename: 'Deficient-Form',
					name: 'Deficient Form',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Ignatius' });
		ch.characteristics.sta.score = 2;
		ch.arts.Creo = { xp: 55 }; // 10
		ch.arts.Perdo = { xp: 55 }; // 10
		ch.arts.Ignem = { xp: 120 }; // 15
		ch.arts.Aquam = { xp: 15 }; // 5
		ch.flaws = [
			{ ref: '[[Deficient-Technique]]', target: 'Perdo' },
			{ ref: '[[Deficient-Form]]', target: 'Aquam' },
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Normal CrIg: 10 + 15 + 2 + Aura(+3) = 30 -> NF 6, Fat 15
		const crIg = computeTeFoCastingStats('Creo', 'Ignem', derived, 3);
		expect(crIg).toMatchObject({
			code: 'CrIg',
			techniqueScore: 10,
			formScore: 15,
			stamina: 2,
			encumbrance: 0,
			totalPenalty: 0,
			auraModifier: 3,
			unhalvedTotal: 30,
			isDeficient: false,
			deficientArts: [],
			deficientDivisor: 1,
			baseCastingTotal: 30,
			spontaneousNoFatigue: 6,
			spontaneousFatigueBase: 15,
		});

		// Single Deficient Art (Perdo) on PeIg: 10 + 15 + 2 + 0 = 27 -> floor(27/2) = 13 -> NF 2, Fat 6
		const peIg = computeTeFoCastingStats('Perdo', 'Ignem', derived, 0);
		expect(peIg).toMatchObject({
			code: 'PeIg',
			unhalvedTotal: 27,
			isDeficient: true,
			deficientArts: ['Perdo'],
			deficientDivisor: 2,
			baseCastingTotal: 13,
			spontaneousNoFatigue: 2,
			spontaneousFatigueBase: 6,
		});

		// Double Deficient Art (Perdo + Aquam) on PeAq: strictly stacked DE halving (÷ 4)
		// 10 + 5 + 2 + 0 = 17 -> floor(17/4) = 4 -> NF floor(4/5) = 0, Fat floor(17/8) = 2
		const peAq = computeTeFoCastingStats('Perdo', 'Aquam', derived, 0);
		expect(peAq).toMatchObject({
			code: 'PeAq',
			unhalvedTotal: 17,
			isDeficient: true,
			deficientArts: ['Perdo', 'Aquam'],
			deficientDivisor: 4,
			baseCastingTotal: 4,
			spontaneousNoFatigue: 0,
			spontaneousFatigueBase: 2,
		});

		// Encumbrance and Wound/Fatigue penalties reduce Casting Score before division
		ch.equipment.miscLoad = 4; // Burden 3, Str 0 -> Encumbrance 3
		ch.status.wounds.light = 1; // -1
		ch.status.fatigueLevel = 2; // Weary (-1)
		const burdened = computeCharacterDerived(ch, refs, { linkedData: {} });
		const burdenedCrIg = computeTeFoCastingStats('Creo', 'Ignem', burdened, 0);
		// 10 + 15 + 2 - 3 (Enc) - 2 (Pen) = 22 -> NF 4, Fat 11
		expect(burdenedCrIg).toMatchObject({
			encumbrance: 3,
			woundPenalty: -1,
			fatiguePenalty: -1,
			totalPenalty: -2,
			unhalvedTotal: 22,
			baseCastingTotal: 22,
			spontaneousNoFatigue: 4,
			spontaneousFatigueBase: 11,
		});

		// Strong hostile aura clamps display NF / Fat at 0 rather than negative
		const hostileCrIg = computeTeFoCastingStats('Creo', 'Ignem', burdened, -30);
		expect(hostileCrIg.unhalvedTotal).toBe(-8);
		expect(hostileCrIg.spontaneousNoFatigue).toBe(0);
		expect(hostileCrIg.spontaneousFatigueBase).toBe(0);

		// Difficult / Weak Spontaneous Magic & Diedne Magic adjust TeFo spontaneous badges
		const diedneCh = createDefaultCharacter({ name: 'Diedne' });
		diedneCh.arts.Creo = { xp: 55 }; // 10
		diedneCh.arts.Ignem = { xp: 120 }; // 15
		diedneCh.virtues = [{ ref: '[[Diedne-Magic]]' }];
		diedneCh.flaws = [{ ref: '[[Difficult-Spontaneous-Magic]]' }];
		const diedneDerived = computeCharacterDerived(diedneCh, refs, {
			linkedData: {},
		});
		const diedneStats = computeTeFoCastingStats(
			'Creo',
			'Ignem',
			diedneDerived,
			0,
		);
		expect(diedneStats.spontaneousNoFatigue).toBeNull();
		// Diedne doubles lowest Art (10): floor((25 + 10) / 2) = 17
		expect(diedneStats.spontaneousFatigueBase).toBe(17);

		const weakCh = createDefaultCharacter({ name: 'Weak' });
		weakCh.arts.Creo = { xp: 55 }; // 10
		weakCh.arts.Ignem = { xp: 120 }; // 15
		weakCh.flaws = [{ ref: '[[Weak-Spontaneous-Magic]]' }];
		const weakDerived = computeCharacterDerived(weakCh, refs, {
			linkedData: {},
		});
		const weakStats = computeTeFoCastingStats('Creo', 'Ignem', weakDerived, 0);
		expect(weakStats.spontaneousNoFatigue).toBe(5);
		expect(weakStats.spontaneousFatigueBase).toBeNull();
	});

	it('matches guideline notes by technique/form, arts code, or basename fallback', () => {
		const guidelines: GuidelineRef[] = [
			{
				path: 'guidelines/Creo-Ignem-Guidelines.md',
				basename: 'Creo-Ignem-Guidelines',
				name: 'Creo Ignem Guidelines',
				aliases: [],
				tags: [],
				category: 'guideline',
				technique: 'Creo',
				form: 'Ignem',
				arts: 'CrIg',
			},
			{
				path: 'guidelines/ReVi-Notes.md',
				basename: 'ReVi-Notes',
				name: 'ReVi Notes',
				aliases: [],
				tags: [],
				category: 'guideline',
				technique: '',
				form: '',
				arts: 'ReVi',
			},
			{
				path: 'guidelines/Muto-Corpus-Guidelines.md',
				basename: 'Muto-Corpus-Guidelines',
				name: 'Muto Corpus Guidelines',
				aliases: [],
				tags: [],
				category: 'guideline',
				technique: '',
				form: '',
				arts: '',
			},
		];

		expect(findGuidelineForTeFo(guidelines, 'Creo', 'Ignem')?.path).toBe(
			'guidelines/Creo-Ignem-Guidelines.md',
		);
		expect(findGuidelineForTeFo(guidelines, 'Rego', 'Vim')?.path).toBe(
			'guidelines/ReVi-Notes.md',
		);
		expect(findGuidelineForTeFo(guidelines, 'Muto', 'Corpus')?.path).toBe(
			'guidelines/Muto-Corpus-Guidelines.md',
		);
		expect(findGuidelineForTeFo(guidelines, 'Perdo', 'Animal')).toBeUndefined();
	});

	it('groups spells by top-level Form with Technique headers inside and respects filters & hideEmpty', () => {
		const refs = createMockRefs({
			spells: [
				{
					path: 'spells/Ball-of-Abysmal-Flame.md',
					basename: 'Ball-of-Abysmal-Flame',
					name: 'Ball of Abysmal Flame',
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Creo',
					form: 'Ignem',
					arts: 'CrIg',
					level: 35,
					isGeneral: false,
					techniqueRequisites: [],
					formRequisites: [],
					range: 'Voice',
					duration: 'Momentary',
					target: 'Individual',
					ritual: false,
					baseLevel: 25,
					rangeMagnitude: 2,
					durationMagnitude: 0,
					targetMagnitude: 0,
					additionalMagnitudes: 0,
					totalMagnitudes: 2,
					guideline: null,
				},
				{
					path: 'spells/Ward-Against-Flames.md',
					basename: 'Ward-Against-Flames',
					name: 'Ward Against Flames',
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Rego',
					form: 'Ignem',
					arts: 'ReIg',
					level: 20,
					isGeneral: false,
					techniqueRequisites: ['Perdo'],
					formRequisites: ['Vim'],
					range: 'Touch',
					duration: 'Sun',
					target: 'Individual',
					ritual: false,
					baseLevel: 5,
					rangeMagnitude: 1,
					durationMagnitude: 2,
					targetMagnitude: 0,
					additionalMagnitudes: 0,
					totalMagnitudes: 3,
					guideline: null,
				},
				{
					path: 'spells/Aegis-of-the-Hearth.md',
					basename: 'Aegis-of-the-Hearth',
					name: 'Aegis of the Hearth',
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Rego',
					form: 'Vim',
					arts: 'ReVi',
					level: 20,
					isGeneral: false,
					techniqueRequisites: ['Creo'],
					formRequisites: [],
					range: 'Touch',
					duration: 'Year',
					target: 'Boundary',
					ritual: true,
					baseLevel: 10,
					rangeMagnitude: 1,
					durationMagnitude: 4,
					targetMagnitude: 4,
					additionalMagnitudes: 0,
					totalMagnitudes: 9,
					guideline: null,
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Marius' });
		ch.spells = [
			{ ref: '[[Ball-of-Abysmal-Flame]]', masteryXp: 0, masteryAbilities: [] },
			{ ref: '[[Ward-Against-Flames]]', masteryXp: 0, masteryAbilities: [] },
			{ ref: '[[Aegis-of-the-Hearth]]', masteryXp: 0, masteryAbilities: [] },
			{ ref: '[[Missing-Homebrew-Spell]]', masteryXp: 0, masteryAbilities: [] },
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Hide empty ON: only Ignem (CrIg, ReIg) and Vim (ReVi), plus unresolved fallback
		const hidden = groupSpellsByForm(derived, 0, {
			query: '',
			techFilter: '',
			formFilter: '',
			hideEmpty: true,
		});
		expect(hidden.groups.map((g) => g.form)).toEqual(['Ignem', 'Vim']);
		expect(hidden.groups[0]?.totalSpells).toBe(2);
		expect(hidden.groups[0]?.techniques.map((t) => t.stats.code)).toEqual([
			'CrIg',
			'ReIg',
		]);
		expect(hidden.groups[1]?.totalSpells).toBe(1);
		expect(hidden.groups[1]?.techniques.map((t) => t.stats.code)).toEqual([
			'ReVi',
		]);
		expect(hidden.unresolved.map((s) => s.displayName)).toEqual([
			'Missing Homebrew Spell',
		]);

		// Hide empty OFF: all 10 top-level Forms, each with all 5 Technique headers
		const allVisible = groupSpellsByForm(derived, 0, {
			query: '',
			techFilter: '',
			formFilter: '',
			hideEmpty: false,
		});
		expect(allVisible.groups.map((g) => g.form)).toEqual([...FORMS]);
		for (const group of allVisible.groups) {
			expect(group.techniques.map((t) => t.stats.technique)).toEqual([
				...TECHNIQUES,
			]);
		}

		// Filter by Technique + Hide empty OFF: all 10 Forms, 1 Technique each
		const creoOnly = groupSpellsByForm(derived, 0, {
			query: '',
			techFilter: 'Creo',
			formFilter: '',
			hideEmpty: false,
		});
		expect(creoOnly.groups).toHaveLength(10);
		expect(
			creoOnly.groups.every(
				(g) =>
					g.techniques.length === 1 && g.techniques[0]?.stats.technique === 'Creo',
			),
		).toBe(true);
		expect(creoOnly.unresolved).toHaveLength(0);

		// Search query with Hide empty OFF matches empty TeFo codes like "InAn"
		const queryEmptyTeFo = groupSpellsByForm(derived, 0, {
			query: 'InAn',
			techFilter: '',
			formFilter: '',
			hideEmpty: false,
		});
		expect(queryEmptyTeFo.groups.map((g) => g.form)).toEqual(['Animal']);
		expect(queryEmptyTeFo.groups[0]?.techniques.map((t) => t.stats.code)).toEqual(
			['InAn'],
		);
		expect(queryEmptyTeFo.groups[0]?.totalSpells).toBe(0);

		// Same query with Hide empty ON returns no matching spells
		const queryHidden = groupSpellsByForm(derived, 0, {
			query: 'InAn',
			techFilter: '',
			formFilter: '',
			hideEmpty: true,
		});
		expect(queryHidden.groups).toHaveLength(0);
	});
});
