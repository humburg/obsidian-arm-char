import { type App, type TFile, normalizePath } from 'obsidian';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { computeStartingSpellMaxLevel } from '../../domain/character/creation-rules';
import {
	formatHalvingFraction,
	formatSigned,
} from '../../domain/character/rules';
import {
	SPELL_DURATIONS,
	SPELL_RANGES,
	buildModifiedSpellBaseline,
	computeFormulaicDesign,
	createFormulaicContext,
	findDurationOption,
	findRangeOption,
	findTargetOption,
	formatMagnitudeBreakdown,
	getSpellTargets,
	hasModifiedSpellChanged,
	suggestModifiedSpellName,
	type ModifiedSpellBaseline,
	type ModifiedSpellSnapshot,
	type SpellValidationIssue,
} from '../../domain/character/spell-design';
import {
	getSpellOptionKnownStatus,
	type KnownSpellIndex,
} from '../../domain/character/spell-picker';
import type {
	ParsedGuidelineDocument,
	ParsedGuidelineEntry,
} from '../../domain/character/spontaneous-guidelines';
import type {
	DerivedCharacterSummary,
	PotentMagicTier,
} from '../../domain/character/types';
import {
	FORMS,
	TECHNIQUES,
	formatTeFoCode,
	type Form,
	type Realm,
	type Technique,
} from '../../domain/shared/types';
import type { ArmCharSettings } from '../../settings/types';
import { openNoteLink } from '../../vault/link-actions';
import type { ReferenceIndex } from '../../vault/reference-index';
import type { SpellRef } from '../../vault/reference-types';
import {
	createDesignedSpellNote,
	loadParsedGuidelineDoc,
	loadSpellDescription,
	resolveGuidelineFileForTeFo,
} from '../../vault/spell-note-actions';
import {
	resolveDefaultSpellsFolder,
	sanitizeSpellFilename,
} from '../../vault/spell-note-format';
import { formatWikilink } from '../../vault/wikilink';
import { GuidelinePickerSection } from './GuidelinePickerSection';
import { RequisitesChipPicker } from './RequisitesChipPicker';
import { SpellParametersGrid } from './SpellParametersGrid';
import { ValidationIssuesList } from './ValidationIssuesList';

export interface SpellPickerDesignContext {
	derived: DerivedCharacterSummary;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	sourcePath: string;
	settings: ArmCharSettings;
	/** When true (Apprenticeship stage), warns when a spell exceeds the starting max spell level. */
	checkStartingSpellCap?: boolean;
}

export interface FormulaicSpellCreatedResult {
	ref: string;
	label: string;
	isGeneral?: boolean;
	level?: number;
	spell?: SpellRef;
	magicalFocus?: boolean;
	potentMagic?: PotentMagicTier;
}

export interface FormulaicSpellDesignerProps {
	app: App;
	referenceIndex: ReferenceIndex;
	designContext: SpellPickerDesignContext;
	sourceSpell?: SpellRef;
	knownSpellIndex?: KnownSpellIndex;
	initialName?: string;
	initialTechnique?: Technique;
	initialForm?: Form;
	initialMagicalFocus?: boolean;
	initialPotentMagicIndex?: number;
	onBack: () => void;
	onCloseModal: () => void;
	onCreated: (result: FormulaicSpellCreatedResult) => void;
}

/**
 * Interactive Ars Magica Definitive Edition formulaic & ritual spell designer,
 * reusing shared guideline, parameter, requisite, and validation components with
 * the spontaneous spell designer and saving new or modified spells as vault notes.
 */
export function FormulaicSpellDesigner({
	app,
	referenceIndex,
	designContext,
	sourceSpell,
	knownSpellIndex,
	initialName = '',
	initialTechnique = 'Creo',
	initialForm = 'Animal',
	initialMagicalFocus = false,
	initialPotentMagicIndex = -1,
	onBack,
	onCloseModal,
	onCreated,
}: FormulaicSpellDesignerProps): JSX.Element {
	const { derived, auraRating, auraType, auraModifier, sourcePath, settings } =
		designContext;
	const { castingTraits } = derived;
	const potentMagicList = castingTraits.potentMagic;

	const initialBaseline = useMemo(
		() => (sourceSpell ? buildModifiedSpellBaseline(sourceSpell) : null),
		[sourceSpell],
	);

	const [spellName, setSpellName] = useState(
		() => initialBaseline?.name ?? initialName,
	);
	const [technique, setTechnique] = useState<Technique>(
		() => initialBaseline?.technique ?? initialTechnique,
	);
	const [form, setForm] = useState<Form>(
		() => initialBaseline?.form ?? initialForm,
	);
	const [guidelineQuery, setGuidelineQuery] = useState('');
	const [selectedGuidelineId, setSelectedGuidelineId] = useState<string | null>(
		null,
	);
	const [guidelineFile, setGuidelineFile] = useState<TFile | null>(null);
	const [guidelineDoc, setGuidelineDoc] =
		useState<ParsedGuidelineDocument | null>(null);
	const [isLoadingGuidelines, setIsLoadingGuidelines] = useState(false);

	const [baseLevel, setBaseLevel] = useState<number>(
		() => initialBaseline?.baseLevel ?? 1,
	);
	const [rangeName, setRangeName] = useState<string>(
		() => initialBaseline?.rangeName ?? SPELL_RANGES[0]?.name ?? 'Personal',
	);
	const [durationName, setDurationName] = useState<string>(
		() => initialBaseline?.durationName ?? SPELL_DURATIONS[0]?.name ?? 'Momentary',
	);
	const [targetName, setTargetName] = useState<string>(
		() => initialBaseline?.targetName ?? 'Individual',
	);
	const [additionalMagnitudes, setAdditionalMagnitudes] = useState<number>(
		() => initialBaseline?.additionalMagnitudes ?? 0,
	);
	const [manualRitual, setManualRitual] = useState<boolean>(
		() => initialBaseline?.isRitual ?? false,
	);
	const [applyMagicalFocus, setApplyMagicalFocus] = useState<boolean>(
		Boolean(initialMagicalFocus && castingTraits.hasMagicalFocus),
	);
	const [selectedPotentIndex, setSelectedPotentIndex] = useState<number>(
		initialPotentMagicIndex >= 0 &&
			initialPotentMagicIndex < potentMagicList.length
			? initialPotentMagicIndex
			: -1,
	);
	const [techniqueRequisites, setTechniqueRequisites] = useState<Technique[]>(
		() => [...(initialBaseline?.techniqueRequisites ?? [])],
	);
	const [formRequisites, setFormRequisites] = useState<Form[]>(() => [
		...(initialBaseline?.formRequisites ?? []),
	]);
	const [showRequisites, setShowRequisites] = useState<boolean>(
		() =>
			(initialBaseline?.techniqueRequisites.length ?? 0) +
				(initialBaseline?.formRequisites.length ?? 0) >
			0,
	);
	const [description, setDescription] = useState<string>('');
	const [baselineDescription, setBaselineDescription] = useState<string>('');
	const descriptionDirtyRef = useRef(false);
	const [folderPath, setFolderPath] = useState<string>(() =>
		resolveDefaultSpellsFolder(settings),
	);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState<boolean>(false);

	const nameInputRef = useRef<HTMLInputElement>(null);
	const baseLevelInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		nameInputRef.current?.focus();
	}, []);

	useEffect(() => {
		if (!sourceSpell) {
			return;
		}
		let cancelled = false;
		void loadSpellDescription(app, sourceSpell.path).then((loaded) => {
			if (cancelled) {
				return;
			}
			setBaselineDescription(loaded);
			if (!descriptionDirtyRef.current) {
				setDescription(loaded);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [app, sourceSpell]);

	const effectiveBaseline = useMemo<ModifiedSpellBaseline | null>(() => {
		if (!initialBaseline) {
			return null;
		}
		return {
			...initialBaseline,
			description: baselineDescription,
		};
	}, [initialBaseline, baselineDescription]);

	const guidelines = useMemo(
		() => referenceIndex.listGuidelines(),
		[referenceIndex],
	);

	useEffect(() => {
		let cancelled = false;
		const resolvedFile = resolveGuidelineFileForTeFo(
			app,
			guidelines,
			technique,
			form,
			sourcePath,
		);
		setGuidelineFile(resolvedFile);
		setSelectedGuidelineId(null);
		setGuidelineQuery('');

		if (!resolvedFile) {
			setGuidelineDoc(null);
			setIsLoadingGuidelines(false);
			return;
		}

		setIsLoadingGuidelines(true);
		void loadParsedGuidelineDoc(app, resolvedFile).then((doc) => {
			if (cancelled) {
				return;
			}
			setGuidelineDoc(doc);
			setIsLoadingGuidelines(false);
		});

		return () => {
			cancelled = true;
		};
	}, [app, guidelines, technique, form, sourcePath]);

	const rangeOptions = useMemo(
		() =>
			initialBaseline?.customRangeOption
				? [...SPELL_RANGES, initialBaseline.customRangeOption]
				: SPELL_RANGES,
		[initialBaseline],
	);

	const durationOptions = useMemo(
		() =>
			initialBaseline?.customDurationOption
				? [...SPELL_DURATIONS, initialBaseline.customDurationOption]
				: SPELL_DURATIONS,
		[initialBaseline],
	);

	const targetOptions = useMemo(() => {
		const base = getSpellTargets(technique, true);
		if (
			initialBaseline?.customTargetOption &&
			!base.some(
				(opt) =>
					opt.name.toLowerCase() ===
					initialBaseline.customTargetOption!.name.toLowerCase(),
			)
		) {
			return [...base, initialBaseline.customTargetOption];
		}
		return base;
	}, [technique, initialBaseline]);

	const context = useMemo(
		() => createFormulaicContext(technique, form, derived, auraModifier),
		[technique, form, derived, auraModifier],
	);

	const selectedGuideline: ParsedGuidelineEntry | null = useMemo(() => {
		if (!selectedGuidelineId || !guidelineDoc) {
			return null;
		}
		return (
			guidelineDoc.entries.find((entry) => entry.id === selectedGuidelineId) ??
			null
		);
	}, [guidelineDoc, selectedGuidelineId]);

	const selectedRange =
		rangeOptions.find(
			(opt) => opt.name.toLowerCase() === rangeName.trim().toLowerCase(),
		) ?? findRangeOption(rangeName);
	const selectedDuration =
		durationOptions.find(
			(opt) => opt.name.toLowerCase() === durationName.trim().toLowerCase(),
		) ?? findDurationOption(durationName, true);
	const selectedTarget =
		targetOptions.find(
			(opt) => opt.name.toLowerCase() === targetName.trim().toLowerCase(),
		) ?? findTargetOption(targetName, technique, true);

	const baseRange = selectedGuideline
		? findRangeOption(selectedGuideline.baseRange)
		: SPELL_RANGES[0]!;
	const baseDuration = selectedGuideline
		? findDurationOption(selectedGuideline.baseDuration, true)
		: SPELL_DURATIONS[0]!;
	const baseTarget = selectedGuideline
		? findTargetOption(selectedGuideline.baseTarget, technique, true)
		: targetOptions[0]!;

	const selectedPotent =
		selectedPotentIndex >= 0 ? potentMagicList[selectedPotentIndex] : undefined;
	const selectedPotentTier: PotentMagicTier | undefined = selectedPotent
		? selectedPotent.cost === 'Major'
			? 'major'
			: 'minor'
		: undefined;

	const design = computeFormulaicDesign(
		{
			baseLevel,
			baseRange,
			baseDuration,
			baseTarget,
			guidelineRequiresRitual: selectedGuideline?.requiresRitual ?? false,
			isGeneralGuideline: selectedGuideline?.isGeneral ?? false,
			isRitual: manualRitual,
			range: selectedRange,
			duration: selectedDuration,
			target: selectedTarget,
			additionalMagnitudes,
			techniqueRequisites,
			formRequisites,
			applyMagicalFocus: applyMagicalFocus && castingTraits.hasMagicalFocus,
			potentMagicBonus: selectedPotent?.bonus ?? 0,
		},
		context,
	);

	const handleTechniqueChange = (nextTech: Technique) => {
		setTechnique(nextTech);
		setTechniqueRequisites((prev) => prev.filter((t) => t !== nextTech));
		const nextTargets = getSpellTargets(nextTech, true);
		const matchesCustom =
			initialBaseline?.customTargetOption?.name.toLowerCase() ===
			targetName.trim().toLowerCase();
		if (
			!matchesCustom &&
			!nextTargets.some((opt) => opt.name === targetName)
		) {
			setTargetName('Individual');
		}
	};

	const handleFormChange = (nextForm: Form) => {
		setForm(nextForm);
		setFormRequisites((prev) => prev.filter((f) => f !== nextForm));
	};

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

	const isModifyMode = Boolean(sourceSpell && effectiveBaseline);

	const currentSnapshot: ModifiedSpellSnapshot = {
		name: spellName,
		technique,
		form,
		baseLevel,
		rangeName: selectedRange.name,
		durationName: selectedDuration.name,
		targetName: selectedTarget.name,
		additionalMagnitudes,
		isRitual: design.isRitual,
		techniqueRequisites: design.techniqueRequisites,
		formRequisites: design.formRequisites,
		description,
	};

	const hasModifications = effectiveBaseline
		? hasModifiedSpellChanged(effectiveBaseline, currentSnapshot)
		: true;

	const sourceKnownStatus = useMemo(() => {
		if (!sourceSpell || !knownSpellIndex) {
			return null;
		}
		return getSpellOptionKnownStatus(
			{
				ref: formatWikilink(sourceSpell.basename, sourceSpell.name),
				label: sourceSpell.name,
				isGeneral: sourceSpell.isGeneral,
				spell: sourceSpell,
			},
			knownSpellIndex,
		);
	}, [sourceSpell, knownSpellIndex]);

	const unchangedAlreadyKnown = Boolean(
		isModifyMode &&
			!hasModifications &&
			sourceKnownStatus &&
			(sourceSpell?.isGeneral
				? sourceKnownStatus.knownGeneralLevels.includes(design.finalLevel)
				: sourceKnownStatus.isSelected),
	);

	const targetFilePath = useMemo(() => {
		const basename = sanitizeSpellFilename(spellName);
		if (!basename) {
			return null;
		}
		const cleanFolder = folderPath
			.replace(/\\/g, '/')
			.replace(/^\/+|\/+$/g, '')
			.trim();
		return normalizePath(
			cleanFolder ? `${cleanFolder}/${basename}.md` : `${basename}.md`,
		);
	}, [spellName, folderPath]);

	const hasPathCollision = Boolean(
		hasModifications &&
			targetFilePath &&
			app.vault.getAbstractFileByPath(targetFilePath),
	);

	const hasSameSourceName = Boolean(
		isModifyMode &&
			hasModifications &&
			sourceSpell &&
			spellName.trim().toLowerCase() === sourceSpell.name.trim().toLowerCase(),
	);

	const suggestedVariantName =
		effectiveBaseline &&
		hasModifications &&
		(hasPathCollision || hasSameSourceName)
			? suggestModifiedSpellName(effectiveBaseline, currentSnapshot)
			: null;

	const handleCreate = async (event?: Event) => {
		event?.preventDefault();
		if (
			isSaving ||
			design.hasBlockingIssue ||
			unchangedAlreadyKnown ||
			hasPathCollision
		) {
			return;
		}

		const modifiers = {
			...(applyMagicalFocus && castingTraits.hasMagicalFocus
				? { magicalFocus: true }
				: {}),
			...(selectedPotentTier ? { potentMagic: selectedPotentTier } : {}),
		};

		if (isModifyMode && sourceSpell && !hasModifications) {
			onCreated({
				ref: formatWikilink(sourceSpell.basename, sourceSpell.name),
				label: sourceSpell.name,
				isGeneral: sourceSpell.isGeneral,
				...(sourceSpell.isGeneral ? { level: design.finalLevel } : {}),
				spell: sourceSpell,
				...modifiers,
			});
			return;
		}

		const trimmedName = spellName.trim();
		if (!trimmedName) {
			setSaveError('Please enter a spell name.');
			nameInputRef.current?.focus();
			return;
		}

		setSaveError(null);
		setIsSaving(true);
		try {
			const created = await createDesignedSpellNote(
				app,
				referenceIndex,
				folderPath,
				{
					name: trimmedName,
					technique,
					form,
					level: design.finalLevel,
					techniqueRequisites: design.techniqueRequisites,
					formRequisites: design.formRequisites,
					range: design.range.name,
					duration: design.duration.name,
					target: design.target.name,
					ritual: design.isRitual,
					baseLevel: design.baseLevel,
					isGeneralGuideline: selectedGuideline?.isGeneral ?? false,
					rangeMagnitude: design.rangeDeltaMag,
					durationMagnitude: design.durationDeltaMag,
					targetMagnitude: design.targetDeltaMag,
					additionalMagnitudes: design.additionalMagnitudes,
					totalMagnitudes: design.totalMagnitudes,
					guidelineNoteBasename: guidelineFile?.basename ?? null,
					description,
				},
			);
			onCreated({
				ref: created.ref,
				label: trimmedName,
				...modifiers,
			});
		} catch (error) {
			setSaveError(
				error instanceof Error
					? error.message
					: 'Unable to create the spell note.',
			);
			setIsSaving(false);
		}
	};

	const code = formatTeFoCode(technique, form);
	const reqCount =
		design.techniqueRequisites.length + design.formRequisites.length;
	const magBreakdown = formatMagnitudeBreakdown(design);

	const startingSpellCap = useMemo(() => {
		if (!designContext.checkStartingSpellCap) {
			return null;
		}
		return computeStartingSpellMaxLevel(
			derived,
			{
				technique,
				form,
				techniqueRequisites,
				formRequisites,
			},
			{
				magicalFocus: applyMagicalFocus && castingTraits.hasMagicalFocus,
				potentMagic: selectedPotentTier,
			},
		);
	}, [
		designContext.checkStartingSpellCap,
		derived,
		technique,
		form,
		techniqueRequisites,
		formRequisites,
		applyMagicalFocus,
		castingTraits.hasMagicalFocus,
		selectedPotentTier,
	]);

	const exceedsStartingCap = Boolean(
		startingSpellCap && design.finalLevel > startingSpellCap.maxAllowedLevel,
	);

	const combinedIssues: SpellValidationIssue[] = [
		...(saveError
			? [{ severity: 'error' as const, code: 'save-error', message: saveError }]
			: []),
		...(unchangedAlreadyKnown
			? [
					{
						severity: 'error' as const,
						code: 'already-selected',
						message: sourceSpell?.isGeneral
							? `Already selected at level ${design.finalLevel}. Choose a different level or modify the spell to save a copy.`
							: 'Already selected in grimoire. Change a parameter or rename the spell to save a modified copy.',
					},
				]
			: []),
		...(hasPathCollision && targetFilePath
			? [
					{
						severity: 'error' as const,
						code: 'path-collision',
						message: `A note already exists at "${targetFilePath}". Rename the spell or choose a different folder to save a copy.`,
					},
				]
			: []),
		...(!hasPathCollision && hasSameSourceName && sourceSpell
			? [
					{
						severity: 'warning' as const,
						code: 'same-name-as-source',
						message: `This modified copy still has the same name as "${sourceSpell.name}". Consider renaming it to avoid ambiguity.`,
					},
				]
			: []),
		...(exceedsStartingCap && startingSpellCap
			? [
					{
						severity: 'warning' as const,
						code: 'apprenticeship-spell-cap',
						message: `Final level ${design.finalLevel} exceeds apprenticeship maximum of ${startingSpellCap.maxAllowedLevel} (${startingSpellCap.formulaText}).`,
					},
				]
			: []),
		...design.issues,
	];

	const ctFormulaParts = [
		`${technique.slice(0, 2)} ${design.effectiveTechniqueScore}`,
		`${form.slice(0, 2)} ${design.effectiveFormScore}`,
		design.magicalFocusBonus > 0 ? `Focus +${design.magicalFocusBonus}` : null,
		design.potentMagicBonus > 0 ? `Potent +${design.potentMagicBonus}` : null,
		`Sta ${formatSigned(context.stamina)}`,
		context.encumbrance > 0 ? `− Enc ${context.encumbrance}` : null,
		auraRating > 0
			? `Aura ${formatSigned(auraModifier)} (${auraType} ${auraRating})`
			: null,
		context.totalPenalty !== 0
			? `Penalties ${formatSigned(context.totalPenalty)}`
			: null,
		design.isRitual
			? `AL ${context.artesLiberales} + Phil ${context.philosophiae}`
			: null,
	]
		.filter(Boolean)
		.join(' + ');
	const ctTooltip =
		design.deficientDivisor > 1
			? `(${ctFormulaParts}) ÷ ${design.deficientDivisor} = ${design.castingTotal} (Deficient: ${design.deficientArts.join(', ')})`
			: `${ctFormulaParts} = ${design.castingTotal}`;

	const labFormulaParts = [
		`Int ${formatSigned(context.intelligence)}`,
		`MT ${context.magicTheory}`,
		`${technique.slice(0, 2)} ${design.effectiveTechniqueScore}`,
		`${form.slice(0, 2)} ${design.effectiveFormScore}`,
		design.magicalFocusBonus > 0 ? `Focus +${design.magicalFocusBonus}` : null,
		design.potentMagicBonus > 0 ? `Potent +${design.potentMagicBonus}` : null,
		auraRating > 0
			? `Aura ${formatSigned(auraModifier)} (${auraType} ${auraRating})`
			: null,
	]
		.filter(Boolean)
		.join(' + ');
	const labTooltip =
		design.deficientDivisor > 1
			? `(${labFormulaParts}) ÷ ${design.deficientDivisor} = ${design.labTotal} (Deficient: ${design.deficientArts.join(', ')})`
			: `${labFormulaParts} = ${design.labTotal}`;

	const canSubmit =
		!isSaving &&
		!design.hasBlockingIssue &&
		!unchangedAlreadyKnown &&
		!hasPathCollision &&
		spellName.trim().length > 0;

	const submitLabel = isSaving
		? 'Saving...'
		: isModifyMode
			? hasModifications
				? 'Save copy & add spell'
				: sourceSpell?.isGeneral
					? `Add original spell (Lvl ${design.finalLevel})`
					: 'Add original spell'
			: 'Create & add spell';

	return (
		<form
			class="arm-spont-designer arm-formulaic-designer"
			onSubmit={(e) => {
				void handleCreate(e);
			}}
		>
			<div class="arm-spont-header">
				<div class="arm-spont-title-wrap">
					<h2 class="arm-section-title">
						{isModifyMode ? 'Modify spell' : 'Design new spell'}
					</h2>
					<span class="arm-tefo-code arm-tabular">
						{code} {design.finalLevel}
					</span>
					{design.isRitual && (
						<span class="arm-pill arm-pill-major">Ritual</span>
					)}
					{design.deficientArts.length > 0 && (
						<span
							class="arm-pill arm-pill-warn"
							title={`Deficient ${design.deficientArts.join(', ')}: totals ÷${design.deficientDivisor}`}
						>
							Def ({formatHalvingFraction(design.deficientDivisor)})
						</span>
					)}
				</div>

				<button type="button" class="arm-small-btn" onClick={onBack}>
					← Back
				</button>
			</div>

			<section class="arm-formulaic-identity-row">
				<label class="arm-field arm-formulaic-name-field">
					<span class="arm-label">Spell name</span>
					<input
						ref={nameInputRef}
						type="text"
						class="arm-full-input"
						aria-label="Spell name"
						placeholder="e.g. Lance of Winter's Wrath"
						value={spellName}
						onInput={(e) => {
							setSpellName((e.target as HTMLInputElement).value);
							if (saveError) {
								setSaveError(null);
							}
						}}
					/>
				</label>

				<label class="arm-field">
					<span class="arm-label">Technique</span>
					<select
						class="arm-inline-select"
						aria-label="Technique"
						value={technique}
						onChange={(e) =>
							handleTechniqueChange(
								(e.target as HTMLSelectElement).value as Technique,
							)
						}
					>
						{TECHNIQUES.map((t) => (
							<option key={t} value={t}>
								{t}
							</option>
						))}
					</select>
				</label>

				<label class="arm-field">
					<span class="arm-label">Form</span>
					<select
						class="arm-inline-select"
						aria-label="Form"
						value={form}
						onChange={(e) =>
							handleFormChange((e.target as HTMLSelectElement).value as Form)
						}
					>
						{FORMS.map((f) => (
							<option key={f} value={f}>
								{f}
							</option>
						))}
					</select>
				</label>
			</section>

			<GuidelinePickerSection
				technique={technique}
				form={form}
				mode="formulaic"
				guidelineDoc={guidelineDoc}
				isLoadingGuidelines={isLoadingGuidelines}
				hasGuidelineFile={Boolean(guidelineFile)}
				selectedGuidelineId={selectedGuidelineId}
				guidelineQuery={guidelineQuery}
				onQueryChange={setGuidelineQuery}
				onSelectGuideline={handleSelectGuideline}
				onClearGuideline={() => setSelectedGuidelineId(null)}
				onOpenGuidelineNote={
					guidelineFile
						? (newLeaf) => {
								onCloseModal();
								void openNoteLink(
									app,
									formatWikilink(guidelineFile.path),
									sourcePath,
									newLeaf,
								);
							}
						: undefined
				}
			/>

			<SpellParametersGrid
				baseLevel={baseLevel}
				baseLevelInputRef={baseLevelInputRef}
				rangeName={selectedRange.name}
				durationName={selectedDuration.name}
				targetName={selectedTarget.name}
				additionalMagnitudes={additionalMagnitudes}
				rangeOptions={rangeOptions}
				durationOptions={durationOptions}
				targetOptions={targetOptions}
				onBaseLevelInput={handleBaseLevelInput}
				onRangeChange={setRangeName}
				onDurationChange={setDurationName}
				onTargetChange={setTargetName}
				onAdditionalMagnitudesChange={setAdditionalMagnitudes}
			/>

			<div class="arm-formulaic-options-bar">
				<label
					class="arm-toggle-label"
					title={
						design.mustBeRitual
							? `Required: ${design.mandatoryRitualReasons.join(', ')}`
							: 'Mark this spell as a Ritual (minimum Level 20)'
					}
				>
					<input
						type="checkbox"
						checked={design.isRitual}
						disabled={design.mustBeRitual}
						onChange={(e) =>
							setManualRitual((e.target as HTMLInputElement).checked)
						}
					/>
					<span>
						Ritual
						{design.mustBeRitual
							? ` (${design.mandatoryRitualReasons.join(', ')})`
							: ' (min Level 20)'}
					</span>
				</label>

				<button
					type="button"
					class="arm-small-btn"
					aria-expanded={showRequisites}
					onClick={() => setShowRequisites((prev) => !prev)}
				>
					{showRequisites ? '▾ Hide requisites' : '▸ Requisites'}
					{reqCount > 0 ? ` (${reqCount})` : ''}
				</button>
			</div>

			{(castingTraits.hasMagicalFocus || potentMagicList.length > 0) && (
				<div class="arm-spell-picker-modifiers">
					{castingTraits.hasMagicalFocus && (
						<label
							class="arm-toggle-label"
							title="Adds the lowest applicable Art score twice to Casting Total, Lab Total, and starting spell cap"
						>
							<input
								type="checkbox"
								checked={applyMagicalFocus}
								onChange={(e) =>
									setApplyMagicalFocus((e.target as HTMLInputElement).checked)
								}
							/>
							<span>
								Magical focus
								{castingTraits.magicalFocusLabel
									? ` (${castingTraits.magicalFocusLabel})`
									: ''}
							</span>
						</label>
					)}
					{potentMagicList.length === 1 && potentMagicList[0] && (
						<label
							class="arm-toggle-label"
							title={`Adds +${potentMagicList[0].bonus} to Casting Total, Lab Total, and starting spell cap`}
						>
							<input
								type="checkbox"
								checked={selectedPotentIndex === 0}
								onChange={(e) =>
									setSelectedPotentIndex(
										(e.target as HTMLInputElement).checked ? 0 : -1,
									)
								}
							/>
							<span>
								Potent magic (
								{potentMagicList[0].targetLabel
									? `${potentMagicList[0].targetLabel}, `
									: `${potentMagicList[0].cost}, `}
								+{potentMagicList[0].bonus})
							</span>
						</label>
					)}
					{potentMagicList.length > 1 && (
						<label class="arm-inline-field">
							<span class="arm-label">Potent magic</span>
							<select
								class="arm-compact-select"
								aria-label="Covered by potent magic"
								value={
									selectedPotentIndex >= 0 ? String(selectedPotentIndex) : ''
								}
								onChange={(e) => {
									const val = (e.target as HTMLSelectElement).value;
									setSelectedPotentIndex(
										val === '' ? -1 : Number.parseInt(val, 10),
									);
								}}
							>
								<option value="">None</option>
								{potentMagicList.map((pm, idx) => (
									<option key={`${pm.cost}-${idx}`} value={String(idx)}>
										{pm.targetLabel
											? `${pm.cost}: ${pm.targetLabel} (+${pm.bonus})`
											: `${pm.cost} (+${pm.bonus})`}
									</option>
								))}
							</select>
						</label>
					)}
				</div>
			)}

			{showRequisites && (
				<section class="arm-spont-options">
					<RequisitesChipPicker
						primaryTechnique={technique}
						primaryForm={form}
						arts={context.arts}
						techniqueRequisites={techniqueRequisites}
						formRequisites={formRequisites}
						onToggleTechniqueRequisite={toggleTechniqueRequisite}
						onToggleFormRequisite={toggleFormRequisite}
					/>
				</section>
			)}

			<section class="arm-formulaic-details-grid">
				<label class="arm-field arm-span-full">
					<span class="arm-label">Description (optional)</span>
					<textarea
						rows={2}
						class="arm-textarea"
						aria-label="Spell description"
						placeholder="Describe the spell's effect and any special casting notes..."
						value={description}
						onInput={(e) => {
							descriptionDirtyRef.current = true;
							setDescription((e.target as HTMLTextAreaElement).value);
						}}
					/>
				</label>

				{isModifyMode && !hasModifications ? (
					<div class="arm-formulaic-status-bar arm-span-full">
						<span class="arm-tiny arm-muted">
							No changes made — adding will select the original spell without
							creating a new note.
						</span>
					</div>
				) : (
					<>
						{suggestedVariantName && (
							<div class="arm-formulaic-status-bar arm-span-full">
								<span class="arm-tiny arm-muted">
									{hasPathCollision
										? 'A note with this name already exists in the destination folder.'
										: 'Modified copy shares the original spell name.'}
								</span>
								<button
									type="button"
									class="arm-small-btn"
									onClick={() => {
										setSpellName(suggestedVariantName);
										if (saveError) {
											setSaveError(null);
										}
									}}
								>
									Use &ldquo;{suggestedVariantName}&rdquo;
								</button>
							</div>
						)}
						<label class="arm-field arm-span-full">
							<span class="arm-label">Save note to folder</span>
							<input
								type="text"
								class="arm-full-input"
								aria-label="Save note to folder"
								placeholder="Vault root"
								value={folderPath}
								onInput={(e) => {
									setFolderPath((e.target as HTMLInputElement).value);
									if (saveError) {
										setSaveError(null);
									}
								}}
							/>
						</label>
					</>
				)}
			</section>

			<section
				class={`arm-spont-summary ${design.hasBlockingIssue || exceedsStartingCap ? 'is-warning' : ''}`}
			>
				<div class="arm-spont-level-row">
					<div>
						<div class="arm-vital-label">Final spell level</div>
						<div class="arm-tiny arm-muted arm-tabular">
							{magBreakdown}
							{startingSpellCap && (
								<>
									{' · '}
									<span title={`Starting max level: ${startingSpellCap.formulaText}`}>
										Max {startingSpellCap.maxAllowedLevel}
									</span>
								</>
							)}
						</div>
					</div>
					<div class="arm-spell-picker-item-title-wrap">
						{exceedsStartingCap && startingSpellCap && (
							<span
								class="arm-pill arm-pill-warn"
								title={`Starting max level: ${startingSpellCap.formulaText}`}
							>
								Exceeds max ({startingSpellCap.maxAllowedLevel})
							</span>
						)}
						<div
							class={`arm-spont-level-value arm-tabular ${design.hasBlockingIssue || exceedsStartingCap ? 'is-warning' : ''}`}
						>
							Level {design.finalLevel}
						</div>
					</div>
				</div>

				<ValidationIssuesList issues={combinedIssues} />

				<div class="arm-spont-feasibility-grid">
					<div
						class={`arm-spont-feasibility-tile ${design.autoCast ? 'is-ready' : ''}`}
						title={ctTooltip}
					>
						<span class="arm-vital-label">
							Casting total{design.isRitual ? ' (Ritual)' : ''}
						</span>
						<span class="arm-spont-feasibility-value arm-tabular">
							CT {formatSigned(design.castingTotal)}
						</span>
						<span class="arm-tiny arm-muted arm-tabular">
							{design.autoCast
								? `Auto-cast (+${design.castingTotal - design.finalLevel} margin)`
								: `Need ${design.finalLevel - design.castingTotal}+ on die`}
						</span>
					</div>

					<div
						class={`arm-spont-feasibility-tile ${design.labTotalMargin > 0 ? 'is-ready' : ''}`}
						title={labTooltip}
					>
						<span class="arm-vital-label">Basic lab total</span>
						<span class="arm-spont-feasibility-value arm-tabular">
							Lab Total {design.labTotal}
						</span>
						<span class="arm-tiny arm-muted arm-tabular">
							{design.seasonsToInvent !== null
								? `+${design.labTotalMargin} over level · ${
										design.seasonsToInvent === 1
											? '1 season'
											: `${design.seasonsToInvent} seasons`
									}`
								: `Below level (need ${design.finalLevel + 1}+ to invent)`}
						</span>
					</div>
				</div>
			</section>

			<div class="arm-spell-picker-actions">
				<button type="button" onClick={onBack}>
					Back
				</button>
				<button type="submit" class="mod-cta" disabled={!canSubmit}>
					{submitLabel}
				</button>
			</div>
		</form>
	);
}
