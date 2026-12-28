import type { JSX } from 'preact';
import type { DerivedArt } from '../../domain/character/types';
import {
	FORMS,
	TECHNIQUES,
	type Art,
	type Form,
	type Technique,
} from '../../domain/shared/types';

export interface RequisitesChipPickerProps {
	primaryTechnique: Technique;
	primaryForm: Form;
	arts: Record<Art, Pick<DerivedArt, 'effectiveScore' | 'isDeficient'>>;
	techniqueRequisites: readonly Technique[];
	formRequisites: readonly Form[];
	onToggleTechniqueRequisite: (tech: Technique) => void;
	onToggleFormRequisite: (form: Form) => void;
}

/**
 * Shared Technique and Form requisite toggle chips showing the magus's effective Art
 * scores and Deficient Art indicators.
 */
export function RequisitesChipPicker({
	primaryTechnique,
	primaryForm,
	arts,
	techniqueRequisites,
	formRequisites,
	onToggleTechniqueRequisite,
	onToggleFormRequisite,
}: RequisitesChipPickerProps): JSX.Element {
	const availableTechReqs = TECHNIQUES.filter((t) => t !== primaryTechnique);
	const availableFormReqs = FORMS.filter((f) => f !== primaryForm);

	return (
		<div class="arm-spont-requisites">
			<div class="arm-spont-req-group">
				<span class="arm-label">Technique requisites</span>
				<div class="arm-spont-chip-row">
					{availableTechReqs.map((tech) => {
						const active = techniqueRequisites.includes(tech);
						const artInfo = arts[tech];
						return (
							<button
								key={tech}
								type="button"
								aria-pressed={active}
								class={`arm-spont-chip ${active ? 'is-active' : ''} ${artInfo.isDeficient ? 'is-deficient' : ''}`}
								title={`${tech} ${artInfo.effectiveScore}${artInfo.isDeficient ? ' (Deficient)' : ''}`}
								onClick={() => onToggleTechniqueRequisite(tech)}
							>
								{tech.slice(0, 2)} {artInfo.effectiveScore}
								{artInfo.isDeficient ? ' ½' : ''}
							</button>
						);
					})}
				</div>
			</div>

			<div class="arm-spont-req-group">
				<span class="arm-label">Form requisites</span>
				<div class="arm-spont-chip-row">
					{availableFormReqs.map((form) => {
						const active = formRequisites.includes(form);
						const artInfo = arts[form];
						return (
							<button
								key={form}
								type="button"
								aria-pressed={active}
								class={`arm-spont-chip ${active ? 'is-active' : ''} ${artInfo.isDeficient ? 'is-deficient' : ''}`}
								title={`${form} ${artInfo.effectiveScore}${artInfo.isDeficient ? ' (Deficient)' : ''}`}
								onClick={() => onToggleFormRequisite(form)}
							>
								{form.slice(0, 2)} {artInfo.effectiveScore}
								{artInfo.isDeficient ? ' ½' : ''}
							</button>
						);
					})}
				</div>
			</div>
		</div>
	);
}
