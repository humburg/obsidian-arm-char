import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../../src/domain/character/defaults';
import {
	computeCharacterSummary,
	deserializeCharacter,
	serializeCharacter,
} from '../../src/domain/character/serialization';
import type { ReferenceLookup } from '../../src/vault/reference-types';

const EMPTY_REFS: ReferenceLookup = {
	getAbility: () => undefined,
	getVirtue: () => undefined,
	getFlaw: () => undefined,
	getSpell: () => undefined,
	getGuideline: () => undefined,
	getArmor: () => undefined,
	getWeapon: () => undefined,
	listAbilities: () => [],
	listVirtues: () => [],
	listFlaws: () => [],
	listSpells: () => [],
	listArmor: () => [],
	listWeapons: () => [],
};

describe('Character defaults and serialization', () => {
	it('sets appropriate Confidence defaults for Magus, Companion, and Grog', () => {
		const magus = createDefaultCharacter({
			name: 'Marius',
			characterType: 'Magus',
		});
		expect(magus.confidenceScore).toBe(1);
		expect(magus.confidencePoints).toBe(3);

		const grog = createDefaultCharacter({
			name: 'Martin',
			characterType: 'Grog',
		});
		expect(grog.confidenceScore).toBe(0);
		expect(grog.confidencePoints).toBe(0);
	});

	it('round-trips character data and syncs derived scores into frontmatter', () => {
		const character = createDefaultCharacter({
			name: 'Marius of Tremere',
			characterType: 'Magus',
		});
		character.house = 'Tremere';
		character.covenant = '[[Durenmar]]';
		character.characteristics.int.score = 3;
		character.abilities.push({
			ref: '[[Chirurgy]]',
			xp: 15,
			specialty: 'binding wounds',
		});
		character.arts.Ignem = { xp: 55 };
		character.status.warpingXp = 15; // Warping Score 2

		const derived = computeCharacterSummary(character, EMPTY_REFS, {
			linkedData: {},
		});
		expect(derived.warpingScore).toBe(2);

		const serialized = serializeCharacter(character, derived);
		expect(serialized.frontmatterPatch['warping_score']).toBe(2);
		expect(serialized.frontmatterPatch['arm_sheet']).toBe('character');

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.name).toBe('Marius of Tremere');
		expect(restored.house).toBe('Tremere');
		expect(restored.covenant).toBe('[[Durenmar]]');
		expect(restored.characteristics.int.score).toBe(3);
		expect(restored.abilities).toEqual([
			{ ref: '[[Chirurgy]]', xp: 15, specialty: 'binding wounds', notes: undefined },
		]);
		expect(restored.arts.Ignem).toEqual({ xp: 55 });
		expect(restored.status.warpingXp).toBe(15);
	});
});
