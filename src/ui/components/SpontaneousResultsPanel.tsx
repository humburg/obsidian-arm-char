import type { JSX } from 'preact';
import {
	formatHalvingFraction,
	formatSigned,
} from '../../domain/character/rules';
import type {
	SpontaneousCastingContext,
	SpontaneousSpellDesign,
} from '../../domain/character/spontaneous';

export interface SpontaneousResultsPanelProps {
	context: SpontaneousCastingContext;
	design: SpontaneousSpellDesign;
}

function formatStressDieRequirement(needed: number, achievable: number): string {
	if (needed <= 0) {
		return 'Auto (non-botch)';
	}
	if (needed === 1 && achievable === 2) {
		return 'Need 2+ (any non-zero)';
	}
	return `Need ${achievable}+ on stress die`;
}

function formatDurationMinutes(totalMinutes: number): string {
	if (totalMinutes < 60) {
		return `${totalMinutes} min`;
	}
	const hours = Math.floor(totalMinutes / 60);
	const mins = totalMinutes % 60;
	return mins === 0 ? `${hours} hr` : `${hours} hr ${mins} min`;
}

/**
 * Displays final spontaneous spell level, magnitude breakdown, validation warnings/blocks,
 * No-Fatigue / Diedne / Fatiguing / Life-Linked feasibility, Penetration, and Botch Dice.
 */
export function SpontaneousResultsPanel({
	context,
	design,
}: SpontaneousResultsPanelProps): JSX.Element {
	const traits = context.castingTraits;

	const hasCustomBase =
		design.baseRange.name !== 'Personal' ||
		design.baseDuration.name !== 'Momentary' ||
		design.baseTarget.name !== 'Individual';

	const breakdownParts: string[] = [
		hasCustomBase
			? `Base ${design.baseLevel} (${design.baseRange.name}/${design.baseDuration.name}/${design.baseTarget.name})`
			: `Base ${design.baseLevel}`,
	];
	if (design.rangeDeltaMag !== 0) {
		breakdownParts.push(
			`${formatSigned(design.rangeDeltaMag)} ${design.range.name}`,
		);
	}
	if (design.durationDeltaMag !== 0) {
		breakdownParts.push(
			`${formatSigned(design.durationDeltaMag)} ${design.duration.name}`,
		);
	}
	if (design.targetDeltaMag !== 0) {
		breakdownParts.push(
			`${formatSigned(design.targetDeltaMag)} ${design.target.name}`,
		);
	}
	if (design.additionalMagnitudes !== 0) {
		breakdownParts.push(`${formatSigned(design.additionalMagnitudes)} add.`);
	}
	const magBreakdown = `${breakdownParts.join(' · ')} (${formatSigned(design.totalMagnitudes)} mag, Mag ${design.finalMagnitude})`;

	const castingScoreParts: string[] = [
		`${context.technique.slice(0, 2)} ${design.effectiveTechniqueScore}`,
		`${context.form.slice(0, 2)} ${design.effectiveFormScore}`,
		`Sta ${formatSigned(context.stamina)}`,
	];
	if (context.encumbrance > 0) {
		castingScoreParts.push(`Enc −${context.encumbrance}`);
	}
	if (context.auraRating > 0) {
		castingScoreParts.push(
			`Aura ${formatSigned(context.auraModifier)} (${context.auraType} ${context.auraRating})`,
		);
	}
	if (context.totalPenalty !== 0) {
		castingScoreParts.push(`Penalties ${formatSigned(context.totalPenalty)}`);
	}
	if (design.magicalFocusBonus > 0) {
		castingScoreParts.push(`Focus +${design.magicalFocusBonus}`);
	}
	if (design.wordsModifier !== 0 || design.gesturesModifier !== 0) {
		castingScoreParts.push(
			`W/G ${formatSigned(design.wordsModifier + design.gesturesModifier)}`,
		);
	}
	if (design.visBonus > 0) {
		castingScoreParts.push(
			`Vis +${design.visBonus} (${design.techniqueVisPawns + design.formVisPawns}p)`,
		);
	}
	if (design.ceremonialAbilityBonus > 0) {
		castingScoreParts.push(`AL+Phil +${design.ceremonialAbilityBonus}`);
	}
	if (design.ceremonialPropBonus > 0) {
		castingScoreParts.push(`Props +${design.ceremonialPropBonus}`);
	}
	if (design.fastCastPenalty !== 0) {
		castingScoreParts.push(`Fast ${design.fastCastPenalty}`);
	}
	if (design.situationalScoreBonus !== 0) {
		castingScoreParts.push(`Sit. ${formatSigned(design.situationalScoreBonus)}`);
	}
	const castingScoreTooltip = `${castingScoreParts.join(' + ')} = ${design.castingScore}`;

	const fatigueFormulaTitle = `(${design.fatigueCastingScore} + stress die) ÷ ${design.fatigueDivisor}${
		design.castingTotalBonus > 0 ? ` + ${design.castingTotalBonus}` : ''
	} ≥ ${design.targetCastingTotal}${
		design.neededStressDie !== design.achievableStressDie
			? ` (raw die ${design.neededStressDie}+, next stress die ${design.achievableStressDie}+)`
			: ''
	}`;

	const diedneNfFormulaTitle = `(${design.castingScore} + stress die) ÷ ${design.diedneNoFatigueDivisor}${
		design.castingTotalBonus > 0 ? ` + ${design.castingTotalBonus}` : ''
	} ≥ ${design.targetCastingTotal}`;

	const errors = design.issues.filter((i) => i.severity === 'error');
	const warnings = design.issues.filter((i) => i.severity === 'warning');

	return (
		<section
			class={`arm-spont-summary ${design.hasBlockingIssue ? 'is-warning' : ''}`}
		>
			<div class="arm-spont-level-row">
				<div>
					<div class="arm-vital-label">Final spell level</div>
					<div class="arm-tiny arm-muted arm-tabular">{magBreakdown}</div>
				</div>
				<div
					class={`arm-spont-level-value arm-tabular ${design.hasBlockingIssue ? 'is-warning' : ''}`}
				>
					Level {design.finalLevel}
				</div>
			</div>

			<div class="arm-spont-score-strip">
				<span
					class="arm-casting-badge arm-tabular"
					title={castingScoreTooltip}
				>
					Score {formatSigned(design.castingScore)}
				</span>
				{design.castingTotalBonus > 0 && (
					<span
						class="arm-pill"
						title="Spell Improvisation bonus added to Casting Total (not divided)"
					>
						+{design.castingTotalBonus} total
					</span>
				)}
				{design.totalHalvingDivisor > 1 && (
					<span
						class="arm-pill arm-pill-warn"
						title={[
							design.deficientArts.length > 0
								? `Deficient ${design.deficientArts.join(', ')} (÷${design.deficientDivisor})`
								: null,
							design.shortRangedApplied ? 'Short-Ranged Magic (÷2)' : null,
							design.deleteriousApplied
								? 'Deleterious Circumstances (÷2)'
								: null,
						]
							.filter(Boolean)
							.join(' · ')}
					>
						Halved ({formatHalvingFraction(design.totalHalvingDivisor)})
					</span>
				)}
				<span
					class="arm-pill arm-tabular"
					title={`Stress roll botch dice${traits.cautiousSorcerer ? ' (Cautious Sorcerer −3, min 1)' : ''}`}
				>
					Botch {design.stressBotchDice}d
				</span>
				{design.castingMode === 'ceremonial' && (
					<span class="arm-pill arm-tabular">
						Time {formatDurationMinutes(design.ceremonialTotalMinutes)}
					</span>
				)}
				{design.castingMode === 'fast' && (
					<span
						class="arm-pill arm-tabular"
						title={`Qik ${formatSigned(context.quickness)} + Finesse ${context.finesse} + stress die (−6 per subsequent fast cast)`}
					>
						Speed {formatSigned(design.fastCastingSpeedBase)} + die
					</span>
				)}
				{design.desiredPenetration > 0 && (
					<span
						class="arm-pill arm-tabular"
						title={`Target CT ${design.targetCastingTotal} to achieve Penetration ${design.desiredPenetration} (bonus +${design.penetrationBonus})`}
					>
						Target CT {design.targetCastingTotal} (Pen {design.desiredPenetration}
						)
					</span>
				)}
			</div>

			{errors.length > 0 && (
				<ul class="arm-spont-issues arm-spont-issues-error">
					{errors.map((issue) => (
						<li key={issue.code}>{issue.message}</li>
					))}
				</ul>
			)}

			{warnings.length > 0 && (
				<ul class="arm-spont-issues arm-spont-issues-warn">
					{warnings.map((issue) => (
						<li key={issue.code}>{issue.message}</li>
					))}
				</ul>
			)}

			{!design.hasBlockingIssue && (
				<div class="arm-spont-feasibility-grid">
					<div
						class={`arm-spont-feasibility-tile ${design.canCastWithoutFatigue ? 'is-ready' : ''}`}
						title={`floor(${design.castingScore} / ${design.noFatigueDivisor})${design.castingTotalBonus > 0 ? ` + ${design.castingTotalBonus}` : ''} = ${design.noFatigueRawTotal}`}
					>
						<span class="arm-vital-label">No fatigue (÷{design.noFatigueDivisor})</span>
						<span class="arm-spont-feasibility-value">
							{!design.noFatigueAvailable
								? 'Unavailable (Difficult Spont.)'
								: design.canCastWithoutFatigue
									? 'Auto-cast'
									: 'Too high'}
						</span>
						<span class="arm-tiny arm-muted arm-tabular">
							{!design.noFatigueAvailable
								? 'Must exert yourself'
								: design.canCastWithoutFatigue
									? `Total ${design.noFatigueTotal} · Pen ${formatSigned(design.noFatiguePenetration ?? 0)}${design.noFatigueRequiresBotchCheck ? ` · Botch ${design.noFatigueBotchDice}d` : ''}`
									: `Max total ${design.noFatigueTotal} (need ${design.targetCastingTotal})`}
						</span>
					</div>

					{design.diedneNoFatigueAvailable && (
						<div
							class={`arm-spont-feasibility-tile ${design.diedneNoFatigueNeededDie <= 0 ? 'is-ready' : ''}`}
							title={diedneNfFormulaTitle}
						>
							<span class="arm-vital-label">
								Diedne no fatigue (÷{design.diedneNoFatigueDivisor})
							</span>
							<span class="arm-spont-feasibility-value arm-tabular">
								{formatStressDieRequirement(
									design.diedneNoFatigueNeededDie,
									design.diedneNoFatigueAchievableDie,
								)}
							</span>
							<span class="arm-tiny arm-muted arm-tabular">
								Stress die · Botch {design.stressBotchDice}d
							</span>
						</div>
					)}

					<div
						class={`arm-spont-feasibility-tile ${design.fatigueAvailable && design.neededStressDie <= 0 ? 'is-ready' : ''}`}
						title={fatigueFormulaTitle}
					>
						<span class="arm-vital-label">
							With fatigue (÷{design.fatigueDivisor}
							{design.diedneFatigueArtBonus > 0
								? `, Diedne +${design.diedneFatigueArtBonus}`
								: ''}
							)
						</span>
						<span class="arm-spont-feasibility-value arm-tabular">
							{!design.fatigueAvailable
								? 'Unavailable (Weak Spont.)'
								: formatStressDieRequirement(
										design.neededStressDie,
										design.achievableStressDie,
									)}
						</span>
						<span class="arm-tiny arm-muted arm-tabular">
							{!design.fatigueAvailable
								? 'Cannot exert yourself'
								: fatigueFormulaTitle}
						</span>
						{design.lifeLinkedForecast && (
							<span class="arm-tiny arm-muted arm-tabular">
								Life-Linked (0 die):{' '}
								{design.lifeLinkedForecast.woundDamageOverSoakAtZeroDie > 0
									? `${design.lifeLinkedForecast.remainingFatigueLevels} Fat + ${design.lifeLinkedForecast.woundDamageOverSoakAtZeroDie} dmg over Soak`
									: `${design.lifeLinkedForecast.fatigueLevelsAtZeroDie} Fatigue level${design.lifeLinkedForecast.fatigueLevelsAtZeroDie === 1 ? '' : 's'}`}
							</span>
						)}
					</div>
				</div>
			)}
		</section>
	);
}
