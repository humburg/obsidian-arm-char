import type { JSX } from 'preact';
import {
	characteristicPointCost,
	characteristicStepCost,
} from '../../domain/character/creation-rules';
import type { CreationSummary } from '../../domain/character/creation-types';
import {
	CHARACTERISTIC_META,
	formatSigned,
} from '../../domain/character/rules';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import type { CharacteristicKey } from '../../domain/shared/types';
import { CreationBudgetBanner } from './CreationBudgetBanner';

export interface CharacteristicsStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	onUpdate: (nextState: CharacterData) => void;
}

/**
 * Stage 3: Triangular point-buy Characteristics allocator (-3 to +3 base, 7 pts + modifiers),
 * displaying exact step costs, Great/Poor bonuses, and any pre-game aging reductions.
 */
export function CharacteristicsStage({
	state,
	derived,
	summary,
	onUpdate,
}: CharacteristicsStageProps): JSX.Element {
	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const stats = summary.characteristics;
	const aging = summary.postGauntlet.aging;

	const setBaseScore = (key: CharacteristicKey, nextScore: number) => {
		const clamped = Math.max(-5, Math.min(5, Math.trunc(nextScore)));
		onUpdate({
			...state,
			creation: {
				...creation,
				baseCharacteristics: {
					...creation.baseCharacteristics,
					[key]: clamped,
				},
			},
		});
	};

	const updateDescription = (key: CharacteristicKey, description: string) => {
		onUpdate({
			...state,
			characteristics: {
				...state.characteristics,
				[key]: {
					...state.characteristics[key],
					description: description || undefined,
				},
			},
		});
	};

	const resetAll = () => {
		onUpdate({
			...state,
			creation: {
				...creation,
				baseCharacteristics: {
					int: 0,
					per: 0,
					str: 0,
					sta: 0,
					pre: 0,
					com: 0,
					dex: 0,
					qik: 0,
				},
			},
		});
	};

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title="Stage 3: Characteristics"
				subtitle="Triangular point-buy: 0 = 0 pts, ±1 = ±1 pt, ±2 = ±3 pts, ±3 = ±6 pts. Negative scores return points to your pool."
				metrics={[
					{
						label: 'Budget',
						value: `${stats.budget} pts`,
					},
					{
						label: 'Spent',
						value: `${stats.spent} pts`,
					},
					{
						label: 'Remaining',
						value:
							stats.remaining >= 0
								? `${stats.remaining} pts`
								: `${Math.abs(stats.remaining)} over`,
						tone:
							stats.remaining < 0
								? 'warn'
								: stats.remaining === 0
									? 'ok'
									: 'accent',
					},
				]}
				issues={summary.issuesByStage.characteristics}
			/>

			<section class="arm-card">
				<div class="arm-section-header">
					<h3 class="arm-section-title">Allocate characteristic points</h3>
					<button type="button" class="arm-small-btn" onClick={resetAll}>
						Reset all to 0
					</button>
				</div>

				<div class="arm-table-wrap">
					<table class="arm-table arm-creation-char-table">
						<thead>
							<tr>
								<th>Characteristic</th>
								<th>Description</th>
								<th class="arm-num-col">Base score</th>
								<th class="arm-num-col">Cost</th>
								<th class="arm-num-col">Final</th>
							</tr>
						</thead>
						<tbody>
							{CHARACTERISTIC_META.map((meta) => {
								const baseScore = creation.baseCharacteristics[meta.key] ?? 0;
								const cost = characteristicPointCost(baseScore);
								const downDelta = characteristicStepCost(baseScore, -1);
								const upDelta = characteristicStepCost(baseScore, 1);
								const derivedChar = derived.characteristics[meta.key];
								const agedInfo = aging.finalCharacteristics[meta.key];
								const entry = state.characteristics[meta.key];

								return (
									<tr key={meta.key}>
										<td class="arm-char-name">
											<span class="arm-char-label-wrap">
												<span>{meta.label}</span>
												{derivedChar.virtueFlawBonus !== 0 && (
													<span
														class="arm-tag-mini"
														title="Great / Poor Characteristic modifier"
													>
														{formatSigned(derivedChar.virtueFlawBonus)}
													</span>
												)}
												{agedInfo.totalReduction > 0 && (
													<span
														class="arm-tag-mini arm-tag-warn"
														title={`Reduced by ${agedInfo.totalReduction} from pre-game aging`}
													>
														−{agedInfo.totalReduction} aging
													</span>
												)}
											</span>
											<span class="arm-char-abbr">{meta.abbr}</span>
										</td>
										<td>
											<input
												type="text"
												class="arm-table-input"
												aria-label={`${meta.label} description`}
												value={entry.description ?? ''}
												placeholder="Optional trait (e.g. Quick-witted)"
												onInput={(e) =>
													updateDescription(
														meta.key,
														(e.target as HTMLInputElement).value,
													)
												}
											/>
										</td>
										<td class="arm-num-col">
											<div class="arm-stepper-control">
												<button
													type="button"
													class="arm-icon-btn"
													disabled={baseScore <= -3}
													title={`Decrease to ${formatSigned(baseScore - 1)} (${formatSigned(downDelta)} pts)`}
													aria-label={`Decrease ${meta.label}`}
													onClick={() => setBaseScore(meta.key, baseScore - 1)}
												>
													−
												</button>
												<span class="arm-stepper-val arm-tabular">
													{formatSigned(baseScore)}
												</span>
												<button
													type="button"
													class="arm-icon-btn"
													disabled={baseScore >= 3}
													title={`Increase to ${formatSigned(baseScore + 1)} (${formatSigned(upDelta)} pts)`}
													aria-label={`Increase ${meta.label}`}
													onClick={() => setBaseScore(meta.key, baseScore + 1)}
												>
													+
												</button>
												<span class="arm-tiny arm-muted arm-step-hint arm-tabular">
													{baseScore < 3 ? `next: ${formatSigned(upDelta)}` : 'max'}
												</span>
											</div>
										</td>
										<td class="arm-num-col arm-tabular">
											{formatSigned(cost)}
										</td>
										<td class="arm-num-col">
											<span class="arm-score-cell arm-tabular">
												{formatSigned(derivedChar.effectiveScore)}
											</span>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			</section>
		</div>
	);
}
