import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import type { CreationSummary } from '../../domain/character/creation-types';
import type {
	CharacterData,
	DerivedCharacterSummary,
	DerivedVirtueFlaw,
	VirtueFlawEntry,
} from '../../domain/character/types';
import {
	CHARACTERISTIC_TARGET_OPTIONS,
	TARGET_KIND_META,
	buildAbilityTargetGroups,
	matchTargetOptionValue,
	type TargetOption,
} from '../../domain/character/virtue-flaw-targets';
import {
	filterAllowedCostsForCharacterType,
	filterAllowedTypesForCharacterType,
} from '../../domain/character/virtue-flaw-restrictions';
import { FORMS, TECHNIQUES } from '../../domain/shared/types';
import type { AbilityAccessCategory } from '../../vault/reference-types';
import { VirtueFlawPickerModal } from '../components/VirtueFlawPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { CreationBudgetBanner } from './CreationBudgetBanner';

export interface VirtuesFlawsStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	sourcePath: string;
	onUpdate: (nextState: CharacterData) => void;
}

const TECHNIQUE_OPTIONS: readonly TargetOption[] = TECHNIQUES.map((t) => ({
	value: t,
	label: t,
}));
const FORM_OPTIONS: readonly TargetOption[] = FORMS.map((f) => ({
	value: f,
	label: f,
}));
const ART_OPTIONS: readonly TargetOption[] = [
	...TECHNIQUE_OPTIONS,
	...FORM_OPTIONS,
];

function adjustFreeIndicesOnRemove(
	indices: readonly number[],
	removedIndex: number,
): number[] {
	const next: number[] = [];
	for (const idx of indices) {
		if (idx < removedIndex) next.push(idx);
		else if (idx > removedIndex) next.push(idx - 1);
	}
	return next;
}

/**
 * Stage 2: Virtues & Flaws selection with live point balance, House/Free markers,
 * rule-limit checklist, and automatic preview of creation-time effects.
 */
export function VirtuesFlawsStage({
	state,
	derived,
	summary,
	sourcePath,
	onUpdate,
}: VirtuesFlawsStageProps): JSX.Element {
	const { app, referenceIndex } = usePluginContext();
	useEffect(() => {
		if (state.characterType === 'Grog') {
			void referenceIndex.ensureVirtueFlawDescriptionsLoaded();
		}
	}, [state.characterType, referenceIndex]);

	const creation = state.creation;
	if (!creation) {
		return <div />;
	}

	const vf = summary.virtuesFlaws;
	const freeVirtueSet = new Set(creation.freeVirtueIndices);
	const freeFlawSet = new Set(creation.freeFlawIndices);

	const abilityGroups = buildAbilityTargetGroups(
		derived.abilities,
		referenceIndex,
	);
	const allAbilityOptions: readonly TargetOption[] = [
		...abilityGroups.characterOptions,
		...abilityGroups.vaultOptions,
	];

	const updateEntry = (
		kind: 'virtues' | 'flaws',
		index: number,
		patch: Partial<VirtueFlawEntry>,
	) => {
		onUpdate({
			...state,
			[kind]: state[kind].map((entry, idx) =>
				idx === index ? { ...entry, ...patch } : entry,
			),
		});
	};

	const removeEntry = (kind: 'virtues' | 'flaws', index: number) => {
		onUpdate({
			...state,
			[kind]: state[kind].filter((_, idx) => idx !== index),
			creation: {
				...creation,
				freeVirtueIndices:
					kind === 'virtues'
						? adjustFreeIndicesOnRemove(creation.freeVirtueIndices, index)
						: creation.freeVirtueIndices,
				freeFlawIndices:
					kind === 'flaws'
						? adjustFreeIndicesOnRemove(creation.freeFlawIndices, index)
						: creation.freeFlawIndices,
			},
		});
	};

	const toggleFree = (kind: 'virtues' | 'flaws', index: number) => {
		const key =
			kind === 'virtues' ? 'freeVirtueIndices' : 'freeFlawIndices';
		const current = new Set(creation[key]);
		if (current.has(index)) {
			current.delete(index);
		} else {
			current.add(index);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				[key]: Array.from(current).sort((a, b) => a - b),
			},
		});
	};

	const openAdd = (kind: 'virtue' | 'flaw') => {
		new VirtueFlawPickerModal(
			app,
			referenceIndex,
			kind,
			(selection) => {
				const listKey = kind === 'virtue' ? 'virtues' : 'flaws';
				onUpdate({
					...state,
					[listKey]: [
						...state[listKey],
						{
							ref: selection.option.ref,
							...(selection.cost ? { cost: selection.cost } : {}),
							...(selection.type ? { type: selection.type } : {}),
							...(selection.abilityAccess
								? { abilityAccess: selection.abilityAccess }
								: {}),
						},
					],
				});
			},
			{
				characterType: state.characterType,
				restrictionMode: 'enforce',
				existingVirtues: state.virtues,
				existingFlaws: state.flaws,
			},
		).open();
	};

	const renderTargetControl = (
		kind: 'virtues' | 'flaws',
		item: DerivedVirtueFlaw,
	): JSX.Element => {
		const meta = TARGET_KIND_META[item.targetKind];
		if (item.targetKind === 'text') {
			return (
				<input
					type="text"
					class="arm-inline-input"
					aria-label={`${item.displayName} target`}
					value={item.target ?? ''}
					placeholder={meta.placeholder}
					onInput={(e) =>
						updateEntry(kind, item.index, {
							target: (e.target as HTMLInputElement).value || undefined,
						})
					}
				/>
			);
		}

		const optionsMap: Record<Exclude<typeof item.targetKind, 'text'>, readonly TargetOption[]> = {
			art: ART_OPTIONS,
			technique: TECHNIQUE_OPTIONS,
			form: FORM_OPTIONS,
			characteristic: CHARACTERISTIC_TARGET_OPTIONS,
			ability: allAbilityOptions,
		};
		const allOptions = optionsMap[item.targetKind];
		const { selectedValue, fallbackOption } = matchTargetOptionValue(
			item.target,
			item.targetKind,
			allOptions,
			referenceIndex,
		);

		return (
			<select
				class={`arm-inline-select ${item.isTargetMissing ? 'arm-select-warn' : ''}`}
				aria-label={`${item.displayName} ${meta.label.toLowerCase()}`}
				value={selectedValue}
				onChange={(e) =>
					updateEntry(kind, item.index, {
						target: (e.target as HTMLSelectElement).value || undefined,
					})
				}
			>
				<option value="">{meta.placeholder}</option>
				{item.targetKind === 'art' && (
					<>
						<optgroup label="Techniques">
							{TECHNIQUE_OPTIONS.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</optgroup>
						<optgroup label="Forms">
							{FORM_OPTIONS.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</optgroup>
					</>
				)}
				{item.targetKind === 'technique' &&
					TECHNIQUE_OPTIONS.map((opt) => (
						<option key={opt.value} value={opt.value}>
							{opt.label}
						</option>
					))}
				{item.targetKind === 'form' &&
					FORM_OPTIONS.map((opt) => (
						<option key={opt.value} value={opt.value}>
							{opt.label}
						</option>
					))}
				{item.targetKind === 'characteristic' &&
					CHARACTERISTIC_TARGET_OPTIONS.map((opt) => (
						<option key={opt.value} value={opt.value}>
							{opt.label}
						</option>
					))}
				{item.targetKind === 'ability' && (
					<>
						{abilityGroups.characterOptions.length > 0 && (
							<optgroup label="Character abilities">
								{abilityGroups.characterOptions.map((opt) => (
									<option key={opt.value} value={opt.value}>
										{opt.label}
									</option>
								))}
							</optgroup>
						)}
						{abilityGroups.vaultOptions.length > 0 && (
							<optgroup label="Vault abilities">
								{abilityGroups.vaultOptions.map((opt) => (
									<option key={opt.value} value={opt.value}>
										{opt.label}
									</option>
								))}
							</optgroup>
						)}
					</>
				)}
				{fallbackOption && (
					<optgroup label="Current value">
						<option value={fallbackOption.value}>{fallbackOption.label}</option>
					</optgroup>
				)}
			</select>
		);
	};

	const renderList = (
		kind: 'virtues' | 'flaws',
		items: DerivedVirtueFlaw[],
	) => {
		const freeSet = kind === 'virtues' ? freeVirtueSet : freeFlawSet;
		if (items.length === 0) {
			return <p class="arm-empty-hint">No {kind} added yet.</p>;
		}
		return (
			<ul class="arm-vf-list">
				{items.map((item) => {
					const isExplicitFree = freeSet.has(item.index);
					const isInherentFree =
						(item.cost ?? '').toLowerCase() === 'free' ||
						item.displayName.toLowerCase() === 'the gift' ||
						item.displayName.toLowerCase() === 'hermetic magus';
					const isFree = isExplicitFree || isInherentFree;

					const allowedCostOptions = filterAllowedCostsForCharacterType(
						item.availableCosts,
						item.cost,
						state.characterType,
					);
					const allowedTypeOptions = filterAllowedTypesForCharacterType(
						item.availableTypes,
						state[kind][item.index]?.type,
						kind === 'virtues' ? 'virtue' : 'flaw',
						state.characterType,
					);

					return (
						<li
							key={`${kind}-${item.index}`}
							class={`arm-vf-item ${
								item.prerequisiteWarning ||
								item.selectionWarnings.length > 0 ||
								item.restrictionWarnings.length > 0
									? 'is-warning'
									: ''
							}`}
						>
							<div class="arm-vf-main">
								<VaultLink
									linkRef={item.ref}
									sourcePath={sourcePath}
									displayLabel={item.displayName}
								/>
								{isFree ? (
									<span class="arm-pill arm-pill-free">Free</span>
								) : (
									item.cost && (
										<span
											class={`arm-pill arm-pill-${item.cost.toLowerCase()}`}
										>
											{item.cost} ({item.points})
										</span>
									)
								)}
								{item.types.map((t) => (
									<span key={t} class="arm-pill arm-pill-subtle">
										{t}
									</span>
								))}
								{item.isCostMissing && (
									<span class="arm-pill arm-pill-warn">Choose cost</span>
								)}
								{item.isTypeMissing && (
									<span class="arm-pill arm-pill-warn">Choose type</span>
								)}
								{item.isAbilityAccessMissing && (
									<span class="arm-pill arm-pill-warn">
										Choose ability access
									</span>
								)}
								{item.isTargetMissing && (
									<span class="arm-pill arm-pill-warn">
										{TARGET_KIND_META[item.targetKind].missingLabel}
									</span>
								)}
								{item.prerequisiteWarning && (
									<span
										class="arm-pill arm-pill-warn"
										title={item.prerequisiteWarning}
									>
										{item.prerequisiteWarning}
									</span>
								)}
								{item.selectionWarnings.map((warning, wIdx) => (
									<span
										key={`sw-${wIdx}`}
										class="arm-pill arm-pill-warn"
										title={warning}
									>
										{warning}
									</span>
								))}
								{item.restrictionWarnings.map((warning, wIdx) => (
									<span
										key={`rw-${wIdx}`}
										class="arm-pill arm-pill-warn"
										title={warning}
									>
										{warning}
									</span>
								))}
								{!isInherentFree && (
									<button
										type="button"
										class={`arm-mini-toggle ${isExplicitFree ? 'is-active' : ''}`}
										title="Mark as a free House or campaign trait (0 pts toward budget)"
										onClick={() => toggleFree(kind, item.index)}
									>
										{isExplicitFree ? 'Free ✓' : 'Mark free'}
									</button>
								)}
								<button
									type="button"
									class="arm-icon-btn arm-remove-btn"
									aria-label={`Remove ${item.displayName}`}
									onClick={() => removeEntry(kind, item.index)}
								>
									×
								</button>
							</div>
							<div class="arm-vf-edit-row">
								{item.requiresCostChoice && (
									<select
										class={`arm-inline-select ${item.isCostMissing ? 'arm-select-warn' : ''}`}
										aria-label={`${item.displayName} cost`}
										value={item.cost ?? ''}
										onChange={(e) =>
											updateEntry(kind, item.index, {
												cost: (e.target as HTMLSelectElement).value || undefined,
											})
										}
									>
										<option value="">Choose cost...</option>
										{allowedCostOptions.map((c) => (
											<option key={c} value={c}>
												{c}
											</option>
										))}
									</select>
								)}
								{item.requiresTypeChoice && (
									<select
										class={`arm-inline-select ${item.isTypeMissing ? 'arm-select-warn' : ''}`}
										aria-label={`${item.displayName} type`}
										value={state[kind][item.index]?.type ?? ''}
										onChange={(e) =>
											updateEntry(kind, item.index, {
												type: (e.target as HTMLSelectElement).value || undefined,
											})
										}
									>
										<option value="">Choose type...</option>
										{allowedTypeOptions.map((t) => (
											<option key={t} value={t}>
												{t}
											</option>
										))}
									</select>
								)}
								{item.requiresAbilityAccessChoice && (
									<select
										class={`arm-inline-select ${item.isAbilityAccessMissing ? 'arm-select-warn' : ''}`}
										aria-label={`${item.displayName} ability access`}
										value={item.chosenAbilityAccess ?? ''}
										onChange={(e) =>
											updateEntry(kind, item.index, {
												abilityAccess:
													((e.target as HTMLSelectElement)
														.value as AbilityAccessCategory) || undefined,
											})
										}
									>
										<option value="">Choose ability access...</option>
										{item.availableAbilityAccessChoices.map((cat) => (
											<option key={cat} value={cat}>
												{cat}
											</option>
										))}
									</select>
								)}
								{renderTargetControl(kind, item)}
								<input
									type="text"
									class="arm-inline-input"
									aria-label={`${item.displayName} notes`}
									value={item.notes ?? ''}
									placeholder="Notes"
									onInput={(e) =>
										updateEntry(kind, item.index, {
											notes: (e.target as HTMLInputElement).value || undefined,
										})
									}
								/>
							</div>
						</li>
					);
				})}
			</ul>
		);
	};

	const balanceTone =
		vf.balance < 0 ? 'warn' : vf.balance === 0 ? 'ok' : 'accent';

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title="Stage 2: Virtues & flaws"
				subtitle={
					state.characterType === 'Grog'
						? `Grogs may take up to ${vf.limit} points of Minor Flaws and a matching number of Minor Virtues (plus a Free Social Status). Major Virtues/Flaws, The Gift, Hermetic traits, and Story Flaws are not allowed.`
						: `Balance up to ${vf.limit} points of Virtues with an equal number of Flaws. Creation-modifying Virtues & Flaws automatically adjust budgets in later stages.`
				}
				metrics={[
					{
						label: 'Virtues',
						value: `${vf.paidVirtuePoints} / ${vf.limit}`,
						tone: vf.paidVirtuePoints > vf.limit ? 'warn' : 'default',
					},
					{
						label: 'Flaws',
						value: `${vf.paidFlawPoints} / ${vf.limit}`,
						tone: vf.paidFlawPoints > vf.limit ? 'warn' : 'default',
					},
					{
						label: 'Virtue pts left',
						value:
							vf.balance >= 0
								? `${vf.balance} to spend`
								: `${Math.abs(vf.balance)} over flaws`,
						tone: balanceTone,
					},
					{
						label: 'Minor flaws',
						value: `${vf.minorFlawCount} / ${vf.maxMinorFlaws}`,
						tone: vf.minorFlawCount > vf.maxMinorFlaws ? 'warn' : 'default',
					},
				]}
				issues={summary.issuesByStage['virtues-flaws']}
			/>

			{summary.virtueEffects.callouts.length > 0 && (
				<section class="arm-card arm-effects-card">
					<h3 class="arm-subsection-title">Active creation modifiers</h3>
					<div class="arm-effects-chips">
						{summary.virtueEffects.callouts.map((c, idx) => (
							<span key={`${c.sourceName}-${idx}`} class="arm-effect-chip">
								<strong>{c.sourceName}:</strong> {c.summary}
							</span>
						))}
					</div>
				</section>
			)}

			<div class="arm-two-col">
				<section class="arm-card">
					<div class="arm-section-header">
						<h3 class="arm-section-title">
							Virtues ({vf.paidVirtuePoints} pts)
						</h3>
						<button
							type="button"
							class="arm-small-btn"
							onClick={() => openAdd('virtue')}
						>
							+ Add virtue
						</button>
					</div>
					{renderList('virtues', derived.virtues)}
				</section>

				<section class="arm-card">
					<div class="arm-section-header">
						<h3 class="arm-section-title">Flaws ({vf.paidFlawPoints} pts)</h3>
						<button
							type="button"
							class="arm-small-btn"
							onClick={() => openAdd('flaw')}
						>
							+ Add flaw
						</button>
					</div>
					{renderList('flaws', derived.flaws)}
				</section>
			</div>
		</div>
	);
}
