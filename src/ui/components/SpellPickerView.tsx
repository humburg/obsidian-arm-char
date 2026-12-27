import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
	filterAndRankSpells,
	normalizeFormFilter,
	normalizeTechniqueFilter,
	type SpellPickerOption,
	type SpellScorerFactory,
} from '../../domain/character/spell-picker';
import { FORMS, TECHNIQUES } from '../../domain/shared/types';
import type { SpellRef } from '../../vault/reference-types';

export interface SpellPickerViewProps {
	spells: readonly SpellRef[];
	initialTechnique?: string;
	initialForm?: string;
	createScorer?: SpellScorerFactory;
	onSelect: (option: SpellPickerOption) => void;
}

/**
 * Interactive Preact body for the Add spell modal with fuzzy search and
 * Technique/Form filters matching the Spells tab toolbar.
 */
export function SpellPickerView({
	spells,
	initialTechnique = '',
	initialForm = '',
	createScorer,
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

	const searchInputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		searchInputRef.current?.focus();
	}, []);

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
	}, [query, techFilter, formFilter]);

	useEffect(() => {
		if (clampedIndex < 0 || !listRef.current) {
			return;
		}
		const activeEl = listRef.current.querySelector<HTMLElement>(
			`[data-option-index="${clampedIndex}"]`,
		);
		activeEl?.scrollIntoView({ block: 'nearest' });
	}, [clampedIndex]);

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
				onSelect(chosen);
			}
		}
	};

	return (
		<div class="arm-spell-picker">
			<div class="arm-spell-picker-header">
				<h2 class="arm-section-title">Add spell</h2>
				<span class="arm-section-meta arm-tabular">{countLabel}</span>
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
							? 'No spell notes indexed in your vault. Type a spell name above to add a custom entry.'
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
								onClick={() => onSelect(option)}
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
