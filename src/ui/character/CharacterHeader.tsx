import type { JSX } from 'preact';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { formatSigned } from '../../domain/character/rules';
import { formatSoakTooltip } from '../../domain/character/soak';
import { CHARACTER_TYPES, type CharacterType } from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { VaultLink } from '../components/VaultLink';

export interface CharacterHeaderProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: CharacterData) => void;
	onToggleMode: (nextMode: SheetMode) => void;
	onOpenCreation?: () => void;
}

function isWikilink(value: string): boolean {
	return /^\[\[[\s\S]+?\]\]$/.test(value);
}

/**
 * Persistent top banner inspired by Page 1 of the official Ars Magica sheet.
 * Shows core identity, key vital boxes, active wound/fatigue status, and Play/Edit toggle.
 */
export function CharacterHeader({
	state,
	derived,
	mode,
	sourcePath,
	onChange,
	onToggleMode,
	onOpenCreation,
}: CharacterHeaderProps): JSX.Element {
	const isEdit = mode === 'edit';
	const isMagus = state.characterType === 'Magus';
	const sagaValue = state.identity.saga?.trim() ?? '';
	const playerValue = state.identity.player?.trim() ?? '';

	const updateField = <K extends keyof CharacterData>(
		key: K,
		value: CharacterData[K],
	) => {
		onChange({ ...state, [key]: value });
	};

	const updateIdentity = <K extends keyof CharacterData['identity']>(
		key: K,
		value: CharacterData['identity'][K],
	) => {
		onChange({
			...state,
			identity: {
				...state.identity,
				[key]: value,
			},
		});
	};

	const adjustConfidencePoints = (delta: number) => {
		updateField(
			'confidencePoints',
			Math.max(0, state.confidencePoints + delta),
		);
	};

	return (
		<header class="arm-card arm-header-card">
			<div class="arm-header-top">
				<div class="arm-header-identity">
					{isEdit ? (
						<div class="arm-header-edit-row">
							<input
								type="text"
								class="arm-title-input"
								aria-label="Character name"
								value={state.name}
								placeholder="Character name"
								onInput={(e) =>
									updateField('name', (e.target as HTMLInputElement).value)
								}
							/>
							<select
								class="arm-compact-select"
								aria-label="Character type"
								value={state.characterType}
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
							{isMagus && (
								<input
									type="text"
									class="arm-compact-input"
									aria-label="House"
									value={state.house}
									placeholder="House (e.g. Tremere)"
									onInput={(e) =>
										updateField('house', (e.target as HTMLInputElement).value)
									}
								/>
							)}
						</div>
					) : (
						<>
							<div class="arm-title-line">
								<h1 class="arm-sheet-title">{state.name}</h1>
								<span class="arm-badge arm-badge-type">
									{state.characterType}
								</span>
								{isMagus && state.house.trim() && (
									<span class="arm-badge">House {state.house.trim()}</span>
								)}
							</div>
							{(state.covenant.trim() ||
								(isMagus && state.laboratory.trim()) ||
								sagaValue ||
								playerValue) && (
								<div class="arm-header-links">
									{state.covenant.trim() && (
										<span class="arm-header-link-item">
											<span class="arm-muted">Covenant:</span>{' '}
											<VaultLink
												linkRef={state.covenant}
												sourcePath={sourcePath}
											/>
										</span>
									)}
									{isMagus && state.laboratory.trim() && (
										<span class="arm-header-link-item">
											<span class="arm-muted">Laboratory:</span>{' '}
											<VaultLink
												linkRef={state.laboratory}
												sourcePath={sourcePath}
											/>
										</span>
									)}
									{sagaValue && (
										<span class="arm-header-link-item">
											<span class="arm-muted">Saga:</span>{' '}
											{isWikilink(sagaValue) ? (
												<VaultLink
													linkRef={sagaValue}
													sourcePath={sourcePath}
												/>
											) : (
												<span>{sagaValue}</span>
											)}
										</span>
									)}
									{playerValue && (
										<span class="arm-header-link-item">
											<span class="arm-muted">Player:</span>{' '}
											{isWikilink(playerValue) ? (
												<VaultLink
													linkRef={playerValue}
													sourcePath={sourcePath}
												/>
											) : (
												<span>{playerValue}</span>
											)}
										</span>
									)}
								</div>
							)}
						</>
					)}
				</div>

				<div class="arm-header-controls">
					{derived.combat.mountedActive && (
						<span
							class="arm-status-pill arm-pill-minor"
							title={
								derived.combat.lordsOfMenMountedCombat
									? `${
											derived.combat.mountUntrained
												? 'Mounted combat active (Lords of Men): untrained mount grants no Ride bonus'
												: `Mounted combat active (Lords of Men): +${derived.combat.mountedBonus} melee Attack and +${derived.combat.mountedBonus} all Defense`
										}${
											derived.combat.mountedMissileAttackPenalty < 0
												? ` · ${derived.combat.mountedMissileAttackPenalty} missile Attack`
												: ''
										}`
									: `Mounted combat active (Definitive Edition): +${derived.combat.mountedBonus} Attack and +${derived.combat.mountedBonus} Defense`
							}
						>
							Mounted
						</span>
					)}
					{derived.combat.berserkActive && (
						<span
							class="arm-status-pill arm-status-warn"
							title="Berserk active: +2 Attack, −2 Defense, +2 Soak"
						>
							Berserk
						</span>
					)}
					{derived.wounds.isIncapacitated && (
						<span class="arm-status-pill arm-status-danger">Incapacitated</span>
					)}
					{(derived.fatigue.isUnconscious || derived.bruises.isUnconscious) && (
						<span class="arm-status-pill arm-status-danger">Unconscious</span>
					)}
					{!derived.fatigue.isUnconscious &&
						derived.fatigue.effectiveLevel > 0 && (
							<span class="arm-status-pill arm-status-warn">
								{derived.fatigue.label}
								{derived.fatigue.penalty < 0
									? ` (${derived.fatigue.penalty})`
									: ''}
							</span>
						)}
					{derived.totalPenalty < 0 && (
						<span
							class="arm-status-pill arm-status-danger"
							title={`Wounds ${derived.wounds.penalty}${
								derived.bruises.enabled && derived.bruises.penalty < 0
									? `, Bruises ${derived.bruises.penalty}`
									: ''
							}, Fatigue ${derived.fatigue.penalty}`}
						>
							Penalty {derived.totalPenalty}
						</span>
					)}

					{onOpenCreation && state.creation?.status === 'in_progress' && (
						<button
							type="button"
							class="mod-cta"
							onClick={onOpenCreation}
						>
							Resume creation
						</button>
					)}
					{onOpenCreation &&
						state.creation?.status === 'completed' &&
						isEdit && (
							<button type="button" onClick={onOpenCreation}>
								Creation guide
							</button>
						)}

					<button
						type="button"
						class={
							isEdit && state.creation?.status !== 'in_progress'
								? 'mod-cta'
								: ''
						}
						onClick={() => onToggleMode(isEdit ? 'play' : 'edit')}
					>
						{isEdit ? 'Switch to play mode' : 'Switch to edit mode'}
					</button>
				</div>
			</div>

			{isEdit && (
				<div class="arm-header-links-edit">
					<label class="arm-inline-field">
						<span class="arm-label">Covenant</span>
						<input
							type="text"
							value={state.covenant}
							placeholder="[[Covenant]]"
							onInput={(e) =>
								updateField('covenant', (e.target as HTMLInputElement).value)
							}
						/>
					</label>
					{isMagus && (
						<label class="arm-inline-field">
							<span class="arm-label">Laboratory</span>
							<input
								type="text"
								value={state.laboratory}
								placeholder="[[Laboratory]]"
								onInput={(e) =>
									updateField(
										'laboratory',
										(e.target as HTMLInputElement).value,
									)
								}
							/>
						</label>
					)}
					<label class="arm-inline-field">
						<span class="arm-label">Saga</span>
						<input
							type="text"
							value={state.identity.saga ?? ''}
							placeholder="Saga or [[Saga]]"
							onInput={(e) =>
								updateIdentity(
									'saga',
									(e.target as HTMLInputElement).value || undefined,
								)
							}
						/>
					</label>
					<label class="arm-inline-field">
						<span class="arm-label">Player</span>
						<input
							type="text"
							value={state.identity.player ?? ''}
							placeholder="Player name"
							onInput={(e) =>
								updateIdentity(
									'player',
									(e.target as HTMLInputElement).value || undefined,
								)
							}
						/>
					</label>
				</div>
			)}

			<div class="arm-vitals-strip">
				<div class="arm-vital-box">
					<span class="arm-vital-label">Age</span>
					{isEdit ? (
						<div class="arm-vital-edit-pair">
							<input
								type="number"
								class="arm-num-input"
								aria-label="Age"
								value={state.age}
								onInput={(e) =>
									updateField(
										'age',
										Number((e.target as HTMLInputElement).value) || 0,
									)
								}
							/>
							<span class="arm-muted">/</span>
							<input
								type="number"
								class="arm-num-input"
								aria-label="Apparent age"
								title="Apparent age"
								value={state.apparentAge}
								onInput={(e) =>
									updateField(
										'apparentAge',
										Number((e.target as HTMLInputElement).value) || 0,
									)
								}
							/>
						</div>
					) : (
						<span class="arm-vital-value">
							{state.age}
							{state.apparentAge !== state.age && (
								<span class="arm-vital-sub" title="Apparent age">
									{' '}
									({state.apparentAge})
								</span>
							)}
						</span>
					)}
				</div>

				<div class="arm-vital-box">
					<span class="arm-vital-label">Size</span>
					{isEdit ? (
						<input
							type="number"
							class="arm-num-input"
							aria-label="Size"
							value={state.size}
							onInput={(e) =>
								updateField(
									'size',
									Number((e.target as HTMLInputElement).value) || 0,
								)
							}
						/>
					) : (
						<span class="arm-vital-value">{formatSigned(state.size)}</span>
					)}
				</div>

				<div class="arm-vital-box">
					<span class="arm-vital-label">Confidence</span>
					<div class="arm-vital-confidence">
						{isEdit ? (
							<>
								<input
									type="number"
									min={0}
									class="arm-num-input"
									aria-label="Confidence score"
									title="Confidence score"
									value={state.confidenceScore}
									onInput={(e) =>
										updateField(
											'confidenceScore',
											Math.max(
												0,
												Number((e.target as HTMLInputElement).value) || 0,
											),
										)
									}
								/>
								<span class="arm-muted">(</span>
								<input
									type="number"
									min={0}
									class="arm-num-input"
									aria-label="Confidence points"
									title="Confidence points"
									value={state.confidencePoints}
									onInput={(e) =>
										updateField(
											'confidencePoints',
											Math.max(
												0,
												Number((e.target as HTMLInputElement).value) || 0,
											),
										)
									}
								/>
								<span class="arm-muted">)</span>
							</>
						) : (
							<>
								<span class="arm-vital-value">
									{state.confidenceScore} ({state.confidencePoints})
								</span>
								<div class="arm-mini-stepper">
									<button
										type="button"
										class="arm-icon-btn"
										aria-label="Spend confidence point"
										disabled={state.confidencePoints <= 0}
										onClick={() => adjustConfidencePoints(-1)}
									>
										−
									</button>
									<button
										type="button"
										class="arm-icon-btn"
										aria-label="Gain confidence point"
										onClick={() => adjustConfidencePoints(1)}
									>
										+
									</button>
								</div>
							</>
						)}
					</div>
				</div>

				<div class="arm-vital-box">
					<span class="arm-vital-label">Soak</span>
					<span
						class="arm-vital-value"
						title={formatSoakTooltip(
							derived.characteristics.sta.effectiveScore,
							derived.combat,
							isMagus ? 'Form soak on Combat tab' : undefined,
						)}
					>
						{formatSigned(derived.combat.soak)}
					</span>
				</div>

				<div class="arm-vital-box">
					<span class="arm-vital-label">Warping</span>
					<span
						class="arm-vital-value"
						title={`${state.status.warpingXp} XP (${derived.warpingXpToNext} to next)`}
					>
						{derived.warpingScore}
						<span class="arm-vital-sub"> ({state.status.warpingXp})</span>
					</span>
				</div>

				<div class="arm-vital-box">
					<span class="arm-vital-label">Decrepitude</span>
					<span
						class="arm-vital-value"
						title={`${state.status.decrepitudeXp} XP (${derived.decrepitudeXpToNext} to next)`}
					>
						{derived.decrepitudeScore}
						<span class="arm-vital-sub"> ({state.status.decrepitudeXp})</span>
					</span>
				</div>
			</div>
		</header>
	);
}
