import type { JSX } from 'preact';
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
import { ReferencePickerModal } from '../components/ReferencePickerModal';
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
		new ReferencePickerModal(app, referenceIndex, kind, (item) => {
			const listKey = kind === 'virtue' ? 'virtues' : 'flaws';
			onChange({
				...state,
				[listKey]: [...state[listKey], { ref: item.ref }],
			});
		}).open();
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
						class={`arm-vf-item ${item.prerequisiteWarning ? 'is-warning' : ''}`}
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

	return (
		<section class="arm-card">
			<div class="arm-section-header">
				<h2 class="arm-section-title">Virtues &amp; flaws</h2>
				<span class="arm-section-meta">
					Virtues {derived.virtuePoints} · Flaws {derived.flawPoints}
				</span>
			</div>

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
