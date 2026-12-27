import type { JSX } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { formatSigned } from '../../domain/character/rules';
import {
	SPONTANEOUS_DURATIONS,
	SPONTANEOUS_RANGES,
	computeSpontaneousDesign,
	getSpontaneousTargets,
	type ParsedGuidelineDocument,
	type ParsedGuidelineEntry,
} from '../../domain/character/spontaneous';
import type { TeFoCastingStats } from '../../domain/character/tefo';
import type { Realm } from '../../domain/shared/types';

export interface SpontaneousSpellDesignerProps {
	stats: TeFoCastingStats;
	auraRating: number;
	auraType: Realm;
	guidelineDoc: ParsedGuidelineDocument | null;
	isLoadingGuidelines: boolean;
	hasGuidelineFile: boolean;
	onOpenGuidelineNote?: (newLeaf: boolean) => void;
}

/**
 * Interactive Ars Magica 5th Edition spontaneous spell designer UI hosted inside `SpontaneousSpellModal`.
 */
export function SpontaneousSpellDesigner({
	stats,
	auraRating,
	auraType,
	guidelineDoc,
	isLoadingGuidelines,
	hasGuidelineFile,
	onOpenGuidelineNote,
}: SpontaneousSpellDesignerProps): JSX.Element {
	const targetOptions = useMemo(
		() => getSpontaneousTargets(stats.technique),
		[stats.technique],
	);

	const [guidelineQuery, setGuidelineQuery] = useState('');
	const [selectedGuidelineId, setSelectedGuidelineId] = useState<string | null>(
		null,
	);
	const [baseLevel, setBaseLevel] = useState<number>(1);
	const [rangeName, setRangeName] = useState<string>(
		SPONTANEOUS_RANGES[0]?.name ?? 'Personal',
	);
	const [durationName, setDurationName] = useState<string>(
		SPONTANEOUS_DURATIONS[0]?.name ?? 'Momentary',
	);
	const [targetName, setTargetName] = useState<string>(
		targetOptions[0]?.name ?? 'Individual',
	);
	const [additionalMagnitudes, setAdditionalMagnitudes] = useState<number>(0);
	const baseLevelInputRef = useRef<HTMLInputElement | null>(null);

	const selectedGuideline: ParsedGuidelineEntry | null = useMemo(() => {
		if (!selectedGuidelineId || !guidelineDoc) {
			return null;
		}
		return (
			guidelineDoc.entries.find((entry) => entry.id === selectedGuidelineId) ??
			null
		);
	}, [guidelineDoc, selectedGuidelineId]);

	const filteredGroups = useMemo(() => {
		if (!guidelineDoc) {
			return [];
		}
		const query = guidelineQuery.trim().toLowerCase();
		if (!query) {
			return guidelineDoc.groups;
		}
		return guidelineDoc.groups
			.map((group) => ({
				...group,
				entries: group.entries.filter((entry) => {
					const haystack =
						`${entry.levelLabel} ${entry.description}`.toLowerCase();
					return haystack.includes(query);
				}),
			}))
			.filter((group) => group.entries.length > 0);
	}, [guidelineDoc, guidelineQuery]);

	const selectedRange =
		SPONTANEOUS_RANGES.find((opt) => opt.name === rangeName) ??
		SPONTANEOUS_RANGES[0]!;
	const selectedDuration =
		SPONTANEOUS_DURATIONS.find((opt) => opt.name === durationName) ??
		SPONTANEOUS_DURATIONS[0]!;
	const selectedTarget =
		targetOptions.find((opt) => opt.name === targetName) ?? targetOptions[0]!;

	const design = computeSpontaneousDesign(
		{
			baseLevel,
			range: selectedRange,
			duration: selectedDuration,
			target: selectedTarget,
			additionalMagnitudes,
		},
		stats,
	);

	const handleSelectGuideline = (entry: ParsedGuidelineEntry) => {
		if (selectedGuidelineId === entry.id) {
			setSelectedGuidelineId(null);
			return;
		}
		setSelectedGuidelineId(entry.id);
		if (entry.level !== null) {
			setBaseLevel(entry.level);
		} else {
			baseLevelInputRef.current?.focus();
			baseLevelInputRef.current?.select();
		}
	};

	const handleBaseLevelInput = (raw: string) => {
		const parsed = Math.max(1, Math.trunc(Number(raw) || 1));
		setBaseLevel(parsed);
		if (
			selectedGuideline &&
			selectedGuideline.level !== null &&
			selectedGuideline.level !== parsed
		) {
			setSelectedGuidelineId(null);
		}
	};

	const rawFormula = `${stats.technique} ${stats.techniqueScore} + ${stats.form} ${stats.formScore} + Sta ${formatSigned(stats.stamina)}${
		auraRating > 0
			? ` + Aura ${formatSigned(stats.auraModifier)} (${auraType} ${auraRating})`
			: ''
	}`;
	const baseCtTitle = stats.isDeficient
		? `(${rawFormula}) ÷ 2 = ${stats.baseCastingTotal} (Deficient: ${stats.deficientArts.join(', ')})`
		: `${rawFormula} = ${stats.baseCastingTotal}`;

	const breakdownParts: string[] = [`Base ${design.baseLevel}`];
	if (design.range.magnitude !== 0) {
		breakdownParts.push(`+${design.range.magnitude} ${design.range.name}`);
	}
	if (design.duration.magnitude !== 0) {
		breakdownParts.push(
			`+${design.duration.magnitude} ${design.duration.name}`,
		);
	}
	if (design.target.magnitude !== 0) {
		breakdownParts.push(`+${design.target.magnitude} ${design.target.name}`);
	}
	if (design.additionalMagnitudes !== 0) {
		breakdownParts.push(`${formatSigned(design.additionalMagnitudes)} add.`);
	}
	const magBreakdown = `${breakdownParts.join(' · ')} (${formatSigned(design.totalMagnitudes)} mag)`;

	const fatigueFormulaTitle = `(${stats.unhalvedTotal} + stress die) ÷ ${design.fatigueDivisor} ≥ ${design.finalLevel}`;

	return (
		<div class="arm-spont-designer">
			<div class="arm-spont-header">
				<div class="arm-spont-title-wrap">
					<h2 class="arm-section-title">
						Spontaneous {stats.technique} {stats.form}
					</h2>
					<span class="arm-tefo-code">{stats.code}</span>
					{stats.isDeficient && (
						<span
							class="arm-pill arm-pill-warn"
							title={`Deficient ${stats.deficientArts.join(', ')}: casting totals halved`}
						>
							Def (½)
						</span>
					)}
				</div>

				<div class="arm-spont-stats-bar">
					<span class="arm-casting-badge" title={baseCtTitle}>
						CT {formatSigned(stats.baseCastingTotal)}
					</span>
					<span
						class="arm-tefo-spont-badge arm-tabular"
						title={`Spontaneous (no fatigue): floor(${stats.baseCastingTotal} / 5) = ${stats.spontaneousNoFatigue}`}
					>
						NF {stats.spontaneousNoFatigue}
					</span>
					<span
						class="arm-tefo-spont-badge arm-tabular"
						title={`Spontaneous (fatigue): (${stats.unhalvedTotal} + stress die) ÷ ${design.fatigueDivisor}`}
					>
						Fat {stats.spontaneousFatigueBase}
					</span>
				</div>
			</div>

			<section class="arm-spont-guideline-section">
				<div class="arm-spont-section-head">
					<span class="arm-subsection-title">Guideline</span>
					{hasGuidelineFile && onOpenGuidelineNote && (
						<button
							type="button"
							class="arm-small-btn"
							onClick={(e) => onOpenGuidelineNote(e.ctrlKey || e.metaKey)}
						>
							Open note
						</button>
					)}
				</div>

				{isLoadingGuidelines ? (
					<p class="arm-empty-hint">Loading guidelines...</p>
				) : guidelineDoc && guidelineDoc.entries.length > 0 ? (
					<>
						<input
							type="search"
							class="arm-full-input"
							aria-label="Filter guidelines"
							placeholder="Filter guidelines..."
							value={guidelineQuery}
							onInput={(e) =>
								setGuidelineQuery((e.target as HTMLInputElement).value)
							}
						/>

						{selectedGuideline && (
							<div class="arm-spont-selected-bar">
								<span class="arm-spont-selected-text">
									<strong>{selectedGuideline.levelLabel}:</strong>{' '}
									{selectedGuideline.description}
								</span>
								<button
									type="button"
									class="arm-small-btn"
									onClick={() => setSelectedGuidelineId(null)}
								>
									Clear
								</button>
							</div>
						)}

						<div
							class="arm-spont-guideline-list"
							role="listbox"
							aria-label={`${stats.technique} ${stats.form} guidelines`}
						>
							{filteredGroups.length === 0 ? (
								<p class="arm-empty-hint">
									No guidelines match the current filter.
								</p>
							) : (
								filteredGroups.map((group) => (
									<div
										key={group.levelLabel}
										class="arm-spont-guideline-group"
									>
										<div class="arm-spont-guideline-group-title">
											{group.levelLabel}
										</div>
										{group.entries.map((entry) => {
											const isSelected = selectedGuidelineId === entry.id;
											return (
												<button
													key={entry.id}
													type="button"
													role="option"
													aria-selected={isSelected}
													class={`arm-spont-guideline-item ${isSelected ? 'is-selected' : ''}`}
													onClick={() => handleSelectGuideline(entry)}
												>
													<span class="arm-spont-guideline-level arm-tabular">
														{entry.level !== null
															? `Lvl ${entry.level}`
															: entry.isGeneral
																? 'Gen'
																: entry.levelLabel}
													</span>
													<span class="arm-spont-guideline-desc">
														{entry.description}
													</span>
												</button>
											);
										})}
									</div>
								))
							)}
						</div>
					</>
				) : (
					<p class="arm-empty-hint">
						No parsed guidelines found for {stats.technique} {stats.form}—enter
						a base level manually below.
					</p>
				)}
			</section>

			<section class="arm-spont-params-grid">
				<label class="arm-field">
					<span class="arm-label">Base level</span>
					<input
						ref={baseLevelInputRef}
						type="number"
						min={1}
						step={1}
						class="arm-inline-input arm-tabular"
						aria-label="Base level"
						value={baseLevel}
						onInput={(e) =>
							handleBaseLevelInput((e.target as HTMLInputElement).value)
						}
					/>
				</label>

				<label class="arm-field">
					<span class="arm-label">Range</span>
					<select
						class="arm-inline-select"
						aria-label="Range"
						value={selectedRange.name}
						onChange={(e) =>
							setRangeName((e.target as HTMLSelectElement).value)
						}
					>
						{SPONTANEOUS_RANGES.map((opt) => (
							<option key={opt.name} value={opt.name}>
								{opt.name} (+{opt.magnitude})
							</option>
						))}
					</select>
				</label>

				<label class="arm-field">
					<span class="arm-label">Duration</span>
					<select
						class="arm-inline-select"
						aria-label="Duration"
						value={selectedDuration.name}
						onChange={(e) =>
							setDurationName((e.target as HTMLSelectElement).value)
						}
					>
						{SPONTANEOUS_DURATIONS.map((opt) => (
							<option key={opt.name} value={opt.name}>
								{opt.name} (+{opt.magnitude})
							</option>
						))}
					</select>
				</label>

				<label class="arm-field">
					<span class="arm-label">Target</span>
					<select
						class="arm-inline-select"
						aria-label="Target"
						value={selectedTarget.name}
						onChange={(e) =>
							setTargetName((e.target as HTMLSelectElement).value)
						}
					>
						{targetOptions.map((opt) => (
							<option key={opt.name} value={opt.name}>
								{opt.name} (+{opt.magnitude})
							</option>
						))}
					</select>
				</label>

				<div class="arm-field">
					<span class="arm-label">Additional magnitudes</span>
					<div class="arm-spont-mag-control">
						<button
							type="button"
							class="arm-icon-btn"
							aria-label="Decrease additional magnitudes"
							onClick={() => setAdditionalMagnitudes((prev) => prev - 1)}
						>
							−
						</button>
						<input
							type="number"
							step={1}
							class="arm-num-input arm-tabular"
							aria-label="Additional magnitudes"
							value={additionalMagnitudes}
							onInput={(e) => {
								const raw = (e.target as HTMLInputElement).value.trim();
								setAdditionalMagnitudes(
									raw === '' || raw === '-' ? 0 : Math.trunc(Number(raw) || 0),
								);
							}}
						/>
						<button
							type="button"
							class="arm-icon-btn"
							aria-label="Increase additional magnitudes"
							onClick={() => setAdditionalMagnitudes((prev) => prev + 1)}
						>
							+
						</button>
					</div>
				</div>
			</section>

			<section
				class={`arm-spont-summary ${design.exceedsSpontaneousLimit ? 'is-warning' : ''}`}
			>
				<div class="arm-spont-level-row">
					<div>
						<div class="arm-vital-label">Final spell level</div>
						<div class="arm-tiny arm-muted arm-tabular">{magBreakdown}</div>
					</div>
					<div
						class={`arm-spont-level-value arm-tabular ${design.exceedsSpontaneousLimit ? 'is-warning' : ''}`}
					>
						Level {design.finalLevel}
					</div>
				</div>

				{design.exceedsSpontaneousLimit ? (
					<p class="arm-spont-limit-warning">
						Spells above Level 50 require a Ritual and cannot be cast
						spontaneously.
					</p>
				) : (
					<div class="arm-spont-feasibility-grid">
						<div
							class={`arm-spont-feasibility-tile ${design.canCastWithoutFatigue ? 'is-ready' : ''}`}
						>
							<span class="arm-vital-label">No fatigue</span>
							<span class="arm-spont-feasibility-value">
								{design.canCastWithoutFatigue ? 'Auto-cast' : 'Unavailable'}
							</span>
							<span class="arm-tiny arm-muted arm-tabular">
								{design.canCastWithoutFatigue
									? `NF ${stats.spontaneousNoFatigue} ≥ ${design.finalLevel}`
									: `Max level ${stats.spontaneousNoFatigue}`}
							</span>
						</div>

						<div
							class={`arm-spont-feasibility-tile ${design.neededStressDie <= 0 ? 'is-ready' : ''}`}
							title={fatigueFormulaTitle}
						>
							<span class="arm-vital-label">With fatigue</span>
							<span class="arm-spont-feasibility-value arm-tabular">
								{design.neededStressDie <= 0
									? 'Auto (non-botch)'
									: `Need ${design.neededStressDie}+ on stress die`}
							</span>
							<span class="arm-tiny arm-muted arm-tabular">
								{fatigueFormulaTitle}
							</span>
						</div>
					</div>
				)}
			</section>
		</div>
	);
}
