import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../../src/domain/character/defaults';
import {
	computeAuraModifier,
	computeBurden,
	computeCharacterDerived,
	computeEncumbrance,
	computeSpellCastingTotal,
	computeWoundRanges,
} from '../../src/domain/character/rules';
import {
	formatSoakSubtext,
	formatSoakTooltip,
} from '../../src/domain/character/soak';
import type {
	AbilityRef,
	ArmorRef,
	EquipmentReferenceRef,
	FlawRef,
	FormulaItemRef,
	GearRef,
	ReferenceLookup,
	SpellRef,
	ThingOfVirtueRef,
	VirtueRef,
	WeaponRef,
} from '../../src/vault/reference-types';
import { lookupKeysForRef } from '../../src/vault/wikilink';

function createMockRefs(fixtures: {
	abilities?: AbilityRef[];
	virtues?: VirtueRef[];
	flaws?: FlawRef[];
	spells?: SpellRef[];
	armor?: ArmorRef[];
	weapons?: WeaponRef[];
	gear?: GearRef[];
	formulae?: FormulaItemRef[];
	thingsOfVirtue?: ThingOfVirtueRef[];
	equipmentReferences?: EquipmentReferenceRef[];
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
		getAbility: (ref) => findByRef(fixtures.abilities, ref),
		getVirtue: (ref) => findByRef(fixtures.virtues, ref),
		getFlaw: (ref) => findByRef(fixtures.flaws, ref),
		getSpell: (ref) => findByRef(fixtures.spells, ref),
		getGuideline: () => undefined,
		getArmor: (ref) => findByRef(fixtures.armor, ref),
		getWeapon: (ref) => findByRef(fixtures.weapons, ref),
		getGear: (ref) => findByRef(fixtures.gear, ref),
		getFormulaItem: (ref) => findByRef(fixtures.formulae, ref),
		getThingOfVirtue: (ref) => findByRef(fixtures.thingsOfVirtue, ref),
		getEquipmentReference: (ref) =>
			findByRef(fixtures.equipmentReferences, ref),
		listAbilities: () => fixtures.abilities ?? [],
		listVirtues: () => fixtures.virtues ?? [],
		listFlaws: () => fixtures.flaws ?? [],
		listSpells: () => fixtures.spells ?? [],
		listGuidelines: () => [],
		listArmor: () => fixtures.armor ?? [],
		listWeapons: () => fixtures.weapons ?? [],
		listGear: () => fixtures.gear ?? [],
		listFormulaItems: () => fixtures.formulae ?? [],
		listThingsOfVirtue: () => fixtures.thingsOfVirtue ?? [],
		listEquipmentReferences: () => fixtures.equipmentReferences ?? [],
	};
}

describe('Ars Magica derived character rules', () => {
	it('computes Size-adjusted wound ranges and wound + fatigue penalties', () => {
		expect(computeWoundRanges(0)).toEqual({
			step: 5,
			light: '1–5',
			medium: '6–10',
			heavy: '11–15',
			incapacitated: '16–20',
			dead: '21+',
		});
		expect(computeWoundRanges(1)).toEqual({
			step: 6,
			light: '1–6',
			medium: '7–12',
			heavy: '13–18',
			incapacitated: '19–24',
			dead: '25+',
		});
		expect(computeWoundRanges(-2)).toEqual({
			step: 3,
			light: '1–3',
			medium: '4–6',
			heavy: '7–9',
			incapacitated: '10–12',
			dead: '13+',
		});

		const ch = createDefaultCharacter({ name: 'Test' });
		ch.status.wounds = { light: 2, medium: 1, heavy: 0, incapacitated: 0 };
		ch.status.fatigueLevel = 1;
		ch.status.longTermFatigue = 3; // Tired (-3), overrides short-term level 1

		const derived = computeCharacterDerived(ch, createMockRefs({}), {
			linkedData: {},
		});
		expect(derived.wounds.penalty).toBe(-5);
		expect(derived.fatigue.effectiveLevel).toBe(3);
		expect(derived.fatigue.label).toBe('Tired');
		expect(derived.fatigue.penalty).toBe(-3);
		expect(derived.totalPenalty).toBe(-8);
	});

	it('computes Burden and Encumbrance accurately including negative Strength', () => {
		expect(computeBurden(0)).toBe(0);
		expect(computeBurden(1)).toBe(1);
		expect(computeBurden(3)).toBe(2);
		expect(computeBurden(4)).toBe(3);
		expect(computeBurden(6)).toBe(3);
		expect(computeBurden(7)).toBe(4);
		expect(computeBurden(10)).toBe(4);

		expect(computeEncumbrance(0, -2)).toBe(0);
		expect(computeEncumbrance(3, 2)).toBe(1);
		expect(computeEncumbrance(3, 4)).toBe(0);
		expect(computeEncumbrance(3, 0)).toBe(3);
		expect(computeEncumbrance(3, -1)).toBe(3); // DE p. 403: Str <= 0 -> Encumbrance = Burden
	});

	it('applies Affinity and Puissant virtues and tallies virtue/flaw points', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Affinity-with-Art.md',
					basename: 'Affinity-with-Art',
					name: 'Affinity with Art',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
				{
					path: 'virtues/Puissant-Ability.md',
					basename: 'Puissant-Ability',
					name: 'Puissant Ability',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Puissant-Art.md',
					basename: 'Puissant-Art',
					name: 'Puissant Art',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
			],
			flaws: [
				{
					path: 'flaws/Blatant-Gift.md',
					basename: 'Blatant-Gift',
					name: 'Blatant Gift',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Major',
					types: ['Hermetic'],
					properties: [],
				},
			],
			abilities: [
				{
					path: 'abilities/Finesse.md',
					basename: 'Finesse',
					name: 'Finesse',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Arcane',
					specialties: ['targeting'],
					untrained: false,
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Ignatius' });
		ch.virtues = [
			{ ref: '[[Affinity-with-Art]]', target: 'Ignem' },
			{ ref: '[[Puissant-Art]]', target: 'Ignem' },
			{ ref: '[[Puissant-Ability]]', target: 'Finesse' },
		];
		ch.flaws = [{ ref: '[[Blatant-Gift]]' }];
		ch.abilities = [{ ref: '[[Finesse]]', xp: 15 }]; // Base 2 + Puissant 2 = 4
		ch.arts.Ignem = { xp: 37 }; // 37 * 1.5 = 56 -> Base 10 + Puissant 3 = 13

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(derived.virtuePoints).toBe(3);
		expect(derived.flawPoints).toBe(3);

		expect(derived.abilities[0]?.baseScore).toBe(2);
		expect(derived.abilities[0]?.puissantBonus).toBe(2);
		expect(derived.abilities[0]?.effectiveScore).toBe(4);

		expect(derived.arts.Ignem.hasAffinity).toBe(true);
		expect(derived.arts.Ignem.baseScore).toBe(10);
		expect(derived.arts.Ignem.puissantBonus).toBe(3);
		expect(derived.arts.Ignem.effectiveScore).toBe(13);
	});

	it('computes Soak, Combat Load, Weapon combat stats, Hermetic totals, and Spell Casting Totals', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Single-Weapon.md',
					basename: 'Single-Weapon',
					name: 'Single Weapon',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: ['long sword'],
					untrained: false,
				},
				{
					path: 'abilities/Parma-Magica.md',
					basename: 'Parma-Magica',
					name: 'Parma Magica',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Arcane',
					specialties: ['Ignem'],
					untrained: false,
				},
				{
					path: 'abilities/Magic-Theory.md',
					basename: 'Magic-Theory',
					name: 'Magic Theory',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Arcane',
					specialties: ['inventing spells'],
					untrained: false,
				},
				{
					path: 'abilities/Artes-Liberales.md',
					basename: 'Artes-Liberales',
					name: 'Artes Liberales',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Academic',
					specialties: ['ritual magic'],
					untrained: false,
				},
				{
					path: 'abilities/Philosophiae.md',
					basename: 'Philosophiae',
					name: 'Philosophiae',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Academic',
					specialties: ['ritual magic'],
					untrained: false,
				},
			],
			armor: [
				{
					path: 'equipment/armor/Chain-Mail.md',
					basename: 'Chain-Mail',
					name: 'Chain Mail',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Body Armor',
					partialProt: 6,
					partialLoad: 4,
					fullProt: 9,
					fullLoad: 6,
					perceptionPenalty: null,
					cost: 'Expensive',
					animalOnly: false,
					source: 'Definitive Edition',
				},
			],
			weapons: [
				{
					path: 'equipment/melee-weapons/Long-Sword.md',
					basename: 'Long-Sword',
					name: 'Long Sword',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 2,
					atk: 4,
					dfn: 1,
					dam: 6,
					range: null,
					strength: 0,
					load: 1,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
			],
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
		ch.characteristics.int.score = 3;
		ch.characteristics.str.score = 1;
		ch.characteristics.sta.score = 2;
		ch.characteristics.dex.score = 1;
		ch.characteristics.qik.score = 1;

		ch.abilities = [
			{ ref: '[[Single-Weapon]]', xp: 30 }, // Score 3
			{ ref: '[[Parma-Magica]]', xp: 15 }, // Score 2
			{ ref: '[[Magic-Theory]]', xp: 50 }, // Score 4
			{ ref: '[[Artes-Liberales]]', xp: 5 }, // Score 1
			{ ref: '[[Philosophiae]]', xp: 15 }, // Score 2
		];
		ch.arts.Creo = { xp: 55 }; // 10
		ch.arts.Rego = { xp: 15 }; // 5
		ch.arts.Ignem = { xp: 120 }; // 15
		ch.arts.Vim = { xp: 55 }; // 10

		ch.equipment.armor = [
			{ ref: '[[Chain-Mail]]', coverage: 'partial', equipped: true }, // Prot 6, Load 4
		];
		ch.equipment.weapons = [{ ref: '[[Long-Sword]]', equipped: true }]; // Load 1
		ch.equipment.miscLoad = 0;

		ch.spells = [
			{
				ref: '[[Ball-of-Abysmal-Flame]]',
				masteryXp: 5, // Mastery 1
				masteryAbilities: ['Fast Casting'],
			},
			{
				ref: '[[Aegis-of-the-Hearth]]',
				masteryXp: 0,
				masteryAbilities: [],
			},
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Load = 4 + 1 = 5 -> Burden 3 -> Encumbrance = 3 - Str(1) = 2
		// Combat Load = 5 - (4 + 1) = 0 -> Combat Burden 0 -> Combat Encumbrance 0
		expect(derived.combat.armorProtection).toBe(6);
		expect(derived.combat.soak).toBe(8); // Sta 2 + Prot 6
		expect(derived.combat.totalLoad).toBe(5);
		expect(derived.combat.burden).toBe(3);
		expect(derived.combat.encumbrance).toBe(2);
		expect(derived.combat.combatLoad).toBe(0);
		expect(derived.combat.combatBurden).toBe(0);
		expect(derived.combat.combatEncumbrance).toBe(0);

		// Long Sword: Init = Qik(1) + 2 - Enc(2) = 1; Atk = Dex(1) + 3 + 4 = 8; Dfn = Qik(1) + 3 + 1 = 5; Dam = Str(1) + 6 = 7
		expect(derived.weapons[0]?.init).toBe(1);
		expect(derived.weapons[0]?.atk).toBe(8);
		expect(derived.weapons[0]?.dfn).toBe(5);
		expect(derived.weapons[0]?.dam).toBe(7);
		expect(derived.weapons[0]?.meetsStrengthReq).toBe(true);

		// Hermetic totals
		expect(derived.hermetic.magicResistance).toBe(10); // Parma 2 * 5
		expect(derived.hermetic.basicLabTotal).toBe(7); // Int 3 + Magic Theory 4

		// Ball of Abysmal Flame: Cr(10) + Ig(15) + Sta(2) - Enc(2) + Mastery(1) = 26
		expect(derived.spells[0]?.masteryScore).toBe(1);
		expect(derived.spells[0]?.baseCastingTotal).toBe(26);

		// Aegis of the Hearth (Ritual, ReVi with Cr req -> min(Re 5, Cr 10) = 5):
		// 5 + Vi(10) + Sta(2) - Enc(2) + Mastery(0) + AL(1) + Phil(2) = 18
		expect(derived.spells[1]?.techniqueScore).toBe(5);
		expect(derived.spells[1]?.baseCastingTotal).toBe(18);
	});

	it('supports wikilinked Ability targets, missing-target flags, and Deficient Technique/Form halving', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Affinity-with-Ability.md',
					basename: 'Affinity-with-Ability',
					name: 'Affinity with Ability',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Puissant-Ability.md',
					basename: 'Puissant-Ability',
					name: 'Puissant Ability',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Deft-Form.md',
					basename: 'Deft-Form',
					name: 'Deft Form',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
			],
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
				{
					path: 'flaws/Blatant-Gift.md',
					basename: 'Blatant-Gift',
					name: 'Blatant Gift',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Major',
					types: ['Hermetic'],
					properties: [],
				},
			],
			abilities: [
				{
					path: 'abilities/Single-Weapon.md',
					basename: 'Single-Weapon',
					name: 'Single Weapon',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: ['long sword'],
					untrained: false,
				},
			],
			spells: [
				{
					path: 'spells/Obliteration-of-Flames.md',
					basename: 'Obliteration-of-Flames',
					name: 'Obliteration of Flames',
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Perdo',
					form: 'Ignem',
					arts: 'PeIg',
					level: 20,
					isGeneral: false,
					techniqueRequisites: [],
					formRequisites: [],
					range: 'Voice',
					duration: 'Momentary',
					target: 'Individual',
					ritual: false,
					baseLevel: 10,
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
					form: 'Vim',
					arts: 'ReVi',
					level: 15,
					isGeneral: false,
					techniqueRequisites: [],
					formRequisites: ['Ignem'],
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
			],
		});

		const ch = createDefaultCharacter({ name: 'Lucius' });
		ch.characteristics.sta.score = 2;
		ch.virtues = [
			{
				ref: '[[Affinity-with-Ability]]',
				target: '[[Single-Weapon|Single Weapon]]',
			},
			{ ref: '[[Puissant-Ability]]', target: '[[Single-Weapon]]' },
			{ ref: '[[Deft-Form]]' }, // Unselected Form
		];
		ch.flaws = [
			{ ref: '[[Deficient-Technique]]', target: 'Perdo' },
			{ ref: '[[Deficient-Form]]', target: 'Ignem' },
			{ ref: '[[Blatant-Gift]]' },
		];
		ch.abilities = [{ ref: '[[Single-Weapon]]', xp: 20 }]; // 20 * 1.5 = 30 -> Base 3 + Puissant 2 = 5
		ch.arts.Perdo = { xp: 55 }; // Score 10 (unhalved)
		ch.arts.Rego = { xp: 55 }; // Score 10
		ch.arts.Ignem = { xp: 55 }; // Score 10 (unhalved)
		ch.arts.Vim = { xp: 55 }; // Score 10
		ch.spells = [
			{
				ref: '[[Obliteration-of-Flames]]',
				masteryXp: 5, // Mastery 1
				masteryAbilities: [],
			},
			{
				ref: '[[Ward-Against-Flames]]',
				masteryXp: 0,
				masteryAbilities: [],
			},
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Ability wikilink targets apply Affinity + Puissant and expose clickable link metadata
		expect(derived.abilities[0]?.hasAffinity).toBe(true);
		expect(derived.abilities[0]?.baseScore).toBe(3);
		expect(derived.abilities[0]?.puissantBonus).toBe(2);
		expect(derived.abilities[0]?.effectiveScore).toBe(5);
		expect(derived.virtues[0]?.targetKind).toBe('ability');
		expect(derived.virtues[0]?.targetDisplayLabel).toBe('Single Weapon');
		expect(derived.virtues[0]?.targetLinkRef).toBe(
			'[[Single-Weapon|Single Weapon]]',
		);
		expect(derived.virtues[0]?.isTargetMissing).toBe(false);

		// Unselected Deft Form is flagged; non-parameterized Blatant Gift is not
		expect(derived.virtues[2]?.targetKind).toBe('form');
		expect(derived.virtues[2]?.isTargetMissing).toBe(true);
		expect(derived.flaws[2]?.targetKind).toBe('text');
		expect(derived.flaws[2]?.isTargetMissing).toBe(false);

		// Deficient Arts are flagged while scores remain unhalved
		expect(derived.arts.Perdo.isDeficient).toBe(true);
		expect(derived.arts.Perdo.effectiveScore).toBe(10);
		expect(derived.arts.Ignem.isDeficient).toBe(true);
		expect(derived.arts.Ignem.effectiveScore).toBe(10);
		expect(derived.arts.Rego.isDeficient).toBe(false);

		// PeIg hits both Deficient Perdo and Deficient Ignem -> strictly stacked DE halving (÷ 4)
		// Unhalved: Pe(10) + Ig(10) + Sta(2) + Mastery(1) = 23 -> floor(23 / 4) = 5
		expect(derived.spells[0]?.isDeficient).toBe(true);
		expect(derived.spells[0]?.deficientArts).toEqual(['Perdo', 'Ignem']);
		expect(derived.spells[0]?.unhalvedBaseCastingTotal).toBe(23);
		expect(derived.spells[0]?.baseCastingTotal).toBe(5);
		// With Aura +4: floor((23 + 4) / 4) = 6
		expect(computeSpellCastingTotal(derived.spells[0]!, 4)).toBe(6);

		// ReVi with Ignem requisite -> also deficient due to requisite
		// Unhalved: Re(10) + min(Vi 10, Ig 10) + Sta(2) = 22 -> floor(22 / 2) = 11
		expect(derived.spells[1]?.isDeficient).toBe(true);
		expect(derived.spells[1]?.deficientArts).toEqual(['Ignem']);
		expect(derived.spells[1]?.baseCastingTotal).toBe(11);
	});

	it('applies Great and Poor Characteristic modifiers, enforces prerequisites and 2-stack cap, and propagates to totals', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Great-Characteristic.md',
					basename: 'Great-Characteristic',
					name: 'Great Characteristic',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
			],
			flaws: [
				{
					path: 'flaws/Poor-Characteristic.md',
					basename: 'Poor-Characteristic',
					name: 'Poor Characteristic',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'flaws/Poor-Student.md',
					basename: 'Poor-Student',
					name: 'Poor Student',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Aurelia' });
		ch.characteristics.int.score = 3; // Qualifies for Great Characteristic (up to 2x -> +5)
		ch.characteristics.sta.score = 2; // Does NOT qualify for Great Characteristic (< +3)
		ch.characteristics.str.score = -3; // Qualifies for Poor Characteristic (1x -> -4)
		ch.characteristics.pre.score = -2; // Does NOT qualify for Poor Characteristic (> -3)

		ch.virtues = [
			{ ref: '[[Great-Characteristic]]', target: 'Intelligence' },
			{ ref: '[[Great-Characteristic]]', target: 'Intelligence' },
			{ ref: '[[Great-Characteristic]]', target: 'Intelligence' }, // 3rd exceeds max 2
			{ ref: '[[Great-Characteristic]]', target: 'Stamina' }, // Unmet prerequisite (+2 < +3)
		];
		ch.flaws = [
			{ ref: '[[Poor-Characteristic]]', target: 'Strength' },
			{ ref: '[[Poor-Characteristic]]', target: 'Presence' }, // Unmet prerequisite (-2 > -3)
			{ ref: '[[Poor-Student]]' }, // Unrelated "Poor" flaw
		];
		ch.equipment.miscLoad = 1; // Burden 1 -> Str <= 0 -> Encumbrance = Burden = 1 (DE p. 403)

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Intelligence: base +3 + 2 (capped at 2 stacks) = +5
		expect(derived.characteristics.int).toMatchObject({
			baseScore: 3,
			virtueFlawBonus: 2,
			effectiveScore: 5,
		});
		expect(derived.virtues[0]?.prerequisiteWarning).toBeUndefined();
		expect(derived.virtues[1]?.prerequisiteWarning).toBeUndefined();
		expect(derived.virtues[2]?.prerequisiteWarning).toBe(
			'Maximum 2 per characteristic',
		);

		// Stamina: prerequisite unmet -> stays +2 with warning
		expect(derived.characteristics.sta).toMatchObject({
			baseScore: 2,
			virtueFlawBonus: 0,
			effectiveScore: 2,
		});
		expect(derived.virtues[3]?.prerequisiteWarning).toBe(
			'Requires +3 or higher',
		);

		// Strength: base -3 - 1 = -4
		expect(derived.characteristics.str).toMatchObject({
			baseScore: -3,
			virtueFlawBonus: -1,
			effectiveScore: -4,
		});
		expect(derived.flaws[0]?.prerequisiteWarning).toBeUndefined();

		// Presence: prerequisite unmet -> stays -2 with warning
		expect(derived.characteristics.pre).toMatchObject({
			baseScore: -2,
			virtueFlawBonus: 0,
			effectiveScore: -2,
		});
		expect(derived.flaws[1]?.prerequisiteWarning).toBe('Requires -3 or lower');

		// Poor Student is unaffected
		expect(derived.flaws[2]?.prerequisiteWarning).toBeUndefined();

		// Effective scores propagate to derived totals
		expect(derived.hermetic.basicLabTotal).toBe(5); // Int 5 + Magic Theory 0
		expect(derived.combat.soak).toBe(2); // Sta 2 + Armor 0
		expect(derived.combat.encumbrance).toBe(1); // DE p. 403: Str(-4) <= 0 -> Encumbrance = Burden(1)
	});

	it('computes per-Form Magic Resistance from Parma Magica, Puissant bonuses, Form scores, and Deficient Form exclusion', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Parma-Magica.md',
					basename: 'Parma-Magica',
					name: 'Parma Magica',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Arcane',
					specialties: ['Ignem', 'Mentem'],
					untrained: false,
				},
			],
			virtues: [
				{
					path: 'virtues/Puissant-Ability.md',
					basename: 'Puissant-Ability',
					name: 'Puissant Ability',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Puissant-Art.md',
					basename: 'Puissant-Art',
					name: 'Puissant Art',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
			],
			flaws: [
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

		const ch = createDefaultCharacter({ name: 'Verus' });
		ch.virtues = [
			{ ref: '[[Puissant-Ability]]', target: '[[Parma-Magica]]' },
			{ ref: '[[Puissant-Art]]', target: 'Ignem' },
		];
		ch.flaws = [{ ref: '[[Deficient-Form]]', target: 'Aquam' }];
		ch.abilities = [
			{ ref: '[[Parma-Magica]]', xp: 15, specialty: 'Ignem' }, // Base 2 + Puissant 2 = 4 -> Base MR 20
		];
		ch.arts.Ignem = { xp: 55 }; // Base 10 + Puissant 3 = 13
		ch.arts.Aquam = { xp: 55 }; // Base 10 (Deficient Form does NOT halve Magic Resistance)
		ch.arts.Vim = { xp: 15 }; // Base 5

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		expect(derived.magicResistance.parmaScore).toBe(4);
		expect(derived.magicResistance.parmaBase).toBe(20);
		expect(derived.magicResistance.parmaSpecialty).toBe('Ignem');
		expect(derived.magicResistance.parmaSpecialtyForm).toBe('Ignem');
		expect(derived.hermetic.magicResistance).toBe(20);

		// Ignem: Parma (20) + Ignem (13) + Specialty (5) = 38
		expect(derived.magicResistance.forms.Ignem).toEqual({
			form: 'Ignem',
			formScore: 13,
			parmaResistance: 20,
			specialtyBonus: 5,
			total: 38,
		});
		// Aquam (Deficient): Parma (20) + unhalved Aquam (10) = 30
		expect(derived.magicResistance.forms.Aquam).toEqual({
			form: 'Aquam',
			formScore: 10,
			parmaResistance: 20,
			specialtyBonus: 0,
			total: 30,
		});
		// Vim: Parma (20) + Vim (5) = 25
		expect(derived.magicResistance.forms.Vim.total).toBe(25);
		// Animal (0 XP): Parma (20) + 0 = 20
		expect(derived.magicResistance.forms.Animal.total).toBe(20);
	});

	it('handles phrased/wikilinked Form specialties, non-Form/ambiguous specialties, and zero Parma Magica', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Parma-Magica.md',
					basename: 'Parma-Magica',
					name: 'Parma Magica',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Arcane',
					specialties: [],
					untrained: false,
				},
			],
		});

		// Phrased Form specialty ("protection from Mentem")
		const phrased = createDefaultCharacter({ name: 'Titus' });
		phrased.abilities = [
			{ ref: '[[Parma-Magica]]', xp: 5, specialty: 'protection from Mentem' },
		]; // Score 1 -> Base 5
		phrased.arts.Mentem = { xp: 21 }; // Score 6
		const phrasedDerived = computeCharacterDerived(phrased, refs, {
			linkedData: {},
		});
		expect(phrasedDerived.magicResistance.parmaSpecialtyForm).toBe('Mentem');
		expect(phrasedDerived.magicResistance.forms.Mentem.specialtyBonus).toBe(5);
		expect(phrasedDerived.magicResistance.forms.Mentem.total).toBe(16); // 5 + 6 + 5

		// Non-Form specialty ("Faerie") -> situational note only, no Form +5
		const nonForm = createDefaultCharacter({ name: 'Merinita Magus' });
		nonForm.abilities = [
			{ ref: '[[Parma-Magica]]', xp: 15, specialty: 'Faerie' },
		]; // Score 2 -> Base 10
		nonForm.arts.Imaginem = { xp: 10 }; // Score 4
		const nonFormDerived = computeCharacterDerived(nonForm, refs, {
			linkedData: {},
		});
		expect(nonFormDerived.magicResistance.parmaSpecialty).toBe('Faerie');
		expect(nonFormDerived.magicResistance.parmaSpecialtyForm).toBeNull();
		expect(nonFormDerived.magicResistance.forms.Imaginem.specialtyBonus).toBe(0);
		expect(nonFormDerived.magicResistance.forms.Imaginem.total).toBe(14);

		// Ambiguous multi-Form specialty ("Ignem and Auram") -> situational note only
		const multiForm = createDefaultCharacter({ name: 'Dual' });
		multiForm.abilities = [
			{ ref: '[[Parma-Magica]]', xp: 15, specialty: 'Ignem and Auram' },
		];
		const multiDerived = computeCharacterDerived(multiForm, refs, {
			linkedData: {},
		});
		expect(multiDerived.magicResistance.parmaSpecialty).toBe('Ignem and Auram');
		expect(multiDerived.magicResistance.parmaSpecialtyForm).toBeNull();
		expect(multiDerived.magicResistance.forms.Ignem.specialtyBonus).toBe(0);
		expect(multiDerived.magicResistance.forms.Auram.specialtyBonus).toBe(0);

		// Zero Parma Magica -> Form resistance still applies, specialty ignored
		const apprentice = createDefaultCharacter({ name: 'Apprentice' });
		apprentice.abilities = [
			{ ref: '[[Parma-Magica]]', xp: 0, specialty: 'Ignem' },
		];
		apprentice.arts.Ignem = { xp: 15 }; // Score 5
		const apprenticeDerived = computeCharacterDerived(apprentice, refs, {
			linkedData: {},
		});
		expect(apprenticeDerived.magicResistance.parmaScore).toBe(0);
		expect(apprenticeDerived.magicResistance.parmaBase).toBe(0);
		expect(apprenticeDerived.magicResistance.parmaSpecialty).toBeUndefined();
		expect(apprenticeDerived.magicResistance.parmaSpecialtyForm).toBeNull();
		expect(apprenticeDerived.magicResistance.forms.Ignem).toEqual({
			form: 'Ignem',
			formScore: 5,
			parmaResistance: 0,
			specialtyBonus: 0,
			total: 5,
		});
	});

	it('computes ArM5 Realm Interaction Table aura modifiers accurately across all alignments and aura types', () => {
		// Magic alignment
		expect(computeAuraModifier(4, 'Magic', 'Magic')).toBe(4);
		expect(computeAuraModifier(4, 'Faerie', 'Magic')).toBe(2);
		expect(computeAuraModifier(3, 'Faerie', 'Magic')).toBe(1); // floor(3/2)
		expect(computeAuraModifier(1, 'Faerie', 'Magic')).toBe(0); // floor(1/2)
		expect(computeAuraModifier(3, 'Divine', 'Magic')).toBe(-9);
		expect(computeAuraModifier(3, 'Infernal', 'Magic')).toBe(-3);

		// Faerie alignment
		expect(computeAuraModifier(4, 'Magic', 'Faerie')).toBe(2);
		expect(computeAuraModifier(3, 'Magic', 'Faerie')).toBe(1); // floor(3/2)
		expect(computeAuraModifier(4, 'Faerie', 'Faerie')).toBe(4);
		expect(computeAuraModifier(3, 'Divine', 'Faerie')).toBe(-12);
		expect(computeAuraModifier(3, 'Infernal', 'Faerie')).toBe(-6);

		// Divine alignment
		expect(computeAuraModifier(4, 'Magic', 'Divine')).toBe(0);
		expect(computeAuraModifier(4, 'Faerie', 'Divine')).toBe(0);
		expect(computeAuraModifier(4, 'Divine', 'Divine')).toBe(4);
		expect(computeAuraModifier(4, 'Infernal', 'Divine')).toBe(0);

		// Infernal alignment (DE p. 410 / p. 545: Faerie aura is -1x, not -2x)
		expect(computeAuraModifier(3, 'Magic', 'Infernal')).toBe(-3);
		expect(computeAuraModifier(3, 'Faerie', 'Infernal')).toBe(-3);
		expect(computeAuraModifier(3, 'Divine', 'Infernal')).toBe(-15);
		expect(computeAuraModifier(3, 'Infernal', 'Infernal')).toBe(3);

		// Mundane alignment always yields 0
		expect(computeAuraModifier(5, 'Magic', 'Mundane')).toBe(0);
		expect(computeAuraModifier(5, 'Faerie', 'Mundane')).toBe(0);
		expect(computeAuraModifier(5, 'Divine', 'Mundane')).toBe(0);
		expect(computeAuraModifier(5, 'Infernal', 'Mundane')).toBe(0);

		// Zero, negative, fractional, and non-finite inputs produce +0 (never -0)
		expect(Object.is(computeAuraModifier(0, 'Divine', 'Magic'), 0)).toBe(true);
		expect(Object.is(computeAuraModifier(-3, 'Divine', 'Magic'), 0)).toBe(true);
		expect(computeAuraModifier(Number.NaN, 'Magic', 'Magic')).toBe(0);
		expect(computeAuraModifier(3.9, 'Infernal', 'Magic')).toBe(-3);

		// Integration with computeSpellCastingTotal (including negative modifiers and Deficient Art halving)
		const normalSpell = { unhalvedBaseCastingTotal: 20, isDeficient: false };
		const deficientSpell = { unhalvedBaseCastingTotal: 20, isDeficient: true };
		const divinePenalty = computeAuraModifier(3, 'Divine', 'Magic'); // -9
		expect(computeSpellCastingTotal(normalSpell, divinePenalty)).toBe(11);
		expect(computeSpellCastingTotal(deficientSpell, divinePenalty)).toBe(5); // floor((20 - 9) / 2)
	});

	it('derives spontaneous casting traits, Penetration, and ceremonial XP eligibility from Virtues, Flaws, and Abilities', () => {
		const ch = createDefaultCharacter({ name: 'Diedne Magus' });
		ch.abilities = [
			{ ref: '[[Artes-Liberales]]', xp: 2 }, // < 5 XP -> score 0, but has XP > 0!
			{ ref: '[[Penetration]]', xp: 15 }, // score 2
		];
		ch.virtues = [
			{ ref: '[[Diedne-Magic]]' },
			{ ref: '[[Life-Linked-Spontaneous-Magic]]' },
			{ ref: '[[Faerie-Raised-Magic]]' },
			{ ref: '[[Cautious-Sorcerer]]' },
			{ ref: '[[Quiet-Magic]]' },
			{ ref: '[[Quiet-Magic]]' },
			{ ref: '[[Subtle-Magic]]' },
			{ ref: '[[Deft-Form]]', target: 'Ignem' },
			{ ref: '[[Mystical-Choreography]]' },
			{ ref: '[[Minor-Magical-Focus]]', target: 'flames' },
			{ ref: '[[Cyclic-Magic-positive|Cyclic Magic (positive)]]' },
			{ ref: '[[Special-Circumstances]]' },
		];
		ch.flaws = [
			{ ref: '[[Difficult-Spontaneous-Magic]]' },
			{ ref: '[[Weak-Spontaneous-Magic]]' },
			{ ref: '[[Ceremonial-Spontaneous-Magic]]' },
			{ ref: '[[Unpredictable-Magic]]' },
			{ ref: '[[Short-Ranged-Magic]]' },
			{ ref: '[[Cyclic-Magic-negative|Cyclic Magic (negative)]]' },
			{ ref: '[[Deleterious-Circumstances]]' },
			{ ref: '[[Chaotic-Magic]]' },
		];

		const derived = computeCharacterDerived(ch, createMockRefs({}), {
			linkedData: {},
		});

		expect(derived.hermetic.artesLiberales).toBe(0);
		expect(derived.hermetic.hasArtesLiberalesXp).toBe(true);
		expect(derived.hermetic.hasPhilosophiaeXp).toBe(false);
		expect(derived.hermetic.penetration).toBe(2);

		expect(derived.castingTraits).toMatchObject({
			diedneMagic: true,
			difficultSpontaneous: true,
			weakSpontaneous: true,
			ceremonialSpontaneous: true,
			lifeLinkedSpontaneous: true,
			spellImprovisation: true,
			unpredictableMagic: true,
			cautiousSorcerer: true,
			quietMagicCount: 2,
			subtleMagic: true,
			deftForms: ['Ignem'],
			mysticalChoreography: true,
			shortRangedMagic: true,
			hasMagicalFocus: true,
			magicalFocusLabel: 'flames',
			cyclicMagicPositive: true,
			cyclicMagicNegative: true,
			specialCircumstances: true,
			deleteriousCircumstances: true,
			chaoticMagic: true,
		});
	});

	it('resolves General spell levels from SpellEntry and tags all spells above Level 50 as rituals', () => {
		const refs = createMockRefs({
			spells: [
				{
					path: 'spells/Demons-Eternal-Oblivion.md',
					basename: 'Demons-Eternal-Oblivion',
					name: "Demon's Eternal Oblivion",
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Perdo',
					form: 'Vim',
					arts: 'PeVi',
					level: null,
					isGeneral: true,
					techniqueRequisites: [],
					formRequisites: [],
					range: 'Voice',
					duration: 'Momentary',
					target: 'Individual',
					ritual: false,
					baseLevel: null,
					rangeMagnitude: 2,
					durationMagnitude: 0,
					targetMagnitude: 0,
					additionalMagnitudes: 0,
					totalMagnitudes: 2,
					guideline: null,
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Marius' });
		ch.characteristics.sta.score = 2;
		ch.abilities = [
			{ ref: '[[Artes-Liberales]]', xp: 5 }, // Score 1
			{ ref: '[[Philosophiae]]', xp: 15 }, // Score 2
		];
		ch.arts.Perdo = { xp: 55 }; // Score 10
		ch.arts.Vim = { xp: 55 }; // Score 10
		ch.spells = [
			{
				ref: '[[Demons-Eternal-Oblivion]]',
				level: 20,
				masteryXp: 0,
				masteryAbilities: [],
			},
			{
				ref: '[[Demons-Eternal-Oblivion]]',
				level: 55,
				masteryXp: 0,
				masteryAbilities: [],
			},
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });
		const [lowDeo, highDeo] = derived.spells;

		// Level 20: non-ritual, CT = 10 + 10 + 2 = 22
		expect(lowDeo?.isGeneral).toBe(true);
		expect(lowDeo?.level).toBe(20);
		expect(lowDeo?.ritual).toBe(false);
		expect(lowDeo?.baseCastingTotal).toBe(22);

		// Level 55 (> 50): auto-tagged as Ritual, CT = 10 + 10 + 2 + AL 1 + Phil 2 = 25
		expect(highDeo?.isGeneral).toBe(true);
		expect(highDeo?.level).toBe(55);
		expect(highDeo?.ritual).toBe(true);
		expect(highDeo?.baseCastingTotal).toBe(25);
	});

	it('applies Magical Focus and Potent Magic bonuses to spell Casting Totals (and recognizes Mythic Blood)', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Potent-Magic.md',
					basename: 'Potent-Magic',
					name: 'Potent Magic',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor or Major',
					costs: ['Minor', 'Major'],
					types: ['Hermetic'],
					properties: [],
				},
			],
			spells: [
				{
					path: 'spells/Pilum-of-Fire.md',
					basename: 'Pilum-of-Fire',
					name: 'Pilum of Fire',
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Creo',
					form: 'Ignem',
					arts: 'CrIg',
					level: 20,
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
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Flambeau Focus Magus' });
		ch.characteristics.sta.score = 2;
		ch.arts.Creo = { xp: 36 }; // Score 8
		ch.arts.Ignem = { xp: 78 }; // Score 12
		ch.virtues = [
			{ ref: '[[Mythic-Blood|Mythic Blood]]' },
			{ ref: '[[Potent-Magic|Potent Magic]]', cost: 'Minor', target: 'Flames' },
			{ ref: '[[Potent-Magic|Potent Magic]]', cost: 'Major', target: 'Sun' },
		];
		ch.spells = [
			{
				ref: '[[Pilum-of-Fire]]',
				magicalFocus: true,
				potentMagic: 'minor',
				masteryXp: 0,
				masteryAbilities: [],
			},
			{
				ref: '[[Pilum-of-Fire]]',
				potentMagic: 'major',
				masteryXp: 0,
				masteryAbilities: [],
			},
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(derived.castingTraits.hasMagicalFocus).toBe(true);
		expect(derived.castingTraits.potentMagic).toEqual([
			{ targetLabel: 'Flames', cost: 'Minor', bonus: 3 },
			{ targetLabel: 'Sun', cost: 'Major', bonus: 6 },
		]);

		// Focus (+min(8,12) = +8) + Minor Potent (+3) + Cr 8 + Ig 12 + Sta 2 = 33
		expect(derived.spells[0]?.magicalFocus).toBe(true);
		expect(derived.spells[0]?.magicalFocusBonus).toBe(8);
		expect(derived.spells[0]?.potentMagic).toBe('minor');
		expect(derived.spells[0]?.potentMagicBonus).toBe(3);
		expect(derived.spells[0]?.baseCastingTotal).toBe(33);

		// Major Potent (+6) only: Cr 8 + Ig 12 + 6 + Sta 2 = 28
		expect(derived.spells[1]?.magicalFocusBonus).toBe(0);
		expect(derived.spells[1]?.potentMagicBonus).toBe(6);
		expect(derived.spells[1]?.baseCastingTotal).toBe(28);
	});

	it('attaches Grog restrictionWarnings on disallowed Virtues and Flaws while keeping valid Minor/Free traits clean', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/The-Gift.md',
					basename: 'The-Gift',
					name: 'The Gift',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Free',
					types: ['Special'],
					properties: [],
				},
				{
					path: 'virtues/Hermetic-Magus.md',
					basename: 'Hermetic-Magus',
					name: 'Hermetic Magus',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Free',
					types: ['Social Status'],
					properties: [],
				},
				{
					path: 'virtues/Wealthy.md',
					basename: 'Wealthy',
					name: 'Wealthy',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Major',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Skilled-Parens.md',
					basename: 'Skilled-Parens',
					name: 'Skilled Parens',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
				{
					path: 'virtues/Warrior.md',
					basename: 'Warrior',
					name: 'Warrior',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
			],
			flaws: [
				{
					path: 'flaws/Dark-Secret.md',
					basename: 'Dark-Secret',
					name: 'Dark Secret',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['Story'],
					properties: [],
				},
				{
					path: 'flaws/Blatant-Gift.md',
					basename: 'Blatant-Gift',
					name: 'Blatant Gift',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Major',
					types: ['Hermetic'],
					properties: [],
				},
				{
					path: 'flaws/Covenfolk.md',
					basename: 'Covenfolk',
					name: 'Covenfolk',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Free',
					types: ['Social Status'],
					properties: [],
				},
				{
					path: 'flaws/Small-Frame.md',
					basename: 'Small-Frame',
					name: 'Small Frame',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
			],
		});

		const grog = createDefaultCharacter({
			name: 'Bran',
			characterType: 'Grog',
		});
		grog.virtues = [
			{ ref: '[[The-Gift|The Gift]]' },
			{ ref: '[[Hermetic-Magus|Hermetic Magus]]' },
			{ ref: '[[Wealthy]]' },
			{ ref: '[[Skilled-Parens|Skilled Parens]]' },
			{ ref: '[[Warrior]]' },
		];
		grog.flaws = [
			{ ref: '[[Dark-Secret|Dark Secret]]' },
			{ ref: '[[Blatant-Gift|Blatant Gift]]' },
			{ ref: '[[Covenfolk]]' },
			{ ref: '[[Small-Frame|Small Frame]]' },
		];

		const derived = computeCharacterDerived(grog, refs, { linkedData: {} });
		expect(derived.virtues[0]?.restrictionWarnings).toEqual([
			'Grogs may not have The Gift',
		]);
		expect(derived.virtues[1]?.restrictionWarnings).toEqual([
			'Grogs may not take Hermetic Magus',
		]);
		expect(derived.virtues[2]?.restrictionWarnings).toEqual([
			'Grogs may only take Minor Virtues and Flaws',
		]);
		expect(derived.virtues[3]?.restrictionWarnings).toEqual([
			'Grogs may not take Hermetic Virtues or Flaws',
		]);
		expect(derived.virtues[4]?.restrictionWarnings).toEqual([]);

		expect(derived.flaws[0]?.restrictionWarnings).toEqual([
			'Grogs may not take Story Flaws',
		]);
		expect(derived.flaws[1]?.restrictionWarnings).toEqual([
			'Grogs may not have The Gift',
			'Grogs may only take Minor Virtues and Flaws',
		]);
		expect(derived.flaws[2]?.restrictionWarnings).toEqual([]);
		expect(derived.flaws[3]?.restrictionWarnings).toEqual([]);
	});

	it('flags description-disallowed Virtues and Flaws (and Mythic Companion Virtues) on Grogs', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Temporal-Influence.md',
					basename: 'Temporal-Influence',
					name: 'Temporal Influence',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Devil-Child.md',
					basename: 'Devil-Child',
					name: 'Devil Child',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Free',
					types: ['Mythic Companion'],
					properties: [],
				},
				{
					path: 'virtues/Custom-Heir.md',
					basename: 'Custom-Heir',
					name: 'Custom Heir',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
					grogDisallowed: true,
				},
			],
			flaws: [
				{
					path: 'flaws/Outlaw-Leader.md',
					basename: 'Outlaw-Leader',
					name: 'Outlaw Leader',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['Social Status'],
					properties: [],
				},
				{
					path: 'flaws/Custom-Curse.md',
					basename: 'Custom-Curse',
					name: 'Custom Curse',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Minor',
					types: ['General'],
					properties: [],
					grogDisallowed: true,
				},
			],
		});

		const grog = createDefaultCharacter({
			name: 'Wat',
			characterType: 'Grog',
		});
		grog.virtues = [
			{ ref: '[[Temporal-Influence|Temporal Influence]]' },
			{ ref: '[[Devil-Child|Devil Child]]' },
			{ ref: '[[Custom-Heir|Custom Heir]]' },
		];
		grog.flaws = [
			{ ref: '[[Outlaw-Leader|Outlaw Leader]]' },
			{ ref: '[[Custom-Curse|Custom Curse]]' },
		];

		const derived = computeCharacterDerived(grog, refs, { linkedData: {} });
		expect(derived.virtues[0]?.restrictionWarnings).toEqual([
			'Grogs may not take this Virtue',
		]);
		expect(derived.virtues[1]?.restrictionWarnings).toEqual([
			'Grogs may not take Mythic Companion Virtues',
		]);
		expect(derived.virtues[2]?.restrictionWarnings).toEqual([
			'Grogs may not take this Virtue',
		]);
		expect(derived.flaws[0]?.restrictionWarnings).toEqual([
			'Grogs may not take this Flaw',
		]);
		expect(derived.flaws[1]?.restrictionWarnings).toEqual([
			'Grogs may not take this Flaw',
		]);
	});

	it('applies +1 weapon ability speciality bonus to Atk and Dfn via auto-match and explicit overrides', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Puissant-Ability.md',
					basename: 'Puissant-Ability',
					name: 'Puissant Ability',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
					targetType: 'ability',
				},
			],
			abilities: [
				{
					path: 'abilities/Single-Weapon.md',
					basename: 'Single-Weapon',
					name: 'Single Weapon',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: ['longsword', 'heater shield'],
					untrained: false,
				},
				{
					path: 'abilities/Brawl.md',
					basename: 'Brawl',
					name: 'Brawl',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: ['dagger', 'dodging'],
					untrained: true,
				},
				{
					path: 'abilities/Bows.md',
					basename: 'Bows',
					name: 'Bows',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: ['long bow'],
					untrained: false,
				},
			],
			weapons: [
				{
					path: 'equipment/melee-weapons/Long-Sword.md',
					basename: 'Long-Sword',
					name: 'Long Sword',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 2,
					atk: 4,
					dfn: 1,
					dam: 6,
					range: null,
					strength: 0,
					load: 1,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/melee-weapons/Short-Sword.md',
					basename: 'Short-Sword',
					name: 'Short Sword',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 1,
					atk: 3,
					dfn: 1,
					dam: 5,
					range: null,
					strength: -1,
					load: 1,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/melee-weapons/Dagger.md',
					basename: 'Dagger',
					name: 'Dagger',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Brawl',
					init: 0,
					atk: 2,
					dfn: 0,
					dam: 3,
					range: null,
					strength: -3,
					load: 0,
					cost: 'Inexpensive',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/missile-weapons/Long-Bow.md',
					basename: 'Long-Bow',
					name: 'Long Bow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Bows',
					init: -2,
					atk: 4,
					dfn: null,
					dam: 8,
					range: 30,
					strength: 2,
					load: 2,
					cost: 'Expensive',
					twoHanded: true,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
			],
		});

		const ch = createDefaultCharacter({
			name: 'Roland',
			characterType: 'Companion',
		});
		ch.characteristics.str.score = 2;
		ch.characteristics.dex.score = 1;
		ch.characteristics.qik.score = 1;
		ch.virtues = [
			{ ref: '[[Puissant-Ability]]', target: '[[Single-Weapon]]' },
		];
		ch.abilities = [
			{ ref: '[[Single-Weapon]]', xp: 30, specialty: 'longsword' }, // 3 + 2 Puissant = 5
			{ ref: '[[Brawl]]', xp: 15, specialty: 'daggers' }, // 2
			// No Bows ability (score 0)
		];
		ch.equipment.weapons = [
			{ ref: '[[Long-Sword]]', equipped: true }, // auto-match true -> effective 6
			{ ref: '[[Short-Sword]]', equipped: false }, // auto-match false -> effective 5
			{ ref: '[[Dagger]]', equipped: false }, // Brawl auto-match true -> effective 3
			{ ref: '[[Long-Bow]]', equipped: false, applySpecialty: true }, // score 0 -> no bonus
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Long Sword: Init = Qik(1) + 2 - Enc(0) = 3; Atk = Dex(1) + 6 + 4 = 11; Dfn = Qik(1) + 6 + 1 = 8; Dam = Str(2) + 6 = 8
		expect(derived.weapons[0]?.baseAbilityScore).toBe(5);
		expect(derived.weapons[0]?.abilityScore).toBe(6);
		expect(derived.weapons[0]?.applySpecialty).toBe(true);
		expect(derived.weapons[0]?.isSpecialtyAuto).toBe(true);
		expect(derived.weapons[0]?.specialtyBonus).toBe(1);
		expect(derived.weapons[0]?.abilitySpecialty).toBe('longsword');
		expect(derived.weapons[0]?.init).toBe(3);
		expect(derived.weapons[0]?.atk).toBe(11);
		expect(derived.weapons[0]?.dfn).toBe(8);
		expect(derived.weapons[0]?.dam).toBe(8);

		// Short Sword: does not match "longsword" -> base 5
		expect(derived.weapons[1]?.baseAbilityScore).toBe(5);
		expect(derived.weapons[1]?.abilityScore).toBe(5);
		expect(derived.weapons[1]?.applySpecialty).toBe(false);
		expect(derived.weapons[1]?.specialtyBonus).toBe(0);
		expect(derived.weapons[1]?.atk).toBe(9); // Dex(1) + 5 + 3
		expect(derived.weapons[1]?.dfn).toBe(7); // Qik(1) + 5 + 1

		// Dagger (Brawl): matches "daggers" -> base 2 + 1 = 3
		expect(derived.weapons[2]?.baseAbilityScore).toBe(2);
		expect(derived.weapons[2]?.abilityScore).toBe(3);
		expect(derived.weapons[2]?.applySpecialty).toBe(true);
		expect(derived.weapons[2]?.specialtyBonus).toBe(1);
		expect(derived.weapons[2]?.atk).toBe(6); // Dex(1) + 3 + 2
		expect(derived.weapons[2]?.dfn).toBe(4); // Qik(1) + 3 + 0

		// Long Bow (Bows 0): untrained, so explicit applySpecialty: true still gives 0 bonus
		expect(derived.weapons[3]?.baseAbilityScore).toBe(0);
		expect(derived.weapons[3]?.abilityScore).toBe(0);
		expect(derived.weapons[3]?.applySpecialty).toBe(false);
		expect(derived.weapons[3]?.specialtyBonus).toBe(0);
		expect(derived.weapons[3]?.atk).toBe(5); // Dex(1) + 0 + 4
		expect(derived.weapons[3]?.dfn).toBeNull();

		// Now flip overrides: explicitly disable Long Sword and enable Short Sword
		ch.equipment.weapons[0]!.applySpecialty = false;
		ch.equipment.weapons[1]!.applySpecialty = true;
		const overridden = computeCharacterDerived(ch, refs, { linkedData: {} });

		expect(overridden.weapons[0]?.applySpecialty).toBe(false);
		expect(overridden.weapons[0]?.isSpecialtyAuto).toBe(false);
		expect(overridden.weapons[0]?.abilityScore).toBe(5);
		expect(overridden.weapons[0]?.atk).toBe(10);
		expect(overridden.weapons[0]?.dfn).toBe(7);

		expect(overridden.weapons[1]?.applySpecialty).toBe(true);
		expect(overridden.weapons[1]?.isSpecialtyAuto).toBe(false);
		expect(overridden.weapons[1]?.abilityScore).toBe(6);
		expect(overridden.weapons[1]?.atk).toBe(10);
		expect(overridden.weapons[1]?.dfn).toBe(8);
	});

	it('applies Combat Encumbrance (from Combat Load) to Atk and Dfn while keeping Total Encumbrance for Init and Spell Casting', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Single-Weapon.md',
					basename: 'Single-Weapon',
					name: 'Single Weapon',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: [],
					untrained: false,
				},
			],
			armor: [
				{
					path: 'equipment/armor/Chain-Mail.md',
					basename: 'Chain-Mail',
					name: 'Chain Mail',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Body Armor',
					partialProt: 6,
					partialLoad: 4,
					fullProt: 9,
					fullLoad: 6,
					perceptionPenalty: null,
					cost: 'Expensive',
					animalOnly: false,
					source: 'Definitive Edition',
				},
			],
			weapons: [
				{
					path: 'equipment/melee-weapons/Long-Sword.md',
					basename: 'Long-Sword',
					name: 'Long Sword',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 2,
					atk: 4,
					dfn: 1,
					dam: 6,
					range: null,
					strength: 0,
					load: 1,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
			],
			spells: [
				{
					path: 'spells/Pilum-of-Fire.md',
					basename: 'Pilum-of-Fire',
					name: 'Pilum of Fire',
					aliases: [],
					tags: [],
					category: 'spell',
					technique: 'Creo',
					form: 'Ignem',
					arts: 'CrIg',
					level: 20,
					isGeneral: false,
					techniqueRequisites: [],
					formRequisites: [],
					range: 'Voice',
					duration: 'Momentary',
					target: 'Individual',
					ritual: false,
					baseLevel: 10,
					rangeMagnitude: 2,
					durationMagnitude: 0,
					targetMagnitude: 0,
					additionalMagnitudes: 0,
					totalMagnitudes: 2,
					guideline: null,
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Marius' });
		ch.characteristics.str.score = 1;
		ch.characteristics.sta.score = 2;
		ch.characteristics.dex.score = 1;
		ch.characteristics.qik.score = 1;
		ch.abilities = [{ ref: '[[Single-Weapon]]', xp: 30 }]; // Score 3
		ch.arts.Creo = { xp: 55 }; // 10
		ch.arts.Ignem = { xp: 55 }; // 10
		ch.spells = [
			{ ref: '[[Pilum-of-Fire]]', masteryXp: 0, masteryAbilities: [] },
		];
		ch.equipment.armor = [
			{ ref: '[[Chain-Mail]]', coverage: 'partial', equipped: true }, // Load 4
			{ ref: '[[Chain-Mail]]', coverage: 'full', equipped: false }, // Unequipped: ignored
		];
		ch.equipment.weapons = [
			{ ref: '[[Long-Sword]]', equipped: true }, // Load 1
			{ ref: '[[Long-Sword]]', equipped: false }, // Unequipped: ignored
		];
		ch.equipment.miscLoad = 4;

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Total Load = 4 + 1 + 4 = 9 -> Burden 4 -> Total Encumbrance = 4 - Str(1) = 3
		// Combat Load = 9 - (4 + 1) = 4 -> Combat Burden 3 -> Combat Encumbrance = 3 - Str(1) = 2
		expect(derived.combat.armorLoad).toBe(4);
		expect(derived.combat.weaponLoad).toBe(1);
		expect(derived.combat.miscLoad).toBe(4);
		expect(derived.combat.totalLoad).toBe(9);
		expect(derived.combat.burden).toBe(4);
		expect(derived.combat.encumbrance).toBe(3);
		expect(derived.combat.combatLoad).toBe(4);
		expect(derived.combat.combatBurden).toBe(3);
		expect(derived.combat.combatEncumbrance).toBe(2);

		// Long Sword:
		// Init uses Total Encumbrance (3): Qik(1) + 2 - 3 = 0
		// Atk uses Combat Encumbrance (2): Dex(1) + 3 + 4 - 2 = 6
		// Dfn uses Combat Encumbrance (2): Qik(1) + 3 + 1 - 2 = 3
		// Dam unaffected: Str(1) + 6 = 7
		expect(derived.weapons[0]?.init).toBe(0);
		expect(derived.weapons[0]?.atk).toBe(6);
		expect(derived.weapons[0]?.dfn).toBe(3);
		expect(derived.weapons[0]?.dam).toBe(7);

		// Spell casting still uses Total Encumbrance (3): Cr(10) + Ig(10) + Sta(2) - Enc(3) = 19
		expect(derived.spells[0]?.baseCastingTotal).toBe(19);

		// Negative Strength edge case (DE p. 403): Str <= 0 -> Combat Encumbrance = Combat Burden
		ch.characteristics.str.score = -2;
		const weakDerived = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(weakDerived.combat.burden).toBe(4);
		expect(weakDerived.combat.encumbrance).toBe(4);
		expect(weakDerived.combat.combatBurden).toBe(3);
		expect(weakDerived.combat.combatEncumbrance).toBe(3);
		expect(weakDerived.weapons[0]?.init).toBe(-1); // Qik(1) + 2 - 4
		expect(weakDerived.weapons[0]?.atk).toBe(5); // Dex(1) + 3 + 4 - 3
		expect(weakDerived.weapons[0]?.dfn).toBe(2); // Qik(1) + 3 + 1 - 3
	});

	it('computes Magus Form soak (floor(Form / 5)), respects Puissant/Deficient, and sorts highest to lowest', () => {
		const refs = createMockRefs({
			virtues: [
				{
					path: 'virtues/Puissant-Form.md',
					basename: 'Puissant-Form',
					name: 'Puissant Form',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['Hermetic'],
					properties: [],
				},
			],
			flaws: [
				{
					path: 'flaws/Deficient-Form.md',
					basename: 'Deficient-Form',
					name: 'Deficient Form',
					aliases: [],
					tags: [],
					category: 'flaw',
					cost: 'Major',
					types: ['Hermetic'],
					properties: [],
				},
			],
			armor: [
				{
					path: 'armor/Leather-Scale.md',
					basename: 'Leather-Scale',
					name: 'Leather Scale',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Body Armor',
					partialProt: 3,
					partialLoad: 2,
					fullProt: 4,
					fullLoad: 4,
					perceptionPenalty: null,
					cost: 'Standard',
					animalOnly: false,
					source: 'Definitive Edition',
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Ignatius', characterType: 'Magus' });
		ch.characteristics.sta.score = 2;
		ch.equipment.armor = [
			{ ref: '[[Leather-Scale]]', coverage: 'partial', equipped: true }, // +3
		];
		// Base soak = Sta 2 + Armor 3 = 5
		ch.arts.Ignem = { xp: 120 }; // Score 15 -> +3
		ch.arts.Terram = { xp: 28 }; // Score 7 + Puissant 3 = 10 -> +2
		ch.arts.Aquam = { xp: 78 }; // Score 12 (Deficient: NOT halved for Form soak) -> +2
		ch.arts.Auram = { xp: 10 }; // Score 4 -> +0 (tie-breaks above score 0 forms)
		ch.virtues = [{ ref: '[[Puissant-Form]]', target: 'Terram' }];
		ch.flaws = [{ ref: '[[Deficient-Form]]', target: 'Aquam' }];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		expect(derived.combat.soak).toBe(5);
		expect(derived.combat.formSoaks).toHaveLength(10);

		// Highest first: Ignem (+3, score 15), Aquam (+2, score 12), Terram (+2, score 10), Auram (+0, score 4), then alphabetical 0s
		expect(derived.combat.formSoaks[0]).toEqual({
			form: 'Ignem',
			formScore: 15,
			bonus: 3,
			total: 8,
		});
		expect(derived.combat.formSoaks[1]).toEqual({
			form: 'Aquam',
			formScore: 12,
			bonus: 2,
			total: 7,
		});
		expect(derived.combat.formSoaks[2]).toEqual({
			form: 'Terram',
			formScore: 10,
			bonus: 2,
			total: 7,
		});
		expect(derived.combat.formSoaks[3]).toEqual({
			form: 'Auram',
			formScore: 4,
			bonus: 0,
			total: 5,
		});
		expect(derived.combat.formSoaks[4]?.form).toBe('Animal');
		expect(derived.combat.formSoakByForm.Terram.total).toBe(7);
	});

	it('applies Tough, permanent/situational custom soak modifiers, Immunities, and Play-mode Berserk toggle (+2 Atk, -2 Dfn, +2 Soak)', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Single-Weapon.md',
					basename: 'Single-Weapon',
					name: 'Single Weapon',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: ['Long Sword'],
					untrained: false,
				},
			],
			virtues: [
				{
					path: 'virtues/Tough.md',
					basename: 'Tough',
					name: 'Tough',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Berserk.md',
					basename: 'Berserk',
					name: 'Berserk',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
				},
				{
					path: 'virtues/Greater-Immunity.md',
					basename: 'Greater-Immunity',
					name: 'Greater Immunity',
					aliases: [],
					tags: [],
					category: 'virtue',
					cost: 'Major',
					types: ['Supernatural'],
					properties: [],
				},
			],
			weapons: [
				{
					path: 'weapons/Long-Sword.md',
					basename: 'Long-Sword',
					name: 'Long Sword',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 2,
					atk: 4,
					dfn: 1,
					dam: 6,
					strength: 0,
					load: 1,
					cost: 'Standard',
					range: null,
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Ulf', characterType: 'Companion' });
		ch.characteristics.sta.score = 1;
		ch.characteristics.dex.score = 2;
		ch.characteristics.qik.score = 1;
		ch.abilities = [{ ref: '[[Single-Weapon]]', xp: 30 }]; // Score 3
		ch.equipment.weapons = [{ ref: '[[Long-Sword]]', equipped: true }];
		ch.virtues = [
			{ ref: '[[Tough]]' },
			{ ref: '[[Tough]]' }, // Duplicate should only grant +3 once
			{ ref: '[[Berserk]]' },
			{ ref: '[[Greater-Immunity]]', target: 'Fire' },
		];
		ch.equipment.combatStatModifiers = [
			{ label: 'Thick Hide', target: 'soak', bonus: 2, permanent: true },
			{
				label: 'Doublet of Impenetrable Silk',
				target: 'soak',
				bonus: 3,
				permanent: false,
				active: false,
			},
			{ label: 'Curse of Frailty', target: 'soak', bonus: -1, permanent: true },
			{ label: 'Quick Reflexes', target: 'init', bonus: 2, permanent: true },
			{
				label: 'Higher Ground',
				target: 'attack',
				bonus: 1,
				permanent: false,
				active: false,
			},
			{ label: 'Defensive Stance', target: 'defense', bonus: 2, permanent: true },
			{
				label: 'Edge of the Razor',
				target: 'damage',
				bonus: 3,
				permanent: false,
				active: true,
			},
		];
		ch.arts.Ignem = { xp: 55 }; // Score 10 -> +2 Form bonus

		// Base state: Tough (+3) + Thick Hide (+2) + Curse (-1) = +4 permanent soak bonus; Sta 1 -> Soak 5
		const baseDerived = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(baseDerived.combat.virtueSoakBonus).toBe(3);
		expect(baseDerived.combat.customPermanentSoakBonus).toBe(1);
		expect(baseDerived.combat.activeSituationalSoakBonus).toBe(0);
		expect(baseDerived.combat.permanentSoak).toBe(5);
		expect(baseDerived.combat.soak).toBe(5);
		expect(baseDerived.combat.initModifier).toBe(2);
		expect(baseDerived.combat.attackModifier).toBe(0);
		expect(baseDerived.combat.defenseModifier).toBe(2);
		expect(baseDerived.combat.damageModifier).toBe(3);
		expect(baseDerived.combat.hasBerserk).toBe(true);
		expect(baseDerived.combat.berserkActive).toBe(false);
		expect(baseDerived.combat.situationalSoakTraits).toEqual([
			{
				label: 'Greater Immunity: Fire',
				detail: 'Immune to specified damage source',
			},
		]);
		// Long Sword without Berserk:
		// Init = Qik(1) + 2 - Enc(1) + InitMod(2) = 4
		// Atk = Dex(2) + 3 + 4 = 9
		// Dfn = Qik(1) + 3 + 1 + DfnMod(2) = 7
		// Dam = Str(0) + 6 + DamMod(3) = 9
		expect(baseDerived.weapons[0]?.init).toBe(4);
		expect(baseDerived.weapons[0]?.atk).toBe(9);
		expect(baseDerived.weapons[0]?.dfn).toBe(7);
		expect(baseDerived.weapons[0]?.dam).toBe(9);
		expect(formatSoakTooltip(1, baseDerived.combat)).toBe(
			'Stamina +1 + Armor 0 + Tough 3 + Thick Hide 2 − Curse of Frailty 1 = +5',
		);
		expect(formatSoakSubtext(1, baseDerived.combat)).toBe(
			'Sta +1 + Armor 0 + Mod 4',
		);

		// Activate Berserk, situational spell armor, AND situational attack bonus
		ch.status.berserk = true;
		ch.equipment.combatStatModifiers[1]!.active = true;
		ch.equipment.combatStatModifiers[4]!.active = true;
		const activeDerived = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(activeDerived.combat.berserkActive).toBe(true);
		expect(activeDerived.combat.berserkAttackBonus).toBe(2);
		expect(activeDerived.combat.berserkDefensePenalty).toBe(2);
		expect(activeDerived.combat.berserkSoakBonus).toBe(2);
		expect(activeDerived.combat.permanentSoak).toBe(5);
		expect(activeDerived.combat.activeSituationalSoakBonus).toBe(5); // Spell +3 + Berserk +2
		expect(activeDerived.combat.soak).toBe(10);
		expect(activeDerived.combat.attackModifier).toBe(1);
		expect(activeDerived.combat.formSoakByForm.Ignem.total).toBe(12); // 10 + 2
		// Long Sword with Berserk + Higher Ground: Atk 9 + 2 + 1 = 12, Dfn 7 - 2 = 5
		expect(activeDerived.weapons[0]?.atk).toBe(12);
		expect(activeDerived.weapons[0]?.dfn).toBe(5);

		// Removing Berserk Virtue disables berserkActive even if status.berserk was left true
		ch.virtues = [{ ref: '[[Tough]]' }];
		const noBerserkDerived = computeCharacterDerived(ch, refs, {
			linkedData: {},
		});
		expect(noBerserkDerived.combat.hasBerserk).toBe(false);
		expect(noBerserkDerived.combat.berserkActive).toBe(false);
		expect(noBerserkDerived.combat.soak).toBe(8); // 5 + Spell 3
		expect(noBerserkDerived.weapons[0]?.atk).toBe(10); // 9 + Higher Ground 1
		expect(noBerserkDerived.weapons[0]?.dfn).toBe(7); // 5 + Defensive Stance 2
	});

	it('derives group ability display names and scopes Affinity/Puissant bonuses to the targeted instance only', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Area-Lore.md',
					basename: 'Area-Lore',
					name: '(Area) Lore',
					aliases: ['(Area) Lore'],
					tags: ['ability', 'general'],
					category: 'ability',
					abilityType: 'General',
					specialties: ['geography', 'history'],
					untrained: false,
				},
				{
					path: 'abilities/Living-Language.md',
					basename: 'Living-Language',
					name: '(Living Language)',
					aliases: ['(Living Language)'],
					tags: ['ability', 'general'],
					category: 'ability',
					abilityType: 'General',
					specialties: ['poetry', 'slang'],
					untrained: false,
				},
				{
					path: 'abilities/Craft-Type.md',
					basename: 'Craft-Type',
					name: 'Craft (Type)',
					aliases: ['Craft (Type)'],
					tags: ['ability', 'general'],
					category: 'ability',
					abilityType: 'General',
					specialties: [],
					untrained: true,
				},
			],
			virtues: [
				{
					path: 'virtues/Puissant-Ability.md',
					basename: 'Puissant-Ability',
					name: 'Puissant (Ability)',
					aliases: ['Puissant Ability'],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
					targetType: 'ability',
				},
				{
					path: 'virtues/Affinity-with-Ability.md',
					basename: 'Affinity-with-Ability',
					name: 'Affinity with (Ability)',
					aliases: ['Affinity with Ability'],
					tags: [],
					category: 'virtue',
					cost: 'Minor',
					types: ['General'],
					properties: [],
					targetType: 'ability',
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Traveler' });
		ch.abilities = [
			{ ref: '[[Area-Lore|Normandy Lore]]', detail: 'Normandy', xp: 10 },
			{ ref: '[[Area-Lore|Stonehenge Lore]]', detail: 'Stonehenge', xp: 10 },
			{ ref: '[[Living-Language|French]]', xp: 75 },
			{ ref: '[[Craft-Type|Craft: Blacksmith]]', detail: 'Blacksmith', xp: 5 },
		];
		ch.virtues = [
			{ ref: '[[Puissant-Ability]]', target: '[[Area-Lore|Normandy Lore]]' },
			{
				ref: '[[Affinity-with-Ability]]',
				target: '[[Area-Lore|Normandy Lore]]',
			},
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });
		const normandy = derived.abilities[0]!;
		const stonehenge = derived.abilities[1]!;
		const french = derived.abilities[2]!;
		const craft = derived.abilities[3]!;

		expect(normandy.displayName).toBe('Normandy Lore');
		expect(normandy.baseName).toBe('(Area) Lore');
		expect(normandy.detail).toBe('Normandy');
		expect(normandy.groupTemplate?.placeholder).toBe('Area');
		expect(normandy.hasAffinity).toBe(true);
		expect(normandy.baseScore).toBe(2); // 10 XP * 1.5 = 15 XP -> Score 2
		expect(normandy.puissantBonus).toBe(2);
		expect(normandy.effectiveScore).toBe(4);

		// Stonehenge Lore links to the same Area-Lore note, but must NOT receive Normandy's Affinity/Puissant
		expect(stonehenge.displayName).toBe('Stonehenge Lore');
		expect(stonehenge.hasAffinity).toBe(false);
		expect(stonehenge.baseScore).toBe(1); // 10 XP -> Score 1
		expect(stonehenge.puissantBonus).toBe(0);
		expect(stonehenge.effectiveScore).toBe(1);

		// Extracted detail fallback when `detail` property was omitted on AbilityEntry
		expect(french.displayName).toBe('French');
		expect(french.detail).toBe('French');
		expect(french.baseScore).toBe(5);

		expect(craft.displayName).toBe('Craft: Blacksmith');
		expect(craft.detail).toBe('Blacksmith');
		expect(craft.groupTemplate?.useColonSeparator).toBe(true);
	});

	it('applies Lords of Men armor rounding, component fallback, advisory helmet perception penalty, and stacking warnings', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Awareness.md',
					basename: 'Awareness',
					name: 'Awareness',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: [],
					untrained: true,
				},
				{
					path: 'abilities/Finesse.md',
					basename: 'Finesse',
					name: 'Finesse',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Arcane',
					specialties: [],
					untrained: false,
				},
			],
			armor: [
				{
					path: 'equipment/armor/Boiled-Leather.md',
					basename: 'Boiled-Leather',
					name: 'Boiled Leather',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Body Armor',
					partialProt: 2,
					partialLoad: 3,
					fullProt: 3,
					fullLoad: 4.5,
					perceptionPenalty: null,
					cost: 'Inexpensive',
					animalOnly: false,
					source: 'Lords of Men',
				},
				{
					path: 'equipment/armor/Gambeson.md',
					basename: 'Gambeson',
					name: 'Gambeson',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Surcoat/Greaves',
					partialProt: 1,
					partialLoad: 1.5,
					fullProt: null,
					fullLoad: null,
					perceptionPenalty: null,
					cost: 'Inexpensive',
					animalOnly: false,
					source: 'Lords of Men',
				},
				{
					path: 'equipment/armor/Bascinet.md',
					basename: 'Bascinet',
					name: 'Bascinet',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Helmet',
					partialProt: 2,
					partialLoad: 1,
					fullProt: null,
					fullLoad: null,
					perceptionPenalty: -1,
					cost: 'Expensive',
					animalOnly: false,
					source: 'Lords of Men',
				},
				{
					path: 'equipment/armor/Plate-Jambes.md',
					basename: 'Plate-Jambes',
					name: 'Plate Jambes',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Surcoat/Greaves',
					partialProt: 1,
					partialLoad: 0.5,
					fullProt: null,
					fullLoad: null,
					perceptionPenalty: null,
					cost: 'Expensive',
					animalOnly: false,
					source: 'Lords of Men',
				},
				{
					path: 'equipment/armor/Amazon-Armor.md',
					basename: 'Amazon-Armor',
					name: 'Amazon Armor',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Body Armor',
					partialProt: null,
					partialLoad: null,
					fullProt: 4,
					fullLoad: 4,
					perceptionPenalty: null,
					cost: 'Standard',
					animalOnly: false,
					source: 'Magic - Rival Magic',
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Knight', characterType: 'Magus' });
		ch.characteristics.per.score = 2;
		ch.abilities = [
			{ ref: '[[Awareness]]', xp: 5 },
			{ ref: '[[Finesse]]', xp: 5 },
		];
		ch.equipment.armor = [
			{ ref: '[[Boiled-Leather]]', coverage: 'full', equipped: true }, // Prot 3, Load 4.5
			{ ref: '[[Gambeson]]', coverage: 'full', equipped: true }, // falls back to partial: Prot 1, Load 1.5
			{ ref: '[[Bascinet]]', coverage: 'partial', equipped: true }, // Prot 2, Load 1, Per -1
			{ ref: '[[Plate-Jambes]]', coverage: 'partial', equipped: true }, // Prot 1, Load 0.5
		];

		const withLoM = computeCharacterDerived(ch, refs, {
			linkedData: {},
			optionalRules: {
				lordsOfMen: {
					armor: true,
					crossbows: false,
					mountedCombat: false,
					nonLethalCombat: false,
				},
			},
		});

		// Total Load = 4.5 + 1.5 + 1 + 0.5 = 7.5 -> ceil 8
		expect(withLoM.combat.rawArmorLoad).toBe(7.5);
		expect(withLoM.combat.armorLoad).toBe(8);
		expect(withLoM.combat.armorProtection).toBe(7);
		// Helmet perception penalty is advisory only
		expect(withLoM.combat.helmetPerceptionPenalty).toBe(-1);
		expect(withLoM.characteristics.per.effectiveScore).toBe(2);
		expect(withLoM.hermetic.determiningEffect).toBe(3); // Per 2 + Awareness 1
		expect(withLoM.hermetic.baseTargeting).toBe(3); // Per 2 + Finesse 1
		expect(withLoM.combat.armorWarnings).toEqual([
			'Greaves/jambes are already included in full body armor (Lords of Men).',
		]);

		// When LoM armor is disabled, warning flags equipped LoM armor
		const withoutLoM = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(withoutLoM.combat.armorWarnings).toContain(
			'Equipped armor uses Lords of Men rules (currently disabled in settings).',
		);

		// Amazon Armor (full-only) falls back to full even if entry says partial
		ch.equipment.armor = [
			{ ref: '[[Amazon-Armor]]', coverage: 'partial', equipped: true },
			{ ref: '[[Boiled-Leather]]', coverage: 'partial', equipped: true }, // Load 3 -> + 4 = 7, + Gambeson 1.5 -> 8.5 -> 9
			{ ref: '[[Gambeson]]', coverage: 'partial', equipped: true },
		];
		const stacked = computeCharacterDerived(ch, refs, {
			linkedData: {},
			optionalRules: {
				lordsOfMen: {
					armor: true,
					crossbows: false,
					mountedCombat: false,
					nonLethalCombat: false,
				},
			},
		});
		expect(stacked.armor[0]?.effectiveCoverage).toBe('full');
		expect(stacked.armor[0]?.protection).toBe(4);
		expect(stacked.combat.rawArmorLoad).toBe(8.5);
		expect(stacked.combat.armorLoad).toBe(9);
		expect(stacked.combat.armorWarnings).toContain(
			'Multiple body armors equipped simultaneously.',
		);
	});

	it('handles Crossbow fixed damage, bow ammunition modifiers, and Lords of Men mounted combat', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Ride.md',
					basename: 'Ride',
					name: 'Ride',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: [],
					untrained: true,
				},
				{
					path: 'abilities/Bows.md',
					basename: 'Bows',
					name: 'Bows',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: [],
					untrained: true,
				},
				{
					path: 'abilities/Single-Weapon.md',
					basename: 'Single-Weapon',
					name: 'Single Weapon',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: [],
					untrained: true,
				},
				{
					path: 'abilities/Crossbow.md',
					basename: 'Crossbow',
					name: 'Crossbow',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'Martial',
					specialties: [],
					untrained: true,
					source: 'Lords of Men',
				},
			],
			weapons: [
				{
					path: 'equipment/missile-weapons/Crossbow.md',
					basename: 'Crossbow',
					name: 'Crossbow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Crossbow',
					init: 5,
					atk: 5,
					dfn: 0,
					dam: 8,
					range: 25,
					strength: 1,
					load: 2,
					cost: 'Expensive',
					twoHanded: true,
					isAmmunition: false,
					animalOnly: false,
					source: 'Lords of Men',
					availability: 'High',
					damageTypes: ['Piercing'],
					damageLevels: 2,
					strengthAddsToDamage: false,
					footnote: null,
				},
				{
					path: 'equipment/missile-weapons/Long-Bow.md',
					basename: 'Long-Bow',
					name: 'Long Bow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Bows',
					init: -2,
					atk: 4,
					dfn: 0,
					dam: 8,
					range: 30,
					strength: 2,
					load: 2,
					cost: 'Expensive',
					twoHanded: true,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: ['Piercing'],
					damageLevels: 2,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/missile-weapons/Armor-Piercing-Arrow.md',
					basename: 'Armor-Piercing-Arrow',
					name: 'Armor-Piercing Arrow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Bows',
					init: -1,
					atk: -1,
					dfn: 0,
					dam: 2,
					range: -15,
					strength: 1,
					load: 0,
					cost: 'Expensive',
					twoHanded: false,
					isAmmunition: true,
					animalOnly: false,
					source: 'Magic - Ancient Magic',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/melee-weapons/Lance.md',
					basename: 'Lance',
					name: 'Lance',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 2,
					atk: 4,
					dfn: 0,
					dam: 5,
					range: null,
					strength: 0,
					load: 2,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Lords of Men',
					availability: 'High',
					damageTypes: ['Piercing'],
					damageLevels: 1,
					strengthAddsToDamage: true,
					footnote: null,
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Archer', characterType: 'Companion' });
		ch.characteristics.str.score = -2;
		ch.characteristics.dex.score = 1;
		ch.characteristics.qik.score = 0;
		ch.abilities = [
			{ ref: '[[Ride]]', xp: 75 }, // Score 5 -> capped at +3 mounted
			{ ref: '[[Bows]]', xp: 15 }, // Score 2
			{ ref: '[[Single-Weapon]]', xp: 15 }, // Score 2
		];
		ch.equipment.weapons = [
			{ ref: '[[Crossbow]]', equipped: true },
			{
				ref: '[[Long-Bow]]',
				equipped: true,
				ammoRef: '[[Armor-Piercing-Arrow]]',
			},
			{ ref: '[[Lance]]', equipped: true },
		];
		ch.status.mounted = true;

		// DE mounted combat (lordsOfMen.mountedCombat: false): Ride 5 -> +3 to ALL Attack and Defense (melee AND missile), ignores mountUntrained & mountGait
		ch.status.mountUntrained = true;
		ch.status.mountGait = 'gallop';
		const deMounted = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(deMounted.combat.hasRideAbility).toBe(true);
		expect(deMounted.combat.lordsOfMenMountedCombat).toBe(false);
		expect(deMounted.combat.mountedActive).toBe(true);
		expect(deMounted.combat.mountedBonus).toBe(3);
		expect(deMounted.combat.mountUntrained).toBe(false);
		expect(deMounted.combat.mountGait).toBe('stationary');
		expect(deMounted.weapons[0]?.dam).toBe(8); // Crossbow ignores Str -2
		expect(deMounted.weapons[0]?.mountedAttackBonus).toBe(3);
		expect(deMounted.weapons[0]?.mountedDefenseBonus).toBe(3);
		expect(deMounted.weapons[0]?.mountedMissileAttackPenalty).toBe(0);
		expect(deMounted.weapons[1]?.dam).toBe(8); // Str -2 + Long Bow 8 + AP Arrow 2 = 8
		expect(deMounted.weapons[1]?.range).toBe(15); // 30 - 15
		expect(deMounted.weapons[1]?.atk).toBe(9); // Dex 1 + Bows 2 + (4 - 1) + Mounted 3 (DE)
		expect(deMounted.weapons[1]?.dfn).toBe(5); // Qik 0 + Bows 2 + 0 + Mounted 3
		expect(deMounted.weapons[1]?.init).toBe(-6); // Qik 0 + (-2 - 1) - Enc 3 (total load 6, Str -2)
		expect(deMounted.weapons[1]?.strengthReq).toBe(3); // 2 + 1
		expect(deMounted.weapons[1]?.mountedAttackBonus).toBe(3);
		expect(deMounted.weapons[1]?.mountedDefenseBonus).toBe(3);
		expect(deMounted.weapons[1]?.mountedMissileAttackPenalty).toBe(0);
		expect(deMounted.weapons[2]?.mountedAttackBonus).toBe(3);
		expect(deMounted.weapons[2]?.mountedDefenseBonus).toBe(3);
		expect(deMounted.weapons[2]?.lanceOnFootWarning).toBe(false);

		// Verify dismounted Lance warns even under DE rules
		ch.status.mounted = false;
		const deOnFoot = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(deOnFoot.weapons[2]?.lanceOnFootWarning).toBe(true);

		// Restore mounted + battle-trained + stationary for LoM check
		ch.status.mounted = true;
		ch.status.mountUntrained = undefined;
		ch.status.mountGait = undefined;
		// Verify Str +3 also doesn't change Crossbow damage
		ch.characteristics.str.score = 3;
		const withMounted = computeCharacterDerived(ch, refs, {
			linkedData: {},
			optionalRules: {
				lordsOfMen: {
					armor: false,
					crossbows: true,
					mountedCombat: true,
					nonLethalCombat: false,
				},
			},
		});
		expect(withMounted.combat.lordsOfMenMountedCombat).toBe(true);
		expect(withMounted.weapons[0]?.dam).toBe(8); // Fixed damage!
		expect(withMounted.combat.mountedBonus).toBe(3); // min(5, 3)
		// Melee Lance gets +3 Atk and +3 Dfn
		expect(withMounted.weapons[2]?.mountedAttackBonus).toBe(3);
		expect(withMounted.weapons[2]?.mountedDefenseBonus).toBe(3);
		// Missile Long Bow gets +0 Atk and +3 Dfn
		expect(withMounted.weapons[1]?.mountedAttackBonus).toBe(0);
		expect(withMounted.weapons[1]?.mountedDefenseBonus).toBe(3);
		expect(withMounted.weapons[1]?.atk).toBe(6);
		expect(withMounted.weapons[1]?.dfn).toBe(5); // Qik 0 + Bows 2 + 0 + Mounted 3
		expect(withMounted.combat.mountedMissileAttackPenalty).toBe(0);
		expect(withMounted.combat.mountedMissileDefenseAdvisory).toBe(0);

		// LoM gait penalties apply to missile Atk only and report advisory Dfn vs missiles
		const lomRules = {
			lordsOfMen: {
				armor: false,
				crossbows: true,
				mountedCombat: true,
				nonLethalCombat: false,
			},
		};
		for (const [gait, penalty, advisory] of [
			['walk_trot', -1, 1],
			['canter', -3, 3],
			['gallop', -6, 6],
		] as const) {
			ch.status.mountGait = gait;
			const moving = computeCharacterDerived(ch, refs, {
				linkedData: {},
				optionalRules: lomRules,
			});
			expect(moving.combat.mountGait).toBe(gait);
			expect(moving.combat.mountedMissileAttackPenalty).toBe(penalty);
			expect(moving.combat.mountedMissileDefenseAdvisory).toBe(advisory);
			// Missile weapons take gait penalty
			expect(moving.weapons[0]?.mountedMissileAttackPenalty).toBe(penalty);
			expect(moving.weapons[1]?.mountedMissileAttackPenalty).toBe(penalty);
			expect(moving.weapons[1]?.atk).toBe(6 + penalty);
			// Melee Lance unaffected by gait penalty
			expect(moving.weapons[2]?.mountedMissileAttackPenalty).toBe(0);
		}

		// LoM untrained mount zeroes Ride bonus, while gait missile penalty still applies
		ch.status.mountUntrained = true;
		ch.status.mountGait = 'canter';
		const untrainedMoving = computeCharacterDerived(ch, refs, {
			linkedData: {},
			optionalRules: lomRules,
		});
		expect(untrainedMoving.combat.mountUntrained).toBe(true);
		expect(untrainedMoving.combat.mountedBonus).toBe(0);
		expect(untrainedMoving.weapons[2]?.mountedAttackBonus).toBe(0);
		expect(untrainedMoving.weapons[2]?.mountedDefenseBonus).toBe(0);
		expect(untrainedMoving.weapons[1]?.mountedDefenseBonus).toBe(0);
		expect(untrainedMoving.weapons[1]?.mountedMissileAttackPenalty).toBe(-3);
		expect(untrainedMoving.weapons[1]?.atk).toBe(3); // 6 - 3

		// Lance on foot triggers advisory when mountedCombat is enabled
		ch.status.mounted = false;
		const onFoot = computeCharacterDerived(ch, refs, {
			linkedData: {},
			optionalRules: lomRules,
		});
		expect(onFoot.weapons[2]?.lanceOnFootWarning).toBe(true);

		// Character without Ride ability cannot activate mounted combat even if status.mounted is true
		ch.abilities = [];
		ch.status.mounted = true;
		const noRide = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(noRide.combat.hasRideAbility).toBe(false);
		expect(noRide.combat.mountedActive).toBe(false);
		expect(noRide.combat.mountedBonus).toBe(0);
		expect(noRide.weapons[2]?.lanceOnFootWarning).toBe(true);
	});

	it('tracks Lords of Men bruises when nonLethalCombat is enabled and ignores them when disabled', () => {
		const ch = createDefaultCharacter({ name: 'Brawler', characterType: 'Grog' });
		ch.status.wounds.light = 1; // -1
		ch.status.bruises = {
			light: 1, // -1
			medium: 1, // -3
			heavy: 0,
			incapacitated: 1,
			fatal: 0,
		};

		const off = computeCharacterDerived(ch, createMockRefs({}), {
			linkedData: {},
		});
		expect(off.bruises.enabled).toBe(false);
		expect(off.bruises.penalty).toBe(0);
		expect(off.bruises.isUnconscious).toBe(false);
		expect(off.totalPenalty).toBe(-1);

		const on = computeCharacterDerived(ch, createMockRefs({}), {
			linkedData: {},
			optionalRules: {
				lordsOfMen: {
					armor: false,
					crossbows: false,
					mountedCombat: false,
					nonLethalCombat: true,
				},
			},
		});
		expect(on.bruises.enabled).toBe(true);
		expect(on.bruises.penalty).toBe(-4);
		expect(on.bruises.isUnconscious).toBe(true);
		expect(on.totalPenalty).toBe(-5);
	});

	it('computes gear load, combat-drop exclusion, ability gear bonuses, and carried Vis rollup', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Athletics.md',
					basename: 'Athletics',
					name: 'Athletics',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: ['distance jumping'],
					untrained: true,
				},
			],
			gear: [
				{
					path: 'equipment/tools-and-gear/10-Foot-Pole.md',
					basename: '10-Foot-Pole',
					name: '10-Foot Pole',
					aliases: [],
					tags: [],
					category: 'gear',
					gearType: 'Adventuring Gear',
					ability: 'Athletics',
					specialty: 'distance jumping',
					assistance: 'Major',
					bonusNote: '-3 Ease Factor',
					source: 'Social - Grogs',
				},
				{
					path: 'equipment/tools-and-gear/Alembic.md',
					basename: 'Alembic',
					name: 'Alembic',
					aliases: [],
					tags: [],
					category: 'gear',
					gearType: 'Alchemical Apparatus',
					ability: null,
					specialty: null,
					assistance: null,
					bonusNote: null,
					source: 'The Mysteries (Revised)',
				},
			],
			thingsOfVirtue: [
				{
					path: 'equipment/things-of-virtue/Centaury.md',
					basename: 'Centaury',
					name: 'Centaury',
					aliases: [],
					tags: [],
					category: 'thing-of-virtue',
					virtueItemType: 'Herb of Virtue',
					visPawns: 2,
					visArt: 'Rego',
					shapeMaterialBonuses: ['+3 Flight'],
					source: 'Realms of Power - Magic',
				},
				{
					path: 'equipment/things-of-virtue/Amethyst.md',
					basename: 'Amethyst',
					name: 'Amethyst',
					aliases: [],
					tags: [],
					category: 'thing-of-virtue',
					virtueItemType: 'Object of Virtue',
					visPawns: 1,
					visArt: 'Mentem',
					shapeMaterialBonuses: [],
					source: 'Realms of Power - Magic',
				},
			],
			equipmentReferences: [
				{
					path: 'equipment/references/The-Grog-Pack.md',
					basename: 'The-Grog-Pack',
					name: 'The Grog Pack',
					aliases: [],
					tags: [],
					category: 'equipment-reference',
					referenceType: 'Equipment Kit',
					source: 'Social - Grogs',
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Magus', characterType: 'Magus' });
		ch.abilities = [{ ref: '[[Athletics]]', xp: 5 }];
		ch.equipment.miscLoad = 1;
		ch.equipment.gear = [
			{ ref: '[[10-Foot-Pole]]', quantity: 1, load: 1, carried: true },
			{
				ref: '[[The-Grog-Pack]]',
				quantity: 1,
				load: 4,
				carried: true,
				combatDrop: true,
			},
			{ ref: '[[Alembic]]', quantity: 2, carried: true },
			{ ref: '[[Centaury]]', quantity: 2, carried: true, enriched: false }, // 4 pawns Rego + Flight
			{ ref: '[[Amethyst]]', quantity: 1, carried: true, enriched: true }, // Enriched -> 0 raw Vis
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });
		expect(derived.combat.gearLoad).toBe(5);
		expect(derived.combat.combatGearLoad).toBe(1);
		expect(derived.combat.totalLoad).toBe(6);
		expect(derived.combat.combatLoad).toBe(2);
		expect(derived.abilities[0]?.gearBonuses).toEqual([
			{
				ref: '[[10-Foot-Pole]]',
				displayName: '10-Foot Pole',
				specialty: 'distance jumping',
				assistance: 'Major',
				bonusNote: '-3 Ease Factor',
			},
		]);
		expect(derived.vis.totalPawns).toBe(4);
		expect(derived.vis.byArt).toHaveLength(1);
		expect(derived.vis.byArt[0]?.art).toBe('Rego');
		expect(derived.vis.byArt[0]?.pawns).toBe(4);
		expect(derived.vis.shapeMaterialItems).toEqual([
			{
				index: 3,
				ref: '[[Centaury]]',
				displayName: 'Centaury',
				bonuses: ['+3 Flight'],
			},
		]);
		expect(derived.vis.apparatusItems).toEqual([
			{
				index: 2,
				ref: '[[Alembic]]',
				displayName: 'Alembic',
				quantity: 2,
			},
		]);
	});

	it('covers Stage 2 edge cases: fractional Prot, ammo sync/gating, Ride < 3, heavy/fatal bruises, qty 0 & group abilities', () => {
		const refs = createMockRefs({
			abilities: [
				{
					path: 'abilities/Ride.md',
					basename: 'Ride',
					name: 'Ride',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: [],
					untrained: true,
				},
				{
					path: 'abilities/Area-Lore.md',
					basename: 'Area-Lore',
					name: '(Area) Lore',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: [],
					untrained: false,
				},
				{
					path: 'abilities/Craft-Type.md',
					basename: 'Craft-Type',
					name: 'Craft (Type)',
					aliases: [],
					tags: [],
					category: 'ability',
					abilityType: 'General',
					specialties: [],
					untrained: false,
				},
			],
			armor: [
				{
					path: 'equipment/armor/Reinforced.md',
					basename: 'Reinforced',
					name: 'Reinforced',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Body Armor',
					partialProt: 2.5,
					partialLoad: 2.5,
					fullProt: 3.5,
					fullLoad: 3.5,
					perceptionPenalty: null,
					cost: 'Standard',
					animalOnly: false,
					source: 'Lords of Men',
				},
				{
					path: 'equipment/armor/Greaves.md',
					basename: 'Greaves',
					name: 'Boiled-Leather Greaves',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Surcoat/Greaves',
					partialProt: 1,
					partialLoad: 1,
					fullProt: null,
					fullLoad: null,
					perceptionPenalty: null,
					cost: 'Inexpensive',
					animalOnly: false,
					source: 'Lords of Men',
				},
				{
					path: 'equipment/armor/Helm.md',
					basename: 'Helm',
					name: 'Helm',
					aliases: [],
					tags: [],
					category: 'armor',
					armorType: 'Helmet',
					partialProt: 1.5,
					partialLoad: 1.5,
					fullProt: null,
					fullLoad: null,
					perceptionPenalty: -2,
					cost: 'Expensive',
					animalOnly: false,
					source: 'Lords of Men',
				},
			],
			weapons: [
				{
					path: 'equipment/missile-weapons/Short-Bow.md',
					basename: 'Short-Bow',
					name: 'Short Bow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Bows',
					init: -1,
					atk: 3,
					dfn: 0,
					dam: 6,
					range: 10,
					strength: -1,
					load: 1,
					cost: 'Standard',
					twoHanded: true,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/missile-weapons/Heavy-Arrow.md',
					basename: 'Heavy-Arrow',
					name: 'Heavy Arrow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Bows',
					init: 0,
					atk: 0,
					dfn: 1,
					dam: 1,
					range: -15,
					strength: 0,
					load: 1,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: true,
					animalOnly: false,
					source: 'Custom',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/missile-weapons/Crossbow.md',
					basename: 'Crossbow',
					name: 'Crossbow',
					aliases: [],
					tags: [],
					category: 'missile-weapon',
					weaponKind: 'missile',
					ability: 'Crossbow',
					init: 5,
					atk: 5,
					dfn: 0,
					dam: 8,
					range: 25,
					strength: 1,
					load: 2,
					cost: 'Expensive',
					twoHanded: true,
					isAmmunition: false,
					animalOnly: false,
					source: 'Lords of Men',
					availability: 'High',
					damageTypes: ['Piercing'],
					damageLevels: 2,
					strengthAddsToDamage: false,
					footnote: null,
				},
				{
					path: 'equipment/natural-weapons/Claws.md',
					basename: 'Claws',
					name: 'Claws',
					aliases: [],
					tags: [],
					category: 'natural-weapon',
					weaponKind: 'natural',
					ability: 'Brawl',
					init: 0,
					atk: 2,
					dfn: 1,
					dam: 1,
					range: null,
					strength: null,
					load: null,
					cost: null,
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Definitive Edition',
					availability: null,
					damageTypes: [],
					damageLevels: null,
					strengthAddsToDamage: true,
					footnote: null,
				},
				{
					path: 'equipment/melee-weapons/Lance.md',
					basename: 'Lance',
					name: 'Lance',
					aliases: [],
					tags: [],
					category: 'melee-weapon',
					weaponKind: 'melee',
					ability: 'Single Weapon',
					init: 2,
					atk: 4,
					dfn: 0,
					dam: 5,
					range: null,
					strength: 0,
					load: 2,
					cost: 'Standard',
					twoHanded: false,
					isAmmunition: false,
					animalOnly: false,
					source: 'Lords of Men',
					availability: 'High',
					damageTypes: ['Piercing'],
					damageLevels: 1,
					strengthAddsToDamage: true,
					footnote: null,
				},
			],
			gear: [
				{
					path: 'equipment/tools-and-gear/Map.md',
					basename: 'Map',
					name: 'Map',
					aliases: [],
					tags: [],
					category: 'gear',
					gearType: 'Adventuring Gear',
					ability: 'Area Lore',
					specialty: null,
					assistance: 'Minor',
					bonusNote: '-1 Ease Factor',
					source: 'Social - Grogs',
				},
				{
					path: 'equipment/tools-and-gear/Hammer.md',
					basename: 'Hammer',
					name: 'Hammer',
					aliases: [],
					tags: [],
					category: 'gear',
					gearType: 'Tool',
					ability: 'Craft (Blacksmith)',
					specialty: null,
					assistance: 'Minor',
					bonusNote: '-1 Ease Factor',
					source: 'Custom',
				},
			],
			thingsOfVirtue: [
				{
					path: 'equipment/things-of-virtue/Vim-Gem.md',
					basename: 'Vim-Gem',
					name: 'Vim Gem',
					aliases: [],
					tags: [],
					category: 'thing-of-virtue',
					virtueItemType: 'Object of Virtue',
					visPawns: 3,
					visArt: '[[Vim]]',
					shapeMaterialBonuses: [],
					source: 'Custom',
				},
				{
					path: 'equipment/things-of-virtue/Aqua-Stone.md',
					basename: 'Aqua-Stone',
					name: 'Aqua Stone',
					aliases: [],
					tags: [],
					category: 'thing-of-virtue',
					virtueItemType: 'Formed Stone',
					visPawns: 2,
					visArt: 'Aquam',
					shapeMaterialBonuses: ['+2 Water'],
					source: 'Custom',
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Tester', characterType: 'Magus' });
		ch.size = 1; // wound/bruise step 6
		ch.abilities = [
			{ ref: '[[Ride]]', xp: 15 }, // Score 2
			{ ref: '[[Area-Lore|Normandy Lore]]', detail: 'Normandy', xp: 5 },
			{ ref: '[[Craft-Type|Craft: Blacksmith]]', detail: 'Blacksmith', xp: 5 },
		];
		ch.equipment.armor = [
			{ ref: '[[Reinforced]]', coverage: 'partial', equipped: true }, // 2.5 Prot / 2.5 Load
			{ ref: '[[Greaves]]', coverage: 'partial', equipped: true }, // 1 Prot / 1 Load (no warning with partial!)
			{ ref: '[[Helm]]', coverage: 'partial', equipped: false }, // unequipped -> excluded
		];
		ch.equipment.weapons = [
			{ ref: '[[Short-Bow]]', equipped: true, ammoRef: '[[Heavy-Arrow]]' }, // load 1 + 1 = 2, range max(0, 10 - 15) = 0
			{ ref: '[[Crossbow]]', equipped: true, ammoRef: '[[Heavy-Arrow]]' }, // incompatible -> ammo ignored! load 2
			{ ref: '[[Claws]]', equipped: true },
			{ ref: '[[Lance]]', equipped: false }, // unequipped -> no lance-on-foot warning
		];
		ch.equipment.gear = [
			{ ref: '[[Map]]', quantity: 1, load: 0.5, carried: true },
			{ ref: '[[Hammer]]', quantity: 0, load: 2, carried: true }, // qty 0 -> excluded from load & bonus!
			{ ref: '[[Vim-Gem]]', quantity: 1, carried: true },
			{ ref: '[[Aqua-Stone]]', quantity: 1, carried: true, enriched: false },
			{ ref: '[[Aqua-Stone]]', quantity: 1, carried: false, enriched: false }, // not carried -> excluded
		];
		ch.status.mounted = true;
		ch.status.bruises = {
			light: 0,
			medium: 0,
			heavy: 1, // -5
			incapacitated: 0,
			fatal: 1, // unconscious
		};

		const derived = computeCharacterDerived(ch, refs, {
			linkedData: {},
			optionalRules: {
				lordsOfMen: {
					armor: true,
					crossbows: true,
					mountedCombat: true,
					nonLethalCombat: true,
				},
			},
		});

		// Fractional Prot 2.5 + 1 = 3.5 -> 4; Load 2.5 + 1 = 3.5 -> 4; unequipped Helm excluded
		expect(derived.combat.rawArmorProtection).toBe(3.5);
		expect(derived.combat.armorProtection).toBe(4);
		expect(derived.combat.helmetPerceptionPenalty).toBe(0);
		expect(derived.combat.armorWarnings).toEqual([]);

		// Ammo load synced into weaponLoad (Short Bow 2 + Crossbow 2 = 4) & range clamped to 0
		expect(derived.weapons[0]?.load).toBe(2);
		expect(derived.weapons[0]?.range).toBe(0);
		expect(derived.combat.weaponLoad).toBe(4);
		// Crossbow ignored bow arrow
		expect(derived.weapons[1]?.ammoResolved).toBe(false);
		expect(derived.weapons[1]?.dam).toBe(8);
		// Mounted bonus = Ride 2 (Natural weapon gets +2 Atk/+2 Dfn; unequipped Lance no warning)
		expect(derived.weapons[2]?.mountedAttackBonus).toBe(2);
		expect(derived.weapons[2]?.mountedDefenseBonus).toBe(2);
		expect(derived.weapons[3]?.lanceOnFootWarning).toBe(false);

		// Bruises Size 1 ranges + Heavy (-5) + Fatal (unconscious)
		expect(derived.bruises.ranges.heavy).toBe('13–18');
		expect(derived.bruises.penalty).toBe(-5);
		expect(derived.bruises.isUnconscious).toBe(true);

		// Qty 0 Hammer excluded from load and ability bonuses; Map matches (Area) Lore
		expect(derived.combat.gearLoad).toBe(0.5);
		expect(derived.abilities[1]?.gearBonuses).toHaveLength(1);
		expect(derived.abilities[2]?.gearBonuses).toHaveLength(0);

		// Multi-Art Vis grouping sorted alphabetically, wikilink stripped from [[Vim]]
		expect(derived.vis.totalPawns).toBe(5);
		expect(derived.vis.byArt.map((g) => g.art)).toEqual(['Aquam', 'Vim']);
	});

	it('aggregates standalone raw vis by canonical Art order with realm, carried/stored totals, load exclusion, and Things of Virtue merging', () => {
		const refs = createMockRefs({
			thingsOfVirtue: [
				{
					path: 'equipment/things-of-virtue/Centaury.md',
					basename: 'Centaury',
					name: 'Centaury',
					aliases: [],
					tags: [],
					category: 'thing-of-virtue',
					virtueItemType: 'Herb of Virtue',
					visPawns: 2,
					visArt: '[[rego]]',
					shapeMaterialBonuses: [],
					source: 'Realms of Power - Magic',
				},
			],
		});

		const ch = createDefaultCharacter({ name: 'Vis Tracker', characterType: 'Magus' });
		ch.equipment.miscLoad = 1;
		ch.equipment.gear = [
			{ ref: '[[Centaury]]', quantity: 1, load: 0.5, carried: true, enriched: false },
		];
		ch.equipment.rawVis = [
			{
				art: 'Vim',
				realm: 'Infernal',
				pawns: 3,
				physicalForm: 'Black obsidian shards',
				carried: true,
				load: 1,
			},
			{
				art: 'Animal',
				realm: 'Faerie',
				pawns: 4,
				physicalForm: 'Stag horn dust',
				carried: false,
				load: 2,
			},
			{
				art: 'Rego',
				realm: 'Magic',
				pawns: 2,
				physicalForm: 'Magnetic iron filings',
				carried: true,
				load: 0.5,
			},
			{
				art: 'Rego',
				realm: 'Divine',
				pawns: 5,
				physicalForm: 'Blessed beeswax candles',
				carried: false,
				load: 3,
			},
			{
				art: 'Creo',
				realm: 'Magic',
				pawns: 0,
				physicalForm: 'Empty vial',
				carried: true,
				load: 1,
			},
		];

		const derived = computeCharacterDerived(ch, refs, { linkedData: {} });

		// Canonical order: Techniques (Creo, Rego) -> Forms (Animal, Vim)
		expect(derived.vis.byArt.map((g) => g.art)).toEqual([
			'Creo',
			'Rego',
			'Animal',
			'Vim',
		]);

		// Totals: carried = 2 (Rego ToV) + 2 (Rego raw) + 3 (Vim) + 0 (Creo) = 7; stored = 5 (Rego) + 4 (Animal) = 9
		expect(derived.vis.totalPawns).toBe(7);
		expect(derived.vis.storedPawns).toBe(9);
		expect(derived.vis.allPawns).toBe(16);
		expect(derived.vis.thingsOfVirtuePawns).toBe(2);
		expect(derived.vis.rawVisCount).toBe(5);

		// Load excludes stored entries (Animal load 2, Rego stored load 3) and 0-pawn entries (Creo load 1)
		expect(derived.vis.visLoad).toBe(1.5);
		expect(derived.combat.visLoad).toBe(1.5);
		expect(derived.combat.gearLoad).toBe(0.5);
		expect(derived.combat.totalLoad).toBe(3); // 0.5 gear + 1.5 vis + 1 misc
		expect(derived.combat.combatLoad).toBe(3);

		// Rego group merges carried raw vis + stored raw vis + [[rego]] Thing of Virtue
		const regoGroup = derived.vis.byArt[1]!;
		expect(regoGroup.pawns).toBe(4);
		expect(regoGroup.storedPawns).toBe(5);
		expect(regoGroup.totalPawns).toBe(9);
		expect(regoGroup.entries).toHaveLength(2);
		expect(regoGroup.entries[0]?.realm).toBe('Magic');
		expect(regoGroup.entries[1]?.realm).toBe('Divine');
		expect(regoGroup.items).toHaveLength(1);
		expect(regoGroup.items[0]?.displayName).toBe('Centaury');

		// Vim & Animal preserve Realm values
		expect(derived.vis.byArt[2]?.entries[0]?.realm).toBe('Faerie');
		expect(derived.vis.byArt[3]?.entries[0]?.realm).toBe('Infernal');
	});
});
