import type {
	Art,
	CharacterType,
	CharacteristicKey,
	LinkRef,
	Season,
} from '../shared/types';

export interface CharacteristicEntry {
	score: number;
	agingPoints: number;
}

export interface VirtueFlawEntry {
	ref: LinkRef;
	target?: string;
	notes?: string;
}

export interface AbilityEntry {
	ref: LinkRef;
	xp: number;
	specialty?: string;
	notes?: string;
}

export interface ArtEntry {
	xp: number;
}

export interface SpellEntry {
	ref: LinkRef;
	masteryXp: number;
	masteryAbilities: string[];
	notes?: string;
}

export interface ArmorItemEntry {
	ref: LinkRef;
	coverage: 'partial' | 'full';
	equipped: boolean;
	notes?: string;
}

export interface WeaponItemEntry {
	ref: LinkRef;
	equipped: boolean;
	notes?: string;
}

export interface PersonalityTraitEntry {
	name: string;
	score: number;
}

export interface ReputationEntry {
	name: string;
	score: number;
	type: string;
}

export interface AdvancementEntry {
	year: number;
	season: Season;
	activity: string;
	sourceQuality?: number;
	notes?: string;
}

export interface WoundCounts {
	light: number;
	medium: number;
	heavy: number;
	incapacitated: number;
}

export interface CharacterData {
	name: string;
	characterType: CharacterType;
	house: string;
	covenant: LinkRef;
	laboratory: LinkRef;
	age: number;
	apparentAge: number;
	size: number;
	confidenceScore: number;
	confidencePoints: number;
	identity: {
		bornYear?: number;
		gender: string;
		parens: LinkRef;
		sigil: string;
	};
	characteristics: Record<CharacteristicKey, CharacteristicEntry>;
	virtues: VirtueFlawEntry[];
	flaws: VirtueFlawEntry[];
	abilities: AbilityEntry[];
	arts: Partial<Record<Art, ArtEntry>>;
	spells: SpellEntry[];
	equipment: {
		armor: ArmorItemEntry[];
		weapons: WeaponItemEntry[];
		miscLoad: number;
	};
	status: {
		wounds: WoundCounts;
		fatigueLevel: number;
		longTermFatigue: number;
		warpingXp: number;
		decrepitudeXp: number;
	};
	personalityTraits: PersonalityTraitEntry[];
	reputations: ReputationEntry[];
	advancementLog: AdvancementEntry[];
}

/** Phase 1 minimal derived stats (expanded in Phase 2 with full rules engine). */
export interface DerivedCharacterSummary {
	warpingScore: number;
	decrepitudeScore: number;
}
