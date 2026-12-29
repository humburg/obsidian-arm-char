import type { JSX } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import {
	formatHalvingFraction,
	formatSigned,
} from '../../domain/character/rules';
import {
	SPONTANEOUS_DURATIONS,
	SPONTANEOUS_RANGES,
	computeSpontaneousDesign,
	createSpontaneousContext,
	findDurationOption,
	findRangeOption,
	findTargetOption,
	getSpontaneousTargets,
	type CeremonialSpaceId,
	type GesturesOptionId,
	type ParsedGuidelineDocument,
	type ParsedGuidelineEntry,
	type SpontaneousCastingMode,
	type WordsOptionId,
} from '../../domain/character/spontaneous';
import type { DerivedCharacterSummary } from '../../domain/character/types';
import {
	formatTeFoCode,
	type Form,
	type Realm,
	type RealmAlignment,
	type Technique,
} from '../../domain/shared/types';
import { GuidelinePickerSection } from './GuidelinePickerSection';
import { SpellParametersGrid } from './SpellParametersGrid';
import { SpontaneousOptionsPanel } from './SpontaneousOptionsPanel';
import { SpontaneousResultsPanel } from './SpontaneousResultsPanel';

export interface SpontaneousSpellDesignerProps {
	technique: Technique;
	form: Form;
	derived: DerivedCharacterSummary;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	realmAlignment: RealmAlignment;
	guidelineDoc: ParsedGuidelineDocument | null;
	isLoadingGuidelines: boolean;
	hasGuidelineFile: boolean;
	onOpenGuidelineNote?: (newLeaf: boolean) => void;
}

/**
 * Interactive Ars Magica Definitive Edition spontaneous spell designer UI
 * hosted inside `SpontaneousSpellModal`.
 */
export function SpontaneousSpellDesigner({
	technique,
	form,
	derived,
	auraRating,
	auraType,
	auraModifier,
	realmAlignment,
	guidelineDoc,
	isLoadingGuidelines,
	hasGuidelineFile,
	onOpenGuidelineNote,
}: SpontaneousSpellDesignerProps): JSX.Element {
	const context = useMemo(
		() =>
			createSpontaneousContext(
				technique,
				form,
				derived,
				auraRating,
				auraType,
				auraModifier,
				realmAlignment,
			),
		[technique, form, derived, auraRating, auraType, auraModifier, realmAlignment],
	);

	const targetOptions = useMemo(
		() => getSpontaneousTargets(technique),
		[technique],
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

	// Casting options state
	const [castingMode, setCastingMode] = useState<SpontaneousCastingMode>(
		context.castingTraits.ceremonialSpontaneous ? 'ceremonial' : 'standard',
	);
	const [words, setWords] = useState<WordsOptionId>('firm');
	const [gestures, setGestures] = useState<GesturesOptionId>('bold');
	const [techniqueRequisites, setTechniqueRequisites] = useState<Technique[]>(
		[],
	);
	const [formRequisites, setFormRequisites] = useState<Form[]>([]);
	const [techniqueVisPawns, setTechniqueVisPawns] = useState<number>(0);
	const [formVisPawns, setFormVisPawns] = useState<number>(0);
	const [ceremonialPropBonus, setCeremonialPropBonus] = useState<number>(0);
	const [ceremonialSpace, setCeremonialSpace] =
		useState<CeremonialSpaceId>('none');
	const [applyMagicalFocus, setApplyMagicalFocus] = useState<boolean>(false);
	const [selectedPotentIndex, setSelectedPotentIndex] = useState<number>(-1);
	const [applyCyclicPositive, setApplyCyclicPositive] =
		useState<boolean>(false);
	const [applyCyclicNegative, setApplyCyclicNegative] =
		useState<boolean>(false);
	const [applySpecialCircumstances, setApplySpecialCircumstances] =
		useState<boolean>(false);
	const [applyDeleteriousCircumstances, setApplyDeleteriousCircumstances] =
		useState<boolean>(false);
	const [similarSpellMagnitude, setSimilarSpellMagnitude] = useState<number>(0);
	const [desiredPenetration, setDesiredPenetration] = useState<number>(0);
	const [penetrationMultiplier, setPenetrationMultiplier] = useState<number>(1);
	const [isForeignRegio, setIsForeignRegio] = useState<boolean>(false);
	const [showOptions, setShowOptions] = useState<boolean>(false);

	const baseLevelInputRef = useRef<HTMLInputElement>(null);

	const selectedGuideline: ParsedGuidelineEntry | null = useMemo(() => {
		if (!selectedGuidelineId || !guidelineDoc) {
			return null;
		}
		return (
			guidelineDoc.entries.find((entry) => entry.id === selectedGuidelineId) ??
			null
		);
	}, [guidelineDoc, selectedGuidelineId]);

	const selectedRange = findRangeOption(rangeName);
	const selectedDuration = findDurationOption(durationName);
	const selectedTarget = findTargetOption(targetName, technique);

	const baseRange = selectedGuideline
		? findRangeOption(selectedGuideline.baseRange)
		: SPONTANEOUS_RANGES[0]!;
	const baseDuration = selectedGuideline
		? findDurationOption(selectedGuideline.baseDuration)
		: SPONTANEOUS_DURATIONS[0]!;
	const baseTarget = selectedGuideline
		? findTargetOption(selectedGuideline.baseTarget, technique)
		: targetOptions[0]!;

	const selectedPotentBonus =
		selectedPotentIndex >= 0
			? (context.castingTraits.potentMagic[selectedPotentIndex]?.bonus ?? 0)
			: 0;

	const design = computeSpontaneousDesign(
		{
			baseLevel,
			baseRange,
			baseDuration,
			baseTarget,
			guidelineRequiresRitual: selectedGuideline?.requiresRitual ?? false,
			range: selectedRange,
			duration: selectedDuration,
			target: selectedTarget,
			additionalMagnitudes,
			techniqueRequisites,
			formRequisites,
			castingMode,
			words,
			gestures,
			techniqueVisPawns,
			formVisPawns,
			ceremonialPropBonus,
			ceremonialSpace,
			applyMagicalFocus,
			potentMagicBonus: selectedPotentBonus,
			applyCyclicPositive,
			applyCyclicNegative,
			applySpecialCircumstances,
			applyDeleteriousCircumstances,
			similarSpellMagnitude,
			desiredPenetration,
			penetrationMultiplier,
			isForeignRegio,
		},
		context,
	);

	const handleSelectGuideline = (entry: ParsedGuidelineEntry) => {
		if (selectedGuidelineId === entry.id) {
			setSelectedGuidelineId(null);
			return;
		}
		setSelectedGuidelineId(entry.id);
		if (entry.hasCustomBaseRdt) {
			setRangeName(entry.baseRange);
			setDurationName(entry.baseDuration);
			setTargetName(entry.baseTarget);
		}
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

	const toggleTechniqueRequisite = (tech: Technique) => {
		setTechniqueRequisites((prev) =>
			prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech],
		);
	};

	const toggleFormRequisite = (f: Form) => {
		setFormRequisites((prev) =>
			prev.includes(f) ? prev.filter((item) => item !== f) : [...prev, f],
		);
	};

	const activeOptionCount =
		(design.castingMode !== 'standard' ? 1 : 0) +
		(design.wordsModifier !== 0 || design.gesturesModifier !== 0 ? 1 : 0) +
		design.techniqueRequisites.length +
		design.formRequisites.length +
		(design.visBonus > 0 ? 1 : 0) +
		(design.ceremonialPropBonus > 0 || ceremonialSpace !== 'none' ? 1 : 0) +
		(design.magicalFocusBonus > 0 ? 1 : 0) +
		(design.potentMagicBonus > 0 ? 1 : 0) +
		(design.situationalScoreBonus !== 0 ? 1 : 0) +
		(design.deleteriousApplied ? 1 : 0) +
		(design.castingTotalBonus > 0 ? 1 : 0) +
		(design.desiredPenetration > 0 || penetrationMultiplier > 1 ? 1 : 0) +
		(isForeignRegio ? 1 : 0);

	const code = formatTeFoCode(technique, form);

	return (
		<div class="arm-spont-designer">
			<div class="arm-spont-header">
				<div class="arm-spont-title-wrap">
					<h2 class="arm-section-title">
						Spontaneous {technique} {form}
					</h2>
					<span class="arm-tefo-code">{code}</span>
					{design.deficientArts.length > 0 && (
						<span
							class="arm-pill arm-pill-warn"
							title={`Deficient ${design.deficientArts.join(', ')}: casting totals ÷${design.deficientDivisor}`}
						>
							Def ({formatHalvingFraction(design.deficientDivisor)})
						</span>
					)}
					{context.castingTraits.diedneMagic && (
						<span
							class="arm-pill"
							title="Diedne Magic: non-fatiguing ÷2 (stress die) and fatiguing doubles lowest Art"
						>
							Diedne
						</span>
					)}
				</div>

				<div class="arm-spont-stats-bar">
					<span class="arm-casting-badge arm-tabular">
						Score {formatSigned(design.castingScore)}
					</span>
					<span class="arm-tefo-spont-badge arm-tabular">
						NF {design.noFatigueAvailable ? design.noFatigueTotal : '—'}
					</span>
					<span class="arm-tefo-spont-badge arm-tabular">
						Fat {design.fatigueAvailable ? design.fatigueBaseTotal : '—'}
					</span>
				</div>
			</div>

			<GuidelinePickerSection
				technique={technique}
				form={form}
				mode="spontaneous"
				guidelineDoc={guidelineDoc}
				isLoadingGuidelines={isLoadingGuidelines}
				hasGuidelineFile={hasGuidelineFile}
				selectedGuidelineId={selectedGuidelineId}
				guidelineQuery={guidelineQuery}
				onQueryChange={setGuidelineQuery}
				onSelectGuideline={handleSelectGuideline}
				onClearGuideline={() => setSelectedGuidelineId(null)}
				onOpenGuidelineNote={onOpenGuidelineNote}
			/>

			<SpellParametersGrid
				baseLevel={baseLevel}
				baseLevelInputRef={baseLevelInputRef}
				rangeName={selectedRange.name}
				durationName={selectedDuration.name}
				targetName={selectedTarget.name}
				additionalMagnitudes={additionalMagnitudes}
				rangeOptions={SPONTANEOUS_RANGES}
				durationOptions={SPONTANEOUS_DURATIONS}
				targetOptions={targetOptions}
				onBaseLevelInput={handleBaseLevelInput}
				onRangeChange={setRangeName}
				onDurationChange={setDurationName}
				onTargetChange={setTargetName}
				onAdditionalMagnitudesChange={setAdditionalMagnitudes}
			/>

			<div class="arm-spont-options-toggle-bar">
				<button
					type="button"
					class="arm-small-btn"
					aria-expanded={showOptions}
					onClick={() => setShowOptions((prev) => !prev)}
				>
					{showOptions ? '▾ Hide casting options' : '▸ Casting options'}
					{activeOptionCount > 0 ? ` (${activeOptionCount} active)` : ''}
				</button>
			</div>

			{showOptions && (
				<SpontaneousOptionsPanel
					context={context}
					design={design}
					castingMode={castingMode}
					words={words}
					gestures={gestures}
					techniqueRequisites={techniqueRequisites}
					formRequisites={formRequisites}
					techniqueVisPawns={techniqueVisPawns}
					formVisPawns={formVisPawns}
					ceremonialPropBonus={ceremonialPropBonus}
					ceremonialSpace={ceremonialSpace}
					applyMagicalFocus={applyMagicalFocus}
					selectedPotentIndex={selectedPotentIndex}
					applyCyclicPositive={applyCyclicPositive}
					applyCyclicNegative={applyCyclicNegative}
					applySpecialCircumstances={applySpecialCircumstances}
					applyDeleteriousCircumstances={applyDeleteriousCircumstances}
					similarSpellMagnitude={similarSpellMagnitude}
					desiredPenetration={desiredPenetration}
					penetrationMultiplier={penetrationMultiplier}
					isForeignRegio={isForeignRegio}
					onCastingModeChange={setCastingMode}
					onWordsChange={setWords}
					onGesturesChange={setGestures}
					onToggleTechniqueRequisite={toggleTechniqueRequisite}
					onToggleFormRequisite={toggleFormRequisite}
					onTechniqueVisChange={setTechniqueVisPawns}
					onFormVisChange={setFormVisPawns}
					onCeremonialPropChange={setCeremonialPropBonus}
					onCeremonialSpaceChange={setCeremonialSpace}
					onToggleMagicalFocus={setApplyMagicalFocus}
					onSelectPotentIndex={setSelectedPotentIndex}
					onToggleCyclicPositive={setApplyCyclicPositive}
					onToggleCyclicNegative={setApplyCyclicNegative}
					onToggleSpecialCircumstances={setApplySpecialCircumstances}
					onToggleDeleteriousCircumstances={setApplyDeleteriousCircumstances}
					onSimilarSpellMagnitudeChange={setSimilarSpellMagnitude}
					onDesiredPenetrationChange={setDesiredPenetration}
					onPenetrationMultiplierChange={setPenetrationMultiplier}
					onToggleForeignRegio={setIsForeignRegio}
				/>
			)}

			<SpontaneousResultsPanel context={context} design={design} />
		</div>
	);
}
