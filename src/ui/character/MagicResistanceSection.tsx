import type { JSX } from 'preact';
import type { DerivedMagicResistance } from '../../domain/character/types';
import { FORMS } from '../../domain/shared/types';

export interface MagicResistanceSectionProps {
	magicResistance: DerivedMagicResistance;
}

/**
 * Compact 5x2 Form Magic Resistance grid with Base Parma Magica resistance
 * and specialty details in the section header.
 */
export function MagicResistanceSection({
	magicResistance,
}: MagicResistanceSectionProps): JSX.Element {
	const { parmaScore, parmaBase, parmaSpecialty, parmaSpecialtyForm, forms } =
		magicResistance;

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<h2 class="arm-section-title">Magic resistance</h2>
				<div class="arm-mr-header-meta">
					<span
						class="arm-mr-base arm-section-meta"
						title={`Parma Magica (${parmaScore}) × 5 = ${parmaBase}`}
					>
						<span>Parma Magica ({parmaScore} × 5)</span>
						<span class="arm-score-badge">{parmaBase}</span>
					</span>
					{parmaSpecialty && !parmaSpecialtyForm && (
						<span
							class="arm-pill"
							title="Situational +5 magic resistance from Parma Magica specialty"
						>
							Specialty: {parmaSpecialty} (+5)
						</span>
					)}
				</div>
			</div>

			<div class="arm-mr-grid">
				{FORMS.map((form) => {
					const entry = forms[form];
					const hasSpecialty = entry.specialtyBonus > 0;
					const breakdown = hasSpecialty
						? `${entry.parmaResistance} + ${entry.formScore} + ${entry.specialtyBonus}`
						: `${entry.parmaResistance} + ${entry.formScore}`;
					const tooltip = hasSpecialty
						? `Parma Magica (${entry.parmaResistance}) + ${entry.form} (${entry.formScore}) + Specialty (${entry.specialtyBonus}) = ${entry.total}`
						: `Parma Magica (${entry.parmaResistance}) + ${entry.form} (${entry.formScore}) = ${entry.total}`;

					return (
						<div
							key={form}
							class={`arm-stat-tile arm-mr-tile ${hasSpecialty ? 'is-specialty' : ''}`}
							title={tooltip}
						>
							<div class="arm-mr-tile-head">
								<span class="arm-vital-label">{entry.form}</span>
								{hasSpecialty && (
									<span
										class="arm-tag-mini"
										title="Parma Magica specialty (+5)"
									>
										+5
									</span>
								)}
							</div>
							<span class="arm-stat-tile-value">{entry.total}</span>
							<span class="arm-tiny arm-muted arm-tabular">{breakdown}</span>
						</div>
					);
				})}
			</div>
		</section>
	);
}
