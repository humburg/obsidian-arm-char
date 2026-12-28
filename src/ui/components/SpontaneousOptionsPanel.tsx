import type { JSX } from 'preact';
import { formatSigned } from '../../domain/character/rules';
import {
	CEREMONIAL_PROP_OPTIONS,
	CEREMONIAL_SPACE_OPTIONS,
	GESTURES_OPTIONS,
	WORDS_OPTIONS,
	type CeremonialSpaceId,
	type GesturesOptionId,
	type SpontaneousCastingContext,
	type SpontaneousCastingMode,
	type SpontaneousSpellDesign,
	type WordsOptionId,
} from '../../domain/character/spontaneous';
import type { Form, Technique } from '../../domain/shared/types';
import { RequisitesChipPicker } from './RequisitesChipPicker';

export interface SpontaneousOptionsPanelProps {
	context: SpontaneousCastingContext;
	design: SpontaneousSpellDesign;
	castingMode: SpontaneousCastingMode;
	words: WordsOptionId;
	gestures: GesturesOptionId;
	techniqueRequisites: readonly Technique[];
	formRequisites: readonly Form[];
	techniqueVisPawns: number;
	formVisPawns: number;
	ceremonialPropBonus: number;
	ceremonialSpace: CeremonialSpaceId;
	applyMagicalFocus: boolean;
	selectedPotentIndex: number;
	applyCyclicPositive: boolean;
	applyCyclicNegative: boolean;
	applySpecialCircumstances: boolean;
	applyDeleteriousCircumstances: boolean;
	similarSpellMagnitude: number;
	desiredPenetration: number;
	penetrationMultiplier: number;
	isForeignRegio: boolean;
	onCastingModeChange: (mode: SpontaneousCastingMode) => void;
	onWordsChange: (words: WordsOptionId) => void;
	onGesturesChange: (gestures: GesturesOptionId) => void;
	onToggleTechniqueRequisite: (tech: Technique) => void;
	onToggleFormRequisite: (form: Form) => void;
	onTechniqueVisChange: (pawns: number) => void;
	onFormVisChange: (pawns: number) => void;
	onCeremonialPropChange: (bonus: number) => void;
	onCeremonialSpaceChange: (space: CeremonialSpaceId) => void;
	onToggleMagicalFocus: (next: boolean) => void;
	onSelectPotentIndex: (index: number) => void;
	onToggleCyclicPositive: (next: boolean) => void;
	onToggleCyclicNegative: (next: boolean) => void;
	onToggleSpecialCircumstances: (next: boolean) => void;
	onToggleDeleteriousCircumstances: (next: boolean) => void;
	onSimilarSpellMagnitudeChange: (mag: number) => void;
	onDesiredPenetrationChange: (pen: number) => void;
	onPenetrationMultiplierChange: (mult: number) => void;
	onToggleForeignRegio: (next: boolean) => void;
}

/**
 * Casting options panel for the spontaneous spell designer:
 * Casting mode (Standard / Fast Cast / Ceremonial), Words & Gestures, Requisites,
 * Raw Vis, Ceremonial props & space, Virtue/Flaw toggles, and Penetration/Regio.
 */
export function SpontaneousOptionsPanel({
	context,
	design,
	castingMode,
	words,
	gestures,
	techniqueRequisites,
	formRequisites,
	techniqueVisPawns,
	formVisPawns,
	ceremonialPropBonus,
	ceremonialSpace,
	applyMagicalFocus,
	selectedPotentIndex,
	applyCyclicPositive,
	applyCyclicNegative,
	applySpecialCircumstances,
	applyDeleteriousCircumstances,
	similarSpellMagnitude,
	desiredPenetration,
	penetrationMultiplier,
	isForeignRegio,
	onCastingModeChange,
	onWordsChange,
	onGesturesChange,
	onToggleTechniqueRequisite,
	onToggleFormRequisite,
	onTechniqueVisChange,
	onFormVisChange,
	onCeremonialPropChange,
	onCeremonialSpaceChange,
	onToggleMagicalFocus,
	onSelectPotentIndex,
	onToggleCyclicPositive,
	onToggleCyclicNegative,
	onToggleSpecialCircumstances,
	onToggleDeleteriousCircumstances,
	onSimilarSpellMagnitudeChange,
	onDesiredPenetrationChange,
	onPenetrationMultiplierChange,
	onToggleForeignRegio,
}: SpontaneousOptionsPanelProps): JSX.Element {
	const traits = context.castingTraits;

	const hasSituationalTraits =
		traits.hasMagicalFocus ||
		traits.potentMagic.length > 0 ||
		traits.cyclicMagicPositive ||
		traits.cyclicMagicNegative ||
		traits.specialCircumstances ||
		traits.deleteriousCircumstances ||
		traits.spellImprovisation;

	const isFast = design.castingMode === 'fast';
	const isCeremonial = design.castingMode === 'ceremonial';

	const visibleWordsOptions = isFast
		? WORDS_OPTIONS.filter((w) => w.id !== 'loud')
		: WORDS_OPTIONS;
	const visibleGesturesOptions = isFast
		? GESTURES_OPTIONS.filter((g) => g.id !== 'exaggerated')
		: GESTURES_OPTIONS;

	const hasDeftForm = traits.deftForms.includes(context.form);

	return (
		<section class="arm-spont-options">
			<div class="arm-spont-options-row">
				<div class="arm-field">
					<span class="arm-label">Casting mode</span>
					<div
						class="arm-spont-segmented"
						role="group"
						aria-label="Casting mode"
					>
						<button
							type="button"
							class={`arm-small-btn ${castingMode === 'standard' && !traits.ceremonialSpontaneous ? 'is-active' : ''}`}
							disabled={traits.ceremonialSpontaneous}
							title={
								traits.ceremonialSpontaneous
									? 'Ceremonial Spontaneous Magic requires ceremonial casting'
									: 'Normal spontaneous casting'
							}
							onClick={() => onCastingModeChange('standard')}
						>
							Standard
						</button>
						<button
							type="button"
							class={`arm-small-btn ${isFast ? 'is-active' : ''}`}
							disabled={traits.ceremonialSpontaneous}
							title={
								traits.ceremonialSpontaneous
									? 'Ceremonial Spontaneous Magic prevents fast casting'
									: 'Fast cast: −10 Casting Score, +2 botch dice, no vis'
							}
							onClick={() => onCastingModeChange('fast')}
						>
							Fast cast (−10)
						</button>
						<button
							type="button"
							class={`arm-small-btn ${isCeremonial ? 'is-active' : ''}`}
							disabled={!design.canUseCeremonial && !traits.ceremonialSpontaneous}
							title={
								design.canUseCeremonial
									? `Ceremonial: +${context.artesLiberales} AL + ${context.philosophiae} Phil (${design.ceremonialMinutesPerMag} min/mag)`
									: 'Requires XP in Artes Liberales or Philosophiae'
							}
							onClick={() => onCastingModeChange('ceremonial')}
						>
							Ceremonial
						</button>
					</div>
				</div>

				<label class="arm-field">
					<span class="arm-label">
						Words{' '}
						<span class="arm-tiny arm-muted">
							({formatSigned(design.wordsModifier)}
							{design.range.name === 'Voice'
								? `, ${design.effectiveVoiceRangePaces}p`
								: ''}
							)
						</span>
					</span>
					<select
						class="arm-inline-select"
						aria-label="Words"
						disabled={isCeremonial}
						value={design.words}
						onChange={(e) =>
							onWordsChange((e.target as HTMLSelectElement).value as WordsOptionId)
						}
					>
						{isCeremonial ? (
							<option value="loud">Ceremonial (Loud, 50 paces, +0)</option>
						) : (
							visibleWordsOptions.map((opt) => (
								<option key={opt.id} value={opt.id}>
									{opt.label} ({formatSigned(opt.modifier)},{' '}
									{opt.voiceRangePaces}p)
								</option>
							))
						)}
					</select>
				</label>

				<label class="arm-field">
					<span class="arm-label">
						Gestures{' '}
						<span class="arm-tiny arm-muted">
							({formatSigned(design.gesturesModifier)})
						</span>
					</span>
					<select
						class="arm-inline-select"
						aria-label="Gestures"
						disabled={isCeremonial}
						value={design.gestures}
						onChange={(e) =>
							onGesturesChange(
								(e.target as HTMLSelectElement).value as GesturesOptionId,
							)
						}
					>
						{isCeremonial ? (
							<option value="exaggerated">
								Ceremonial (Exaggerated, +0)
							</option>
						) : (
							visibleGesturesOptions.map((opt) => (
								<option key={opt.id} value={opt.id}>
									{opt.label} ({formatSigned(opt.modifier)})
								</option>
							))
						)}
					</select>
				</label>
			</div>

			{(hasDeftForm || traits.quietMagicCount > 0 || traits.subtleMagic) &&
				!isCeremonial && (
					<div class="arm-tiny arm-muted">
						Active voice/gesture traits:{' '}
						{[
							hasDeftForm ? `Deft Form (${context.form})` : null,
							traits.quietMagicCount >= 2
								? 'Quiet Magic (×2)'
								: traits.quietMagicCount === 1
									? 'Quiet Magic'
									: null,
							traits.subtleMagic ? 'Subtle Magic' : null,
						]
							.filter(Boolean)
							.join(' · ')}
					</div>
				)}

			{isCeremonial && (
				<div class="arm-spont-options-row">
					<label class="arm-field">
						<span class="arm-label">Ceremonial props</span>
						<select
							class="arm-inline-select"
							aria-label="Ceremonial props"
							value={ceremonialPropBonus}
							onChange={(e) =>
								onCeremonialPropChange(
									Number((e.target as HTMLSelectElement).value) || 0,
								)
							}
						>
							{CEREMONIAL_PROP_OPTIONS.map((opt) => (
								<option key={opt.bonus} value={opt.bonus}>
									{opt.label}
								</option>
							))}
						</select>
					</label>

					<label class="arm-field">
						<span class="arm-label">
							Prepared space
							{traits.mysticalChoreography ? ' (Mystical Choreography)' : ''}
						</span>
						<select
							class="arm-inline-select"
							aria-label="Prepared space"
							value={ceremonialSpace}
							onChange={(e) =>
								onCeremonialSpaceChange(
									(e.target as HTMLSelectElement).value as CeremonialSpaceId,
								)
							}
						>
							{CEREMONIAL_SPACE_OPTIONS.map((opt) => {
								const mins = traits.mysticalChoreography
									? opt.choreographyMinutesPerMag
									: opt.minutesPerMag;
								const baseLabel = opt.label.replace(/\s*\([^)]+\)$/, '');
								return (
									<option key={opt.id} value={opt.id}>
										{baseLabel} ({mins} min/mag)
									</option>
								);
							})}
						</select>
					</label>
				</div>
			)}

			<div class="arm-spont-options-row">
				<div class="arm-field">
					<span class="arm-label">
						{context.technique} vis{' '}
						<span class="arm-tiny arm-muted">
							(max {design.maxTechniqueVisPawns}, +2/pawn)
						</span>
					</span>
					<div class="arm-spont-mag-control">
						<button
							type="button"
							class="arm-icon-btn"
							aria-label={`Decrease ${context.technique} vis`}
							disabled={isFast || techniqueVisPawns <= 0}
							onClick={() => onTechniqueVisChange(techniqueVisPawns - 1)}
						>
							−
						</button>
						<input
							type="number"
							min={0}
							max={design.maxTechniqueVisPawns}
							class="arm-num-input arm-tabular"
							aria-label={`${context.technique} vis pawns`}
							disabled={isFast}
							value={design.techniqueVisPawns}
							onInput={(e) =>
								onTechniqueVisChange(
									Math.max(
										0,
										Math.min(
											design.maxTechniqueVisPawns,
											Math.trunc(
												Number((e.target as HTMLInputElement).value) || 0,
											),
										),
									),
								)
							}
						/>
						<button
							type="button"
							class="arm-icon-btn"
							aria-label={`Increase ${context.technique} vis`}
							disabled={
								isFast || techniqueVisPawns >= design.maxTechniqueVisPawns
							}
							onClick={() => onTechniqueVisChange(techniqueVisPawns + 1)}
						>
							+
						</button>
					</div>
				</div>

				<div class="arm-field">
					<span class="arm-label">
						{context.form} vis{' '}
						<span class="arm-tiny arm-muted">
							(max {design.maxFormVisPawns}, +2/pawn)
						</span>
					</span>
					<div class="arm-spont-mag-control">
						<button
							type="button"
							class="arm-icon-btn"
							aria-label={`Decrease ${context.form} vis`}
							disabled={isFast || formVisPawns <= 0}
							onClick={() => onFormVisChange(formVisPawns - 1)}
						>
							−
						</button>
						<input
							type="number"
							min={0}
							max={design.maxFormVisPawns}
							class="arm-num-input arm-tabular"
							aria-label={`${context.form} vis pawns`}
							disabled={isFast}
							value={design.formVisPawns}
							onInput={(e) =>
								onFormVisChange(
									Math.max(
										0,
										Math.min(
											design.maxFormVisPawns,
											Math.trunc(
												Number((e.target as HTMLInputElement).value) || 0,
											),
										),
									),
								)
							}
						/>
						<button
							type="button"
							class="arm-icon-btn"
							aria-label={`Increase ${context.form} vis`}
							disabled={isFast || formVisPawns >= design.maxFormVisPawns}
							onClick={() => onFormVisChange(formVisPawns + 1)}
						>
							+
						</button>
					</div>
				</div>

				<label class="arm-field">
					<span class="arm-label">
						Desired penetration{' '}
						<span class="arm-tiny arm-muted">
							(bonus +{design.penetrationBonus})
						</span>
					</span>
					<input
						type="number"
						min={0}
						step={1}
						class="arm-inline-input arm-tabular"
						aria-label="Desired penetration"
						value={desiredPenetration}
						onInput={(e) =>
							onDesiredPenetrationChange(
								Math.max(
									0,
									Math.trunc(Number((e.target as HTMLInputElement).value) || 0),
								),
							)
						}
					/>
				</label>

				<label class="arm-field">
					<span class="arm-label">Penetration mult.</span>
					<select
						class="arm-inline-select"
						aria-label="Penetration multiplier"
						value={penetrationMultiplier}
						onChange={(e) =>
							onPenetrationMultiplierChange(
								Number((e.target as HTMLSelectElement).value) || 1,
							)
						}
					>
						<option value={1}>×1 (base, Pen {context.penetration})</option>
						<option value={2}>×2 (+1 AC/sympathetic)</option>
						<option value={3}>×3 (+2 AC/sympathetic)</option>
						<option value={4}>×4 (+3 AC/sympathetic)</option>
						<option value={5}>×5 (+4 indefinite AC)</option>
						<option value={6}>×6 (+5 combined)</option>
					</select>
				</label>
			</div>

			<RequisitesChipPicker
				primaryTechnique={context.technique}
				primaryForm={context.form}
				arts={context.arts}
				techniqueRequisites={techniqueRequisites}
				formRequisites={formRequisites}
				onToggleTechniqueRequisite={onToggleTechniqueRequisite}
				onToggleFormRequisite={onToggleFormRequisite}
			/>

			{(hasSituationalTraits || design.isForeignAura) && (
				<div class="arm-spont-toggles-row">
					{traits.hasMagicalFocus && (
						<label class="arm-toggle-label">
							<input
								type="checkbox"
								checked={applyMagicalFocus}
								onChange={(e) =>
									onToggleMagicalFocus((e.target as HTMLInputElement).checked)
								}
							/>
							<span>
								Magical focus
								{traits.magicalFocusLabel
									? ` (${traits.magicalFocusLabel})`
									: ''}{' '}
								(+{design.lowestApplicableArt})
							</span>
						</label>
					)}

					{traits.potentMagic.length === 1 && traits.potentMagic[0] && (
						<label class="arm-toggle-label">
							<input
								type="checkbox"
								checked={selectedPotentIndex === 0}
								onChange={(e) =>
									onSelectPotentIndex(
										(e.target as HTMLInputElement).checked ? 0 : -1,
									)
								}
							/>
							<span>
								Potent magic (
								{traits.potentMagic[0].targetLabel
									? `${traits.potentMagic[0].targetLabel}, `
									: `${traits.potentMagic[0].cost}, `}
								+{traits.potentMagic[0].bonus})
							</span>
						</label>
					)}

					{traits.potentMagic.length > 1 && (
						<label class="arm-spont-inline-num">
							<span class="arm-label">Potent magic</span>
							<select
								class="arm-compact-select"
								aria-label="Potent magic"
								value={
									selectedPotentIndex >= 0 ? String(selectedPotentIndex) : ''
								}
								onChange={(e) => {
									const val = (e.target as HTMLSelectElement).value;
									onSelectPotentIndex(
										val === '' ? -1 : Number.parseInt(val, 10),
									);
								}}
							>
								<option value="">None</option>
								{traits.potentMagic.map((pm, idx) => (
									<option key={`${pm.cost}-${idx}`} value={String(idx)}>
										{pm.targetLabel
											? `${pm.cost}: ${pm.targetLabel} (+${pm.bonus})`
											: `${pm.cost} (+${pm.bonus})`}
									</option>
								))}
							</select>
						</label>
					)}

					{traits.cyclicMagicPositive && (
						<label class="arm-toggle-label">
							<input
								type="checkbox"
								checked={applyCyclicPositive}
								onChange={(e) =>
									onToggleCyclicPositive((e.target as HTMLInputElement).checked)
								}
							/>
							<span>Cyclic magic (+3)</span>
						</label>
					)}

					{traits.cyclicMagicNegative && (
						<label class="arm-toggle-label">
							<input
								type="checkbox"
								checked={applyCyclicNegative}
								onChange={(e) =>
									onToggleCyclicNegative((e.target as HTMLInputElement).checked)
								}
							/>
							<span>Cyclic magic (−3)</span>
						</label>
					)}

					{traits.specialCircumstances && (
						<label class="arm-toggle-label">
							<input
								type="checkbox"
								checked={applySpecialCircumstances}
								onChange={(e) =>
									onToggleSpecialCircumstances(
										(e.target as HTMLInputElement).checked,
									)
								}
							/>
							<span>Special circumstances (+3)</span>
						</label>
					)}

					{traits.deleteriousCircumstances && (
						<label class="arm-toggle-label">
							<input
								type="checkbox"
								checked={applyDeleteriousCircumstances}
								onChange={(e) =>
									onToggleDeleteriousCircumstances(
										(e.target as HTMLInputElement).checked,
									)
								}
							/>
							<span>Deleterious circumstances (½)</span>
						</label>
					)}

					{design.isForeignAura && (
						<label
							class="arm-toggle-label"
							title="Casting in a foreign regio doubles aura botch dice"
						>
							<input
								type="checkbox"
								checked={isForeignRegio}
								onChange={(e) =>
									onToggleForeignRegio((e.target as HTMLInputElement).checked)
								}
							/>
							<span>Foreign regio (×2 aura botch dice)</span>
						</label>
					)}

					{traits.spellImprovisation && (
						<label class="arm-spont-inline-num">
							<span class="arm-label">
								Similar spell mag. (Spell Improvisation, undivided)
							</span>
							<input
								type="number"
								min={0}
								max={15}
								class="arm-num-input arm-tabular"
								aria-label="Similar spell magnitude"
								value={similarSpellMagnitude}
								onInput={(e) =>
									onSimilarSpellMagnitudeChange(
										Math.max(
											0,
											Math.trunc(
												Number((e.target as HTMLInputElement).value) || 0,
											),
										),
									)
								}
							/>
						</label>
					)}
				</div>
			)}
		</section>
	);
}
