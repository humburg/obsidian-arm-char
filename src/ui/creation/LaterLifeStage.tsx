import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { getAbilityInstanceKey } from '../../domain/character/ability-groups';
import {
	getPriorStageAbilities,
	isAbilityEligibleForStage,
} from '../../domain/character/creation-rules';
import { renameCreationAbilityDetail } from '../../domain/character/creation-sync';
import type { CreationSummary } from '../../domain/character/creation-types';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { usePluginContext } from '../context/plugin-context';
import { AbilityAllocatorTable } from './AbilityAllocatorTable';
import { CreationBudgetBanner, type BudgetMetricPill } from './CreationBudgetBanner';

export interface LaterLifeStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	sourcePath: string;
	onUpdate: (nextState: CharacterData) => void;
}

const MAIN_POOL_ID = '__main__';

/**
 * Stage 5: Later Life (Ages 6 to Apprenticeship or Starting Age) —
 * Allocates `years × rate` XP plus any dedicated 50 XP Virtue bonus pools
 * (Educated, Warrior, Arcane Lore, Privileged Upbringing, Well-Traveled, etc.).
 */
export function LaterLifeStage({
	state,
	derived,
	summary,
	sourcePath,
	onUpdate,
}: LaterLifeStageProps): JSX.Element {
	const { referenceIndex } = usePluginContext();
	const [selectedPoolId, setSelectedPoolId] = useState<string>(MAIN_POOL_ID);
	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const ll = summary.laterLife;
	const activeVirtuePool = ll.virtuePools.find(
		(p) => p.spec.id === selectedPoolId,
	);
	const effectivePoolId = activeVirtuePool ? activeVirtuePool.spec.id : MAIN_POOL_ID;

	const setMainXp = (ref: string, nextXp: number) => {
		const nextMap = { ...creation.allocations.laterLife };
		if (nextXp <= 0) {
			delete nextMap[ref];
		} else {
			nextMap[ref] = Math.trunc(nextXp);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					laterLife: nextMap,
				},
			},
		});
	};

	const setVirtuePoolXp = (poolId: string, ref: string, nextXp: number) => {
		const existingPool = { ...(creation.allocations.virtuePools[poolId] ?? {}) };
		if (nextXp <= 0) {
			delete existingPool[ref];
		} else {
			existingPool[ref] = Math.trunc(nextXp);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					virtuePools: {
						...creation.allocations.virtuePools,
						[poolId]: existingPool,
					},
				},
			},
		});
	};

	const updateSpecialty = (ref: string, specialty: string | undefined) => {
		const targetKey = getAbilityInstanceKey(ref, referenceIndex);
		const nextAbilities = state.abilities.map((ab) =>
			getAbilityInstanceKey(ab.ref, referenceIndex, ab.detail) === targetKey
				? { ...ab, specialty }
				: ab,
		);
		onUpdate({ ...state, abilities: nextAbilities });
	};

	const updateDetail = (oldRef: string, nextDetail: string): boolean => {
		const res = renameCreationAbilityDetail(
			state,
			oldRef,
			nextDetail,
			referenceIndex,
		);
		if (res.collided) {
			return false;
		}
		onUpdate(res.state);
		return true;
	};

	const metrics: BudgetMetricPill[] = [
		{
			label: 'Duration',
			value: `${ll.years} yrs × ${ll.rate} XP`,
		},
		{
			label: 'Later life left',
			value:
				ll.remaining >= 0
					? `${ll.remaining} / ${ll.budget} XP`
					: `${Math.abs(ll.remaining)} over`,
			tone: ll.remaining < 0 ? 'warn' : ll.remaining === 0 ? 'ok' : 'accent',
		},
		...ll.virtuePools.map((pool): BudgetMetricPill => ({
			label: pool.spec.sourceName,
			value:
				pool.remaining >= 0
					? `${pool.remaining} / ${pool.spec.budget} XP`
					: `${Math.abs(pool.remaining)} over`,
			tone:
				pool.remaining < 0 ? 'warn' : pool.remaining === 0 ? 'ok' : 'accent',
		})),
		{
			label: 'Max ability score',
			value: `Score ${summary.abilityCapForAge}`,
		},
	];

	const unlockedList = Array.from(summary.virtueEffects.unlockedCategories).join(
		', ',
	);
	const unlockedSpecificSummary =
		summary.virtueEffects.unlockedAbilityNames.length > 0
			? ` Unlocked abilities: ${summary.virtueEffects.unlockedAbilityNames.join(', ')}.`
			: '';
	const magusLaterLifeNote =
		state.characterType === 'Magus' &&
		(!summary.virtueEffects.unlockedCategories.has('Academic') ||
			!summary.virtueEffects.unlockedCategories.has('Arcane'))
			? ' Academic and Arcane abilities unlock during Apprenticeship (Stage 6).'
			: '';

	const priorMain = getPriorStageAbilities(
		state,
		derived,
		'later-life',
		referenceIndex,
	);
	const priorPool = activeVirtuePool
		? getPriorStageAbilities(
				state,
				derived,
				'later-life',
				referenceIndex,
				activeVirtuePool.spec,
			)
		: [];

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title={
					state.characterType === 'Magus'
						? `Stage 5: Later life before apprenticeship (${ll.years} yrs)`
						: `Stage 5: Later life (${ll.years} yrs)`
				}
				subtitle={`Unlocked ability categories: ${unlockedList}.${unlockedSpecificSummary}${magusLaterLifeNote} Maximum starting base score at age ${state.age} is ${summary.abilityCapForAge} (+2 with Affinity; Puissant stacks on top).`}
				metrics={metrics}
				issues={summary.issuesByStage['later-life']}
			/>

			{ll.virtuePools.length > 0 && (
				<section class="arm-card">
					<div class="arm-field">
						<span class="arm-label">Select XP pool to spend</span>
						<div class="arm-pool-tabs">
							<button
								type="button"
								class={`arm-choice-chip ${effectivePoolId === MAIN_POOL_ID ? 'is-active' : ''}`}
								onClick={() => setSelectedPoolId(MAIN_POOL_ID)}
							>
								Main Later Life ({ll.remaining} XP left)
							</button>
							{ll.virtuePools.map((pool) => (
								<button
									key={pool.spec.id}
									type="button"
									class={`arm-choice-chip ${effectivePoolId === pool.spec.id ? 'is-active' : ''}`}
									onClick={() => setSelectedPoolId(pool.spec.id)}
								>
									{pool.spec.label} ({pool.remaining} XP left)
								</button>
							))}
						</div>
					</div>
				</section>
			)}

			{effectivePoolId === MAIN_POOL_ID ? (
				<AbilityAllocatorTable
					title={`Later life abilities (${ll.budget} XP)`}
					subtitle={
						ll.years === 0
							? 'No Later Life years before Apprenticeship (Apprenticeship starts at age 5).'
							: `Invest up to ${ll.budget} XP (${ll.years} yrs × ${ll.rate} XP/yr) into Abilities.`
					}
					allocations={creation.allocations.laterLife}
					remainingXp={ll.remaining}
					state={state}
					derived={derived}
					sourcePath={sourcePath}
					age={state.age}
					priorAbilities={priorMain}
					abilityFilter={(ab) =>
						isAbilityEligibleForStage(ab, 'later-life', summary.virtueEffects)
					}
					onChangeAllocation={setMainXp}
					onUpdateSpecialty={updateSpecialty}
					onUpdateDetail={updateDetail}
				/>
			) : (
				activeVirtuePool && (
					<AbilityAllocatorTable
						title={`${activeVirtuePool.spec.label} (${activeVirtuePool.spec.budget} XP)`}
						subtitle={`Restricted to ${
							activeVirtuePool.spec.allowedAbilityNames
								? activeVirtuePool.spec.allowedAbilityNames.join(' & ')
								: activeVirtuePool.spec.allowedCategories.join(', ')
						} Abilities.`}
						allocations={
							creation.allocations.virtuePools[activeVirtuePool.spec.id] ?? {}
						}
						remainingXp={activeVirtuePool.remaining}
						state={state}
						derived={derived}
						sourcePath={sourcePath}
						age={state.age}
						priorAbilities={priorPool}
						abilityFilter={(ab) =>
							isAbilityEligibleForStage(
								ab,
								'later-life',
								summary.virtueEffects,
								activeVirtuePool.spec,
							)
						}
						onChangeAllocation={(ref, xp) =>
							setVirtuePoolXp(activeVirtuePool.spec.id, ref, xp)
						}
						onUpdateSpecialty={updateSpecialty}
						onUpdateDetail={updateDetail}
					/>
				)
			)}
		</div>
	);
}
