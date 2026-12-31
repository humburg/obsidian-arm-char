import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type {
	CreationStageId,
	CreationSummary,
} from '../../domain/character/creation-types';
import { formatSigned } from '../../domain/character/rules';
import type {
	CharacterData,
	CharacterIdentity,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { ArmorPickerModal } from '../components/ArmorPickerModal';
import { GearPickerModal } from '../components/GearPickerModal';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { VaultLink } from '../components/VaultLink';
import { WeaponPickerModal } from '../components/WeaponPickerModal';
import { EquipmentReferencesMenu } from '../character/EquipmentReferencesMenu';
import { usePluginContext } from '../context/plugin-context';
import { CreationBudgetBanner } from './CreationBudgetBanner';

export interface FinalTouchesStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	body: string;
	sourcePath: string;
	onUpdate: (nextState: CharacterData) => void;
	onBodyChange: (nextBody: string) => void;
	onJumpToStage: (stage: CreationStageId) => void;
	onFinish: (removeCreationData: boolean) => void;
}

/**
 * Stage 8: Final Touches (Identity, Confidence/Size, Personality Traits, Reputations,
 * Starting Equipment, Concept Notes) and Full Creation Audit before transitioning to Play mode.
 */
export function FinalTouchesStage({
	state,
	derived,
	summary,
	body,
	sourcePath,
	onUpdate,
	onBodyChange,
	onJumpToStage,
	onFinish,
}: FinalTouchesStageProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const [removeBreakdown, setRemoveBreakdown] = useState(false);
	const [isEditingConcept, setIsEditingConcept] = useState(
		body.trim().length === 0,
	);

	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const isMagus = state.characterType === 'Magus';

	const updateIdentity = (patch: Partial<CharacterIdentity>) => {
		onUpdate({
			...state,
			identity: {
				...state.identity,
				...patch,
			},
		});
	};

	const addTrait = (name = '', score = 1) => {
		onUpdate({
			...state,
			personalityTraits: [...state.personalityTraits, { name, score }],
		});
	};

	const updateTrait = (index: number, patch: { name?: string; score?: number }) => {
		onUpdate({
			...state,
			personalityTraits: state.personalityTraits.map((t, idx) =>
				idx === index ? { ...t, ...patch } : t,
			),
		});
	};

	const removeTrait = (index: number) => {
		onUpdate({
			...state,
			personalityTraits: state.personalityTraits.filter((_, idx) => idx !== index),
		});
	};

	const addReputation = () => {
		onUpdate({
			...state,
			reputations: [...state.reputations, { name: '', score: 1, type: 'Local' }],
		});
	};

	const updateReputation = (
		index: number,
		patch: { name?: string; score?: number; type?: string },
	) => {
		onUpdate({
			...state,
			reputations: state.reputations.map((r, idx) =>
				idx === index ? { ...r, ...patch } : r,
			),
		});
	};

	const removeReputation = (index: number) => {
		onUpdate({
			...state,
			reputations: state.reputations.filter((_, idx) => idx !== index),
		});
	};

	const openAddArmor = () => {
		new ArmorPickerModal(
			app,
			referenceIndex,
			(item) => {
				onUpdate({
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

	const openAddWeapon = () => {
		new WeaponPickerModal(
			app,
			referenceIndex,
			(item) => {
				onUpdate({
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

	const openAddGear = () => {
		new GearPickerModal(
			app,
			referenceIndex,
			(item) => {
				onUpdate({
					...state,
					equipment: {
						...state.equipment,
						gear: [
							...state.equipment.gear,
							{ ref: item.ref, quantity: 1, carried: true },
						],
					},
				});
			},
			{ sourcePath },
		).open();
	};

	const grogPackNote = referenceIndex.getEquipmentReference('The Grog Pack');
	const hasGrogPack = state.equipment.gear.some((g) =>
		g.ref.toLowerCase().includes('grog-pack') ||
		g.ref.toLowerCase().includes('grog pack'),
	);

	const addGrogPack = () => {
		const ref = grogPackNote
			? referenceIndex.formatNoteWikilink(grogPackNote)
			: '[[The Grog Pack]]';
		onUpdate({
			...state,
			equipment: {
				...state.equipment,
				gear: [
					...state.equipment.gear,
					{
						ref,
						quantity: 1,
						load: 4,
						carried: true,
						combatDrop: true,
					},
				],
			},
		});
	};

	const auditStages = summary.activeStages.filter((s) => s !== 'final-touches');

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title="Stage 8: Final touches & review"
				subtitle="Add background details, personality traits, and starting equipment, then review your creation checklist before starting play."
				metrics={[
					{
						label: 'Size',
						value: formatSigned(state.size),
					},
					{
						label: 'Confidence',
						value: `${state.confidenceScore} (${state.confidencePoints})`,
					},
					{
						label: 'Soak',
						value: formatSigned(derived.combat.soak),
					},
					{
						label: 'Checks',
						value:
							summary.issues.length === 0
								? 'All clear'
								: `${summary.issues.length} advisory`,
						tone: summary.issues.length === 0 ? 'ok' : 'warn',
					},
				]}
				issues={summary.issuesByStage['final-touches']}
			/>

			<div class="arm-two-col">
				<section class="arm-card">
					<h3 class="arm-section-title">Identity, confidence &amp; size</h3>
					<div class="arm-bio-grid">
						<label class="arm-field">
							<span class="arm-label">Birth name</span>
							<input
								type="text"
								value={state.identity.birthName ?? ''}
								placeholder="Original name"
								onInput={(e) =>
									updateIdentity({
										birthName: (e.target as HTMLInputElement).value || undefined,
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Year born</span>
							<input
								type="number"
								value={state.identity.bornYear ?? ''}
								placeholder="1195"
								onInput={(e) => {
									const text = (e.target as HTMLInputElement).value.trim();
									updateIdentity({
										bornYear: text === '' ? undefined : Math.trunc(Number(text)),
									});
								}}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Gender</span>
							<input
								type="text"
								value={state.identity.gender}
								onInput={(e) =>
									updateIdentity({
										gender: (e.target as HTMLInputElement).value,
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Origin / nationality</span>
							<input
								type="text"
								value={state.identity.origin ?? ''}
								placeholder="e.g. Normandy"
								onInput={(e) =>
									updateIdentity({
										origin: (e.target as HTMLInputElement).value || undefined,
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Religion</span>
							<input
								type="text"
								value={state.identity.religion ?? ''}
								placeholder="e.g. Christian"
								onInput={(e) =>
									updateIdentity({
										religion: (e.target as HTMLInputElement).value || undefined,
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Covenant</span>
							<input
								type="text"
								value={state.covenant}
								placeholder="[[Covenant]]"
								onInput={(e) =>
									onUpdate({
										...state,
										covenant: (e.target as HTMLInputElement).value,
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Saga</span>
							<input
								type="text"
								value={state.identity.saga ?? ''}
								placeholder="Saga name"
								onInput={(e) =>
									updateIdentity({
										saga: (e.target as HTMLInputElement).value || undefined,
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Player</span>
							<input
								type="text"
								value={state.identity.player ?? ''}
								placeholder="Player name"
								onInput={(e) =>
									updateIdentity({
										player: (e.target as HTMLInputElement).value || undefined,
									})
								}
							/>
						</label>
						{isMagus && (
							<>
								<label class="arm-field">
									<span class="arm-label">Parens</span>
									<input
										type="text"
										value={state.identity.parens}
										placeholder="[[Parens]]"
										onInput={(e) =>
											updateIdentity({
												parens: (e.target as HTMLInputElement).value,
											})
										}
									/>
								</label>
								<label class="arm-field">
									<span class="arm-label">Wizard&apos;s sigil</span>
									<input
										type="text"
										value={state.identity.sigil}
										placeholder="Signature sensory effect"
										onInput={(e) =>
											updateIdentity({
												sigil: (e.target as HTMLInputElement).value,
											})
										}
									/>
								</label>
								<label class="arm-field">
									<span class="arm-label">Laboratory</span>
									<input
										type="text"
										value={state.laboratory}
										placeholder="[[Laboratory]]"
										onInput={(e) =>
											onUpdate({
												...state,
												laboratory: (e.target as HTMLInputElement).value,
											})
										}
									/>
								</label>
							</>
						)}
						<label class="arm-field">
							<span class="arm-label">Size</span>
							<input
								type="number"
								value={state.size}
								onInput={(e) =>
									onUpdate({
										...state,
										size: Math.trunc(
											Number((e.target as HTMLInputElement).value) || 0,
										),
										creation: {
											...creation,
											manualSizeOverride: true,
										},
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Confidence score</span>
							<input
								type="number"
								min={0}
								value={state.confidenceScore}
								onInput={(e) =>
									onUpdate({
										...state,
										confidenceScore: Math.max(
											0,
											Math.trunc(
												Number((e.target as HTMLInputElement).value) || 0,
											),
										),
										creation: {
											...creation,
											manualConfidenceOverride: true,
										},
									})
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Confidence points</span>
							<input
								type="number"
								min={0}
								value={state.confidencePoints}
								onInput={(e) =>
									onUpdate({
										...state,
										confidencePoints: Math.max(
											0,
											Math.trunc(
												Number((e.target as HTMLInputElement).value) || 0,
											),
										),
										creation: {
											...creation,
											manualConfidenceOverride: true,
										},
									})
								}
							/>
						</label>
					</div>
				</section>

				<div class="arm-col-stack">
					<section class="arm-card">
						<div class="arm-section-header">
							<h3 class="arm-section-title">Personality traits</h3>
							<div class="arm-header-controls">
								{state.characterType === 'Grog' &&
									!state.personalityTraits.some((t) =>
										t.name.toLowerCase().includes('loyal'),
									) && (
										<button
											type="button"
											class="arm-small-btn"
											onClick={() => addTrait('Loyal', 2)}
										>
											+ Loyal +2
										</button>
									)}
								<button
									type="button"
									class="arm-small-btn"
									onClick={() => addTrait()}
								>
									+ Add trait
								</button>
							</div>
						</div>
						{state.personalityTraits.length === 0 ? (
							<p class="arm-empty-hint">
								Add 1–3 defining personality traits (from −3 to +3).
							</p>
						) : (
							<div class="arm-creation-form">
								{state.personalityTraits.map((trait, idx) => (
									<div key={`pt-${idx}`} class="arm-vf-edit-row">
										<input
											type="text"
											class="arm-inline-input"
											placeholder="Trait (e.g. Brave, Curious)"
											value={trait.name}
											onInput={(e) =>
												updateTrait(idx, {
													name: (e.target as HTMLInputElement).value,
												})
											}
										/>
										<input
											type="number"
											min={-3}
											max={3}
											class="arm-num-input"
											aria-label="Trait score"
											value={trait.score}
											onInput={(e) =>
												updateTrait(idx, {
													score: Math.trunc(
														Number((e.target as HTMLInputElement).value) || 0,
													),
												})
											}
										/>
										<button
											type="button"
											class="arm-icon-btn arm-remove-btn"
											aria-label="Remove trait"
											onClick={() => removeTrait(idx)}
										>
											×
										</button>
									</div>
								))}
							</div>
						)}
					</section>

					<section class="arm-card">
						<div class="arm-section-header">
							<h3 class="arm-section-title">Reputations</h3>
							<button
								type="button"
								class="arm-small-btn"
								onClick={addReputation}
							>
								+ Add reputation
							</button>
						</div>
						{state.reputations.length === 0 ? (
							<p class="arm-empty-hint">Optional starting reputations.</p>
						) : (
							<div class="arm-creation-form">
								{state.reputations.map((rep, idx) => (
									<div key={`rep-${idx}`} class="arm-vf-edit-row">
										<input
											type="text"
											class="arm-inline-input"
											placeholder="Reputation"
											value={rep.name}
											onInput={(e) =>
												updateReputation(idx, {
													name: (e.target as HTMLInputElement).value,
												})
											}
										/>
										<input
											type="text"
											class="arm-inline-input"
											placeholder="Type (Local, Hermetic)"
											value={rep.type}
											onInput={(e) =>
												updateReputation(idx, {
													type: (e.target as HTMLInputElement).value,
												})
											}
										/>
										<input
											type="number"
											class="arm-num-input"
											aria-label="Reputation score"
											value={rep.score}
											onInput={(e) =>
												updateReputation(idx, {
													score: Math.trunc(
														Number((e.target as HTMLInputElement).value) || 0,
													),
												})
											}
										/>
										<button
											type="button"
											class="arm-icon-btn arm-remove-btn"
											aria-label="Remove reputation"
											onClick={() => removeReputation(idx)}
										>
											×
										</button>
									</div>
								))}
							</div>
						)}
					</section>

					<section class="arm-card">
						<div class="arm-section-header">
							<h3 class="arm-section-title">Starting equipment</h3>
							<div class="arm-header-controls">
								<button
									type="button"
									class="arm-small-btn"
									onClick={openAddWeapon}
								>
									+ Weapon
								</button>
								<button
									type="button"
									class="arm-small-btn"
									onClick={openAddArmor}
								>
									+ Armor
								</button>
								<button
									type="button"
									class="arm-small-btn"
									onClick={openAddGear}
								>
									+ Gear
								</button>
								{!hasGrogPack && (
									<button
										type="button"
										class="arm-small-btn"
										title="Add The Grog Pack (Load 4, droppable in combat)"
										onClick={addGrogPack}
									>
										+ Grog pack
									</button>
								)}
								<EquipmentReferencesMenu sourcePath={sourcePath} />
							</div>
						</div>
						{derived.weapons.length === 0 &&
						derived.armor.length === 0 &&
						derived.gear.length === 0 ? (
							<p class="arm-empty-hint">
								Optional starting weapons, armor, and gear (can also be edited
								later on the Equipment or Combat &amp; social tabs).
							</p>
						) : (
							<ul class="arm-vf-list">
								{derived.weapons.map((w) => (
									<li key={`w-${w.index}`} class="arm-vf-item">
										<div class="arm-vf-main">
											<VaultLink
												linkRef={w.ref}
												sourcePath={sourcePath}
												displayLabel={w.displayName}
											/>
											<span class="arm-pill arm-pill-subtle">Weapon</span>
											{w.specialtyBonus > 0 && (
												<span
													class="arm-tag-mini"
													title={`${w.abilityName} speciality${w.abilitySpecialty ? `: ${w.abilitySpecialty}` : ''} (+1 Atk and Dfn)`}
												>
													Spec +1
												</span>
											)}
											<button
												type="button"
												class="arm-icon-btn arm-remove-btn"
												aria-label={`Remove ${w.displayName}`}
												onClick={() =>
													onUpdate({
														...state,
														equipment: {
															...state.equipment,
															weapons: state.equipment.weapons.filter(
																(_, idx) => idx !== w.index,
															),
														},
													})
												}
											>
												×
											</button>
										</div>
									</li>
								))}
								{derived.armor.map((a) => (
									<li key={`a-${a.index}`} class="arm-vf-item">
										<div class="arm-vf-main">
											<VaultLink
												linkRef={a.ref}
												sourcePath={sourcePath}
												displayLabel={a.displayName}
											/>
											<span class="arm-pill arm-pill-subtle">
												{a.armorType !== 'Body Armor'
													? a.armorType
													: `Armor (${a.effectiveCoverage})`}
											</span>
											<button
												type="button"
												class="arm-icon-btn arm-remove-btn"
												aria-label={`Remove ${a.displayName}`}
												onClick={() =>
													onUpdate({
														...state,
														equipment: {
															...state.equipment,
															armor: state.equipment.armor.filter(
																(_, idx) => idx !== a.index,
															),
														},
													})
												}
											>
												×
											</button>
										</div>
									</li>
								))}
								{derived.gear.map((g) => (
									<li key={`g-${g.index}`} class="arm-vf-item">
										<div class="arm-vf-main">
											<VaultLink
												linkRef={g.ref}
												sourcePath={sourcePath}
												displayLabel={g.displayName}
											/>
											<span class="arm-pill arm-pill-subtle">
												{g.subtypeLabel}
												{g.combatDrop ? ' · Drop' : ''}
											</span>
											<button
												type="button"
												class="arm-icon-btn arm-remove-btn"
												aria-label={`Remove ${g.displayName}`}
												onClick={() =>
													onUpdate({
														...state,
														equipment: {
															...state.equipment,
															gear: state.equipment.gear.filter(
																(_, idx) => idx !== g.index,
															),
														},
													})
												}
											>
												×
											</button>
										</div>
									</li>
								))}
							</ul>
						)}
					</section>
				</div>
			</div>

			<section class="arm-card">
				<div class="arm-section-header">
					<h3 class="arm-section-title">Character concept notes</h3>
					<div
						class="arm-notes-controls"
						role="group"
						aria-label="Concept notes view mode"
					>
						<button
							type="button"
							class={`arm-small-btn ${isEditingConcept ? 'is-active' : ''}`}
							aria-pressed={isEditingConcept}
							onClick={() => setIsEditingConcept(true)}
						>
							Edit
						</button>
						<button
							type="button"
							class={`arm-small-btn ${!isEditingConcept ? 'is-active' : ''}`}
							aria-pressed={!isEditingConcept}
							onClick={() => setIsEditingConcept(false)}
						>
							Preview
						</button>
					</div>
				</div>

				{isEditingConcept ? (
					<div class="arm-creation-form">
						<textarea
							rows={5}
							class="arm-textarea"
							aria-label="Character concept notes"
							placeholder="Describe your character concept, background, goals, and story hooks..."
							value={body}
							spellcheck={true}
							onInput={(e) =>
								onBodyChange((e.target as HTMLTextAreaElement).value)
							}
						/>
						<span class="arm-tiny arm-muted">
							Stored directly in the note body below the <code>arm-data</code>{' '}
							block (supports Markdown and <code>[[wikilinks]]</code>).
						</span>
					</div>
				) : body.trim().length > 0 ? (
					<MarkdownPreview
						markdown={body}
						sourcePath={sourcePath}
						className="arm-notes-preview"
					/>
				) : (
					<p class="arm-empty-hint">
						No concept notes entered yet. Select <strong>Edit</strong> or return
						to Stage 1 to add concept notes.
					</p>
				)}
			</section>

			<section class="arm-card">
				<h3 class="arm-section-title">Creation audit &amp; complete</h3>
				<div class="arm-audit-grid">
					{auditStages.map((stageId) => {
						const info = summary.stageStatuses[stageId];
						return (
							<button
								key={stageId}
								type="button"
								class="arm-audit-item"
								onClick={() => onJumpToStage(stageId)}
							>
								<span>{info.label}</span>
								<span
									class={`arm-pill ${
										info.status === 'complete'
											? 'arm-pill-free'
											: info.status === 'warning'
												? 'arm-pill-warn'
												: 'arm-pill-subtle'
									}`}
								>
									{info.badgeText}
								</span>
							</button>
						);
					})}
				</div>

				{summary.issues.length > 0 && (
					<div class="arm-note-block">
						<span class="arm-label">
							All advisory checks ({summary.issues.length})
						</span>
						<ul class="arm-spont-issues arm-spont-issues-warn arm-creation-issues">
							{summary.issues.map((issue) => (
								<li key={`${issue.stage}-${issue.code}`}>
									<strong>{summary.stageStatuses[issue.stage].shortLabel}:</strong>{' '}
									{issue.message}
								</li>
							))}
						</ul>
					</div>
				)}

				<div class="arm-creation-footer">
					<label class="arm-toggle-label">
						<input
							type="checkbox"
							checked={removeBreakdown}
							onChange={(e) =>
								setRemoveBreakdown((e.target as HTMLInputElement).checked)
							}
						/>
						<span>
							Remove creation stage breakdown from note (keeps final sheet YAML
							minimal)
						</span>
					</label>

					<button
						type="button"
						class="mod-cta"
						onClick={() => onFinish(removeBreakdown)}
					>
						Finish creation &amp; open Play mode
					</button>
				</div>
			</section>
		</div>
	);
}
