import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import {
	computeSpellCastingTotal,
	formatSigned,
} from '../../domain/character/rules';
import type {
	CharacterData,
	DerivedCharacterSummary,
	SpellEntry,
} from '../../domain/character/types';
import { FORMS, TECHNIQUES } from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { ReferencePickerModal } from '../components/ReferencePickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';

export interface SpellsTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	aura: number;
	onAuraChange: (nextAura: number) => void;
	onChange: (nextState: CharacterData) => void;
}

/**
 * Tab 4 (mirrors Page 4 of the official sheet, shown for Magi):
 * Filterable grimoire with computed Casting Totals, R/D/T, Mastery XP & Abilities, and vault previews.
 */
export function SpellsTab({
	state,
	derived,
	mode,
	sourcePath,
	aura,
	onAuraChange,
	onChange,
}: SpellsTabProps): JSX.Element {
	const { app, referenceIndex } = usePluginContext();
	const isEdit = mode === 'edit';

	const [query, setQuery] = useState('');
	const [techFilter, setTechFilter] = useState('');
	const [formFilter, setFormFilter] = useState('');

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
		new ReferencePickerModal(app, referenceIndex, 'spell', (item) => {
			onChange({
				...state,
				spells: [
					...state.spells,
					{ ref: item.ref, masteryXp: 0, masteryAbilities: [] },
				],
			});
		}).open();
	};

	const normalizedQuery = query.trim().toLowerCase();
	const filteredSpells = derived.spells.filter((spell) => {
		if (
			techFilter &&
			spell.technique.toLowerCase() !== techFilter.toLowerCase()
		) {
			return false;
		}
		if (formFilter && spell.form.toLowerCase() !== formFilter.toLowerCase()) {
			return false;
		}
		if (normalizedQuery) {
			const haystack = [
				spell.displayName,
				spell.arts,
				spell.technique,
				spell.form,
				spell.notes ?? '',
				spell.masteryAbilities.join(' '),
			]
				.join(' ')
				.toLowerCase();
			if (!haystack.includes(normalizedQuery)) {
				return false;
			}
		}
		return true;
	});

	return (
		<div class="arm-tab-stack">
			<section class="arm-card">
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

					<div class="arm-aura-control" title="Session Magic Aura (not saved)">
						<span class="arm-label">Aura</span>
						<button
							type="button"
							class="arm-icon-btn"
							aria-label="Decrease session aura"
							onClick={() => onAuraChange(Math.max(-10, aura - 1))}
						>
							−
						</button>
						<span class="arm-tabular arm-aura-val">{formatSigned(aura)}</span>
						<button
							type="button"
							class="arm-icon-btn"
							aria-label="Increase session aura"
							onClick={() => onAuraChange(Math.min(10, aura + 1))}
						>
							+
						</button>
					</div>

					{isEdit && (
						<button type="button" class="arm-small-btn" onClick={openAddSpell}>
							+ Add spell
						</button>
					)}
				</div>

				{derived.spells.length === 0 ? (
					<p class="arm-empty-hint">
						No spells in grimoire yet
						{isEdit ? '.' : '—switch to edit mode to add.'}
					</p>
				) : filteredSpells.length === 0 ? (
					<p class="arm-empty-hint">No spells match the current filter.</p>
				) : (
					<div class="arm-spells-grid">
						{filteredSpells.map((spell) => {
							const castingTotal = computeSpellCastingTotal(spell, aura);
							const autoCast =
								castingTotal !== null &&
								spell.level !== null &&
								castingTotal >= spell.level;
							const artsDisplay =
								spell.arts ||
								[spell.technique, spell.form].filter(Boolean).join(' ');
							const requisites = [
								...spell.techniqueRequisites,
								...spell.formRequisites,
							];
							const rdt = [spell.range, spell.duration, spell.target]
								.filter(Boolean)
								.join(' / ');

							const rawBreakdown =
								spell.techniqueScore !== null && spell.formScore !== null
									? `Te ${spell.techniqueScore} + Fo ${spell.formScore} + Sta ${formatSigned(derived.characteristics.sta.effectiveScore)}${
											spell.masteryScore > 0
												? ` + Mastery ${spell.masteryScore}`
												: ''
										}${
											spell.ritual
												? ` + AL ${derived.hermetic.artesLiberales} + Phil ${derived.hermetic.philosophiae}`
												: ''
										}${aura !== 0 ? ` + Aura ${formatSigned(aura)}` : ''}`
									: 'Unresolved spell note';
							const castingBreakdown =
								spell.isDeficient &&
								spell.techniqueScore !== null &&
								spell.formScore !== null
									? `(${rawBreakdown}) ÷ 2 (Deficient: ${spell.deficientArts.join(', ')})`
									: rawBreakdown;

							return (
								<article key={`spell-${spell.index}`} class="arm-spell-card">
									<div class="arm-spell-head">
										<div class="arm-spell-title-wrap">
											<VaultLink
												linkRef={spell.ref}
												sourcePath={sourcePath}
												displayLabel={spell.displayName}
												className="arm-spell-name"
											/>
											{spell.ritual && (
												<span class="arm-pill arm-pill-major">Ritual</span>
											)}
											{spell.isDeficient && (
												<span
													class="arm-pill arm-pill-warn"
													title={`Deficient ${spell.deficientArts.join(', ')}: casting total halved`}
												>
													Def (½)
												</span>
											)}
										</div>
										<div class="arm-spell-head-right">
											{artsDisplay && (
												<span class="arm-spell-tefo">
													{artsDisplay}
													{spell.level !== null ? ` ${spell.level}` : ''}
												</span>
											)}
											<span
												class={`arm-casting-badge ${autoCast ? 'is-ready' : ''}`}
												title={castingBreakdown}
											>
												CT{' '}
												{castingTotal !== null
													? formatSigned(castingTotal)
													: '—'}
											</span>
											{isEdit && (
												<button
													type="button"
													class="arm-icon-btn arm-remove-btn"
													aria-label={`Remove ${spell.displayName}`}
													onClick={() => removeSpell(spell.index)}
												>
													×
												</button>
											)}
										</div>
									</div>

									<div class="arm-spell-meta">
										{rdt && <span class="arm-muted">{rdt}</span>}
										{requisites.length > 0 && (
											<span class="arm-muted">
												Req: {requisites.join(', ')}
											</span>
										)}
										{!isEdit && spell.masteryScore > 0 && (
											<span
												class="arm-pill arm-pill-subtle"
												title={`${spell.masteryXp} XP (${spell.masteryXpToNext} to next)`}
											>
												Mastery {spell.masteryScore}
											</span>
										)}
									</div>

									{!isEdit && spell.masteryAbilities.length > 0 && (
										<div class="arm-mastery-chips">
											{spell.masteryAbilities.map((ab) => (
												<span key={ab} class="arm-tag-mini">
													{ab}
												</span>
											))}
										</div>
									)}

									{isEdit ? (
										<div class="arm-spell-edit">
											<label class="arm-inline-field">
												<span class="arm-label">
													Mastery XP (Score {spell.masteryScore})
												</span>
												<input
													type="number"
													min={0}
													class="arm-num-input"
													value={spell.masteryXp}
													onInput={(e) =>
														updateSpell(spell.index, {
															masteryXp: Math.max(
																0,
																Number((e.target as HTMLInputElement).value) ||
																	0,
															),
														})
													}
												/>
											</label>
											<label class="arm-inline-field">
												<span class="arm-label">
													Mastery abilities (comma-separated)
												</span>
												<input
													type="text"
													value={spell.masteryAbilities.join(', ')}
													placeholder="e.g. Fast Casting, Still Casting"
													onInput={(e) => {
														const raw = (e.target as HTMLInputElement).value;
														const parts = raw
															.split(',')
															.map((s) => s.trim())
															.filter(Boolean);
														updateSpell(spell.index, {
															masteryAbilities: parts,
														});
													}}
												/>
											</label>
											<label class="arm-inline-field arm-span-full">
												<span class="arm-label">Notes</span>
												<input
													type="text"
													value={spell.notes ?? ''}
													placeholder="Optional casting notes"
													onInput={(e) =>
														updateSpell(spell.index, {
															notes:
																(e.target as HTMLInputElement).value ||
																undefined,
														})
													}
												/>
											</label>
										</div>
									) : (
										spell.notes && <p class="arm-item-note">{spell.notes}</p>
									)}
								</article>
							);
						})}
					</div>
				)}
			</section>
		</div>
	);
}
