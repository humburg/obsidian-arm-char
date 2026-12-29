import type { App } from 'obsidian';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
	computeStartingSpellMaxLevel,
	type StartingSpellMaxLevelInfo,
} from '../../domain/character/creation-rules';
import { formatSigned } from '../../domain/character/rules';
import {
	buildKnownSpellIndex,
	evaluateGeneralSpellLevel,
	filterAndRankSpells,
	formatSpellArtsLabel,
	formatSpellMagnitudeBreakdown,
	getDefaultGeneralSpellInputLevel,
	getSpellOptionKnownStatus,
	getSpellTotalMagnitudes,
	normalizeFormFilter,
	normalizeTechniqueFilter,
	type SpellPickerOption,
	type SpellPickerSelection,
	type SpellScorerFactory,
} from '../../domain/character/spell-picker';
import type { PotentMagicTier } from '../../domain/character/types';
import { FORMS, TECHNIQUES } from '../../domain/shared/types';
import type { ReferenceIndex } from '../../vault/reference-index';
import type { SpellRef } from '../../vault/reference-types';
import {
	FormulaicSpellDesigner,
	type SpellPickerDesignContext,
} from './FormulaicSpellDesigner';
import type { LinkPreviewController } from './LinkPreviewController';

export interface SpellPickerViewProps {
	app?: App;
	referenceIndex?: ReferenceIndex;
	spells: readonly SpellRef[];
	initialTechnique?: string;
	initialForm?: string;
	designContext?: SpellPickerDesignContext;
	linkPreview?: LinkPreviewController;
	createScorer?: SpellScorerFactory;
	onDesignModeChange?: (isDesigning: boolean) => void;
	onCloseModal?: () => void;
	onSelect: (selection: SpellPickerSelection) => void;
}

/**
 * Interactive Preact body for the Add spell modal with fuzzy search,
 * Technique/Form filters matching the Spells tab toolbar, a level
 * configuration step for General guideline spells, and an integrated
 * formulaic/ritual spell designer.
 */
export function SpellPickerView({
	app,
	referenceIndex,
	spells,
	initialTechnique = '',
	initialForm = '',
	designContext,
	linkPreview,
	createScorer,
	onDesignModeChange,
	onCloseModal,
	onSelect,
}: SpellPickerViewProps): JSX.Element {
	const [query, setQuery] = useState('');
	const [techFilter, setTechFilter] = useState(() =>
		normalizeTechniqueFilter(initialTechnique),
	);
	const [formFilter, setFormFilter] = useState(() =>
		normalizeFormFilter(initialForm),
	);
	const [activeIndex, setActiveIndex] = useState(0);
	const [pendingGeneralOption, setPendingGeneralOption] =
		useState<SpellPickerOption | null>(null);
	const [designerState, setDesignerState] = useState<
		{ mode: 'new' } | { mode: 'modify'; spell: SpellRef } | null
	>(null);
	const isInDesigner = designerState !== null;
	const [levelInput, setLevelInput] = useState('5');
	const [includeRdtMagnitudes, setIncludeRdtMagnitudes] = useState(true);
	const [applyMagicalFocus, setApplyMagicalFocus] = useState(false);
	const [selectedPotentIndex, setSelectedPotentIndex] = useState(-1);

	const castingTraits = designContext?.derived.castingTraits;
	const hasMagicalFocus = Boolean(castingTraits?.hasMagicalFocus);
	const potentMagicList = castingTraits?.potentMagic ?? [];
	const selectedPotentEntry =
		selectedPotentIndex >= 0 ? potentMagicList[selectedPotentIndex] : undefined;
	const selectedPotentTier: PotentMagicTier | undefined = selectedPotentEntry
		? selectedPotentEntry.cost === 'Major'
			? 'major'
			: 'minor'
		: undefined;
	const showSpellModifiers = hasMagicalFocus || potentMagicList.length > 0;

	const searchInputRef = useRef<HTMLInputElement>(null);
	const levelInputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const canDesignNew = Boolean(app && referenceIndex && designContext);

	useEffect(() => {
		onDesignModeChange?.(isInDesigner);
	}, [isInDesigner, onDesignModeChange]);

	useEffect(() => {
		if (isInDesigner) {
			linkPreview?.hide();
			return;
		}
		if (pendingGeneralOption) {
			linkPreview?.hide();
			levelInputRef.current?.focus();
			levelInputRef.current?.select();
		} else {
			searchInputRef.current?.focus();
		}
	}, [pendingGeneralOption, isInDesigner, linkPreview]);

	const result = useMemo(
		() =>
			filterAndRankSpells(
				spells,
				{
					query,
					technique: techFilter,
					form: formFilter,
				},
				createScorer,
			),
		[spells, query, techFilter, formFilter, createScorer],
	);

	const { options, matchedCount, totalCount } = result;
	const clampedIndex =
		options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

	useEffect(() => {
		setActiveIndex(0);
		linkPreview?.hide();
	}, [query, techFilter, formFilter, linkPreview]);

	useEffect(() => {
		if (
			isInDesigner ||
			pendingGeneralOption ||
			clampedIndex < 0 ||
			!listRef.current
		) {
			return;
		}
		const activeEl = listRef.current.querySelector<HTMLElement>(
			`[data-option-index="${clampedIndex}"]`,
		);
		activeEl?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex, pendingGeneralOption, isInDesigner]);

	const checkStartingCap = Boolean(
		designContext?.checkStartingSpellCap && designContext?.derived,
	);
	const startingCapDerived = checkStartingCap
		? designContext?.derived
		: undefined;

	const knownSpellIndex = useMemo(
		() =>
			buildKnownSpellIndex(
				designContext?.derived.spells ?? [],
				referenceIndex,
			),
		[designContext?.derived.spells, referenceIndex],
	);

	const maxLevelByPath = useMemo(() => {
		const map = new Map<string, StartingSpellMaxLevelInfo>();
		if (!startingCapDerived) {
			return map;
		}
		const modifiers = {
			magicalFocus: applyMagicalFocus && hasMagicalFocus,
			potentMagic: selectedPotentTier,
		};
		for (const spell of spells) {
			const info = computeStartingSpellMaxLevel(
				startingCapDerived,
				spell,
				modifiers,
			);
			if (info) {
				map.set(spell.path, info);
			}
		}
		return map;
	}, [
		spells,
		startingCapDerived,
		applyMagicalFocus,
		hasMagicalFocus,
		selectedPotentTier,
	]);

	const pendingSpell = pendingGeneralOption?.spell ?? null;
	const pendingKnownLevels = useMemo(() => {
		if (!pendingGeneralOption) {
			return [];
		}
		return getSpellOptionKnownStatus(pendingGeneralOption, knownSpellIndex)
			.knownGeneralLevels;
	}, [pendingGeneralOption, knownSpellIndex]);
	const pendingMaxInfo = useMemo(() => {
		if (!pendingSpell || !startingCapDerived) {
			return null;
		}
		return (
			maxLevelByPath.get(pendingSpell.path) ??
			computeStartingSpellMaxLevel(startingCapDerived, pendingSpell, {
				magicalFocus: applyMagicalFocus && hasMagicalFocus,
				potentMagic: selectedPotentTier,
			})
		);
	}, [
		pendingSpell,
		startingCapDerived,
		maxLevelByPath,
		applyMagicalFocus,
		hasMagicalFocus,
		selectedPotentTier,
	]);
	const pendingTotalMagnitudes = pendingSpell
		? getSpellTotalMagnitudes(pendingSpell)
		: 0;
	const pendingBreakdown = pendingSpell
		? formatSpellMagnitudeBreakdown(pendingSpell)
		: '';
	const levelEval = useMemo(() => {
		if (!pendingSpell) {
			return null;
		}
		return evaluateGeneralSpellLevel(
			pendingSpell,
			levelInput,
			includeRdtMagnitudes,
			pendingMaxInfo,
			pendingKnownLevels,
		);
	}, [
		pendingSpell,
		levelInput,
		includeRdtMagnitudes,
		pendingMaxInfo,
		pendingKnownLevels,
	]);

	const renderSpellModifiers = () => {
		if (!showSpellModifiers) {
			return null;
		}
		const singlePotent =
			potentMagicList.length === 1 ? potentMagicList[0] : undefined;
		return (
			<div class="arm-spell-picker-modifiers">
				{hasMagicalFocus && (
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
							{castingTraits?.magicalFocusLabel
								? ` (${castingTraits.magicalFocusLabel})`
								: ''}
						</span>
					</label>
				)}
				{singlePotent && (
					<label
						class="arm-toggle-label"
						title={`Adds +${singlePotent.bonus} to Casting Total, Lab Total, and starting spell cap`}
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
							{singlePotent.targetLabel
								? `${singlePotent.targetLabel}, `
								: `${singlePotent.cost}, `}
							+{singlePotent.bonus})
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
		);
	};

	if (designerState && app && referenceIndex && designContext) {
		const modifyingSpell =
			designerState.mode === 'modify' ? designerState.spell : undefined;
		return (
			<FormulaicSpellDesigner
				key={modifyingSpell ? `modify:${modifyingSpell.path}` : 'design-new'}
				app={app}
				referenceIndex={referenceIndex}
				designContext={designContext}
				sourceSpell={modifyingSpell}
				knownSpellIndex={knownSpellIndex}
				initialName={modifyingSpell ? undefined : query.trim()}
				initialTechnique={modifyingSpell ? undefined : techFilter || 'Creo'}
				initialForm={modifyingSpell ? undefined : formFilter || 'Animal'}
				initialMagicalFocus={applyMagicalFocus}
				initialPotentMagicIndex={selectedPotentIndex}
				onBack={() => setDesignerState(null)}
				onCloseModal={() => onCloseModal?.()}
				onCreated={(created) => {
					onSelect({
						option: {
							ref: created.ref,
							label: created.label,
							artsBadge: '',
							subtitle: '',
							ritual: created.spell?.ritual ?? false,
							isGeneral: Boolean(created.isGeneral),
							isCustom: false,
							...(created.spell ? { spell: created.spell } : {}),
						},
						...(created.level !== undefined ? { level: created.level } : {}),
						...(created.magicalFocus ? { magicalFocus: true } : {}),
						...(created.potentMagic
							? { potentMagic: created.potentMagic }
							: {}),
					});
				}}
			/>
		);
	}

	const handleModifyOption = (option: SpellPickerOption) => {
		if (!option.spell || !canDesignNew) {
			return;
		}
		linkPreview?.hide();
		setDesignerState({ mode: 'modify', spell: option.spell });
	};

	const handleChooseOption = (option: SpellPickerOption) => {
		const knownStatus = getSpellOptionKnownStatus(option, knownSpellIndex);
		if (knownStatus.isSelected) {
			return;
		}
		linkPreview?.hide();
		if (option.isGeneral && option.spell) {
			const hasMagnitudes = getSpellTotalMagnitudes(option.spell) !== 0;
			const defaultInclude = hasMagnitudes;
			setIncludeRdtMagnitudes(defaultInclude);
			setLevelInput(
				String(getDefaultGeneralSpellInputLevel(option.spell, defaultInclude)),
			);
			setPendingGeneralOption(option);
			return;
		}
		onSelect({
			option,
			...(applyMagicalFocus && hasMagicalFocus ? { magicalFocus: true } : {}),
			...(selectedPotentTier ? { potentMagic: selectedPotentTier } : {}),
		});
	};

	if (pendingGeneralOption && pendingSpell && levelEval) {
		const artsLabel = formatSpellArtsLabel(pendingSpell);
		const previewBadge =
			levelEval.totalLevel !== null
				? artsLabel
					? `${artsLabel} ${levelEval.totalLevel}`
					: String(levelEval.totalLevel)
				: pendingGeneralOption.artsBadge;

		const stepLevel = (delta: number) => {
			const current = levelEval.inputLevel ?? 5;
			const next = Math.max(1, current + delta);
			setLevelInput(String(next));
		};

		const handleConfirmGeneral = (event?: Event) => {
			event?.preventDefault();
			if (!levelEval.valid || levelEval.totalLevel === null) {
				return;
			}
			onSelect({
				option: pendingGeneralOption,
				level: levelEval.totalLevel,
				...(applyMagicalFocus && hasMagicalFocus ? { magicalFocus: true } : {}),
				...(selectedPotentTier ? { potentMagic: selectedPotentTier } : {}),
			});
		};

		return (
			<form class="arm-spell-picker" onSubmit={handleConfirmGeneral}>
				<div class="arm-spell-picker-header">
					<h2 class="arm-section-title">Set spell level</h2>
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => setPendingGeneralOption(null)}
					>
						← Back
					</button>
				</div>

				<div class="arm-spell-picker-level-card">
					<div class="arm-spell-picker-item-head">
						<span class="arm-spell-picker-item-title-wrap">
							<span class="arm-picker-title">{pendingGeneralOption.label}</span>
							{levelEval.isRitual && (
								<span class="arm-pill arm-pill-major">Ritual</span>
							)}
							{pendingKnownLevels.length > 0 && (
								<span class="arm-pill arm-pill-selected">
									✓ Selected (Lvl {pendingKnownLevels.join(', ')})
								</span>
							)}
						</span>
						{previewBadge && (
							<span class="arm-spell-tefo">{previewBadge}</span>
						)}
					</div>
					{pendingGeneralOption.subtitle && (
						<div class="arm-picker-subtitle">
							{pendingGeneralOption.subtitle}
						</div>
					)}
				</div>

				<div class="arm-spell-picker-level-panel">
					<label class="arm-inline-field">
						<span class="arm-label">
							{pendingTotalMagnitudes !== 0 && includeRdtMagnitudes
								? 'Desired base level'
								: 'Desired spell level'}
						</span>
						<div class="arm-spell-picker-level-row">
							<button
								type="button"
								class="arm-small-btn"
								aria-label="Decrease level by 5"
								onClick={() => stepLevel(-5)}
							>
								−5
							</button>
							<input
								ref={levelInputRef}
								type="number"
								min={1}
								step={1}
								class="arm-num-input arm-spell-picker-level-input"
								aria-label="Desired spell level"
								value={levelInput}
								onInput={(e) =>
									setLevelInput((e.target as HTMLInputElement).value)
								}
							/>
							<button
								type="button"
								class="arm-small-btn"
								aria-label="Increase level by 5"
								onClick={() => stepLevel(5)}
							>
								+5
							</button>
						</div>
					</label>

					{pendingTotalMagnitudes !== 0 && (
						<div class="arm-spell-picker-rdt-option">
							<label class="arm-toggle-label">
								<input
									type="checkbox"
									checked={includeRdtMagnitudes}
									onChange={(e) =>
										setIncludeRdtMagnitudes(
											(e.target as HTMLInputElement).checked,
										)
									}
								/>
								<span>
									Include R/D/T magnitudes (
									{formatSigned(pendingTotalMagnitudes)}
									{pendingBreakdown ? `: ${pendingBreakdown}` : ''})
								</span>
							</label>
							<p class="arm-item-note">
								Uncheck if this guideline already includes its R/D/T (such as
								wards or Aegis of the Hearth).
							</p>
						</div>
					)}

					{renderSpellModifiers()}

					<div
						class={`arm-spell-picker-level-summary ${levelEval.exceedsMaxLevel ? 'is-warning' : ''}`}
					>
						<div class="arm-spell-picker-summary-head">
							<span class="arm-label">Total spell level</span>
							{pendingMaxInfo &&
								(levelEval.exceedsMaxLevel ? (
									<span
										class="arm-pill arm-pill-warn"
										title={`Starting max level: ${pendingMaxInfo.formulaText}`}
									>
										Exceeds max ({pendingMaxInfo.maxAllowedLevel})
									</span>
								) : (
									<span
										class="arm-section-meta arm-tabular"
										title={`Starting max level: ${pendingMaxInfo.formulaText}`}
									>
										Max {pendingMaxInfo.maxAllowedLevel}
									</span>
								))}
						</div>
						<span class="arm-spell-picker-total-wrap">
							<strong
								class={`arm-spell-picker-total-value arm-tabular ${levelEval.exceedsMaxLevel ? 'is-warning' : ''}`}
							>
								{levelEval.totalLevel !== null
									? `Level ${levelEval.totalLevel}`
									: '—'}
							</strong>
							{levelEval.valid &&
								levelEval.inputLevel !== null &&
								levelEval.appliedMagnitudes !== 0 && (
									<span class="arm-section-meta arm-tabular">
										(Base {levelEval.inputLevel}{' '}
										{formatSigned(levelEval.appliedMagnitudes)} mag)
									</span>
								)}
						</span>
					</div>

					{levelEval.error && (
						<ul class="arm-spont-issues arm-spont-issues-error">
							<li>{levelEval.error}</li>
						</ul>
					)}

					{levelEval.warnings.length > 0 && (
						<ul class="arm-spont-issues arm-spont-issues-warn">
							{levelEval.warnings.map((warning) => (
								<li key={warning}>{warning}</li>
							))}
						</ul>
					)}
				</div>

				<div class="arm-spell-picker-actions">
					<button
						type="button"
						onClick={() => setPendingGeneralOption(null)}
					>
						Back
					</button>
					<button
						type="submit"
						class="mod-cta"
						disabled={!levelEval.valid}
					>
						Add spell
					</button>
				</div>
			</form>
		);
	}

	const hasActiveFilters = Boolean(query.trim() || techFilter || formFilter);
	const countLabel =
		hasActiveFilters && totalCount > 0
			? `${matchedCount} of ${totalCount} ${totalCount === 1 ? 'spell' : 'spells'}`
			: `${totalCount} ${totalCount === 1 ? 'spell' : 'spells'}`;

	const handleClearFilters = () => {
		setQuery('');
		setTechFilter('');
		setFormFilter('');
		searchInputRef.current?.focus();
	};

	const handleSearchKeyDown = (event: KeyboardEvent) => {
		if (options.length === 0) {
			return;
		}
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setActiveIndex((prev) => (prev + 1) % options.length);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
		} else if (event.key === 'Enter') {
			const chosen = options[clampedIndex >= 0 ? clampedIndex : 0];
			if (chosen) {
				event.preventDefault();
				handleChooseOption(chosen);
			}
		}
	};

	return (
		<div class="arm-spell-picker">
			<div class="arm-spell-picker-header">
				<div class="arm-spell-picker-header-title">
					<h2 class="arm-section-title">Add spell</h2>
					<span class="arm-section-meta arm-tabular">{countLabel}</span>
				</div>
				{canDesignNew && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => setDesignerState({ mode: 'new' })}
					>
						+ Design new spell
					</button>
				)}
			</div>

			<div class="arm-spell-picker-controls">
				<input
					ref={searchInputRef}
					type="search"
					class="arm-search-input arm-spell-picker-search"
					aria-label="Search spells"
					placeholder="Search spells or type a custom name..."
					value={query}
					onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
					onKeyDown={handleSearchKeyDown}
				/>
				<select
					class="arm-compact-select"
					aria-label="Filter by technique"
					value={techFilter}
					onChange={(e) =>
						setTechFilter(
							normalizeTechniqueFilter((e.target as HTMLSelectElement).value),
						)
					}
				>
					<option value="">All techniques</option>
					{TECHNIQUES.map((t) => (
						<option key={t} value={t}>
							{t}
						</option>
					))}
				</select>
				<select
					class="arm-compact-select"
					aria-label="Filter by form"
					value={formFilter}
					onChange={(e) =>
						setFormFilter(
							normalizeFormFilter((e.target as HTMLSelectElement).value),
						)
					}
				>
					<option value="">All forms</option>
					{FORMS.map((f) => (
						<option key={f} value={f}>
							{f}
						</option>
					))}
				</select>
				{hasActiveFilters && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={handleClearFilters}
					>
						Clear
					</button>
				)}
			</div>

			{renderSpellModifiers()}

			<div
				ref={listRef}
				class="arm-spell-picker-list"
				role="listbox"
				aria-label="Matching spells"
			>
				{options.length === 0 ? (
					<p class="arm-empty-hint arm-spell-picker-empty">
						{totalCount === 0
							? 'No spell notes indexed in your vault. Type a spell name above or design a new spell.'
							: 'No spells match the current filters.'}
					</p>
				) : (
					options.map((option, index) => {
						const isActive = index === clampedIndex;
						const knownStatus = getSpellOptionKnownStatus(
							option,
							knownSpellIndex,
						);
						const isAlreadySelected = knownStatus.isSelected;
						const capInfo =
							checkStartingCap && option.spell
								? (maxLevelByPath.get(option.spell.path) ?? null)
								: null;
						const exceedsCap = Boolean(
							!isAlreadySelected &&
								capInfo !== null &&
								option.spell &&
								!option.isGeneral &&
								option.spell.level !== null &&
								option.spell.level > capInfo.maxAllowedLevel,
						);
						return (
							<div
								key={option.isCustom ? `__custom__:${option.label}` : option.ref}
								class="arm-spell-picker-row"
							>
								<button
									type="button"
									role="option"
									aria-selected={isActive}
									aria-disabled={isAlreadySelected ? 'true' : undefined}
									data-option-index={index}
									class={`arm-spell-picker-item ${isActive ? 'is-active' : ''} ${
										option.isCustom ? 'is-custom' : ''
									} ${isAlreadySelected ? 'is-selected' : ''} ${
										exceedsCap ? 'is-incompatible' : ''
									}`}
									onMouseEnter={() => setActiveIndex(index)}
									onPointerEnter={(e) => {
										if (e.pointerType === 'touch' || option.isCustom) {
											return;
										}
										linkPreview?.handleLinkEnter(
											e.currentTarget,
											option.ref,
											designContext?.sourcePath ?? '',
											option.spell?.path,
										);
									}}
									onPointerLeave={(e) => {
										if (e.pointerType === 'touch' || option.isCustom) {
											return;
										}
										linkPreview?.handleLinkLeave(e.currentTarget);
									}}
									onClick={() => handleChooseOption(option)}
								>
									<div class="arm-spell-picker-item-head">
										<span class="arm-spell-picker-item-title-wrap">
											<span class="arm-picker-title">
												{option.isCustom
													? `Add "${option.label}"`
													: option.label}
											</span>
											{isAlreadySelected && (
												<span class="arm-pill arm-pill-selected">
													✓ Selected
												</span>
											)}
											{knownStatus.knownGeneralLevels.length > 0 && (
												<span
													class="arm-pill arm-pill-selected"
													title="Already selected at this level; select to add at a different level"
												>
													✓ Selected (Lvl{' '}
													{knownStatus.knownGeneralLevels.join(', ')})
												</span>
											)}
											{option.ritual && (
												<span class="arm-pill arm-pill-major">Ritual</span>
											)}
											{option.isGeneral && capInfo && (
												<span
													class="arm-pill arm-pill-subtle"
													title={`Starting max level: ${capInfo.formulaText}`}
												>
													Max {capInfo.maxAllowedLevel}
												</span>
											)}
										</span>
										{option.artsBadge && (
											<span class="arm-spell-tefo">{option.artsBadge}</span>
										)}
									</div>
									{exceedsCap && capInfo && (
										<div class="arm-spell-picker-item-title-wrap">
											<span
												class="arm-pill arm-pill-warn"
												title={`Starting max level: ${capInfo.formulaText}`}
											>
												Exceeds max level ({capInfo.maxAllowedLevel})
											</span>
										</div>
									)}
									{option.subtitle && (
										<div class="arm-picker-subtitle">{option.subtitle}</div>
									)}
								</button>
								{!option.isCustom && option.spell && canDesignNew && (
									<button
										type="button"
										class="arm-small-btn arm-spell-picker-modify-btn"
										aria-label={`Modify ${option.label}`}
										title={`Customize parameters or name based on ${option.label}`}
										onClick={() => handleModifyOption(option)}
									>
										Modify
									</button>
								)}
							</div>
						);
					})
				)}
			</div>
		</div>
	);
}
