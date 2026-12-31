import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
	extractArmorTypes,
	filterAndRankArmor,
	type ArmorPickerOption,
	type EquipmentScorerFactory,
} from '../../domain/character/equipment-picker';
import type { ArmorRef } from '../../vault/reference-types';
import type { LinkPreviewController } from './LinkPreviewController';

export interface ArmorPickerViewProps {
	items: readonly ArmorRef[];
	lordsOfMenArmor: boolean;
	formatRef?: (item: ArmorRef) => string;
	sourcePath?: string;
	linkPreview?: LinkPreviewController;
	createScorer?: EquipmentScorerFactory;
	onSelect: (option: ArmorPickerOption) => void;
}

/** Interactive Preact body for picking Armor notes with type filters, animal toggle, and hover previews. */
export function ArmorPickerView({
	items,
	lordsOfMenArmor,
	formatRef,
	sourcePath = '',
	linkPreview,
	createScorer,
	onSelect,
}: ArmorPickerViewProps): JSX.Element {
	const [query, setQuery] = useState('');
	const [armorType, setArmorType] = useState('');
	const [includeAnimal, setIncludeAnimal] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);

	const searchRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const availableTypes = useMemo(
		() => extractArmorTypes(items, { lordsOfMenArmor }, includeAnimal),
		[items, lordsOfMenArmor, includeAnimal],
	);

	const { options, matchedCount, totalCount } = useMemo(
		() =>
			filterAndRankArmor(
				items,
				{ query, armorType, includeAnimal },
				{ lordsOfMenArmor, formatRef },
				createScorer,
			),
		[items, query, armorType, includeAnimal, lordsOfMenArmor, formatRef, createScorer],
	);

	const clampedIndex =
		options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

	useEffect(() => {
		searchRef.current?.focus();
	}, []);

	useEffect(() => {
		setActiveIndex(0);
		linkPreview?.hide();
	}, [query, armorType, includeAnimal, items, linkPreview]);

	useEffect(() => {
		if (clampedIndex < 0 || !listRef.current) return;
		listRef.current
			.querySelector<HTMLElement>(`[data-option-index="${clampedIndex}"]`)
			?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex]);

	useEffect(() => {
		if (
			armorType &&
			!availableTypes.some((t) => t.toLowerCase() === armorType.toLowerCase())
		) {
			setArmorType('');
		}
	}, [armorType, availableTypes]);

	const handleKeyDown = (event: KeyboardEvent) => {
		if (options.length === 0) return;
		const target = event.target as HTMLElement | null;
		if (
			event.key === 'Enter' &&
			target?.tagName === 'INPUT' &&
			(target as HTMLInputElement).type === 'checkbox'
		) {
			return;
		}
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setActiveIndex((prev) => (prev + 1) % options.length);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
		} else if (event.key === 'Enter' && clampedIndex >= 0) {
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

	const hasFilters = Boolean(query.trim() || armorType || includeAnimal);

	return (
		<div class="arm-spell-picker" onKeyDown={handleKeyDown}>
			<div class="arm-spell-picker-header">
				<div class="arm-spell-picker-header-title">
					<h2 class="arm-section-title">Add armor</h2>
					<span class="arm-tiny arm-muted arm-tabular">
						{matchedCount === totalCount
							? `${totalCount} armor`
							: `${matchedCount} of ${totalCount} armor`}
					</span>
				</div>
				{hasFilters && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => {
							setQuery('');
							setArmorType('');
							setIncludeAnimal(false);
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
					aria-label="Search armor"
					placeholder="Search armor or type a custom name..."
					value={query}
					onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
				/>
			</div>

			<div
				class="arm-ability-type-filters"
				role="group"
				aria-label="Filter armor by type"
			>
				{availableTypes.length > 1 && (
					<>
						<button
							type="button"
							class={`arm-choice-chip ${armorType === '' ? 'is-active' : ''}`}
							aria-pressed={armorType === ''}
							onClick={() => setArmorType('')}
						>
							All
						</button>
						{availableTypes.map((type) => {
							const active = armorType.toLowerCase() === type.toLowerCase();
							return (
								<button
									key={type}
									type="button"
									class={`arm-choice-chip ${active ? 'is-active' : ''}`}
									aria-pressed={active}
									onClick={() => setArmorType(active ? '' : type)}
								>
									{type}
								</button>
							);
						})}
					</>
				)}
				<label class="arm-toggle-label arm-picker-inline-toggle">
					<input
						type="checkbox"
						checked={includeAnimal}
						onChange={(e) =>
							setIncludeAnimal((e.target as HTMLInputElement).checked)
						}
					/>
					<span class="arm-tiny">Include animal / barding</span>
				</label>
			</div>

			{!lordsOfMenArmor && (
				<div class="arm-tiny arm-muted">
					Lords of Men expanded armor is hidden (enable in{' '}
					<strong>Settings → Ars Magica Character Sheet</strong>).
				</div>
			)}

			<div
				ref={listRef}
				class="arm-spell-picker-list"
				role="listbox"
				aria-label="Matching armor"
			>
				{options.length === 0 ? (
					<div class="arm-spell-picker-empty arm-muted">
						No matching armor found.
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
										option.item?.path,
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
										{option.animalOnly && (
											<span class="arm-pill arm-pill-subtle">Animal</span>
										)}
										{option.perceptionPenalty !== null &&
											option.perceptionPenalty !== 0 && (
												<span class="arm-pill arm-pill-warn">
													Per {option.perceptionPenalty}
												</span>
											)}
									</span>
									<span class="arm-pill arm-pill-subtle">
										{option.armorType}
									</span>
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
