import type { JSX } from 'preact';
import { computeCreationSummary } from '../../domain/character/creation-rules';
import {
	finalizeCreation,
	syncCharacterFromCreation,
} from '../../domain/character/creation-sync';
import type { CreationStageId } from '../../domain/character/creation-types';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { usePluginContext } from '../context/plugin-context';
import { ApprenticeshipStage } from './ApprenticeshipStage';
import { CharacteristicsStage } from './CharacteristicsStage';
import { ConceptStage } from './ConceptStage';
import { CreationStepper } from './CreationStepper';
import { EarlyChildhoodStage } from './EarlyChildhoodStage';
import { FinalTouchesStage } from './FinalTouchesStage';
import { LaterLifeStage } from './LaterLifeStage';
import { PostGauntletStage } from './PostGauntletStage';
import { VirtuesFlawsStage } from './VirtuesFlawsStage';

export interface CharacterCreationWizardProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	body: string;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
	onBodyChange: (nextBody: string) => void;
	onPreviewSheet: () => void;
	onFinished: () => void;
}

/**
 * In-sheet guided Ars Magica Definitive Edition character creation workspace.
 * Persists stage allocations continuously into `arm-data` and synchronizes
 * every edit live onto the canonical character sheet fields.
 */
export function CharacterCreationWizard({
	state,
	derived,
	body,
	sourcePath,
	onChange,
	onBodyChange,
	onPreviewSheet,
	onFinished,
}: CharacterCreationWizardProps): JSX.Element {
	const { referenceIndex } = usePluginContext();
	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const summary = computeCreationSummary(state, derived, referenceIndex);
	const currentStage: CreationStageId = summary.activeStages.includes(
		creation.currentStage,
	)
		? creation.currentStage
		: (summary.activeStages[0] ?? 'concept');

	const currentIndex = summary.activeStages.indexOf(currentStage);
	const prevStage =
		currentIndex > 0 ? summary.activeStages[currentIndex - 1] : undefined;
	const nextStage =
		currentIndex >= 0 && currentIndex < summary.activeStages.length - 1
			? summary.activeStages[currentIndex + 1]
			: undefined;

	const handleUpdate = (draft: CharacterData) => {
		const synced = syncCharacterFromCreation(draft, referenceIndex);
		onChange(synced);
	};

	const setStage = (stage: CreationStageId) => {
		onChange({
			...state,
			creation: {
				...creation,
				currentStage: stage,
			},
		});
	};

	const handleFinish = (removeCreationData = false) => {
		const completed = finalizeCreation(state, referenceIndex, {
			removeCreationData,
		});
		onChange(completed);
		onFinished();
	};

	return (
		<div class="arm-sheet arm-creation-wizard">
			<CreationStepper
				state={state}
				summary={summary}
				currentStage={currentStage}
				onSelectStage={setStage}
				onPreviewSheet={onPreviewSheet}
				onJumpToFinish={() => setStage('final-touches')}
			/>

			<div class="arm-creation-stage-body">
				{currentStage === 'concept' && (
					<ConceptStage
						state={state}
						summary={summary}
						body={body}
						onUpdate={handleUpdate}
						onBodyChange={onBodyChange}
					/>
				)}
				{currentStage === 'virtues-flaws' && (
					<VirtuesFlawsStage
						state={state}
						derived={derived}
						summary={summary}
						sourcePath={sourcePath}
						onUpdate={handleUpdate}
					/>
				)}
				{currentStage === 'characteristics' && (
					<CharacteristicsStage
						state={state}
						derived={derived}
						summary={summary}
						onUpdate={handleUpdate}
					/>
				)}
				{currentStage === 'early-childhood' && (
					<EarlyChildhoodStage
						state={state}
						derived={derived}
						summary={summary}
						sourcePath={sourcePath}
						onUpdate={handleUpdate}
					/>
				)}
				{currentStage === 'later-life' && (
					<LaterLifeStage
						state={state}
						derived={derived}
						summary={summary}
						sourcePath={sourcePath}
						onUpdate={handleUpdate}
					/>
				)}
				{currentStage === 'apprenticeship' && (
					<ApprenticeshipStage
						state={state}
						derived={derived}
						summary={summary}
						sourcePath={sourcePath}
						onUpdate={handleUpdate}
					/>
				)}
				{currentStage === 'post-gauntlet' && (
					<PostGauntletStage
						state={state}
						derived={derived}
						summary={summary}
						sourcePath={sourcePath}
						onUpdate={handleUpdate}
					/>
				)}
				{currentStage === 'final-touches' && (
					<FinalTouchesStage
						state={state}
						derived={derived}
						summary={summary}
						body={body}
						sourcePath={sourcePath}
						onUpdate={handleUpdate}
						onBodyChange={onBodyChange}
						onJumpToStage={setStage}
						onFinish={handleFinish}
					/>
				)}
			</div>

			<footer class="arm-card arm-creation-footer">
				<div>
					{prevStage ? (
						<button type="button" onClick={() => setStage(prevStage)}>
							← {summary.stageStatuses[prevStage].shortLabel}
						</button>
					) : (
						<span class="arm-tiny arm-muted">
							Step 1 of {summary.activeStages.length}
						</span>
					)}
				</div>
				<div class="arm-tiny arm-muted">
					Step {currentIndex + 1} of {summary.activeStages.length}
				</div>
				<div>
					{nextStage ? (
						<button
							type="button"
							class="mod-cta"
							onClick={() => setStage(nextStage)}
						>
							{summary.stageStatuses[nextStage].shortLabel} →
						</button>
					) : (
						<button
							type="button"
							class="mod-cta"
							onClick={() => handleFinish(false)}
						>
							Finish &amp; play
						</button>
					)}
				</div>
			</footer>
		</div>
	);
}
