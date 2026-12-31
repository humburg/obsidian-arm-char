import type { JSX } from 'preact';
import {
	formatLoad,
	getMountGaitEffects,
} from '../../domain/character/equipment-rules';
import { formatSigned } from '../../domain/character/rules';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import type {
	CharacterData,
	DerivedCharacterSummary,
	WeaponItemEntry,
} from '../../domain/character/types';
import type { SheetMode } from '../../settings/types';
import { VaultLink } from '../components/VaultLink';
import { WeaponPickerModal } from '../components/WeaponPickerModal';
import { usePluginContext } from '../context/plugin-context';

export interface WeaponsSectionProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
}

/**
 * Shared Weapons card mirrored between the Combat & social tab and the Equipment tab.
 * Supports Bow ammunition modifiers, Crossbow fixed damage, Mounted Combat bonuses,
 * Strength warnings, Lance-on-foot advisories, and disambiguated WeaponPickerModal links.
 */
export function WeaponsSection({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: WeaponsSectionProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const isEdit = mode === 'edit';

	const availableAmmo = referenceIndex
		.listWeapons('missile')
		.filter((w) => w.isAmmunition);

	const updateWeapon = (index: number, patch: Partial<WeaponItemEntry>) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				weapons: state.equipment.weapons.map((item, idx) =>
					idx === index ? { ...item, ...patch } : item,
				),
			},
		});
	};

	const removeWeapon = (index: number) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				weapons: state.equipment.weapons.filter((_, idx) => idx !== index),
			},
		});
	};

	const openAddWeapon = () => {
		new WeaponPickerModal(
			app,
			referenceIndex,
			(item) => {
				onChange({
					...state,
					equipment: {
						...state.equipment,
						weapons: [
							...state.equipment.weapons,
							{ ref: item.ref, equipped: true },
						],
					},
				});
			},
			{
				lordsOfMenCrossbows: settings.optionalRules.lordsOfMen.crossbows,
				sourcePath,
			},
		).open();
	};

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

	const formatModTerm = (val: number) =>
		val > 0 ? ` + Mod ${val}` : val < 0 ? ` − Mod ${Math.abs(val)}` : '';

	const gaitEffects = getMountGaitEffects(derived.combat.mountGait);

	return (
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
					{derived.combat.mountedActive && (
						<span
							class="arm-pill arm-pill-minor"
							title={
								derived.combat.lordsOfMenMountedCombat
									? derived.combat.mountUntrained
										? 'Mounted combat active (Lords of Men): untrained mount grants no Ride bonus'
										: `Mounted combat active (Lords of Men): +${derived.combat.mountedBonus} melee Attack and +${derived.combat.mountedBonus} all Defense`
									: `Mounted combat active (Definitive Edition): +${derived.combat.mountedBonus} Attack and +${derived.combat.mountedBonus} Defense`
							}
						>
							{derived.combat.lordsOfMenMountedCombat
								? derived.combat.mountUntrained
									? 'Mounted · Untrained'
									: derived.combat.mountedBonus > 0
										? `Mounted (+${derived.combat.mountedBonus} melee Atk · +${derived.combat.mountedBonus} Dfn)`
										: 'Mounted (LoM)'
								: derived.combat.mountedBonus > 0
									? `Mounted (+${derived.combat.mountedBonus} Atk · +${derived.combat.mountedBonus} Dfn)`
									: 'Mounted'}
						</span>
					)}
					{derived.combat.mountedActive &&
						derived.combat.lordsOfMenMountedCombat &&
						derived.combat.mountedMissileAttackPenalty < 0 && (
							<span
								class="arm-pill arm-pill-warn"
								title={`Lords of Men mounted movement: ${derived.combat.mountedMissileAttackPenalty} to missile Attack · Optional +${derived.combat.mountedMissileDefenseAdvisory} Defense vs missiles`}
							>
								{gaitEffects.label} (
								{derived.combat.mountedMissileAttackPenalty} missile Atk)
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
								const abilityPart = w.abilityName
									? `${w.abilityName} ${w.baseAbilityScore}${w.specialtyBonus > 0 ? ' + Speciality 1' : ''}`
									: `Ability ${w.abilityScore}`;
								const ammoSuffix =
									w.ammoResolved && w.ammoDisplayName
										? ` (incl. ${w.ammoDisplayName})`
										: '';
								const initTooltip =
									w.init !== null
										? `Qik ${formatSigned(qikScore)} + Weapon ${formatSigned(w.init - qikScore + totalEnc - initMod)}${ammoSuffix}${totalEnc > 0 ? ` − Enc ${totalEnc}` : ''}${formatModTerm(initMod)}`
										: undefined;
								const atkTooltip =
									w.atk !== null
										? `Dex ${formatSigned(dexScore)} + ${abilityPart} + Weapon ${formatSigned(w.atk - dexScore - w.abilityScore + combatEnc - berserkAtk - atkMod - w.mountedAttackBonus - w.mountedMissileAttackPenalty)}${ammoSuffix}${combatEnc > 0 ? ` − Combat Enc ${combatEnc}` : ''}${berserkAtk > 0 ? ` + Berserk ${berserkAtk}` : ''}${w.mountedAttackBonus > 0 ? ` + Mounted ${w.mountedAttackBonus}` : ''}${w.mountedMissileAttackPenalty < 0 ? ` − Gait ${Math.abs(w.mountedMissileAttackPenalty)}` : ''}${formatModTerm(atkMod)}`
										: undefined;
								const dfnTooltip =
									w.dfn !== null
										? `Qik ${formatSigned(qikScore)} + ${abilityPart} + Weapon ${formatSigned(w.dfn - qikScore - w.abilityScore + combatEnc + berserkDfn - dfnMod - w.mountedDefenseBonus)}${ammoSuffix}${combatEnc > 0 ? ` − Combat Enc ${combatEnc}` : ''}${berserkDfn > 0 ? ` − Berserk ${berserkDfn}` : ''}${w.mountedDefenseBonus > 0 ? ` + Mounted ${w.mountedDefenseBonus}` : ''}${formatModTerm(dfnMod)}`
										: undefined;
								const damTooltip =
									w.dam !== null
										? w.strengthAddsToDamage
											? `Str ${formatSigned(strScore)} + Weapon ${formatSigned(w.dam - strScore - damMod)}${ammoSuffix}${formatModTerm(damMod)}`
											: `Fixed damage (Strength does not add) · Weapon ${formatSigned(w.dam - damMod)}${ammoSuffix}${formatModTerm(damMod)}`
										: undefined;

								const normalizedWeaponAbility = (
									wikilinkDisplayLabel(w.abilityName).split(/[/\\]/).pop() ??
									w.abilityName
								)
									.trim()
									.toLowerCase();
								const isBow =
									w.weaponKind === 'missile' &&
									w.strengthAddsToDamage &&
									normalizedWeaponAbility === 'bows';
								const compatibleAmmo = isBow
									? availableAmmo.filter((a) => {
											if (!a.ability) {
												return true;
											}
											const ammoAb = (
												wikilinkDisplayLabel(a.ability).split(/[/\\]/).pop() ??
												a.ability
											)
												.trim()
												.toLowerCase();
											return ammoAb === 'bows';
										})
									: [];
								const noteTitleParts = [
									w.damageTypes.length > 0
										? `Damage: ${w.damageTypes.join(', ')}`
										: '',
									w.damageLevels !== null
										? `Damage levels: ${w.damageLevels}`
										: '',
									w.footnote ?? '',
								].filter(Boolean);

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
												{w.twoHanded && (
													<span class="arm-tag-mini" title="Two-handed weapon">
														2H
													</span>
												)}
												{!w.strengthAddsToDamage && (
													<span
														class="arm-tag-mini"
														title="Fixed damage: Strength does not add to Damage"
													>
														Fixed Dam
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
												{w.lanceOnFootWarning && (
													<span
														class="arm-pill arm-pill-warn"
														title="A lance may only be used from horseback; dismounted, wield two-handed as a Long Spear."
													>
														On foot
													</span>
												)}
												{noteTitleParts.length > 0 && (
													<span
														class="arm-tiny arm-muted arm-info-badge"
														title={noteTitleParts.join(' · ')}
													>
														i
													</span>
												)}
											</div>
											{(compatibleAmmo.length > 0 || w.ammoRef) && (
												<div class="arm-ammo-row">
													{isEdit && compatibleAmmo.length > 0 ? (
														<select
															class="arm-compact-select arm-ammo-select"
															aria-label={`${w.displayName} ammunition`}
															value={w.ammoRef ?? ''}
															onChange={(e) => {
																const val = (e.target as HTMLSelectElement)
																	.value;
																updateWeapon(w.index, {
																	ammoRef: val || undefined,
																});
															}}
														>
															<option value="">Standard arrows</option>
															{compatibleAmmo.map((ammo) => {
																const ref =
																	referenceIndex.formatNoteWikilink(ammo);
																return (
																	<option key={ammo.path} value={ref}>
																		{ammo.name}
																	</option>
																);
															})}
															{w.ammoRef && !w.ammoResolved && (
																<option value={w.ammoRef}>
																	{w.ammoDisplayName ?? w.ammoRef} (ignored)
																</option>
															)}
														</select>
													) : w.ammoRef ? (
														<span class="arm-tiny arm-muted">
															Ammo:{' '}
															<VaultLink
																linkRef={w.ammoRef}
																sourcePath={sourcePath}
																displayLabel={w.ammoDisplayName}
															/>
															{!w.ammoResolved && (
																<span
																	class="arm-pill arm-pill-warn"
																	title="Unresolved or incompatible ammunition — modifiers ignored"
																>
																	Ignored
																</span>
															)}
														</span>
													) : null}
												</div>
											)}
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
											{w.load !== null ? formatLoad(w.load) : '—'}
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
	);
}
