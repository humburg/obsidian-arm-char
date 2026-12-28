import type { JSX } from 'preact';
import {
	additionalRawXpForNextScore,
	maxCreationAbilityScore,
} from '../../domain/character/creation-rules';
import type {
	CharacterData,
	DerivedAbility,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { formatWikilink, wikilinkDisplayLabel } from '../../vault/wikilink';
import { ReferencePickerModal } from '../components/ReferencePickerModal';
import { VaultLink } from '../components/VaultLink';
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
	showExistingChips?: boolean;
	addButtonLabel?: string;
	onChangeAllocation: (ref: string, nextXp: number) => void;
	onUpdateSpecialty: (ref: string, specialty: string | undefined) => void;
}

/**
 * Reusable stage-scoped Ability XP allocator table with live prior-XP awareness,
 * Affinity-aware "Next score" quick buttons, speciality suggestions, and age-cap badges.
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
	showExistingChips = false,
	addButtonLabel = '+ Add ability',
	onChangeAllocation,
	onUpdateSpecialty,
}: AbilityAllocatorTableProps): JSX.Element {
	const { app, referenceIndex } = usePluginContext();

	const normalizeKey = (ref: string): string => {
		const resolved = referenceIndex.getAbility(ref);
		if (resolved) {
			return resolved.path.toLowerCase();
		}
		return wikilinkDisplayLabel(ref).trim().toLowerCase();
	};

	const derivedByKey = new Map<string, DerivedAbility>();
	for (const ab of derived.abilities) {
		derivedByKey.set(normalizeKey(ab.ref), ab);
	}

	const allocatedEntries = Object.entries(allocations).filter(
		([, xp]) => typeof xp === 'number' && xp > 0,
	);
	const allocatedKeys = new Set(
		allocatedEntries.map(([ref]) => normalizeKey(ref)),
	);

	const resolveQuickRef = (name: string): string => {
		const found = referenceIndex.getAbility(name);
		return found ? formatWikilink(found.basename, found.name) : formatWikilink(name);
	};

	const openAddAbility = () => {
		new ReferencePickerModal(app, referenceIndex, 'ability', (item) => {
			const existingEntry = allocatedEntries.find(
				([ref]) => normalizeKey(ref) === normalizeKey(item.ref),
			);
			if (existingEntry) {
				onChangeAllocation(existingEntry[0], existingEntry[1] + 5);
			} else {
				const derivedAb = derivedByKey.get(normalizeKey(item.ref));
				const step = derivedAb
					? additionalRawXpForNextScore(derivedAb.xp, 5, derivedAb.hasAffinity)
					: 5;
				const grant = remainingXp > 0 ? Math.min(step, remainingXp) : 5;
				onChangeAllocation(item.ref, Math.max(1, grant));
			}
		}).open();
	};

	const existingUnallocated = showExistingChips
		? derived.abilities.filter((ab) => !allocatedKeys.has(normalizeKey(ab.ref)))
		: [];

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<div>
					<h3 class="arm-section-title">{title}</h3>
					{subtitle && <p class="arm-tiny arm-muted arm-creation-sub">{subtitle}</p>}
				</div>
				<button type="button" class="arm-small-btn" onClick={openAddAbility}>
					{addButtonLabel}
				</button>
			</div>

			{quickAddNames.length > 0 && (
				<div class="arm-field">
					<span class="arm-label">Quick add</span>
					<div class="arm-quick-chips">
						{quickAddNames.map((name) => {
							const ref = resolveQuickRef(name);
							const alreadyAdded = allocatedKeys.has(normalizeKey(ref));
							return (
								<button
									key={name}
									type="button"
									class={`arm-quick-chip ${alreadyAdded ? 'is-active' : ''}`}
									onClick={() => {
										const existing = allocatedEntries.find(
											([r]) => normalizeKey(r) === normalizeKey(ref),
										);
										if (existing) {
											onChangeAllocation(existing[0], existing[1] + 5);
										} else {
											onChangeAllocation(ref, 5);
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

			{existingUnallocated.length > 0 && (
				<div class="arm-field">
					<span class="arm-label">Improve existing abilities</span>
					<div class="arm-quick-chips">
						{existingUnallocated.map((ab) => {
							const nextCost = additionalRawXpForNextScore(
								ab.xp,
								5,
								ab.hasAffinity,
							);
							return (
								<button
									key={`existing-${ab.index}`}
									type="button"
									class="arm-quick-chip"
									title={`Current score ${ab.baseScore} (${ab.xp} XP). Click to invest ${nextCost} XP toward score ${ab.baseScore + 1}.`}
									onClick={() => onChangeAllocation(ab.ref, nextCost)}
								>
									+ {ab.displayName} ({ab.baseScore})
								</button>
							);
						})}
					</div>
				</div>
			)}

			{allocatedEntries.length === 0 ? (
				<p class="arm-empty-hint">
					No XP spent in this pool yet. Use the quick-add chips or{' '}
					<strong>{addButtonLabel}</strong> to allocate XP.
				</p>
			) : (
				<div class="arm-table-wrap">
					<table class="arm-table arm-abilities-table">
						<thead>
							<tr>
								<th>Ability</th>
								<th>Speciality</th>
								<th class="arm-num-col" title="XP from other stages or free grants">
									Other XP
								</th>
								<th class="arm-num-col">Stage XP</th>
								<th class="arm-num-col">Score</th>
								<th class="arm-action-col" />
							</tr>
						</thead>
						<tbody>
							{allocatedEntries.map(([ref, stageXp], idx) => {
								const key = normalizeKey(ref);
								const ab = derivedByKey.get(key);
								const displayName = ab?.displayName ?? wikilinkDisplayLabel(ref);
								const totalXp = ab?.xp ?? stageXp;
								const otherXp = Math.max(0, totalXp - stageXp);
								const hasAffinity = ab?.hasAffinity ?? false;
								const baseScore = ab?.baseScore ?? 0;
								const puissantBonus = ab?.puissantBonus ?? 0;
								const nextStepXp = additionalRawXpForNextScore(
									totalXp,
									5,
									hasAffinity,
								);
								const cap = maxCreationAbilityScore(age, hasAffinity);
								const overCap = baseScore > cap;
								const listId = `arm-create-spec-${idx}-${key.replace(/[^a-z0-9]/gi, '')}`;

								return (
									<tr key={ref}>
										<td>
											<div class="arm-ability-cell">
												<VaultLink
													linkRef={ref}
													sourcePath={sourcePath}
													displayLabel={displayName}
												/>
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
														ref,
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
													class="arm-icon-btn"
													aria-label={`Remove 5 XP from ${displayName}`}
													onClick={() =>
														onChangeAllocation(ref, Math.max(0, stageXp - 5))
													}
												>
													−5
												</button>
												<input
													type="number"
													min={0}
													class="arm-num-input"
													aria-label={`${displayName} stage XP`}
													value={stageXp}
													onInput={(e) =>
														onChangeAllocation(
															ref,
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
													onClick={() => onChangeAllocation(ref, stageXp + 5)}
												>
													+5
												</button>
												<button
													type="button"
													class="arm-next-score-btn"
													title={`Spend ${nextStepXp} XP to reach base score ${baseScore + 1}`}
													onClick={() =>
														onChangeAllocation(ref, stageXp + nextStepXp)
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
											<button
												type="button"
												class="arm-icon-btn arm-remove-btn"
												aria-label={`Remove ${displayName} from this stage`}
												onClick={() => onChangeAllocation(ref, 0)}
											>
												×
											</button>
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
