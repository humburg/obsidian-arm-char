import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
	extractWeaponAbilities,
	filterAndRankWeapons,
	type EquipmentScorerFactory,
	type WeaponPickerOption,
} from '../../domain/character/equipment-picker';
import type { WeaponKind, WeaponRef } from '../../vault/reference-types';
import type { LinkPreviewController } from './LinkPreviewController';

export interface WeaponPickerViewProps {
	items: readonly WeaponRef[];
	lordsOfMenCrossbows: boolean;
	formatRef?: (item: WeaponRef) => string;
	sourcePath?: string;
	linkPreview?: LinkPreviewController;
	createScorer?: EquipmentScorerFactory;
	onSelect: (option: WeaponPickerOption) => void;
}

const KIND_CHIPS: readonly { value: '' | WeaponKind; label: string }[] = [
	{ value: '', label: 'Melee & missile' },
	{ value: 'melee', label: 'Melee' },
	{ value: 'missile', label: 'Missile' },
	{ value: 'natural', label: 'Natural' },
];

/** Interactive Preact body for picking Weapons (excludes ammunition and hides animal-only by default). */
export function WeaponPickerView({
	items,
	lordsOfMenCrossbows,
	formatRef,
	sourcePath = '',
	linkPreview,
	createScorer,
	onSelect,
}: WeaponPickerViewProps): JSX.Element {
	const [query, setQuery] = useState('');
	const [kind, setKind] = useState<'' | WeaponKind>('');
	const [ability, setAbility] = useState('');
	const [includeAnimal, setIncludeAnimal] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);

	const searchRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const availableAbilities = useMemo(
		() =>
			extractWeaponAbilities(
				items,
				{ lordsOfMenCrossbows },
				{ kind, includeAnimal },
			),
		[items, lordsOfMenCrossbows, kind, includeAnimal],
	);

	const { options, matchedCount, totalCount } = useMemo(
		() =>
			filterAndRankWeapons(
				items,
				{ query, kind, ability, includeAnimal },
				{ lordsOfMenCrossbows, formatRef },
				createScorer,
			),
		[
			items,
			query,
			kind,
			ability,
			includeAnimal,
			lordsOfMenCrossbows,
			formatRef,
			createScorer,
		],
	);

	const clampedIndex =
		options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

	useEffect(() => {
		searchRef.current?.focus();
	}, []);

	useEffect(() => {
		setActiveIndex(0);
		linkPreview?.hide();
	}, [query, kind, ability, includeAnimal, items, linkPreview]);

	useEffect(() => {
		if (clampedIndex < 0 || !listRef.current) return;
		listRef.current
			.querySelector<HTMLElement>(`[data-option-index="${clampedIndex}"]`)
			?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex]);

	useEffect(() => {
		if (
			ability &&
			!availableAbilities.some((a) => a.toLowerCase() === ability.toLowerCase())
		) {
			setAbility('');
		}
	}, [ability, availableAbilities]);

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

	const hasFilters = Boolean(query.trim() || kind || ability || includeAnimal);
	const countNoun = totalCount === 1 ? 'weapon' : 'weapons';

	return (
		<div class="arm-spell-picker" onKeyDown={handleKeyDown}>
			<div class="arm-spell-picker-header">
				<div class="arm-spell-picker-header-title">
					<h2 class="arm-section-title">Add weapon</h2>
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
							setKind('');
							setAbility('');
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
					aria-label="Search weapons"
					placeholder="Search weapons or type a custom name..."
					value={query}
					onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
				/>
			</div>

			<div
				class="arm-ability-type-filters"
				role="group"
				aria-label="Filter weapons by kind"
			>
				{KIND_CHIPS.map((chip) => {
					const active = kind === chip.value;
					return (
						<button
							key={chip.value || 'default'}
							type="button"
							class={`arm-choice-chip ${active ? 'is-active' : ''}`}
							aria-pressed={active}
							onClick={() => {
								setKind(chip.value);
								setAbility('');
							}}
						>
							{chip.label}
						</button>
					);
				})}
				<label class="arm-toggle-label arm-picker-inline-toggle">
					<input
						type="checkbox"
						checked={includeAnimal}
						onChange={(e) =>
							setIncludeAnimal((e.target as HTMLInputElement).checked)
						}
					/>
					<span class="arm-tiny">Include animal-only</span>
				</label>
			</div>

			{availableAbilities.length > 1 && (
				<div
					class="arm-ability-type-filters"
					role="group"
					aria-label="Filter weapons by ability"
				>
					<button
						type="button"
						class={`arm-choice-chip ${ability === '' ? 'is-active' : ''}`}
						aria-pressed={ability === ''}
						onClick={() => setAbility('')}
					>
						All abilities
					</button>
					{availableAbilities.map((ab) => {
						const active = ability.toLowerCase() === ab.toLowerCase();
						return (
							<button
								key={ab}
								type="button"
								class={`arm-choice-chip ${active ? 'is-active' : ''}`}
								aria-pressed={active}
								onClick={() => setAbility(active ? '' : ab)}
							>
								{ab}
							</button>
						);
					})}
				</div>
			)}

			{!lordsOfMenCrossbows && (
				<div class="arm-tiny arm-muted">
					Lords of Men crossbows are hidden (enable in{' '}
					<strong>Settings → Ars Magica Character Sheet</strong>).
				</div>
			)}

			<div
				ref={listRef}
				class="arm-spell-picker-list"
				role="listbox"
				aria-label="Matching weapons"
			>
				{options.length === 0 ? (
					<div class="arm-spell-picker-empty arm-muted">
						No matching weapons found.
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
										{option.twoHanded && (
											<span class="arm-pill arm-pill-subtle">2H</span>
										)}
									</span>
									{option.ability && (
										<span class="arm-pill arm-pill-subtle">
											{option.ability}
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
