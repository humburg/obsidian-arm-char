import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
	extractGearSubtypes,
	filterAndRankGear,
	type EquipmentScorerFactory,
	type GearPickerCatalog,
	type GearPickerCategory,
	type GearPickerOption,
} from '../../domain/character/equipment-picker';
import type { LinkPreviewController } from './LinkPreviewController';

export interface GearPickerViewProps {
	catalog: GearPickerCatalog;
	initialCategory?: GearPickerCategory;
	title?: string;
	formatRef?: (item: { path: string; basename: string; name: string }) => string;
	sourcePath?: string;
	linkPreview?: LinkPreviewController;
	createScorer?: EquipmentScorerFactory;
	onSelect: (option: GearPickerOption) => void;
}

const CATEGORY_CHIPS: readonly { value: GearPickerCategory; label: string }[] = [
	{ value: '', label: 'All' },
	{ value: 'gear', label: 'Tools & gear' },
	{ value: 'alchemy-medicine', label: 'Alchemy & medicine' },
	{ value: 'thing-of-virtue', label: 'Things of virtue' },
];

/**
 * Interactive Preact body for picking Tools & Gear, Alchemy & Medicine,
 * and Things of Virtue (Vehicles excluded).
 */
export function GearPickerView({
	catalog,
	initialCategory = '',
	title = 'Add equipment',
	formatRef,
	sourcePath = '',
	linkPreview,
	createScorer,
	onSelect,
}: GearPickerViewProps): JSX.Element {
	const [query, setQuery] = useState('');
	const [category, setCategory] = useState<GearPickerCategory>(initialCategory);
	const [subtype, setSubtype] = useState('');
	const [activeIndex, setActiveIndex] = useState(0);

	const searchRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const subtypes = useMemo(
		() => extractGearSubtypes(catalog, category),
		[catalog, category],
	);

	const { options, matchedCount, totalCount } = useMemo(
		() =>
			filterAndRankGear(
				catalog,
				{ query, category, subtype },
				{ formatRef },
				createScorer,
			),
		[catalog, query, category, subtype, formatRef, createScorer],
	);

	const clampedIndex =
		options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

	useEffect(() => {
		searchRef.current?.focus();
	}, []);

	useEffect(() => {
		setActiveIndex(0);
		linkPreview?.hide();
	}, [query, category, subtype, catalog, linkPreview]);

	useEffect(() => {
		if (clampedIndex < 0 || !listRef.current) return;
		listRef.current
			.querySelector<HTMLElement>(`[data-option-index="${clampedIndex}"]`)
			?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex]);

	const handleKeyDown = (event: KeyboardEvent) => {
		if (options.length === 0) return;
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setActiveIndex((prev) => (prev + 1) % options.length);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
		} else if (event.key === 'Enter' && clampedIndex >= 0) {
			const target = event.target as HTMLElement | null;
			const btn = target?.closest('button');
			if (btn && btn.getAttribute('role') !== 'option') return;
			const selected = options[clampedIndex];
			if (selected) {
				event.preventDefault();
				linkPreview?.hide();
				onSelect(selected);
			}
		}
	};

	const hasFilters = Boolean(query.trim() || category || subtype);
	const countNoun = totalCount === 1 ? 'item' : 'items';

	return (
		<div class="arm-spell-picker" onKeyDown={handleKeyDown}>
			<div class="arm-spell-picker-header">
				<div class="arm-spell-picker-header-title">
					<h2 class="arm-section-title">{title}</h2>
					<span class="arm-tiny arm-muted arm-tabular">
						{matchedCount === totalCount
							? `${totalCount} ${countNoun}`
							: `${matchedCount} of ${totalCount} ${countNoun}`}
					</span>
				</div>
				{hasFilters && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => {
							setQuery('');
							setCategory('');
							setSubtype('');
							searchRef.current?.focus();
						}}
					>
						Clear filters
					</button>
				)}
			</div>

			<div class="arm-spell-picker-controls">
				<input
					ref={searchRef}
					type="search"
					class="arm-search-input arm-spell-picker-search"
					aria-label="Search equipment"
					placeholder="Search gear, reagents, things of virtue, or type custom..."
					value={query}
					onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
				/>
			</div>

			<div
				class="arm-ability-type-filters"
				role="group"
				aria-label="Filter equipment by category"
			>
				{CATEGORY_CHIPS.map((chip) => {
					const active = category === chip.value;
					return (
						<button
							key={chip.value || 'all'}
							type="button"
							class={`arm-choice-chip ${active ? 'is-active' : ''}`}
							aria-pressed={active}
							onClick={() => {
								setCategory(chip.value);
								setSubtype('');
							}}
						>
							{chip.label}
						</button>
					);
				})}
			</div>

			{subtypes.length > 1 && (
				<div
					class="arm-ability-type-filters"
					role="group"
					aria-label="Filter equipment by subtype"
				>
					<button
						type="button"
						class={`arm-choice-chip ${subtype === '' ? 'is-active' : ''}`}
						aria-pressed={subtype === ''}
						onClick={() => setSubtype('')}
					>
						All subtypes
					</button>
					{subtypes.map((sub) => {
						const active = subtype.toLowerCase() === sub.toLowerCase();
						return (
							<button
								key={sub}
								type="button"
								class={`arm-choice-chip ${active ? 'is-active' : ''}`}
								aria-pressed={active}
								onClick={() => setSubtype(active ? '' : sub)}
							>
								{sub}
							</button>
						);
					})}
				</div>
			)}

			<div
				ref={listRef}
				class="arm-spell-picker-list"
				role="listbox"
				aria-label="Matching equipment"
			>
				{options.length === 0 ? (
					<div class="arm-spell-picker-empty arm-muted">
						No matching equipment found.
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
								class={`arm-spell-picker-item ${isActive ? 'is-active' : ''} ${option.isCustom ? 'is-custom' : ''}`}
								onMouseEnter={() => setActiveIndex(idx)}
								onFocus={() => setActiveIndex(idx)}
								onPointerEnter={(e) => {
									if (e.pointerType === 'touch' || option.isCustom) return;
									linkPreview?.handleLinkEnter(
										e.currentTarget,
										option.ref,
										sourcePath,
										option.path,
									);
								}}
								onPointerLeave={(e) => {
									if (e.pointerType === 'touch' || option.isCustom) return;
									linkPreview?.handleLinkLeave(e.currentTarget);
								}}
								onClick={() => {
									linkPreview?.hide();
									onSelect(option);
								}}
							>
								<div class="arm-spell-picker-item-head">
									<span class="arm-spell-picker-item-title-wrap">
										<span class="arm-picker-title">
											{option.isCustom ? `Add "${option.label}"` : option.label}
										</span>
										{option.isPoison && (
											<span class="arm-pill arm-pill-warn">Poison</span>
										)}
										{option.visBadge && (
											<span class="arm-pill arm-pill-minor">
												{option.visBadge}
											</span>
										)}
									</span>
									<span class="arm-pill arm-pill-subtle">{option.subtype}</span>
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
