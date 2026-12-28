import type { JSX } from 'preact';
import {
	computeSpellCastingTotal,
	formatHalvingFraction,
	formatSigned,
} from '../../domain/character/rules';
import type {
	DerivedCastingTraits,
	DerivedSpell,
	PotentMagicTier,
	SpellEntry,
} from '../../domain/character/types';
import type { Realm } from '../../domain/shared/types';
import { VaultLink } from '../components/VaultLink';

export interface SpellCardProps {
	spell: DerivedSpell;
	staminaScore: number;
	encumbrance: number;
	totalPenalty: number;
	artesLiberales: number;
	philosophiae: number;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	castingTraits?: DerivedCastingTraits;
	isEdit: boolean;
	sourcePath: string;
	onUpdate: (index: number, patch: Partial<SpellEntry>) => void;
	onRemove: (index: number) => void;
}

/**
 * Individual grimoire spell card showing computed Casting Total, R/D/T, requisites,
 * mastery abilities, and edit controls.
 */
export function SpellCard({
	spell,
	staminaScore,
	encumbrance,
	totalPenalty,
	artesLiberales,
	philosophiae,
	auraRating,
	auraType,
	auraModifier,
	castingTraits,
	isEdit,
	sourcePath,
	onUpdate,
	onRemove,
}: SpellCardProps): JSX.Element {
	const castingTotal = computeSpellCastingTotal(spell, auraModifier);
	const autoCast =
		castingTotal !== null &&
		spell.level !== null &&
		castingTotal >= spell.level;
	const artsDisplay =
		spell.arts || [spell.technique, spell.form].filter(Boolean).join(' ');
	const requisites = [...spell.techniqueRequisites, ...spell.formRequisites];
	const rdt = [spell.range, spell.duration, spell.target]
		.filter(Boolean)
		.join(' / ');

	const deficientDivisor =
		spell.deficientArts.length > 0 ? 2 ** spell.deficientArts.length : 1;
	const rawBreakdown =
		spell.techniqueScore !== null && spell.formScore !== null
			? `Te ${spell.techniqueScore} + Fo ${spell.formScore}${
					spell.magicalFocusBonus > 0
						? ` + Focus ${spell.magicalFocusBonus}`
						: ''
				}${
					spell.potentMagicBonus > 0 ? ` + Potent ${spell.potentMagicBonus}` : ''
				} + Sta ${formatSigned(staminaScore)}${
					encumbrance > 0 ? ` − Enc ${encumbrance}` : ''
				}${totalPenalty !== 0 ? ` + Penalties ${formatSigned(totalPenalty)}` : ''}${
					spell.masteryScore > 0 ? ` + Mastery ${spell.masteryScore}` : ''
				}${
					spell.ritual ? ` + AL ${artesLiberales} + Phil ${philosophiae}` : ''
				}${
					auraRating > 0
						? ` + Aura ${formatSigned(auraModifier)} (${auraType} ${auraRating})`
						: ''
				}`
			: 'Unresolved spell note';
	const castingBreakdown =
		spell.isDeficient &&
		spell.techniqueScore !== null &&
		spell.formScore !== null
			? `(${rawBreakdown}) ÷ ${deficientDivisor} (Deficient: ${spell.deficientArts.join(', ')})`
			: rawBreakdown;

	return (
		<article class="arm-spell-card">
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
					{spell.magicalFocus && spell.magicalFocusBonus > 0 && (
						<span
							class="arm-pill arm-pill-subtle"
							title={`Magical Focus: +${spell.magicalFocusBonus} (lowest applicable Art)`}
						>
							Focus +{spell.magicalFocusBonus}
						</span>
					)}
					{spell.potentMagic && spell.potentMagicBonus > 0 && (
						<span
							class="arm-pill arm-pill-subtle"
							title={`Potent Magic (${spell.potentMagic === 'major' ? 'Major' : 'Minor'}): +${spell.potentMagicBonus}`}
						>
							Potent +{spell.potentMagicBonus}
						</span>
					)}
					{spell.isDeficient && (
						<span
							class="arm-pill arm-pill-warn"
							title={`Deficient ${spell.deficientArts.join(', ')}: casting total ÷${deficientDivisor}`}
						>
							Def ({formatHalvingFraction(deficientDivisor)})
						</span>
					)}
				</div>
				<div class="arm-spell-head-right">
					{artsDisplay && (
						<span class="arm-spell-tefo">
							{artsDisplay}
							{spell.level !== null
								? ` ${spell.level}`
								: spell.isGeneral
									? ' Gen'
									: ''}
						</span>
					)}
					<span
						class={`arm-casting-badge ${autoCast ? 'is-ready' : ''}`}
						title={castingBreakdown}
					>
						CT {castingTotal !== null ? formatSigned(castingTotal) : '—'}
					</span>
					{isEdit && (
						<button
							type="button"
							class="arm-icon-btn arm-remove-btn"
							aria-label={`Remove ${spell.displayName}`}
							onClick={() => onRemove(spell.index)}
						>
							×
						</button>
					)}
				</div>
			</div>

			{(rdt || requisites.length > 0) && (
				<div class="arm-spell-meta">
					{rdt && <span class="arm-muted">{rdt}</span>}
					{requisites.length > 0 && (
						<span class="arm-muted">Req: {requisites.join(', ')}</span>
					)}
				</div>
			)}

			{!isEdit &&
				(spell.masteryScore > 0 || spell.masteryAbilities.length > 0) && (
					<div class="arm-mastery-chips">
						{spell.masteryScore > 0 && (
							<span
								class="arm-pill arm-pill-subtle"
								title={`${spell.masteryXp} XP (${spell.masteryXpToNext} to next)`}
							>
								Mastery {spell.masteryScore}
							</span>
						)}
						{spell.masteryAbilities.map((ab) => (
							<span key={ab} class="arm-tag-mini">
								{ab}
							</span>
						))}
					</div>
				)}

			{isEdit ? (
				<div class="arm-spell-edit">
					{(castingTraits?.hasMagicalFocus ||
						spell.magicalFocus ||
						(castingTraits?.potentMagic.length ?? 0) > 0 ||
						Boolean(spell.potentMagic)) && (
						<div class="arm-spell-picker-modifiers arm-span-full">
							{(castingTraits?.hasMagicalFocus || spell.magicalFocus) && (
								<label class="arm-toggle-label">
									<input
										type="checkbox"
										checked={spell.magicalFocus}
										onChange={(e) =>
											onUpdate(spell.index, {
												magicalFocus: (e.target as HTMLInputElement).checked
													? true
													: undefined,
											})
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
							{((castingTraits?.potentMagic.length ?? 0) > 0 ||
								Boolean(spell.potentMagic)) && (() => {
								const list = castingTraits?.potentMagic ?? [];
								const hasMinor = list.some((p) => p.cost === 'Minor');
								const hasMajor = list.some((p) => p.cost === 'Major');
								const singleOnly =
									!(hasMinor && hasMajor) &&
									(!spell.potentMagic ||
										(spell.potentMagic === 'major' ? hasMajor : hasMinor));
								if (singleOnly) {
									const tier: PotentMagicTier = hasMajor ? 'major' : 'minor';
									const bonus = tier === 'major' ? 6 : 3;
									return (
										<label class="arm-toggle-label">
											<input
												type="checkbox"
												checked={Boolean(spell.potentMagic)}
												onChange={(e) =>
													onUpdate(spell.index, {
														potentMagic: (e.target as HTMLInputElement).checked
															? tier
															: undefined,
													})
												}
											/>
											<span>Potent magic (+{bonus})</span>
										</label>
									);
								}
								return (
									<label class="arm-inline-field">
										<span class="arm-label">Potent magic</span>
										<select
											class="arm-compact-select"
											value={spell.potentMagic ?? ''}
											onChange={(e) => {
												const val = (e.target as HTMLSelectElement).value;
												onUpdate(spell.index, {
													potentMagic:
														val === 'minor' || val === 'major'
															? val
															: undefined,
												});
											}}
										>
											<option value="">None</option>
											{(hasMinor || spell.potentMagic === 'minor') && (
												<option value="minor">Minor (+3)</option>
											)}
											{(hasMajor || spell.potentMagic === 'major') && (
												<option value="major">Major (+6)</option>
											)}
										</select>
									</label>
								);
							})()}
						</div>
					)}
					{spell.isGeneral && (
						<label class="arm-inline-field arm-span-full">
							<span class="arm-label">Spell level</span>
							<input
								type="number"
								min={1}
								class="arm-num-input"
								value={spell.level ?? ''}
								placeholder="Level"
								onInput={(e) => {
									const raw = (e.target as HTMLInputElement).value.trim();
									if (!raw) {
										onUpdate(spell.index, { level: undefined });
										return;
									}
									const parsed = Number.parseInt(raw, 10);
									if (Number.isSafeInteger(parsed) && parsed >= 1) {
										onUpdate(spell.index, { level: parsed });
									}
								}}
							/>
						</label>
					)}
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
								onUpdate(spell.index, {
									masteryXp: Math.max(
										0,
										Number((e.target as HTMLInputElement).value) || 0,
									),
								})
							}
						/>
					</label>
					<label class="arm-inline-field">
						<span class="arm-label">Mastery abilities (comma-separated)</span>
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
								onUpdate(spell.index, {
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
								onUpdate(spell.index, {
									notes: (e.target as HTMLInputElement).value || undefined,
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
}
