import type {
	Art,
	CharacterType,
	CharacteristicKey,
	Form,
	LinkRef,
	RealmAlignment,
	Season,
} from '../shared/types';
import type {
	AbilityAccessCategory,
	VirtueFlawTargetKind,
	WeaponKind,
} from '../../vault/reference-types';
import type { AbilityGroupTemplate } from './ability-groups';
import type { CharacterCreationState } from './creation-types';

export interface CharacteristicEntry {
	score: number;
	agingPoints: number;
	description?: string;
}

export interface VirtueFlawEntry {
	ref: LinkRef;
	target?: string;
	cost?: string;
	type?: string;
	/** Selected restricted Ability category for "Choose one" traits (e.g. Custos, Wise One). */
	abilityAccess?: AbilityAccessCategory;
	notes?: string;
}

export interface AbilityEntry {
	ref: LinkRef;
	/** Variable part for group abilities like "(Area) Lore" ("Normandy") or "(Living Language)" ("French"). */
	detail?: string;
	xp: number;
	specialty?: string;
	notes?: string;
}

export interface ArtEntry {
	xp: number;
}

export type PotentMagicTier = 'minor' | 'major';

export type SpellCreationStage = 'apprenticeship' | 'post-gauntlet';

export interface PotentMagicTrait {
	targetLabel?: string;
	cost: 'Minor' | 'Major';
	bonus: 3 | 6;
}

export interface SpellEntry {
	ref: LinkRef;
	level?: number;
	magicalFocus?: boolean;
	potentMagic?: PotentMagicTier;
	/** Optional creation stage provenance when created via Guided Character Creation. */
	creationStage?: SpellCreationStage;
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
	/**
	 * Explicit override for whether the weapon's Ability speciality (+1) applies.
	 * When `undefined`, the sheet guesses automatically by matching the weapon name
	 * against the Ability's speciality.
	 */
	applySpecialty?: boolean;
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

export interface CharacterIdentity {
	bornYear?: number;
	gender: string;
	parens: LinkRef;
	sigil: string;
	player?: string;
	saga?: string;
	birthName?: string;
	origin?: string;
	religion?: string;
	realmAlignment: RealmAlignment;
	title?: string;
	appearance?: string;
	domusMagna?: string;
	covenantOfApprenticeship?: LinkRef;
}

export type CombatModifierTarget =
	| 'soak'
	| 'init'
	| 'attack'
	| 'defense'
	| 'damage';

export interface CombatModifierEntry {
	label: string;
	target: CombatModifierTarget;
	bonus: number;
	permanent: boolean;
	/** For situational modifiers (`permanent: false`), whether currently active in Play mode. */
	active?: boolean;
	notes?: string;
}

export interface CharacterEquipment {
	armor: ArmorItemEntry[];
	weapons: WeaponItemEntry[];
	miscLoad: number;
	combatStatModifiers: CombatModifierEntry[];
	combatModifiers?: string;
	miscGear?: string;
}

export interface CharacterStatus {
	wounds: WoundCounts;
	fatigueLevel: number;
	longTermFatigue: number;
	/** Active Play-mode toggle when the character has the Berserk Virtue (+2 Atk, -2 Dfn, +2 Soak). */
	berserk?: boolean;
	warpingXp: number;
	decrepitudeXp: number;
	agingEffects?: string;
	warpingEffects?: string;
	twilightScars?: string;
	longevityRitualModifier?: number;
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
	identity: CharacterIdentity;
	characteristics: Record<CharacteristicKey, CharacteristicEntry>;
	virtues: VirtueFlawEntry[];
	flaws: VirtueFlawEntry[];
	abilities: AbilityEntry[];
	arts: Partial<Record<Art, ArtEntry>>;
	spells: SpellEntry[];
	equipment: CharacterEquipment;
	status: CharacterStatus;
	personalityTraits: PersonalityTraitEntry[];
	reputations: ReputationEntry[];
	advancementLog: AdvancementEntry[];
	creation?: CharacterCreationState;
}

export interface DerivedCharacteristic {
	key: CharacteristicKey;
	baseScore: number;
	virtueFlawBonus: number;
	effectiveScore: number;
	agingPoints: number;
	description?: string;
}

export interface DerivedVirtueFlaw {
	index: number;
	ref: LinkRef;
	displayName: string;
	cost: string | null;
	availableCosts: string[];
	requiresCostChoice: boolean;
	isCostMissing: boolean;
	points: number;
	types: string[];
	availableTypes: string[];
	requiresTypeChoice: boolean;
	isTypeMissing: boolean;
	availableAbilityAccessChoices: AbilityAccessCategory[];
	requiresAbilityAccessChoice: boolean;
	isAbilityAccessMissing: boolean;
	chosenAbilityAccess?: AbilityAccessCategory;
	target?: string;
	targetKind: VirtueFlawTargetKind;
	requiresTarget: boolean;
	isTargetMissing: boolean;
	prerequisiteWarning?: string;
	selectionWarnings: string[];
	restrictionWarnings: string[];
	targetDisplayLabel?: string;
	targetLinkRef?: LinkRef;
	notes?: string;
	resolved: boolean;
}

export interface DerivedAbility {
	index: number;
	ref: LinkRef;
	displayName: string;
	/** Base ability note name (e.g. "(Area) Lore"), useful for tooltips and edit-mode link badges. */
	baseName: string;
	/** Parsed template when this ability represents a parameterized group (e.g. "(Area) Lore"). */
	groupTemplate: AbilityGroupTemplate | null;
	/** Variable value entered for a group ability (e.g. "Normandy", "French", "Blacksmith"). */
	detail?: string;
	abilityType: string | null;
	xp: number;
	baseScore: number;
	puissantBonus: number;
	effectiveScore: number;
	hasAffinity: boolean;
	xpToNext: number;
	specialty?: string;
	suggestedSpecialties: string[];
	notes?: string;
	resolved: boolean;
}

export interface DerivedArt {
	art: Art;
	xp: number;
	baseScore: number;
	puissantBonus: number;
	effectiveScore: number;
	hasAffinity: boolean;
	isDeficient: boolean;
	xpToNext: number;
}

export interface DerivedWoundRanges {
	step: number;
	light: string;
	medium: string;
	heavy: string;
	incapacitated: string;
	dead: string;
}

export interface DerivedWoundSummary {
	ranges: DerivedWoundRanges;
	penalty: number;
	isIncapacitated: boolean;
}

export interface FatigueLevelInfo {
	level: number;
	label: string;
	penalty: number | null;
	recovery: string;
}

export interface DerivedFatigueSummary {
	level: number;
	effectiveLevel: number;
	longTermLevel: number;
	label: string;
	penalty: number;
	isUnconscious: boolean;
	recovery: string;
}

export interface DerivedArmorItem {
	index: number;
	ref: LinkRef;
	displayName: string;
	coverage: 'partial' | 'full';
	equipped: boolean;
	protection: number | null;
	load: number | null;
	notes?: string;
	resolved: boolean;
}

export interface DerivedWeaponItem {
	index: number;
	ref: LinkRef;
	displayName: string;
	equipped: boolean;
	weaponKind: WeaponKind | null;
	abilityName: string;
	baseAbilityScore: number;
	abilityScore: number;
	abilitySpecialty?: string;
	applySpecialty: boolean;
	isSpecialtyAuto: boolean;
	specialtyBonus: number;
	init: number | null;
	atk: number | null;
	dfn: number | null;
	dam: number | null;
	load: number | null;
	range: number | null;
	strengthReq: number | null;
	meetsStrengthReq: boolean;
	twoHanded: boolean;
	footnote: string | null;
	notes?: string;
	resolved: boolean;
}

export interface DerivedCombatModifier {
	source: 'virtue' | 'custom';
	index?: number;
	label: string;
	target: CombatModifierTarget;
	bonus: number;
	permanent: boolean;
	active: boolean;
	notes?: string;
}

export interface DerivedSituationalSoakTrait {
	label: string;
	detail: string;
}

export interface DerivedFormSoak {
	form: Form;
	formScore: number;
	bonus: number;
	total: number;
}

export interface DerivedCombatSummary {
	soak: number;
	permanentSoak: number;
	armorProtection: number;
	virtueSoakBonus: number;
	customPermanentSoakBonus: number;
	activeSituationalSoakBonus: number;
	hasBerserk: boolean;
	berserkActive: boolean;
	berserkAttackBonus: number;
	berserkDefensePenalty: number;
	berserkSoakBonus: number;
	initModifier: number;
	attackModifier: number;
	defenseModifier: number;
	damageModifier: number;
	combatModifiers: DerivedCombatModifier[];
	soakModifiers: DerivedCombatModifier[];
	situationalSoakTraits: DerivedSituationalSoakTrait[];
	/** All 10 Forms sorted highest-to-lowest by bonus, then Form score, then name. */
	formSoaks: DerivedFormSoak[];
	formSoakByForm: Record<Form, DerivedFormSoak>;
	armorLoad: number;
	weaponLoad: number;
	miscLoad: number;
	totalLoad: number;
	burden: number;
	encumbrance: number;
	combatLoad: number;
	combatBurden: number;
	combatEncumbrance: number;
}

export interface DerivedHermeticTotals {
	finesse: number;
	awareness: number;
	concentration: number;
	parmaMagica: number;
	magicTheory: number;
	artesLiberales: number;
	philosophiae: number;
	penetration: number;
	hasArtesLiberalesXp: boolean;
	hasPhilosophiaeXp: boolean;
	fastCastingSpeed: number;
	determiningEffect: number;
	baseTargeting: number;
	concentrationTotal: number;
	magicResistance: number;
	multipleCasting: number;
	basicLabTotal: number;
}

export interface DerivedCastingTraits {
	diedneMagic: boolean;
	difficultSpontaneous: boolean;
	weakSpontaneous: boolean;
	ceremonialSpontaneous: boolean;
	lifeLinkedSpontaneous: boolean;
	spellImprovisation: boolean;
	unpredictableMagic: boolean;
	cautiousSorcerer: boolean;
	quietMagicCount: number;
	subtleMagic: boolean;
	deftForms: Form[];
	mysticalChoreography: boolean;
	shortRangedMagic: boolean;
	hasMagicalFocus: boolean;
	magicalFocusLabel?: string;
	potentMagic: PotentMagicTrait[];
	cyclicMagicPositive: boolean;
	cyclicMagicNegative: boolean;
	specialCircumstances: boolean;
	deleteriousCircumstances: boolean;
	chaoticMagic: boolean;
}

export interface DerivedFormResistance {
	form: Form;
	formScore: number;
	parmaResistance: number;
	specialtyBonus: number;
	total: number;
}

export interface DerivedMagicResistance {
	parmaScore: number;
	parmaBase: number;
	parmaSpecialty?: string;
	parmaSpecialtyForm: Form | null;
	forms: Record<Form, DerivedFormResistance>;
}

export interface DerivedSpell {
	index: number;
	ref: LinkRef;
	displayName: string;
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
	masteryXp: number;
	masteryScore: number;
	masteryXpToNext: number;
	masteryAbilities: string[];
	techniqueScore: number | null;
	formScore: number | null;
	magicalFocus: boolean;
	magicalFocusBonus: number;
	potentMagic?: PotentMagicTier;
	potentMagicBonus: number;
	creationStage?: SpellCreationStage;
	isDeficient: boolean;
	deficientArts: Art[];
	unhalvedBaseCastingTotal: number | null;
	baseCastingTotal: number | null;
	notes?: string;
	resolved: boolean;
}

export interface DerivedCharacterSummary {
	warpingScore: number;
	warpingXpToNext: number;
	decrepitudeScore: number;
	decrepitudeXpToNext: number;
	totalPenalty: number;
	characteristics: Record<CharacteristicKey, DerivedCharacteristic>;
	virtues: DerivedVirtueFlaw[];
	flaws: DerivedVirtueFlaw[];
	virtuePoints: number;
	flawPoints: number;
	abilities: DerivedAbility[];
	arts: Record<Art, DerivedArt>;
	wounds: DerivedWoundSummary;
	fatigue: DerivedFatigueSummary;
	armor: DerivedArmorItem[];
	weapons: DerivedWeaponItem[];
	combat: DerivedCombatSummary;
	hermetic: DerivedHermeticTotals;
	castingTraits: DerivedCastingTraits;
	magicResistance: DerivedMagicResistance;
	spells: DerivedSpell[];
}
