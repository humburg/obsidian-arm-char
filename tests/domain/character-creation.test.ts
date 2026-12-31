import { describe, expect, it } from 'vitest';
import { appendGrantedAbilities } from '../../src/domain/character/ability-access';
import {
	computePreGameAging,
	evaluateAgingRollTotal,
	evaluateCrisisTotal,
	rollStressDieNoBotch,
} from '../../src/domain/character/creation-aging';
import {
	buildHouseFreeVirtueEntry,
	getHousePackage,
} from '../../src/domain/character/creation-houses';
import {
	additionalRawXpForNextScore,
	characteristicPointCost,
	characteristicStepCost,
	computeCreationSummary,
	computeStartingSpellMaxLevel,
	getImprovableExistingAbilities,
	getPriorStageAbilities,
	isAbilityEligibleForStage,
	isEarlyChildhoodAbility,
	maxCreationAbilityScore,
	minRawXpForScore,
	rawXpReductionForPrevScore,
} from '../../src/domain/character/creation-rules';
import {
	applyMagusStarterVirtues,
	createInitialCreationState,
	finalizeCreation,
	removeMagusStarterVirtues,
	renameCreationAbilityDetail,
	syncCharacterFromCreation,
} from '../../src/domain/character/creation-sync';
import { createDefaultCharacter } from '../../src/domain/character/defaults';
import { computeCharacterDerived } from '../../src/domain/character/rules';
import { evaluateCandidateCompatibility } from '../../src/domain/character/virtue-flaw-compatibility';
import {
	deserializeCharacter,
	serializeCharacter,
} from '../../src/domain/character/serialization';
import type {
	AbilityRef,
	FlawRef,
	ReferenceLookup,
	SpellRef,
	VirtueRef,
} from '../../src/vault/reference-types';
import { lookupKeysForRef } from '../../src/vault/wikilink';

function makeAbility(
	name: string,
	abilityType = 'General',
	specialties: string[] = [],
): AbilityRef {
	return {
		path: `abilities/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases: [],
		tags: [],
		category: 'ability',
		abilityType,
		specialties,
		untrained: false,
	};
}

function makeVirtue(
	name: string,
	cost: string,
	types: string[] = ['General'],
): VirtueRef {
	return {
		path: `virtues/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases: [],
		tags: [],
		category: 'virtue',
		cost,
		types,
		properties: [],
	};
}

function makeFlaw(
	name: string,
	cost: string,
	types: string[] = ['General'],
): FlawRef {
	return {
		path: `flaws/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases: [],
		tags: [],
		category: 'flaw',
		cost,
		types,
		properties: [],
	};
}

function makeSpell(
	name: string,
	technique: string,
	form: string,
	level: number,
): SpellRef {
	return {
		path: `spells/${name.replace(/\s+/g, '-')}.md`,
		basename: name.replace(/\s+/g, '-'),
		name,
		aliases: [],
		tags: [],
		category: 'spell',
		technique,
		form,
		arts: `${technique} ${form}`,
		level,
		isGeneral: false,
		techniqueRequisites: [],
		formRequisites: [],
		range: 'Voice',
		duration: 'Momentary',
		target: 'Individual',
		ritual: false,
		baseLevel: null,
		rangeMagnitude: null,
		durationMagnitude: null,
		targetMagnitude: null,
		additionalMagnitudes: null,
		totalMagnitudes: null,
		guideline: null,
	};
}

function createMockRefs(fixtures: {
	abilities?: AbilityRef[];
	virtues?: VirtueRef[];
	flaws?: FlawRef[];
	spells?: SpellRef[];
}): ReferenceLookup {
	const findByRef = <T extends { name: string; basename: string }>(
		items: T[] | undefined,
		ref: string,
	): T | undefined => {
		if (!items) return undefined;
		const keys = new Set(lookupKeysForRef(ref));
		return items.find(
			(item) =>
				keys.has(item.name.toLowerCase()) ||
				keys.has(item.basename.toLowerCase()),
		);
	};
	return {
		getAbility: (ref) => findByRef(fixtures.abilities, ref),
		getVirtue: (ref) => findByRef(fixtures.virtues, ref),
		getFlaw: (ref) => findByRef(fixtures.flaws, ref),
		getSpell: (ref) => findByRef(fixtures.spells, ref),
		getGuideline: () => undefined,
		getArmor: () => undefined,
		getWeapon: () => undefined,
		getGear: () => undefined,
		getFormulaItem: () => undefined,
		getThingOfVirtue: () => undefined,
		getEquipmentReference: () => undefined,
		listAbilities: () => fixtures.abilities ?? [],
		listVirtues: () => fixtures.virtues ?? [],
		listFlaws: () => fixtures.flaws ?? [],
		listSpells: () => fixtures.spells ?? [],
		listGuidelines: () => [],
		listArmor: () => [],
		listWeapons: () => [],
		listGear: () => [],
		listFormulaItems: () => [],
		listThingsOfVirtue: () => [],
		listEquipmentReferences: () => [],
	};
}

const STANDARD_REFS = createMockRefs({
	abilities: [
		makeAbility('Awareness', 'General'),
		makeAbility('Athletics', 'General'),
		makeAbility('Living Language', 'General'),
		makeAbility('Latin', 'Academic'),
		makeAbility('Artes Liberales', 'Academic'),
		makeAbility('Magic Theory', 'Arcane'),
		makeAbility('Parma Magica', 'Arcane'),
		makeAbility('Intrigue', 'General'),
		makeAbility('Single Weapon', 'Martial'),
	],
	virtues: [
		makeVirtue('The Gift', 'Free', ['Special']),
		makeVirtue('Hermetic Magus', 'Free', ['Social Status']),
		makeVirtue('Puissant Ability', 'Minor', ['General']),
		makeVirtue('Puissant Art', 'Minor', ['Hermetic']),
		makeVirtue('Affinity with Ability', 'Minor', ['General']),
		makeVirtue('Improved Characteristics', 'Minor', ['General']),
		makeVirtue('Wealthy', 'Major', ['General']),
		makeVirtue('Educated', 'Minor', ['General']),
		makeVirtue('Warrior', 'Minor', ['General']),
		makeVirtue('Skilled Parens', 'Minor', ['Hermetic']),
		makeVirtue('Self-Confident', 'Minor', ['General']),
		makeVirtue('Strong Faerie Blood', 'Major', ['Supernatural']),
		makeVirtue('Flawless Magic', 'Major', ['Hermetic']),
		makeVirtue('Small Frame', 'Minor', ['General']),
	],
	flaws: [
		makeFlaw('Deficient Technique', 'Major', ['Hermetic']),
		makeFlaw('Weak Characteristics', 'Minor', ['General']),
		makeFlaw('Poor', 'Major', ['General']),
		makeFlaw('Driven', 'Major', ['Personality']),
		makeFlaw('Pious', 'Major', ['Personality']),
		makeFlaw('Dark Secret', 'Major', ['Story']),
		makeFlaw('Enemies', 'Major', ['Story']),
		makeFlaw('Small Frame', 'Minor', ['General']),
		makeFlaw('Covenfolk', 'Free', ['Social Status']),
	],
	spells: [
		makeSpell('Pilum of Fire', 'Creo', 'Ignem', 20),
		makeSpell('Ball of Abysmal Flame', 'Creo', 'Ignem', 35),
	],
});

describe('DE character creation math helpers', () => {
	it('computes triangular characteristic costs and step deltas', () => {
		expect(characteristicPointCost(0)).toBe(0);
		expect(characteristicPointCost(1)).toBe(1);
		expect(characteristicPointCost(2)).toBe(3);
		expect(characteristicPointCost(3)).toBe(6);
		expect(characteristicPointCost(-1)).toBe(-1);
		expect(characteristicPointCost(-2)).toBe(-3);
		expect(characteristicPointCost(-3)).toBe(-6);

		expect(characteristicStepCost(2, 1)).toBe(3);
		expect(characteristicStepCost(-2, -1)).toBe(-3);
		expect(characteristicStepCost(-1, 1)).toBe(1);
	});

	it('computes exact raw XP thresholds with and without Affinity', () => {
		expect(minRawXpForScore(4, 5, false)).toBe(50);
		expect(minRawXpForScore(4, 5, true)).toBe(33); // ceil(33 * 1.5) = 50
		expect(minRawXpForScore(1, 5, true)).toBe(3); // ceil(3 * 1.5) = 5
		expect(additionalRawXpForNextScore(0, 5, false)).toBe(5);
		expect(additionalRawXpForNextScore(0, 5, true)).toBe(3);

		// Previous-score XP reductions (with & without Affinity, and clamped to stageXp)
		expect(rawXpReductionForPrevScore(15, 15, 5, false)).toBe(10); // Score 2 (15) -> Score 1 (5)
		expect(rawXpReductionForPrevScore(20, 20, 5, false)).toBe(15); // Score 2 (20) -> Score 1 (5)
		expect(rawXpReductionForPrevScore(30, 15, 5, false)).toBe(15); // Score 3 (30, 15 prior + 15 stage) -> Score 2 (15)
		expect(rawXpReductionForPrevScore(18, 3, 5, false)).toBe(3); // Clamped to stageXp (3)
		expect(rawXpReductionForPrevScore(15, 0, 5, false)).toBe(0); // No stage XP to reduce
		expect(rawXpReductionForPrevScore(33, 33, 5, true)).toBe(13); // Affinity Ability Score 4 (33) -> Score 3 (20)
		expect(rawXpReductionForPrevScore(15, 15, 1, false)).toBe(5); // Art Score 5 (15) -> Score 4 (10)
		expect(rawXpReductionForPrevScore(10, 10, 1, true)).toBe(3); // Affinity Art Score 5 (10) -> Score 4 (7)
	});

	it('computes age-based creation ability score caps including Affinity +2', () => {
		expect(maxCreationAbilityScore(25, false)).toBe(5);
		expect(maxCreationAbilityScore(25, true)).toBe(7);
		expect(maxCreationAbilityScore(30, false)).toBe(6);
		expect(maxCreationAbilityScore(38, false)).toBe(7);
		expect(maxCreationAbilityScore(42, false)).toBe(8);
		expect(maxCreationAbilityScore(50, false)).toBe(9);
		expect(maxCreationAbilityScore(50, true)).toBe(11);
	});
});

describe('Hermetic House packages (including Bonisagus choice)', () => {
	it('offers Puissant Magic Theory or Puissant Intrigue for House Bonisagus', () => {
		const pkg = getHousePackage('Bonisagus');
		expect(pkg).not.toBeNull();
		expect(pkg?.virtueChoices?.map((c) => c.id)).toEqual([
			'puissant-magic-theory',
			'puissant-intrigue',
		]);

		const mtEntry = buildHouseFreeVirtueEntry(
			'Bonisagus',
			'puissant-magic-theory',
			STANDARD_REFS,
		);
		expect(mtEntry?.target).toBe('[[Magic-Theory|Magic Theory]]');

		const intrigueEntry = buildHouseFreeVirtueEntry(
			'Bonisagus',
			'puissant-intrigue',
			STANDARD_REFS,
		);
		expect(intrigueEntry?.target).toBe('[[Intrigue]]');
	});

	it('marks Magus starter virtues (The Gift, Hermetic Magus, House Free Virtue) as Free', () => {
		let ch = createDefaultCharacter({
			name: 'Aurelia',
			characterType: 'Magus',
			house: 'Bonisagus',
		});
		ch.creation = createInitialCreationState('Magus', 'Bonisagus');
		ch.creation.houseFreeVirtueChoice = 'puissant-intrigue';
		ch = applyMagusStarterVirtues(ch, STANDARD_REFS);

		const derived = computeCharacterDerived(ch, STANDARD_REFS, {
			linkedData: {},
		});
		const summary = computeCreationSummary(ch, derived, STANDARD_REFS);
		expect(ch.virtues).toHaveLength(3);
		expect(summary.virtuesFlaws.paidVirtuePoints).toBe(0);
		expect(summary.virtuesFlaws.hasSocialStatus).toBe(true);
		expect(summary.virtuesFlaws.hasGift).toBe(true);
	});
});

describe('DE Virtue & Flaw rules and creation budgets', () => {
	it('enforces Grog 3-pt Minor-only cap, no The Gift/Hermetic/Major/Story flaws, and skips Apprenticeship', () => {
		const grog = createDefaultCharacter({
			name: 'Hector',
			characterType: 'Grog',
		});
		grog.creation = createInitialCreationState('Grog');
		grog.virtues = [
			{ ref: '[[The-Gift|The Gift]]' }, // Gift - disallowed for grog
			{ ref: '[[Wealthy]]' }, // Major - disallowed even if marked free
			{ ref: '[[Skilled-Parens|Skilled Parens]]' }, // Hermetic - disallowed even if The Gift is present
		];
		grog.creation.freeVirtueIndices = [1]; // Marking Major Virtue free still flags grog-major-vf
		grog.flaws = [{ ref: '[[Dark-Secret|Dark Secret]]' }]; // Major Story - disallowed

		const derived = computeCharacterDerived(grog, STANDARD_REFS, {
			linkedData: {},
		});
		const summary = computeCreationSummary(grog, derived, STANDARD_REFS);

		expect(summary.activeStages).not.toContain('apprenticeship');
		expect(summary.virtuesFlaws.limit).toBe(3);
		expect(summary.issues.some((i) => i.code === 'grog-has-gift')).toBe(true);
		expect(summary.issues.some((i) => i.code === 'grog-major-vf')).toBe(true);
		expect(summary.issues.some((i) => i.code === 'non-magus-hermetic')).toBe(
			true,
		);
		expect(summary.issues.some((i) => i.code === 'too-many-story-flaws')).toBe(
			true,
		);
	});

	it('removes auto-added Magus starter virtues and re-indexes free virtues when switching Magus to Grog', () => {
		let ch = createDefaultCharacter({
			name: 'Marcus',
			characterType: 'Magus',
			house: 'Bonisagus',
		});
		ch.creation = createInitialCreationState('Magus', 'Bonisagus');
		ch = applyMagusStarterVirtues(ch, STANDARD_REFS);
		// Add a user virtue after the 3 auto-added starters and mark it free
		ch.virtues.push({ ref: '[[Warrior]]' });
		ch.creation?.freeVirtueIndices.push(3);

		const switched = removeMagusStarterVirtues({
			...ch,
			characterType: 'Grog',
			house: '',
		});
		expect(switched.virtues).toEqual([{ ref: '[[Warrior]]' }]);
		expect(switched.creation?.freeVirtueIndices).toEqual([0]);
	});

	it('flags description-disallowed traits and Mythic Companion virtues on Grogs in Stage 2 creation validation', () => {
		const extraRefs = createMockRefs({
			virtues: [
				makeVirtue('Temporal Influence', 'Minor', ['General']),
				makeVirtue('Devil Child', 'Free', ['Mythic Companion']),
				{
					...makeVirtue('Custom Noble Heir', 'Minor', ['General']),
					grogDisallowed: true,
				},
			],
			flaws: [
				makeFlaw('Outlaw Leader', 'Minor', ['Social Status']),
				{
					...makeFlaw('Custom Grog Forbidden', 'Minor', ['General']),
					grogDisallowed: true,
				},
			],
		});

		const grog = createDefaultCharacter({
			name: 'Rowan',
			characterType: 'Grog',
		});
		grog.creation = createInitialCreationState('Grog');
		grog.virtues = [
			{ ref: '[[Temporal-Influence|Temporal Influence]]' },
			{ ref: '[[Devil-Child|Devil Child]]' },
			{ ref: '[[Custom-Noble-Heir|Custom Noble Heir]]' },
		];
		grog.flaws = [
			{ ref: '[[Outlaw-Leader|Outlaw Leader]]' },
			{ ref: '[[Custom-Grog-Forbidden|Custom Grog Forbidden]]' },
		];

		const derived = computeCharacterDerived(grog, extraRefs, { linkedData: {} });
		const summary = computeCreationSummary(grog, derived, extraRefs);

		expect(summary.issues.some((i) => i.code === 'grog-disallowed-virtue-0')).toBe(
			true,
		);
		expect(summary.issues.some((i) => i.code === 'grog-disallowed-virtue-1')).toBe(
			true,
		);
		expect(summary.issues.some((i) => i.code === 'grog-disallowed-virtue-2')).toBe(
			true,
		);
		expect(summary.issues.some((i) => i.code === 'grog-disallowed-flaw-0')).toBe(
			true,
		);
		expect(summary.issues.some((i) => i.code === 'grog-disallowed-flaw-1')).toBe(
			true,
		);
	});

	it('keeps simultaneous multi-types together (e.g. Suppressed Gift) while requiring choices for "or" types/costs', () => {
		const flexRefs = createMockRefs({
			flaws: [
				{
					...makeFlaw('Suppressed Gift', 'Major', ['Hermetic', 'Story']),
					fixedTypes: ['Hermetic', 'Story'],
					typeChoices: [],
				},
				{
					...makeFlaw('Curse of Slander', 'Minor or Major', [
						'General or Supernatural',
					]),
					costs: ['Minor', 'Major'],
					fixedTypes: [],
					typeChoices: ['General', 'Supernatural'],
				},
			],
		});

		const ch = createDefaultCharacter({
			name: 'Cassian',
			characterType: 'Magus',
			house: 'Bonisagus',
		});
		ch.creation = createInitialCreationState('Magus', 'Bonisagus');
		ch.flaws = [
			{ ref: '[[Suppressed-Gift|Suppressed Gift]]' },
			{ ref: '[[Curse-of-Slander|Curse of Slander]]' },
		];

		const unchosenDerived = computeCharacterDerived(ch, flexRefs, {
			linkedData: {},
		});
		const unchosenSummary = computeCreationSummary(ch, unchosenDerived, flexRefs);

		// Suppressed Gift has BOTH Hermetic & Story with NO choice prompt
		expect(unchosenDerived.flaws[0]?.requiresTypeChoice).toBe(false);
		expect(unchosenDerived.flaws[0]?.isTypeMissing).toBe(false);
		expect(unchosenDerived.flaws[0]?.types).toEqual(['Hermetic', 'Story']);
		expect(unchosenSummary.virtuesFlaws.hasHermeticFlaw).toBe(true);
		expect(unchosenSummary.virtuesFlaws.storyFlawCount).toBe(1);

		// Curse of Slander ("or" cost & "or" type) requires player choices
		expect(unchosenDerived.flaws[1]?.requiresCostChoice).toBe(true);
		expect(unchosenDerived.flaws[1]?.isCostMissing).toBe(true);
		expect(unchosenDerived.flaws[1]?.requiresTypeChoice).toBe(true);
		expect(unchosenDerived.flaws[1]?.isTypeMissing).toBe(true);
		expect(unchosenDerived.flaws[1]?.points).toBe(0);
		expect(
			unchosenSummary.issues.some((i) => i.code === 'missing-flaw-cost-1'),
		).toBe(true);
		expect(
			unchosenSummary.issues.some((i) => i.code === 'missing-flaw-type-1'),
		).toBe(true);

		// Player chooses Minor + Supernatural for Curse of Slander
		ch.flaws[1] = {
			ref: '[[Curse-of-Slander|Curse of Slander]]',
			cost: 'Minor',
			type: 'Supernatural',
		};
		const chosenDerived = computeCharacterDerived(ch, flexRefs, {
			linkedData: {},
		});
		const chosenSummary = computeCreationSummary(ch, chosenDerived, flexRefs);
		expect(chosenDerived.flaws[1]?.cost).toBe('Minor');
		expect(chosenDerived.flaws[1]?.points).toBe(1);
		expect(chosenDerived.flaws[1]?.types).toEqual(['Supernatural']);
		expect(chosenSummary.virtuesFlaws.paidFlawPoints).toBe(4); // 3 + 1

		// Round-trip serialization preserves chosen cost & type
		const serialized = serializeCharacter(ch, chosenDerived);
		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.flaws[1]?.cost).toBe('Minor');
		expect(restored.flaws[1]?.type).toBe('Supernatural');
	});

	it('flags duplicate selection limits, duplicate targets, incompatible pairs, and exclusivity groups', () => {
		const compatRefs = createMockRefs({
			virtues: [
				{
					...makeVirtue('Hermetic Magus', 'Free', ['Social Status']),
					selection: 'once',
					incompatibleWith: ['[[Poor]]', '[[Wealthy]]'],
				},
				{
					...makeVirtue('Wealthy', 'Major', ['General']),
					selection: 'once',
					exclusivityGroup: 'Wealth',
					incompatibleWith: ['[[Hermetic-Magus|Hermetic Magus]]', '[[Poor]]'],
				},
				{
					...makeVirtue('Puissant Art', 'Minor', ['Hermetic']),
					selection: 'twice',
					selectionNote: 'different Arts',
				},
				{
					...makeVirtue('Gentle Gift', 'Major', ['Hermetic']),
					selection: 'once',
					exclusivityGroup: 'Gift Nature',
				},
				{
					...makeVirtue('The Gift', 'Free', ['Special']),
					selection: 'once',
					incompatibleWith: ['[[Alluring-to-Beings|Alluring to (Beings)]]'],
					incompatibilityNote:
						'May take Alluring to (Beings) only with Gentle Gift or Inoffensive to (Beings)',
				},
				{
					...makeVirtue('Alluring to (Beings)', 'Minor', ['General']),
					selection: 'once',
					incompatibleWith: ['[[The-Gift|The Gift]]'],
				},
			],
			flaws: [
				{
					...makeFlaw('Blatant Gift', 'Major', ['Hermetic']),
					selection: 'once',
					exclusivityGroup: 'Gift Nature',
				},
			],
		});

		const ch = createDefaultCharacter({
			name: 'Lucius',
			characterType: 'Magus',
			house: 'Flambeau',
		});
		ch.creation = createInitialCreationState('Magus', 'Flambeau');
		ch.virtues = [
			{ ref: '[[Hermetic-Magus|Hermetic Magus]]' },
			{ ref: '[[Wealthy]]' }, // Incompatible with Hermetic Magus
			{ ref: '[[Wealthy]]' }, // Duplicate of Once virtue
			{ ref: '[[Puissant-Art|Puissant Art]]', target: 'Ignem' },
			{ ref: '[[Puissant-Art|Puissant Art]]', target: 'Ignem' }, // Duplicate target
			{ ref: '[[Puissant-Art|Puissant Art]]', target: 'Creo' }, // 3rd pick > Twice
			{ ref: '[[Gentle-Gift|Gentle Gift]]' }, // Exclusivity group Gift Nature
			{ ref: '[[The-Gift|The Gift]]' },
			{ ref: '[[Alluring-to-Beings|Alluring to (Beings)]]' }, // Allowed because Gentle Gift is present!
		];
		ch.flaws = [{ ref: '[[Blatant-Gift|Blatant Gift]]' }]; // Conflicts with Gentle Gift via exclusivityGroup

		const derived = computeCharacterDerived(ch, compatRefs, { linkedData: {} });
		const summary = computeCreationSummary(ch, derived, compatRefs);

		// Hermetic Magus <-> Wealthy flagged symmetrically
		expect(
			derived.virtues[0]?.selectionWarnings.some((w) =>
				w.includes('Incompatible with Wealthy'),
			),
		).toBe(true);
		expect(
			derived.virtues[1]?.selectionWarnings.some((w) =>
				w.includes('Incompatible with Hermetic Magus'),
			),
		).toBe(true);

		// Duplicate Once Wealthy flagged on 2nd instance
		expect(derived.virtues[2]?.selectionWarnings).toContain(
			'May only be taken once',
		);

		// Puissant Art duplicate Ignem target and 3rd selection (> Twice) flagged
		expect(
			derived.virtues[4]?.selectionWarnings.some((w) =>
				w.includes('Duplicate target (Ignem)'),
			),
		).toBe(true);
		expect(derived.virtues[5]?.selectionWarnings).toContain(
			'May be taken at most twice',
		);

		// Exclusivity group Gift Nature flagged between Gentle Gift and Blatant Gift
		expect(
			derived.virtues[6]?.selectionWarnings.some((w) =>
				w.includes('Mutually exclusive (Gift Nature)'),
			),
		).toBe(true);
		expect(
			derived.flaws[0]?.selectionWarnings.some((w) =>
				w.includes('Mutually exclusive (Gift Nature)'),
			),
		).toBe(true);

		// The Gift + Alluring to (Beings) NOT flagged because Gentle Gift satisfies the exception!
		expect(derived.virtues[7]?.selectionWarnings).toEqual([]);
		expect(derived.virtues[8]?.selectionWarnings).toEqual([]);

		// Surfaced in creation issues
		expect(
			summary.issuesByStage['virtues-flaws'].some((i) =>
				i.code.startsWith('compat-'),
			),
		).toBe(true);

		// Candidate picker helper flags already-taken Once & incompatible candidates
		const wealthyRef = compatRefs.getVirtue('Wealthy')!;
		const pickerIssues = evaluateCandidateCompatibility(
			wealthyRef,
			[{ ref: '[[Hermetic-Magus|Hermetic Magus]]' }, { ref: '[[Wealthy]]' }],
			[],
			compatRefs,
		);
		expect(pickerIssues.some((i) => i.kind === 'limit')).toBe(true);
		expect(pickerIssues.some((i) => i.kind === 'incompatible')).toBe(true);
	});

	it('gates Magus Academic/Arcane access until Apprenticeship and keeps improvable existing abilities strictly chronological', () => {
		let magus = createDefaultCharacter({
			name: 'Valerius',
			characterType: 'Magus',
			house: 'Bonisagus',
		});
		magus.age = 30;
		magus.creation = createInitialCreationState('Magus', 'Bonisagus');
		magus = applyMagusStarterVirtues(magus, STANDARD_REFS);

		const c = magus.creation!;
		// Stage 4 (Childhood): Awareness (General)
		c.allocations.childhood['[[Awareness|Awareness]]'] = 15;
		// Stage 5 (Later Life): Athletics (General) + illegal Latin (Academic) & Magic Theory (Arcane) without Educated/Arcane Lore
		c.allocations.laterLife['[[Athletics|Athletics]]'] = 15;
		c.allocations.laterLife['[[Latin|Latin]]'] = 15;
		c.allocations.laterLife['[[Magic-Theory|Magic Theory]]'] = 15;
		// Stage 6 (Apprenticeship): Artes Liberales (Academic - valid!) + Single Weapon (Martial - locked!)
		c.allocations.apprenticeshipAbilities['[[Artes-Liberales|Artes Liberales]]'] = 5;
		c.allocations.apprenticeshipAbilities['[[Single-Weapon|Single Weapon]]'] = 5;
		// Stage 7 (Post-Gauntlet): Intrigue (General - first learned in Stage 7!)
		c.allocations.postGauntletAbilities['[[Intrigue]]'] = 5;

		magus = syncCharacterFromCreation(magus, STANDARD_REFS);
		const derived = computeCharacterDerived(magus, STANDARD_REFS, {
			linkedData: {},
		});
		const summary = computeCreationSummary(magus, derived, STANDARD_REFS);

		// Stage 5 flags Academic (Latin) and Arcane (Magic Theory) before Apprenticeship
		expect(
			summary.issuesByStage['later-life'].some(
				(i) => i.code === 'locked-cat-latin',
			),
		).toBe(true);
		expect(
			summary.issuesByStage['later-life'].some(
				(i) => i.code === 'locked-cat-magic theory',
			),
		).toBe(true);

		// Stage 6 allows Academic (Artes Liberales) but flags Martial (Single Weapon)
		expect(
			summary.issuesByStage.apprenticeship.some(
				(i) => i.code === 'locked-app-cat-artes liberales',
			),
		).toBe(false);
		expect(
			summary.issuesByStage.apprenticeship.some(
				(i) => i.code === 'locked-app-cat-single weapon',
			),
		).toBe(true);

		// Chronological improvable existing abilities per stage:
		// Stage 5 (Later Life): ONLY Childhood's Awareness (not Athletics already in Later Life, not Stage 6/7 abilities, not Parma Magica!)
		const laterLifePrior = getPriorStageAbilities(
			magus,
			derived,
			'later-life',
			STANDARD_REFS,
		).map((a) => a.displayName);
		expect(laterLifePrior).toEqual(['Awareness']);

		const laterLifeImprovable = getImprovableExistingAbilities(
			magus,
			derived,
			'later-life',
			STANDARD_REFS,
		).map((a) => a.displayName);
		expect(laterLifeImprovable).toEqual(['Awareness']);

		// Stage 6 (Apprenticeship): Childhood + Later Life abilities (Awareness, Athletics, Latin, Magic Theory) — NOT Stage 7 Intrigue and NOT Parma Magica!
		const appImprovable = getImprovableExistingAbilities(
			magus,
			derived,
			'apprenticeship',
			STANDARD_REFS,
		).map((a) => a.displayName);
		expect(appImprovable).toEqual([
			'Awareness',
			'Athletics',
			'Latin',
			'Magic Theory',
		]);

		// Stage 7 (Post-Gauntlet): Includes Parma Magica & earlier stages (excluding Single Weapon which is Martial/locked, and excluding Intrigue already in Post-Gauntlet)
		const postImprovable = getImprovableExistingAbilities(
			magus,
			derived,
			'post-gauntlet',
			STANDARD_REFS,
		).map((a) => a.displayName);
		expect(postImprovable).toContain('Parma Magica');
		expect(postImprovable).toContain('Artes Liberales');
		expect(postImprovable).toContain('Awareness');
		expect(postImprovable).not.toContain('Intrigue');
		expect(postImprovable).not.toContain('Single Weapon');

		// Add Ability modal eligibility filter per stage:
		const allAbilities = STANDARD_REFS.listAbilities();
		const eligibleNames = (
			stage:
				| 'early-childhood'
				| 'later-life'
				| 'apprenticeship'
				| 'post-gauntlet',
		) =>
			allAbilities
				.filter((ab) =>
					isAbilityEligibleForStage(ab, stage, summary.virtueEffects),
				)
				.map((ab) => ab.name);

		// Stage 4: Only Early Childhood abilities
		expect(eligibleNames('early-childhood')).toEqual([
			'Awareness',
			'Athletics',
			'Living Language',
		]);
		// Stage 5 (Magus without Educated/Arcane Lore): General only (no Latin, no Magic Theory, no Parma, no Martial)
		expect(eligibleNames('later-life')).toEqual([
			'Awareness',
			'Athletics',
			'Living Language',
			'Intrigue',
		]);
		// Stage 6 (Apprenticeship): General + Academic + Arcane, excluding Parma Magica and Martial
		expect(eligibleNames('apprenticeship')).toEqual([
			'Awareness',
			'Athletics',
			'Living Language',
			'Latin',
			'Artes Liberales',
			'Magic Theory',
			'Intrigue',
		]);
		// Stage 7 (Post-Gauntlet): Same as Apprenticeship + Parma Magica
		expect(eligibleNames('post-gauntlet')).toContain('Parma Magica');
		expect(eligibleNames('post-gauntlet')).not.toContain('Single Weapon');
	});

	it('applies Improved Characteristics, Wealthy, Educated, Skilled Parens, and syncs stage XP cleanly', () => {
		let magus = createDefaultCharacter({
			name: 'Ignatius',
			characterType: 'Magus',
			house: 'Flambeau',
		});
		magus.creation = createInitialCreationState('Magus', 'Flambeau');
		magus = applyMagusStarterVirtues(magus, STANDARD_REFS);

		// Paid virtues: Improved Characteristics (1) + Wealthy (3) + Educated (1) + Skilled Parens (1) = 6 pts
		magus.virtues.push(
			{ ref: '[[Improved-Characteristics|Improved Characteristics]]' },
			{ ref: '[[Wealthy]]' },
			{ ref: '[[Educated]]' },
			{ ref: '[[Skilled-Parens|Skilled Parens]]' },
		);
		// Paid flaws: Deficient Technique (3, Hermetic) + Driven (3, Personality) = 6 pts
		magus.flaws.push(
			{ ref: '[[Deficient-Technique|Deficient Technique]]', target: 'Perdo' },
			{ ref: '[[Driven]]' },
		);

		// Characteristics: Int +3 (6), Sta +2 (3), Qik +1 (1) = 10 pts (budget 7 + 3 = 10!)
		const creation = magus.creation;
		if (!creation) {
			throw new Error('Expected creation state to be initialized');
		}
		creation.baseCharacteristics.int = 3;
		creation.baseCharacteristics.sta = 2;
		creation.baseCharacteristics.qik = 1;

		// Early Childhood: Native Language + 45 XP
		creation.nativeLanguageRef = '[[Living-Language|Living Language]]';
		creation.allocations.childhood['[[Awareness|Awareness]]'] = 15;
		creation.allocations.childhood['[[Athletics|Athletics]]'] = 30;

		// Later Life (5 yrs * 20 XP/yr Wealthy = 100 XP) + Educated (50 XP Academic)
		creation.allocations.laterLife['[[Awareness|Awareness]]'] = 15; // total 30 -> score 3
		creation.allocations.virtuePools['educated'] = {
			'[[Latin|Latin]]': 45,
			'[[Artes-Liberales|Artes Liberales]]': 5,
		};

		// Apprenticeship (240 + 60 Skilled Parens = 300 XP; 120 + 30 = 150 spell levels)
		creation.allocations.apprenticeshipAbilities['[[Latin|Latin]]'] = 5; // total 50 -> score 4
		creation.allocations.apprenticeshipAbilities[
			'[[Magic-Theory|Magic Theory]]'
		] = 30; // score 3
		creation.allocations.apprenticeshipArts.Creo = 55; // score 10
		creation.allocations.apprenticeshipArts.Ignem = 55; // score 10 (+3 Puissant Ignem = 13!)

		// Spells: Pilum of Fire (20) + Ball of Abysmal Flame (35) = 55 levels
		// Max CrIg spell level = Cr 10 + Ig 13 + Int 3 + MT 3 + 3 = 32 -> Ball (35) exceeds cap!
		magus.spells = [
			{ ref: '[[Pilum-of-Fire|Pilum of Fire]]', masteryXp: 0, masteryAbilities: [] },
			{
				ref: '[[Ball-of-Abysmal-Flame|Ball of Abysmal Flame]]',
				masteryXp: 0,
				masteryAbilities: [],
			},
		];

		magus = syncCharacterFromCreation(magus, STANDARD_REFS);
		const derived = computeCharacterDerived(magus, STANDARD_REFS, {
			linkedData: {},
		});
		const summary = computeCreationSummary(magus, derived, STANDARD_REFS);

		expect(summary.virtuesFlaws.paidVirtuePoints).toBe(6);
		expect(summary.virtuesFlaws.paidFlawPoints).toBe(6);
		expect(summary.virtuesFlaws.balance).toBe(0);
		expect(summary.characteristics).toEqual({ budget: 10, spent: 10, remaining: 0 });
		expect(summary.earlyChildhood.remaining).toBe(0);
		expect(summary.laterLife.rate).toBe(20);
		expect(summary.laterLife.budget).toBe(100);
		expect(summary.laterLife.remaining).toBe(85);
		expect(summary.laterLife.virtuePools[0]?.remaining).toBe(0);

		expect(summary.apprenticeship.xpBudget).toBe(300);
		expect(summary.apprenticeship.xpSpent).toBe(145);
		expect(summary.apprenticeship.abilitiesXpSpent).toBe(35);
		expect(summary.apprenticeship.artsXpSpent).toBe(110);
		expect(summary.apprenticeship.masteryXpSpent).toBe(0);
		expect(summary.apprenticeship.xpRemaining).toBe(155);
		expect(summary.apprenticeship.spellLevelsBudget).toBe(150);
		expect(summary.apprenticeship.spellLevelsSpent).toBe(55);
		expect(summary.apprenticeship.spellLevelsRemaining).toBe(95);
		expect(summary.apprenticeship.spellCount).toBe(2);

		// All 4 apprenticeship milestones met (including free Parma Magica 1!)
		expect(summary.apprenticeship.milestones.every((m) => m.met)).toBe(true);
		const parma = derived.abilities.find((a) => a.displayName === 'Parma Magica');
		expect(parma?.xp).toBe(5);
		expect(parma?.baseScore).toBe(1);
		expect(
			summary.issues.some((i) => i.code.startsWith('parma-before-gauntlet')),
		).toBe(false);

		// Spending Apprenticeship XP on Parma Magica triggers a pre-Gauntlet warning
		magus.creation!.allocations.apprenticeshipAbilities['[[Parma-Magica|Parma Magica]]'] = 10;
		magus = syncCharacterFromCreation(magus, STANDARD_REFS);
		const parmaWarnDerived = computeCharacterDerived(magus, STANDARD_REFS, {
			linkedData: {},
		});
		const parmaWarnSummary = computeCreationSummary(
			magus,
			parmaWarnDerived,
			STANDARD_REFS,
		);
		expect(
			parmaWarnSummary.issues.some(
				(i) => i.code === 'parma-before-gauntlet-apprenticeship',
			),
		).toBe(true);

		// Moving that XP to Post-Gauntlet (Stage 7) on an older Magus is legal
		delete magus.creation!.allocations.apprenticeshipAbilities[
			'[[Parma-Magica|Parma Magica]]'
		];
		magus.age = 30;
		magus.creation!.allocations.postGauntletAbilities[
			'[[Parma-Magica|Parma Magica]]'
		] = 10;
		magus.creation!.allocations.postGauntletArts.Rego = 25;
		magus.creation!.allocations.postGauntletSpellLevels = 15;
		magus = syncCharacterFromCreation(magus, STANDARD_REFS);
		const postDerived = computeCharacterDerived(magus, STANDARD_REFS, {
			linkedData: {},
		});
		const postSummary = computeCreationSummary(magus, postDerived, STANDARD_REFS);
		expect(
			postSummary.issues.some((i) => i.code.startsWith('parma-before-gauntlet')),
		).toBe(false);
		expect(
			postDerived.abilities.find((a) => a.displayName === 'Parma Magica')
				?.baseScore,
		).toBe(2);
		expect(postSummary.postGauntlet.abilitiesXpSpent).toBe(10);
		expect(postSummary.postGauntlet.artsXpSpent).toBe(25);
		expect(postSummary.postGauntlet.spellLevelsXpSpent).toBe(15);
		expect(postSummary.postGauntlet.masteryXpSpent).toBe(0);
		expect(postSummary.postGauntlet.xpSpent).toBe(50);
		expect(postSummary.postGauntlet.xpRemaining).toBe(100);

		// Spell cap check flags Ball of Abysmal Flame (35 > 32)
		expect(summary.apprenticeship.spellCapChecks[0]?.exceedsCap).toBe(false);
		expect(summary.apprenticeship.spellCapChecks[1]?.maxAllowedLevel).toBe(32);
		expect(summary.apprenticeship.spellCapChecks[1]?.exceedsCap).toBe(true);

		// computeStartingSpellMaxLevel handles standard Te+Fo, requisites (min Art), and Deficient Arts
		const crIgMax = computeStartingSpellMaxLevel(derived, {
			technique: 'Creo',
			form: 'Ignem',
		});
		expect(crIgMax?.maxAllowedLevel).toBe(32);
		expect(crIgMax?.deficientDivisor).toBe(1);

		// Form requisite Auram (score 0) lowers effective Form from 13 to 0 -> 10 + 0 + 3 + 3 + 3 = 19
		const crIgAuReq = computeStartingSpellMaxLevel(derived, {
			technique: 'Creo',
			form: 'Ignem',
			formRequisites: ['Auram'],
		});
		expect(crIgAuReq?.formScore).toBe(0);
		expect(crIgAuReq?.maxAllowedLevel).toBe(19);

		// Deficient Perdo halves total: (Pe 0 + Ig 13 + Int 3 + MT 3 + 3 = 22) / 2 = 11
		const peIgMax = computeStartingSpellMaxLevel(derived, {
			technique: 'Perdo',
			form: 'Ignem',
		});
		expect(peIgMax?.deficientArts).toEqual(['Perdo']);
		expect(peIgMax?.deficientDivisor).toBe(2);
		expect(peIgMax?.maxAllowedLevel).toBe(11);

		// Deficient requisite Perdo also lowers Tech to 0 and halves: (0 + 13 + 3 + 3 + 3 = 22) / 2 = 11
		const crIgPeReq = computeStartingSpellMaxLevel(derived, {
			technique: 'Creo',
			form: 'Ignem',
			techniqueRequisites: ['Perdo'],
		});
		expect(crIgPeReq?.techniqueScore).toBe(0);
		expect(crIgPeReq?.deficientArts).toEqual(['Perdo']);
		expect(crIgPeReq?.maxAllowedLevel).toBe(11);

		// Invalid Technique/Form returns null
		expect(
			computeStartingSpellMaxLevel(derived, { technique: '', form: 'Ignem' }),
		).toBeNull();

		// Magical Focus and Potent Magic raise starting max spell level
		magus.virtues.push(
			{ ref: '[[Minor-Magical-Focus|Minor Magical Focus]]', target: 'Fire' },
			{ ref: '[[Potent-Magic|Potent Magic]]', cost: 'Minor', target: 'Flames' },
		);
		magus.spells[1] = {
			...magus.spells[1]!,
			magicalFocus: true,
			potentMagic: 'minor',
		};
		const focusDerived = computeCharacterDerived(magus, STANDARD_REFS, {
			linkedData: {},
		});
		const focusSummary = computeCreationSummary(
			magus,
			focusDerived,
			STANDARD_REFS,
		);
		// Cr 10 + Ig 13 + Focus 10 + Potent 3 + Int 3 + MT 3 + 3 = 45 -> Ball (35) is now legal!
		expect(focusSummary.apprenticeship.spellCapChecks[1]?.maxAllowedLevel).toBe(
			45,
		);
		expect(focusSummary.apprenticeship.spellCapChecks[1]?.exceedsCap).toBe(
			false,
		);
	});
});

describe('DE Pre-Game Aging engine & Post-Gauntlet older characters', () => {
	it('evaluates Aging Table and Crisis Table accurately', () => {
		expect(evaluateAgingRollTotal(2).kind).toBe('no_apparent_aging');
		expect(evaluateAgingRollTotal(9).kind).toBe('no_effect');
		expect(evaluateAgingRollTotal(10).kind).toBe('choice_point');
		expect(evaluateAgingRollTotal(13).isCrisis).toBe(true);
		expect(evaluateAgingRollTotal(14).fixedTargets).toEqual(['qik']);
		expect(evaluateAgingRollTotal(18).fixedTargets).toEqual(['str', 'sta']);
		expect(evaluateAgingRollTotal(21).fixedTargets).toEqual(['int', 'per']);
		expect(evaluateAgingRollTotal(22).isCrisis).toBe(true);
		expect(evaluateCrisisTotal(8)).toContain('week');
		expect(evaluateCrisisTotal(14)).toContain('month');
		expect(evaluateCrisisTotal(16)).toContain('Serious');
		expect(evaluateCrisisTotal(19)).toContain('Terminal');
	});

	it('rolls stress die with no botch and exploding 1s', () => {
		// 0 returns 0
		expect(rollStressDieNoBotch(() => 0.0)).toBe(0);
		// 5 returns 5
		expect(rollStressDieNoBotch(() => 0.5)).toBe(5);
		// 1 then 4 returns 2 * 4 = 8
		const seq = [0.1, 0.4];
		let i = 0;
		expect(rollStressDieNoBotch(() => seq[i++] ?? 0)).toBe(8);
		// 1 then 0 (counts as 10 after 1) returns 2 * 10 = 20
		const seq2 = [0.1, 0.0];
		let j = 0;
		expect(rollStressDieNoBotch(() => seq2[j++] ?? 0)).toBe(20);
	});

	it('applies characteristic reduction when aging points exceed |score|, tracks apparent age, decrepitude, and longevity warping', () => {
		const baseChars = {
			int: 2,
			per: 0,
			str: 0,
			sta: 1,
			pre: 0,
			com: 0,
			dex: 0,
			qik: 0,
		};

		// Age 37 -> rolls for ages 35, 36, 37 (ageModifier = +4 each)
		// Longevity Ritual starting at 36 with bonus 4 -> active for ages 36 & 37 (2 Warping XP)
		const aging = computePreGameAging(
			baseChars,
			37,
			{
				livingConditionsModifier: 0,
				otherModifier: 0,
				longevityRitualStartAge: 36,
				longevityRitualBonus: 4,
				autoLongevityWarping: true,
				extraWarpingXp: 3,
				years: [
					// Age 35: die 11 + 4 = 15 -> 1 pt in Sta (Sta is +1, agingPoints = 1, not > 1)
					{ age: 35, dieRoll: 11 },
					// Age 36: die 2 + 4 - 4 = 2 -> No apparent aging!
					{ age: 36, dieRoll: 2 },
					// Age 37: die 18 + 4 - 4 = 18 -> 1 pt Str (0 -> -1 immediately!), 1 pt Sta (agingPoints 2 > 1 -> Sta drops +1 -> 0, resets to 0!)
					{ age: 37, dieRoll: 18 },
				],
			},
			{ agingStartAge: 35, agingRollBonus: 0, unaging: false },
		);

		expect(aging.unrolledCount).toBe(0);
		expect(aging.finalCharacteristics.sta).toEqual({
			score: 0,
			agingPoints: 0,
			totalReduction: 1,
		});
		expect(aging.finalCharacteristics.str).toEqual({
			score: -1,
			agingPoints: 0,
			totalReduction: 1,
		});
		// Apparent age: 34 base + 1 (age 35) + 0 (age 36, roll 2) + 1 (age 37) = 36
		expect(aging.finalApparentAge).toBe(36);
		// Total aging points: 1 (age 35) + 2 (age 37) = 3 Decrepitude XP
		expect(aging.finalDecrepitudeXp).toBe(3);
		// Longevity warping: ages 36, 37 = 2 XP + 3 extra = 5 Warping XP
		expect(aging.longevityWarpingXp).toBe(2);
		expect(aging.totalWarpingXp).toBe(5);
		expect(aging.longevityRitualModifier).toBe(-4);
	});

	it('delays aging to age 50 with Strong Faerie Blood and round-trips creation YAML cleanly', () => {
		let older = createDefaultCharacter({
			name: 'Eleanor',
			characterType: 'Magus',
			house: 'Merinita',
		});
		older.age = 45;
		older.creation = createInitialCreationState('Magus', 'Merinita');
		older.virtues = [{ ref: '[[Strong-Faerie-Blood|Strong Faerie Blood]]' }];
		older.creation.allocations.postGauntletSpellLevels = 40;
		older.spells = [
			{
				ref: '[[Pilum-of-Fire|Pilum of Fire]]',
				creationStage: 'apprenticeship',
				masteryXp: 0,
				masteryAbilities: [],
			},
			{
				ref: '[[Ball-of-Abysmal-Flame|Ball of Abysmal Flame]]',
				creationStage: 'post-gauntlet',
				masteryXp: 0,
				masteryAbilities: [],
			},
		];
		older.creation.allocations.apprenticeshipArts.Creo = 15; // Score 5
		older.creation.allocations.apprenticeshipArts.Ignem = 15; // Score 5
		older.creation.allocations.postGauntletArts.Creo = 40; // Total 55 -> Score 10 after Gauntlet
		older.creation.allocations.postGauntletArts.Ignem = 40; // Total 55 -> Score 10 after Gauntlet
		older = syncCharacterFromCreation(older, STANDARD_REFS);

		const derived2 = computeCharacterDerived(older, STANDARD_REFS, {
			linkedData: {},
		});
		const summary2 = computeCreationSummary(older, derived2, STANDARD_REFS);

		expect(summary2.postGauntlet.enabled).toBe(true);
		expect(summary2.postGauntlet.xpBudget).toBe(600);
		expect(summary2.postGauntlet.spellCount).toBe(1);
		expect(summary2.postGauntlet.spellLevelsFromSpells).toBe(35);
		expect(summary2.postGauntlet.legacyConvertedSpellLevels).toBe(40);
		expect(summary2.postGauntlet.spellLevelsXpSpent).toBe(75);
		expect(summary2.postGauntlet.artsXpSpent).toBe(80);
		expect(summary2.postGauntlet.xpSpent).toBe(155);
		expect(summary2.postGauntlet.agingEnabled).toBe(false);

		// Apprenticeship budget and spell count stay isolated from Post-Gauntlet spells
		expect(summary2.apprenticeship.spellLevelsBudget).toBe(120);
		expect(summary2.apprenticeship.spellLevelsSpent).toBe(20);
		expect(summary2.apprenticeship.spellLevelsRemaining).toBe(100);
		expect(summary2.apprenticeship.spellCount).toBe(1);
		// Apprenticeship spell cap uses Gauntlet-stage Arts (Cr 5 + Ig 5 + Int 0 + MT 0 + 3 = 13), NOT Post-Gauntlet Arts!
		expect(summary2.apprenticeship.spellCapChecks).toHaveLength(1);
		expect(summary2.apprenticeship.spellCapChecks[0]?.maxAllowedLevel).toBe(13);
		expect(summary2.apprenticeship.spellCapChecks[0]?.exceedsCap).toBe(true);

		// Temporarily lowering age to 25 (no Post-Gauntlet years) preserves Post-Gauntlet spells safely and warns
		older.age = 25;
		const loweredDerived = computeCharacterDerived(older, STANDARD_REFS, {
			linkedData: {},
		});
		const loweredSummary = computeCreationSummary(
			older,
			loweredDerived,
			STANDARD_REFS,
		);
		expect(loweredSummary.postGauntlet.enabled).toBe(true);
		expect(loweredSummary.postGauntlet.spellCount).toBe(1);
		expect(
			loweredSummary.issues.some(
				(i) => i.code === 'post-gauntlet-spells-without-years',
			),
		).toBe(true);
		older.age = 45;

		// Serialization round-trip preserves creationStage on Post-Gauntlet spells
		const serialized = serializeCharacter(older, derived2);
		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.creation?.allocations.postGauntletSpellLevels).toBe(40);
		expect(restored.creation?.status).toBe('in_progress');
		expect(restored.spells[0]?.creationStage).toBeUndefined();
		expect(restored.spells[1]?.creationStage).toBe('post-gauntlet');

		// Finalize with removeCreationData removes both creation block and creationStage cleanly
		const finished = finalizeCreation(restored, STANDARD_REFS, {
			removeCreationData: true,
		});
		expect(finished.creation).toBeUndefined();
		expect(finished.spells.every((sp) => sp.creationStage === undefined)).toBe(
			true,
		);
	});

	it('resolves Aging Crisis years (13 and 22+) with next-Decrepitude point allocation and Crisis Table roll', () => {
		const baseChars = {
			int: 0,
			per: 0,
			str: 0,
			sta: 2,
			pre: 0,
			com: 0,
			dex: 0,
			qik: 0,
		};

		// Age 35 (ageMod +4): dieRoll 9 -> total 13 (Aging Crisis! Needs 5 XP to reach Decrepitude 1)
		const unresolved = computePreGameAging(
			baseChars,
			35,
			{
				livingConditionsModifier: 0,
				otherModifier: 0,
				longevityRitualBonus: 0,
				autoLongevityWarping: true,
				extraWarpingXp: 0,
				years: [{ age: 35, dieRoll: 9 }],
			},
			{ agingStartAge: 35, agingRollBonus: 0, unaging: false },
		);

		expect(unresolved.years[0]?.requiredChoiceCount).toBe(5);
		expect(unresolved.unresolvedChoiceCount).toBe(1);
		expect(unresolved.unresolvedCrisisCount).toBe(1);
		expect(unresolved.finalDecrepitudeScore).toBe(1);
		expect(unresolved.finalDecrepitudeXp).toBe(5);

		// Now assign all 5 aging points (3 to Sta -> drops +2 to +1; 1 to Qik -> drops 0 to -1; 1 to Str -> drops 0 to -1) and crisis die 10
		const resolved = computePreGameAging(
			baseChars,
			35,
			{
				livingConditionsModifier: 0,
				otherModifier: 0,
				longevityRitualBonus: 0,
				autoLongevityWarping: true,
				extraWarpingXp: 0,
				years: [
					{
						age: 35,
						dieRoll: 9,
						chosenCharacteristics: ['sta', 'sta', 'sta', 'qik', 'str'],
						crisisDieRoll: 10,
					},
				],
			},
			{ agingStartAge: 35, agingRollBonus: 0, unaging: false },
		);

		expect(resolved.unresolvedChoiceCount).toBe(0);
		expect(resolved.unresolvedCrisisCount).toBe(0);
		expect(resolved.finalCharacteristics.sta.score).toBe(1);
		expect(resolved.finalCharacteristics.qik.score).toBe(-1);
		expect(resolved.finalCharacteristics.str.score).toBe(-1);
		// Crisis total = 10 (die) + 4 (age/10) + 1 (Decrepitude 1) = 15 (Minor illness)
		expect(resolved.years[0]?.crisisTotal).toBe(15);
		expect(resolved.years[0]?.crisisOutcomeLabel).toContain('Minor illness');
	});
});

describe('Compendium frontmatter ability-access unlocks & granted Supernatural abilities', () => {
	const COMPENDIUM_REFS = createMockRefs({
		abilities: [
			makeAbility('Awareness', 'General'),
			makeAbility('Living Language', 'General'),
			makeAbility('Latin', 'Academic'),
			makeAbility('Single Weapon', 'Martial'),
			makeAbility('Magic Theory', 'Arcane'),
			makeAbility('Parma Magica', 'Arcane'),
			makeAbility('Second Sight', 'Supernatural'),
			makeAbility('Dowsing', 'Supernatural'),
			makeAbility('Hex', 'Supernatural'),
		],
		virtues: [
			{
				...makeVirtue('Town Magistrate', 'Minor', ['Social Status']),
				unlocksAbilityTypes: ['Academic'],
			},
			{
				...makeVirtue('Brother Knight', 'Minor', ['Social Status']),
				unlocksAbilityTypes: ['Academic', 'Martial'],
			},
			{
				...makeVirtue('Privileged Upbringing', 'Minor', ['General']),
				unlocksAbilityTypes: [],
			},
			{
				...makeVirtue('Custos', 'Free', ['Social Status']),
				unlocksAbilityTypes: ['Academic', 'Arcane', 'Martial'],
				unlocksAbilityTypesNote: 'Choose one',
			},
			{
				...makeVirtue('Second Sight', 'Minor', ['Supernatural']),
				unlocksAbilityTypes: ['Supernatural'],
				unlocksAbilities: ['[[abilities/Second-Sight|Second Sight]]'],
			},
			{
				...makeVirtue('Strong Faerie Blood', 'Major', ['Supernatural']),
				unlocksAbilityTypes: ['Supernatural'],
				unlocksAbilities: ['[[abilities/Second-Sight|Second Sight]]'],
			},
			{
				...makeVirtue('Faerie Doctor', 'Free', ['Mythic Companion']),
				unlocksAbilityTypes: ['Supernatural'],
				unlocksAbilities: ['[[abilities/Dowsing|Dowsing]]'],
			},
			{
				...makeVirtue('Magical Blood', 'Major', ['Supernatural']),
				unlocksAbilityTypes: ['Supernatural'],
				unlocksAbilityTypesNote:
					'Magic Spirit bloodline only; one Minor Supernatural Ability',
			},
			{
				...makeVirtue('Greater Immunity', 'Major', ['Supernatural']),
				unlocksAbilityTypes: [],
			},
		],
		flaws: [
			{
				...makeFlaw('Outlaw Leader', 'Minor', ['Social Status']),
				unlocksAbilityTypes: ['Martial'],
			},
			{
				...makeFlaw('Failed Apprentice', 'Major', ['General']),
				unlocksAbilityTypes: ['Academic', 'Arcane', 'Martial'],
			},
		],
	});

	it('unlocks ability categories from Virtue and Flaw frontmatter and respects explicit empty unlocks', () => {
		// Companion with Outlaw Leader (Flaw -> Martial) + Privileged Upbringing (explicit [] -> bonus pool only)
		let companion = createDefaultCharacter({
			name: 'Bram',
			characterType: 'Companion',
		});
		companion.age = 25;
		companion.creation = createInitialCreationState('Companion');
		companion.virtues = [
			{ ref: '[[Privileged-Upbringing|Privileged Upbringing]]' },
		];
		companion.flaws = [{ ref: '[[Outlaw-Leader|Outlaw Leader]]' }];
		companion.creation.allocations.laterLife['[[Single-Weapon|Single Weapon]]'] =
			15;
		companion.creation.allocations.laterLife['[[Latin|Latin]]'] = 5;

		companion = syncCharacterFromCreation(companion, COMPENDIUM_REFS);
		const derived = computeCharacterDerived(companion, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const summary = computeCreationSummary(companion, derived, COMPENDIUM_REFS);

		// Martial unlocked by Outlaw Leader Flaw; Academic NOT unlocked by Privileged Upbringing main pool
		expect(summary.virtueEffects.unlockedCategories.has('Martial')).toBe(true);
		expect(summary.virtueEffects.unlockedCategories.has('Academic')).toBe(
			false,
		);
		expect(
			summary.issuesByStage['later-life'].some(
				(i) => i.code === 'locked-cat-single weapon',
			),
		).toBe(false);
		expect(
			summary.issuesByStage['later-life'].some(
				(i) => i.code === 'locked-cat-latin',
			),
		).toBe(true);
		// Privileged Upbringing's 50 XP bonus pool still accepts Academic & Martial
		expect(
			isAbilityEligibleForStage(
				COMPENDIUM_REFS.getAbility('Latin')!,
				'later-life',
				summary.virtueEffects,
				summary.virtueEffects.bonusXpPools[0],
			),
		).toBe(true);

		// Adding Town Magistrate unlocks Academic from frontmatter even though it is not in legacy sets
		companion.virtues.push({ ref: '[[Town-Magistrate|Town Magistrate]]' });
		const derived2 = computeCharacterDerived(companion, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const summary2 = computeCreationSummary(
			companion,
			derived2,
			COMPENDIUM_REFS,
		);
		expect(summary2.virtueEffects.unlockedCategories.has('Academic')).toBe(
			true,
		);
		expect(
			summary2.issuesByStage['later-life'].some(
				(i) => i.code === 'locked-cat-latin',
			),
		).toBe(false);
	});

	it('requires a category selection for "Choose one" traits, unlocks only the chosen category, and serializes it', () => {
		const custos = createDefaultCharacter({
			name: 'Willem',
			characterType: 'Companion',
		});
		custos.creation = createInitialCreationState('Companion');
		custos.virtues = [{ ref: '[[Custos]]' }];

		const unchosenDerived = computeCharacterDerived(custos, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const unchosenSummary = computeCreationSummary(
			custos,
			unchosenDerived,
			COMPENDIUM_REFS,
		);
		expect(unchosenDerived.virtues[0]?.requiresAbilityAccessChoice).toBe(true);
		expect(unchosenDerived.virtues[0]?.isAbilityAccessMissing).toBe(true);
		expect(unchosenDerived.virtues[0]?.availableAbilityAccessChoices).toEqual([
			'Academic',
			'Arcane',
			'Martial',
		]);
		expect(
			unchosenSummary.issuesByStage['virtues-flaws'].some(
				(i) => i.code === 'missing-virtue-ability-access-0',
			),
		).toBe(true);
		expect(unchosenSummary.virtueEffects.unlockedCategories.has('Martial')).toBe(
			false,
		);

		// Choose Arcane
		custos.virtues[0] = { ref: '[[Custos]]', abilityAccess: 'Arcane' };
		const chosenDerived = computeCharacterDerived(custos, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const chosenSummary = computeCreationSummary(
			custos,
			chosenDerived,
			COMPENDIUM_REFS,
		);
		expect(chosenDerived.virtues[0]?.isAbilityAccessMissing).toBe(false);
		expect(chosenDerived.virtues[0]?.chosenAbilityAccess).toBe('Arcane');
		expect(chosenSummary.virtueEffects.unlockedCategories.has('Arcane')).toBe(
			true,
		);
		expect(chosenSummary.virtueEffects.unlockedCategories.has('Martial')).toBe(
			false,
		);
		expect(chosenSummary.virtueEffects.unlockedCategories.has('Academic')).toBe(
			false,
		);

		// Serialization round-trip preserves ability_access
		const serialized = serializeCharacter(custos, chosenDerived);
		const restored = deserializeCharacter(
			serialized.frontmatterPatch,
			serialized.data,
		);
		expect(restored.virtues[0]?.abilityAccess).toBe('Arcane');
	});

	it('auto-grants specific Supernatural abilities at Score 1 (5 XP), restricts picker to granted abilities, and syncs removal cleanly', () => {
		let comp = createDefaultCharacter({
			name: 'Isolde',
			characterType: 'Companion',
		});
		comp.age = 25;
		comp.creation = createInitialCreationState('Companion');
		// Take both Strong Faerie Blood and Second Sight (both grant Second Sight -> must deduplicate to 5 XP, not 10 XP!)
		comp.virtues = [
			{ ref: '[[Strong-Faerie-Blood|Strong Faerie Blood]]' },
			{ ref: '[[Second-Sight|Second Sight]]' },
		];

		comp = syncCharacterFromCreation(comp, COMPENDIUM_REFS);
		const derived = computeCharacterDerived(comp, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const summary = computeCreationSummary(comp, derived, COMPENDIUM_REFS);

		// Automatically added at Score 1 (5 XP free), no Later Life XP spent
		const ss = derived.abilities.find((a) => a.displayName === 'Second Sight');
		expect(ss?.xp).toBe(5);
		expect(ss?.baseScore).toBe(1);
		expect(summary.laterLife.spent).toBe(0);

		// Unlocks ONLY Second Sight — NOT the whole Supernatural category (Dowsing & Hex stay locked!)
		expect(summary.virtueEffects.unlockedCategories.has('Supernatural')).toBe(
			false,
		);
		expect(
			isAbilityEligibleForStage(
				COMPENDIUM_REFS.getAbility('Second Sight')!,
				'later-life',
				summary.virtueEffects,
			),
		).toBe(true);
		expect(
			isAbilityEligibleForStage(
				COMPENDIUM_REFS.getAbility('Dowsing')!,
				'later-life',
				summary.virtueEffects,
			),
		).toBe(false);
		expect(
			isAbilityEligibleForStage(
				COMPENDIUM_REFS.getAbility('Hex')!,
				'later-life',
				summary.virtueEffects,
			),
		).toBe(false);

		// Granted ability appears in Stage 5 prior abilities immediately for further XP investment
		const priorLaterLife = getPriorStageAbilities(
			comp,
			derived,
			'later-life',
			COMPENDIUM_REFS,
		).map((a) => a.displayName);
		expect(priorLaterLife).toContain('Second Sight');

		// Spending 10 Later Life XP raises Second Sight to Score 2 (15 XP) with no locked warning
		comp.creation!.allocations.laterLife['[[Second-Sight|Second Sight]]'] = 10;
		comp = syncCharacterFromCreation(comp, COMPENDIUM_REFS);
		const upgradedDerived = computeCharacterDerived(comp, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const upgradedSummary = computeCreationSummary(
			comp,
			upgradedDerived,
			COMPENDIUM_REFS,
		);
		expect(
			upgradedDerived.abilities.find((a) => a.displayName === 'Second Sight')
				?.xp,
		).toBe(15);
		expect(
			upgradedDerived.abilities.find((a) => a.displayName === 'Second Sight')
				?.baseScore,
		).toBe(2);
		expect(
			upgradedSummary.issuesByStage['later-life'].some(
				(i) => i.code === 'locked-cat-second sight',
			),
		).toBe(false);

		// Removing both granting Virtues removes the free 5 XP grant (and drops ability cleanly when stage XP is 0)
		delete comp.creation!.allocations.laterLife['[[Second-Sight|Second Sight]]'];
		comp.virtues = [];
		comp = syncCharacterFromCreation(comp, COMPENDIUM_REFS);
		expect(comp.abilities.some((a) => a.ref.includes('Second-Sight'))).toBe(
			false,
		);
	});

	it('unlocks full Supernatural category only when unlocks_abilities is empty (Magical Blood) and not for Greater Immunity', () => {
		const ch = createDefaultCharacter({
			name: 'Niamh',
			characterType: 'Companion',
		});
		ch.creation = createInitialCreationState('Companion');
		ch.virtues = [{ ref: '[[Greater-Immunity|Greater Immunity]]' }];

		const immunityDerived = computeCharacterDerived(ch, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const immunitySummary = computeCreationSummary(
			ch,
			immunityDerived,
			COMPENDIUM_REFS,
		);
		expect(
			immunitySummary.virtueEffects.unlockedCategories.has('Supernatural'),
		).toBe(false);
		expect(
			isAbilityEligibleForStage(
				COMPENDIUM_REFS.getAbility('Hex')!,
				'later-life',
				immunitySummary.virtueEffects,
			),
		).toBe(false);

		ch.virtues = [{ ref: '[[Magical-Blood|Magical Blood]]' }];
		const bloodDerived = computeCharacterDerived(ch, COMPENDIUM_REFS, {
			linkedData: {},
		});
		const bloodSummary = computeCreationSummary(
			ch,
			bloodDerived,
			COMPENDIUM_REFS,
		);
		expect(
			bloodSummary.virtueEffects.unlockedCategories.has('Supernatural'),
		).toBe(true);
		expect(bloodSummary.virtueEffects.grantedAbilities).toHaveLength(0);
		expect(
			isAbilityEligibleForStage(
				COMPENDIUM_REFS.getAbility('Hex')!,
				'later-life',
				bloodSummary.virtueEffects,
			),
		).toBe(true);
		expect(
			bloodSummary.virtueEffects.callouts.some((c) =>
				c.summary.includes('Magic Spirit bloodline only'),
			),
		).toBe(true);
	});

	it('appendGrantedAbilities adds missing granted abilities at 5 XP in Edit mode without duplicating existing ones', () => {
		const faerieDoctor = COMPENDIUM_REFS.getVirtue('Faerie Doctor');
		const afterAdd = appendGrantedAbilities([], faerieDoctor, COMPENDIUM_REFS);
		expect(afterAdd).toEqual([{ ref: '[[Dowsing]]', xp: 5 }]);

		// Re-applying when character already has Dowsing with higher XP leaves it untouched
		const existing = [{ ref: '[[Dowsing]]', xp: 30, specialty: 'water' }];
		const afterRepeat = appendGrantedAbilities(
			existing,
			faerieDoctor,
			COMPENDIUM_REFS,
		);
		expect(afterRepeat).toEqual(existing);
	});
});

describe('Group abilities in Guided Character Creation', () => {
	const GROUP_REFS = createMockRefs({
		abilities: [
			{
				...makeAbility('(Area) Lore', 'General'),
				path: 'abilities/Area-Lore.md',
				basename: 'Area-Lore',
			},
			{
				...makeAbility('(Living Language)', 'General'),
				path: 'abilities/Living-Language.md',
				basename: 'Living-Language',
			},
			{
				...makeAbility('(Dead Language)', 'Academic'),
				path: 'abilities/Dead-Language.md',
				basename: 'Dead-Language',
			},
			{
				...makeAbility('(Organization) Lore', 'General'),
				path: 'abilities/Organization-Lore.md',
				basename: 'Organization-Lore',
			},
			{
				...makeAbility('Enchanting (Ability)', 'Supernatural'),
				path: 'abilities/Enchanting-Ability.md',
				basename: 'Enchanting-Ability',
			},
			makeAbility('Artes Liberales', 'Academic'),
			makeAbility('Magic Theory', 'Arcane'),
			makeAbility('Parma Magica', 'Arcane'),
		],
		virtues: [
			makeVirtue('The Gift', 'Free', ['Special']),
			makeVirtue('Hermetic Magus', 'Free', ['Social Status']),
			{
				...makeVirtue('Enchanting (Ability)', 'Minor', ['Supernatural']),
				path: 'virtues/Enchanting-Ability.md',
				basename: 'Enchanting-Ability',
				unlocksAbilityTypes: ['Supernatural'],
				unlocksAbilities: [
					'[[abilities/Enchanting-Ability|Enchanting (Ability)]]',
				],
			},
		],
		flaws: [makeFlaw('Deficient Technique', 'Major', ['Hermetic'])],
	});

	it('recognizes parenthesized and specialized Area Lore and Living Language in Early Childhood', () => {
		expect(isEarlyChildhoodAbility('(Area) Lore')).toBe(true);
		expect(isEarlyChildhoodAbility('(Living Language)')).toBe(true);
		expect(isEarlyChildhoodAbility('Normandy Lore', '(Area) Lore')).toBe(true);
		expect(isEarlyChildhoodAbility('French', '(Living Language)')).toBe(true);
		expect(isEarlyChildhoodAbility('Latin', '(Dead Language)')).toBe(false);
	});

	it('keeps multiple instances of (Area) Lore and (Living Language) separate across stages and satisfies Latin milestone via (Dead Language)', () => {
		let ch = createDefaultCharacter({
			name: 'Aurelia',
			characterType: 'Magus',
		});
		ch.age = 25;
		ch.creation = createInitialCreationState('Magus');
		ch.creation.nativeLanguageRef = '[[Living-Language|French]]';
		ch.creation.nativeLanguageSpecialty = 'Northern dialect';
		ch.creation.allocations.childhood['[[Area-Lore|Normandy Lore]]'] = 15;
		ch.creation.allocations.childhood['[[Area-Lore|Stonehenge Lore]]'] = 5;
		ch.creation.allocations.childhood['[[Living-Language|German]]'] = 5;
		ch.creation.allocations.laterLife['[[Area-Lore|Normandy Lore]]'] = 15;
		ch.creation.allocations.apprenticeshipAbilities['[[Dead-Language|Latin]]'] =
			50;
		ch.creation.allocations.apprenticeshipAbilities[
			'[[Dead-Language|Ancient Greek]]'
		] = 5;

		ch = syncCharacterFromCreation(ch, GROUP_REFS);
		const derived = computeCharacterDerived(ch, GROUP_REFS, { linkedData: {} });
		const summary = computeCreationSummary(ch, derived, GROUP_REFS);

		const byDisplay = new Map(derived.abilities.map((a) => [a.displayName, a]));
		expect(byDisplay.get('French')?.xp).toBe(75);
		expect(byDisplay.get('French')?.specialty).toBe('Northern dialect');
		expect(byDisplay.get('German')?.xp).toBe(5);
		expect(byDisplay.get('Normandy Lore')?.xp).toBe(30); // 15 childhood + 15 later life
		expect(byDisplay.get('Stonehenge Lore')?.xp).toBe(5);
		expect(byDisplay.get('Latin')?.xp).toBe(50);
		expect(byDisplay.get('Ancient Greek')?.xp).toBe(5);

		// No spurious non-childhood warnings for Normandy Lore, Stonehenge Lore, or German
		expect(
			summary.issuesByStage['early-childhood'].filter((i) =>
				i.code.startsWith('non-childhood-ability-'),
			),
		).toHaveLength(0);

		// Latin 4 milestone is satisfied by [[Dead-Language|Latin]]
		const latinMilestone = summary.apprenticeship.milestones.find(
			(m) => m.id === 'latin',
		);
		expect(latinMilestone?.met).toBe(true);
		expect(latinMilestone?.currentScore).toBe(4);
	});

	it('renames a group ability detail across all creation stages without colliding with existing instances', () => {
		let ch = createDefaultCharacter({
			name: 'Bram',
			characterType: 'Companion',
		});
		ch.creation = createInitialCreationState('Companion');
		ch.creation.allocations.childhood['[[Area-Lore|Normandy Lore]]'] = 15;
		ch.creation.allocations.laterLife['[[Area-Lore|Normandy Lore]]'] = 15;
		ch.creation.allocations.laterLife['[[Area-Lore|Stonehenge Lore]]'] = 5;
		ch = syncCharacterFromCreation(ch, GROUP_REFS);

		// Colliding rename is rejected safely without merging
		const collided = renameCreationAbilityDetail(
			ch,
			'[[Area-Lore|Normandy Lore]]',
			'Stonehenge',
			GROUP_REFS,
		);
		expect(collided.collided).toBe(true);
		expect(collided.state).toBe(ch);

		// Non-colliding rename updates all stages & abilities in place
		const renamed = renameCreationAbilityDetail(
			ch,
			'[[Area-Lore|Normandy Lore]]',
			'Normandy Coast',
			GROUP_REFS,
		);
		expect(renamed.collided).toBe(false);
		expect(renamed.nextRef).toBe('[[Area-Lore|Normandy Coast Lore]]');
		expect(
			renamed.state.creation?.allocations.childhood[
				'[[Area-Lore|Normandy Coast Lore]]'
			],
		).toBe(15);
		expect(
			renamed.state.creation?.allocations.laterLife[
				'[[Area-Lore|Normandy Coast Lore]]'
			],
		).toBe(15);
		expect(
			renamed.state.creation?.allocations.laterLife[
				'[[Area-Lore|Stonehenge Lore]]'
			],
		).toBe(5);
	});

	it('attaches Virtue-granted group ability XP (Enchanting (Ability)) to a specialized instance instead of duplicating', () => {
		let ch = createDefaultCharacter({
			name: 'Bard',
			characterType: 'Companion',
		});
		ch.creation = createInitialCreationState('Companion');
		ch.virtues = [{ ref: '[[Enchanting-Ability|Enchanting (Ability)]]' }];

		// Initial sync grants blank Enchanting (Ability) at 5 XP
		ch = syncCharacterFromCreation(ch, GROUP_REFS);
		expect(ch.abilities).toHaveLength(1);
		expect(ch.abilities[0]?.ref).toBe(
			'[[Enchanting-Ability|Enchanting (Ability)]]',
		);

		// User specializes it to Music and adds 10 XP in Later Life
		const renamed = renameCreationAbilityDetail(
			ch,
			'[[Enchanting-Ability|Enchanting (Ability)]]',
			'Music',
			GROUP_REFS,
		);
		ch = renamed.state;
		ch.creation!.allocations.laterLife['[[Enchanting-Ability|Enchanting Music]]'] =
			10;
		ch = syncCharacterFromCreation(ch, GROUP_REFS);

		const enchantingEntries = ch.abilities.filter((a) =>
			a.ref.includes('Enchanting-Ability'),
		);
		expect(enchantingEntries).toHaveLength(1);
		expect(enchantingEntries[0]?.ref).toBe(
			'[[Enchanting-Ability|Enchanting Music]]',
		);
		expect(enchantingEntries[0]?.detail).toBe('Music');
		expect(enchantingEntries[0]?.xp).toBe(15); // 5 free + 10 later life
	});
});
