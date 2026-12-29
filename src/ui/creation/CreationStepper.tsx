import type { JSX } from 'preact';
import type {
	CreationStageId,
	CreationSummary,
	StageStatusKind,
} from '../../domain/character/creation-types';
import type { CharacterData } from '../../domain/character/types';

export interface CreationStepperProps {
	state: CharacterData;
	summary: CreationSummary;
	currentStage: CreationStageId;
	onSelectStage: (stage: CreationStageId) => void;
	onPreviewSheet: () => void;
	onJumpToFinish: () => void;
}

function statusIndicator(status: StageStatusKind): string {
	switch (status) {
		case 'complete':
			return '✓';
		case 'warning':
			return '!';
		case 'remaining':
			return '•';
		default:
			return '○';
	}
}

/**
 * Persistent top wizard header and clickable horizontal stage stepper showing
 * live remaining-point pills and rule-check status for every active creation stage.
 */
export function CreationStepper({
	state,
	summary,
	currentStage,
	onSelectStage,
	onPreviewSheet,
	onJumpToFinish,
}: CreationStepperProps): JSX.Element {
	const isMagus = state.characterType === 'Magus';

	return (
		<header class="arm-card arm-creation-header">
			<div class="arm-creation-header-top">
				<div class="arm-creation-title-block">
					<div class="arm-title-line">
						<h1 class="arm-sheet-title">{state.name || 'New character'}</h1>
						<span class="arm-badge arm-badge-type">{state.characterType}</span>
						{isMagus && state.house.trim() && (
							<span class="arm-badge">House {state.house.trim()}</span>
						)}
						<span class="arm-badge">Age {state.age}</span>
						<span class="arm-pill arm-pill-minor">Guided creation</span>
					</div>
				</div>

				<div class="arm-header-controls">
					<button type="button" onClick={onPreviewSheet}>
						View live sheet
					</button>
					{currentStage !== 'final-touches' && (
						<button type="button" class="mod-cta" onClick={onJumpToFinish}>
							Review &amp; finish
						</button>
					)}
				</div>
			</div>

			<nav
				class="arm-creation-stepper"
				aria-label="Character creation stages"
			>
				{summary.activeStages.map((stageId, idx) => {
					const info = summary.stageStatuses[stageId];
					const isActive = stageId === currentStage;
					return (
						<button
							key={stageId}
							type="button"
							aria-current={isActive ? 'step' : undefined}
							class={`arm-step-pill is-${info.status} ${isActive ? 'is-active' : ''}`}
							onClick={() => onSelectStage(stageId)}
						>
							<span class="arm-step-head">
								<span class="arm-step-num" aria-hidden="true">
									{info.status === 'complete' || info.status === 'warning'
										? statusIndicator(info.status)
										: idx + 1}
								</span>
								<span class="arm-step-label">{info.shortLabel}</span>
							</span>
							<span class="arm-step-badge arm-tabular">{info.badgeText}</span>
						</button>
					);
				})}
			</nav>
		</header>
	);
}
