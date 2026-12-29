import { CHARACTERISTIC_KEYS, type CharacteristicKey } from '../shared/types';
import { scoreFromXp, xpForScore } from '../shared/xp-pyramid';
import type {
	AgingOutcomeSpec,
	CreationAgingConfig,
	CreationAgingYearEntry,
	CreationVirtueEffects,
	PreGameAgingSummary,
	ResolvedAgingYear,
} from './creation-types';

/**
 * Rolls an Ars Magica Stress Die with no botches (used for Aging Rolls):
 * - 0 counts as 0 (never botches on an aging roll)
 * - 2..9 count as face value
 * - 1 doubles and rolls again recursively (1 -> 2×next, 1,1 -> 4×next, etc.; a 0 after a 1 counts as 10)
 */
export function rollStressDieNoBotch(rng: () => number = Math.random): number {
	const first = Math.floor(rng() * 10); // 0..9 (0 = 10/zero face)
	if (first === 0) {
		return 0;
	}
	if (first !== 1) {
		return first;
	}
	let multiplier = 2;
	while (true) {
		const next = Math.floor(rng() * 10);
		if (next === 1) {
			multiplier *= 2;
		} else {
			const face = next === 0 ? 10 : next;
			return multiplier * face;
		}
	}
}

/** Rolls a standard Ars Magica Simple Die (1–10). */
export function rollSimpleDie(rng: () => number = Math.random): number {
	return Math.floor(rng() * 10) + 1;
}

/**
 * Maps an Ars Magica 5th Edition / DE Aging Roll Total to its Aging Table outcome.
 */
export function evaluateAgingRollTotal(total: number): AgingOutcomeSpec {
	const rounded = Math.trunc(total);
	if (rounded <= 2) {
		return {
			kind: 'no_apparent_aging',
			label: 'No apparent aging',
			apparentAgeDelta: 0,
			fixedTargets: [],
			choiceCount: 0,
			isCrisis: false,
		};
	}
	if (rounded <= 9) {
		return {
			kind: 'no_effect',
			label: 'Apparent age +1, no aging points',
			apparentAgeDelta: 1,
			fixedTargets: [],
			choiceCount: 0,
			isCrisis: false,
		};
	}
	if (rounded <= 12) {
		return {
			kind: 'choice_point',
			label: '1 Aging Point in any Characteristic',
			apparentAgeDelta: 1,
			fixedTargets: [],
			choiceCount: 1,
			isCrisis: false,
		};
	}
	if (rounded === 13) {
		return {
			kind: 'crisis',
			label: 'Aging Crisis! Reach next Decrepitude level',
			apparentAgeDelta: 1,
			fixedTargets: [],
			choiceCount: 0,
			isCrisis: true,
		};
	}
	switch (rounded) {
		case 14:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point in Quickness',
				apparentAgeDelta: 1,
				fixedTargets: ['qik'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 15:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point in Stamina',
				apparentAgeDelta: 1,
				fixedTargets: ['sta'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 16:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point in Perception',
				apparentAgeDelta: 1,
				fixedTargets: ['per'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 17:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point in Presence',
				apparentAgeDelta: 1,
				fixedTargets: ['pre'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 18:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point each in Strength & Stamina',
				apparentAgeDelta: 1,
				fixedTargets: ['str', 'sta'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 19:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point each in Dexterity & Quickness',
				apparentAgeDelta: 1,
				fixedTargets: ['dex', 'qik'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 20:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point each in Communication & Presence',
				apparentAgeDelta: 1,
				fixedTargets: ['com', 'pre'],
				choiceCount: 0,
				isCrisis: false,
			};
		case 21:
			return {
				kind: 'fixed_points',
				label: '1 Aging Point each in Intelligence & Perception',
				apparentAgeDelta: 1,
				fixedTargets: ['int', 'per'],
				choiceCount: 0,
				isCrisis: false,
			};
		default:
			return {
				kind: 'crisis',
				label: 'Aging Crisis! Reach next Decrepitude level',
				apparentAgeDelta: 1,
				fixedTargets: [],
				choiceCount: 0,
				isCrisis: true,
			};
	}
}

/**
 * Evaluates the ArM5 / DE Aging Crisis Table:
 * Crisis Total = Simple Die + ceil(Age / 10) + Decrepitude Score.
 */
export function evaluateCrisisTotal(crisisTotal: number): string {
	if (crisisTotal <= 8) {
		return 'Bedridden for a week';
	}
	if (crisisTotal <= 14) {
		return 'Bedridden for a month';
	}
	if (crisisTotal === 15) {
		return 'Minor illness (Stamina roll EF 3 to survive)';
	}
	if (crisisTotal === 16) {
		return 'Serious illness (Stamina roll EF 6 to survive)';
	}
	if (crisisTotal === 17) {
		return 'Major illness (Stamina roll EF 9 to survive)';
	}
	if (crisisTotal === 18) {
		return 'Critical illness (Stamina roll EF 12 to survive)';
	}
	return 'Terminal illness (Stamina roll EF 15 to survive)';
}

/**
 * Computes the list of biological ages requiring a pre-game Winter aging roll.
 * Standard ArM5 / DE: starting at age 35 (or 50 with Strong Faerie Blood) through current age.
 */
export function getRequiredAgingYears(
	age: number,
	agingStartAge: number,
): number[] {
	const targetAge = Math.trunc(age);
	const start = Math.max(1, Math.trunc(agingStartAge));
	if (targetAge < start) {
		return [];
	}
	const years: number[] = [];
	for (let y = start; y <= targetAge; y++) {
		years.push(y);
	}
	return years;
}

/**
 * Applies a single Aging Point to a Characteristic using the DE threshold rule:
 * When accumulated Aging Points exceed |current score|, the Characteristic drops by 1
 * and its Aging Points reset to 0.
 */
function applyAgingPointToChar(
	state: { score: number; agingPoints: number; totalReduction: number },
): boolean {
	state.agingPoints += 1;
	if (state.agingPoints > Math.abs(state.score)) {
		state.score -= 1;
		state.agingPoints = 0;
		state.totalReduction += 1;
		return true;
	}
	return false;
}

/**
 * Deterministically replays all pre-game aging rolls from `agingStartAge` through `age`,
 * computing final post-aging Characteristics, Apparent Age, Decrepitude, Longevity Warping,
 * and identifying any unrolled years or unresolved player choices/crises.
 */
export function computePreGameAging(
	baseCharacteristics: Record<CharacteristicKey, number>,
	age: number,
	agingConfig: CreationAgingConfig,
	virtueEffects: Pick<
		CreationVirtueEffects,
		'agingStartAge' | 'agingRollBonus' | 'unaging'
	>,
): PreGameAgingSummary {
	const agingStartAge = virtueEffects.agingStartAge;
	const requiredYears = getRequiredAgingYears(age, agingStartAge);

	const charState = {} as Record<
		CharacteristicKey,
		{ score: number; agingPoints: number; totalReduction: number }
	>;
	for (const key of CHARACTERISTIC_KEYS) {
		charState[key] = {
			score: baseCharacteristics[key] ?? 0,
			agingPoints: 0,
			totalReduction: 0,
		};
	}

	const entryByAge = new Map<number, CreationAgingYearEntry>();
	for (const entry of agingConfig.years) {
		entryByAge.set(Math.trunc(entry.age), entry);
	}

	let apparentAge = Math.min(Math.trunc(age), agingStartAge - 1);
	if (virtueEffects.unaging) {
		apparentAge = Math.min(Math.trunc(age), 25);
	}
	let decrepitudeXp = 0;
	let unrolledCount = 0;
	let unresolvedChoiceCount = 0;
	let unresolvedCrisisCount = 0;
	let longevityWarpingXp = 0;

	const longevityStart = agingConfig.longevityRitualStartAge;
	const longevityBonus = Math.max(0, Math.trunc(agingConfig.longevityRitualBonus));

	// Longevity Ritual Warping applies for every year the ritual has been active (even before age 35 if cast early).
	if (
		longevityStart !== undefined &&
		Number.isFinite(longevityStart) &&
		longevityBonus > 0 &&
		age >= longevityStart &&
		agingConfig.autoLongevityWarping
	) {
		longevityWarpingXp = Math.max(
			0,
			Math.trunc(age) - Math.trunc(longevityStart) + 1,
		);
	}

	const resolvedYears: ResolvedAgingYear[] = [];

	for (const yearAge of requiredYears) {
		const entry = entryByAge.get(yearAge) ?? null;
		const ageModifier = Math.ceil(yearAge / 10);
		const livingConditionsModifier = Math.trunc(
			agingConfig.livingConditionsModifier,
		);
		const longevityActive =
			longevityStart !== undefined &&
			Number.isFinite(longevityStart) &&
			longevityBonus > 0 &&
			yearAge >= Math.trunc(longevityStart);
		const longevityModifier = longevityActive ? longevityBonus : 0;
		const virtueBonus = virtueEffects.agingRollBonus;
		const otherModifier = Math.trunc(agingConfig.otherModifier);
		const totalModifier =
			ageModifier -
			livingConditionsModifier -
			longevityModifier -
			virtueBonus -
			otherModifier;

		if (!entry) {
			unrolledCount += 1;
			resolvedYears.push({
				age: yearAge,
				entry: null,
				ageModifier,
				livingConditionsModifier,
				longevityActive,
				longevityModifier,
				virtueBonus,
				otherModifier,
				totalModifier,
				agingTotal: null,
				outcome: null,
				pointsGained: 0,
				requiredChoiceCount: 0,
				chosenCharacteristics: [],
				characteristicDrops: [],
				decrepitudeXpAfter: decrepitudeXp,
				decrepitudeScoreAfter: scoreFromXp(decrepitudeXp, 5, false),
				crisisTotal: null,
				crisisOutcomeLabel: null,
				needsChoice: false,
				needsCrisisRoll: false,
			});
			continue;
		}

		const agingTotal = Math.trunc(entry.dieRoll) + totalModifier;
		const outcome = evaluateAgingRollTotal(agingTotal);

		if (!virtueEffects.unaging) {
			apparentAge += outcome.apparentAgeDelta;
		}

		let pointsGained = 0;
		let requiredChoiceCount = outcome.choiceCount;
		const characteristicDrops: CharacteristicKey[] = [];

		if (outcome.isCrisis) {
			const currentDecrepScore = scoreFromXp(decrepitudeXp, 5, false);
			const nextThreshold = xpForScore(currentDecrepScore + 1, 5);
			const neededToNext = Math.max(1, nextThreshold - decrepitudeXp);
			pointsGained = neededToNext;
			requiredChoiceCount = neededToNext;
		} else if (outcome.kind === 'fixed_points') {
			pointsGained = outcome.fixedTargets.length;
			for (const targetKey of outcome.fixedTargets) {
				if (applyAgingPointToChar(charState[targetKey])) {
					characteristicDrops.push(targetKey);
				}
			}
		} else if (outcome.kind === 'choice_point') {
			pointsGained = 1;
			requiredChoiceCount = 1;
		}

		const chosenCharacteristics = (entry.chosenCharacteristics ?? []).slice(
			0,
			requiredChoiceCount,
		);
		for (const chosenKey of chosenCharacteristics) {
			if (applyAgingPointToChar(charState[chosenKey])) {
				characteristicDrops.push(chosenKey);
			}
		}

		decrepitudeXp += pointsGained;
		const decrepitudeScoreAfter = scoreFromXp(decrepitudeXp, 5, false);

		const needsChoice =
			requiredChoiceCount > 0 &&
			chosenCharacteristics.length < requiredChoiceCount;
		if (needsChoice) {
			unresolvedChoiceCount += 1;
		}

		let crisisTotal: number | null = null;
		let crisisOutcomeLabel: string | null = null;
		let needsCrisisRoll = false;
		if (outcome.isCrisis) {
			if (
				entry.crisisDieRoll !== undefined &&
				Number.isFinite(entry.crisisDieRoll)
			) {
				crisisTotal =
					Math.trunc(entry.crisisDieRoll) +
					ageModifier +
					decrepitudeScoreAfter;
				crisisOutcomeLabel = evaluateCrisisTotal(crisisTotal);
			} else {
				needsCrisisRoll = true;
				unresolvedCrisisCount += 1;
			}
		}

		resolvedYears.push({
			age: yearAge,
			entry,
			ageModifier,
			livingConditionsModifier,
			longevityActive,
			longevityModifier,
			virtueBonus,
			otherModifier,
			totalModifier,
			agingTotal,
			outcome,
			pointsGained,
			requiredChoiceCount,
			chosenCharacteristics,
			characteristicDrops,
			decrepitudeXpAfter: decrepitudeXp,
			decrepitudeScoreAfter,
			crisisTotal,
			crisisOutcomeLabel,
			needsChoice,
			needsCrisisRoll,
		});
	}

	const longevityActiveAtStart =
		longevityStart !== undefined &&
		Number.isFinite(longevityStart) &&
		longevityBonus > 0 &&
		age >= Math.trunc(longevityStart);

	return {
		agingStartAge,
		requiredYears,
		years: resolvedYears,
		unrolledCount,
		unresolvedChoiceCount,
		unresolvedCrisisCount,
		finalCharacteristics: charState,
		finalApparentAge: Math.max(0, apparentAge),
		finalDecrepitudeXp: decrepitudeXp,
		finalDecrepitudeScore: scoreFromXp(decrepitudeXp, 5, false),
		longevityWarpingXp,
		totalWarpingXp:
			longevityWarpingXp + Math.max(0, Math.trunc(agingConfig.extraWarpingXp)),
		longevityActiveAtStart,
		longevityRitualModifier: longevityActiveAtStart
			? -longevityBonus
			: undefined,
	};
}
