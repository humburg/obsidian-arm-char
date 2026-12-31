import type { JSX } from 'preact';
import { getMountGaitEffects } from '../../domain/character/equipment-rules';
import { formatSigned } from '../../domain/character/rules';
import {
	COMBAT_MODIFIER_SHORT_LABELS,
	COMBAT_MODIFIER_TARGET_OPTIONS,
	FORM_SOAK_EXAMPLES,
} from '../../domain/character/soak';
import {
	MOUNT_GAITS,
	type CombatModifierEntry,
	type CombatModifierTarget,
	type DerivedCombatSummary,
	type MountGait,
} from '../../domain/character/types';

export interface FormSoakGridProps {
	combat: DerivedCombatSummary;
}

/**
 * Expandable 5x2 Magus Form Soak grid (Base Soak + ⌊Form ÷ 5⌋),
 * sorted from highest bonus/total to lowest.
 */
export function FormSoakGrid({ combat }: FormSoakGridProps): JSX.Element {
	return (
		<div id="arm-form-soak-panel" class="arm-subsection arm-form-soak-panel">
			<div class="arm-subsection-header">
				<h3 class="arm-subsection-title">Form soak</h3>
				<span class="arm-section-meta">
					Base {formatSigned(combat.soak)} + ⌊Form ÷ 5⌋ · highest to lowest
				</span>
			</div>
			<div class="arm-mr-grid">
				{combat.formSoaks.map((entry) => {
					const hasBonus = entry.bonus > 0;
					const example = FORM_SOAK_EXAMPLES[entry.form];
					const tooltip = `${entry.form} ${entry.formScore} → +${entry.bonus} Form bonus · Base ${formatSigned(combat.soak)} + ${entry.bonus} = ${formatSigned(entry.total)} · ${example}`;

					return (
						<div
							key={entry.form}
							class={`arm-stat-tile arm-mr-tile arm-soak-form-tile ${hasBonus ? 'is-bonus' : 'is-zero'}`}
							title={tooltip}
						>
							<div class="arm-mr-tile-head">
								<span class="arm-vital-label">{entry.form}</span>
								{hasBonus && (
									<span
										class="arm-tag-mini"
										title={`${entry.form} ${entry.formScore} ÷ 5 = +${entry.bonus}`}
									>
										+{entry.bonus}
									</span>
								)}
							</div>
							<span class="arm-stat-tile-value">
								{formatSigned(entry.total)}
							</span>
							<span class="arm-tiny arm-muted arm-tabular">
								{combat.soak} + {entry.bonus}
							</span>
						</div>
					);
				})}
			</div>
		</div>
	);
}

export interface CombatModifiersPanelProps {
	combat: DerivedCombatSummary;
	modifiers: readonly CombatModifierEntry[];
	isEdit: boolean;
	onToggleBerserk: (active: boolean) => void;
	onToggleMounted: (active: boolean) => void;
	onToggleMountUntrained: (untrained: boolean) => void;
	onChangeMountGait: (gait: MountGait) => void;
	onAddModifier: () => void;
	onUpdateModifier: (
		index: number,
		patch: Partial<CombatModifierEntry>,
	) => void;
	onRemoveModifier: (index: number) => void;
}

/**
 * Displays active/toggleable combat modifiers (Berserk, Mounted Combat, situational buffs,
 * permanent bonuses, and Immunity callouts) in Play mode, and provides an inline editor in Edit mode.
 */
export function CombatModifiersPanel({
	combat,
	modifiers,
	isEdit,
	onToggleBerserk,
	onToggleMounted,
	onToggleMountUntrained,
	onChangeMountGait,
	onAddModifier,
	onUpdateModifier,
	onRemoveModifier,
}: CombatModifiersPanelProps): JSX.Element | null {
	const autoVirtueMods = combat.combatModifiers.filter(
		(m) => m.source === 'virtue',
	);
	const hasAnyPlayContent =
		combat.hasBerserk ||
		combat.hasRideAbility ||
		modifiers.length > 0 ||
		combat.situationalSoakTraits.length > 0;

	if (!isEdit && !hasAnyPlayContent) {
		return null;
	}

	const rideCapBonus = Math.min(3, Math.max(0, combat.rideScore));
	const mountedTooltip = combat.lordsOfMenMountedCombat
		? 'Toggle mounted combat (Lords of Men): +min(Ride, 3) to melee Attack and all Defense on a battle-trained mount; gait penalties apply to missile attacks'
		: 'Toggle mounted combat (Definitive Edition): +min(Ride, 3) to Attack and Defense';
	const mountedDeltaText = combat.lordsOfMenMountedCombat
		? combat.mountUntrained
			? 'Untrained (+0)'
			: `+${rideCapBonus} melee Atk · +${rideCapBonus} Dfn`
		: `+${rideCapBonus} Atk · +${rideCapBonus} Dfn`;
	const gaitEffects = getMountGaitEffects(combat.mountGait);
	const gaitTooltip = `Lords of Men mount gait: ${gaitEffects.missileAttackPenalty} missile Atk · Optional +${gaitEffects.missileDefenseAdvisory} Dfn vs missiles · Extended action Ride EF ${gaitEffects.extendedActionEf}`;

	const renderMountedControls = () =>
		combat.hasRideAbility ? (
			<>
				<label
					class={`arm-soak-mod-chip arm-soak-mod-toggle ${combat.mountedActive ? 'is-active' : ''}`}
					title={mountedTooltip}
				>
					<input
						type="checkbox"
						checked={combat.mountedActive}
						onChange={(e) =>
							onToggleMounted((e.target as HTMLInputElement).checked)
						}
					/>
					<span>Mounted</span>
					<span class="arm-soak-mod-delta arm-tabular">
						{mountedDeltaText}
					</span>
				</label>

				{combat.lordsOfMenMountedCombat && combat.mountedActive && (
					<>
						<label
							class={`arm-soak-mod-chip arm-soak-mod-toggle ${combat.mountUntrained ? 'is-active' : ''}`}
							title="Lords of Men: an untrained mount grants no Ride combat bonus and panics in melee"
						>
							<input
								type="checkbox"
								checked={combat.mountUntrained}
								onChange={(e) =>
									onToggleMountUntrained(
										(e.target as HTMLInputElement).checked,
									)
								}
							/>
							<span>Untrained mount</span>
						</label>

						<label class="arm-soak-mod-chip" title={gaitTooltip}>
							<span class="arm-tiny arm-muted">Gait</span>
							<select
								class="arm-soak-mod-select"
								aria-label="Mount gait"
								value={combat.mountGait}
								onChange={(e) =>
									onChangeMountGait(
										(e.target as HTMLSelectElement).value as MountGait,
									)
								}
							>
								{MOUNT_GAITS.map((gait) => {
									const info = getMountGaitEffects(gait);
									return (
										<option key={gait} value={gait}>
											{info.missileAttackPenalty === 0
												? info.label
												: `${info.label} (−${Math.abs(info.missileAttackPenalty)} missile Atk)`}
										</option>
									);
								})}
							</select>
						</label>
					</>
				)}
			</>
		) : null;

	if (!isEdit) {
		return (
			<div class="arm-soak-modifiers-strip">
				{renderMountedControls()}

				{combat.hasBerserk && (
					<label
						class={`arm-soak-mod-chip arm-soak-mod-toggle ${combat.berserkActive ? 'is-active is-berserk' : ''}`}
						title="Toggle Berserk state: +2 Attack, −2 Defense, +2 Soak"
					>
						<input
							type="checkbox"
							checked={combat.berserkActive}
							onChange={(e) =>
								onToggleBerserk((e.target as HTMLInputElement).checked)
							}
						/>
						<span>Berserk</span>
						<span class="arm-soak-mod-delta arm-tabular">
							+2 Atk · −2 Dfn · +2 Soak
						</span>
					</label>
				)}

				{modifiers.map((mod, index) => {
					const label = mod.label.trim() || 'Custom modifier';
					const statLabel = COMBAT_MODIFIER_SHORT_LABELS[mod.target];
					const deltaText = `${formatSigned(mod.bonus)} ${statLabel}`;

					if (!mod.permanent) {
						return (
							<label
								key={`combat-mod-${index}`}
								class={`arm-soak-mod-chip arm-soak-mod-toggle ${mod.active ? 'is-active' : ''}`}
								title={
									mod.notes
										? `Situational ${statLabel} modifier · ${mod.notes}`
										: `Toggle situational ${statLabel} modifier`
								}
							>
								<input
									type="checkbox"
									checked={Boolean(mod.active)}
									onChange={(e) =>
										onUpdateModifier(index, {
											active: (e.target as HTMLInputElement).checked,
										})
									}
								/>
								<span>{label}</span>
								<span class="arm-soak-mod-delta arm-tabular">{deltaText}</span>
							</label>
						);
					}

					return (
						<span
							key={`combat-mod-${index}`}
							class="arm-soak-mod-chip is-permanent"
							title={
								mod.notes
									? `Permanent ${statLabel} modifier · ${mod.notes}`
									: `Permanent ${statLabel} modifier`
							}
						>
							<span>{label}</span>
							<span class="arm-soak-mod-delta arm-tabular">{deltaText}</span>
						</span>
					);
				})}

				{combat.situationalSoakTraits.map((trait, index) => (
					<span
						key={`soak-trait-${index}`}
						class="arm-pill"
						title={trait.detail}
					>
						{trait.label}
					</span>
				))}
			</div>
		);
	}

	const hasAutoTraits =
		autoVirtueMods.length > 0 ||
		combat.hasBerserk ||
		combat.hasRideAbility ||
		combat.situationalSoakTraits.length > 0;

	return (
		<div class="arm-subsection">
			<div class="arm-subsection-header">
				<h3 class="arm-subsection-title">Combat modifiers</h3>
				<button
					type="button"
					class="arm-small-btn"
					onClick={onAddModifier}
				>
					+ Add modifier
				</button>
			</div>

			{hasAutoTraits && (
				<div class="arm-soak-auto-row">
					{autoVirtueMods.map((mod, idx) => (
						<span
							key={`auto-virtue-${idx}`}
							class="arm-pill arm-pill-minor"
							title="Automatically added from Virtue"
						>
							{mod.label} {formatSigned(mod.bonus)}{' '}
							{COMBAT_MODIFIER_SHORT_LABELS[mod.target]} (auto)
						</span>
					))}
					{renderMountedControls()}
					{combat.hasBerserk && (
						<span
							class="arm-pill"
							title="Toggleable in Play mode (+2 Attack, −2 Defense, +2 Soak)"
						>
							Berserk (+2 Atk · −2 Dfn · +2 Soak, toggle in Play)
						</span>
					)}
					{combat.situationalSoakTraits.map((trait, idx) => (
						<span
							key={`auto-trait-${idx}`}
							class="arm-pill"
							title={trait.detail}
						>
							{trait.label}
						</span>
					))}
				</div>
			)}

			{modifiers.length === 0 ? (
				<p class="arm-empty-hint">
					Add permanent bonuses (e.g. mystical hide, enchantments) or
					situational modifiers (e.g. spells, tactics) for Soak, Init, Attack,
					Defense, or Damage.
				</p>
			) : (
				<div class="arm-table-wrap">
					<table class="arm-table">
						<thead>
							<tr>
								<th>Modifier</th>
								<th>Stat</th>
								<th class="arm-num-col">Bonus</th>
								<th>Type</th>
								<th>Notes</th>
								<th class="arm-action-col" />
							</tr>
						</thead>
						<tbody>
							{modifiers.map((mod, index) => (
								<tr key={`edit-combat-mod-${index}`}>
									<td>
										<input
											type="text"
											class="arm-table-input"
											aria-label="Combat modifier label"
											value={mod.label}
											placeholder="e.g. Doublet of Impenetrable Silk"
											onInput={(e) =>
												onUpdateModifier(index, {
													label: (e.target as HTMLInputElement).value,
												})
											}
										/>
									</td>
									<td>
										<select
											class="arm-compact-select"
											aria-label="Combat modifier stat"
											value={mod.target}
											onChange={(e) =>
												onUpdateModifier(index, {
													target: (e.target as HTMLSelectElement)
														.value as CombatModifierTarget,
												})
											}
										>
											{COMBAT_MODIFIER_TARGET_OPTIONS.map((opt) => (
												<option key={opt.value} value={opt.value}>
													{opt.label}
												</option>
											))}
										</select>
									</td>
									<td class="arm-num-col">
										<input
											type="number"
											class="arm-num-input"
											aria-label="Combat modifier bonus"
											value={mod.bonus}
											onInput={(e) =>
												onUpdateModifier(index, {
													bonus:
														Math.trunc(
															Number((e.target as HTMLInputElement).value),
														) || 0,
												})
											}
										/>
									</td>
									<td>
										<select
											class="arm-compact-select"
											aria-label="Combat modifier type"
											value={mod.permanent ? 'permanent' : 'situational'}
											onChange={(e) => {
												const isPerm =
													(e.target as HTMLSelectElement).value ===
													'permanent';
												onUpdateModifier(index, {
													permanent: isPerm,
													...(isPerm
														? { active: undefined }
														: { active: false }),
												});
											}}
										>
											<option value="permanent">Permanent</option>
											<option value="situational">Situational</option>
										</select>
									</td>
									<td>
										<input
											type="text"
											class="arm-table-input"
											aria-label="Combat modifier notes"
											value={mod.notes ?? ''}
											placeholder="Optional notes"
											onInput={(e) =>
												onUpdateModifier(index, {
													notes:
														(e.target as HTMLInputElement).value || undefined,
												})
											}
										/>
									</td>
									<td class="arm-action-col">
										<button
											type="button"
											class="arm-icon-btn arm-remove-btn"
											aria-label={`Remove ${mod.label || 'combat modifier'}`}
											onClick={() => onRemoveModifier(index)}
										>
											×
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</div>
	);
}
