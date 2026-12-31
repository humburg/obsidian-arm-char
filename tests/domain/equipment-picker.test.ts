import { describe, expect, it } from 'vitest';
import {
	extractArmorTypes,
	extractGearSubtypes,
	extractWeaponAbilities,
	filterAndRankArmor,
	filterAndRankGear,
	filterAndRankWeapons,
} from '../../src/domain/character/equipment-picker';
import type {
	ArmorRef,
	FormulaItemRef,
	GearRef,
	ThingOfVirtueRef,
	WeaponRef,
} from '../../src/vault/reference-types';

const ARMOR_FIXTURES: ArmorRef[] = [
	{
		path: 'Compendium/equipment/armor/Chain-Mail.md',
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
	{
		path: 'Compendium/equipment/armor/Bascinet.md',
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
		path: 'Compendium/equipment/armor/Boiled-Leather.md',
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
		path: 'Compendium/equipment/armor/Amazon-Armor.md',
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
	{
		path: 'Compendium/equipment/armor/Metal-Scale-Barding.md',
		basename: 'Metal-Scale-Barding',
		name: 'Metal Scale Barding',
		aliases: [],
		tags: [],
		category: 'armor',
		armorType: 'Barding',
		partialProt: null,
		partialLoad: null,
		fullProt: 7,
		fullLoad: null,
		perceptionPenalty: null,
		cost: null,
		animalOnly: true,
		source: 'Magi of Hermes',
	},
];

const WEAPON_FIXTURES: WeaponRef[] = [
	{
		path: 'Compendium/equipment/melee-weapons/Knife.md',
		basename: 'Knife',
		name: 'Knife',
		aliases: [],
		tags: [],
		category: 'melee-weapon',
		weaponKind: 'melee',
		ability: 'Brawl',
		init: 0,
		atk: 1,
		dfn: 0,
		dam: 2,
		range: null,
		strength: -6,
		load: 0,
		cost: 'Inexpensive',
		twoHanded: false,
		isAmmunition: false,
		animalOnly: false,
		source: 'Definitive Edition',
		availability: null,
		damageTypes: ['Piercing', 'Slashing'],
		damageLevels: 2,
		strengthAddsToDamage: true,
		footnote: null,
	},
	{
		path: 'Compendium/equipment/missile-weapons/Knife.md',
		basename: 'Knife',
		name: 'Knife',
		aliases: [],
		tags: [],
		category: 'missile-weapon',
		weaponKind: 'missile',
		ability: 'Thrown Weapon',
		init: 0,
		atk: 1,
		dfn: 0,
		dam: 2,
		range: 5,
		strength: -2,
		load: 0,
		cost: 'Inexpensive',
		twoHanded: false,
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
		path: 'Compendium/equipment/missile-weapons/Crossbow.md',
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
		path: 'Compendium/equipment/missile-weapons/Armor-Piercing-Arrow.md',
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
		path: 'Compendium/equipment/natural-weapons/Claws.md',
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
];

const GEAR_FIXTURES: GearRef[] = [
	{
		path: 'Compendium/equipment/tools-and-gear/10-Foot-Pole.md',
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
];

const FORMULA_FIXTURES: FormulaItemRef[] = [
	{
		path: 'Compendium/equipment/alchemy-and-medicine/Greek-Fire.md',
		basename: 'Greek-Fire',
		name: 'Greek Fire',
		aliases: [],
		tags: [],
		category: 'alchemy-medicine',
		formulaType: 'Alchemical Reagent',
		level: 15,
		parameter: 'Substantial',
		ability: 'Philosophiae',
		visCost: null,
		isPoison: false,
		source: 'Art & Academe',
	},
];

const TOV_FIXTURES: ThingOfVirtueRef[] = [
	{
		path: 'Compendium/equipment/things-of-virtue/Centaury.md',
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
];

describe('equipment pickers (armor, weapons, gear)', () => {
	it('excludes Lords of Men armor when OFF, hides animal-only by default, and sets smart defaultCoverage', () => {
		const off = filterAndRankArmor(
			ARMOR_FIXTURES,
			{ query: '', armorType: '', includeAnimal: false },
			{ lordsOfMenArmor: false },
		);
		expect(off.options.map((o) => o.label)).toEqual([
			'Amazon Armor',
			'Chain Mail',
		]);
		expect(off.options[0]?.defaultCoverage).toBe('full'); // full-only
		expect(off.options[1]?.defaultCoverage).toBe('partial');
		expect(extractArmorTypes(ARMOR_FIXTURES, { lordsOfMenArmor: false }, false)).toEqual([
			'Body Armor',
		]);

		const onWithAnimal = filterAndRankArmor(
			ARMOR_FIXTURES,
			{ query: '', armorType: '', includeAnimal: true },
			{ lordsOfMenArmor: true },
		);
		expect(onWithAnimal.options.map((o) => o.label)).toEqual([
			'Amazon Armor',
			'Bascinet',
			'Boiled Leather',
			'Chain Mail',
			'Metal Scale Barding',
		]);
		expect(extractArmorTypes(ARMOR_FIXTURES, { lordsOfMenArmor: true }, true)).toEqual([
			'Body Armor',
			'Helmet',
			'Barding',
		]);

		// Custom fallback when no exact match exists
		const custom = filterAndRankArmor(
			ARMOR_FIXTURES,
			{ query: 'Lorica Hamata', armorType: '', includeAnimal: false },
			{ lordsOfMenArmor: false },
		);
		expect(custom.options).toHaveLength(1);
		expect(custom.options[0]?.isCustom).toBe(true);
	});

	it('excludes ammunition, excludes Crossbows when OFF, hides natural weapons by default, and uses custom formatRef', () => {
		const off = filterAndRankWeapons(
			WEAPON_FIXTURES,
			{ query: '', kind: '', ability: '', includeAnimal: false },
			{
				lordsOfMenCrossbows: false,
				formatRef: (item) => `[[${item.path.replace(/\.md$/, '')}|${item.name}]]`,
			},
		);
		// Ammunition and Crossbow and Natural Claws excluded
		expect(off.options.map((o) => `${o.weaponKind}:${o.label}`)).toEqual([
			'melee:Knife',
			'missile:Knife',
		]);
		expect(off.options[1]?.ref).toBe(
			'[[Compendium/equipment/missile-weapons/Knife|Knife]]',
		);

		const onAbilities = extractWeaponAbilities(
			WEAPON_FIXTURES,
			{ lordsOfMenCrossbows: true },
			{ kind: '', includeAnimal: false },
		);
		expect(onAbilities).toEqual(['Brawl', 'Crossbow', 'Thrown Weapon']);

		const naturalOnly = filterAndRankWeapons(
			WEAPON_FIXTURES,
			{ query: '', kind: 'natural', ability: '', includeAnimal: false },
			{ lordsOfMenCrossbows: false },
		);
		expect(naturalOnly.options.map((o) => o.label)).toEqual(['Claws']);
	});

	it('filters unified gear catalog (excluding vehicles) by category, subtype, and search query', () => {
		const catalog = {
			gear: GEAR_FIXTURES,
			formulae: FORMULA_FIXTURES,
			thingsOfVirtue: TOV_FIXTURES,
		};
		expect(extractGearSubtypes(catalog, '')).toEqual([
			'Adventuring Gear',
			'Alchemical Reagent',
			'Herb of Virtue',
		]);

		const all = filterAndRankGear(catalog, {
			query: '',
			category: '',
			subtype: '',
		});
		expect(all.options.map((o) => o.label)).toEqual([
			'10-Foot Pole',
			'Centaury',
			'Greek Fire',
		]);

		const byVis = filterAndRankGear(catalog, {
			query: 'rego',
			category: 'thing-of-virtue',
			subtype: '',
		});
		expect(byVis.matchedCount).toBe(1);
		expect(byVis.options[0]?.label).toBe('Centaury');
		expect(byVis.options[0]?.visBadge).toBe('2p Rego');
		expect(byVis.options[0]?.subtitle).not.toContain('2p Rego');
		expect(byVis.options[1]?.isCustom).toBe(true);

		const custom = filterAndRankGear(catalog, {
			query: 'Compass',
			category: '',
			subtype: '',
		});
		expect(custom.options).toHaveLength(1);
		expect(custom.options[0]?.isCustom).toBe(true);
	});

	it('scopes WeaponPicker totalCount to kind and verifies isLordsOfMenCrossbowAbility', async () => {
		const { isLordsOfMenCrossbowAbility } = await import(
			'../../src/domain/character/ability-picker'
		);
		const defaultWeapons = filterAndRankWeapons(
			WEAPON_FIXTURES,
			{ query: '', kind: '', ability: '', includeAnimal: false },
			{ lordsOfMenCrossbows: false },
		);
		// Natural Claws is excluded from kind:'' totalCount too!
		expect(defaultWeapons.matchedCount).toBe(2);
		expect(defaultWeapons.totalCount).toBe(2);

		expect(
			isLordsOfMenCrossbowAbility({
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
			}),
		).toBe(true);
		expect(
			isLordsOfMenCrossbowAbility({
				path: 'abilities/Crossbow.md',
				basename: 'Crossbow',
				name: 'Crossbow',
				aliases: [],
				tags: [],
				category: 'ability',
				abilityType: 'Martial',
				specialties: [],
				untrained: true,
				source: 'Homebrew',
			}),
		).toBe(false);
	});
});
