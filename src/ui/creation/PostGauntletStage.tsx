import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { getAbilityInstanceKey } from '../../domain/character/ability-groups';
import {
	rollSimpleDie,
	rollStressDieNoBotch,
} from '../../domain/character/creation-aging';
import {
	getPriorStageAbilities,
	isAbilityEligibleForStage,
} from '../../domain/character/creation-rules';
import { renameCreationAbilityDetail } from '../../domain/character/creation-sync';
import { isSpellSelectionDuplicate } from '../../domain/character/spell-picker';
import type {
	CreationAgingConfig,
	CreationAgingYearEntry,
	CreationSummary,
	ResolvedAgingYear,
} from '../../domain/character/creation-types';
import {
	CHARACTERISTIC_META,
	formatSigned,
} from '../../domain/character/rules';
import type {
	CharacterData,
	DerivedCharacterSummary,
	SpellEntry,
} from '../../domain/character/types';
import type { Art, CharacteristicKey } from '../../domain/shared/types';
import { SpellPickerModal } from '../components/SpellPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { AbilityAllocatorTable } from './AbilityAllocatorTable';
import { ArtsAllocatorGrid } from './ArtsAllocatorGrid';
import { CreationBudgetBanner, type BudgetMetricPill } from './CreationBudgetBanner';

export interface PostGauntletStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	sourcePath: string;
	onUpdate: (nextState: CharacterData) => void;
}

type PostSubTab = 'aging' | 'abilities' | 'arts' | 'spells';

/**
 * Stage 7 (shown dynamically for Post-Gauntlet Magi and/or characters aged 35+ [50+ with Strong Faerie Blood]):
 * - Post-Gauntlet 30 XP/year flexible advancement (Abilities, Arts, Spell Levels 1:1, Mastery)
 * - Full Definitive Edition Pre-Game Aging resolver (Stress die without botch, Living Conditions,
 *   Longevity Ritual + Warping, Characteristic reduction, Decrepitude, and Aging Crisis rolls)
 *   so completed characters are immediately ready to play.
 */
export function PostGauntletStage({
	state,
	derived,
	summary,
	sourcePath,
	onUpdate,
}: PostGauntletStageProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const pg = summary.postGauntlet;
	const postGauntletSpells = derived.spells.filter(
		(sp) => sp.creationStage === 'post-gauntlet',
	);
	const hasPostXp =
		state.characterType === 'Magus' &&
		(pg.years > 0 ||
			postGauntletSpells.length > 0 ||
			pg.legacyConvertedSpellLevels > 0);
	const [subTab, setSubTab] = useState<PostSubTab>(
		pg.agingEnabled ? 'aging' : 'abilities',
	);
	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const effectiveSubTab: PostSubTab =
		subTab === 'aging' && !pg.agingEnabled
			? 'abilities'
			: subTab !== 'aging' && !hasPostXp
				? 'aging'
				: subTab;

	const updateAgingConfig = (patch: Partial<CreationAgingConfig>) => {
		onUpdate({
			...state,
			creation: {
				...creation,
				aging: {
					...creation.aging,
					...patch,
				},
			},
		});
	};

	const upsertAgingYear = (entry: CreationAgingYearEntry) => {
		const filtered = creation.aging.years.filter((y) => y.age !== entry.age);
		const nextYears = [...filtered, entry].sort((a, b) => a.age - b.age);
		updateAgingConfig({ years: nextYears });
	};

	const rollYear = (yearAge: number) => {
		const existing = creation.aging.years.find((y) => y.age === yearAge);
		upsertAgingYear({
			...(existing ?? { age: yearAge }),
			age: yearAge,
			dieRoll: rollStressDieNoBotch(),
			chosenCharacteristics: undefined,
			crisisDieRoll: undefined,
		});
	};

	const rollAllRemaining = () => {
		const existingByAge = new Map(
			creation.aging.years.map((y) => [y.age, y]),
		);
		const nextYears = [...creation.aging.years];
		for (const yAge of pg.aging.requiredYears) {
			if (!existingByAge.has(yAge)) {
				nextYears.push({
					age: yAge,
					dieRoll: rollStressDieNoBotch(),
				});
			}
		}
		nextYears.sort((a, b) => a.age - b.age);
		updateAgingConfig({ years: nextYears });
	};

	const clearAllRolls = () => {
		updateAgingConfig({ years: [] });
	};

	const setChosenChar = (
		row: ResolvedAgingYear,
		slotIndex: number,
		charKey: CharacteristicKey,
	) => {
		if (!row.entry) return;
		const nextChosen = [...(row.entry.chosenCharacteristics ?? [])];
		while (nextChosen.length <= slotIndex) {
			nextChosen.push('sta');
		}
		nextChosen[slotIndex] = charKey;
		upsertAgingYear({
			...row.entry,
			chosenCharacteristics: nextChosen.slice(0, row.requiredChoiceCount),
		});
	};

	const setCrisisDie = (row: ResolvedAgingYear, dieValue: number) => {
		if (!row.entry) return;
		upsertAgingYear({
			...row.entry,
			crisisDieRoll: Math.max(1, Math.min(10, Math.trunc(dieValue) || 1)),
		});
	};

	const setPostAbilityXp = (ref: string, nextXp: number) => {
		const nextMap = { ...creation.allocations.postGauntletAbilities };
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
					postGauntletAbilities: nextMap,
				},
			},
		});
	};

	const setPostArtXp = (art: Art, nextXp: number) => {
		const nextArts = { ...creation.allocations.postGauntletArts };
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
					postGauntletArts: nextArts,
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

	const setPostSpellMasteryXp = (spellRef: string, nextXp: number) => {
		const nextMap = { ...creation.allocations.postGauntletMastery };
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
					postGauntletMastery: nextMap,
				},
			},
		});
	};

	const openAddPostSpell = () => {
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
							creationStage: 'post-gauntlet',
							masteryXp: 0,
							masteryAbilities: [],
						},
					],
				});
			},
			{},
			{
				derived,
				auraRating: 0,
				auraType: 'Magic',
				auraModifier: 0,
				sourcePath,
				settings,
			},
		).open();
	};

	const removePostSpell = (index: number) => {
		const removed = state.spells[index];
		const remainingSpells = state.spells.filter((_, idx) => idx !== index);
		const nextMastery = { ...creation.allocations.postGauntletMastery };
		if (removed && !remainingSpells.some((sp) => sp.ref === removed.ref)) {
			delete nextMastery[removed.ref];
		}
		onUpdate({
			...state,
			spells: remainingSpells,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					postGauntletMastery: nextMastery,
				},
			},
		});
	};

	const metrics: BudgetMetricPill[] = [];
	if (hasPostXp) {
		metrics.push(
			{
				label: 'Post-Gauntlet XP',
				value:
					pg.xpRemaining >= 0
						? `${pg.xpRemaining} / ${pg.xpBudget}`
						: `${Math.abs(pg.xpRemaining)} over`,
				tone:
					pg.xpRemaining < 0 ? 'warn' : pg.xpRemaining === 0 ? 'ok' : 'accent',
			},
			{
				label: 'Abilities XP',
				value: `${pg.abilitiesXpSpent} XP`,
			},
			{
				label: 'Arts XP',
				value: `${pg.artsXpSpent} XP`,
			},
			{
				label: 'Spell levels XP',
				value: `${pg.spellLevelsXpSpent} XP`,
			},
			...(pg.masteryXpSpent > 0
				? [
						{
							label: 'Mastery XP',
							value: `${pg.masteryXpSpent} XP`,
						},
					]
				: []),
		);
	}
	if (pg.agingEnabled) {
		const pending =
			pg.aging.unrolledCount +
			pg.aging.unresolvedChoiceCount +
			pg.aging.unresolvedCrisisCount;
		metrics.push(
			{
				label: 'Aging rolls',
				value:
					pending === 0
						? 'All resolved'
						: `${pg.aging.requiredYears.length - pg.aging.unrolledCount} / ${pg.aging.requiredYears.length}`,
				tone: pending === 0 ? 'ok' : 'warn',
			},
			{
				label: 'Apparent age',
				value: String(pg.aging.finalApparentAge),
			},
			{
				label: 'Decrepitude',
				value: `${pg.aging.finalDecrepitudeScore} (${pg.aging.finalDecrepitudeXp} XP)`,
				tone: pg.aging.finalDecrepitudeScore >= 4 ? 'warn' : 'default',
			},
			{
				label: 'Warping',
				value: `${derived.warpingScore} (${pg.aging.totalWarpingXp} XP)`,
			},
		);
	}

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title="Stage 7: Post-gauntlet & pre-game aging"
				subtitle="Resolve post-Gauntlet advancement and all yearly Winter aging rolls so your character starts play with accurate Characteristics, Apparent Age, Decrepitude, and Warping."
				metrics={metrics}
				issues={summary.issuesByStage['post-gauntlet']}
			/>

			{hasPostXp && (
				<div class="arm-pool-tabs">
					{pg.agingEnabled && (
						<button
							type="button"
							class={`arm-choice-chip ${effectiveSubTab === 'aging' ? 'is-active' : ''}`}
							onClick={() => setSubTab('aging')}
						>
							Pre-game aging ({pg.aging.requiredYears.length} yrs)
						</button>
					)}
					<button
						type="button"
						class={`arm-choice-chip ${effectiveSubTab === 'abilities' ? 'is-active' : ''}`}
						onClick={() => setSubTab('abilities')}
					>
						Post-gauntlet abilities ({pg.abilitiesXpSpent} XP)
					</button>
					<button
						type="button"
						class={`arm-choice-chip ${effectiveSubTab === 'arts' ? 'is-active' : ''}`}
						onClick={() => setSubTab('arts')}
					>
						Post-gauntlet arts ({pg.artsXpSpent} XP)
					</button>
					<button
						type="button"
						class={`arm-choice-chip ${effectiveSubTab === 'spells' ? 'is-active' : ''}`}
						onClick={() => setSubTab('spells')}
					>
						Post-gauntlet spells ({pg.spellLevelsXpSpent} XP
						{pg.masteryXpSpent > 0 ? ` · ${pg.masteryXpSpent} Mastery` : ''})
					</button>
				</div>
			)}

			{effectiveSubTab === 'aging' && pg.agingEnabled && (
				<>
					<section class="arm-card">
						<h3 class="arm-section-title">
							Aging modifiers, longevity ritual &amp; warping
						</h3>
						<div class="arm-aging-controls">
							<label class="arm-field">
								<span class="arm-label">Living conditions mod</span>
								<input
									type="number"
									value={creation.aging.livingConditionsModifier}
									title="Positive value reduces aging roll total (e.g. 1 or 2 for healthy covenant conditions)"
									onInput={(e) =>
										updateAgingConfig({
											livingConditionsModifier:
												Math.trunc(
													Number((e.target as HTMLInputElement).value) || 0,
												),
										})
									}
								/>
							</label>
							<label class="arm-field">
								<span class="arm-label">Other roll bonus</span>
								<input
									type="number"
									value={creation.aging.otherModifier}
									title="Additional positive bonus subtracted from aging roll (or negative for penalty)"
									onInput={(e) =>
										updateAgingConfig({
											otherModifier: Math.trunc(
												Number((e.target as HTMLInputElement).value) || 0,
											),
										})
									}
								/>
							</label>
							<label class="arm-field">
								<span class="arm-label">Longevity ritual start age</span>
								<input
									type="number"
									min={1}
									max={200}
									placeholder="None"
									value={creation.aging.longevityRitualStartAge ?? ''}
									onInput={(e) => {
										const text = (e.target as HTMLInputElement).value.trim();
										updateAgingConfig({
											longevityRitualStartAge:
												text === '' ? undefined : Math.trunc(Number(text)),
										});
									}}
								/>
							</label>
							<label class="arm-field">
								<span class="arm-label">Longevity ritual bonus</span>
								<input
									type="number"
									min={0}
									placeholder="e.g. 6"
									title="Positive bonus subtracted from aging roll (e.g. 6 gives -6 on aging rolls)"
									value={creation.aging.longevityRitualBonus}
									onInput={(e) =>
										updateAgingConfig({
											longevityRitualBonus: Math.max(
												0,
												Math.trunc(
													Number((e.target as HTMLInputElement).value) || 0,
												),
											),
										})
									}
								/>
							</label>
							<label class="arm-field">
								<span class="arm-label">Extra warping XP</span>
								<input
									type="number"
									min={0}
									value={creation.aging.extraWarpingXp}
									onInput={(e) =>
										updateAgingConfig({
											extraWarpingXp: Math.max(
												0,
												Math.trunc(
													Number((e.target as HTMLInputElement).value) || 0,
												),
											),
										})
									}
								/>
							</label>
							<label class="arm-toggle-label">
								<input
									type="checkbox"
									checked={creation.aging.autoLongevityWarping}
									onChange={(e) =>
										updateAgingConfig({
											autoLongevityWarping: (e.target as HTMLInputElement)
												.checked,
										})
									}
								/>
								<span>
									+1 Warping/yr from Longevity ({pg.aging.longevityWarpingXp} XP)
								</span>
							</label>
						</div>
					</section>

					<section class="arm-card">
						<div class="arm-section-header">
							<div>
								<h3 class="arm-section-title">
									Yearly winter aging rolls (ages {pg.aging.agingStartAge}–
									{state.age})
								</h3>
								<p class="arm-tiny arm-muted arm-creation-sub">
									Aging Total = Stress Die (no botch) + ⌈Age/10⌉ − Living
									Conditions − Longevity Ritual
									{summary.virtueEffects.agingRollBonus > 0
										? ` − ${summary.virtueEffects.agingRollBonus} (Virtues)`
										: ''}
									. Roll automatically or type physical dice values.
								</p>
							</div>
							<div class="arm-header-controls">
								<button
									type="button"
									class="mod-cta"
									disabled={pg.aging.unrolledCount === 0}
									onClick={rollAllRemaining}
								>
									Roll remaining ({pg.aging.unrolledCount})
								</button>
								<button
									type="button"
									class="arm-small-btn"
									disabled={creation.aging.years.length === 0}
									onClick={clearAllRolls}
								>
									Clear rolls
								</button>
							</div>
						</div>

						<div class="arm-table-wrap">
							<table class="arm-table arm-aging-table">
								<thead>
									<tr>
										<th class="arm-num-col">Age</th>
										<th class="arm-num-col">Mod</th>
										<th class="arm-num-col">Stress die</th>
										<th class="arm-num-col">Total</th>
										<th>Outcome &amp; choices</th>
										<th class="arm-num-col">Decrep</th>
									</tr>
								</thead>
								<tbody>
									{pg.aging.years.map((row) => (
										<tr key={`age-${row.age}`}>
											<td class="arm-num-col arm-tabular">
												<strong>{row.age}</strong>
											</td>
											<td
												class="arm-num-col arm-tabular arm-muted"
												title={`+${row.ageModifier} age − ${row.livingConditionsModifier} living − ${row.longevityModifier} longevity − ${row.virtueBonus} virtues − ${row.otherModifier} other`}
											>
												{formatSigned(row.totalModifier)}
											</td>
											<td class="arm-num-col">
												<div class="arm-xp-stepper">
													<input
														type="number"
														min={0}
														class="arm-num-input"
														aria-label={`Age ${row.age} stress die`}
														placeholder="—"
														value={row.entry ? row.entry.dieRoll : ''}
														onInput={(e) => {
															const text = (
																e.target as HTMLInputElement
															).value.trim();
															if (text === '') {
																updateAgingConfig({
																	years: creation.aging.years.filter(
																		(y) => y.age !== row.age,
																	),
																});
															} else {
																upsertAgingYear({
																	...(row.entry ?? { age: row.age }),
																	age: row.age,
																	dieRoll: Math.max(
																		0,
																		Math.trunc(Number(text) || 0),
																	),
																});
															}
														}}
													/>
													<button
														type="button"
														class="arm-icon-btn"
														title={`Roll stress die for age ${row.age}`}
														onClick={() => rollYear(row.age)}
													>
														Roll
													</button>
												</div>
											</td>
											<td class="arm-num-col arm-tabular">
												{row.agingTotal !== null ? (
													<strong>{row.agingTotal}</strong>
												) : (
													<span class="arm-muted">—</span>
												)}
											</td>
											<td>
												{!row.outcome ? (
													<span class="arm-muted arm-tiny">Not rolled yet</span>
												) : (
													<div class="arm-creation-form">
														<span class="arm-tiny">
															{row.outcome.label}
															{row.characteristicDrops.length > 0 && (
																<>
																	{' '}
																	<span class="arm-pill arm-pill-warn">
																		Drop:{' '}
																		{row.characteristicDrops
																			.map((k) => k.toUpperCase())
																			.join(', ')}
																	</span>
																</>
															)}
														</span>

														{row.requiredChoiceCount > 0 && (
															<div class="arm-aging-choice-row">
																<span class="arm-tiny arm-muted">
																	Assign {row.requiredChoiceCount} pt
																	{row.requiredChoiceCount === 1 ? '' : 's'}:
																</span>
																{Array.from(
																	{ length: row.requiredChoiceCount },
																	(_, slotIdx) => {
																		const val =
																			row.entry?.chosenCharacteristics?.[
																				slotIdx
																			] ?? '';
																		return (
																			<select
																				key={`slot-${row.age}-${slotIdx}`}
																				class={`arm-inline-select ${!val ? 'arm-select-warn' : ''}`}
																				aria-label={`Age ${row.age} aging point ${slotIdx + 1} characteristic`}
																				value={val}
																				onChange={(e) => {
																					const chosen = (
																						e.target as HTMLSelectElement
																					).value as CharacteristicKey;
																					if (chosen) {
																						setChosenChar(row, slotIdx, chosen);
																					}
																				}}
																			>
																				<option value="">Choose...</option>
																				{CHARACTERISTIC_META.map((c) => (
																					<option key={c.key} value={c.key}>
																						{c.abbr}
																					</option>
																				))}
																			</select>
																		);
																	},
																)}
															</div>
														)}

														{row.outcome.isCrisis && (
															<div class="arm-aging-choice-row">
																<span class="arm-tiny arm-muted">
																	Crisis die (1–10):
																</span>
																<input
																	type="number"
																	min={1}
																	max={10}
																	class="arm-num-input"
																	aria-label={`Age ${row.age} crisis simple die`}
																	value={row.entry?.crisisDieRoll ?? ''}
																	onInput={(e) =>
																		setCrisisDie(
																			row,
																			Number(
																				(e.target as HTMLInputElement).value,
																			),
																		)
																	}
																/>
																<button
																	type="button"
																	class="arm-icon-btn"
																	onClick={() =>
																		setCrisisDie(row, rollSimpleDie())
																	}
																>
																	Roll crisis
																</button>
																{row.crisisTotal !== null &&
																	row.crisisOutcomeLabel && (
																		<span class="arm-pill arm-pill-warn">
																			Total {row.crisisTotal}:{' '}
																			{row.crisisOutcomeLabel}
																		</span>
																	)}
															</div>
														)}
													</div>
												)}
											</td>
											<td class="arm-num-col arm-tabular">
												{row.decrepitudeScoreAfter}{' '}
												<span class="arm-muted arm-tiny">
													({row.decrepitudeXpAfter})
												</span>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</section>
				</>
			)}

			{effectiveSubTab === 'abilities' && hasPostXp && (
				<AbilityAllocatorTable
					title={`Post-gauntlet abilities (${pg.years} yrs × ${pg.rate} XP/yr = ${pg.xpBudget} XP)`}
					subtitle="Post-Gauntlet XP can be divided freely across Abilities, Hermetic Arts, and extra Spell Levels."
					allocations={creation.allocations.postGauntletAbilities}
					remainingXp={pg.xpRemaining}
					state={state}
					derived={derived}
					sourcePath={sourcePath}
					age={state.age}
					priorAbilities={getPriorStageAbilities(
						state,
						derived,
						'post-gauntlet',
						referenceIndex,
					)}
					abilityFilter={(ab) =>
						isAbilityEligibleForStage(
							ab,
							'post-gauntlet',
							summary.virtueEffects,
						)
					}
					onChangeAllocation={setPostAbilityXp}
					onUpdateSpecialty={updateSpecialty}
					onUpdateDetail={updateDetail}
				/>
			)}

			{effectiveSubTab === 'arts' && hasPostXp && (
				<ArtsAllocatorGrid
					title="Post-gauntlet hermetic arts"
					subtitle="Spend remaining Post-Gauntlet XP to raise Techniques and Forms further."
					allocations={creation.allocations.postGauntletArts}
					derived={derived}
					onChangeArtXp={setPostArtXp}
				/>
			)}

			{effectiveSubTab === 'spells' && hasPostXp && (
				<section class="arm-card">
					<div class="arm-section-header">
						<div>
							<h3 class="arm-section-title">
								Post-gauntlet spells ({pg.spellLevelsFromSpells} levels /{' '}
								{pg.spellLevelsXpSpent} XP)
							</h3>
							<p class="arm-tiny arm-muted arm-creation-sub">
								Spells learned after Gauntlet cost 1 Post-Gauntlet XP per spell
								level and are tracked separately from your Apprenticeship
								grimoire.
								{summary.virtueEffects.flawlessMagic
									? ' Flawless Magic: every starting spell begins at Mastery 1!'
									: ''}
							</p>
						</div>
						<button
							type="button"
							class="arm-small-btn"
							onClick={openAddPostSpell}
						>
							+ Add / design spell
						</button>
					</div>

					{pg.legacyConvertedSpellLevels > 0 && (
						<div class="arm-formulaic-status-bar">
							<span class="arm-tiny arm-muted">
								This character has {pg.legacyConvertedSpellLevels} legacy
								unallocated Post-Gauntlet spell-level XP from an earlier version.
							</span>
							<button
								type="button"
								class="arm-small-btn"
								onClick={() =>
									onUpdate({
										...state,
										creation: {
											...creation,
											allocations: {
												...creation.allocations,
												postGauntletSpellLevels: 0,
											},
										},
									})
								}
							>
								Clear legacy ({pg.legacyConvertedSpellLevels} XP)
							</button>
						</div>
					)}

					{postGauntletSpells.length === 0 ? (
						<p class="arm-empty-hint">
							No post-Gauntlet spells selected yet. Select{' '}
							<strong>+ Add / design spell</strong> to add spells directly from
							your Post-Gauntlet XP budget (1 XP per spell level).
						</p>
					) : (
						<div class="arm-table-wrap">
							<table class="arm-table">
								<thead>
									<tr>
										<th>Spell</th>
										<th>Arts</th>
										<th class="arm-num-col">Level (XP)</th>
										<th class="arm-num-col">Mastery XP</th>
										<th class="arm-num-col">Mastery</th>
										<th class="arm-action-col" />
									</tr>
								</thead>
								<tbody>
									{postGauntletSpells.map((sp) => {
										const masteryStageXp =
											creation.allocations.postGauntletMastery[sp.ref] ?? 0;
										const { castingTraits } = derived;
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
												const next = !sp.potentMagic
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
											<tr key={`post-sp-${sp.index}`}>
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
												<td class="arm-num-col">
													<input
														type="number"
														min={0}
														class="arm-num-input"
														aria-label={`${sp.displayName} post-gauntlet mastery XP`}
														value={masteryStageXp}
														onInput={(e) =>
															setPostSpellMasteryXp(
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
														onClick={() => removePostSpell(sp.index)}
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
