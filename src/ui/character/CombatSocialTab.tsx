import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { FATIGUE_LEVELS, formatSigned } from '../../domain/character/rules';
import {
	formatSoakSubtext,
	formatSoakTooltip,
} from '../../domain/character/soak';
import type {
	ArmorItemEntry,
	CharacterData,
	CombatModifierEntry,
	DerivedCharacterSummary,
	PersonalityTraitEntry,
	ReputationEntry,
	WeaponItemEntry,
	WoundCounts,
} from '../../domain/character/types';
import type { SheetMode } from '../../settings/types';
import { ReferencePickerModal } from '../components/ReferencePickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { CombatModifiersPanel, FormSoakGrid } from './SoakDetailsPanel';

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

/**
 * Tab 2 (mirrors Page 2 of the official sheet):
 * Wounds, Fatigue Levels, Combat Summary, Weapons, Armor & Equipment, Personality Traits, Reputations.
 */
export function CombatSocialTab({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: CombatSocialTabProps): JSX.Element {
	const { app, referenceIndex } = usePluginContext();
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

	const updateArmor = (index: number, patch: Partial<ArmorItemEntry>) => {
		updateEquipment({
			armor: state.equipment.armor.map((item, idx) =>
				idx === index ? { ...item, ...patch } : item,
			),
		});
	};

	const removeArmor = (index: number) => {
		updateEquipment({
			armor: state.equipment.armor.filter((_, idx) => idx !== index),
		});
	};

	const openAddArmor = () => {
		new ReferencePickerModal(app, referenceIndex, 'armor', (item) => {
			updateEquipment({
				armor: [
					...state.equipment.armor,
					{ ref: item.ref, coverage: 'partial', equipped: true },
				],
			});
		}).open();
	};

	const updateWeapon = (index: number, patch: Partial<WeaponItemEntry>) => {
		updateEquipment({
			weapons: state.equipment.weapons.map((item, idx) =>
				idx === index ? { ...item, ...patch } : item,
			),
		});
	};

	const removeWeapon = (index: number) => {
		updateEquipment({
			weapons: state.equipment.weapons.filter((_, idx) => idx !== index),
		});
	};

	const openAddWeapon = () => {
		new ReferencePickerModal(app, referenceIndex, 'weapon', (item) => {
			updateEquipment({
				weapons: [
					...state.equipment.weapons,
					{ ref: item.ref, equipped: true },
				],
			});
		}).open();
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
	const showMiscGear = isEdit || Boolean(state.equipment.miscGear?.trim());
	const staScore = derived.characteristics.sta.effectiveScore;
	const soakSubtext = formatSoakSubtext(staScore, derived.combat);
	const soakTooltip = formatSoakTooltip(
		staScore,
		derived.combat,
		isMagus ? 'Select to toggle Form soak' : undefined,
	);
	const activeWeaponModParts: string[] = [];
	if (derived.combat.initModifier !== 0) {
		activeWeaponModParts.push(`${formatSigned(derived.combat.initModifier)} Init`);
	}
	if (derived.combat.attackModifier !== 0) {
		activeWeaponModParts.push(`${formatSigned(derived.combat.attackModifier)} Atk`);
	}
	if (derived.combat.defenseModifier !== 0) {
		activeWeaponModParts.push(`${formatSigned(derived.combat.defenseModifier)} Dfn`);
	}
	if (derived.combat.damageModifier !== 0) {
		activeWeaponModParts.push(`${formatSigned(derived.combat.damageModifier)} Dam`);
	}

	return (
		<div class="arm-tab-stack">
			<div class="arm-two-col">
				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Wounds</h2>
						<span class="arm-section-meta">
							Penalty {derived.wounds.penalty} · Dead {derived.wounds.ranges.dead}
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
				<h2 class="arm-section-title">Combat summary</h2>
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
						title="Total Load minus equipped armor and weapons; used for Combat Burden and Encumbrance on Attack and Defense rolls"
					>
						<span class="arm-vital-label">Combat load</span>
						<span class="arm-stat-tile-value">
							{derived.combat.combatLoad}
						</span>
						<span class="arm-tiny arm-muted">Total − armor &amp; weapons</span>
					</div>
					<div
						class="arm-stat-tile"
						title="Combined load of equipped armor, weapons, and miscellaneous gear; used for Initiative, Spell Casting, and general rolls"
					>
						<span class="arm-vital-label">Total load</span>
						<span class="arm-stat-tile-value">
							{derived.combat.totalLoad}
						</span>
						<span class="arm-tiny arm-muted">
							Armor {derived.combat.armorLoad} + Weap {derived.combat.weaponLoad}{' '}
							+ Misc {derived.combat.miscLoad}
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

			<section class="arm-card">
				<div class="arm-section-header">
					<div class="arm-section-title-group">
						<h2 class="arm-section-title">Weapons</h2>
						{derived.combat.berserkActive && (
							<span
								class="arm-status-pill arm-status-warn"
								title="Berserk active: +2 Attack, −2 Defense"
							>
								Berserk (+2 Atk · −2 Dfn)
							</span>
						)}
						{activeWeaponModParts.length > 0 && (
							<span
								class="arm-pill arm-pill-minor"
								title="Active combat modifiers applied to weapons"
							>
								Mods ({activeWeaponModParts.join(' · ')})
							</span>
						)}
					</div>
					{isEdit && (
						<button
							type="button"
							class="arm-small-btn"
							onClick={openAddWeapon}
						>
							+ Add weapon
						</button>
					)}
				</div>
				{derived.weapons.length === 0 ? (
					<p class="arm-empty-hint">
						No weapons added yet
						{isEdit ? '.' : '—switch to edit mode to add.'}
					</p>
				) : (
					<div class="arm-table-wrap">
						<table class="arm-table arm-weapons-table">
							<thead>
								<tr>
									<th class="arm-check-col" title="Equipped">
										Eq
									</th>
									<th
										class="arm-check-col"
										title="Apply ability speciality (+1 to Atk and Dfn)"
									>
										Spec
									</th>
									<th>Weapon</th>
									<th class="arm-num-col">Init</th>
									<th class="arm-num-col">Atk</th>
									<th class="arm-num-col">Dfn</th>
									<th class="arm-num-col">Dam</th>
									<th class="arm-num-col">Load</th>
									<th class="arm-num-col">Range</th>
									{isEdit && <th class="arm-action-col" />}
								</tr>
							</thead>
							<tbody>
								{derived.weapons.map((w) => {
									const canApplySpecialty = w.baseAbilityScore > 0;
									const specTooltip = !w.abilityName
										? 'Weapon has no associated ability'
										: !canApplySpecialty
											? `Requires ${w.abilityName} score 1+ to apply a speciality`
											: w.abilitySpecialty
												? `Apply ${w.abilityName} speciality (${w.abilitySpecialty}) (+1 Atk and Dfn)`
												: `Apply ${w.abilityName} speciality (+1 Atk and Dfn — no speciality set on ability)`;
									const abilityTooltip =
										w.specialtyBonus > 0
											? `${w.abilityName} ${w.baseAbilityScore} + 1 speciality${w.abilitySpecialty ? ` (${w.abilitySpecialty})` : ''}`
											: undefined;
									const strScore = derived.characteristics.str.effectiveScore;
									const dexScore = derived.characteristics.dex.effectiveScore;
									const qikScore = derived.characteristics.qik.effectiveScore;
									const totalEnc = derived.combat.encumbrance;
									const combatEnc = derived.combat.combatEncumbrance;
									const berserkAtk = derived.combat.berserkAttackBonus;
									const berserkDfn = derived.combat.berserkDefensePenalty;
									const initMod = derived.combat.initModifier;
									const atkMod = derived.combat.attackModifier;
									const dfnMod = derived.combat.defenseModifier;
									const damMod = derived.combat.damageModifier;
									const formatModTerm = (val: number) =>
										val > 0 ? ` + Mod ${val}` : val < 0 ? ` − Mod ${Math.abs(val)}` : '';
									const abilityPart = w.abilityName
										? `${w.abilityName} ${w.baseAbilityScore}${w.specialtyBonus > 0 ? ' + Speciality 1' : ''}`
										: `Ability ${w.abilityScore}`;
									const initTooltip =
										w.init !== null
											? `Qik ${formatSigned(qikScore)} + Weapon ${formatSigned(w.init - qikScore + totalEnc - initMod)}${totalEnc > 0 ? ` − Enc ${totalEnc}` : ''}${formatModTerm(initMod)}`
											: undefined;
									const atkTooltip =
										w.atk !== null
											? `Dex ${formatSigned(dexScore)} + ${abilityPart} + Weapon ${formatSigned(w.atk - dexScore - w.abilityScore + combatEnc - berserkAtk - atkMod)}${combatEnc > 0 ? ` − Combat Enc ${combatEnc}` : ''}${berserkAtk > 0 ? ` + Berserk ${berserkAtk}` : ''}${formatModTerm(atkMod)}`
											: undefined;
									const dfnTooltip =
										w.dfn !== null
											? `Qik ${formatSigned(qikScore)} + ${abilityPart} + Weapon ${formatSigned(w.dfn - qikScore - w.abilityScore + combatEnc + berserkDfn - dfnMod)}${combatEnc > 0 ? ` − Combat Enc ${combatEnc}` : ''}${berserkDfn > 0 ? ` − Berserk ${berserkDfn}` : ''}${formatModTerm(dfnMod)}`
											: undefined;
									const damTooltip =
										w.dam !== null
											? `Str ${formatSigned(strScore)} + Weapon ${formatSigned(w.dam - strScore - damMod)}${formatModTerm(damMod)}`
											: undefined;

									return (
										<tr
											key={`weap-${w.index}`}
											class={w.equipped ? '' : 'arm-row-muted'}
										>
											<td class="arm-check-col">
												<input
													type="checkbox"
													aria-label={`Equip ${w.displayName}`}
													checked={w.equipped}
													onChange={(e) =>
														updateWeapon(w.index, {
															equipped: (e.target as HTMLInputElement).checked,
														})
													}
												/>
											</td>
											<td class="arm-check-col">
												<input
													type="checkbox"
													aria-label={`Apply speciality for ${w.displayName}`}
													title={specTooltip}
													checked={w.applySpecialty}
													disabled={!canApplySpecialty}
													onChange={(e) =>
														updateWeapon(w.index, {
															applySpecialty: (e.target as HTMLInputElement)
																.checked,
														})
													}
												/>
											</td>
											<td>
												<div class="arm-ability-cell">
													<VaultLink
														linkRef={w.ref}
														sourcePath={sourcePath}
														displayLabel={w.displayName}
													/>
													{w.abilityName && (
														<span
															class="arm-tiny arm-muted"
															title={abilityTooltip}
														>
															({w.abilityName} {w.abilityScore})
														</span>
													)}
													{w.specialtyBonus > 0 && (
														<span
															class="arm-tag-mini"
															title={abilityTooltip}
														>
															Spec +1
														</span>
													)}
													{!w.meetsStrengthReq && w.strengthReq !== null && (
														<span
															class="arm-pill arm-pill-warn"
															title={`Requires Strength ${formatSigned(w.strengthReq)}`}
														>
															Str {formatSigned(w.strengthReq)}
														</span>
													)}
												</div>
											</td>
											<td class="arm-num-col" title={initTooltip}>
												<span class="arm-score-cell">
													{w.init !== null ? formatSigned(w.init) : '—'}
												</span>
											</td>
											<td class="arm-num-col" title={atkTooltip}>
												<span class="arm-score-cell">
													{w.atk !== null ? formatSigned(w.atk) : '—'}
												</span>
											</td>
											<td class="arm-num-col" title={dfnTooltip}>
												<span class="arm-score-cell">
													{w.dfn !== null ? formatSigned(w.dfn) : '—'}
												</span>
											</td>
											<td class="arm-num-col" title={damTooltip}>
												<span class="arm-score-cell">
													{w.dam !== null ? formatSigned(w.dam) : '—'}
												</span>
											</td>
											<td class="arm-num-col arm-tabular">
												{w.load !== null ? w.load : '—'}
											</td>
											<td class="arm-num-col arm-tabular">
												{w.range !== null ? w.range : '—'}
											</td>
											{isEdit && (
												<td class="arm-action-col">
													<button
														type="button"
														class="arm-icon-btn arm-remove-btn"
														aria-label={`Remove ${w.displayName}`}
														onClick={() => removeWeapon(w.index)}
													>
														×
													</button>
												</td>
											)}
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
					<h2 class="arm-section-title">Armor &amp; equipment</h2>
					{isEdit && (
						<button
							type="button"
							class="arm-small-btn"
							onClick={openAddArmor}
						>
							+ Add armor
						</button>
					)}
				</div>

				{derived.armor.length === 0 ? (
					<p class="arm-empty-hint">No armor recorded.</p>
				) : (
					<div class="arm-table-wrap">
						<table class="arm-table">
							<thead>
								<tr>
									<th title="Equipped">Eq</th>
									<th>Armor</th>
									<th>Coverage</th>
									<th class="arm-num-col">Prot</th>
									<th class="arm-num-col">Load</th>
									{isEdit && <th class="arm-action-col" />}
								</tr>
							</thead>
							<tbody>
								{derived.armor.map((a) => (
									<tr
										key={`armor-${a.index}`}
										class={a.equipped ? '' : 'arm-row-muted'}
									>
										<td>
											<input
												type="checkbox"
												aria-label={`Equip ${a.displayName}`}
												checked={a.equipped}
												onChange={(e) =>
													updateArmor(a.index, {
														equipped: (e.target as HTMLInputElement).checked,
													})
												}
											/>
										</td>
										<td>
											<VaultLink
												linkRef={a.ref}
												sourcePath={sourcePath}
												displayLabel={a.displayName}
											/>
										</td>
										<td>
											{isEdit ? (
												<select
													class="arm-compact-select"
													aria-label={`${a.displayName} coverage`}
													value={a.coverage}
													onChange={(e) =>
														updateArmor(a.index, {
															coverage:
																(e.target as HTMLSelectElement).value === 'full'
																	? 'full'
																	: 'partial',
														})
													}
												>
													<option value="partial">Partial</option>
													<option value="full">Full</option>
												</select>
											) : (
												<span class="arm-muted">
													{a.coverage === 'full' ? 'Full' : 'Partial'}
												</span>
											)}
										</td>
										<td class="arm-num-col">
											<span class="arm-score-cell">
												{a.protection !== null ? `+${a.protection}` : '—'}
											</span>
										</td>
										<td class="arm-num-col arm-tabular">
											{a.load !== null ? a.load : '—'}
										</td>
										{isEdit && (
											<td class="arm-action-col">
												<button
													type="button"
													class="arm-icon-btn arm-remove-btn"
													aria-label={`Remove ${a.displayName}`}
													onClick={() => removeArmor(a.index)}
												>
													×
												</button>
											</td>
										)}
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}

				{(isEdit || state.equipment.miscLoad > 0) && (
					<div class="arm-misc-load-row">
						<span class="arm-label">Miscellaneous load</span>
						{isEdit ? (
							<input
								type="number"
								min={0}
								class="arm-num-input"
								aria-label="Miscellaneous load"
								value={state.equipment.miscLoad}
								onInput={(e) =>
									updateEquipment({
										miscLoad: Math.max(
											0,
											Number((e.target as HTMLInputElement).value) || 0,
										),
									})
								}
							/>
						) : (
							<span class="arm-tabular">{state.equipment.miscLoad}</span>
						)}
					</div>
				)}

				{showMiscGear && (
					<div class="arm-note-block">
						<span class="arm-label">Equipment notes</span>
						{isEdit ? (
							<textarea
								rows={3}
								class="arm-textarea"
								value={state.equipment.miscGear ?? ''}
								placeholder="Optional gear, supplies, silver, books..."
								onInput={(e) =>
									updateEquipment({
										miscGear:
											(e.target as HTMLTextAreaElement).value || undefined,
									})
								}
							/>
						) : (
							<p class="arm-note-text arm-prewrap">
								{state.equipment.miscGear}
							</p>
						)}
					</div>
				)}
			</section>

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
