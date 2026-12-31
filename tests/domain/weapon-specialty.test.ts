import { describe, expect, it } from 'vitest';
import {
	collectWeaponCandidateNames,
	doesWeaponMatchSpecialty,
	resolveWeaponSpecialty,
} from '../../src/domain/character/weapon-specialty';
import type { WeaponRef } from '../../src/vault/reference-types';

describe('Weapon ability speciality matching', () => {
	it('matches exact, case-insensitive, and space/hyphen-collapsed weapon names', () => {
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'Long Sword')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'longsword')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'long-sword')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Pole Axe'], 'poleaxe')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Short Bow'], 'shortbow')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Battleaxe'], 'battle axe')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Long Sword'], '[[Long-Sword]]')).toBe(
			true,
		);
	});

	it('matches plural and irregular English weapon forms', () => {
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'longswords')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'long swords')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Dagger'], 'daggers')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Knife'], 'knives')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Quarterstaff'], 'staves')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Axe'], 'axes')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Battleaxe'], 'battleaxes')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Hooves'], 'hoof')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Teeth'], 'teeth')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Heater Shield'], 'shields')).toBe(true);
	});

	it('matches broader weapon categories and compound suffixes', () => {
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'swords')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Heater Shield'], 'shield')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Round Shield'], 'shields')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Heavy Crossbow'], 'crossbow')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Quarterstaff'], 'staff')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Throwing Axe'], 'axes')).toBe(true);
	});

	it('matches Brawl action gerund specialities', () => {
		expect(doesWeaponMatchSpecialty(['Dodge'], 'dodging')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Kick'], 'kicking')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Grapple'], 'grappling')).toBe(true);
		expect(doesWeaponMatchSpecialty(['Punch'], 'punching')).toBe(true);
	});

	it('matches descriptive and multi-clause specialities', () => {
		expect(
			doesWeaponMatchSpecialty(['Long Sword'], 'long sword (defending)'),
		).toBe(true);
		expect(
			doesWeaponMatchSpecialty(['Long Sword'], 'fighting with a long sword'),
		).toBe(true);
		expect(
			doesWeaponMatchSpecialty(['Heater Shield'], 'long sword & heater shield'),
		).toBe(true);
		expect(
			doesWeaponMatchSpecialty(['Long Sword'], 'longsword, mounted'),
		).toBe(true);
	});

	it('avoids false positives on distinct weapon variants and situational specialities', () => {
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'short sword')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Short Sword'], 'long sword')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Long Bow'], 'short bow')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Short Bow'], 'longbow')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Light Crossbow'], 'heavy crossbow')).toBe(
			false,
		);
		expect(doesWeaponMatchSpecialty(['Lance'], 'mounted')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Long Sword'], 'defending')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Dagger'], 'grappling')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Long Sword'], '')).toBe(false);
		expect(doesWeaponMatchSpecialty(['Long Sword'], undefined)).toBe(false);
	});

	it('collects deduplicated candidate names from WeaponRef name, basename, aliases, and link ref', () => {
		const weaponRef: WeaponRef = {
			path: 'equipment/melee-weapons/Long-Sword.md',
			basename: 'Long-Sword',
			name: 'Long Sword',
			aliases: ['Longsword', 'Arming Sword'],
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
		};

		const names = collectWeaponCandidateNames('[[Long-Sword]]', weaponRef);
		expect(names).toEqual(['Long Sword', 'Longsword', 'Arming Sword']);
		expect(doesWeaponMatchSpecialty(names, 'arming sword')).toBe(true);
	});

	it('resolves auto-guess, explicit overrides, and score-0 untrained guards', () => {
		expect(
			resolveWeaponSpecialty({
				entryApplySpecialty: undefined,
				baseAbilityScore: 3,
				abilitySpecialty: 'longsword',
				weaponNames: ['Long Sword'],
			}),
		).toEqual({
			applySpecialty: true,
			isSpecialtyAuto: true,
			specialtyBonus: 1,
		});

		// Explicit false suppresses matching guess
		expect(
			resolveWeaponSpecialty({
				entryApplySpecialty: false,
				baseAbilityScore: 3,
				abilitySpecialty: 'longsword',
				weaponNames: ['Long Sword'],
			}),
		).toEqual({
			applySpecialty: false,
			isSpecialtyAuto: false,
			specialtyBonus: 0,
		});

		// Explicit true grants +1 even for non-matching situational speciality or blank speciality
		expect(
			resolveWeaponSpecialty({
				entryApplySpecialty: true,
				baseAbilityScore: 3,
				abilitySpecialty: 'mounted',
				weaponNames: ['Lance'],
			}),
		).toEqual({
			applySpecialty: true,
			isSpecialtyAuto: false,
			specialtyBonus: 1,
		});
		expect(
			resolveWeaponSpecialty({
				entryApplySpecialty: true,
				baseAbilityScore: 2,
				abilitySpecialty: undefined,
				weaponNames: ['Long Sword'],
			}),
		).toEqual({
			applySpecialty: true,
			isSpecialtyAuto: false,
			specialtyBonus: 1,
		});

		// Untrained (score 0) never grants a speciality bonus, even if explicitly checked
		expect(
			resolveWeaponSpecialty({
				entryApplySpecialty: true,
				baseAbilityScore: 0,
				abilitySpecialty: 'longsword',
				weaponNames: ['Long Sword'],
			}),
		).toEqual({
			applySpecialty: false,
			isSpecialtyAuto: false,
			specialtyBonus: 0,
		});
	});
});
