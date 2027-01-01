import type { JSX } from 'preact';
import { formatLoad } from '../../domain/character/equipment-rules';
import type { GearPickerCategory } from '../../domain/character/equipment-picker';
import type {
	CharacterData,
	DerivedCharacterSummary,
	DerivedGearItem,
	GearItemEntry,
} from '../../domain/character/types';
import type { SheetMode } from '../../settings/types';
import { GearPickerModal } from '../components/GearPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { ArmorSection } from './ArmorSection';
import { EquipmentReferencesMenu } from './EquipmentReferencesMenu';
import { RawVisSection } from './RawVisSection';
import { WeaponsSection } from './WeaponsSection';

export interface EquipmentTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
}

/**
 * Dedicated Equipment tab containing load summary, quick references, mirrored Weapons & Armor,
 * structured Tools & Gear, Alchemy & Medicine (dose counters), Things of Virtue (raw Vis vs Enriched),
 * and miscellaneous load & notes.
 */
export function EquipmentTab({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: EquipmentTabProps): JSX.Element {
	const { app, referenceIndex } = usePluginContext();
	const isEdit = mode === 'edit';

	const updateEquipment = (patch: Partial<CharacterData['equipment']>) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				...patch,
			},
		});
	};

	const updateGear = (index: number, patch: Partial<GearItemEntry>) => {
		updateEquipment({
			gear: state.equipment.gear.map((item, idx) =>
				idx === index ? { ...item, ...patch } : item,
			),
		});
	};

	const removeGear = (index: number) => {
		updateEquipment({
			gear: state.equipment.gear.filter((_, idx) => idx !== index),
		});
	};

	const openAddGear = (initialCategory: GearPickerCategory, title: string) => {
		new GearPickerModal(
			app,
			referenceIndex,
			(option) => {
				updateEquipment({
					gear: [
						...state.equipment.gear,
						{
							ref: option.ref,
							quantity: 1,
							carried: true,
						},
					],
				});
			},
			{
				initialCategory,
				title,
				sourcePath,
			},
		).open();
	};

	const toolsAndGear = derived.gear.filter(
		(g) =>
			g.itemKind === 'gear' ||
			g.itemKind === 'equipment-reference' ||
			g.itemKind === 'custom',
	);
	const alchemyItems = derived.gear.filter(
		(g) => g.itemKind === 'alchemy-medicine',
	);
	const thingsOfVirtue = derived.gear.filter(
		(g) => g.itemKind === 'thing-of-virtue',
	);

	const showTools = isEdit || toolsAndGear.length > 0;
	const showAlchemy = isEdit || alchemyItems.length > 0;
	const showRawVis =
		isEdit || derived.vis.rawVisCount > 0 || derived.vis.byArt.length > 0;
	const showToV = isEdit || thingsOfVirtue.length > 0;
	const showMisc =
		isEdit ||
		state.equipment.miscLoad > 0 ||
		Boolean(state.equipment.miscGear?.trim());

	const renderQuantityControl = (g: DerivedGearItem, labelPrefix: string) =>
		isEdit ? (
			<input
				type="number"
				min={0}
				class="arm-num-input"
				aria-label={`${g.displayName} ${labelPrefix}`}
				value={g.quantity}
				onInput={(e) =>
					updateGear(g.index, {
						quantity: Math.max(
							0,
							Math.trunc(Number((e.target as HTMLInputElement).value) || 0),
						),
					})
				}
			/>
		) : (
			<div class="arm-xp-live arm-dose-stepper">
				<button
					type="button"
					class="arm-icon-btn"
					aria-label={`Decrease ${g.displayName} ${labelPrefix}`}
					disabled={g.quantity <= 0}
					onClick={() =>
						updateGear(g.index, { quantity: Math.max(0, g.quantity - 1) })
					}
				>
					−
				</button>
				<span class="arm-tabular">{g.quantity}</span>
				<button
					type="button"
					class="arm-icon-btn"
					aria-label={`Increase ${g.displayName} ${labelPrefix}`}
					onClick={() => updateGear(g.index, { quantity: g.quantity + 1 })}
				>
					+
				</button>
			</div>
		);

	const renderLoadCell = (g: DerivedGearItem) =>
		isEdit ? (
			<input
				type="number"
				min={0}
				step={0.5}
				class="arm-num-input"
				aria-label={`${g.displayName} load`}
				placeholder="—"
				value={state.equipment.gear[g.index]?.load ?? ''}
				onInput={(e) => {
					const raw = (e.target as HTMLInputElement).value.trim();
					updateGear(g.index, {
						load: raw === '' ? undefined : Math.max(0, Number(raw) || 0),
					});
				}}
			/>
		) : (
			<span class="arm-tabular">
				{g.load !== null ? formatLoad(g.load) : '—'}
			</span>
		);

	return (
		<div class="arm-tab-stack">
			<section class="arm-card">
				<div class="arm-section-header">
					<h2 class="arm-section-title">Equipment summary</h2>
					<EquipmentReferencesMenu sourcePath={sourcePath} />
				</div>
				<div class="arm-combat-stats">
					<div class="arm-stat-tile">
						<span class="arm-vital-label">Total load</span>
						<span class="arm-stat-tile-value">
							{formatLoad(derived.combat.totalLoad)}
						</span>
						<span class="arm-tiny arm-muted">
							Armor {derived.combat.armorLoad} + Weap{' '}
							{formatLoad(derived.combat.weaponLoad)} + Gear{' '}
							{formatLoad(derived.combat.gearLoad)}
							{derived.combat.visLoad > 0
								? ` + Vis ${formatLoad(derived.combat.visLoad)}`
								: ''}{' '}
							+ Misc {formatLoad(derived.combat.miscLoad)}
						</span>
					</div>
					<div class="arm-stat-tile">
						<span class="arm-vital-label">Combat load</span>
						<span class="arm-stat-tile-value">
							{formatLoad(derived.combat.combatLoad)}
						</span>
						<span class="arm-tiny arm-muted">
							Excludes armor, weapons &amp; dropped
						</span>
					</div>
					<div class="arm-stat-tile">
						<span class="arm-vital-label">Burden</span>
						<span class="arm-stat-tile-value">{derived.combat.burden}</span>
						<span class="arm-tiny arm-muted">
							Combat {derived.combat.combatBurden}
						</span>
					</div>
					<div class="arm-stat-tile">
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
					{derived.vis.totalPawns > 0 && (
						<div class="arm-stat-tile">
							<span class="arm-vital-label">Carried vis</span>
							<span class="arm-stat-tile-value">
								{derived.vis.totalPawns}
							</span>
							<span class="arm-tiny arm-muted">
								{derived.vis.byArt
									.filter((g) => g.pawns > 0)
									.map((g) => `${g.art} ${g.pawns}`)
									.join(' · ')}
							</span>
						</div>
					)}
				</div>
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

			{showTools && (
				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Tools &amp; gear</h2>
						{isEdit && (
							<button
								type="button"
								class="arm-small-btn"
								onClick={() => openAddGear('gear', 'Add tools & gear')}
							>
								+ Add gear
							</button>
						)}
					</div>
					{toolsAndGear.length === 0 ? (
						<p class="arm-empty-hint">
							No tools or gear recorded yet.
						</p>
					) : (
						<div class="arm-table-wrap">
							<table class="arm-table">
								<thead>
									<tr>
										<th class="arm-check-col" title="Carried">
											Car
										</th>
										<th
											class="arm-check-col"
											title="Droppable in combat (excluded from Combat Load)"
										>
											Drop
										</th>
										<th>Item</th>
										<th>Bonus / notes</th>
										<th class="arm-num-col">Qty</th>
										<th
											class="arm-num-col"
											title="Total carried load for this entry/stack"
										>
											Load
										</th>
										{isEdit && <th class="arm-action-col" />}
									</tr>
								</thead>
								<tbody>
									{toolsAndGear.map((g) => {
										const bonusText = [
											g.ability
												? g.specialty
													? `${g.ability} (${g.specialty})`
													: g.ability
												: '',
											g.bonusNote ?? '',
										]
											.filter(Boolean)
											.join(' · ');
										return (
											<tr
												key={`gear-${g.index}`}
												class={!g.carried || g.quantity <= 0 ? 'arm-row-muted' : ''}
											>
												<td class="arm-check-col">
													<input
														type="checkbox"
														aria-label={`Carry ${g.displayName}`}
														checked={g.carried}
														onChange={(e) =>
															updateGear(g.index, {
																carried: (e.target as HTMLInputElement).checked,
															})
														}
													/>
												</td>
												<td class="arm-check-col">
													<input
														type="checkbox"
														aria-label={`Drop ${g.displayName} in combat`}
														checked={g.combatDrop}
														onChange={(e) =>
															updateGear(g.index, {
																combatDrop: (e.target as HTMLInputElement)
																	.checked,
															})
														}
													/>
												</td>
												<td>
													<div class="arm-ability-cell">
														<VaultLink
															linkRef={g.ref}
															sourcePath={sourcePath}
															displayLabel={g.displayName}
														/>
														<span class="arm-tag-mini">{g.subtypeLabel}</span>
													</div>
												</td>
												<td>
													<div class="arm-gear-meta-cell">
														{bonusText && (
															<span class="arm-pill arm-pill-minor">
																{bonusText}
															</span>
														)}
														{isEdit ? (
															<input
																type="text"
																class="arm-table-input"
																aria-label={`${g.displayName} notes`}
																placeholder="Optional notes"
																value={state.equipment.gear[g.index]?.notes ?? ''}
																onInput={(e) =>
																	updateGear(g.index, {
																		notes:
																			(e.target as HTMLInputElement).value ||
																			undefined,
																	})
																}
															/>
														) : (
															g.notes && (
																<span class="arm-tiny arm-muted">{g.notes}</span>
															)
														)}
													</div>
												</td>
												<td class="arm-num-col">
													{renderQuantityControl(g, 'quantity')}
												</td>
												<td class="arm-num-col">{renderLoadCell(g)}</td>
												{isEdit && (
													<td class="arm-action-col">
														<button
															type="button"
															class="arm-icon-btn arm-remove-btn"
															aria-label={`Remove ${g.displayName}`}
															onClick={() => removeGear(g.index)}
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
			)}

			{showAlchemy && (
				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Alchemy &amp; medicine</h2>
						{isEdit && (
							<button
								type="button"
								class="arm-small-btn"
								onClick={() =>
									openAddGear('alchemy-medicine', 'Add alchemy & medicine')
								}
							>
								+ Add formula
							</button>
						)}
					</div>
					{alchemyItems.length === 0 ? (
						<p class="arm-empty-hint">
							No alchemical reagents or pharmaceutical theriacs recorded.
						</p>
					) : (
						<div class="arm-table-wrap">
							<table class="arm-table">
								<thead>
									<tr>
										<th class="arm-check-col" title="Carried">
											Car
										</th>
										<th>Item</th>
										<th>Details</th>
										<th class="arm-num-col">Doses</th>
										<th
											class="arm-num-col"
											title="Total carried load for this entry/stack"
										>
											Load
										</th>
										{isEdit && <th class="arm-action-col" />}
									</tr>
								</thead>
								<tbody>
									{alchemyItems.map((g) => {
										const details = [
											g.level !== null ? `Lv ${g.level}` : '',
											g.parameter ?? '',
											g.ability ?? '',
											g.visCost ? `Vis: ${g.visCost}` : '',
										]
											.filter(Boolean)
											.join(' · ');
										return (
											<tr
												key={`alch-${g.index}`}
												class={!g.carried || g.quantity <= 0 ? 'arm-row-muted' : ''}
											>
												<td class="arm-check-col">
													<input
														type="checkbox"
														aria-label={`Carry ${g.displayName}`}
														checked={g.carried}
														onChange={(e) =>
															updateGear(g.index, {
																carried: (e.target as HTMLInputElement).checked,
															})
														}
													/>
												</td>
												<td>
													<div class="arm-ability-cell">
														<VaultLink
															linkRef={g.ref}
															sourcePath={sourcePath}
															displayLabel={g.displayName}
														/>
														<span class="arm-tag-mini">{g.subtypeLabel}</span>
														{g.isPoison && (
															<span class="arm-pill arm-pill-warn">Poison</span>
														)}
													</div>
												</td>
												<td>
													<div class="arm-gear-meta-cell">
														{details && (
															<span class="arm-tiny arm-muted">{details}</span>
														)}
														{isEdit ? (
															<input
																type="text"
																class="arm-table-input"
																aria-label={`${g.displayName} notes`}
																placeholder="Optional notes"
																value={state.equipment.gear[g.index]?.notes ?? ''}
																onInput={(e) =>
																	updateGear(g.index, {
																		notes:
																			(e.target as HTMLInputElement).value ||
																			undefined,
																	})
																}
															/>
														) : (
															g.notes && (
																<span class="arm-tiny arm-muted">{g.notes}</span>
															)
														)}
													</div>
												</td>
												<td class="arm-num-col">
													{renderQuantityControl(g, 'doses')}
												</td>
												<td class="arm-num-col">{renderLoadCell(g)}</td>
												{isEdit && (
													<td class="arm-action-col">
														<button
															type="button"
															class="arm-icon-btn arm-remove-btn"
															aria-label={`Remove ${g.displayName}`}
															onClick={() => removeGear(g.index)}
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
			)}

			{showRawVis && (
				<RawVisSection
					state={state}
					derived={derived}
					mode={mode}
					sourcePath={sourcePath}
					onChange={onChange}
				/>
			)}

			{showToV && (
				<section class="arm-card">
					<div class="arm-section-header">
						<div class="arm-section-title-group">
							<h2 class="arm-section-title">Things of virtue</h2>
							{derived.vis.thingsOfVirtuePawns > 0 && (
								<span class="arm-pill arm-pill-minor">
									Carried vis: {derived.vis.thingsOfVirtuePawns}{' '}
									{derived.vis.thingsOfVirtuePawns === 1 ? 'pawn' : 'pawns'}
								</span>
							)}
						</div>
						{isEdit && (
							<button
								type="button"
								class="arm-small-btn"
								onClick={() =>
									openAddGear('thing-of-virtue', 'Add thing of virtue')
								}
							>
								+ Add thing of virtue
							</button>
						)}
					</div>
					{thingsOfVirtue.length === 0 ? (
						<p class="arm-empty-hint">No things of virtue recorded.</p>
					) : (
						<div class="arm-table-wrap">
							<table class="arm-table">
								<thead>
									<tr>
										<th class="arm-check-col" title="Carried">
											Car
										</th>
										<th>Item</th>
										<th>State / vis</th>
										<th>Shape &amp; material / notes</th>
										<th class="arm-num-col">Qty</th>
										<th
											class="arm-num-col"
											title="Total carried load for this entry/stack"
										>
											Load
										</th>
										{isEdit && <th class="arm-action-col" />}
									</tr>
								</thead>
								<tbody>
									{thingsOfVirtue.map((g) => (
										<tr
											key={`tov-${g.index}`}
											class={!g.carried || g.quantity <= 0 ? 'arm-row-muted' : ''}
										>
											<td class="arm-check-col">
												<input
													type="checkbox"
													aria-label={`Carry ${g.displayName}`}
													checked={g.carried}
													onChange={(e) =>
														updateGear(g.index, {
															carried: (e.target as HTMLInputElement).checked,
														})
													}
												/>
											</td>
											<td>
												<div class="arm-ability-cell">
													<VaultLink
														linkRef={g.ref}
														sourcePath={sourcePath}
														displayLabel={g.displayName}
													/>
													<span class="arm-tag-mini">{g.subtypeLabel}</span>
												</div>
											</td>
											<td>
												<div class="arm-ability-cell">
													<button
														type="button"
														class={`arm-choice-chip ${g.enriched ? 'is-active' : ''}`}
														aria-pressed={g.enriched}
														title="Toggle between raw vis (counted on Magic tab) and Enriched (active Virtue/property)"
														onClick={() =>
															updateGear(g.index, { enriched: !g.enriched })
														}
													>
														{g.enriched ? 'Enriched' : 'Raw vis'}
													</button>
													{!g.enriched &&
														g.quantity > 0 &&
														g.visPawns !== null &&
														g.visPawns !== undefined &&
														g.visPawns > 0 && (
															<span class="arm-pill arm-pill-minor">
																{g.visPawns * g.quantity}p{' '}
																{g.visArt ?? 'Unknown'}
															</span>
														)}
												</div>
											</td>
											<td>
												<div class="arm-gear-meta-cell">
													{(g.shapeMaterialBonuses ?? []).length > 0 && (
														<div class="arm-ability-cell">
															{(g.shapeMaterialBonuses ?? []).map((bonus) => (
																<span
																	key={bonus}
																	class="arm-pill arm-pill-subtle"
																>
																	{bonus}
																</span>
															))}
														</div>
													)}
													{isEdit ? (
														<input
															type="text"
															class="arm-table-input"
															aria-label={`${g.displayName} notes`}
															placeholder="Optional notes"
															value={state.equipment.gear[g.index]?.notes ?? ''}
															onInput={(e) =>
																updateGear(g.index, {
																	notes:
																		(e.target as HTMLInputElement).value ||
																		undefined,
																})
															}
														/>
													) : (
														g.notes && (
															<span class="arm-tiny arm-muted">{g.notes}</span>
														)
													)}
												</div>
											</td>
											<td class="arm-num-col">
												{renderQuantityControl(g, 'quantity')}
											</td>
											<td class="arm-num-col">{renderLoadCell(g)}</td>
											{isEdit && (
												<td class="arm-action-col">
													<button
														type="button"
														class="arm-icon-btn arm-remove-btn"
														aria-label={`Remove ${g.displayName}`}
														onClick={() => removeGear(g.index)}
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
				</section>
			)}

			{showMisc && (
				<section class="arm-card">
					<h2 class="arm-section-title">Miscellaneous load &amp; notes</h2>
					{(isEdit || state.equipment.miscLoad > 0) && (
						<div class="arm-misc-load-row">
							<span class="arm-label">Miscellaneous load</span>
							{isEdit ? (
								<input
									type="number"
									min={0}
									step={0.5}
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
								<span class="arm-tabular">
									{formatLoad(state.equipment.miscLoad)}
								</span>
							)}
						</div>
					)}
					{(isEdit || Boolean(state.equipment.miscGear?.trim())) && (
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
			)}
		</div>
	);
}
