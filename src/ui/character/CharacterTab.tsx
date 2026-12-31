import type { JSX } from 'preact';
import {
	formatGroupAbilityRef,
	resolveAbilityGroupTemplate,
} from '../../domain/character/ability-groups';
import {
	CHARACTERISTIC_META,
	formatSigned,
} from '../../domain/character/rules';
import type {
	AbilityEntry,
	CharacterData,
	CharacterIdentity,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import {
	REALM_ALIGNMENTS,
	type CharacteristicKey,
} from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { AbilityNameCell } from '../components/AbilityNameCell';
import { AbilityPickerModal } from '../components/AbilityPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { VirtuesFlawsSection } from './VirtuesFlawsSection';

export interface CharacterTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
}

interface BioFieldSpec {
	key: keyof CharacterIdentity;
	label: string;
	placeholder?: string;
	isLink?: boolean;
	isNumber?: boolean;
	options?: readonly string[];
	magusOnly?: boolean;
}

const BIO_FIELDS: readonly BioFieldSpec[] = [
	{ key: 'birthName', label: 'Birth name', placeholder: 'Original name' },
	{ key: 'bornYear', label: 'Year born', placeholder: '1195', isNumber: true },
	{ key: 'gender', label: 'Gender' },
	{ key: 'origin', label: 'Origin / nationality', placeholder: 'e.g. Normandy' },
	{ key: 'religion', label: 'Religion', placeholder: 'e.g. Christian' },
	{
		key: 'realmAlignment',
		label: 'Realm alignment',
		options: REALM_ALIGNMENTS,
	},
	{ key: 'title', label: 'Title / profession' },
	{
		key: 'appearance',
		label: 'Appearance',
		placeholder: 'Height, weight, hair, eyes, handedness',
	},
	{
		key: 'sigil',
		label: "Wizard's sigil",
		placeholder: 'Signature sensory effect',
		magusOnly: true,
	},
	{
		key: 'parens',
		label: 'Parens',
		placeholder: '[[Parens]]',
		isLink: true,
		magusOnly: true,
	},
	{
		key: 'covenantOfApprenticeship',
		label: 'Covenant of apprenticeship',
		placeholder: "[[Parens' Covenant]]",
		isLink: true,
		magusOnly: true,
	},
];

/**
 * Tab 1 (mirrors Page 1 of the official sheet):
 * Column 1: Characteristics, Virtues & Flaws, Decrepitude & Warping.
 * Column 2: Optional Identity & background, and Abilities.
 */
export function CharacterTab({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: CharacterTabProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const isEdit = mode === 'edit';
	const isMagus = state.characterType === 'Magus';

	const hasAnyDescription = CHARACTERISTIC_META.some((meta) =>
		Boolean(state.characteristics[meta.key].description?.trim()),
	);
	const hasAnyAgingPoints = CHARACTERISTIC_META.some(
		(meta) => state.characteristics[meta.key].agingPoints > 0,
	);

	const updateCharacteristic = (
		key: CharacteristicKey,
		patch: Partial<CharacterData['characteristics'][CharacteristicKey]>,
	) => {
		onChange({
			...state,
			characteristics: {
				...state.characteristics,
				[key]: {
					...state.characteristics[key],
					...patch,
				},
			},
		});
	};

	const updateAbility = (index: number, patch: Partial<AbilityEntry>) => {
		const next = state.abilities.map((entry, idx) =>
			idx === index ? { ...entry, ...patch } : entry,
		);
		onChange({ ...state, abilities: next });
	};

	const updateAbilityDetail = (index: number, nextDetail: string) => {
		const entry = state.abilities[index];
		if (!entry) {
			return;
		}
		const refNote = referenceIndex.getAbility(entry.ref);
		const template = resolveAbilityGroupTemplate(entry.ref, refNote);
		const nextRef = template
			? formatGroupAbilityRef(refNote, template, nextDetail, entry.ref)
			: entry.ref;
		updateAbility(index, {
			ref: nextRef,
			detail: nextDetail.length > 0 ? nextDetail : undefined,
		});
	};

	const removeAbility = (index: number) => {
		onChange({
			...state,
			abilities: state.abilities.filter((_, idx) => idx !== index),
		});
	};

	const openAddAbility = () => {
		new AbilityPickerModal(
			app,
			referenceIndex,
			(item) => {
				onChange({
					...state,
					abilities: [
						...state.abilities,
						{
							ref: item.ref,
							...(item.detail ? { detail: item.detail } : {}),
							xp: 5,
						},
					],
				});
			},
			{
				sourcePath,
				lordsOfMenCrossbows: settings.optionalRules.lordsOfMen.crossbows,
			},
		).open();
	};

	const updateStatus = (patch: Partial<CharacterData['status']>) => {
		onChange({
			...state,
			status: {
				...state.status,
				...patch,
			},
		});
	};

	const updateIdentity = (patch: Partial<CharacterIdentity>) => {
		onChange({
			...state,
			identity: {
				...state.identity,
				...patch,
			},
		});
	};

	const visibleBioFields = BIO_FIELDS.filter((spec) => {
		if (spec.magusOnly && !isMagus) {
			return false;
		}
		if (isEdit) {
			return true;
		}
		const val = state.identity[spec.key];
		if (typeof val === 'number') {
			return Number.isFinite(val);
		}
		return typeof val === 'string' && val.trim().length > 0;
	});

	const showAgingEffects = isEdit || Boolean(state.status.agingEffects?.trim());
	const showWarpingEffects =
		isEdit || Boolean(state.status.warpingEffects?.trim());

	return (
		<div class="arm-two-col">
			<div class="arm-col-stack">
				<section class="arm-card">
					<h2 class="arm-section-title">Characteristics</h2>
					<table class="arm-table arm-char-table">
						<thead>
							<tr>
								<th>Characteristic</th>
								{(isEdit || hasAnyDescription) && <th>Description</th>}
								<th class="arm-num-col">Score</th>
								{(isEdit || hasAnyAgingPoints) && (
									<th class="arm-num-col" title="Aging points">
										Aging
									</th>
								)}
							</tr>
						</thead>
						<tbody>
							{CHARACTERISTIC_META.map((meta) => {
								const entry = state.characteristics[meta.key];
								const derivedChar = derived.characteristics[meta.key];
								const modTitle =
									derivedChar.virtueFlawBonus !== 0
										? `${formatSigned(derivedChar.baseScore)} base ${
												derivedChar.virtueFlawBonus > 0
													? `+ ${derivedChar.virtueFlawBonus} Great Characteristic`
													: `− ${Math.abs(derivedChar.virtueFlawBonus)} Poor Characteristic`
											}`
										: undefined;
								return (
									<tr key={meta.key}>
										<td class="arm-char-name">
											<span class="arm-char-label-wrap">
												<span>{meta.label}</span>
												{derivedChar.virtueFlawBonus !== 0 && (
													<span class="arm-tag-mini" title={modTitle}>
														{formatSigned(derivedChar.virtueFlawBonus)}
													</span>
												)}
												{meta.key === 'per' &&
													derived.combat.helmetPerceptionPenalty < 0 && (
														<span
															class="arm-tag-mini arm-tag-warn"
															title={`Advisory: equipped helmet imposes ${derived.combat.helmetPerceptionPenalty} Perception penalty (not subtracted from score).`}
														>
															Helmet {derived.combat.helmetPerceptionPenalty}
														</span>
													)}
											</span>
											<span class="arm-char-abbr">{meta.abbr}</span>
										</td>
										{(isEdit || hasAnyDescription) && (
											<td>
												{isEdit ? (
													<input
														type="text"
														class="arm-table-input"
														aria-label={`${meta.label} description`}
														value={entry.description ?? ''}
														placeholder="Optional"
														onInput={(e) =>
															updateCharacteristic(meta.key, {
																description:
																	(e.target as HTMLInputElement).value ||
																	undefined,
															})
														}
													/>
												) : (
													<span class="arm-muted">
														{entry.description?.trim() ?? ''}
													</span>
												)}
											</td>
										)}
										<td class="arm-num-col">
											{isEdit ? (
												<input
													type="number"
													class="arm-num-input"
													aria-label={`${meta.label} score`}
													value={entry.score}
													onInput={(e) =>
														updateCharacteristic(meta.key, {
															score:
																Number((e.target as HTMLInputElement).value) ||
																0,
														})
													}
												/>
											) : (
												<span class="arm-score-cell" title={modTitle}>
													{formatSigned(derivedChar.effectiveScore)}
												</span>
											)}
										</td>
										{(isEdit || hasAnyAgingPoints) && (
											<td class="arm-num-col">
												{isEdit ? (
													<input
														type="number"
														min={0}
														class="arm-num-input"
														aria-label={`${meta.label} aging points`}
														value={entry.agingPoints}
														onInput={(e) =>
															updateCharacteristic(meta.key, {
																agingPoints: Math.max(
																	0,
																	Number(
																		(e.target as HTMLInputElement).value,
																	) || 0,
																),
															})
														}
													/>
												) : (
													<span class="arm-muted">
														{entry.agingPoints > 0 ? entry.agingPoints : ''}
													</span>
												)}
											</td>
										)}
									</tr>
								);
							})}
						</tbody>
					</table>
				</section>

				<VirtuesFlawsSection
					state={state}
					derived={derived}
					mode={mode}
					sourcePath={sourcePath}
					onChange={onChange}
				/>

				<section class="arm-card">
					<h2 class="arm-section-title">Decrepitude &amp; warping</h2>
					<div class="arm-dual-status-grid">
						<div class="arm-status-panel">
							<div class="arm-status-panel-head">
								<span class="arm-subsection-title">Decrepitude</span>
								<span class="arm-score-badge">{derived.decrepitudeScore}</span>
							</div>
							<div class="arm-xp-row">
								<span class="arm-label">Points</span>
								{isEdit ? (
									<input
										type="number"
										min={0}
										class="arm-num-input"
										aria-label="Decrepitude points"
										value={state.status.decrepitudeXp}
										onInput={(e) =>
											updateStatus({
												decrepitudeXp: Math.max(
													0,
													Number((e.target as HTMLInputElement).value) || 0,
												),
											})
										}
									/>
								) : (
									<div class="arm-xp-live">
										<span class="arm-tabular">
											{state.status.decrepitudeXp}
										</span>
										<button
											type="button"
											class="arm-icon-btn"
											title="Add 1 decrepitude point"
											aria-label="Add 1 decrepitude point"
											onClick={() =>
												updateStatus({
													decrepitudeXp: state.status.decrepitudeXp + 1,
												})
											}
										>
											+1
										</button>
									</div>
								)}
								<span class="arm-muted arm-tiny">
									({derived.decrepitudeXpToNext} to next)
								</span>
							</div>
							{showAgingEffects && (
								<div class="arm-note-block">
									<span class="arm-label">Effects of aging</span>
									{isEdit ? (
										<textarea
											rows={2}
											class="arm-textarea"
											value={state.status.agingEffects ?? ''}
											placeholder="Optional aging effects"
											onInput={(e) =>
												updateStatus({
													agingEffects:
														(e.target as HTMLTextAreaElement).value ||
														undefined,
												})
											}
										/>
									) : (
										<p class="arm-note-text">{state.status.agingEffects}</p>
									)}
								</div>
							)}
						</div>

						<div class="arm-status-panel">
							<div class="arm-status-panel-head">
								<span class="arm-subsection-title">Warping</span>
								<span class="arm-score-badge">{derived.warpingScore}</span>
							</div>
							<div class="arm-xp-row">
								<span class="arm-label">Points</span>
								{isEdit ? (
									<input
										type="number"
										min={0}
										class="arm-num-input"
										aria-label="Warping points"
										value={state.status.warpingXp}
										onInput={(e) =>
											updateStatus({
												warpingXp: Math.max(
													0,
													Number((e.target as HTMLInputElement).value) || 0,
												),
											})
										}
									/>
								) : (
									<div class="arm-xp-live">
										<span class="arm-tabular">{state.status.warpingXp}</span>
										<button
											type="button"
											class="arm-icon-btn"
											title="Add 1 warping point"
											aria-label="Add 1 warping point"
											onClick={() =>
												updateStatus({
													warpingXp: state.status.warpingXp + 1,
												})
											}
										>
											+1
										</button>
									</div>
								)}
								<span class="arm-muted arm-tiny">
									({derived.warpingXpToNext} to next)
								</span>
							</div>
							{showWarpingEffects && (
								<div class="arm-note-block">
									<span class="arm-label">Effects of warping</span>
									{isEdit ? (
										<textarea
											rows={2}
											class="arm-textarea"
											value={state.status.warpingEffects ?? ''}
											placeholder="Optional warping effects"
											onInput={(e) =>
												updateStatus({
													warpingEffects:
														(e.target as HTMLTextAreaElement).value ||
														undefined,
												})
											}
										/>
									) : (
										<p class="arm-note-text">{state.status.warpingEffects}</p>
									)}
								</div>
							)}
						</div>
					</div>
				</section>
			</div>

			<div class="arm-col-stack">
				{visibleBioFields.length > 0 && (
					<section class="arm-card">
						<h2 class="arm-section-title">Identity &amp; background</h2>
						<div class="arm-bio-grid">
							{visibleBioFields.map((spec) => {
								const rawVal = state.identity[spec.key];
								const strVal =
									typeof rawVal === 'number' ? String(rawVal) : (rawVal ?? '');
								return (
									<div key={spec.key} class="arm-field">
										<span class="arm-label">{spec.label}</span>
										{isEdit ? (
											spec.options ? (
												<select
													class="arm-inline-select"
													aria-label={spec.label}
													value={strVal}
													onChange={(e) => {
														const val = (e.target as HTMLSelectElement).value;
														updateIdentity({
															[spec.key]: val,
														});
													}}
												>
													{spec.options.map((opt) => (
														<option key={opt} value={opt}>
															{opt}
														</option>
													))}
												</select>
											) : spec.isNumber ? (
												<input
													type="number"
													value={rawVal ?? ''}
													placeholder={spec.placeholder}
													onInput={(e) => {
														const text = (
															e.target as HTMLInputElement
														).value.trim();
														updateIdentity({
															[spec.key]:
																text === '' ? undefined : Number(text),
														});
													}}
												/>
											) : (
												<input
													type="text"
													value={strVal}
													placeholder={spec.placeholder}
													onInput={(e) => {
														const val = (e.target as HTMLInputElement).value;
														updateIdentity({
															[spec.key]:
																spec.key === 'gender' ||
																spec.key === 'parens' ||
																spec.key === 'sigil'
																	? val
																	: val || undefined,
														});
													}}
												/>
											)
										) : spec.isLink && strVal ? (
											<VaultLink linkRef={strVal} sourcePath={sourcePath} />
										) : (
											<span class="arm-field-value">{strVal}</span>
										)}
									</div>
								);
							})}
						</div>
					</section>
				)}

				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Abilities</h2>
						{isEdit && (
							<button
								type="button"
								class="arm-small-btn"
								onClick={openAddAbility}
							>
								+ Add ability
							</button>
						)}
					</div>

					{derived.abilities.length === 0 ? (
						<p class="arm-empty-hint">
							No abilities added yet
							{isEdit ? '.' : '—switch to edit mode to add.'}
						</p>
					) : (
						<div class="arm-table-wrap">
							<table class="arm-table arm-abilities-table">
								<thead>
									<tr>
										<th class="arm-num-col">Exp</th>
										<th>Ability</th>
										<th>Speciality</th>
										<th class="arm-num-col">Score</th>
										{isEdit && <th class="arm-action-col" />}
									</tr>
								</thead>
								<tbody>
									{derived.abilities.map((ab) => {
										const listId = `arm-spec-${ab.index}`;
										return (
											<tr key={`ab-${ab.index}`}>
												<td class="arm-num-col">
													{isEdit ? (
														<input
															type="number"
															min={0}
															class="arm-num-input"
															aria-label={`${ab.displayName} XP`}
															value={ab.xp}
															onInput={(e) =>
																updateAbility(ab.index, {
																	xp: Math.max(
																		0,
																		Number(
																			(e.target as HTMLInputElement).value,
																		) || 0,
																	),
																})
															}
														/>
													) : (
														<span
															class="arm-xp-cell"
															title={`${ab.xpToNext} XP to next score`}
														>
															{ab.xp}
														</span>
													)}
												</td>
												<td>
													<div class="arm-ability-cell">
														<AbilityNameCell
															linkRef={ab.ref}
															displayName={ab.displayName}
															baseName={ab.baseName}
															groupTemplate={ab.groupTemplate}
															detail={ab.detail}
															isEdit={isEdit}
															sourcePath={sourcePath}
															onDetailChange={(nextDetail) =>
																updateAbilityDetail(ab.index, nextDetail)
															}
														/>
														{ab.hasAffinity && (
															<span
																class="arm-tag-mini"
																title="Affinity (1.5x XP)"
															>
																Aff
															</span>
														)}
														{ab.puissantBonus > 0 && (
															<span
																class="arm-tag-mini"
																title={`Puissant (+${ab.puissantBonus})`}
															>
																+{ab.puissantBonus}
															</span>
														)}
														{ab.gearBonuses.length > 0 && (
															<span
																class="arm-tag-mini arm-tag-gear"
																title={`Carried gear assistance (only one bonus applies per roll):\n${ab.gearBonuses
																	.map((g) => {
																		const spec = g.specialty
																			? ` (${g.specialty})`
																			: '';
																		const note = g.bonusNote
																			? `: ${g.bonusNote}`
																			: g.assistance
																				? `: ${g.assistance}`
																				: '';
																		return `• ${g.displayName}${spec}${note}`;
																	})
																	.join('\n')}`}
															>
																{ab.gearBonuses.some(
																	(g) => g.assistance === 'Major',
																)
																	? '−3 EF'
																	: ab.gearBonuses.some(
																				(g) => g.assistance === 'Minor',
																		  )
																		? '−1 EF'
																		: 'Gear'}
															</span>
														)}
													</div>
												</td>
												<td>
													{isEdit ? (
														<>
															<input
																type="text"
																class="arm-table-input"
																list={
																	ab.suggestedSpecialties.length > 0
																		? listId
																		: undefined
																}
																aria-label={`${ab.displayName} speciality`}
																value={ab.specialty ?? ''}
																placeholder="Speciality"
																onInput={(e) =>
																	updateAbility(ab.index, {
																		specialty:
																			(e.target as HTMLInputElement).value ||
																			undefined,
																	})
																}
															/>
															{ab.suggestedSpecialties.length > 0 && (
																<datalist id={listId}>
																	{ab.suggestedSpecialties.map((s) => (
																		<option key={s} value={s} />
																	))}
																</datalist>
															)}
														</>
													) : (
														<span class="arm-muted">
															{ab.specialty ?? ''}
														</span>
													)}
												</td>
												<td class="arm-num-col">
													<span
														class="arm-score-cell"
														title={
															ab.puissantBonus > 0
																? `${ab.baseScore} base + ${ab.puissantBonus} Puissant`
																: `${ab.xpToNext} XP to next`
														}
													>
														{isEdit ? (
															<>
																{ab.baseScore}
																{ab.puissantBonus > 0 && (
																	<span class="arm-bonus-inline">
																		+{ab.puissantBonus}
																	</span>
																)}
															</>
														) : (
															ab.effectiveScore
														)}
													</span>
												</td>
												{isEdit && (
													<td class="arm-action-col">
														<button
															type="button"
															class="arm-icon-btn arm-remove-btn"
															aria-label={`Remove ${ab.displayName}`}
															onClick={() => removeAbility(ab.index)}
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
			</div>
		</div>
	);
}
