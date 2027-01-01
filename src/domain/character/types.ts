import type {
	Art,
	CharacterType,
	CharacteristicKey,
	Form,
	LinkRef,
	Realm,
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
	/** Optional ammunition modifier note (e.g. specialized Mongol arrows for bows). */
	ammoRef?: LinkRef;
	notes?: string;
}

export interface GearItemEntry {
	ref: LinkRef;
	quantity: number;
	/** Total carried Load for this entry/stack (not multiplied by quantity). */
	load?: number;
	carried: boolean;
	/** When true, excluded from Combat Load (e.g. droppable packs like The Grog Pack). */
	combatDrop?: boolean;
	/** For Things of Virtue, true when Enriched (no longer counted as raw carried Vis pawns). */
	enriched?: boolean;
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

export interface BruiseCounts {
	light: number;
	medium: number;
	heavy: number;
	incapacitated: number;
	fatal: number;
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

export interface RawVisEntry {
	art: Art;
	realm: Realm;
	pawns: number;
	/** Physical form or source (e.g. "red amber beads", "vials of morning dew"). */
	physicalForm?: string;
	/** Whether carried on the character (counted in Carried Vis and Load; false = stored). */
	carried: boolean;
	/** Optional total carried Load for this stock/entry (not multiplied by pawns). */
	load?: number;
	notes?: string;
}

export interface CharacterEquipment {
	armor: ArmorItemEntry[];
	weapons: WeaponItemEntry[];
	gear: GearItemEntry[];
	rawVis: RawVisEntry[];
	miscLoad: number;
	combatStatModifiers: CombatModifierEntry[];
	combatModifiers?: string;
	miscGear?: string;
}

export type MountGait = 'stationary' | 'walk_trot' | 'canter' | 'gallop';

export const MOUNT_GAITS: readonly MountGait[] = [
	'stationary',
	'walk_trot',
	'canter',
	'gallop',
] as const;

export interface CharacterStatus {
	wounds: WoundCounts;
	bruises?: BruiseCounts;
	fatigueLevel: number;
	longTermFatigue: number;
	/** Active Play-mode toggle when the character has the Berserk Virtue (+2 Atk, -2 Dfn, +2 Soak). */
	berserk?: boolean;
	/** Active Play-mode toggle for Mounted Combat (shown when the character has the Ride ability). */
	mounted?: boolean;
	/** Lords of Men: whether the current mount is untrained for battle (no Ride combat bonus). */
	mountUntrained?: boolean;
	/** Lords of Men: current mount gait (missile attack penalties and advisory Defense vs missiles). */
	mountGait?: MountGait;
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

export interface DerivedAbilityGearBonus {
	ref: LinkRef;
	displayName: string;
	specialty: string | null;
	assistance: 'Major' | 'Minor' | null;
	bonusNote: string | null;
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
	gearBonuses: DerivedAbilityGearBonus[];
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

export interface DerivedBruiseSummary {
	enabled: boolean;
	ranges: DerivedWoundRanges;
	penalty: number;
	isUnconscious: boolean;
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
	armorType: string;
	coverage: 'partial' | 'full';
	effectiveCoverage: 'partial' | 'full';
	hasPartial: boolean;
	hasFull: boolean;
	isComponent: boolean;
	equipped: boolean;
	protection: number | null;
	load: number | null;
	perceptionPenalty: number | null;
	source: string | null;
	isLordsOfMen: boolean;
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
	ammoRef?: LinkRef;
	ammoDisplayName?: string;
	ammoResolved: boolean;
	strengthAddsToDamage: boolean;
	mountedAttackBonus: number;
	mountedDefenseBonus: number;
	mountedMissileAttackPenalty: number;
	init: number | null;
	atk: number | null;
	dfn: number | null;
	dam: number | null;
	load: number | null;
	range: number | null;
	strengthReq: number | null;
	meetsStrengthReq: boolean;
	twoHanded: boolean;
	damageTypes: string[];
	damageLevels: number | null;
	availability: string | null;
	source: string | null;
	lanceOnFootWarning: boolean;
	footnote: string | null;
	notes?: string;
	resolved: boolean;
}

export type DerivedGearItemKind =
	| 'gear'
	| 'alchemy-medicine'
	| 'thing-of-virtue'
	| 'equipment-reference'
	| 'custom';

export interface DerivedGearItem {
	index: number;
	ref: LinkRef;
	displayName: string;
	itemKind: DerivedGearItemKind;
	subtypeLabel: string;
	quantity: number;
	load: number | null;
	carried: boolean;
	combatDrop: boolean;
	enriched: boolean;
	notes?: string;
	resolved: boolean;
	ability?: string | null;
	specialty?: string | null;
	assistance?: 'Major' | 'Minor' | null;
	bonusNote?: string | null;
	level?: number | null;
	parameter?: string | null;
	visCost?: string | null;
	isPoison?: boolean;
	visPawns?: number | null;
	visArt?: string | null;
	shapeMaterialBonuses?: string[];
	source?: string | null;
}

export interface DerivedRawVisEntry {
	index: number;
	art: Art;
	realm: Realm;
	pawns: number;
	physicalForm?: string;
	carried: boolean;
	load: number | null;
	notes?: string;
}

export interface DerivedVisArtItem {
	index: number;
	ref: LinkRef;
	displayName: string;
	pawns: number;
	quantity: number;
}

export interface DerivedVisArtGroup {
	art: string;
	/** Carried raw vis pawns for this Art (standalone carried + carried unenriched Things of Virtue). */
	pawns: number;
	/** Stored (uncarried) standalone raw vis pawns for this Art. */
	storedPawns: number;
	/** Combined carried + stored pawns for this Art. */
	totalPawns: number;
	/** Standalone raw vis entries for this Art (both carried and stored). */
	entries: DerivedRawVisEntry[];
	/** Carried, unenriched Things of Virtue contributing raw vis to this Art. */
	items: DerivedVisArtItem[];
}

export interface DerivedVisSummary {
	/** Total carried raw vis pawns (standalone carried + carried unenriched Things of Virtue). */
	totalPawns: number;
	/** Total stored (uncarried) standalone raw vis pawns. */
	storedPawns: number;
	/** Combined carried + stored raw vis pawns. */
	allPawns: number;
	/** Total number of standalone raw vis entries (including 0-pawn or stored entries). */
	rawVisCount: number;
	/** Carried load contributed by standalone raw vis entries (excluded when uncarried or pawns === 0). */
	visLoad: number;
	/** Carried pawns contributed specifically by unenriched Things of Virtue. */
	thingsOfVirtuePawns: number;
	/** Unified Art groups in canonical Techniques -> Forms order (non-canonical Arts alphabetically after). */
	byArt: DerivedVisArtGroup[];
	shapeMaterialItems: Array<{
		index: number;
		ref: LinkRef;
		displayName: string;
		bonuses: string[];
	}>;
	apparatusItems: Array<{
		index: number;
		ref: LinkRef;
		displayName: string;
		quantity: number;
	}>;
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
	rawArmorProtection: number;
	virtueSoakBonus: number;
	customPermanentSoakBonus: number;
	activeSituationalSoakBonus: number;
	hasBerserk: boolean;
	berserkActive: boolean;
	berserkAttackBonus: number;
	berserkDefensePenalty: number;
	berserkSoakBonus: number;
	lordsOfMenArmorEnabled: boolean;
	lordsOfMenCrossbowsEnabled: boolean;
	hasRideAbility: boolean;
	lordsOfMenMountedCombat: boolean;
	mountedActive: boolean;
	rideScore: number;
	mountUntrained: boolean;
	mountGait: MountGait;
	mountedBonus: number;
	mountedMissileAttackPenalty: number;
	mountedMissileDefenseAdvisory: number;
	helmetPerceptionPenalty: number;
	armorWarnings: string[];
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
	rawArmorLoad: number;
	weaponLoad: number;
	gearLoad: number;
	combatGearLoad: number;
	visLoad: number;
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
	bruises: DerivedBruiseSummary;
	fatigue: DerivedFatigueSummary;
	armor: DerivedArmorItem[];
	weapons: DerivedWeaponItem[];
	gear: DerivedGearItem[];
	vis: DerivedVisSummary;
	combat: DerivedCombatSummary;
	hermetic: DerivedHermeticTotals;
	castingTraits: DerivedCastingTraits;
	magicResistance: DerivedMagicResistance;
	spells: DerivedSpell[];
}
