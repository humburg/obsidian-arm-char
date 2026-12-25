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

	it('round-trips optional bio, description, status, equipment, and advancement fields while omitting empty ones', () => {
		const character = createDefaultCharacter({
			name: 'Aurelia of Bonisagus',
			characterType: 'Magus',
		});
		character.characteristics.int.description = 'Quick-witted';
		character.identity.player = 'Peter';
		character.identity.saga = 'Rhine Tribunal';
		character.identity.birthName = 'Aurelia';
		character.identity.origin = 'Bavaria';
		character.identity.religion = 'Christian';
		character.identity.title = 'Magus';
		character.identity.appearance = 'Tall, dark hair';
		character.identity.domusMagna = 'Durenmar';
		character.identity.covenantOfApprenticeship = 'Durenmar';
		character.status.agingEffects = 'Grey temples';
		character.status.warpingEffects = 'Faint smell of ozone';
		character.status.twilightScars = 'Silver eyes';
		character.status.longevityRitualModifier = -7;
		character.equipment.combatModifiers = '+1 on familiar ground';
		character.equipment.miscGear = 'Writing kit, 2 pawns Vim vis';
		character.advancementLog.push({
			year: 1220,
			season: 'Spring',
			activity: 'Studied Ignem summa',
			sourceQuality: 12,
		});

		const derived = computeCharacterSummary(character, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(character, derived);
		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);

		expect(restored.characteristics.int.description).toBe('Quick-witted');
		expect(restored.characteristics.per.description).toBeUndefined();
		expect(restored.identity.player).toBe('Peter');
		expect(restored.identity.domusMagna).toBe('Durenmar');
		expect(restored.status.longevityRitualModifier).toBe(-7);
		expect(restored.status.twilightScars).toBe('Silver eyes');
		expect(restored.equipment.combatModifiers).toBe('+1 on familiar ground');
		expect(restored.equipment.miscGear).toBe('Writing kit, 2 pawns Vim vis');
		expect(restored.advancementLog).toEqual([
			{
				year: 1220,
				season: 'Spring',
				activity: 'Studied Ignem summa',
				sourceQuality: 12,
				notes: undefined,
			},
		]);
	});
});
