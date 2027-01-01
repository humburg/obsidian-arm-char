import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { formatLoad } from '../../domain/character/equipment-rules';
import type {
	CharacterData,
	DerivedCharacterSummary,
	RawVisEntry,
} from '../../domain/character/types';
import {
	FORMS,
	REALMS,
	TECHNIQUES,
	type Art,
	type Realm,
} from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { VaultLink } from '../components/VaultLink';

export interface RawVisSectionProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
}

const TECHNIQUE_SET = new Set<string>(TECHNIQUES);
const FORM_SET = new Set<string>(FORMS);

function artKindLabel(art: string): string | null {
	if (TECHNIQUE_SET.has(art)) {
		return 'Technique';
	}
	if (FORM_SET.has(art)) {
		return 'Form';
	}
	return null;
}

function pawnLabel(count: number): string {
	return count === 1 ? 'pawn' : 'pawns';
}

function realmBadgeClass(realm: Realm): string {
	if (realm === 'Infernal') {
		return 'arm-pill arm-pill-warn';
	}
	if (realm === 'Faerie' || realm === 'Divine') {
		return 'arm-pill arm-pill-minor';
	}
	return 'arm-tag-mini';
}

/**
 * Shared Raw vis card mirrored between the Equipment tab and the Magic tab.
 * Groups standalone raw vis stocks and carried unenriched Things of Virtue by Art
 * in canonical Techniques -> Forms order.
 */
export function RawVisSection({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: RawVisSectionProps): JSX.Element {
	const [newArt, setNewArt] = useState<Art>('Creo');
	const isEdit = mode === 'edit';

	const updateRawVis = (index: number, patch: Partial<RawVisEntry>) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				rawVis: state.equipment.rawVis.map((entry, idx) =>
					idx === index ? { ...entry, ...patch } : entry,
				),
			},
		});
	};

	const removeRawVis = (index: number) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				rawVis: state.equipment.rawVis.filter((_, idx) => idx !== index),
			},
		});
	};

	const addRawVis = (art: Art) => {
		onChange({
			...state,
			equipment: {
				...state.equipment,
				rawVis: [
					...state.equipment.rawVis,
					{
						art,
						realm: 'Magic',
						pawns: 1,
						carried: true,
					},
				],
			},
		});
	};

	const renderArtOptions = () => (
		<>
			<optgroup label="Techniques">
				{TECHNIQUES.map((tech) => (
					<option key={tech} value={tech}>
						{tech}
					</option>
				))}
			</optgroup>
			<optgroup label="Forms">
				{FORMS.map((form) => (
					<option key={form} value={form}>
						{form}
					</option>
				))}
			</optgroup>
		</>
	);

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<div class="arm-section-title-group">
					<h2 class="arm-section-title">Raw vis</h2>
					{derived.vis.totalPawns > 0 && (
						<span class="arm-pill arm-pill-minor">
							Carried: {derived.vis.totalPawns}{' '}
							{pawnLabel(derived.vis.totalPawns)}
						</span>
					)}
					{derived.vis.storedPawns > 0 && (
						<span class="arm-pill arm-pill-subtle">
							Stored: {derived.vis.storedPawns}{' '}
							{pawnLabel(derived.vis.storedPawns)}
						</span>
					)}
				</div>
				{isEdit && (
					<div class="arm-header-controls">
						<select
							class="arm-compact-select"
							aria-label="Art for new raw vis"
							value={newArt}
							onChange={(e) =>
								setNewArt((e.target as HTMLSelectElement).value as Art)
							}
						>
							{renderArtOptions()}
						</select>
						<button
							type="button"
							class="arm-small-btn"
							onClick={() => addRawVis(newArt)}
						>
							+ Add vis
						</button>
					</div>
				)}
			</div>

			{derived.vis.byArt.length === 0 ? (
				<p class="arm-empty-hint">No raw vis recorded.</p>
			) : (
				<div class="arm-table-wrap">
					<table class="arm-table">
						<thead>
							<tr>
								<th class="arm-check-col" title="Carried">
									Car
								</th>
								<th>Physical form / source</th>
								<th>Realm</th>
								<th class="arm-num-col">Pawns</th>
								<th
									class="arm-num-col"
									title="Optional carried load for this vis stock (not multiplied by pawns)"
								>
									Load
								</th>
								{isEdit && <th class="arm-action-col" />}
							</tr>
						</thead>
						<tbody>
							{derived.vis.byArt.map((group) => {
								const kind = artKindLabel(group.art);
								return (
									<>
										<tr key={`group-${group.art}`} class="arm-vis-group-row">
											<td colSpan={isEdit ? 6 : 5}>
												<div class="arm-vis-group-header">
													<div class="arm-ability-cell">
														<strong>{group.art}</strong>
														{kind && <span class="arm-tag-mini">{kind}</span>}
													</div>
													<div class="arm-ability-cell">
														{group.pawns > 0 && group.storedPawns > 0 ? (
															<>
																<span class="arm-pill arm-pill-minor">
																	{group.pawns}p carried
																</span>
																<span class="arm-pill arm-pill-subtle">
																	{group.storedPawns}p stored
																</span>
															</>
														) : group.pawns > 0 ? (
															<span class="arm-pill arm-pill-minor">
																{group.pawns} {pawnLabel(group.pawns)}
															</span>
														) : group.storedPawns > 0 ? (
															<span class="arm-pill arm-pill-subtle">
																{group.storedPawns}p stored
															</span>
														) : (
															<span class="arm-tiny arm-muted">0 pawns</span>
														)}
													</div>
												</div>
											</td>
										</tr>
										{group.entries.map((entry) => {
											const raw = state.equipment.rawVis[entry.index];
											const displayForm = entry.physicalForm?.trim();
											return (
												<tr
													key={`raw-vis-${entry.index}`}
													class={
														!entry.carried || entry.pawns <= 0
															? 'arm-row-muted'
															: ''
													}
												>
													<td class="arm-check-col">
														<input
															type="checkbox"
															aria-label={`Carry ${entry.art} vis${displayForm ? ` (${displayForm})` : ''}`}
															checked={entry.carried}
															onChange={(e) =>
																updateRawVis(entry.index, {
																	carried: (e.target as HTMLInputElement)
																		.checked,
																})
															}
														/>
													</td>
													<td>
														{isEdit ? (
															<div class="arm-vis-edit-fields">
																<select
																	class="arm-compact-select"
																	aria-label={`Art for ${displayForm || `${entry.art} vis`}`}
																	value={entry.art}
																	onChange={(e) =>
																		updateRawVis(entry.index, {
																			art: (e.target as HTMLSelectElement)
																				.value as Art,
																		})
																	}
																>
																	{renderArtOptions()}
																</select>
																<input
																	type="text"
																	class="arm-table-input"
																	aria-label={`${entry.art} physical form`}
																	placeholder="Physical form (e.g. red amber beads)"
																	value={raw?.physicalForm ?? ''}
																	onInput={(e) =>
																		updateRawVis(entry.index, {
																			physicalForm:
																				(e.target as HTMLInputElement).value ||
																				undefined,
																		})
																	}
																/>
																<input
																	type="text"
																	class="arm-table-input arm-vis-notes-input"
																	aria-label={`${entry.art} vis notes`}
																	placeholder="Optional notes"
																	value={raw?.notes ?? ''}
																	onInput={(e) =>
																		updateRawVis(entry.index, {
																			notes:
																				(e.target as HTMLInputElement).value ||
																				undefined,
																		})
																	}
																/>
															</div>
														) : (
															<div class="arm-gear-meta-cell">
																<div class="arm-ability-cell">
																	<span class={displayForm ? '' : 'arm-muted'}>
																		{displayForm || 'Raw vis'}
																	</span>
																	{!entry.carried && (
																		<span class="arm-pill arm-pill-subtle">
																			Stored
																		</span>
																	)}
																</div>
																{entry.notes && (
																	<span class="arm-tiny arm-muted">
																		{entry.notes}
																	</span>
																)}
															</div>
														)}
													</td>
													<td>
														{isEdit ? (
															<select
																class="arm-compact-select"
																aria-label={`${entry.art} vis realm`}
																value={entry.realm}
																onChange={(e) =>
																	updateRawVis(entry.index, {
																		realm: (e.target as HTMLSelectElement)
																			.value as Realm,
																	})
																}
															>
																{REALMS.map((realm) => (
																	<option key={realm} value={realm}>
																		{realm}
																	</option>
																))}
															</select>
														) : (
															<span class={realmBadgeClass(entry.realm)}>
																{entry.realm}
															</span>
														)}
													</td>
													<td class="arm-num-col">
														{isEdit ? (
															<input
																type="number"
																min={0}
																class="arm-num-input"
																aria-label={`${entry.art} vis pawns`}
																value={entry.pawns}
																onInput={(e) =>
																	updateRawVis(entry.index, {
																		pawns: Math.max(
																			0,
																			Math.trunc(
																				Number(
																					(e.target as HTMLInputElement).value,
																				) || 0,
																			),
																		),
																	})
																}
															/>
														) : (
															<div class="arm-xp-live arm-dose-stepper">
																<button
																	type="button"
																	class="arm-icon-btn"
																	aria-label={`Decrease ${entry.art} vis pawns`}
																	disabled={entry.pawns <= 0}
																	onClick={() =>
																		updateRawVis(entry.index, {
																			pawns: Math.max(0, entry.pawns - 1),
																		})
																	}
																>
																	−
																</button>
																<span class="arm-tabular">{entry.pawns}</span>
																<button
																	type="button"
																	class="arm-icon-btn"
																	aria-label={`Increase ${entry.art} vis pawns`}
																	onClick={() =>
																		updateRawVis(entry.index, {
																			pawns: entry.pawns + 1,
																		})
																	}
																>
																	+
																</button>
															</div>
														)}
													</td>
													<td class="arm-num-col">
														{isEdit ? (
															<input
																type="number"
																min={0}
																step={0.5}
																class="arm-num-input"
																aria-label={`${entry.art} vis load`}
																placeholder="—"
																value={raw?.load ?? ''}
																onInput={(e) => {
																	const val = (
																		e.target as HTMLInputElement
																	).value.trim();
																	updateRawVis(entry.index, {
																		load:
																			val === ''
																				? undefined
																				: Math.max(0, Number(val) || 0),
																	});
																}}
															/>
														) : (
															<span class="arm-tabular">
																{entry.load !== null
																	? formatLoad(entry.load)
																	: '—'}
															</span>
														)}
													</td>
													{isEdit && (
														<td class="arm-action-col">
															<button
																type="button"
																class="arm-icon-btn arm-remove-btn"
																aria-label={`Remove ${entry.art} vis${displayForm ? ` (${displayForm})` : ''}`}
																onClick={() => removeRawVis(entry.index)}
															>
																×
															</button>
														</td>
													)}
												</tr>
											);
										})}
										{group.items.map((item) => (
											<tr
												key={`tov-vis-${item.index}`}
												class="arm-vis-tov-row"
											>
												<td class="arm-check-col">
													<input
														type="checkbox"
														checked
														disabled
														aria-label={`${item.displayName} carried (managed in Things of virtue)`}
														title="Managed in Things of virtue on the Equipment tab"
													/>
												</td>
												<td>
													<div class="arm-ability-cell">
														<VaultLink
															linkRef={item.ref}
															sourcePath={sourcePath}
															displayLabel={
																item.quantity > 1
																	? `${item.displayName} ×${item.quantity}`
																	: item.displayName
															}
														/>
														<span class="arm-tag-mini">Thing of virtue</span>
													</div>
												</td>
												<td>
													<span
														class="arm-muted"
														title="Realm is not tracked on Things of virtue notes"
													>
														—
													</span>
												</td>
												<td class="arm-num-col">
													<span
														class="arm-tabular"
														title="Managed in Things of virtue on the Equipment tab"
													>
														{item.pawns}
													</span>
												</td>
												<td class="arm-num-col">
													<span
														class="arm-muted"
														title="Load is tracked on the Things of virtue row"
													>
														—
													</span>
												</td>
												{isEdit && <td class="arm-action-col" />}
											</tr>
										))}
									</>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
