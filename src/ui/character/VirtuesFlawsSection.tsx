import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { appendGrantedAbilities } from '../../domain/character/ability-access';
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
import { FORMS, TECHNIQUES } from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import type { AbilityAccessCategory } from '../../vault/reference-types';
import { VirtueFlawPickerModal } from '../components/VirtueFlawPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';

export interface VirtuesFlawsSectionProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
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

/**
 * Interactive Virtues & Flaws card with context-aware dropdowns for Art, Technique, Form,
 * Ability, and Characteristic choices, unselected-target warnings, and clickable Ability links.
 */
export function VirtuesFlawsSection({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
}: VirtuesFlawsSectionProps): JSX.Element {
	const { app, referenceIndex } = usePluginContext();
	useEffect(() => {
		if (state.characterType === 'Grog') {
			void referenceIndex.ensureVirtueFlawDescriptionsLoaded();
		}
	}, [state.characterType, referenceIndex]);

	const isEdit = mode === 'edit';

	const abilityGroups = buildAbilityTargetGroups(
		derived.abilities,
		referenceIndex,
	);
	const allAbilityOptions: readonly TargetOption[] = [
		...abilityGroups.characterOptions,
		...abilityGroups.vaultOptions,
	];

	const updateVirtueFlaw = (
		kind: 'virtues' | 'flaws',
		index: number,
		patch: Partial<VirtueFlawEntry>,
	) => {
		const next = state[kind].map((entry, idx) =>
			idx === index ? { ...entry, ...patch } : entry,
		);
		onChange({ ...state, [kind]: next });
	};

	const removeVirtueFlaw = (kind: 'virtues' | 'flaws', index: number) => {
		onChange({
			...state,
			[kind]: state[kind].filter((_, idx) => idx !== index),
		});
	};

	const openAddVirtueFlaw = (kind: 'virtue' | 'flaw') => {
		new VirtueFlawPickerModal(
			app,
			referenceIndex,
			kind,
			(selection) => {
				const listKey = kind === 'virtue' ? 'virtues' : 'flaws';
				const nextAbilities = appendGrantedAbilities(
					state.abilities,
					selection.option.item,
					referenceIndex,
				);
				onChange({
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
					abilities: nextAbilities,
				});
			},
			{
				characterType: state.characterType,
				restrictionMode: 'warn',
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
						updateVirtueFlaw(kind, item.index, {
							target: (e.target as HTMLInputElement).value || undefined,
						})
					}
				/>
			);
		}

		let allOptions: readonly TargetOption[];
		switch (item.targetKind) {
			case 'art':
				allOptions = ART_OPTIONS;
				break;
			case 'technique':
				allOptions = TECHNIQUE_OPTIONS;
				break;
			case 'form':
				allOptions = FORM_OPTIONS;
				break;
			case 'characteristic':
				allOptions = CHARACTERISTIC_TARGET_OPTIONS;
				break;
			case 'ability':
				allOptions = allAbilityOptions;
				break;
		}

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
					updateVirtueFlaw(kind, item.index, {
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

	const renderVirtueFlawList = (
		kind: 'virtues' | 'flaws',
		items: DerivedVirtueFlaw[],
	) => {
		if (items.length === 0) {
			return (
				<p class="arm-empty-hint">
					No {kind} added yet{isEdit ? '.' : '—switch to edit mode to add.'}
				</p>
			);
		}

		return (
			<ul class="arm-vf-list">
				{items.map((item) => (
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
							{item.cost && (
								<span class={`arm-pill arm-pill-${item.cost.toLowerCase()}`}>
									{item.cost}
								</span>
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
							{!isEdit && item.chosenAbilityAccess && (
								<span class="arm-pill arm-pill-subtle">
									Access: {item.chosenAbilityAccess}
								</span>
							)}
							{item.isTargetMissing && (
								<span class="arm-pill arm-pill-warn">
									{TARGET_KIND_META[item.targetKind].missingLabel}
								</span>
							)}
							{!isEdit && item.targetDisplayLabel && (
								<span class="arm-vf-target">
									(
									{item.targetLinkRef ? (
										<VaultLink
											linkRef={item.targetLinkRef}
											sourcePath={sourcePath}
											displayLabel={item.targetDisplayLabel}
										/>
									) : (
										item.targetDisplayLabel
									)}
									)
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
							{isEdit && (
								<button
									type="button"
									class="arm-icon-btn arm-remove-btn"
									aria-label={`Remove ${item.displayName}`}
									onClick={() => removeVirtueFlaw(kind, item.index)}
								>
									×
								</button>
							)}
						</div>
						{isEdit ? (
							<div class="arm-vf-edit-row">
								{item.requiresCostChoice && (
									<select
										class={`arm-inline-select ${item.isCostMissing ? 'arm-select-warn' : ''}`}
										aria-label={`${item.displayName} cost`}
										value={item.cost ?? ''}
										onChange={(e) =>
											updateVirtueFlaw(kind, item.index, {
												cost: (e.target as HTMLSelectElement).value || undefined,
											})
										}
									>
										<option value="">Choose cost...</option>
										{item.availableCosts.map((c) => (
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
											updateVirtueFlaw(kind, item.index, {
												type: (e.target as HTMLSelectElement).value || undefined,
											})
										}
									>
										<option value="">Choose type...</option>
										{item.availableTypes.map((t) => (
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
											updateVirtueFlaw(kind, item.index, {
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
										updateVirtueFlaw(kind, item.index, {
											notes: (e.target as HTMLInputElement).value || undefined,
										})
									}
								/>
							</div>
						) : (
							item.notes && <p class="arm-item-note">{item.notes}</p>
						)}
					</li>
				))}
			</ul>
		);
	};

	const isGrog = state.characterType === 'Grog';
	const grogVfLimit =
		state.creation?.budgetOverrides?.virtueFlawLimit !== undefined
			? Math.max(0, Math.trunc(state.creation.budgetOverrides.virtueFlawLimit))
			: 3;
	const grogBudgetWarnings: string[] = [];
	if (isGrog) {
		if (derived.flawPoints > grogVfLimit) {
			grogBudgetWarnings.push(
				`Flaw points (${derived.flawPoints}) exceed Grog limit of ${grogVfLimit}`,
			);
		}
		if (derived.virtuePoints > grogVfLimit) {
			grogBudgetWarnings.push(
				`Virtue points (${derived.virtuePoints}) exceed Grog limit of ${grogVfLimit}`,
			);
		}
		if (derived.virtuePoints > derived.flawPoints) {
			grogBudgetWarnings.push(
				`Virtues (${derived.virtuePoints}) exceed Flaws (${derived.flawPoints})`,
			);
		}
	}

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<h2 class="arm-section-title">Virtues &amp; flaws</h2>
				<span class="arm-section-meta">
					{isGrog
						? `Virtues ${derived.virtuePoints}/${grogVfLimit} · Flaws ${derived.flawPoints}/${grogVfLimit}`
						: `Virtues ${derived.virtuePoints} · Flaws ${derived.flawPoints}`}
				</span>
			</div>
			{grogBudgetWarnings.length > 0 && (
				<div class="arm-spell-picker-item-title-wrap">
					{grogBudgetWarnings.map((warning, idx) => (
						<span key={`gbw-${idx}`} class="arm-pill arm-pill-warn">
							{warning}
						</span>
					))}
				</div>
			)}

			<div class="arm-subsection">
				<div class="arm-subsection-header">
					<h3 class="arm-subsection-title">Virtues</h3>
					{isEdit && (
						<button
							type="button"
							class="arm-small-btn"
							onClick={() => openAddVirtueFlaw('virtue')}
						>
							+ Add virtue
						</button>
					)}
				</div>
				{renderVirtueFlawList('virtues', derived.virtues)}
			</div>

			<div class="arm-subsection">
				<div class="arm-subsection-header">
					<h3 class="arm-subsection-title">Flaws</h3>
					{isEdit && (
						<button
							type="button"
							class="arm-small-btn"
							onClick={() => openAddVirtueFlaw('flaw')}
						>
							+ Add flaw
						</button>
					)}
				</div>
				{renderVirtueFlawList('flaws', derived.flaws)}
			</div>
		</section>
	);
}
