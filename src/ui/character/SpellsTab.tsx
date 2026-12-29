import { TFile } from 'obsidian';
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { isSpellSelectionDuplicate } from '../../domain/character/spell-picker';
import {
	groupSpellsByForm,
	type TeFoCastingStats,
} from '../../domain/character/tefo';
import type {
	CharacterData,
	DerivedCharacterSummary,
	SpellEntry,
} from '../../domain/character/types';
import {
	FORMS,
	TECHNIQUES,
	type Form,
	type Realm,
	type Technique,
} from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { resolveGuidelineFileForTeFo } from '../../vault/spell-note-actions';
import { GuidelineModal } from '../components/GuidelineModal';
import { SpellPickerModal } from '../components/SpellPickerModal';
import { SpontaneousSpellModal } from '../components/SpontaneousSpellModal';
import { usePluginContext } from '../context/plugin-context';
import { AuraControl } from './AuraControl';
import { FormSpellGroup } from './FormSpellGroup';
import { SpellCard } from './SpellCard';

export interface SpellsTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	hideEmptyTeFo: boolean;
	onAuraRatingChange: (nextRating: number) => void;
	onAuraTypeChange: (nextType: Realm) => void;
	onHideEmptyTeFoChange: (nextHideEmpty: boolean) => void;
	onChange: (nextState: CharacterData) => void;
}

/**
 * Tab 4 (mirrors Page 4 of the official sheet, shown for Magi):
 * Collapsible Form sections with per-Technique (TeFo) casting totals, spontaneous summaries,
 * Guidelines viewer, and filterable grimoire cards.
 */
export function SpellsTab({
	state,
	derived,
	mode,
	sourcePath,
	auraRating,
	auraType,
	auraModifier,
	hideEmptyTeFo,
	onAuraRatingChange,
	onAuraTypeChange,
	onHideEmptyTeFoChange,
	onChange,
}: SpellsTabProps): JSX.Element {
	const { app, settings, referenceIndex, indexVersion } = usePluginContext();
	const isEdit = mode === 'edit';

	const [query, setQuery] = useState('');
	const [techFilter, setTechFilter] = useState('');
	const [formFilter, setFormFilter] = useState('');
	const [expandedOverrides, setExpandedOverrides] = useState<
		Partial<Record<Form, boolean>>
	>({});
	const [unresolvedExpanded, setUnresolvedExpanded] = useState(true);

	const guidelines = useMemo(() => {
		void indexVersion;
		return referenceIndex.listGuidelines();
	}, [referenceIndex, indexVersion]);

	const updateSpell = (index: number, patch: Partial<SpellEntry>) => {
		onChange({
			...state,
			spells: state.spells.map((entry, idx) =>
				idx === index ? { ...entry, ...patch } : entry,
			),
		});
	};

	const removeSpell = (index: number) => {
		onChange({
			...state,
			spells: state.spells.filter((_, idx) => idx !== index),
		});
	};

	const openAddSpell = () => {
		new SpellPickerModal(
			app,
			referenceIndex,
			(selection) => {
				if (
					isSpellSelectionDuplicate(derived.spells, selection, referenceIndex)
				) {
					return;
				}
				onChange({
					...state,
					spells: [
						...state.spells,
						{
							ref: selection.option.ref,
							...(selection.level !== undefined
								? { level: selection.level }
								: {}),
							...(selection.magicalFocus ? { magicalFocus: true } : {}),
							...(selection.potentMagic
								? { potentMagic: selection.potentMagic }
								: {}),
							masteryXp: 0,
							masteryAbilities: [],
						},
					],
				});
			},
			{
				technique: techFilter,
				form: formFilter,
			},
			{
				derived,
				auraRating,
				auraType,
				auraModifier,
				sourcePath,
				settings,
			},
		).open();
	};

	const resolveGuidelineFile = (
		technique: Technique,
		form: Form,
	): TFile | null =>
		resolveGuidelineFileForTeFo(app, guidelines, technique, form, sourcePath);

	const openGuidelines = (
		technique: Technique,
		form: Form,
		file: TFile | null,
	) => {
		new GuidelineModal(app, technique, form, file, sourcePath).open();
	};

	const openSpontaneous = (stats: TeFoCastingStats, file: TFile | null) => {
		new SpontaneousSpellModal(
			app,
			stats.technique,
			stats.form,
			derived,
			auraRating,
			auraType,
			auraModifier,
			state.identity.realmAlignment,
			file,
			sourcePath,
		).open();
	};

	const normalizedQuery = query.trim().toLowerCase();
	const grouped = groupSpellsByForm(derived, auraModifier, {
		query,
		techFilter,
		formFilter,
		hideEmpty: hideEmptyTeFo,
	});

	const hasAnyVisibleSection =
		grouped.groups.length > 0 || grouped.unresolved.length > 0;
	const staminaScore = derived.characteristics.sta.effectiveScore;
	const encumbrance = derived.combat.encumbrance;
	const totalPenalty = derived.totalPenalty;
	const artesLiberales = derived.hermetic.artesLiberales;
	const philosophiae = derived.hermetic.philosophiae;

	return (
		<div class="arm-tab-stack">
			<section class="arm-card arm-spells-toolbar-card">
				<div class="arm-spells-toolbar">
					<input
						type="search"
						class="arm-search-input"
						aria-label="Filter spells"
						placeholder="Filter spells..."
						value={query}
						onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
					/>
					<select
						class="arm-compact-select"
						aria-label="Filter by technique"
						value={techFilter}
						onChange={(e) =>
							setTechFilter((e.target as HTMLSelectElement).value)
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
							setFormFilter((e.target as HTMLSelectElement).value)
						}
					>
						<option value="">All forms</option>
						{FORMS.map((f) => (
							<option key={f} value={f}>
								{f}
							</option>
						))}
					</select>

					<label
						class="arm-toggle-label"
						title="Hide Form and Technique sections with no known spells"
					>
						<input
							type="checkbox"
							checked={hideEmptyTeFo}
							onChange={(e) =>
								onHideEmptyTeFoChange((e.target as HTMLInputElement).checked)
							}
						/>
						<span>Hide empty</span>
					</label>

					<AuraControl
						auraRating={auraRating}
						auraType={auraType}
						realmAlignment={state.identity.realmAlignment}
						auraModifier={auraModifier}
						onAuraRatingChange={onAuraRatingChange}
						onAuraTypeChange={onAuraTypeChange}
					/>

					{isEdit && (
						<button type="button" class="arm-small-btn" onClick={openAddSpell}>
							+ Add spell
						</button>
					)}
				</div>
			</section>

			{!hasAnyVisibleSection ? (
				<section class="arm-card">
					{hideEmptyTeFo && derived.spells.length === 0 ? (
						<p class="arm-empty-hint">
							No spells in grimoire yet
							{isEdit ? '.' : '—switch to edit mode to add.'} Uncheck Hide
							empty to view all Form and Technique combinations and guidelines.
						</p>
					) : hideEmptyTeFo ? (
						<p class="arm-empty-hint">No spells match the current filter.</p>
					) : (
						<p class="arm-empty-hint">
							No Form or Technique sections match the current filter.
						</p>
					)}
				</section>
			) : (
				<>
					{grouped.groups.map((group) => {
						const defaultExpanded =
							group.totalSpells > 0 ||
							Boolean(formFilter) ||
							Boolean(normalizedQuery);
						const isExpanded = expandedOverrides[group.form] ?? defaultExpanded;

						return (
							<FormSpellGroup
								key={group.form}
								group={group}
								isExpanded={isExpanded}
								onToggleExpand={() =>
									setExpandedOverrides((prev) => ({
										...prev,
										[group.form]: !isExpanded,
									}))
								}
								resolveGuidelineFile={resolveGuidelineFile}
								onOpenGuidelines={openGuidelines}
								onOpenSpontaneous={openSpontaneous}
								staminaScore={staminaScore}
								encumbrance={encumbrance}
								totalPenalty={totalPenalty}
								artesLiberales={artesLiberales}
								philosophiae={philosophiae}
								auraRating={auraRating}
								auraType={auraType}
								auraModifier={auraModifier}
								castingTraits={derived.castingTraits}
								isEdit={isEdit}
								sourcePath={sourcePath}
								onUpdateSpell={updateSpell}
								onRemoveSpell={removeSpell}
							/>
						);
					})}

					{grouped.unresolved.length > 0 && (
						<section
							class={`arm-card arm-form-group-card ${unresolvedExpanded ? 'is-expanded' : 'is-collapsed'}`}
						>
							<h2 class="arm-form-group-heading">
								<button
									type="button"
									class="arm-form-group-toggle"
									aria-expanded={unresolvedExpanded}
									onClick={() => setUnresolvedExpanded((prev) => !prev)}
								>
									<span class="arm-form-group-title-wrap">
										<span class="arm-form-group-chevron" aria-hidden="true">
											{unresolvedExpanded ? '▾' : '▸'}
										</span>
										<span class="arm-section-title">Other / unresolved</span>
									</span>
									<span class="arm-section-meta">
										{grouped.unresolved.length === 1
											? '1 spell'
											: `${grouped.unresolved.length} spells`}
									</span>
								</button>
							</h2>

							{unresolvedExpanded && (
								<div class="arm-form-group-body">
									<div class="arm-spells-grid">
										{grouped.unresolved.map((spell) => (
											<SpellCard
												key={`spell-${spell.index}`}
												spell={spell}
												staminaScore={staminaScore}
												encumbrance={encumbrance}
												totalPenalty={totalPenalty}
												artesLiberales={artesLiberales}
												philosophiae={philosophiae}
												auraRating={auraRating}
												auraType={auraType}
												auraModifier={auraModifier}
												castingTraits={derived.castingTraits}
												isEdit={isEdit}
												sourcePath={sourcePath}
												onUpdate={updateSpell}
												onRemove={removeSpell}
											/>
										))}
									</div>
								</div>
							)}
						</section>
					)}
				</>
			)}
		</div>
	);
}
