import { describe, expect, it } from 'vitest';
import { parseAbilityGroupTemplate } from '../../src/domain/character/ability-groups';
import type { DerivedAbility } from '../../src/domain/character/types';
import {
	CHARACTERISTIC_TARGET_OPTIONS,
	buildAbilityTargetGroups,
	matchTargetOptionValue,
	resolveTargetPresentation,
	resolveVirtueFlawTargetSpec,
} from '../../src/domain/character/virtue-flaw-targets';
import type {
	AbilityRef,
	ReferenceLookup,
	VirtueRef,
} from '../../src/vault/reference-types';
import { lookupKeysForRef } from '../../src/vault/wikilink';

function createAbilityLookup(abilities: AbilityRef[]): ReferenceLookup {
	return {
		getAbility: (ref) => {
			const keys = new Set(lookupKeysForRef(ref));
			return abilities.find(
				(item) =>
					keys.has(item.name.toLowerCase()) ||
					keys.has(item.basename.toLowerCase()),
			);
		},
		getVirtue: () => undefined,
		getFlaw: () => undefined,
		getSpell: () => undefined,
		getGuideline: () => undefined,
		getArmor: () => undefined,
		getWeapon: () => undefined,
		getGear: () => undefined,
		getFormulaItem: () => undefined,
		getThingOfVirtue: () => undefined,
		getEquipmentReference: () => undefined,
		listAbilities: () =>
			[...abilities].sort((a, b) => a.name.localeCompare(b.name)),
		listVirtues: () => [],
		listFlaws: () => [],
		listSpells: () => [],
		listGuidelines: () => [],
		listArmor: () => [],
		listWeapons: () => [],
		listGear: () => [],
		listFormulaItems: () => [],
		listThingsOfVirtue: () => [],
		listEquipmentReferences: () => [],
	};
}

describe('Virtue and Flaw target resolution and dropdown helpers', () => {
	it('resolves built-in ArM5 Virtue and Flaw target kinds accurately', () => {
		expect(resolveVirtueFlawTargetSpec('Affinity with Art')).toEqual({
			targetKind: 'art',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Affinity with (Ability)')).toEqual({
			targetKind: 'ability',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Puissant Ability')).toEqual({
			targetKind: 'ability',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Puissant (Art)')).toEqual({
			targetKind: 'art',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Deft Form')).toEqual({
			targetKind: 'form',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Deficient Form')).toEqual({
			targetKind: 'form',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Deficient Technique')).toEqual({
			targetKind: 'technique',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Great Characteristic')).toEqual({
			targetKind: 'characteristic',
			requiresTarget: true,
		});
		expect(resolveVirtueFlawTargetSpec('Poor (Characteristic)')).toEqual({
			targetKind: 'characteristic',
			requiresTarget: true,
		});

		// Plural Improved Characteristics, non-parameterized V&Fs, and pre-specialized notes do not require a dropdown
		expect(resolveVirtueFlawTargetSpec('Improved Characteristics')).toEqual({
			targetKind: 'text',
			requiresTarget: false,
		});
		expect(resolveVirtueFlawTargetSpec('Major Magical Focus')).toEqual({
			targetKind: 'text',
			requiresTarget: false,
		});
		expect(resolveVirtueFlawTargetSpec('Affinity with Ignem')).toEqual({
			targetKind: 'text',
			requiresTarget: false,
		});
	});

	it('prefers explicit frontmatter targetType over name heuristics', () => {
		const refNote: VirtueRef = {
			path: 'virtues/House-Mastery.md',
			basename: 'House-Mastery',
			name: 'House Mastery',
			aliases: [],
			tags: [],
			category: 'virtue',
			cost: 'Minor',
			types: ['Hermetic'],
			properties: [],
			targetType: 'technique',
		};

		expect(resolveVirtueFlawTargetSpec('House Mastery', refNote)).toEqual({
			targetKind: 'technique',
			requiresTarget: true,
		});

		const textOverride: VirtueRef = {
			...refNote,
			name: 'Puissant Ability',
			targetType: 'text',
		};
		expect(
			resolveVirtueFlawTargetSpec('Puissant Ability', textOverride),
		).toEqual({
			targetKind: 'text',
			requiresTarget: false,
		});
	});

	it('groups character abilities ahead of remaining vault abilities without duplicates', () => {
		const refs = createAbilityLookup([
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
		]);

		const charAbilities: DerivedAbility[] = [
			{
				index: 0,
				ref: '[[Single-Weapon]]',
				displayName: 'Single Weapon',
				baseName: 'Single Weapon',
				groupTemplate: null,
				abilityType: 'Martial',
				xp: 15,
				baseScore: 2,
				puissantBonus: 0,
				effectiveScore: 2,
				hasAffinity: false,
				xpToNext: 15,
				suggestedSpecialties: [],
				gearBonuses: [],
				resolved: true,
			},
			{
				index: 1,
				ref: '[[Custom-Lore]]',
				displayName: 'Custom Lore',
				baseName: 'Custom Lore',
				groupTemplate: null,
				abilityType: null,
				xp: 5,
				baseScore: 1,
				puissantBonus: 0,
				effectiveScore: 1,
				hasAffinity: false,
				xpToNext: 10,
				suggestedSpecialties: [],
				gearBonuses: [],
				resolved: false,
			},
		];

		const groups = buildAbilityTargetGroups(charAbilities, refs);
		expect(groups.characterOptions).toEqual([
			{ value: '[[Single-Weapon|Single Weapon]]', label: 'Single Weapon' },
			{ value: '[[Custom-Lore]]', label: 'Custom Lore' },
		]);
		expect(groups.vaultOptions).toEqual([
			{ value: '[[Awareness]]', label: 'Awareness' },
			{ value: '[[Finesse]]', label: 'Finesse' },
		]);
	});

	it('matches legacy plain-text targets, abbreviations, and preserves unknown custom values', () => {
		const refs = createAbilityLookup([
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
		]);

		const abilityOptions = [
			{ value: '[[Single-Weapon|Single Weapon]]', label: 'Single Weapon' },
		];

		expect(
			matchTargetOptionValue('Single Weapon', 'ability', abilityOptions, refs),
		).toEqual({
			selectedValue: '[[Single-Weapon|Single Weapon]]',
		});

		expect(
			matchTargetOptionValue(
				'[[Single-Weapon]]',
				'ability',
				abilityOptions,
				refs,
			),
		).toEqual({
			selectedValue: '[[Single-Weapon|Single Weapon]]',
		});

		expect(
			matchTargetOptionValue(
				'Homebrew Skill',
				'ability',
				abilityOptions,
				refs,
			),
		).toEqual({
			selectedValue: 'Homebrew Skill',
			fallbackOption: { value: 'Homebrew Skill', label: 'Homebrew Skill' },
		});

		expect(
			matchTargetOptionValue(
				'int',
				'characteristic',
				CHARACTERISTIC_TARGET_OPTIONS,
				refs,
			),
		).toEqual({
			selectedValue: 'Intelligence',
		});

		expect(
			matchTargetOptionValue(
				'ignem',
				'art',
				[{ value: 'Ignem', label: 'Ignem' }],
				refs,
			),
		).toEqual({
			selectedValue: 'Ignem',
		});

		expect(resolveTargetPresentation('Single Weapon', 'ability', refs)).toEqual(
			{
				displayLabel: 'Single Weapon',
				linkRef: '[[Single-Weapon|Single Weapon]]',
			},
		);
	});

	it('lists multiple specialized instances of a group ability separately and resolves exact group targets', () => {
		const areaNote: AbilityRef = {
			path: 'abilities/Area-Lore.md',
			basename: 'Area-Lore',
			name: '(Area) Lore',
			aliases: ['(Area) Lore'],
			tags: [],
			category: 'ability',
			abilityType: 'General',
			specialties: ['geography', 'history'],
			untrained: false,
		};
		const refs = createAbilityLookup([areaNote]);
		const areaTemplate = parseAbilityGroupTemplate(areaNote.name)!;

		const charAbilities: DerivedAbility[] = [
			{
				index: 0,
				ref: '[[Area-Lore|Normandy Lore]]',
				displayName: 'Normandy Lore',
				baseName: '(Area) Lore',
				groupTemplate: areaTemplate,
				detail: 'Normandy',
				abilityType: 'General',
				xp: 15,
				baseScore: 2,
				puissantBonus: 0,
				effectiveScore: 2,
				hasAffinity: false,
				xpToNext: 15,
				suggestedSpecialties: ['geography', 'history'],
				gearBonuses: [],
				resolved: true,
			},
			{
				index: 1,
				ref: '[[Area-Lore|Stonehenge Lore]]',
				displayName: 'Stonehenge Lore',
				baseName: '(Area) Lore',
				groupTemplate: areaTemplate,
				detail: 'Stonehenge',
				abilityType: 'General',
				xp: 5,
				baseScore: 1,
				puissantBonus: 0,
				effectiveScore: 1,
				hasAffinity: false,
				xpToNext: 10,
				suggestedSpecialties: ['geography', 'history'],
				gearBonuses: [],
				resolved: true,
			},
		];

		const groups = buildAbilityTargetGroups(charAbilities, refs);
		expect(groups.characterOptions).toEqual([
			{ value: '[[Area-Lore|Normandy Lore]]', label: 'Normandy Lore' },
			{ value: '[[Area-Lore|Stonehenge Lore]]', label: 'Stonehenge Lore' },
		]);
		// Base group note remains available under Vault abilities for picking an unspecialized target
		expect(groups.vaultOptions).toEqual([
			{ value: '[[Area-Lore|(Area) Lore]]', label: '(Area) Lore' },
		]);

		const allOptions = [...groups.characterOptions, ...groups.vaultOptions];
		expect(
			matchTargetOptionValue(
				'[[Area-Lore|Stonehenge Lore]]',
				'ability',
				allOptions,
				refs,
			),
		).toEqual({
			selectedValue: '[[Area-Lore|Stonehenge Lore]]',
		});
		expect(
			matchTargetOptionValue(
				'[[Area-Lore|Provence Lore]]',
				'ability',
				allOptions,
				refs,
			),
		).toEqual({
			selectedValue: '[[Area-Lore|Provence Lore]]',
			fallbackOption: {
				value: '[[Area-Lore|Provence Lore]]',
				label: 'Provence Lore',
			},
		});
		expect(
			resolveTargetPresentation('[[Area-Lore|Normandy Lore]]', 'ability', refs),
		).toEqual({
			displayLabel: 'Normandy Lore',
			linkRef: '[[Area-Lore|Normandy Lore]]',
		});
	});
});
