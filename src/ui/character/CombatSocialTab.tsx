import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { formatLoad } from '../../domain/character/equipment-rules';
import { FATIGUE_LEVELS, formatSigned } from '../../domain/character/rules';
import {
	formatSoakSubtext,
	formatSoakTooltip,
} from '../../domain/character/soak';
import type {
	BruiseCounts,
	CharacterData,
	CombatModifierEntry,
	DerivedCharacterSummary,
	MountGait,
	PersonalityTraitEntry,
	ReputationEntry,
	WoundCounts,
} from '../../domain/character/types';
import type { SheetMode } from '../../settings/types';
import { ArmorSection } from './ArmorSection';
import { CombatModifiersPanel, FormSoakGrid } from './SoakDetailsPanel';
import { WeaponsSection } from './WeaponsSection';

export interface CombatSocialTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
}

interface WoundRowConfig {
	key: keyof WoundCounts;
	label: string;
	boxes: number;
	penaltyLabel: string;
	rangeKey: 'light' | 'medium' | 'heavy' | 'incapacitated';
}

interface BruiseRowConfig {
	key: keyof BruiseCounts;
	label: string;
	boxes: number;
	penaltyLabel: string;
	rangeKey: 'light' | 'medium' | 'heavy' | 'incapacitated' | 'dead';
	recoveryHint: string;
}

const WOUND_ROWS: readonly WoundRowConfig[] = [
	{
		key: 'light',
		label: 'Light wounds',
		boxes: 5,
		penaltyLabel: '−1',
		rangeKey: 'light',
	},
	{
		key: 'medium',
		label: 'Medium wounds',
		boxes: 5,
		penaltyLabel: '−3',
		rangeKey: 'medium',
	},
	{
		key: 'heavy',
		label: 'Heavy wounds',
		boxes: 5,
		penaltyLabel: '−5',
		rangeKey: 'heavy',
	},
	{
		key: 'incapacitated',
		label: 'Incapacitated',
		boxes: 1,
		penaltyLabel: '—',
		rangeKey: 'incapacitated',
	},
];

const BRUISE_ROWS: readonly BruiseRowConfig[] = [
	{
		key: 'light',
		label: 'Light bruises',
		boxes: 5,
		penaltyLabel: '−1',
		rangeKey: 'light',
		recoveryHint: '15 min · EF 10 · No residual wound',
	},
	{
		key: 'medium',
		label: 'Medium bruises',
		boxes: 5,
		penaltyLabel: '−3',
		rangeKey: 'medium',
		recoveryHint: '1 hr · EF 12 · No residual wound',
	},
	{
		key: 'heavy',
		label: 'Heavy bruises',
		boxes: 5,
		penaltyLabel: '−5',
		rangeKey: 'heavy',
		recoveryHint: '2 hr · EF 15 · Residual Light Wound',
	},
	{
		key: 'incapacitated',
		label: 'Incapacitated',
		boxes: 1,
		penaltyLabel: 'Unc.',
		rangeKey: 'incapacitated',
		recoveryHint: '2 hr · EF 15 · Residual Medium Wound',
	},
	{
		key: 'fatal',
		label: 'Fatal bruise',
		boxes: 1,
		penaltyLabel: 'Unc.',
		rangeKey: 'dead',
		recoveryHint: '2 hr · EF 15 · Residual Incapacitating Wound',
	},
];

const EMPTY_BRUISES: BruiseCounts = {
	light: 0,
	medium: 0,
	heavy: 0,
	incapacitated: 0,
	fatal: 0,
};

/**
 * Tab 2 (mirrors Page 2 of the official sheet):
 * Wounds (plus optional Lords of Men Bruises), Fatigue Levels, Combat Summary,
 * mirrored Weapons & Armor, Personality Traits, and Reputations.
 */
export function CombatSocialTab({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: CombatSocialTabProps): JSX.Element {
	const [formSoakExpanded, setFormSoakExpanded] = useState(false);
	const isEdit = mode === 'edit';
	const isMagus = state.characterType === 'Magus';

	const toggleWoundBox = (key: keyof WoundCounts, boxIndex: number) => {
		const current = state.status.wounds[key];
		const targetCount = boxIndex + 1;
		const nextCount = current === targetCount ? boxIndex : targetCount;
		onChange({
			...state,
			status: {
				...state.status,
				wounds: {
					...state.status.wounds,
					[key]: nextCount,
				},
			},
		});
	};

	const toggleBruiseBox = (key: keyof BruiseCounts, boxIndex: number) => {
		const currentBruises = state.status.bruises ?? EMPTY_BRUISES;
		const current = currentBruises[key];
		const targetCount = boxIndex + 1;
		const nextCount = current === targetCount ? boxIndex : targetCount;
		const updated: BruiseCounts = {
			...currentBruises,
			[key]: nextCount,
		};
		const total =
			updated.light +
			updated.medium +
			updated.heavy +
			updated.incapacitated +
			updated.fatal;
		onChange({
			...state,
			status: {
				...state.status,
				bruises: total > 0 ? updated : undefined,
			},
		});
	};

	const setFatigueLevel = (level: number) => {
		const clamped = Math.max(0, Math.min(5, level));
		onChange({
			...state,
			status: {
				...state.status,
				fatigueLevel: clamped,
			},
		});
	};

	const adjustLongTermFatigue = (delta: number) => {
		const nextLongTerm = Math.max(
			0,
			Math.min(5, state.status.longTermFatigue + delta),
		);
		onChange({
			...state,
			status: {
				...state.status,
				longTermFatigue: nextLongTerm,
				fatigueLevel: Math.max(state.status.fatigueLevel, nextLongTerm),
			},
		});
	};

	const updateEquipment = (patch: Partial<CharacterData['equipment']>) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				...patch,
			},
		});
	};

	const toggleBerserk = (active: boolean) => {
		onChange({
			...state,
			status: {
				...state.status,
				berserk: active ? true : undefined,
			},
		});
	};

	const toggleMounted = (active: boolean) => {
		onChange({
			...state,
			status: {
				...state.status,
				mounted: active ? true : undefined,
			},
		});
	};

	const toggleMountUntrained = (untrained: boolean) => {
		onChange({
			...state,
			status: {
				...state.status,
				mountUntrained: untrained ? true : undefined,
			},
		});
	};

	const setMountGait = (gait: MountGait) => {
		onChange({
			...state,
			status: {
				...state.status,
				mountGait: gait === 'stationary' ? undefined : gait,
			},
		});
	};

	const addCombatModifier = () => {
		updateEquipment({
			combatStatModifiers: [
				...state.equipment.combatStatModifiers,
				{ label: '', target: 'soak', bonus: 1, permanent: true },
			],
		});
	};

	const updateCombatModifier = (
		index: number,
		patch: Partial<CombatModifierEntry>,
	) => {
		updateEquipment({
			combatStatModifiers: state.equipment.combatStatModifiers.map(
				(item, idx) => (idx === index ? { ...item, ...patch } : item),
			),
		});
	};

	const removeCombatModifier = (index: number) => {
		updateEquipment({
			combatStatModifiers: state.equipment.combatStatModifiers.filter(
				(_, idx) => idx !== index,
			),
		});
	};

	const updateTrait = (index: number, patch: Partial<PersonalityTraitEntry>) => {
		onChange({
			...state,
			personalityTraits: state.personalityTraits.map((item, idx) =>
				idx === index ? { ...item, ...patch } : item,
			),
		});
	};

	const addTrait = () => {
		onChange({
			...state,
			personalityTraits: [
				...state.personalityTraits,
				{ name: '', score: 1 },
			],
		});
	};

	const removeTrait = (index: number) => {
		onChange({
			...state,
			personalityTraits: state.personalityTraits.filter(
				(_, idx) => idx !== index,
			),
		});
	};

	const updateReputation = (index: number, patch: Partial<ReputationEntry>) => {
		onChange({
			...state,
			reputations: state.reputations.map((item, idx) =>
				idx === index ? { ...item, ...patch } : item,
			),
		});
	};

	const addReputation = () => {
		onChange({
			...state,
			reputations: [
				...state.reputations,
				{ name: '', type: 'Local', score: 1 },
			],
		});
	};

	const removeReputation = (index: number) => {
		onChange({
			...state,
			reputations: state.reputations.filter((_, idx) => idx !== index),
		});
	};

	const showCombatModifiers =
		isEdit || Boolean(state.equipment.combatModifiers?.trim());
	const staScore = derived.characteristics.sta.effectiveScore;
	const soakSubtext = formatSoakSubtext(staScore, derived.combat);
	const soakTooltip = formatSoakTooltip(
		staScore,
		derived.combat,
		isMagus ? 'Select to toggle Form soak' : undefined,
	);
	const currentBruises = state.status.bruises ?? EMPTY_BRUISES;

	return (
		<div class="arm-tab-stack">
			<div class="arm-two-col">
				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">
							{derived.bruises.enabled ? 'Wounds & bruises' : 'Wounds'}
						</h2>
						<span class="arm-section-meta">
							Wounds {derived.wounds.penalty}
							{derived.bruises.enabled
								? ` · Bruises ${derived.bruises.penalty}`
								: ''}{' '}
							· Dead {derived.wounds.ranges.dead}
						</span>
					</div>
					<table class="arm-table arm-wounds-table">
						<thead>
							<tr>
								<th>Severity</th>
								<th class="arm-num-col">Range</th>
								<th>Boxes</th>
								<th class="arm-num-col">Penalty</th>
							</tr>
						</thead>
						<tbody>
							{WOUND_ROWS.map((row) => {
								const count = state.status.wounds[row.key];
								return (
									<tr key={row.key}>
										<td>{row.label}</td>
										<td class="arm-num-col arm-muted">
											{derived.wounds.ranges[row.rangeKey]}
										</td>
										<td>
											<div class="arm-box-row">
												{Array.from({ length: row.boxes }, (_, idx) => {
													const checked = idx < count;
													return (
														<button
															key={idx}
															type="button"
															class={`arm-wound-box ${checked ? 'is-checked' : ''}`}
															aria-pressed={checked}
															aria-label={`${row.label} ${idx + 1}`}
															onClick={() => toggleWoundBox(row.key, idx)}
														>
															{checked ? '×' : ''}
														</button>
													);
												})}
											</div>
										</td>
										<td class="arm-num-col arm-tabular">{row.penaltyLabel}</td>
									</tr>
								);
							})}
						</tbody>
					</table>

					{derived.bruises.enabled && (
						<div class="arm-subsection arm-bruises-section">
							<div class="arm-subsection-header">
								<h3 class="arm-subsection-title">Bruises (non-lethal)</h3>
								<span class="arm-tiny arm-muted">Lords of Men</span>
							</div>
							<table class="arm-table arm-wounds-table">
								<tbody>
									{BRUISE_ROWS.map((row) => {
										const count = currentBruises[row.key];
										return (
											<tr key={`bruise-${row.key}`} title={row.recoveryHint}>
												<td>{row.label}</td>
												<td class="arm-num-col arm-muted">
													{derived.bruises.ranges[row.rangeKey]}
												</td>
												<td>
													<div class="arm-box-row">
														{Array.from({ length: row.boxes }, (_, idx) => {
															const checked = idx < count;
															return (
																<button
																	key={idx}
																	type="button"
																	class={`arm-wound-box arm-bruise-box ${checked ? 'is-checked' : ''}`}
																	aria-pressed={checked}
																	aria-label={`${row.label} ${idx + 1}`}
																	onClick={() => toggleBruiseBox(row.key, idx)}
																>
																	{checked ? '×' : ''}
																</button>
															);
														})}
													</div>
												</td>
												<td class="arm-num-col arm-tabular">
													{row.penaltyLabel}
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)}
				</section>

				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Fatigue levels</h2>
						<div class="arm-longterm-control">
							<span class="arm-label">Long-term</span>
							<button
								type="button"
								class="arm-icon-btn"
								aria-label="Decrease long-term fatigue"
								disabled={state.status.longTermFatigue <= 0}
								onClick={() => adjustLongTermFatigue(-1)}
							>
								−
							</button>
							<span class="arm-tabular">{derived.fatigue.longTermLevel}</span>
							<button
								type="button"
								class="arm-icon-btn"
								aria-label="Increase long-term fatigue"
								disabled={state.status.longTermFatigue >= 5}
								onClick={() => adjustLongTermFatigue(1)}
							>
								+
							</button>
						</div>
					</div>
					<div class="arm-fatigue-list">
						{FATIGUE_LEVELS.map((lvl) => {
							const isCurrent = derived.fatigue.effectiveLevel === lvl.level;
							const isLongTerm =
								lvl.level > 0 && lvl.level <= derived.fatigue.longTermLevel;
							const isPassed =
								lvl.level > 0 && lvl.level <= derived.fatigue.effectiveLevel;
							return (
								<button
									key={lvl.level}
									type="button"
									class={[
										'arm-fatigue-row',
										isCurrent ? 'is-current' : '',
										isLongTerm ? 'is-longterm' : '',
										isPassed ? 'is-passed' : '',
									]
										.filter(Boolean)
										.join(' ')}
									onClick={() => setFatigueLevel(lvl.level)}
								>
									<span class="arm-fatigue-check">
										{isCurrent ? '●' : isPassed ? '▪' : ''}
									</span>
									<span class="arm-fatigue-penalty arm-tabular">
										{lvl.penalty === null
											? '—'
											: lvl.level === 0
												? ''
												: String(lvl.penalty)}
									</span>
									<span class="arm-fatigue-recovery arm-muted">
										{lvl.recovery}
									</span>
									<span class="arm-fatigue-label">{lvl.label}</span>
									{isLongTerm && (
										<span class="arm-tag-mini" title="Long-term fatigue">
											LT
										</span>
									)}
								</button>
							);
						})}
					</div>
				</section>
			</div>

			<section class="arm-card">
				<div class="arm-section-header">
					<h2 class="arm-section-title">Combat summary</h2>
					{derived.combat.helmetPerceptionPenalty < 0 && (
						<span
							class="arm-pill arm-pill-warn"
							title="Advisory only: equipped helmet Perception penalty is not subtracted from Perception or spellcasting totals."
						>
							Helmet Per {derived.combat.helmetPerceptionPenalty}
						</span>
					)}
				</div>
				<div class="arm-combat-stats">
					{isMagus ? (
						<button
							type="button"
							class={`arm-stat-tile arm-soak-tile ${formSoakExpanded ? 'is-expanded' : ''}`}
							aria-expanded={formSoakExpanded}
							aria-controls="arm-form-soak-panel"
							title={soakTooltip}
							onClick={() => setFormSoakExpanded((prev) => !prev)}
						>
							<span class="arm-vital-label">Soak</span>
							<span class="arm-stat-tile-value arm-soak-value">
								<span>{formatSigned(derived.combat.soak)}</span>
								<span class="arm-soak-form-term">
									+ Form{' '}
									<span class="arm-soak-chevron" aria-hidden="true">
										{formSoakExpanded ? '▾' : '▸'}
									</span>
								</span>
							</span>
							<span class="arm-tiny arm-muted">{soakSubtext}</span>
						</button>
					) : (
						<div class="arm-stat-tile" title={soakTooltip}>
							<span class="arm-vital-label">Soak</span>
							<span class="arm-stat-tile-value">
								{formatSigned(derived.combat.soak)}
							</span>
							<span class="arm-tiny arm-muted">{soakSubtext}</span>
						</div>
					)}
					<div
						class="arm-stat-tile"
						title="Total Load minus equipped armor, weapons, and combat-dropped gear; used for Combat Burden and Encumbrance on Attack and Defense rolls"
					>
						<span class="arm-vital-label">Combat load</span>
						<span class="arm-stat-tile-value">
							{formatLoad(derived.combat.combatLoad)}
						</span>
						<span class="arm-tiny arm-muted">
							Total − armor, weap &amp; dropped
						</span>
					</div>
					<div
						class="arm-stat-tile"
						title="Combined load of equipped armor, weapons, carried gear, and miscellaneous load; used for Initiative, Spell Casting, and general rolls"
					>
						<span class="arm-vital-label">Total load</span>
						<span class="arm-stat-tile-value">
							{formatLoad(derived.combat.totalLoad)}
						</span>
						<span class="arm-tiny arm-muted">
							Armor {derived.combat.armorLoad} + Weap{' '}
							{formatLoad(derived.combat.weaponLoad)} + Gear{' '}
							{formatLoad(derived.combat.gearLoad)} + Misc{' '}
							{formatLoad(derived.combat.miscLoad)}
						</span>
					</div>
					<div
						class="arm-stat-tile"
						title={`Total Burden ${derived.combat.burden} (from Total Load) · Combat Burden ${derived.combat.combatBurden} (from Combat Load)`}
					>
						<span class="arm-vital-label">Burden</span>
						<span class="arm-stat-tile-value">{derived.combat.burden}</span>
						<span class="arm-tiny arm-muted">
							Combat {derived.combat.combatBurden}
						</span>
					</div>
					<div
						class="arm-stat-tile"
						title="Total Encumbrance applies to Initiative, Spell Casting, and general rolls; Combat Encumbrance applies to Attack and Defense rolls"
					>
						<span class="arm-vital-label">Encumbrance</span>
						<span class="arm-stat-tile-value">
							{derived.combat.encumbrance > 0
								? `-${derived.combat.encumbrance}`
								: '0'}
						</span>
						<span class="arm-tiny arm-muted">
							Combat{' '}
							{derived.combat.combatEncumbrance > 0
								? `-${derived.combat.combatEncumbrance}`
								: '0'}
						</span>
					</div>
				</div>

				{isMagus && formSoakExpanded && (
					<FormSoakGrid combat={derived.combat} />
				)}

				<CombatModifiersPanel
					combat={derived.combat}
					modifiers={state.equipment.combatStatModifiers}
					isEdit={isEdit}
					onToggleBerserk={toggleBerserk}
					onToggleMounted={toggleMounted}
					onToggleMountUntrained={toggleMountUntrained}
					onChangeMountGait={setMountGait}
					onAddModifier={addCombatModifier}
					onUpdateModifier={updateCombatModifier}
					onRemoveModifier={removeCombatModifier}
				/>

				{showCombatModifiers && (
					<div class="arm-note-block">
						<span class="arm-label">Combat notes</span>
						{isEdit ? (
							<input
								type="text"
								class="arm-full-input"
								value={state.equipment.combatModifiers ?? ''}
								placeholder="Optional situational combat modifiers"
								onInput={(e) =>
									updateEquipment({
										combatModifiers:
											(e.target as HTMLInputElement).value || undefined,
									})
								}
							/>
						) : (
							<p class="arm-note-text">{state.equipment.combatModifiers}</p>
						)}
					</div>
				)}
			</section>

			<WeaponsSection
				state={state}
				derived={derived}
				mode={mode}
				sourcePath={sourcePath}
				onChange={onChange}
			/>

			<ArmorSection
				state={state}
				derived={derived}
				mode={mode}
				sourcePath={sourcePath}
				onChange={onChange}
			/>

			<div class="arm-two-col">
				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Personality traits</h2>
						{isEdit && (
							<button type="button" class="arm-small-btn" onClick={addTrait}>
								+ Add trait
							</button>
						)}
					</div>
					{state.personalityTraits.length === 0 ? (
						<p class="arm-empty-hint">No personality traits recorded.</p>
					) : (
						<table class="arm-table">
							<thead>
								<tr>
									<th>Trait</th>
									<th class="arm-num-col">Score</th>
									{isEdit && <th class="arm-action-col" />}
								</tr>
							</thead>
							<tbody>
								{state.personalityTraits.map((trait, index) => (
									<tr key={`trait-${index}`}>
										<td>
											{isEdit ? (
												<input
													type="text"
													class="arm-table-input"
													aria-label="Personality trait name"
													value={trait.name}
													placeholder="e.g. Brave, Curious"
													onInput={(e) =>
														updateTrait(index, {
															name: (e.target as HTMLInputElement).value,
														})
													}
												/>
											) : (
												<span>{trait.name}</span>
											)}
										</td>
										<td class="arm-num-col">
											{isEdit ? (
												<input
													type="number"
													class="arm-num-input"
													aria-label="Personality trait score"
													value={trait.score}
													onInput={(e) =>
														updateTrait(index, {
															score:
																Number((e.target as HTMLInputElement).value) ||
																0,
														})
													}
												/>
											) : (
												<span class="arm-score-cell">
													{formatSigned(trait.score)}
												</span>
											)}
										</td>
										{isEdit && (
											<td class="arm-action-col">
												<button
													type="button"
													class="arm-icon-btn arm-remove-btn"
													aria-label="Remove trait"
													onClick={() => removeTrait(index)}
												>
													×
												</button>
											</td>
										)}
									</tr>
								))}
							</tbody>
						</table>
					)}
				</section>

				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Reputations</h2>
						{isEdit && (
							<button
								type="button"
								class="arm-small-btn"
								onClick={addReputation}
							>
								+ Add reputation
							</button>
						)}
					</div>
					{state.reputations.length === 0 ? (
						<p class="arm-empty-hint">No reputations recorded.</p>
					) : (
						<table class="arm-table">
							<thead>
								<tr>
									<th>Reputation</th>
									<th>Type</th>
									<th class="arm-num-col">Score</th>
									{isEdit && <th class="arm-action-col" />}
								</tr>
							</thead>
							<tbody>
								{state.reputations.map((rep, index) => (
									<tr key={`rep-${index}`}>
										<td>
											{isEdit ? (
												<input
													type="text"
													class="arm-table-input"
													aria-label="Reputation name"
													value={rep.name}
													placeholder="Reputation"
													onInput={(e) =>
														updateReputation(index, {
															name: (e.target as HTMLInputElement).value,
														})
													}
												/>
											) : (
												<span>{rep.name}</span>
											)}
										</td>
										<td>
											{isEdit ? (
												<input
													type="text"
													class="arm-table-input"
													aria-label="Reputation type"
													value={rep.type}
													placeholder="Local / Hermetic"
													onInput={(e) =>
														updateReputation(index, {
															type: (e.target as HTMLInputElement).value,
														})
													}
												/>
											) : (
												<span class="arm-muted">({rep.type})</span>
											)}
										</td>
										<td class="arm-num-col">
											{isEdit ? (
												<input
													type="number"
													class="arm-num-input"
													aria-label="Reputation score"
													value={rep.score}
													onInput={(e) =>
														updateReputation(index, {
															score:
																Number((e.target as HTMLInputElement).value) ||
																0,
														})
													}
												/>
											) : (
												<span class="arm-score-cell">
													{formatSigned(rep.score)}
												</span>
											)}
										</td>
										{isEdit && (
											<td class="arm-action-col">
												<button
													type="button"
													class="arm-icon-btn arm-remove-btn"
													aria-label="Remove reputation"
													onClick={() => removeReputation(index)}
												>
													×
												</button>
											</td>
										)}
									</tr>
								))}
							</tbody>
						</table>
					)}
				</section>
			</div>
		</div>
	);
}
