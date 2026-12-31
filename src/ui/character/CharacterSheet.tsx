import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { EntitySheetProps } from '../../core/entity-types';
import { computeAuraModifier } from '../../domain/character/rules';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import type { Realm } from '../../domain/shared/types';
import { CharacterHeader } from './CharacterHeader';
import { CharacterTab } from './CharacterTab';
import { CombatSocialTab } from './CombatSocialTab';
import { EquipmentTab } from './EquipmentTab';
import { MagicTab } from './MagicTab';
import { NotesTab } from './NotesTab';
import { SpellsTab } from './SpellsTab';
import { CharacterCreationWizard } from '../creation/CharacterCreationWizard';

type CharacterSheetTabId =
	| 'character'
	| 'combat'
	| 'equipment'
	| 'magic'
	| 'spells'
	| 'notes';

interface TabSpec {
	id: CharacterSheetTabId;
	label: string;
	magusOnly?: boolean;
}

const SHEET_TABS: readonly TabSpec[] = [
	{ id: 'character', label: 'Character' },
	{ id: 'combat', label: 'Combat & social' },
	{ id: 'equipment', label: 'Equipment' },
	{ id: 'magic', label: 'Magic', magusOnly: true },
	{ id: 'spells', label: 'Spells', magusOnly: true },
	{ id: 'notes', label: 'Notes' },
];

/**
 * Full interactive Ars Magica 5th Edition character sheet with persistent header and tabbed sections.
 */
export function CharacterSheet({
	state,
	derived,
	body,
	mode,
	sourcePath,
	onChange,
	onBodyChange,
	onToggleMode,
}: EntitySheetProps<CharacterData, DerivedCharacterSummary>): JSX.Element {
	const [activeTab, setActiveTab] = useState<CharacterSheetTabId>('character');
	const [sessionAura, setSessionAura] = useState<number>(0);
	const [sessionAuraType, setSessionAuraType] = useState<Realm>('Magic');
	const [hideEmptyTeFo, setHideEmptyTeFo] = useState<boolean>(true);
	const [creationOpen, setCreationOpen] = useState<boolean>(
		state.creation?.status === 'in_progress',
	);

	useEffect(() => {
		setCreationOpen(state.creation?.status === 'in_progress');
	}, [sourcePath]);

	const isMagus = state.characterType === 'Magus';
	const auraModifier = computeAuraModifier(
		sessionAura,
		sessionAuraType,
		state.identity.realmAlignment,
	);

	useEffect(() => {
		if (!isMagus && (activeTab === 'magic' || activeTab === 'spells')) {
			setActiveTab('character');
		}
	}, [isMagus, activeTab]);

	const visibleTabs = SHEET_TABS.filter((tab) => !tab.magusOnly || isMagus);
	const resolvedTab: CharacterSheetTabId = visibleTabs.some(
		(t) => t.id === activeTab,
	)
		? activeTab
		: 'character';

	if (creationOpen && state.creation) {
		return (
			<CharacterCreationWizard
				state={state}
				derived={derived}
				body={body}
				sourcePath={sourcePath}
				onChange={onChange}
				onBodyChange={onBodyChange}
				onPreviewSheet={() => setCreationOpen(false)}
				onFinished={() => {
					setCreationOpen(false);
					onToggleMode('play');
				}}
			/>
		);
	}

	return (
		<div class={`arm-sheet ${mode === 'edit' ? 'is-edit' : 'is-play'}`}>
			<CharacterHeader
				state={state}
				derived={derived}
				mode={mode}
				sourcePath={sourcePath}
				onChange={onChange}
				onToggleMode={onToggleMode}
				onOpenCreation={
					state.creation ? () => setCreationOpen(true) : undefined
				}
			/>

			<nav class="arm-tab-bar" role="tablist" aria-label="Character sheet tabs">
				{visibleTabs.map((tab) => {
					const selected = resolvedTab === tab.id;
					const countSuffix =
						tab.id === 'spells' && derived.spells.length > 0
							? ` (${derived.spells.length})`
							: '';
					return (
						<button
							key={tab.id}
							type="button"
							role="tab"
							aria-selected={selected}
							class={`arm-tab-btn ${selected ? 'is-active' : ''}`}
							onClick={() => setActiveTab(tab.id)}
						>
							{tab.label}
							{countSuffix}
						</button>
					);
				})}
			</nav>

			<div class="arm-tab-panel" role="tabpanel">
				{resolvedTab === 'character' && (
					<CharacterTab
						state={state}
						derived={derived}
						mode={mode}
						sourcePath={sourcePath}
						onChange={onChange}
					/>
				)}
				{resolvedTab === 'combat' && (
					<CombatSocialTab
						state={state}
						derived={derived}
						mode={mode}
						sourcePath={sourcePath}
						onChange={onChange}
					/>
				)}
				{resolvedTab === 'equipment' && (
					<EquipmentTab
						state={state}
						derived={derived}
						mode={mode}
						sourcePath={sourcePath}
						onChange={onChange}
					/>
				)}
				{resolvedTab === 'magic' && isMagus && (
					<MagicTab
						state={state}
						derived={derived}
						mode={mode}
						sourcePath={sourcePath}
						auraRating={sessionAura}
						auraType={sessionAuraType}
						auraModifier={auraModifier}
						onAuraRatingChange={setSessionAura}
						onAuraTypeChange={setSessionAuraType}
						onChange={onChange}
					/>
				)}
				{resolvedTab === 'spells' && isMagus && (
					<SpellsTab
						state={state}
						derived={derived}
						mode={mode}
						sourcePath={sourcePath}
						auraRating={sessionAura}
						auraType={sessionAuraType}
						auraModifier={auraModifier}
						hideEmptyTeFo={hideEmptyTeFo}
						onAuraRatingChange={setSessionAura}
						onAuraTypeChange={setSessionAuraType}
						onHideEmptyTeFoChange={setHideEmptyTeFo}
						onChange={onChange}
					/>
				)}
				{resolvedTab === 'notes' && (
					<NotesTab
						body={body}
						mode={mode}
						sourcePath={sourcePath}
						onBodyChange={onBodyChange}
					/>
				)}
			</div>
		</div>
	);
}
