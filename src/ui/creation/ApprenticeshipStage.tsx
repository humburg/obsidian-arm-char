import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import {
	getAbilityInstanceKey,
	resolveKnownGroupedAbilityRef,
} from '../../domain/character/ability-groups';
import {
	computeApprenticeshipDerived,
	getPriorStageAbilities,
	isAbilityEligibleForStage,
} from '../../domain/character/creation-rules';
import { renameCreationAbilityDetail } from '../../domain/character/creation-sync';
import { isSpellSelectionDuplicate } from '../../domain/character/spell-picker';
import type {
	CreationSummary,
	MandatoryMilestoneStatus,
} from '../../domain/character/creation-types';
import type {
	CharacterData,
	DerivedCharacterSummary,
	SpellEntry,
} from '../../domain/character/types';
import type { Art } from '../../domain/shared/types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import { SpellPickerModal } from '../components/SpellPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { AbilityAllocatorTable } from './AbilityAllocatorTable';
import { ArtsAllocatorGrid } from './ArtsAllocatorGrid';
import { CreationBudgetBanner } from './CreationBudgetBanner';

export interface ApprenticeshipStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	sourcePath: string;
	onUpdate: (nextState: CharacterData) => void;
}

type ApprenticeshipSubTab = 'abilities' | 'arts' | 'spells';

const APPRENTICESHIP_QUICK_ABILITIES: readonly string[] = [
	'Latin',
	'Artes Liberales',
	'Magic Theory',
	'Finesse',
	'Concentration',
	'Penetration',
	'Awareness',
	'Order of Hermes Lore',
	'Philosophiae',
];

/**
 * Stage 6 (Magi only): 15-year Hermetic Apprenticeship —
 * 240 XP (±60) across Abilities, Arts, and Mastery; 120 (±30) Spell Levels;
 * live mandatory milestone checklist (Latin 4, Artes Liberales 1, Magic Theory 3, free Parma 1);
 * and starting spell level cap validation.
 */
export function ApprenticeshipStage({
	state,
	derived,
	summary,
	sourcePath,
	onUpdate,
}: ApprenticeshipStageProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const [subTab, setSubTab] = useState<ApprenticeshipSubTab>('abilities');
	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const appSummary = summary.apprenticeship;
	const apprenticeshipDerived = computeApprenticeshipDerived(
		state,
		derived,
		referenceIndex,
	);
	const apprenticeshipSpells = apprenticeshipDerived.spells.filter(
		(sp) => sp.creationStage !== 'post-gauntlet',
	);

	const resolveAbilityRef = (name: string): string =>
		resolveKnownGroupedAbilityRef(name, referenceIndex).ref;

	const setAbilityXp = (ref: string, nextXp: number) => {
		const nextMap = { ...creation.allocations.apprenticeshipAbilities };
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
					apprenticeshipAbilities: nextMap,
				},
			},
		});
	};

	const applyMilestoneMinimum = (milestone: MandatoryMilestoneStatus) => {
		if (milestone.met || milestone.neededAdditionalRawXp <= 0) {
			return;
		}
		const targetRef = resolveAbilityRef(milestone.abilityName);
		const normTarget = milestone.abilityName.trim().toLowerCase();
		const existingKey = Object.keys(
			creation.allocations.apprenticeshipAbilities,
		).find((k) => wikilinkDisplayLabel(k).trim().toLowerCase() === normTarget);
		const key = existingKey ?? targetRef;
		const currentStageXp =
			creation.allocations.apprenticeshipAbilities[key] ?? 0;
		setAbilityXp(key, currentStageXp + milestone.neededAdditionalRawXp);
	};

	const setArtXp = (art: Art, nextXp: number) => {
		const nextArts = { ...creation.allocations.apprenticeshipArts };
		if (nextXp <= 0) {
			delete nextArts[art];
		} else {
			nextArts[art] = Math.trunc(nextXp);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					apprenticeshipArts: nextArts,
				},
			},
		});
	};

	const setSpellMasteryXp = (spellRef: string, nextXp: number) => {
		const nextMap = { ...creation.allocations.apprenticeshipMastery };
		if (nextXp <= 0) {
			delete nextMap[spellRef];
		} else {
			nextMap[spellRef] = Math.trunc(nextXp);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					apprenticeshipMastery: nextMap,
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

	const updateSpell = (index: number, patch: Partial<SpellEntry>) => {
		onUpdate({
			...state,
			spells: state.spells.map((entry, idx) =>
				idx === index ? { ...entry, ...patch } : entry,
			),
		});
	};

	const openAddSpell = () => {
		new SpellPickerModal(
			app,
			referenceIndex,
			(selection) => {
				if (
					isSpellSelectionDuplicate(derived.spells, selection, referenceIndex)
				) {
					return;
				}
				onUpdate({
					...state,
					spells: [
						...state.spells,
						{
							ref: selection.option.ref,
							...(selection.level !== undefined
								? { level: selection.level }
								: {}),
							...(selection.magicalFocus ? { magicalFocus: true } : {}),
							...(selection.potentMagic
								? { potentMagic: selection.potentMagic }
								: {}),
							creationStage: 'apprenticeship',
							masteryXp: 0,
							masteryAbilities: [],
						},
					],
				});
			},
			{},
			{
				derived: apprenticeshipDerived,
				auraRating: 0,
				auraType: 'Magic',
				auraModifier: 0,
				sourcePath,
				settings,
				checkStartingSpellCap: true,
			},
		).open();
	};

	const removeSpell = (index: number) => {
		const removed = state.spells[index];
		const remainingSpells = state.spells.filter((_, idx) => idx !== index);
		const nextMastery = { ...creation.allocations.apprenticeshipMastery };
		if (
			removed &&
			!remainingSpells.some((sp) => sp.ref === removed.ref)
		) {
			delete nextMastery[removed.ref];
		}
		onUpdate({
			...state,
			spells: remainingSpells,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					apprenticeshipMastery: nextMastery,
				},
			},
		});
	};

	const capCheckByIndex = new Map(
		appSummary.spellCapChecks.map((c) => [c.spellIndex, c]),
	);
	const priorApprenticeship = getPriorStageAbilities(
		state,
		apprenticeshipDerived,
		'apprenticeship',
		referenceIndex,
	);

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title={`Stage 6: Apprenticeship (${appSummary.years} yrs)`}
				subtitle="Divide Apprenticeship XP between Abilities, Hermetic Arts, and Spell Mastery, and select your starting grimoire up to your spell level budget. Parma Magica 1 (5 XP) is granted free at Gauntlet."
				metrics={[
					{
						label: 'XP remaining',
						value:
							appSummary.xpRemaining >= 0
								? `${appSummary.xpRemaining} / ${appSummary.xpBudget}`
								: `${Math.abs(appSummary.xpRemaining)} over`,
						tone:
							appSummary.xpRemaining < 0
								? 'warn'
								: appSummary.xpRemaining === 0
									? 'ok'
									: 'accent',
					},
					{
						label: 'Abilities XP',
						value: `${appSummary.abilitiesXpSpent} XP`,
					},
					{
						label: 'Arts XP',
						value: `${appSummary.artsXpSpent} XP`,
					},
					...(appSummary.masteryXpSpent > 0
						? [
								{
									label: 'Mastery XP',
									value: `${appSummary.masteryXpSpent} XP`,
								},
							]
						: []),
					{
						label: 'Spell levels left',
						value:
							appSummary.spellLevelsRemaining >= 0
								? `${appSummary.spellLevelsRemaining} / ${appSummary.spellLevelsBudget}`
								: `${Math.abs(appSummary.spellLevelsRemaining)} over`,
						tone:
							appSummary.spellLevelsRemaining < 0
								? 'warn'
								: appSummary.spellLevelsRemaining === 0
									? 'ok'
									: 'accent',
					},
					{
						label: 'Apprenticeship spells',
						value: String(appSummary.spellCount),
					},
				]}
				issues={summary.issuesByStage.apprenticeship}
			/>

			<section class="arm-card">
				<h3 class="arm-subsection-title">Mandatory apprenticeship milestones</h3>
				<div class="arm-milestones-grid">
					{appSummary.milestones.map((m) => (
						<div
							key={m.id}
							class={`arm-milestone-card ${m.met ? 'is-met' : ''}`}
						>
							<div class="arm-milestone-head">
								<strong>{m.label}</strong>
								<span
									class={`arm-pill ${m.met ? 'arm-pill-free' : 'arm-pill-warn'}`}
								>
									{m.met ? '✓ ' : ''}Score {m.currentScore} / {m.requiredScore}
								</span>
							</div>
							<div class="arm-tiny arm-muted">
								{m.isFree
									? 'First 5 XP (Score 1) granted free at Gauntlet.'
									: m.met
										? `Requirement met (${m.currentXp} XP).`
										: `Needs +${m.neededAdditionalRawXp} XP to reach Score ${m.requiredScore}.`}
							</div>
							{!m.met && !m.isFree && (
								<div>
									<button
										type="button"
										class="arm-small-btn"
										onClick={() => applyMilestoneMinimum(m)}
									>
										Apply +{m.neededAdditionalRawXp} XP
									</button>
								</div>
							)}
						</div>
					))}
				</div>
			</section>

			<div class="arm-pool-tabs">
				<button
					type="button"
					class={`arm-choice-chip ${subTab === 'abilities' ? 'is-active' : ''}`}
					onClick={() => setSubTab('abilities')}
				>
					Abilities ({appSummary.abilitiesXpSpent} XP)
				</button>
				<button
					type="button"
					class={`arm-choice-chip ${subTab === 'arts' ? 'is-active' : ''}`}
					onClick={() => setSubTab('arts')}
				>
					Magical arts ({appSummary.artsXpSpent} XP)
				</button>
				<button
					type="button"
					class={`arm-choice-chip ${subTab === 'spells' ? 'is-active' : ''}`}
					onClick={() => setSubTab('spells')}
				>
					Apprenticeship spells ({appSummary.spellLevelsSpent} /{' '}
					{appSummary.spellLevelsBudget} lvls
					{appSummary.masteryXpSpent > 0
						? ` · ${appSummary.masteryXpSpent} XP`
						: ''}
					)
				</button>
			</div>

			{subTab === 'abilities' && (
				<AbilityAllocatorTable
					title="Apprenticeship abilities"
					subtitle="Academic and Arcane abilities are open during Apprenticeship. Click any chip below or improve abilities from earlier life."
					allocations={creation.allocations.apprenticeshipAbilities}
					remainingXp={appSummary.xpRemaining}
					state={state}
					derived={apprenticeshipDerived}
					sourcePath={sourcePath}
					age={state.age}
					quickAddNames={APPRENTICESHIP_QUICK_ABILITIES}
					priorAbilities={priorApprenticeship}
					abilityFilter={(ab) =>
						isAbilityEligibleForStage(
							ab,
							'apprenticeship',
							summary.virtueEffects,
						)
					}
					onChangeAllocation={setAbilityXp}
					onUpdateSpecialty={updateSpecialty}
					onUpdateDetail={updateDetail}
				/>
			)}

			{subTab === 'arts' && (
				<ArtsAllocatorGrid
					title="Hermetic arts (1× XP pyramid)"
					subtitle="Arts advance on the 1× triangular pyramid (Score 5 = 15 XP, Score 10 = 55 XP) and have no age-based cap."
					allocations={creation.allocations.apprenticeshipArts}
					derived={apprenticeshipDerived}
					onChangeArtXp={setArtXp}
				/>
			)}

			{subTab === 'spells' && (
				<section class="arm-card">
					<div class="arm-section-header">
						<div>
							<h3 class="arm-section-title">
								Apprenticeship grimoire ({appSummary.spellLevelsSpent} /{' '}
								{appSummary.spellLevelsBudget} levels)
							</h3>
							<p class="arm-tiny arm-muted arm-creation-sub">
								Max spell level = Te + Fo + Int (
								{apprenticeshipDerived.characteristics.int.effectiveScore >= 0
									? `+${apprenticeshipDerived.characteristics.int.effectiveScore}`
									: apprenticeshipDerived.characteristics.int.effectiveScore}
								) + Magic Theory ({apprenticeshipDerived.hermetic.magicTheory})
								+ 3.
								{summary.virtueEffects.flawlessMagic
									? ' Flawless Magic: every starting spell begins at Mastery 1!'
									: ''}
							</p>
						</div>
						<button
							type="button"
							class="arm-small-btn"
							onClick={openAddSpell}
						>
							+ Add / design spell
						</button>
					</div>

					{apprenticeshipSpells.length === 0 ? (
						<p class="arm-empty-hint">
							No apprenticeship spells selected yet. Select{' '}
							<strong>+ Add / design spell</strong> to browse vault spells or
							design custom formulaic spells.
						</p>
					) : (
						<div class="arm-table-wrap">
							<table class="arm-table">
								<thead>
									<tr>
										<th>Spell</th>
										<th>Arts</th>
										<th class="arm-num-col">Level</th>
										<th class="arm-num-col">Max</th>
										<th class="arm-num-col">Mastery XP</th>
										<th class="arm-num-col">Mastery</th>
										<th class="arm-action-col" />
									</tr>
								</thead>
								<tbody>
									{apprenticeshipSpells.map((sp) => {
										const check = capCheckByIndex.get(sp.index);
										const masteryStageXp =
											creation.allocations.apprenticeshipMastery[sp.ref] ?? 0;
										const { castingTraits } = apprenticeshipDerived;
										const hasMinorPotent = castingTraits.potentMagic.some(
											(p) => p.cost === 'Minor',
										);
										const hasMajorPotent = castingTraits.potentMagic.some(
											(p) => p.cost === 'Major',
										);
										const showFocusToggle =
											castingTraits.hasMagicalFocus || sp.magicalFocus;
										const showPotentToggle =
											castingTraits.potentMagic.length > 0 ||
											Boolean(sp.potentMagic);
										const singlePotentTier =
											hasMajorPotent && !hasMinorPotent ? 'major' : 'minor';
										const singlePotentBonus =
											singlePotentTier === 'major' ? 6 : 3;
										const cyclePotentMagic = () => {
											if (hasMinorPotent && hasMajorPotent) {
												const next =
													!sp.potentMagic
														? 'minor'
														: sp.potentMagic === 'minor'
															? 'major'
															: undefined;
												updateSpell(sp.index, { potentMagic: next });
											} else {
												updateSpell(sp.index, {
													potentMagic: sp.potentMagic
														? undefined
														: singlePotentTier,
												});
											}
										};
										return (
											<tr key={`app-sp-${sp.index}`}>
												<td>
													<div class="arm-spell-picker-item-title-wrap">
														<VaultLink
															linkRef={sp.ref}
															sourcePath={sourcePath}
															displayLabel={sp.displayName}
														/>
														{sp.ritual && (
															<span class="arm-pill arm-pill-subtle">Ritual</span>
														)}
														{showFocusToggle && (
															<button
																type="button"
																class={`arm-mini-toggle ${sp.magicalFocus ? 'is-active' : ''}`}
																title={
																	sp.magicalFocus
																		? `Covered by Magical Focus (+${sp.magicalFocusBonus})`
																		: 'Mark spell as covered by Magical Focus'
																}
																onClick={() =>
																	updateSpell(sp.index, {
																		magicalFocus: sp.magicalFocus
																			? undefined
																			: true,
																	})
																}
															>
																Focus
																{sp.magicalFocus && sp.magicalFocusBonus > 0
																	? ` +${sp.magicalFocusBonus}`
																	: ''}
															</button>
														)}
														{showPotentToggle && (
															<button
																type="button"
																class={`arm-mini-toggle ${sp.potentMagic ? 'is-active' : ''}`}
																title={
																	sp.potentMagic
																		? `Covered by Potent Magic (+${sp.potentMagicBonus})`
																		: `Mark spell as covered by Potent Magic (+${singlePotentBonus})`
																}
																onClick={cyclePotentMagic}
															>
																Potent
																{sp.potentMagic && sp.potentMagicBonus > 0
																	? ` +${sp.potentMagicBonus}`
																	: ''}
															</button>
														)}
													</div>
												</td>
												<td class="arm-muted">{sp.arts || '—'}</td>
												<td class="arm-num-col arm-tabular">
													{sp.level ?? '—'}
												</td>
												<td class="arm-num-col arm-tabular">
													{check?.maxAllowedLevel ?? '—'}
													{check?.exceedsCap && (
														<span class="arm-tag-mini arm-tag-warn">Over</span>
													)}
												</td>
												<td class="arm-num-col">
													<input
														type="number"
														min={0}
														class="arm-num-input"
														aria-label={`${sp.displayName} mastery XP`}
														value={masteryStageXp}
														onInput={(e) =>
															setSpellMasteryXp(
																sp.ref,
																Math.max(
																	0,
																	Math.trunc(
																		Number(
																			(e.target as HTMLInputElement).value,
																		) || 0,
																	),
																),
															)
														}
													/>
												</td>
												<td class="arm-num-col arm-tabular">
													{sp.masteryScore}
												</td>
												<td class="arm-action-col">
													<button
														type="button"
														class="arm-icon-btn arm-remove-btn"
														aria-label={`Remove ${sp.displayName}`}
														onClick={() => removeSpell(sp.index)}
													>
														×
													</button>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)}
				</section>
			)}
		</div>
	);
}
