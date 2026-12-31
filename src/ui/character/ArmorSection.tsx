import type { JSX } from 'preact';
import { formatLoad } from '../../domain/character/equipment-rules';
import type {
	ArmorItemEntry,
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import type { SheetMode } from '../../settings/types';
import { ArmorPickerModal } from '../components/ArmorPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';

export interface ArmorSectionProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	title?: string;
	onChange: (nextState: CharacterData) => void;
}

/**
 * Shared Armor card mirrored between the Combat & social tab and the Equipment tab.
 * Handles single-tier components (Helmet, Surcoat/Greaves, full-only armor), fractional loads/prot,
 * advisory helmet Perception penalties, and stacking warnings.
 */
export function ArmorSection({
	state,
	derived,
	mode,
	sourcePath,
	title = 'Armor',
	onChange,
}: ArmorSectionProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const isEdit = mode === 'edit';

	const updateArmor = (index: number, patch: Partial<ArmorItemEntry>) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				armor: state.equipment.armor.map((item, idx) =>
					idx === index ? { ...item, ...patch } : item,
				),
			},
		});
	};

	const removeArmor = (index: number) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				armor: state.equipment.armor.filter((_, idx) => idx !== index),
			},
		});
	};

	const openAddArmor = () => {
		new ArmorPickerModal(
			app,
			referenceIndex,
			(item) => {
				onChange({
					...state,
					equipment: {
						...state.equipment,
						armor: [
							...state.equipment.armor,
							{
								ref: item.ref,
								coverage: item.defaultCoverage,
								equipped: true,
							},
						],
					},
				});
			},
			{
				lordsOfMenArmor: settings.optionalRules.lordsOfMen.armor,
				sourcePath,
			},
		).open();
	};

	const showRoundedNote =
		derived.combat.rawArmorProtection !== derived.combat.armorProtection ||
		derived.combat.rawArmorLoad !== derived.combat.armorLoad;

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<div class="arm-section-title-group">
					<h2 class="arm-section-title">{title}</h2>
					{derived.combat.helmetPerceptionPenalty < 0 && (
						<span
							class="arm-pill arm-pill-warn"
							title="Advisory only: equipped helmet Perception penalty is not subtracted from Perception or spellcasting totals."
						>
							Helmet Per {derived.combat.helmetPerceptionPenalty}
						</span>
					)}
					{showRoundedNote && (
						<span
							class="arm-tiny arm-muted"
							title="Lords of Men: retain fractions until the end, then round up."
						>
							Total: +{formatLoad(derived.combat.rawArmorProtection)} → +
							{derived.combat.armorProtection} Prot · Load{' '}
							{formatLoad(derived.combat.rawArmorLoad)} →{' '}
							{derived.combat.armorLoad}
						</span>
					)}
				</div>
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

			{derived.combat.armorWarnings.length > 0 && (
				<ul class="arm-spont-issues arm-spont-issues-warn arm-armor-warnings">
					{derived.combat.armorWarnings.map((warning) => (
						<li key={warning}>{warning}</li>
					))}
				</ul>
			)}

			{derived.armor.length === 0 ? (
				<p class="arm-empty-hint">No armor recorded.</p>
			) : (
				<div class="arm-table-wrap">
					<table class="arm-table">
						<thead>
							<tr>
								<th class="arm-check-col" title="Equipped">
									Eq
								</th>
								<th>Armor</th>
								<th>Coverage</th>
								<th class="arm-num-col">Prot</th>
								<th class="arm-num-col">Load</th>
								{isEdit && <th class="arm-action-col" />}
							</tr>
						</thead>
						<tbody>
							{derived.armor.map((a) => {
								const canToggleCoverage = a.hasPartial && a.hasFull;
								const coverageBadge =
									a.armorType !== 'Body Armor'
										? a.armorType
										: a.effectiveCoverage === 'full'
											? 'Full'
											: 'Partial';
								return (
									<tr
										key={`armor-${a.index}`}
										class={a.equipped ? '' : 'arm-row-muted'}
									>
										<td class="arm-check-col">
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
											<div class="arm-ability-cell">
												<VaultLink
													linkRef={a.ref}
													sourcePath={sourcePath}
													displayLabel={a.displayName}
												/>
												{a.perceptionPenalty !== null &&
													a.perceptionPenalty !== 0 && (
														<span
															class="arm-tag-mini arm-tag-warn"
															title="Advisory Perception penalty while wearing this helmet"
														>
															Per {a.perceptionPenalty}
														</span>
													)}
											</div>
										</td>
										<td>
											{isEdit && canToggleCoverage ? (
												<select
													class="arm-compact-select"
													aria-label={`${a.displayName} coverage`}
													value={a.effectiveCoverage}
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
												<span class="arm-muted">{coverageBadge}</span>
											)}
										</td>
										<td class="arm-num-col">
											<span class="arm-score-cell">
												{a.protection !== null
													? `+${formatLoad(a.protection)}`
													: '—'}
											</span>
										</td>
										<td class="arm-num-col arm-tabular">
											{a.load !== null ? formatLoad(a.load) : '—'}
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
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
