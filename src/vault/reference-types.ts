export type ReferenceCategory =
	| 'ability'
	| 'virtue'
	| 'flaw'
	| 'spell'
	| 'guideline'
	| 'armor'
	| 'melee-weapon'
	| 'missile-weapon'
	| 'natural-weapon';

export interface BaseReferenceNote {
	path: string;
	basename: string;
	name: string;
	aliases: string[];
	tags: string[];
	category: ReferenceCategory;
}

export interface AbilityRef extends BaseReferenceNote {
	category: 'ability';
	abilityType: string;
	specialties: string[];
	untrained: boolean;
}

/** Typically `'Minor'`, `'Major'`, or `'Free'`, while allowing custom homebrew values. */
export type VirtueFlawCost = string;

export type VirtueFlawTargetKind =
	| 'art'
	| 'technique'
	| 'form'
	| 'ability'
	| 'characteristic'
	| 'text';

export type VirtueFlawSelectionLimit = 'once' | 'twice' | 'multiple';

export type AbilityAccessCategory =
	| 'Academic'
	| 'Arcane'
	| 'Martial'
	| 'Supernatural';

export interface VirtueRef extends BaseReferenceNote {
	category: 'virtue';
	cost: VirtueFlawCost;
	costs?: string[];
	types: string[];
	fixedTypes?: string[];
	typeChoices?: string[];
	properties: string[];
	targetType?: VirtueFlawTargetKind;
	selection?: VirtueFlawSelectionLimit;
	selectionNote?: string;
	exclusivityGroup?: string;
	incompatibleWith?: string[];
	incompatibilityNote?: string;
	/**
	 * Restricted ability categories unlocked by this Virtue, parsed from `unlocks_ability_types`.
	 * Present (possibly empty `[]`) when explicitly declared in frontmatter; `undefined` when absent.
	 */
	unlocksAbilityTypes?: AbilityAccessCategory[];
	/** Specific Abilities (typically Supernatural Abilities) granted/unlocked by this Virtue. */
	unlocksAbilities?: string[];
	/** Optional qualifier note from `unlocks_ability_types_note` (e.g. `"Choose one"`). */
	unlocksAbilityTypesNote?: string;
	grogDisallowed?: boolean;
}

export interface FlawRef extends BaseReferenceNote {
	category: 'flaw';
	cost: VirtueFlawCost;
	costs?: string[];
	types: string[];
	fixedTypes?: string[];
	typeChoices?: string[];
	properties: string[];
	targetType?: VirtueFlawTargetKind;
	selection?: VirtueFlawSelectionLimit;
	selectionNote?: string;
	exclusivityGroup?: string;
	incompatibleWith?: string[];
	incompatibilityNote?: string;
	/**
	 * Restricted ability categories unlocked by this Flaw, parsed from `unlocks_ability_types`.
	 * Present (possibly empty `[]`) when explicitly declared in frontmatter; `undefined` when absent.
	 */
	unlocksAbilityTypes?: AbilityAccessCategory[];
	/** Specific Abilities (typically Supernatural Abilities) granted/unlocked by this Flaw. */
	unlocksAbilities?: string[];
	/** Optional qualifier note from `unlocks_ability_types_note` (e.g. `"Choose one"`). */
	unlocksAbilityTypesNote?: string;
	grogDisallowed?: boolean;
}

export interface SpellRef extends BaseReferenceNote {
	category: 'spell';
	technique: string;
	form: string;
	arts: string;
	level: number | null;
	isGeneral: boolean;
	techniqueRequisites: string[];
	formRequisites: string[];
	range: string;
	duration: string;
	target: string;
	ritual: boolean;
	baseLevel: number | null;
	rangeMagnitude: number | null;
	durationMagnitude: number | null;
	targetMagnitude: number | null;
	additionalMagnitudes: number | null;
	totalMagnitudes: number | null;
	guideline: string | null;
}

export interface GuidelineRef extends BaseReferenceNote {
	category: 'guideline';
	technique: string;
	form: string;
	arts: string;
}

export interface ArmorRef extends BaseReferenceNote {
	category: 'armor';
	partialProt: number | null;
	partialLoad: number | null;
	fullProt: number | null;
	fullLoad: number | null;
	cost: string | null;
}

export type WeaponKind = 'melee' | 'missile' | 'natural';

export interface WeaponRef extends BaseReferenceNote {
	category: 'melee-weapon' | 'missile-weapon' | 'natural-weapon';
	weaponKind: WeaponKind;
	ability: string;
	init: number | null;
	atk: number | null;
	dfn: number | null;
	dam: number | null;
	range: number | null;
	strength: number | null;
	load: number | null;
	cost: string | null;
	twoHanded: boolean;
	footnote: string | null;
}

export type AnyReferenceNote =
	| AbilityRef
	| VirtueRef
	| FlawRef
	| SpellRef
	| GuidelineRef
	| ArmorRef
	| WeaponRef;

/**
 * Pure read-only lookup contract consumed by the headless domain rules engine
 * without introducing any dependency on Obsidian runtime types.
 */
export interface ReferenceLookup {
	getAbility(ref: string): AbilityRef | undefined;
	getVirtue(ref: string): VirtueRef | undefined;
	getFlaw(ref: string): FlawRef | undefined;
	getSpell(ref: string): SpellRef | undefined;
	getGuideline(ref: string): GuidelineRef | undefined;
	getArmor(ref: string): ArmorRef | undefined;
	getWeapon(ref: string): WeaponRef | undefined;
	listAbilities(): AbilityRef[];
	listVirtues(): VirtueRef[];
	listFlaws(): FlawRef[];
	listSpells(): SpellRef[];
	listGuidelines(): GuidelineRef[];
	listArmor(): ArmorRef[];
	listWeapons(kind?: WeaponKind): WeaponRef[];
}
