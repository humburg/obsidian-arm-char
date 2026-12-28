import type { JSX } from 'preact';
import {
	additionalRawXpForNextScore,
	rawXpReductionForPrevScore,
} from '../../domain/character/creation-rules';
import type { DerivedCharacterSummary } from '../../domain/character/types';
import { FORMS, TECHNIQUES, type Art } from '../../domain/shared/types';

export interface ArtsAllocatorGridProps {
	title: string;
	subtitle?: string;
	allocations: Partial<Record<Art, number>>;
	derived: DerivedCharacterSummary;
	onChangeArtXp: (art: Art, nextXp: number) => void;
}

const FORMS_COL_1 = FORMS.slice(0, 5);
const FORMS_COL_2 = FORMS.slice(5, 10);

/**
 * 3-column Technique/Form XP allocator grid for Apprenticeship and Post-Gauntlet stages,
 * with live Affinity-aware "Next score" quick buttons and Puissant/Deficient badges.
 */
export function ArtsAllocatorGrid({
	title,
	subtitle,
	allocations,
	derived,
	onChangeArtXp,
}: ArtsAllocatorGridProps): JSX.Element {
	const renderColumn = (heading: string, arts: readonly Art[]) => (
		<div class="arm-arts-column">
			<table class="arm-table arm-arts-table">
				<thead>
					<tr>
						<th>{heading}</th>
						<th class="arm-num-col">Stage XP</th>
						<th class="arm-num-col">Score</th>
					</tr>
				</thead>
				<tbody>
					{arts.map((art) => {
						const info = derived.arts[art];
						const stageXp = Math.max(0, Math.trunc(allocations[art] ?? 0));
						const otherXp = Math.max(0, info.xp - stageXp);
						const nextStep = additionalRawXpForNextScore(
							info.xp,
							1,
							info.hasAffinity,
						);
						const prevStep = rawXpReductionForPrevScore(
							info.xp,
							stageXp,
							1,
							info.hasAffinity,
						);

						return (
							<tr key={art}>
								<td>
									<div class="arm-ability-cell">
										<span>{art}</span>
										{info.hasAffinity && (
											<span class="arm-tag-mini" title="Affinity (1.5x XP)">
												Aff
											</span>
										)}
										{info.puissantBonus > 0 && (
											<span
												class="arm-tag-mini"
												title={`Puissant (+${info.puissantBonus})`}
											>
												+{info.puissantBonus}
											</span>
										)}
										{info.isDeficient && (
											<span
												class="arm-tag-mini arm-tag-warn"
												title="Deficient Art (casting and lab totals halved)"
											>
												Def
											</span>
										)}
									</div>
								</td>
								<td class="arm-num-col">
									<div class="arm-xp-stepper">
										<button
											type="button"
											class="arm-next-score-btn"
											disabled={prevStep <= 0}
											title={
												prevStep > 0
													? `Reduce by ${prevStep} XP to reach ${art} base score ${Math.max(0, info.baseScore - 1)}`
													: 'No stage XP to reduce'
											}
											aria-label={`Reduce ${art} to previous score`}
											onClick={() =>
												onChangeArtXp(art, Math.max(0, stageXp - prevStep))
											}
										>
											{prevStep > 0 ? `−${prevStep}` : '−'}
										</button>
										<input
											type="number"
											min={0}
											class="arm-num-input"
											aria-label={`${art} stage XP`}
											title={
												otherXp > 0
													? `${otherXp} XP from another stage`
													: undefined
											}
											value={stageXp}
											onInput={(e) =>
												onChangeArtXp(
													art,
													Math.max(
														0,
														Math.trunc(
															Number((e.target as HTMLInputElement).value) || 0,
														),
													),
												)
											}
										/>
										<button
											type="button"
											class="arm-next-score-btn"
											title={`Add ${nextStep} XP to reach ${art} base score ${info.baseScore + 1}`}
											aria-label={`Increase ${art} to next score`}
											onClick={() => onChangeArtXp(art, stageXp + nextStep)}
										>
											+{nextStep}
										</button>
									</div>
								</td>
								<td class="arm-num-col">
									<span
										class="arm-score-cell arm-tabular"
										title={`Total ${info.xp} XP`}
									>
										{info.baseScore}
										{info.puissantBonus > 0 && (
											<span class="arm-bonus-inline">+{info.puissantBonus}</span>
										)}
									</span>
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);

	return (
		<section class="arm-card">
			<h3 class="arm-section-title">{title}</h3>
			{subtitle && (
				<p class="arm-tiny arm-muted arm-creation-sub">{subtitle}</p>
			)}
			<div class="arm-arts-grid">
				{renderColumn('Technique', TECHNIQUES)}
				{renderColumn('Form', FORMS_COL_1)}
				{renderColumn('Form', FORMS_COL_2)}
			</div>
		</section>
	);
}
