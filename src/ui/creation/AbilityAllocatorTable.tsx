import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import {
	findGroupAbilityNoteByBaseName,
	getAbilityInstanceKey,
	parseAbilityGroupTemplate,
	resolveAbilityGroupTemplate,
	resolveKnownGroupedAbilityRef,
} from '../../domain/character/ability-groups';
import {
	additionalRawXpForNextScore,
	maxCreationAbilityScore,
	rawXpReductionForPrevScore,
} from '../../domain/character/creation-rules';
import type {
	CharacterData,
	DerivedAbility,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import type { AbilityRef } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';
import { AbilityNameCell } from '../components/AbilityNameCell';
import { AbilityPickerModal } from '../components/AbilityPickerModal';
import { usePluginContext } from '../context/plugin-context';

export interface AbilityAllocatorTableProps {
	title: string;
	subtitle?: string;
	allocations: Record<string, number>;
	remainingXp: number;
	state: CharacterData;
	derived: DerivedCharacterSummary;
	sourcePath: string;
	age: number;
	quickAddNames?: readonly string[];
	/** Abilities from chronologically earlier stages shown directly in this stage's table. */
	priorAbilities?: readonly DerivedAbility[];
	/** Optional stage filter restricting which vault Abilities appear in the Add ability modal. */
	abilityFilter?: (ability: AbilityRef) => boolean;
	addButtonLabel?: string;
	onChangeAllocation: (ref: string, nextXp: number) => void;
	onUpdateSpecialty: (ref: string, specialty: string | undefined) => void;
	/**
	 * Updates the variable part (`detail`) of a group ability row.
	 * Returns `true` when applied, or `false` when another distinct instance already uses that name.
	 */
	onUpdateDetail?: (oldRef: string, nextDetail: string) => boolean;
}

interface AllocatorRow {
	key: string;
	ref: string;
	stageXp: number;
	isFromPriorStage: boolean;
}

/**
 * Reusable stage-scoped Ability XP allocator table displaying all eligible abilities
 * from previous stages alongside any new abilities selected in the current stage,
 * with Affinity-aware "Next score" buttons, speciality suggestions, and age-cap badges.
 */
export function AbilityAllocatorTable({
	title,
	subtitle,
	allocations,
	remainingXp,
	derived,
	sourcePath,
	age,
	quickAddNames = [],
	priorAbilities = [],
	abilityFilter,
	addButtonLabel = '+ Add ability',
	onChangeAllocation,
	onUpdateSpecialty,
	onUpdateDetail,
}: AbilityAllocatorTableProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const [draftDetails, setDraftDetails] = useState<Record<string, string>>({});

	const normalizeKey = (ref: string, explicitDetail?: string): string =>
		getAbilityInstanceKey(ref, referenceIndex, explicitDetail);

	const derivedByKey = new Map<string, DerivedAbility>();
	for (const ab of derived.abilities) {
		derivedByKey.set(normalizeKey(ab.ref, ab.detail), ab);
	}

	const allocatedEntries = Object.entries(allocations).filter(
		([, xp]) => typeof xp === 'number' && xp > 0,
	);
	const allocatedByKey = new Map<string, { ref: string; xp: number }>();
	const allocatedBasePaths = new Set<string>();
	for (const [ref, xp] of allocatedEntries) {
		const key = normalizeKey(ref);
		const prev = allocatedByKey.get(key);
		if (prev) {
			prev.xp += xp;
		} else {
			allocatedByKey.set(key, { ref, xp });
		}
		const resolved = referenceIndex.getAbility(ref);
		if (resolved) {
			allocatedBasePaths.add(resolved.path.toLowerCase());
		}
	}

	const rows: AllocatorRow[] = [];
	const seenRowKeys = new Set<string>();

	for (const ab of priorAbilities) {
		const key = normalizeKey(ab.ref, ab.detail);
		if (seenRowKeys.has(key)) continue;
		seenRowKeys.add(key);
		const alloc = allocatedByKey.get(key);
		rows.push({
			key,
			ref: alloc?.ref ?? ab.ref,
			stageXp: alloc?.xp ?? 0,
			isFromPriorStage: true,
		});
	}

	for (const [ref, xp] of allocatedEntries) {
		const key = normalizeKey(ref);
		if (seenRowKeys.has(key)) continue;
		seenRowKeys.add(key);
		rows.push({
			key,
			ref,
			stageXp: xp,
			isFromPriorStage: false,
		});
	}

	const openAddAbility = (initialPendingItem?: AbilityRef) => {
		new AbilityPickerModal(
			app,
			referenceIndex,
			(item) => {
				const key = normalizeKey(item.ref, item.detail);
				const existingAlloc = allocatedByKey.get(key);
				if (existingAlloc) {
					onChangeAllocation(existingAlloc.ref, existingAlloc.xp + 5);
				} else {
					const derivedAb = derivedByKey.get(key);
					const step = derivedAb
						? additionalRawXpForNextScore(derivedAb.xp, 5, derivedAb.hasAffinity)
						: 5;
					const grant = remainingXp > 0 ? Math.min(step, remainingXp) : 5;
					onChangeAllocation(item.ref, Math.max(1, grant));
				}
			},
			{
				sourcePath,
				lordsOfMenCrossbows: settings.optionalRules.lordsOfMen.crossbows,
				...(abilityFilter ? { abilityFilter } : {}),
				...(initialPendingItem ? { initialPendingItem } : {}),
			},
		).open();
	};

	const handleDetailChange = (row: AllocatorRow, nextDetail: string) => {
		if (!onUpdateDetail) {
			return;
		}
		const applied = onUpdateDetail(row.ref, nextDetail);
		if (applied) {
			if (Object.prototype.hasOwnProperty.call(draftDetails, row.key)) {
				setDraftDetails((prev) => {
					const next = { ...prev };
					delete next[row.key];
					return next;
				});
			}
		} else {
			setDraftDetails((prev) => ({ ...prev, [row.key]: nextDetail }));
		}
	};

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<div>
					<h3 class="arm-section-title">{title}</h3>
					{subtitle && <p class="arm-tiny arm-muted arm-creation-sub">{subtitle}</p>}
				</div>
				<button
					type="button"
					class="arm-small-btn"
					onClick={() => openAddAbility()}
				>
					{addButtonLabel}
				</button>
			</div>

			{quickAddNames.length > 0 && (
				<div class="arm-field">
					<span class="arm-label">Quick add</span>
					<div class="arm-quick-chips">
						{quickAddNames.map((name) => {
							const resolvedQuick = resolveKnownGroupedAbilityRef(
								name,
								referenceIndex,
							);
							const groupNote = !resolvedQuick.detail
								? (referenceIndex.getAbility(resolvedQuick.ref) ??
									findGroupAbilityNoteByBaseName(name, referenceIndex))
								: undefined;
							const isGenericGroup = Boolean(
								groupNote && parseAbilityGroupTemplate(groupNote.name),
							);
							const key = normalizeKey(resolvedQuick.ref, resolvedQuick.detail);
							const alreadyAdded =
								isGenericGroup && groupNote
									? allocatedBasePaths.has(groupNote.path.toLowerCase())
									: allocatedByKey.has(key);
							return (
								<button
									key={name}
									type="button"
									class={`arm-quick-chip ${alreadyAdded ? 'is-active' : ''}`}
									onClick={() => {
										if (isGenericGroup && groupNote) {
											openAddAbility(groupNote);
											return;
										}
										const existing = allocatedByKey.get(key);
										if (existing) {
											onChangeAllocation(existing.ref, existing.xp + 5);
										} else {
											onChangeAllocation(resolvedQuick.ref, 5);
										}
									}}
								>
									+ {name}
								</button>
							);
						})}
					</div>
				</div>
			)}

			{rows.length === 0 ? (
				<p class="arm-empty-hint">
					No abilities in this stage yet. Use{' '}
					{quickAddNames.length > 0 ? 'the quick-add chips or ' : ''}
					<strong>{addButtonLabel}</strong> to add an ability.
				</p>
			) : (
				<div class="arm-table-wrap">
					<table class="arm-table arm-abilities-table">
						<thead>
							<tr>
								<th>Ability</th>
								<th>Speciality</th>
								<th
									class="arm-num-col"
									title="XP from other stages or free grants"
								>
									Other XP
								</th>
								<th class="arm-num-col">Stage XP</th>
								<th class="arm-num-col">Score</th>
								<th class="arm-action-col" />
							</tr>
						</thead>
						<tbody>
							{rows.map((row, idx) => {
								const ab = derivedByKey.get(row.key);
								const refNote = referenceIndex.getAbility(row.ref);
								const groupTemplate =
									ab?.groupTemplate ??
									resolveAbilityGroupTemplate(row.ref, refNote);
								const displayName =
									ab?.displayName ?? wikilinkDisplayLabel(row.ref);
								const baseName =
									ab?.baseName ??
									refNote?.name ??
									groupTemplate?.templateName ??
									displayName;
								const hasDraftCollision = Object.prototype.hasOwnProperty.call(
									draftDetails,
									row.key,
								);
								const currentDetail = hasDraftCollision
									? draftDetails[row.key]
									: ab?.detail;
								const totalXp = ab?.xp ?? row.stageXp;
								const otherXp = Math.max(0, totalXp - row.stageXp);
								const hasAffinity = ab?.hasAffinity ?? false;
								const baseScore = ab?.baseScore ?? 0;
								const puissantBonus = ab?.puissantBonus ?? 0;
								const nextStepXp = additionalRawXpForNextScore(
									totalXp,
									5,
									hasAffinity,
								);
								const prevStepXp = rawXpReductionForPrevScore(
									totalXp,
									row.stageXp,
									5,
									hasAffinity,
								);
								const cap = maxCreationAbilityScore(age, hasAffinity);
								const overCap = baseScore > cap;
								const listId = `arm-create-spec-${idx}-${row.key.replace(/[^a-z0-9]/gi, '')}`;

								return (
									<tr key={`row-${idx}`}>
										<td>
											<div class="arm-ability-cell">
												<AbilityNameCell
													linkRef={row.ref}
													displayName={displayName}
													baseName={baseName}
													groupTemplate={groupTemplate}
													detail={currentDetail}
													isEdit={Boolean(onUpdateDetail)}
													sourcePath={sourcePath}
													onDetailChange={
														onUpdateDetail
															? (nextDetail) =>
																	handleDetailChange(row, nextDetail)
															: undefined
													}
												/>
												{hasDraftCollision && (
													<span
														class="arm-tag-mini arm-tag-warn"
														title="Another ability already uses this name"
													>
														Duplicate
													</span>
												)}
												{ab?.abilityType && ab.abilityType !== 'General' && (
													<span class="arm-pill arm-pill-subtle">
														{ab.abilityType}
													</span>
												)}
												{hasAffinity && (
													<span
														class="arm-tag-mini"
														title="Affinity (1.5x XP, +2 creation cap)"
													>
														Aff
													</span>
												)}
												{puissantBonus > 0 && (
													<span
														class="arm-tag-mini"
														title={`Puissant (+${puissantBonus})`}
													>
														+{puissantBonus}
													</span>
												)}
											</div>
										</td>
										<td>
											<input
												type="text"
												class="arm-table-input"
												list={
													ab && ab.suggestedSpecialties.length > 0
														? listId
														: undefined
												}
												aria-label={`${displayName} speciality`}
												value={ab?.specialty ?? ''}
												placeholder="Speciality"
												onInput={(e) =>
													onUpdateSpecialty(
														row.ref,
														(e.target as HTMLInputElement).value || undefined,
													)
												}
											/>
											{ab && ab.suggestedSpecialties.length > 0 && (
												<datalist id={listId}>
													{ab.suggestedSpecialties.map((s) => (
														<option key={s} value={s} />
													))}
												</datalist>
											)}
										</td>
										<td class="arm-num-col arm-muted arm-tabular">
											{otherXp > 0 ? otherXp : '—'}
										</td>
										<td class="arm-num-col">
											<div class="arm-xp-stepper">
												<button
													type="button"
													class="arm-next-score-btn"
													disabled={prevStepXp <= 0}
													title={
														prevStepXp > 0
															? `Reduce by ${prevStepXp} XP to reach base score ${Math.max(0, baseScore - 1)}`
															: 'No stage XP to reduce'
													}
													aria-label={`Reduce ${displayName} to previous score`}
													onClick={() =>
														onChangeAllocation(
															row.ref,
															Math.max(0, row.stageXp - prevStepXp),
														)
													}
												>
													{prevStepXp > 0 ? `Prev (−${prevStepXp})` : 'Prev'}
												</button>
												<button
													type="button"
													class="arm-icon-btn"
													disabled={row.stageXp <= 0}
													aria-label={`Remove 5 XP from ${displayName}`}
													onClick={() =>
														onChangeAllocation(
															row.ref,
															Math.max(0, row.stageXp - 5),
														)
													}
												>
													−5
												</button>
												<input
													type="number"
													min={0}
													class="arm-num-input"
													aria-label={`${displayName} stage XP`}
													value={row.stageXp}
													onInput={(e) =>
														onChangeAllocation(
															row.ref,
															Math.max(
																0,
																Math.trunc(
																	Number((e.target as HTMLInputElement).value) ||
																		0,
																),
															),
														)
													}
												/>
												<button
													type="button"
													class="arm-icon-btn"
													aria-label={`Add 5 XP to ${displayName}`}
													onClick={() =>
														onChangeAllocation(row.ref, row.stageXp + 5)
													}
												>
													+5
												</button>
												<button
													type="button"
													class="arm-next-score-btn"
													title={`Spend ${nextStepXp} XP to reach base score ${baseScore + 1}`}
													onClick={() =>
														onChangeAllocation(row.ref, row.stageXp + nextStepXp)
													}
												>
													Next (+{nextStepXp})
												</button>
											</div>
										</td>
										<td class="arm-num-col">
											<span
												class="arm-score-cell arm-tabular"
												title={
													overCap
														? `Exceeds creation cap of ${cap} for age ${age}`
														: `Total ${totalXp} XP`
												}
											>
												{baseScore}
												{puissantBonus > 0 && (
													<span class="arm-bonus-inline">+{puissantBonus}</span>
												)}
											</span>
											{overCap && (
												<span class="arm-tag-mini arm-tag-warn">Cap {cap}</span>
											)}
										</td>
										<td class="arm-action-col">
											{row.stageXp > 0 && (
												<button
													type="button"
													class="arm-icon-btn arm-remove-btn"
													title={
														row.isFromPriorStage
															? `Reset stage XP for ${displayName} to 0`
															: `Remove ${displayName} from this stage`
													}
													aria-label={
														row.isFromPriorStage
															? `Reset stage XP for ${displayName}`
															: `Remove ${displayName} from this stage`
													}
													onClick={() => onChangeAllocation(row.ref, 0)}
												>
													×
												</button>
											)}
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
