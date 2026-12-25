import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../../src/domain/character/defaults';
import {
	computeBurden,
	computeCharacterDerived,
	computeEncumbrance,
	computeWoundRanges,
} from '../../src/domain/character/rules';
import type {
	AbilityRef,
	ArmorRef,
	FlawRef,
	ReferenceLookup,
	SpellRef,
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
		listAbilities: () => fixtures.abilities ?? [],
		listVirtues: () => fixtures.virtues ?? [],
		listFlaws: () => fixtures.flaws ?? [],
		listSpells: () => fixtures.spells ?? [],
		listArmor: () => fixtures.armor ?? [],
		listWeapons: () => fixtures.weapons ?? [],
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
		expect(computeEncumbrance(3, -1)).toBe(4);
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

	it('computes Soak, Armor Load, Weapon combat stats, Hermetic totals, and Spell Casting Totals', () => {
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
					partialProt: 6,
					partialLoad: 4,
					fullProt: 9,
					fullLoad: 6,
					cost: 'Expensive',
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
		expect(derived.combat.armorProtection).toBe(6);
		expect(derived.combat.soak).toBe(8); // Sta 2 + Prot 6
		expect(derived.combat.totalLoad).toBe(5);
		expect(derived.combat.burden).toBe(3);
		expect(derived.combat.encumbrance).toBe(2);

		// Long Sword: Init = Qik(1) + 2 - Enc(2) = 1; Atk = Dex(1) + 3 + 4 = 8; Dfn = Qik(1) + 3 + 1 = 5; Dam = Str(1) + 6 = 7
		expect(derived.weapons[0]?.init).toBe(1);
		expect(derived.weapons[0]?.atk).toBe(8);
		expect(derived.weapons[0]?.dfn).toBe(5);
		expect(derived.weapons[0]?.dam).toBe(7);
		expect(derived.weapons[0]?.meetsStrengthReq).toBe(true);

		// Hermetic totals
		expect(derived.hermetic.magicResistance).toBe(10); // Parma 2 * 5
		expect(derived.hermetic.basicLabTotal).toBe(7); // Int 3 + Magic Theory 4

		// Ball of Abysmal Flame: Cr(10) + Ig(15) + Sta(2) + Mastery(1) = 28
		expect(derived.spells[0]?.masteryScore).toBe(1);
		expect(derived.spells[0]?.baseCastingTotal).toBe(28);

		// Aegis of the Hearth (Ritual, ReVi with Cr req -> min(Re 5, Cr 10) = 5):
		// 5 + Vi(10) + Sta(2) + Mastery(0) + AL(1) + Phil(2) = 20
		expect(derived.spells[1]?.techniqueScore).toBe(5);
		expect(derived.spells[1]?.baseCastingTotal).toBe(20);
	});
});
