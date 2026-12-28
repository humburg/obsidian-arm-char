import type { JSX, RefObject } from 'preact';
import type { SpellParameterOption } from '../../domain/character/spell-design';

export interface SpellParametersGridProps {
	baseLevel: number;
	baseLevelInputRef?: RefObject<HTMLInputElement | null>;
	rangeName: string;
	durationName: string;
	targetName: string;
	additionalMagnitudes: number;
	rangeOptions: readonly SpellParameterOption[];
	durationOptions: readonly SpellParameterOption[];
	targetOptions: readonly SpellParameterOption[];
	onBaseLevelInput: (raw: string) => void;
	onRangeChange: (name: string) => void;
	onDurationChange: (name: string) => void;
	onTargetChange: (name: string) => void;
	onAdditionalMagnitudesChange: (next: number) => void;
}

function formatParamOptionLabel(opt: SpellParameterOption): string {
	const mag = `+${opt.magnitude}`;
	return opt.ritualOnly ? `${opt.name} (${mag}, Ritual)` : `${opt.name} (${mag})`;
}

/**
 * Shared Base Level, Range, Duration, Target, and Additional Magnitudes grid
 * used by both spontaneous and formulaic spell designers.
 */
export function SpellParametersGrid({
	baseLevel,
	baseLevelInputRef,
	rangeName,
	durationName,
	targetName,
	additionalMagnitudes,
	rangeOptions,
	durationOptions,
	targetOptions,
	onBaseLevelInput,
	onRangeChange,
	onDurationChange,
	onTargetChange,
	onAdditionalMagnitudesChange,
}: SpellParametersGridProps): JSX.Element {
	return (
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
						onBaseLevelInput((e.target as HTMLInputElement).value)
					}
				/>
			</label>

			<label class="arm-field">
				<span class="arm-label">Range</span>
				<select
					class="arm-inline-select"
					aria-label="Range"
					value={rangeName}
					onChange={(e) =>
						onRangeChange((e.target as HTMLSelectElement).value)
					}
				>
					{rangeOptions.map((opt) => (
						<option key={opt.name} value={opt.name}>
							{formatParamOptionLabel(opt)}
						</option>
					))}
				</select>
			</label>

			<label class="arm-field">
				<span class="arm-label">Duration</span>
				<select
					class="arm-inline-select"
					aria-label="Duration"
					value={durationName}
					onChange={(e) =>
						onDurationChange((e.target as HTMLSelectElement).value)
					}
				>
					{durationOptions.map((opt) => (
						<option key={opt.name} value={opt.name}>
							{formatParamOptionLabel(opt)}
						</option>
					))}
				</select>
			</label>

			<label class="arm-field">
				<span class="arm-label">Target</span>
				<select
					class="arm-inline-select"
					aria-label="Target"
					value={targetName}
					onChange={(e) =>
						onTargetChange((e.target as HTMLSelectElement).value)
					}
				>
					{targetOptions.map((opt) => (
						<option key={opt.name} value={opt.name}>
							{formatParamOptionLabel(opt)}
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
						onClick={() =>
							onAdditionalMagnitudesChange(additionalMagnitudes - 1)
						}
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
							onAdditionalMagnitudesChange(
								raw === '' || raw === '-' ? 0 : Math.trunc(Number(raw) || 0),
							);
						}}
					/>
					<button
						type="button"
						class="arm-icon-btn"
						aria-label="Increase additional magnitudes"
						onClick={() =>
							onAdditionalMagnitudesChange(additionalMagnitudes + 1)
						}
					>
						+
					</button>
				</div>
			</div>
		</section>
	);
}
