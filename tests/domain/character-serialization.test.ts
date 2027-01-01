import { describe, expect, it } from 'vitest';
import {
	createDefaultCharacter,
	formatCharacterNoteName,
} from '../../src/domain/character/defaults';
import {
	computeCharacterSummary,
	deserializeCharacter,
	serializeCharacter,
} from '../../src/domain/character/serialization';
import { HERMETIC_HOUSES } from '../../src/domain/shared/types';
import type { ReferenceLookup } from '../../src/vault/reference-types';

const EMPTY_REFS: ReferenceLookup = {
	getAbility: () => undefined,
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
	listAbilities: () => [],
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

	it('includes all 12 official Hermetic Houses', () => {
		expect(HERMETIC_HOUSES).toEqual([
			'Bjornaer',
			'Bonisagus',
			'Criamon',
			'Ex Miscellanea',
			'Flambeau',
			'Guernicus',
			'Jerbiton',
			'Mercere',
			'Merinita',
			'Tremere',
			'Tytalus',
			'Verditius',
		]);
	});

	it('assigns house only for Magus defaults and formats note names appropriately', () => {
		const magus = createDefaultCharacter({
			name: 'Marius',
			characterType: 'Magus',
			house: ' Tremere ',
		});
		expect(magus.name).toBe('Marius');
		expect(magus.house).toBe('Tremere');

		const companion = createDefaultCharacter({
			name: 'Elena',
			characterType: 'Companion',
			house: 'Tremere',
		});
		expect(companion.house).toBe('');

		expect(formatCharacterNoteName('Marius', 'Magus', 'Tremere')).toBe(
			'Marius of Tremere',
		);
		expect(formatCharacterNoteName('Marius', 'Magus', 'Diedne')).toBe(
			'Marius of Diedne',
		);
		expect(formatCharacterNoteName('Marius', 'Magus', '')).toBe('Marius');
		expect(formatCharacterNoteName('Elena', 'Companion', 'Tremere')).toBe(
			'Elena',
		);
		expect(formatCharacterNoteName('Martin', 'Grog', 'Flambeau')).toBe(
			'Martin',
		);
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
		character.identity.covenantOfApprenticeship = '[[Durenmar]]';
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
		expect(restored.identity.covenantOfApprenticeship).toBe('[[Durenmar]]');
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

	it('defaults realm alignment by character type, round-trips it, and falls back gracefully for legacy notes', () => {
		const magus = createDefaultCharacter({
			name: 'Marius',
			characterType: 'Magus',
		});
		const companion = createDefaultCharacter({
			name: 'Elena',
			characterType: 'Companion',
		});
		const grog = createDefaultCharacter({
			name: 'Martin',
			characterType: 'Grog',
		});

		expect(magus.identity.realmAlignment).toBe('Magic');
		expect(companion.identity.realmAlignment).toBe('Mundane');
		expect(grog.identity.realmAlignment).toBe('Mundane');

		magus.identity.realmAlignment = 'Faerie';
		const derived = computeCharacterSummary(magus, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(magus, derived);
		expect(
			(serialized.data['identity'] as Record<string, unknown>)[
				'realm_alignment'
			],
		).toBe('Faerie');

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.identity.realmAlignment).toBe('Faerie');

		// Case-insensitive YAML value
		const lowerCaseRestored = deserializeCharacter(
			{ name: 'Holy Magus', character_type: 'Magus' },
			{ identity: { realm_alignment: 'divine' } },
		);
		expect(lowerCaseRestored.identity.realmAlignment).toBe('Divine');

		// Legacy note without realm_alignment defaults based on characterType
		const legacyMagus = deserializeCharacter(
			{ name: 'Legacy Magus', character_type: 'Magus' },
			{ identity: { gender: 'Female' } },
		);
		const legacyCompanion = deserializeCharacter(
			{ name: 'Legacy Companion', character_type: 'Companion' },
			{ identity: { gender: 'Male' } },
		);
		expect(legacyMagus.identity.realmAlignment).toBe('Magic');
		expect(legacyCompanion.identity.realmAlignment).toBe('Mundane');
	});

	it('round-trips optional SpellEntry.level for General spells while omitting it for fixed-level spells', () => {
		const magus = createDefaultCharacter({ name: 'Marius' });
		magus.spells = [
			{
				ref: '[[Ball-of-Abysmal-Flame]]',
				masteryXp: 0,
				masteryAbilities: [],
			},
			{
				ref: '[[Aegis-of-the-Hearth]]',
				level: 25,
				masteryXp: 5,
				masteryAbilities: ['Still Casting'],
			},
		];

		const derived = computeCharacterSummary(magus, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(magus, derived);
		const serializedSpells = serialized.data['spells'] as Record<
			string,
			unknown
		>[];

		expect('level' in (serializedSpells[0] ?? {})).toBe(false);
		expect(serializedSpells[1]?.['level']).toBe(25);

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.spells[0]?.level).toBeUndefined();
		expect(restored.spells[1]?.level).toBe(25);
	});

	it('round-trips optional magicalFocus and potentMagic flags on SpellEntry', () => {
		const magus = createDefaultCharacter({ name: 'Marius' });
		magus.spells = [
			{
				ref: '[[Pilum-of-Fire]]',
				masteryXp: 0,
				masteryAbilities: [],
			},
			{
				ref: '[[Ball-of-Abysmal-Flame]]',
				magicalFocus: true,
				potentMagic: 'major',
				masteryXp: 0,
				masteryAbilities: [],
			},
		];

		const derived = computeCharacterSummary(magus, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(magus, derived);
		const serializedSpells = serialized.data['spells'] as Record<
			string,
			unknown
		>[];

		expect('magical_focus' in (serializedSpells[0] ?? {})).toBe(false);
		expect('potent_magic' in (serializedSpells[0] ?? {})).toBe(false);
		expect(serializedSpells[1]?.['magical_focus']).toBe(true);
		expect(serializedSpells[1]?.['potent_magic']).toBe('major');

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.spells[0]?.magicalFocus).toBeUndefined();
		expect(restored.spells[0]?.potentMagic).toBeUndefined();
		expect(restored.spells[1]?.magicalFocus).toBe(true);
		expect(restored.spells[1]?.potentMagic).toBe('major');
	});

	it('round-trips optional applySpecialty tri-state on WeaponItemEntry', () => {
		const ch = createDefaultCharacter({
			name: 'Roland',
			characterType: 'Companion',
		});
		ch.equipment.weapons = [
			{ ref: '[[Long-Sword]]', equipped: true },
			{ ref: '[[Short-Sword]]', equipped: false, applySpecialty: true },
			{ ref: '[[Dagger]]', equipped: true, applySpecialty: false },
		];

		const derived = computeCharacterSummary(ch, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(ch, derived);
		const serializedEquipment = serialized.data['equipment'] as Record<
			string,
			unknown
		>;
		const serializedWeapons = serializedEquipment['weapons'] as Record<
			string,
			unknown
		>[];

		expect('apply_specialty' in (serializedWeapons[0] ?? {})).toBe(false);
		expect(serializedWeapons[1]?.['apply_specialty']).toBe(true);
		expect(serializedWeapons[2]?.['apply_specialty']).toBe(false);

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.equipment.weapons[0]?.applySpecialty).toBeUndefined();
		expect(restored.equipment.weapons[1]?.applySpecialty).toBe(true);
		expect(restored.equipment.weapons[2]?.applySpecialty).toBe(false);
	});

	it('round-trips combatStatModifiers and status.berserk while omitting them when empty/inactive', () => {
		const plain = createDefaultCharacter({ name: 'Martin', characterType: 'Grog' });
		const plainDerived = computeCharacterSummary(plain, EMPTY_REFS, {
			linkedData: {},
		});
		const plainSerialized = serializeCharacter(plain, plainDerived);
		const plainEquipment = plainSerialized.data['equipment'] as Record<
			string,
			unknown
		>;
		const plainStatus = plainSerialized.data['status'] as Record<string, unknown>;
		expect('combat_stat_modifiers' in plainEquipment).toBe(false);
		expect('berserk' in plainStatus).toBe(false);

		const ch = createDefaultCharacter({ name: 'Ulf', characterType: 'Companion' });
		ch.status.berserk = true;
		ch.equipment.combatStatModifiers = [
			{
				label: 'Thick Hide',
				target: 'soak',
				bonus: 2,
				permanent: true,
				notes: 'Natural',
			},
			{
				label: 'Doublet of Impenetrable Silk',
				target: 'soak',
				bonus: 3,
				permanent: false,
				active: true,
			},
			{
				label: 'Higher Ground',
				target: 'attack',
				bonus: 1,
				permanent: false,
				active: false,
			},
			{
				label: 'Edge of the Razor',
				target: 'damage',
				bonus: 2,
				permanent: true,
			},
		];

		const derived = computeCharacterSummary(ch, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(ch, derived);
		const serializedEquipment = serialized.data['equipment'] as Record<
			string,
			unknown
		>;
		const serializedStatus = serialized.data['status'] as Record<
			string,
			unknown
		>;
		expect(serializedStatus['berserk']).toBe(true);
		expect(serializedEquipment['combat_stat_modifiers']).toEqual([
			{
				label: 'Thick Hide',
				target: 'soak',
				bonus: 2,
				permanent: true,
				notes: 'Natural',
			},
			{
				label: 'Doublet of Impenetrable Silk',
				target: 'soak',
				bonus: 3,
				permanent: false,
				active: true,
			},
			{
				label: 'Higher Ground',
				target: 'attack',
				bonus: 1,
				permanent: false,
			},
			{
				label: 'Edge of the Razor',
				target: 'damage',
				bonus: 2,
				permanent: true,
			},
		]);

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.status.berserk).toBe(true);
		expect(restored.equipment.combatStatModifiers).toEqual([
			{
				label: 'Thick Hide',
				target: 'soak',
				bonus: 2,
				permanent: true,
				notes: 'Natural',
			},
			{
				label: 'Doublet of Impenetrable Silk',
				target: 'soak',
				bonus: 3,
				permanent: false,
				active: true,
			},
			{
				label: 'Higher Ground',
				target: 'attack',
				bonus: 1,
				permanent: false,
			},
			{
				label: 'Edge of the Razor',
				target: 'damage',
				bonus: 2,
				permanent: true,
			},
		]);

		// Legacy soak_modifiers fallback defaults target to 'soak'
		const legacyRestored = deserializeCharacter(
			{ name: 'Legacy', character_type: 'Companion' },
			{
				equipment: {
					soak_modifiers: [{ label: 'Hide', bonus: 2, permanent: true }],
				},
			},
		);
		expect(legacyRestored.equipment.combatStatModifiers).toEqual([
			{ label: 'Hide', target: 'soak', bonus: 2, permanent: true },
		]);
	});

	it('round-trips AbilityEntry.detail for group abilities while omitting it when empty', () => {
		const ch = createDefaultCharacter({ name: 'Marius' });
		ch.abilities = [
			{
				ref: '[[Area-Lore|Normandy Lore]]',
				detail: 'Normandy',
				xp: 15,
				specialty: 'history',
			},
			{
				ref: '[[Awareness]]',
				xp: 5,
			},
		];

		const derived = computeCharacterSummary(ch, EMPTY_REFS, { linkedData: {} });
		const serialized = serializeCharacter(ch, derived);
		const serializedAbilities = serialized.data['abilities'] as Record<
			string,
			unknown
		>[];
		expect(serializedAbilities[0]?.['detail']).toBe('Normandy');
		expect('detail' in (serializedAbilities[1] ?? {})).toBe(false);

		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.abilities[0]).toEqual({
			ref: '[[Area-Lore|Normandy Lore]]',
			detail: 'Normandy',
			xp: 15,
			specialty: 'history',
			notes: undefined,
		});
		expect(restored.abilities[1]?.detail).toBeUndefined();
	});

	it('round-trips gear, weapon ammo_ref, bruises, and mounted status cleanly while omitting empty optional fields', () => {
		const ch = createDefaultCharacter({ name: 'Mounted Archer', characterType: 'Companion' });
		ch.equipment.weapons = [
			{
				ref: '[[Long-Bow]]',
				equipped: true,
				ammoRef: '[[Armor-Piercing-Arrow]]',
			},
		];
		ch.equipment.gear = [
			{
				ref: '[[The-Grog-Pack]]',
				quantity: 1,
				load: 4,
				carried: true,
				combatDrop: true,
			},
			{
				ref: '[[Centaury]]',
				quantity: 2,
				carried: true,
				enriched: true,
				notes: 'Moon-dried',
			},
		];
		ch.status.bruises = {
			light: 2,
			medium: 1,
			heavy: 0,
			incapacitated: 0,
			fatal: 0,
		};
		ch.status.mounted = true;
		ch.status.mountUntrained = true;
		ch.status.mountGait = 'canter';

		const derived = computeCharacterSummary(ch, EMPTY_REFS, { linkedData: {} });
		const serialized = serializeCharacter(ch, derived);
		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);

		expect(restored.equipment.weapons[0]?.ammoRef).toBe(
			'[[Armor-Piercing-Arrow]]',
		);
		expect(restored.equipment.gear).toEqual([
			{
				ref: '[[The-Grog-Pack]]',
				quantity: 1,
				load: 4,
				carried: true,
				combatDrop: true,
			},
			{
				ref: '[[Centaury]]',
				quantity: 2,
				carried: true,
				enriched: true,
				notes: 'Moon-dried',
			},
		]);
		expect(restored.status.bruises).toEqual({
			light: 2,
			medium: 1,
			heavy: 0,
			incapacitated: 0,
			fatal: 0,
		});
		expect(restored.status.mounted).toBe(true);
		expect(restored.status.mountUntrained).toBe(true);
		expect(restored.status.mountGait).toBe('canter');

		// Empty optional fields are omitted
		const bare = createDefaultCharacter({ name: 'Bare' });
		const bareDerived = computeCharacterSummary(bare, EMPTY_REFS, {
			linkedData: {},
		});
		const bareSerialized = serializeCharacter(bare, bareDerived);
		const bareEquip = bareSerialized.data['equipment'] as Record<
			string,
			unknown
		>;
		const bareStatus = bareSerialized.data['status'] as Record<string, unknown>;
		expect('gear' in bareEquip).toBe(false);
		expect('bruises' in bareStatus).toBe(false);
		expect('mounted' in bareStatus).toBe(false);
		expect('mount_untrained' in bareStatus).toBe(false);
		expect('mount_gait' in bareStatus).toBe(false);
	});

	it('handles legacy notes, zero quantities/loads, all-zero bruises, and whitespace-only strings', () => {
		const legacy = deserializeCharacter(
			{ name: 'Legacy Knight', character_type: 'Companion' },
			{
				equipment: {
					weapons: [{ ref: '[[Long-Sword]]', equipped: true, ammo_ref: '   ', notes: '  ' }],
					gear: [
						{ ref: '[[Herb]]', quantity: 0, load: 0, notes: '  ' },
						{ ref: '[[Negative]]', quantity: -3, load: -1, carried: false },
					],
				},
				status: {
					wounds: { light: 0, medium: 0, heavy: 0, incapacitated: 0 },
					bruises: { light: 0, medium: 0, heavy: 0, incapacitated: 0, fatal: 0 },
					mounted: false,
					mount_untrained: false,
					mount_gait: 'stationary',
				},
			},
		);

		expect(legacy.equipment.weapons[0]?.ammoRef).toBeUndefined();
		expect(legacy.equipment.weapons[0]?.notes).toBeUndefined();
		expect(legacy.equipment.gear).toEqual([
			{ ref: '[[Herb]]', quantity: 0, load: 0, carried: true },
			{ ref: '[[Negative]]', quantity: 0, carried: false },
		]);
		expect(legacy.status.bruises).toBeUndefined();
		expect(legacy.status.mounted).toBeUndefined();
		expect(legacy.status.mountUntrained).toBeUndefined();
		expect(legacy.status.mountGait).toBeUndefined();

		const invalidGait = deserializeCharacter(
			{ name: 'Invalid Gait', character_type: 'Companion' },
			{
				status: {
					mount_gait: 'flying',
				},
			},
		);
		expect(invalidGait.status.mountGait).toBeUndefined();

		const derived = computeCharacterSummary(legacy, EMPTY_REFS, {
			linkedData: {},
		});
		const serialized = serializeCharacter(legacy, derived);
		const sEquip = serialized.data['equipment'] as Record<string, unknown>;
		const sWeapons = sEquip['weapons'] as Record<string, unknown>[];
		expect('ammo_ref' in (sWeapons[0] ?? {})).toBe(false);
		expect('bruises' in (serialized.data['status'] as Record<string, unknown>)).toBe(false);
	});

	it('round-trips rawVis, normalizes art and realm values, skips invalid entries, and omits raw_vis when empty', () => {
		const ch = createDefaultCharacter({ name: 'Vis Keeper', characterType: 'Magus' });
		ch.equipment.rawVis = [
			{
				art: 'Ignem',
				realm: 'Magic',
				pawns: 4,
				physicalForm: 'Red amber beads',
				carried: true,
				load: 0.5,
				notes: 'Harvested from hearth aura',
			},
			{
				art: 'Mentem',
				realm: 'Faerie',
				pawns: 2,
				carried: false,
			},
			{
				art: 'Vim',
				realm: 'Infernal',
				pawns: 1,
				physicalForm: 'Brimstone chip',
				carried: true,
			},
		];

		const derived = computeCharacterSummary(ch, EMPTY_REFS, { linkedData: {} });
		const serialized = serializeCharacter(ch, derived);
		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);

		expect(restored.equipment.rawVis).toEqual(ch.equipment.rawVis);

		// Empty rawVis is omitted from serialized YAML
		const bare = createDefaultCharacter({ name: 'No Vis' });
		const bareDerived = computeCharacterSummary(bare, EMPTY_REFS, {
			linkedData: {},
		});
		const bareSerialized = serializeCharacter(bare, bareDerived);
		const bareEquip = bareSerialized.data['equipment'] as Record<
			string,
			unknown
		>;
		expect('raw_vis' in bareEquip).toBe(false);

		// Normalization, defaults, and skipping invalid/missing arts
		const normalized = deserializeCharacter(
			{ name: 'Hand Edited', character_type: 'Magus' },
			{
				equipment: {
					raw_vis: [
						{
							art: '[[ignem]]',
							pawns: 3.8,
							physical_form: '  Ash vial  ',
							notes: '  ',
						},
						{
							art: 'auram',
							realm: 'feary',
							pawns: 2,
							carried: false,
							load: -1,
						},
						{
							art: 'corpUS',
							realm: 'faery',
							pawns: -5,
						},
						{
							art: 'terram',
							realm: 'unknown_realm',
							pawns: 1,
						},
						{
							art: 'not-an-art',
							pawns: 5,
						},
						{
							pawns: 2,
						},
					],
				},
			},
		);

		expect(normalized.equipment.rawVis).toEqual([
			{
				art: 'Ignem',
				realm: 'Magic',
				pawns: 3,
				physicalForm: 'Ash vial',
				carried: true,
			},
			{
				art: 'Auram',
				realm: 'Faerie',
				pawns: 2,
				carried: false,
			},
			{
				art: 'Corpus',
				realm: 'Faerie',
				pawns: 0,
				carried: true,
			},
			{
				art: 'Terram',
				realm: 'Magic',
				pawns: 1,
				carried: true,
			},
		]);
	});
});
