import type {
	AbilityCategoryKey,
	CreationVirtueEffects,
	VirtueBonusPoolSpec,
	VirtueEffectCallout,
} from './creation-types';
import type { CharacterData, DerivedCharacterSummary } from './types';

function normalize(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[-–—]+/g, ' ')
		.replace(/\s+/g, ' ');
}

const ACADEMIC_UNLOCKERS = new Set([
	'educated',
	'clerk',
	'magister in artibus',
	'privileged upbringing',
	'noble',
	'landed noble',
	'knight',
	'priest',
	'monk',
	'nun',
	'mendicant friar',
	'student of realm',
	'failed apprentice',
	'gentleman',
	'gentlewoman',
	'redcap',
]);

const MARTIAL_UNLOCKERS = new Set([
	'warrior',
	'knight',
	'mercenary captain',
	'man at arms',
	'privileged upbringing',
	'berserk',
	'noble',
	'landed noble',
	'custos',
]);

const ARCANE_UNLOCKERS = new Set([
	'arcane lore',
	'failed apprentice',
	'faerie friend',
	'magic sensitivity',
	'second sight',
	'redcap',
	'custos',
]);

/**
 * Inspects a character's resolved Virtues & Flaws to extract all Ars Magica 5th Edition / DE
 * character-creation modifiers (characteristic points, Later Life XP rate, bonus 50 XP pools,
 * unlocked Ability categories, Apprenticeship modifiers, Size, Confidence, and Aging modifiers).
 */
export function analyzeCreationVirtues(
	state: CharacterData,
	derived: DerivedCharacterSummary,
): CreationVirtueEffects {
	let characteristicPointModifier = 0;
	let laterLifeXpRate = 15;
	let laterLifeRateSource: string | undefined;
	const bonusXpPools: VirtueBonusPoolSpec[] = [];
	const unlockedCategories = new Set<AbilityCategoryKey>(['General']);
	let apprenticeshipXpModifier = 0;
	let apprenticeshipSpellLevelsModifier = 0;
	let flawlessMagic = false;
	let sizeModifier = 0;
	let confidenceScoreDefault = state.characterType === 'Grog' ? 0 : 1;
	let confidencePointsDefault = state.characterType === 'Grog' ? 0 : 3;
	let hasLowSelfEsteem = false;
	let selfConfidentBonus = false;
	let agingStartAge = 35;
	let agingRollBonus = 0;
	let unaging = false;
	const callouts: VirtueEffectCallout[] = [];

	const poolCounts = new Map<string, number>();
	const addBonusPool = (
		baseId: string,
		label: string,
		sourceName: string,
		budget: number,
		allowedCategories: readonly AbilityCategoryKey[],
		allowedAbilityNames?: readonly string[],
	) => {
		const count = (poolCounts.get(baseId) ?? 0) + 1;
		poolCounts.set(baseId, count);
		const id = count === 1 ? baseId : `${baseId}-${count}`;
		bonusXpPools.push({
			id,
			label: count === 1 ? label : `${label} #${count}`,
			sourceName,
			budget,
			allowedCategories,
			...(allowedAbilityNames ? { allowedAbilityNames } : {}),
		});
	};

	for (const v of derived.virtues) {
		const name = normalize(v.displayName);
		const typesLower = v.types.map((t) => normalize(t));

		if (typesLower.includes('supernatural')) {
			unlockedCategories.add('Supernatural');
		}
		if (ACADEMIC_UNLOCKERS.has(name)) {
			unlockedCategories.add('Academic');
		}
		if (MARTIAL_UNLOCKERS.has(name)) {
			unlockedCategories.add('Martial');
		}
		if (ARCANE_UNLOCKERS.has(name)) {
			unlockedCategories.add('Arcane');
		}

		if (name === 'improved characteristics') {
			characteristicPointModifier += 3;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+3 Characteristic points',
			});
		} else if (name === 'wealthy') {
			laterLifeXpRate = 20;
			laterLifeRateSource = v.displayName;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: 'Later Life rate 20 XP/year',
			});
		} else if (name === 'educated') {
			addBonusPool('educated', 'Educated (Academic)', v.displayName, 50, [
				'Academic',
			]);
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+50 XP Academic Abilities pool',
			});
		} else if (name === 'warrior') {
			addBonusPool('warrior', 'Warrior (Martial)', v.displayName, 50, [
				'Martial',
			]);
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+50 XP Martial Abilities pool',
			});
		} else if (name === 'arcane lore') {
			addBonusPool('arcane-lore', 'Arcane Lore', v.displayName, 50, ['Arcane']);
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+50 XP Arcane Abilities pool',
			});
		} else if (name === 'privileged upbringing') {
			addBonusPool(
				'privileged-upbringing',
				'Privileged Upbringing',
				v.displayName,
				50,
				['General', 'Academic', 'Martial'],
			);
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+50 XP General/Academic/Martial pool',
			});
		} else if (name === 'well traveled' || name === 'well travelled') {
			addBonusPool(
				'well-traveled',
				'Well-Traveled (Lores & Languages)',
				v.displayName,
				50,
				['General'],
				['Area Lore', 'Living Language'],
			);
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+50 XP Area Lore & Living Language pool',
			});
		} else if (name === 'craft guild training') {
			addBonusPool(
				'craft-guild',
				'Craft Guild Training',
				v.displayName,
				50,
				['General'],
			);
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+50 XP Craft/Guild Abilities pool',
			});
		} else if (name === 'skilled parens') {
			apprenticeshipXpModifier += 60;
			apprenticeshipSpellLevelsModifier += 30;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+60 Apprenticeship XP & +30 Spell Levels',
			});
		} else if (name === 'flawless magic') {
			flawlessMagic = true;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: 'Starting spells begin at Mastery 1 (double Mastery XP)',
			});
		} else if (name === 'giant blood' || name === 'large') {
			sizeModifier += 1;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: '+1 Size',
			});
		} else if (name === 'self confident') {
			selfConfidentBonus = true;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: 'Confidence 2 (5 points)',
			});
		} else if (name === 'strong faerie blood') {
			agingStartAge = Math.max(agingStartAge, 50);
			agingRollBonus += 3;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: 'Aging rolls start at age 50 (−3 to aging rolls)',
			});
		} else if (name === 'unaging') {
			unaging = true;
			callouts.push({
				sourceName: v.displayName,
				kind: 'virtue',
				summary: 'Apparent age does not advance from aging rolls',
			});
		}
	}

	for (const f of derived.flaws) {
		const name = normalize(f.displayName);

		if (name === 'weak characteristics') {
			characteristicPointModifier -= 3;
			callouts.push({
				sourceName: f.displayName,
				kind: 'flaw',
				summary: '−3 Characteristic points',
			});
		} else if (name === 'poor') {
			if (laterLifeXpRate === 15) {
				laterLifeXpRate = 10;
				laterLifeRateSource = f.displayName;
			}
			callouts.push({
				sourceName: f.displayName,
				kind: 'flaw',
				summary: 'Later Life rate 10 XP/year',
			});
		} else if (name === 'weak parens') {
			apprenticeshipXpModifier -= 60;
			apprenticeshipSpellLevelsModifier -= 30;
			callouts.push({
				sourceName: f.displayName,
				kind: 'flaw',
				summary: '−60 Apprenticeship XP & −30 Spell Levels',
			});
		} else if (name === 'small frame') {
			sizeModifier -= 1;
			callouts.push({
				sourceName: f.displayName,
				kind: 'flaw',
				summary: '−1 Size',
			});
		} else if (name === 'dwarf') {
			sizeModifier -= 2;
			callouts.push({
				sourceName: f.displayName,
				kind: 'flaw',
				summary: '−2 Size',
			});
		} else if (name === 'low self esteem') {
			hasLowSelfEsteem = true;
			callouts.push({
				sourceName: f.displayName,
				kind: 'flaw',
				summary: 'Confidence 0 (0 points)',
			});
		} else if (name === 'failed apprentice') {
			unlockedCategories.add('Academic');
			unlockedCategories.add('Arcane');
		}
	}

	if (hasLowSelfEsteem) {
		confidenceScoreDefault = 0;
		confidencePointsDefault = 0;
	} else if (selfConfidentBonus) {
		if (state.characterType === 'Grog') {
			confidenceScoreDefault = 1;
			confidencePointsDefault = 3;
		} else {
			confidenceScoreDefault = 2;
			confidencePointsDefault = 5;
		}
	}

	const apprenticeshipUnlockedCategories = new Set<AbilityCategoryKey>(
		unlockedCategories,
	);
	if (state.characterType === 'Magus') {
		apprenticeshipUnlockedCategories.add('Academic');
		apprenticeshipUnlockedCategories.add('Arcane');
	}

	return {
		characteristicPointModifier,
		laterLifeXpRate,
		laterLifeRateSource,
		bonusXpPools,
		unlockedCategories,
		apprenticeshipUnlockedCategories,
		apprenticeshipXpModifier,
		apprenticeshipSpellLevelsModifier,
		flawlessMagic,
		sizeModifier,
		confidenceScoreDefault,
		confidencePointsDefault,
		agingStartAge,
		agingRollBonus,
		unaging,
		callouts,
	};
}
