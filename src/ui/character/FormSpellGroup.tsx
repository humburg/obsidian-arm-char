import type { TFile } from 'obsidian';
import type { JSX } from 'preact';
import type {
	TeFoCastingStats,
	TeFoFormGroup,
} from '../../domain/character/tefo';
import type {
	DerivedCastingTraits,
	SpellEntry,
} from '../../domain/character/types';
import type { Form, Realm, Technique } from '../../domain/shared/types';
import { TeFoSubsection } from './TeFoSubsection';

export interface FormSpellGroupProps {
	group: TeFoFormGroup;
	isExpanded: boolean;
	onToggleExpand: () => void;
	resolveGuidelineFile: (technique: Technique, form: Form) => TFile | null;
	onOpenGuidelines: (
		technique: Technique,
		form: Form,
		file: TFile | null,
	) => void;
	onOpenSpontaneous: (stats: TeFoCastingStats, file: TFile | null) => void;
	staminaScore: number;
	encumbrance: number;
	totalPenalty: number;
	artesLiberales: number;
	philosophiae: number;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	castingTraits: DerivedCastingTraits;
	isEdit: boolean;
	sourcePath: string;
	onUpdateSpell: (index: number, patch: Partial<SpellEntry>) => void;
	onRemoveSpell: (index: number) => void;
}

/**
 * Top-level collapsible Form card on the Spells tab containing a Technique header
 * for each visible TeFo combination under that Form.
 */
export function FormSpellGroup({
	group,
	isExpanded,
	onToggleExpand,
	resolveGuidelineFile,
	onOpenGuidelines,
	onOpenSpontaneous,
	staminaScore,
	encumbrance,
	totalPenalty,
	artesLiberales,
	philosophiae,
	auraRating,
	auraType,
	auraModifier,
	castingTraits,
	isEdit,
	sourcePath,
	onUpdateSpell,
	onRemoveSpell,
}: FormSpellGroupProps): JSX.Element {
	const spellCountLabel =
		group.totalSpells === 1 ? '1 spell' : `${group.totalSpells} spells`;

	return (
		<section
			class={`arm-card arm-form-group-card ${isExpanded ? 'is-expanded' : 'is-collapsed'}`}
		>
			<h2 class="arm-form-group-heading">
				<button
					type="button"
					class="arm-form-group-toggle"
					aria-expanded={isExpanded}
					onClick={onToggleExpand}
				>
					<span class="arm-form-group-title-wrap">
						<span class="arm-form-group-chevron" aria-hidden="true">
							{isExpanded ? '▾' : '▸'}
						</span>
						<span class="arm-section-title">{group.form}</span>
						<span
							class="arm-badge arm-tabular"
							title={`${group.form} score ${group.formScore}`}
						>
							{group.formAbbr} {group.formScore}
						</span>
						{group.isDeficient && (
							<span
								class="arm-pill arm-pill-warn"
								title={`Deficient ${group.form}: casting totals halved`}
							>
								Def (½)
							</span>
						)}
					</span>
					<span class="arm-section-meta">{spellCountLabel}</span>
				</button>
			</h2>

			{isExpanded && (
				<div class="arm-form-group-body">
					<div class="arm-tefo-list">
						{group.techniques.map((section) => (
							<TeFoSubsection
								key={section.key}
								section={section}
								staminaScore={staminaScore}
								encumbrance={encumbrance}
								totalPenalty={totalPenalty}
								artesLiberales={artesLiberales}
								philosophiae={philosophiae}
								auraRating={auraRating}
								auraType={auraType}
								auraModifier={auraModifier}
								castingTraits={castingTraits}
								isEdit={isEdit}
								sourcePath={sourcePath}
								guidelineFile={resolveGuidelineFile(
									section.stats.technique,
									section.stats.form,
								)}
								onOpenGuidelines={onOpenGuidelines}
								onOpenSpontaneous={onOpenSpontaneous}
								onUpdateSpell={onUpdateSpell}
								onRemoveSpell={onRemoveSpell}
							/>
						))}
					</div>
				</div>
			)}
		</section>
	);
}
