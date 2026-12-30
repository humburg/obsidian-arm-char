import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { VirtueFlawEntry } from '../../domain/character/types';
import {
	evaluateCandidateCompatibility,
	type CandidateCompatibilityIssue,
} from '../../domain/character/virtue-flaw-compatibility';
import {
	extractVirtueFlawCosts,
	extractVirtueFlawTypes,
	filterAndRankVirtuesFlaws,
	type VirtueFlawKind,
	type VirtueFlawPickerOption,
	type VirtueFlawPickerSelection,
	type VirtueFlawRef,
	type VirtueFlawScorerFactory,
} from '../../domain/character/virtue-flaw-picker';
import {
	evaluateCandidateCharacterTypeWarnings,
	evaluateCharacterTypeTraitWarnings,
	type VirtueFlawRestrictionMode,
} from '../../domain/character/virtue-flaw-restrictions';
import type { CharacterType } from '../../domain/shared/types';
import type {
	AbilityAccessCategory,
	ReferenceLookup,
} from '../../vault/reference-types';
import type { LinkPreviewController } from './LinkPreviewController';

export interface VirtueFlawPickerViewProps {
	kind: VirtueFlawKind;
	items: readonly VirtueFlawRef[];
	initialType?: string;
	initialCost?: string;
	characterType?: CharacterType;
	restrictionMode?: VirtueFlawRestrictionMode;
	existingVirtues?: readonly VirtueFlawEntry[];
	existingFlaws?: readonly VirtueFlawEntry[];
	referenceLookup?: ReferenceLookup;
	sourcePath?: string;
	linkPreview?: LinkPreviewController;
	createScorer?: VirtueFlawScorerFactory;
	onSelect: (selection: VirtueFlawPickerSelection) => void;
}

/**
 * Interactive Preact body for the Add virtue / Add flaw modal with fuzzy search,
 * individual Type and Cost filters, keyboard navigation, and a choice confirmation
 * step whenever a Virtue or Flaw offers multiple costs (e.g. Minor / Major) or types.
 */
export function VirtueFlawPickerView({
	kind,
	items,
	initialType = '',
	initialCost = '',
	characterType,
	restrictionMode,
	existingVirtues,
	existingFlaws,
	referenceLookup,
	sourcePath = '',
	linkPreview,
	createScorer,
	onSelect,
}: VirtueFlawPickerViewProps): JSX.Element {
	const [query, setQuery] = useState('');
	const [typeFilter, setTypeFilter] = useState(initialType);
	const [costFilter, setCostFilter] = useState(initialCost);
	const [activeIndex, setActiveIndex] = useState(0);
	const [pendingOption, setPendingOption] =
		useState<VirtueFlawPickerOption | null>(null);
	const [chosenCost, setChosenCost] = useState('');
	const [chosenType, setChosenType] = useState('');
	const [chosenAbilityAccess, setChosenAbilityAccess] = useState<
		AbilityAccessCategory | ''
	>('');

	const searchInputRef = useRef<HTMLInputElement>(null);
	const confirmBtnRef = useRef<HTMLButtonElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const effectiveRestrictionMode: VirtueFlawRestrictionMode | undefined =
		characterType ? (restrictionMode ?? 'warn') : undefined;
	const enforceCharacterType: CharacterType | undefined =
		effectiveRestrictionMode === 'enforce' ? characterType : undefined;
	const warnCharacterType: CharacterType | undefined =
		effectiveRestrictionMode === 'warn' ? characterType : undefined;

	const availableTypes = useMemo(
		() => extractVirtueFlawTypes(items, enforceCharacterType, kind),
		[items, enforceCharacterType, kind],
	);
	const availableCosts = useMemo(
		() => extractVirtueFlawCosts(items, enforceCharacterType),
		[items, enforceCharacterType],
	);

	const result = useMemo(
		() =>
			filterAndRankVirtuesFlaws(
				items,
				{
					query,
					type: typeFilter,
					cost: costFilter,
				},
				kind,
				createScorer,
				enforceCharacterType,
			),
		[
			items,
			query,
			typeFilter,
			costFilter,
			kind,
			createScorer,
			enforceCharacterType,
		],
	);

	const { options, matchedCount, totalCount } = result;

	const compatibilityByPath = useMemo(() => {
		const map = new Map<string, CandidateCompatibilityIssue[]>();
		const checkCompat = Boolean(
			referenceLookup && (existingVirtues || existingFlaws),
		);
		const checkRestrictions = Boolean(warnCharacterType);
		if (!checkCompat && !checkRestrictions) {
			return map;
		}
		const vList = existingVirtues ?? [];
		const fList = existingFlaws ?? [];
		for (const item of items) {
			const issues: CandidateCompatibilityIssue[] = checkCompat && referenceLookup
				? evaluateCandidateCompatibility(item, vList, fList, referenceLookup)
				: [];
			if (checkRestrictions) {
				const restrictionWarnings = evaluateCandidateCharacterTypeWarnings(
					item,
					warnCharacterType,
				);
				for (const warning of restrictionWarnings) {
					issues.push({ kind: 'restriction', label: warning });
				}
			}
			if (issues.length > 0) {
				map.set(item.path, issues);
			}
		}
		return map;
	}, [items, existingVirtues, existingFlaws, referenceLookup, warnCharacterType]);
	const clampedIndex =
		options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

	useEffect(() => {
		if (pendingOption) {
			linkPreview?.hide();
			confirmBtnRef.current?.focus();
		} else {
			searchInputRef.current?.focus();
		}
	}, [pendingOption, linkPreview]);

	useEffect(() => {
		setActiveIndex(0);
		linkPreview?.hide();
	}, [query, typeFilter, costFilter, linkPreview]);

	useEffect(() => {
		if (pendingOption || clampedIndex < 0 || !listRef.current) {
			return;
		}
		const activeEl = listRef.current.querySelector<HTMLElement>(
			`[data-option-index="${clampedIndex}"]`,
		);
		activeEl?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex, pendingOption]);

	const handleChooseOption = (option: VirtueFlawPickerOption) => {
		linkPreview?.hide();
		const needsCost = option.costs.length > 1;
		const needsType = option.typeChoices.length > 1;
		const needsAbilityAccess = option.abilityAccessChoices.length > 1;
		if (!needsCost && !needsType && !needsAbilityAccess) {
			onSelect({
				option,
				...(option.autoSelectedCost ? { cost: option.autoSelectedCost } : {}),
				...(option.autoSelectedType ? { type: option.autoSelectedType } : {}),
			});
			return;
		}

		if (needsCost) {
			const matchedCost = costFilter
				? option.costs.find(
						(c) => c.toLowerCase() === costFilter.toLowerCase(),
					)
				: undefined;
			setChosenCost(matchedCost ?? option.costs[0] ?? '');
		} else {
			setChosenCost('');
		}

		if (needsType) {
			const matchedType = typeFilter
				? option.typeChoices.find(
						(t) => t.toLowerCase() === typeFilter.toLowerCase(),
					)
				: undefined;
			setChosenType(matchedType ?? option.typeChoices[0] ?? '');
		} else {
			setChosenType('');
		}

		if (needsAbilityAccess) {
			setChosenAbilityAccess(option.abilityAccessChoices[0] ?? '');
		} else {
			setChosenAbilityAccess('');
		}

		setPendingOption(option);
	};

	const heading = kind === 'virtue' ? 'Add virtue' : 'Add flaw';
	const pluralLabel = kind === 'virtue' ? 'virtues' : 'flaws';

	if (pendingOption) {
		const needsCost = pendingOption.costs.length > 1;
		const needsType = pendingOption.typeChoices.length > 1;
		const needsAbilityAccess = pendingOption.abilityAccessChoices.length > 1;
		const previewTypes = needsType
			? [...pendingOption.fixedTypes, ...(chosenType ? [chosenType] : [])]
			: pendingOption.types;
		const previewCost = needsCost
			? chosenCost || null
			: (pendingOption.costs[0] ?? null);
		const previewCostLower = (previewCost ?? '').trim().toLowerCase();
		const previewPoints =
			previewCostLower === 'major' ? 3 : previewCostLower === 'minor' ? 1 : 0;
		const pendingWarnings = warnCharacterType
			? evaluateCharacterTypeTraitWarnings(
					kind,
					{
						displayName: pendingOption.label,
						cost: previewCost,
						points: previewPoints,
						types: previewTypes,
					},
					warnCharacterType,
					pendingOption.item,
				)
			: [];

		const handleConfirm = (event?: Event) => {
			event?.preventDefault();
			const resolvedCost = needsCost
				? chosenCost || undefined
				: pendingOption.autoSelectedCost;
			const resolvedType = needsType
				? chosenType || undefined
				: pendingOption.autoSelectedType;
			const resolvedAbilityAccess = needsAbilityAccess
				? chosenAbilityAccess || undefined
				: undefined;
			onSelect({
				option: pendingOption,
				...(resolvedCost ? { cost: resolvedCost } : {}),
				...(resolvedType ? { type: resolvedType } : {}),
				...(resolvedAbilityAccess
					? { abilityAccess: resolvedAbilityAccess }
					: {}),
			});
		};

		return (
			<form class="arm-spell-picker" onSubmit={handleConfirm}>
				<div class="arm-spell-picker-header">
					<h2 class="arm-section-title">Choose {kind} options</h2>
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => setPendingOption(null)}
					>
						← Back
					</button>
				</div>

				<div class="arm-spell-picker-level-card">
					<div class="arm-spell-picker-item-head">
						<span class="arm-picker-title">{pendingOption.label}</span>
						<span class="arm-spell-picker-item-title-wrap">
							{(needsCost ? (chosenCost ? [chosenCost] : []) : pendingOption.costs).map(
								(c) => (
									<span key={c} class={`arm-pill arm-pill-${c.toLowerCase()}`}>
										{c}
									</span>
								),
							)}
							{previewTypes.map((t) => (
								<span key={t} class="arm-pill arm-pill-subtle">
									{t}
								</span>
							))}
						</span>
					</div>
					{pendingWarnings.length > 0 && (
						<div class="arm-spell-picker-item-title-wrap">
							{pendingWarnings.map((warning, wIdx) => (
								<span
									key={`pw-${wIdx}`}
									class="arm-pill arm-pill-warn"
									title={warning}
								>
									{warning}
								</span>
							))}
						</div>
					)}
					{pendingOption.subtitle && (
						<div class="arm-picker-subtitle">{pendingOption.subtitle}</div>
					)}
				</div>

				<div class="arm-spell-picker-level-panel">
					{needsCost && (
						<div class="arm-field">
							<span class="arm-label">Select cost</span>
							<div class="arm-house-choices">
								{pendingOption.costs.map((c) => (
									<button
										key={c}
										type="button"
										class={`arm-choice-chip ${chosenCost === c ? 'is-active' : ''}`}
										onClick={() => setChosenCost(c)}
									>
										{c}
									</button>
								))}
							</div>
						</div>
					)}

					{needsType && (
						<div class="arm-field">
							<span class="arm-label">Select type</span>
							<div class="arm-house-choices">
								{pendingOption.typeChoices.map((t) => (
									<button
										key={t}
										type="button"
										class={`arm-choice-chip ${chosenType === t ? 'is-active' : ''}`}
										onClick={() => setChosenType(t)}
									>
										{t}
									</button>
								))}
							</div>
						</div>
					)}

					{needsAbilityAccess && (
						<div class="arm-field">
							<span class="arm-label">Select ability access</span>
							<div class="arm-house-choices">
								{pendingOption.abilityAccessChoices.map((cat) => (
									<button
										key={cat}
										type="button"
										class={`arm-choice-chip ${chosenAbilityAccess === cat ? 'is-active' : ''}`}
										onClick={() => setChosenAbilityAccess(cat)}
									>
										{cat}
									</button>
								))}
							</div>
						</div>
					)}
				</div>

				<div class="arm-creation-footer">
					<button
						type="button"
						onClick={() => setPendingOption(null)}
					>
						Cancel
					</button>
					<button
						ref={confirmBtnRef}
						type="submit"
						class="mod-cta"
						disabled={
							(needsCost && !chosenCost) ||
							(needsType && !chosenType) ||
							(needsAbilityAccess && !chosenAbilityAccess)
						}
					>
						{heading}
					</button>
				</div>
			</form>
		);
	}

	const handleKeyDown = (event: KeyboardEvent) => {
		if (options.length === 0) {
			return;
		}
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setActiveIndex((prev) => (prev + 1) % options.length);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
		} else if (event.key === 'Enter' && clampedIndex >= 0) {
			const selected = options[clampedIndex];
			if (selected) {
				event.preventDefault();
				handleChooseOption(selected);
			}
		}
	};

	const hasActiveFilters = Boolean(typeFilter || costFilter);

	return (
		<div class="arm-spell-picker" onKeyDown={handleKeyDown}>
			<div class="arm-spell-picker-header">
				<div class="arm-spell-picker-header-title">
					<h2 class="arm-section-title">{heading}</h2>
					<span class="arm-tiny arm-muted arm-tabular">
						{matchedCount === totalCount
							? `${totalCount} ${pluralLabel}`
							: `${matchedCount} of ${totalCount} ${pluralLabel}`}
					</span>
				</div>
				{hasActiveFilters && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => {
							setTypeFilter('');
							setCostFilter('');
							searchInputRef.current?.focus();
						}}
					>
						Clear filters
					</button>
				)}
			</div>

			{enforceCharacterType === 'Grog' && (
				<div class="arm-tiny arm-muted">
					{kind === 'virtue'
						? 'Grog rules: Minor and Free only — The Gift, Major, and Hermetic virtues are hidden.'
						: 'Grog rules: Minor and Free only — Major, Story, and Hermetic flaws are hidden.'}
				</div>
			)}
			{warnCharacterType === 'Grog' && (
				<div class="arm-tiny arm-muted">
					Edit mode: all {pluralLabel} are shown; Grog-restricted options are
					flagged with warnings.
				</div>
			)}

			<div class="arm-spell-picker-controls">
				<input
					ref={searchInputRef}
					type="search"
					class="arm-search-input arm-spell-picker-search"
					aria-label={`Search ${pluralLabel}`}
					placeholder={`Search ${pluralLabel} or type a custom name...`}
					value={query}
					onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
				/>
				<select
					class="arm-compact-select"
					aria-label={`Filter ${pluralLabel} by type`}
					value={typeFilter}
					onChange={(e) => setTypeFilter((e.target as HTMLSelectElement).value)}
				>
					<option value="">All types</option>
					{availableTypes.map((t) => (
						<option key={t} value={t}>
							{t}
						</option>
					))}
				</select>
				<select
					class="arm-compact-select"
					aria-label={`Filter ${pluralLabel} by cost`}
					value={costFilter}
					onChange={(e) => setCostFilter((e.target as HTMLSelectElement).value)}
				>
					<option value="">All costs</option>
					{availableCosts.map((c) => (
						<option key={c} value={c}>
							{c}
						</option>
					))}
				</select>
			</div>

			<div ref={listRef} class="arm-spell-picker-list" role="listbox">
				{options.length === 0 ? (
					<div class="arm-spell-picker-empty arm-muted">
						No matching {pluralLabel} found.
					</div>
				) : (
					options.map((option, idx) => {
						const isActive = idx === clampedIndex;
						const compatIssues = option.item
							? (compatibilityByPath.get(option.item.path) ?? [])
							: [];
						const hasConflict = compatIssues.length > 0;
						return (
							<button
								key={`${option.ref}-${idx}`}
								type="button"
								role="option"
								aria-selected={isActive}
								data-option-index={idx}
								class={`arm-spell-picker-item ${isActive ? 'is-active' : ''} ${
									option.isCustom ? 'is-custom' : ''
								} ${hasConflict ? 'is-incompatible' : ''}`}
								onMouseEnter={() => setActiveIndex(idx)}
								onPointerEnter={(e) => {
									if (e.pointerType === 'touch' || option.isCustom) {
										return;
									}
									linkPreview?.handleLinkEnter(
										e.currentTarget,
										option.ref,
										sourcePath,
										option.item?.path,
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
										{option.costs.map((c) => (
											<span
												key={c}
												class={`arm-pill arm-pill-${c.toLowerCase()}`}
											>
												{c}
											</span>
										))}
									</span>
									{option.types.length > 0 && (
										<span class="arm-spell-picker-item-title-wrap">
											{option.types.map((t) => (
												<span key={t} class="arm-pill arm-pill-subtle">
													{t}
												</span>
											))}
										</span>
									)}
								</div>
								{hasConflict && (
									<div class="arm-spell-picker-item-title-wrap">
										{compatIssues.map((issue, issueIdx) => (
											<span
												key={`${issue.kind}-${issueIdx}`}
												class="arm-pill arm-pill-warn"
												title={issue.detail ?? issue.label}
											>
												{issue.label}
											</span>
										))}
									</div>
								)}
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
