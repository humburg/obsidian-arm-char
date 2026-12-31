import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
	extractGroupAbilityValueFromRef,
	findGroupAbilityNoteByBaseName,
	formatGroupAbilityRef,
	getAbilityInstanceKey,
	parseAbilityGroupTemplate,
} from '../../domain/character/ability-groups';
import {
	EARLY_CHILDHOOD_ABILITIES,
	isAbilityEligibleForStage,
} from '../../domain/character/creation-rules';
import { renameCreationAbilityDetail } from '../../domain/character/creation-sync';
import type { CreationSummary } from '../../domain/character/creation-types';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { formatWikilink, wikilinkDisplayLabel } from '../../vault/wikilink';
import { AbilityPickerModal } from '../components/AbilityPickerModal';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';
import { AbilityAllocatorTable } from './AbilityAllocatorTable';
import { CreationBudgetBanner } from './CreationBudgetBanner';

export interface EarlyChildhoodStageProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	summary: CreationSummary;
	sourcePath: string;
	onUpdate: (nextState: CharacterData) => void;
}

/**
 * Stage 4: Early Childhood (Ages 0–5) — Free Native Language at Score 5 (75 XP)
 * plus 45 XP distributed across Childhood abilities.
 */
export function EarlyChildhoodStage({
	state,
	derived,
	summary,
	sourcePath,
	onUpdate,
}: EarlyChildhoodStageProps): JSX.Element {
	const { app, settings, referenceIndex } = usePluginContext();
	const creation = state.creation;
	const livingLangNote = findGroupAbilityNoteByBaseName(
		'Living Language',
		referenceIndex,
	);
	const currentNativeNote = creation?.nativeLanguageRef
		? referenceIndex.getAbility(creation.nativeLanguageRef)
		: undefined;
	const currentNativeTemplate = currentNativeNote
		? parseAbilityGroupTemplate(currentNativeNote.name)
		: null;
	const linkedGroupNote = currentNativeTemplate
		? currentNativeNote
		: livingLangNote;
	const linkedGroupTemplate = linkedGroupNote
		? parseAbilityGroupTemplate(linkedGroupNote.name)
		: null;

	const derivedNativeLabel = creation?.nativeLanguageRef
		? currentNativeNote && currentNativeTemplate
			? (extractGroupAbilityValueFromRef(
					creation.nativeLanguageRef,
					currentNativeTemplate,
				) ?? '')
			: wikilinkDisplayLabel(creation.nativeLanguageRef)
		: '';

	const [nativeInput, setNativeInput] = useState(derivedNativeLabel);
	useEffect(() => {
		if (nativeInput.trim() !== derivedNativeLabel.trim()) {
			setNativeInput(derivedNativeLabel);
		}
	}, [derivedNativeLabel]);

	if (!creation) {
		return <div />;
	}

	const ec = summary.earlyChildhood;

	const setChildhoodXp = (ref: string, nextXp: number) => {
		const nextMap = { ...creation.allocations.childhood };
		if (nextXp <= 0) {
			delete nextMap[ref];
		} else {
			nextMap[ref] = Math.trunc(nextXp);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				allocations: {
					...creation.allocations,
					childhood: nextMap,
				},
			},
		});
	};

	const updateSpecialty = (ref: string, specialty: string | undefined) => {
		const targetKey = getAbilityInstanceKey(ref, referenceIndex);
		const nextAbilities = state.abilities.map((ab) =>
			getAbilityInstanceKey(ab.ref, referenceIndex, ab.detail) === targetKey
				? { ...ab, specialty }
				: ab,
		);
		onUpdate({ ...state, abilities: nextAbilities });
	};

	const updateDetail = (oldRef: string, nextDetail: string): boolean => {
		const res = renameCreationAbilityDetail(
			state,
			oldRef,
			nextDetail,
			referenceIndex,
		);
		if (res.collided) {
			return false;
		}
		onUpdate(res.state);
		return true;
	};

	const setNativeLanguage = (rawValue: string) => {
		setNativeInput(rawValue);
		const trimmed = rawValue.trim();
		let ref: string | undefined;
		if (!trimmed) {
			ref = undefined;
		} else if (/^\[\[[\s\S]+\]\]$/.test(trimmed)) {
			ref = trimmed;
		} else if (linkedGroupNote && linkedGroupTemplate) {
			ref = formatGroupAbilityRef(
				linkedGroupNote,
				linkedGroupTemplate,
				trimmed,
				creation.nativeLanguageRef,
			);
		} else {
			ref = formatWikilink(trimmed);
		}
		onUpdate({
			...state,
			creation: {
				...creation,
				nativeLanguageRef: ref,
			},
		});
	};

	const pickNativeLanguage = () => {
		new AbilityPickerModal(
			app,
			referenceIndex,
			(item) => {
				onUpdate({
					...state,
					creation: {
						...creation,
						nativeLanguageRef: item.ref,
					},
				});
			},
			{
				title: 'Select native language',
				placeholder: 'Search abilities or type a language name...',
				sourcePath,
				lordsOfMenCrossbows: settings.optionalRules.lordsOfMen.crossbows,
			},
		).open();
	};

	const nativeDisplayLinkNote = currentNativeNote ?? linkedGroupNote;
	const nativeDisplayLinkRef =
		creation.nativeLanguageRef ||
		(nativeDisplayLinkNote
			? formatWikilink(nativeDisplayLinkNote.basename, nativeDisplayLinkNote.name)
			: '');

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title="Stage 4: Early childhood (ages 0–5)"
				subtitle="Every character gains their Native Language at Score 5 (75 XP free) plus 45 XP for foundational childhood abilities."
				metrics={[
					{
						label: 'Native language',
						value: ec.nativeLanguageSet ? 'Score 5 (75 XP)' : 'Not set',
						tone: ec.nativeLanguageSet ? 'ok' : 'warn',
					},
					{
						label: 'Budget',
						value: `${ec.budget} XP`,
					},
					{
						label: 'Spent',
						value: `${ec.spent} XP`,
					},
					{
						label: 'Remaining',
						value:
							ec.remaining >= 0
								? `${ec.remaining} XP`
								: `${Math.abs(ec.remaining)} over`,
						tone:
							ec.remaining < 0 ? 'warn' : ec.remaining === 0 ? 'ok' : 'accent',
					},
				]}
				issues={summary.issuesByStage['early-childhood']}
			/>

			<section class="arm-card">
				<div class="arm-section-header">
					<div class="arm-section-title-group">
						<h3 class="arm-section-title">Native language (Score 5 free)</h3>
						{nativeDisplayLinkNote && nativeDisplayLinkRef && (
							<VaultLink
								linkRef={nativeDisplayLinkRef}
								sourcePath={sourcePath}
								displayLabel={nativeDisplayLinkNote.name}
								className="arm-ability-group-link"
							/>
						)}
					</div>
					<button
						type="button"
						class="arm-small-btn"
						onClick={pickNativeLanguage}
					>
						Pick from vault
					</button>
				</div>
				<div class="arm-two-col">
					<label class="arm-field">
						<span class="arm-label">Language name</span>
						<input
							type="text"
							value={nativeInput}
							placeholder="Example: French, English, Occitan"
							onInput={(e) =>
								setNativeLanguage((e.target as HTMLInputElement).value)
							}
						/>
					</label>
					<label class="arm-field">
						<span class="arm-label">Speciality</span>
						<input
							type="text"
							value={creation.nativeLanguageSpecialty ?? ''}
							placeholder="Example: Local dialect, Poetry, Slang"
							onInput={(e) =>
								onUpdate({
									...state,
									creation: {
										...creation,
										nativeLanguageSpecialty:
											(e.target as HTMLInputElement).value || undefined,
									},
								})
							}
						/>
					</label>
				</div>
			</section>

			<AbilityAllocatorTable
				title="Early childhood abilities (45 XP)"
				subtitle="Standard childhood abilities are listed below. Click any chip to add 5 XP, or add any custom ability allowed by your troupe."
				allocations={creation.allocations.childhood}
				remainingXp={ec.remaining}
				state={state}
				derived={derived}
				sourcePath={sourcePath}
				age={state.age}
				quickAddNames={EARLY_CHILDHOOD_ABILITIES}
				abilityFilter={(ab) =>
					isAbilityEligibleForStage(ab, 'early-childhood', summary.virtueEffects)
				}
				onChangeAllocation={setChildhoodXp}
				onUpdateSpecialty={updateSpecialty}
				onUpdateDetail={updateDetail}
			/>
		</div>
	);
}
