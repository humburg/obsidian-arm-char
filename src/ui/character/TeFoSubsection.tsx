import type { TFile } from 'obsidian';
import type { JSX } from 'preact';
import { formatSigned } from '../../domain/character/rules';
import type {
	TeFoCastingStats,
	TeFoTechniqueSection,
} from '../../domain/character/tefo';
import type { SpellEntry } from '../../domain/character/types';
import type { Form, Realm, Technique } from '../../domain/shared/types';
import { SpellCard } from './SpellCard';

export interface TeFoSubsectionProps {
	section: TeFoTechniqueSection;
	staminaScore: number;
	artesLiberales: number;
	philosophiae: number;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	isEdit: boolean;
	sourcePath: string;
	guidelineFile: TFile | null;
	onOpenGuidelines: (
		technique: Technique,
		form: Form,
		file: TFile | null,
	) => void;
	onOpenSpontaneous: (stats: TeFoCastingStats, file: TFile | null) => void;
	onUpdateSpell: (index: number, patch: Partial<SpellEntry>) => void;
	onRemoveSpell: (index: number) => void;
}

/**
 * Single Technique (TeFo) header inside a collapsible Form section, displaying Base CT,
 * spontaneous casting totals, a Guidelines button, and known spells for that TeFo pair.
 */
export function TeFoSubsection({
	section,
	staminaScore,
	artesLiberales,
	philosophiae,
	auraRating,
	auraType,
	auraModifier,
	isEdit,
	sourcePath,
	guidelineFile,
	onOpenGuidelines,
	onOpenSpontaneous,
	onUpdateSpell,
	onRemoveSpell,
}: TeFoSubsectionProps): JSX.Element {
	const { stats, spells } = section;

	const rawFormula = `${stats.technique} ${stats.techniqueScore} + ${stats.form} ${stats.formScore} + Sta ${formatSigned(stats.stamina)}${
		auraRating > 0
			? ` + Aura ${formatSigned(auraModifier)} (${auraType} ${auraRating})`
			: ''
	}`;
	const baseCtTitle = stats.isDeficient
		? `(${rawFormula}) ÷ 2 = ${stats.baseCastingTotal} (Deficient: ${stats.deficientArts.join(', ')})`
		: `${rawFormula} = ${stats.baseCastingTotal}`;

	const nfTitle = stats.isDeficient
		? `Spontaneous (no fatigue): floor(${stats.baseCastingTotal} / 5) = ${stats.spontaneousNoFatigue} (Deficient: halved)`
		: `Spontaneous (no fatigue): floor(${stats.baseCastingTotal} / 5) = ${stats.spontaneousNoFatigue}`;

	const fatTitle = stats.isDeficient
		? `Spontaneous (fatigue): (${stats.unhalvedTotal} + stress die) ÷ 4 — base ${stats.spontaneousFatigueBase} before die (Deficient: halved)`
		: `Spontaneous (fatigue): (${stats.unhalvedTotal} + stress die) ÷ 2 — base ${stats.spontaneousFatigueBase} before die`;

	const guidelinesTitle = guidelineFile
		? `Show ${stats.technique} ${stats.form} spell guidelines`
		: `No ${stats.technique} ${stats.form} guidelines note found in vault`;

	return (
		<div
			class={`arm-tefo-section ${spells.length === 0 ? 'is-empty' : ''}`}
		>
			<div class="arm-tefo-header">
				<div class="arm-tefo-title-wrap">
					<h3 class="arm-tefo-name">
						{stats.technique} {stats.form}
					</h3>
					<span class="arm-tefo-code">{stats.code}</span>
					{spells.length > 0 && (
						<span class="arm-pill arm-tabular">{spells.length}</span>
					)}
					{stats.isDeficient && (
						<span
							class="arm-pill arm-pill-warn"
							title={`Deficient ${stats.deficientArts.join(', ')}: casting totals halved`}
						>
							Def (½)
						</span>
					)}
				</div>

				<div class="arm-tefo-meta">
					<span class="arm-casting-badge" title={baseCtTitle}>
						CT {formatSigned(stats.baseCastingTotal)}
					</span>
					<span class="arm-tefo-spont-badge arm-tabular" title={nfTitle}>
						NF {stats.spontaneousNoFatigue}
					</span>
					<span class="arm-tefo-spont-badge arm-tabular" title={fatTitle}>
						Fat {stats.spontaneousFatigueBase}
					</span>
					<button
						type="button"
						class="arm-small-btn arm-tefo-guidelines-btn"
						disabled={!guidelineFile}
						title={guidelinesTitle}
						aria-label={`Show ${stats.technique} ${stats.form} guidelines`}
						onClick={() =>
							onOpenGuidelines(stats.technique, stats.form, guidelineFile)
						}
					>
						Guidelines
					</button>
					<button
						type="button"
						class="arm-small-btn arm-tefo-spont-btn"
						title={`Design a spontaneous ${stats.technique} ${stats.form} spell`}
						aria-label={`Design spontaneous ${stats.technique} ${stats.form} spell`}
						onClick={() => onOpenSpontaneous(stats, guidelineFile)}
					>
						Spont
					</button>
				</div>
			</div>

			{spells.length > 0 && (
				<div class="arm-tefo-body">
					<div class="arm-spells-grid">
						{spells.map((spell) => (
							<SpellCard
								key={`spell-${spell.index}`}
								spell={spell}
								staminaScore={staminaScore}
								artesLiberales={artesLiberales}
								philosophiae={philosophiae}
								auraRating={auraRating}
								auraType={auraType}
								auraModifier={auraModifier}
								isEdit={isEdit}
								sourcePath={sourcePath}
								onUpdate={onUpdateSpell}
								onRemove={onRemoveSpell}
							/>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
