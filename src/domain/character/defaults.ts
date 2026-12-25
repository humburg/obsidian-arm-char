import {
	CHARACTERISTIC_KEYS,
	type CharacterType,
	type CharacteristicKey,
} from '../shared/types';
import type { CharacterData, CharacteristicEntry } from './types';

function createDefaultCharacteristics(): Record<
	CharacteristicKey,
	CharacteristicEntry
> {
	const result = {} as Record<CharacteristicKey, CharacteristicEntry>;
	for (const key of CHARACTERISTIC_KEYS) {
		result[key] = { score: 0, agingPoints: 0 };
	}
	return result;
}

export interface CreateCharacterOptions {
	name?: string;
	characterType?: CharacterType;
}

/** Creates a blank default character state for a Magus, Companion, or Grog. */
export function createDefaultCharacter(
	options?: CreateCharacterOptions,
): CharacterData {
	const characterType: CharacterType = options?.characterType ?? 'Magus';
	const defaultConfidenceScore = characterType === 'Grog' ? 0 : 1;
	const defaultConfidencePoints = characterType === 'Grog' ? 0 : 3;

	return {
		name: options?.name?.trim() || 'Unnamed Character',
		characterType,
		house: '',
		covenant: '',
		laboratory: '',
		age: 25,
		apparentAge: 25,
		size: 0,
		confidenceScore: defaultConfidenceScore,
		confidencePoints: defaultConfidencePoints,
		identity: {
			gender: '',
			parens: '',
			sigil: '',
		},
		characteristics: createDefaultCharacteristics(),
		virtues: [],
		flaws: [],
		abilities: [],
		arts: {},
		spells: [],
		equipment: {
			armor: [],
			weapons: [],
			miscLoad: 0,
		},
		status: {
			wounds: {
				light: 0,
				medium: 0,
				heavy: 0,
				incapacitated: 0,
			},
			fatigueLevel: 0,
			longTermFatigue: 0,
			warpingXp: 0,
			decrepitudeXp: 0,
		},
		personalityTraits: [],
		reputations: [],
		advancementLog: [],
	};
}
