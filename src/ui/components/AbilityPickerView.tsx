import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
	formatGroupAbilityName,
	formatGroupAbilityRef,
} from '../../domain/character/ability-groups';
import {
	extractAbilityTypes,
	filterAndRankAbilities,
	toAbilityPickerOption,
	type AbilityPickerOption,
	type AbilityScorerFactory,
} from '../../domain/character/ability-picker';
import type { AbilityRef } from '../../vault/reference-types';
import type { LinkPreviewController } from './LinkPreviewController';

export interface AbilityPickerViewProps {
	items: readonly AbilityRef[];
	title?: string;
	placeholder?: string;
	initialType?: string;
	/** Optional group ability pre-selected into the variable-part prompt step. */
	initialPendingItem?: AbilityRef;
	formatRef?: (item: AbilityRef) => string;
	lordsOfMenCrossbows?: boolean;
	sourcePath?: string;
	linkPreview?: LinkPreviewController;
	createScorer?: AbilityScorerFactory;
	onSelect: (option: AbilityPickerOption) => void;
}

/**
 * Interactive Preact body for the Add ability modal with fuzzy search,
 * ability type filter chips, keyboard navigation, and hover note previews.
 */
export function AbilityPickerView({
	items,
	title = 'Add ability',
	placeholder = 'Search abilities or type a custom name...',
	initialType = '',
	initialPendingItem,
	formatRef,
	lordsOfMenCrossbows,
	sourcePath = '',
	linkPreview,
	createScorer,
	onSelect,
}: AbilityPickerViewProps): JSX.Element {
	const [query, setQuery] = useState('');
	const [typeFilter, setTypeFilter] = useState(initialType);
	const [activeIndex, setActiveIndex] = useState(0);
	const [pendingOption, setPendingOption] = useState<AbilityPickerOption | null>(
		() => {
			if (!initialPendingItem) {
				return null;
			}
			const opt = toAbilityPickerOption(initialPendingItem, formatRef);
			return opt.groupTemplate ? opt : null;
		},
	);
	const [detailInput, setDetailInput] = useState('');

	const searchInputRef = useRef<HTMLInputElement>(null);
	const detailInputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const availableTypes = useMemo(() => extractAbilityTypes(items), [items]);

	const result = useMemo(
		() =>
			filterAndRankAbilities(
				items,
				{
					query,
					type: typeFilter,
				},
				createScorer,
				formatRef,
			),
		[items, query, typeFilter, createScorer, formatRef],
	);

	const { options, matchedCount, totalCount } = result;
	const clampedIndex =
		options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

	useEffect(() => {
		if (pendingOption) {
			linkPreview?.hide();
			detailInputRef.current?.focus();
		} else {
			searchInputRef.current?.focus();
		}
	}, [pendingOption, linkPreview]);

	useEffect(() => {
		setActiveIndex(0);
		linkPreview?.hide();
	}, [query, typeFilter, items, linkPreview]);

	useEffect(() => {
		if (clampedIndex < 0 || !listRef.current) {
			return;
		}
		const activeEl = listRef.current.querySelector<HTMLElement>(
			`[data-option-index="${clampedIndex}"]`,
		);
		activeEl?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex]);

	const handleChooseOption = (option: AbilityPickerOption) => {
		linkPreview?.hide();
		if (option.groupTemplate && !option.isCustom) {
			setPendingOption(option);
			setDetailInput('');
			return;
		}
		onSelect(option);
	};

	const handleConfirmGroupOption = () => {
		if (!pendingOption || !pendingOption.groupTemplate) {
			return;
		}
		const trimmedDetail = detailInput.trim();
		const nextRef = formatGroupAbilityRef(
			pendingOption.item,
			pendingOption.groupTemplate,
			trimmedDetail,
			pendingOption.ref,
		);
		const nextLabel = formatGroupAbilityName(
			pendingOption.groupTemplate,
			trimmedDetail,
		);
		onSelect({
			...pendingOption,
			ref: nextRef,
			label: nextLabel,
			...(trimmedDetail ? { detail: trimmedDetail } : {}),
		});
	};

	if (pendingOption && pendingOption.groupTemplate) {
		const template = pendingOption.groupTemplate;
		const previewName = formatGroupAbilityName(template, detailInput);
		return (
			<div
				class="arm-spell-picker"
				onKeyDown={(e) => {
					if (e.key === 'Enter') {
						const target = e.target as HTMLElement | null;
						if (target?.tagName === 'BUTTON') {
							return;
						}
						e.preventDefault();
						handleConfirmGroupOption();
					}
				}}
			>
				<div class="arm-spell-picker-header">
					<div class="arm-spell-picker-header-title">
						<h2 class="arm-section-title">Specify {template.placeholder.toLowerCase()}</h2>
					</div>
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => {
							setPendingOption(null);
							setDetailInput('');
						}}
					>
						← Back
					</button>
				</div>

				<div class="arm-spell-picker-level-card">
					<div class="arm-spell-picker-item-head">
						<span class="arm-picker-title">{pendingOption.label}</span>
						{pendingOption.abilityType && (
							<span class="arm-pill arm-pill-subtle">
								{pendingOption.abilityType}
							</span>
						)}
					</div>
					{pendingOption.subtitle && (
						<div class="arm-picker-subtitle">
							Specialties: {pendingOption.subtitle}
						</div>
					)}
				</div>

				<div class="arm-spell-picker-level-panel">
					<label class="arm-field">
						<span class="arm-label">{template.placeholder} (optional)</span>
						<input
							ref={detailInputRef}
							type="text"
							class="arm-full-input"
							aria-label={`${pendingOption.label} ${template.placeholder}`}
							placeholder={`Enter ${template.placeholder.toLowerCase()} or leave blank to edit later...`}
							value={detailInput}
							onInput={(e) =>
								setDetailInput((e.target as HTMLInputElement).value)
							}
						/>
					</label>

					<div class="arm-spell-picker-level-summary">
						<span class="arm-label">Display name</span>
						<strong class="arm-spell-picker-total-value">{previewName}</strong>
					</div>
				</div>

				<div class="arm-spell-picker-actions">
					<button
						type="button"
						onClick={() => {
							setPendingOption(null);
							setDetailInput('');
						}}
					>
						← Back
					</button>
					<button
						type="button"
						class="mod-cta"
						onClick={handleConfirmGroupOption}
					>
						Add ability
					</button>
				</div>
			</div>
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
			const target = event.target as HTMLElement | null;
			const focusedButton = target?.closest('button');
			if (focusedButton && focusedButton.getAttribute('role') !== 'option') {
				return;
			}
			const selected = options[clampedIndex];
			if (selected) {
				event.preventDefault();
				handleChooseOption(selected);
			}
		}
	};

	const hasActiveFilters = Boolean(query.trim() || typeFilter);
	const countNoun = totalCount === 1 ? 'ability' : 'abilities';
	const countLabel =
		matchedCount === totalCount
			? `${totalCount} ${countNoun}`
			: `${matchedCount} of ${totalCount} ${countNoun}`;

	return (
		<div class="arm-spell-picker" onKeyDown={handleKeyDown}>
			<div class="arm-spell-picker-header">
				<div class="arm-spell-picker-header-title">
					<h2 class="arm-section-title">{title}</h2>
					<span class="arm-tiny arm-muted arm-tabular">{countLabel}</span>
				</div>
				{hasActiveFilters && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => {
							setQuery('');
							setTypeFilter('');
							searchInputRef.current?.focus();
						}}
					>
						Clear filters
					</button>
				)}
			</div>

			<div class="arm-spell-picker-controls">
				<input
					ref={searchInputRef}
					type="search"
					class="arm-search-input arm-spell-picker-search"
					aria-label="Search abilities"
					placeholder={placeholder}
					value={query}
					onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
				/>
			</div>

			<div
				class="arm-ability-type-filters"
				role="group"
				aria-label="Filter abilities by type"
			>
				<button
					type="button"
					class={`arm-choice-chip ${typeFilter === '' ? 'is-active' : ''}`}
					aria-pressed={typeFilter === ''}
					onClick={() => setTypeFilter('')}
				>
					All
				</button>
				{availableTypes.map((abilityType) => {
					const isActive =
						typeFilter.toLowerCase() === abilityType.toLowerCase();
					return (
						<button
							key={abilityType}
							type="button"
							class={`arm-choice-chip ${isActive ? 'is-active' : ''}`}
							aria-pressed={isActive}
							onClick={() => setTypeFilter(isActive ? '' : abilityType)}
						>
							{abilityType}
						</button>
					);
				})}
			</div>

			{lordsOfMenCrossbows === false && (
				<div class="arm-tiny arm-muted">
					Lords of Men Crossbow ability is hidden (enable in{' '}
					<strong>Settings → Ars Magica Character Sheet</strong>).
				</div>
			)}

			<div
				ref={listRef}
				class="arm-spell-picker-list"
				role="listbox"
				aria-label="Matching abilities"
			>
				{options.length === 0 ? (
					<div class="arm-spell-picker-empty arm-muted">
						{totalCount === 0
							? 'No ability notes indexed in your vault. Type an ability name above to add a custom entry.'
							: 'No matching abilities found.'}
					</div>
				) : (
					options.map((option, idx) => {
						const isActive = idx === clampedIndex;
						return (
							<button
								key={
									option.isCustom
										? `__custom__:${option.label}`
										: `${option.ref}-${idx}`
								}
								type="button"
								role="option"
								aria-selected={isActive}
								data-option-index={idx}
								class={`arm-spell-picker-item ${isActive ? 'is-active' : ''} ${
									option.isCustom ? 'is-custom' : ''
								}`}
								onMouseEnter={() => setActiveIndex(idx)}
								onFocus={() => setActiveIndex(idx)}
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
										{option.untrained && (
											<span
												class="arm-pill arm-pill-subtle"
												title="Can be used untrained"
											>
												Untrained
											</span>
										)}
									</span>
									{option.abilityType && (
										<span class="arm-spell-picker-item-title-wrap">
											<span class="arm-pill arm-pill-subtle">
												{option.abilityType}
											</span>
										</span>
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
