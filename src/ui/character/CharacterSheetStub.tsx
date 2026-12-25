import type { JSX } from 'preact';
import type { EntitySheetProps } from '../../core/entity-types';
import { CHARACTER_TYPES, type CharacterType } from '../../domain/shared/types';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { usePluginContext } from '../context/plugin-context';

/**
 * Phase 1 interactive character sheet view.
 * Verifies hybrid Markdown editing, frontmatter sync, Play/Edit toggle, and live ReferenceIndex stats.
 * Replaced by the full rules-driven panels in Phase 2.
 */
export function CharacterSheetStub({
	state,
	derived,
	mode,
	onChange,
	onToggleMode,
}: EntitySheetProps<CharacterData, DerivedCharacterSummary>): JSX.Element {
	const { referenceIndex } = usePluginContext();
	const stats = referenceIndex.getStats();
	const isEdit = mode === 'edit';

	const updateField = <K extends keyof CharacterData>(
		key: K,
		value: CharacterData[K],
	) => {
		onChange({ ...state, [key]: value });
	};

	return (
		<div class="arm-sheet">
			<div class="arm-card arm-header-card">
				<div class="arm-header-row">
					<div>
						<h1 class="arm-sheet-title">{state.name}</h1>
						<p class="arm-muted">
							{state.characterType}
							{state.house ? ` · House ${state.house}` : ''}
							{` · Age ${state.age}`}
						</p>
					</div>
					<div class="arm-actions">
						<button
							type="button"
							onClick={() => onToggleMode(isEdit ? 'play' : 'edit')}
						>
							{isEdit ? 'Switch to play mode' : 'Switch to edit mode'}
						</button>
					</div>
				</div>
			</div>

			<div class="arm-grid">
				<div class="arm-card">
					<h2 class="arm-card-title">Identity</h2>
					<div class="arm-form-grid">
						<label class="arm-field">
							<span class="arm-label">Name</span>
							<input
								type="text"
								value={state.name}
								disabled={!isEdit}
								onInput={(e) =>
									updateField('name', (e.target as HTMLInputElement).value)
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Character type</span>
							<select
								value={state.characterType}
								disabled={!isEdit}
								onChange={(e) =>
									updateField(
										'characterType',
										(e.target as HTMLSelectElement).value as CharacterType,
									)
								}
							>
								{CHARACTER_TYPES.map((t) => (
									<option key={t} value={t}>
										{t}
									</option>
								))}
							</select>
						</label>
						{state.characterType === 'Magus' && (
							<label class="arm-field">
								<span class="arm-label">House</span>
								<input
									type="text"
									value={state.house}
									disabled={!isEdit}
									placeholder="Example: Tremere"
									onInput={(e) =>
										updateField('house', (e.target as HTMLInputElement).value)
									}
								/>
							</label>
						)}
						<label class="arm-field">
							<span class="arm-label">Age</span>
							<input
								type="number"
								value={state.age}
								disabled={!isEdit}
								onInput={(e) =>
									updateField(
										'age',
										Number((e.target as HTMLInputElement).value) || 0,
									)
								}
							/>
						</label>
						<label class="arm-field">
							<span class="arm-label">Warping XP</span>
							<input
								type="number"
								min={0}
								value={state.status.warpingXp}
								onInput={(e) =>
									onChange({
										...state,
										status: {
											...state.status,
											warpingXp:
												Number((e.target as HTMLInputElement).value) || 0,
										},
									})
								}
							/>
						</label>
						<div class="arm-field">
							<span class="arm-label">Derived scores</span>
							<p class="arm-muted">
								Warping {derived.warpingScore} · Decrepitude{' '}
								{derived.decrepitudeScore}
							</p>
						</div>
					</div>
				</div>

				<div class="arm-card">
					<h2 class="arm-card-title">Indexed vault references</h2>
					<ul class="arm-stat-list">
						<li>Abilities: {stats.ability}</li>
						<li>Virtues: {stats.virtue}</li>
						<li>Flaws: {stats.flaw}</li>
						<li>Spells: {stats.spell}</li>
						<li>Guidelines: {stats.guideline}</li>
						<li>Armor: {stats.armor}</li>
						<li>
							Weapons:{' '}
							{stats['melee-weapon'] +
								stats['missile-weapon'] +
								stats['natural-weapon']}
						</li>
					</ul>
				</div>
			</div>
		</div>
	);
}
