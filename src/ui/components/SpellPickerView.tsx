import type { App } from 'obsidian';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { formatSigned } from '../../domain/character/rules';
import {
	evaluateGeneralSpellLevel,
	filterAndRankSpells,
	formatSpellArtsLabel,
	formatSpellMagnitudeBreakdown,
	getDefaultGeneralSpellInputLevel,
	getSpellTotalMagnitudes,
	normalizeFormFilter,
	normalizeTechniqueFilter,
	type SpellPickerOption,
	type SpellPickerSelection,
	type SpellScorerFactory,
} from '../../domain/character/spell-picker';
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
	const [isDesigningNew, setIsDesigningNew] = useState(false);
	const [levelInput, setLevelInput] = useState('5');
	const [includeRdtMagnitudes, setIncludeRdtMagnitudes] = useState(true);

	const searchInputRef = useRef<HTMLInputElement>(null);
	const levelInputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const canDesignNew = Boolean(app && referenceIndex && designContext);

	useEffect(() => {
		onDesignModeChange?.(isDesigningNew);
	}, [isDesigningNew, onDesignModeChange]);

	useEffect(() => {
		if (isDesigningNew) {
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
	}, [pendingGeneralOption, isDesigningNew, linkPreview]);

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
			isDesigningNew ||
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
	}, [clampedIndex, pendingGeneralOption, isDesigningNew]);

	const pendingSpell = pendingGeneralOption?.spell ?? null;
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
		);
	}, [pendingSpell, levelInput, includeRdtMagnitudes]);

	if (isDesigningNew && app && referenceIndex && designContext) {
		return (
			<FormulaicSpellDesigner
				app={app}
				referenceIndex={referenceIndex}
				designContext={designContext}
				initialName={query.trim()}
				initialTechnique={techFilter || 'Creo'}
				initialForm={formFilter || 'Animal'}
				onBack={() => setIsDesigningNew(false)}
				onCloseModal={() => onCloseModal?.()}
				onCreated={(ref, label) => {
					onSelect({
						option: {
							ref,
							label,
							artsBadge: '',
							subtitle: '',
							ritual: false,
							isGeneral: false,
							isCustom: false,
						},
					});
				}}
			/>
		);
	}

	const handleChooseOption = (option: SpellPickerOption) => {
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
		onSelect({ option });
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

					<div class="arm-spell-picker-level-summary">
						<span class="arm-label">Total spell level</span>
						<span class="arm-spell-picker-total-wrap">
							<strong class="arm-spell-picker-total-value arm-tabular">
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
						onClick={() => setIsDesigningNew(true)}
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
						return (
							<button
								key={option.isCustom ? `__custom__:${option.label}` : option.ref}
								type="button"
								role="option"
								aria-selected={isActive}
								data-option-index={index}
								class={`arm-spell-picker-item ${isActive ? 'is-active' : ''} ${
									option.isCustom ? 'is-custom' : ''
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
											{option.isCustom ? `Add "${option.label}"` : option.label}
										</span>
										{option.ritual && (
											<span class="arm-pill arm-pill-major">Ritual</span>
										)}
									</span>
									{option.artsBadge && (
										<span class="arm-spell-tefo">{option.artsBadge}</span>
									)}
								</div>
								{option.subtitle && (
									<div class="arm-picker-subtitle">{option.subtitle}</div>
								)}
							</button>
						);
					})
				)}
			</div>
		</div>
	);
}
