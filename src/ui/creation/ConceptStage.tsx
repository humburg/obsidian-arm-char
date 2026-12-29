import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getHousePackage } from '../../domain/character/creation-houses';
import {
	applyMagusStarterVirtues,
	removeMagusStarterVirtues,
} from '../../domain/character/creation-sync';
import type {
	CreationBudgetOverrides,
	CreationSummary,
} from '../../domain/character/creation-types';
import type { CharacterData } from '../../domain/character/types';
import {
	CHARACTER_TYPES,
	HERMETIC_HOUSES,
	type CharacterType,
} from '../../domain/shared/types';
import { usePluginContext } from '../context/plugin-context';
import { CreationBudgetBanner } from './CreationBudgetBanner';

export interface ConceptStageProps {
	state: CharacterData;
	summary: CreationSummary;
	body: string;
	onUpdate: (nextState: CharacterData) => void;
	onBodyChange: (nextBody: string) => void;
}

const CUSTOM_HOUSE = '__custom__';

/**
 * Stage 1: Character Concept, Type, House (with Bonisagus/Flambeau free virtue choices),
 * Starting Age, visual Life-Path Timeline, and optional Troupe Budget Overrides.
 */
export function ConceptStage({
	state,
	summary,
	body,
	onUpdate,
	onBodyChange,
}: ConceptStageProps): JSX.Element {
	const { referenceIndex } = usePluginContext();
	const [showOverrides, setShowOverrides] = useState(
		Boolean(state.creation?.budgetOverrides),
	);
	const creation = state.creation;
	const [ageInput, setAgeInput] = useState(String(state.age));
	const [appStartInput, setAppStartInput] = useState(
		String(creation?.apprenticeshipStartAge ?? 10),
	);
	const [appYearsInput, setAppYearsInput] = useState(
		String(creation?.apprenticeshipYears ?? 15),
	);

	useEffect(() => {
		setAgeInput(String(state.age));
	}, [state.age]);

	useEffect(() => {
		if (creation) {
			setAppStartInput(String(creation.apprenticeshipStartAge));
		}
	}, [creation?.apprenticeshipStartAge]);

	useEffect(() => {
		if (creation) {
			setAppYearsInput(String(creation.apprenticeshipYears));
		}
	}, [creation?.apprenticeshipYears]);

	if (!creation) {
		return <div />;
	}

	const isMagus = state.characterType === 'Magus';
	const matchedKnownHouse = HERMETIC_HOUSES.find(
		(h) => h.toLowerCase() === state.house.trim().toLowerCase(),
	);
	const houseSelectValue = !state.house.trim()
		? ''
		: (matchedKnownHouse ?? CUSTOM_HOUSE);
	const housePkg = isMagus ? getHousePackage(state.house) : null;

	const handleTypeChange = (nextType: CharacterType) => {
		let next: CharacterData = {
			...state,
			characterType: nextType,
			house: nextType === 'Magus' ? state.house : '',
			identity: {
				...state.identity,
				realmAlignment: nextType === 'Magus' ? 'Magic' : 'Mundane',
			},
		};
		if (nextType === 'Magus') {
			if (next.house.trim()) {
				next = applyMagusStarterVirtues(next, referenceIndex);
			}
		} else if (state.characterType === 'Magus') {
			next = removeMagusStarterVirtues(next);
		}
		onUpdate(next);
	};

	const handleHouseChange = (nextHouse: string, nextChoiceId?: string) => {
		const pkg = getHousePackage(nextHouse);
		const resolvedChoice =
			nextChoiceId ?? pkg?.virtueChoices?.[0]?.id ?? undefined;
		let next: CharacterData = {
			...state,
			house: nextHouse,
			creation: {
				...creation,
				houseFreeVirtueChoice: resolvedChoice,
			},
		};
		if (next.characterType === 'Magus' && nextHouse.trim()) {
			next = applyMagusStarterVirtues(next, referenceIndex);
		}
		onUpdate(next);
	};

	const handleAgeInput = (rawValue: string) => {
		setAgeInput(rawValue);
		const trimmed = rawValue.trim();
		if (trimmed === '') {
			return;
		}
		const parsed = Number(trimmed);
		if (Number.isFinite(parsed)) {
			const intVal = Math.trunc(parsed);
			if (intVal >= 5 && intVal <= 200) {
				onUpdate({ ...state, age: intVal });
			}
		}
	};

	const handleAgeBlur = () => {
		const trimmed = ageInput.trim();
		if (trimmed === '') {
			setAgeInput(String(state.age));
			return;
		}
		const parsed = Number(trimmed);
		const clamped = Number.isFinite(parsed)
			? Math.max(5, Math.min(200, Math.trunc(parsed)))
			: state.age;
		setAgeInput(String(clamped));
		if (clamped !== state.age) {
			onUpdate({ ...state, age: clamped });
		}
	};

	const applyAppStart = (clamped: number) => {
		const minAge = clamped + creation.apprenticeshipYears;
		onUpdate({
			...state,
			age: Math.max(state.age, minAge),
			creation: {
				...creation,
				apprenticeshipStartAge: clamped,
			},
		});
	};

	const handleAppStartInput = (rawValue: string) => {
		setAppStartInput(rawValue);
		const trimmed = rawValue.trim();
		if (trimmed === '') {
			return;
		}
		const parsed = Number(trimmed);
		if (Number.isFinite(parsed)) {
			const intVal = Math.trunc(parsed);
			if (intVal >= 5 && intVal <= 100) {
				applyAppStart(intVal);
			}
		}
	};

	const handleAppStartBlur = () => {
		const trimmed = appStartInput.trim();
		if (trimmed === '') {
			setAppStartInput(String(creation.apprenticeshipStartAge));
			return;
		}
		const parsed = Number(trimmed);
		const clamped = Number.isFinite(parsed)
			? Math.max(5, Math.min(100, Math.trunc(parsed)))
			: creation.apprenticeshipStartAge;
		setAppStartInput(String(clamped));
		if (clamped !== creation.apprenticeshipStartAge) {
			applyAppStart(clamped);
		}
	};

	const applyAppYears = (clamped: number) => {
		const minAge = creation.apprenticeshipStartAge + clamped;
		onUpdate({
			...state,
			age: Math.max(state.age, minAge),
			creation: {
				...creation,
				apprenticeshipYears: clamped,
			},
		});
	};

	const handleAppYearsInput = (rawValue: string) => {
		setAppYearsInput(rawValue);
		const trimmed = rawValue.trim();
		if (trimmed === '') {
			return;
		}
		const parsed = Number(trimmed);
		if (Number.isFinite(parsed)) {
			const intVal = Math.trunc(parsed);
			if (intVal >= 0 && intVal <= 30) {
				applyAppYears(intVal);
			}
		}
	};

	const handleAppYearsBlur = () => {
		const trimmed = appYearsInput.trim();
		if (trimmed === '') {
			setAppYearsInput(String(creation.apprenticeshipYears));
			return;
		}
		const parsed = Number(trimmed);
		const clamped = Number.isFinite(parsed)
			? Math.max(0, Math.min(30, Math.trunc(parsed)))
			: creation.apprenticeshipYears;
		setAppYearsInput(String(clamped));
		if (clamped !== creation.apprenticeshipYears) {
			applyAppYears(clamped);
		}
	};

	const updateOverride = (
		key: keyof CreationBudgetOverrides,
		rawValue: string,
	) => {
		const trimmed = rawValue.trim();
		const nextOverrides: CreationBudgetOverrides = {
			...(creation.budgetOverrides ?? {}),
		};
		if (trimmed === '') {
			delete nextOverrides[key];
		} else {
			const parsed = Number(trimmed);
			if (Number.isFinite(parsed)) {
				nextOverrides[key] = Math.trunc(parsed);
			}
		}
		const hasAny = Object.keys(nextOverrides).length > 0;
		onUpdate({
			...state,
			creation: {
				...creation,
				budgetOverrides: hasAny ? nextOverrides : undefined,
			},
		});
	};

	const totalAge = Math.max(5, state.age);
	const childhoodYrs = 5;
	const laterLifeYrs = summary.laterLife.years;
	const appYrs = summary.apprenticeship.enabled ? summary.apprenticeship.years : 0;
	const postYrs = summary.postGauntlet.years;
	const timelineSum = Math.max(1, childhoodYrs + laterLifeYrs + appYrs + postYrs);

	return (
		<div class="arm-tab-stack">
			<CreationBudgetBanner
				title="Stage 1: Concept, house & life path"
				subtitle="Define your character's role, Hermetic House, and starting age. Your life-path timeline determines Later Life, Apprenticeship, Post-Gauntlet XP, and pre-game aging."
				metrics={[
					{
						label: 'Starting age',
						value: `${state.age}`,
						tone: 'accent',
					},
					{
						label: 'Ability cap',
						value: `Score ${summary.abilityCapForAge}`,
					},
					...(summary.postGauntlet.agingEnabled
						? [
								{
									label: 'Pre-game aging',
									value: `${summary.postGauntlet.aging.requiredYears.length} yrs`,
									tone: 'warn' as const,
								},
							]
						: []),
				]}
				issues={summary.issuesByStage.concept}
			/>

			<div class="arm-two-col">
				<section class="arm-card">
					<h3 class="arm-section-title">Character concept</h3>
					<div class="arm-creation-form">
						<label class="arm-field">
							<span class="arm-label">Character name</span>
							<input
								type="text"
								value={state.name}
								placeholder="Example: Marius"
								onInput={(e) =>
									onUpdate({
										...state,
										name: (e.target as HTMLInputElement).value,
									})
								}
							/>
						</label>

						<div class="arm-field">
							<span class="arm-label">Character type</span>
							<div class="arm-segmented">
								{CHARACTER_TYPES.map((type) => (
									<button
										key={type}
										type="button"
										class={`arm-seg-btn ${state.characterType === type ? 'is-active' : ''}`}
										onClick={() => handleTypeChange(type)}
									>
										{type}
									</button>
								))}
							</div>
							<span class="arm-tiny arm-muted">
								{state.characterType === 'Magus'
									? '10 pts V/F, Apprenticeship (240 XP + 120 spell levels), free Gift, Hermetic Magus, and House Virtue.'
									: state.characterType === 'Companion'
										? '10 pts V/F, Confidence 1 (3 pts), full Later Life progression.'
										: 'Up to 3 pts of Minor Virtues & Flaws (no Major, The Gift, or Story Flaws), Confidence 0.'}
							</span>
						</div>

						{isMagus && (
							<>
								<label class="arm-field">
									<span class="arm-label">Hermetic house</span>
									<select
										value={houseSelectValue}
										onChange={(e) => {
											const val = (e.target as HTMLSelectElement).value;
											if (val === CUSTOM_HOUSE) {
												handleHouseChange(
													matchedKnownHouse ? '' : state.house,
												);
											} else {
												handleHouseChange(val);
											}
										}}
									>
										<option value="">Select a house...</option>
										{HERMETIC_HOUSES.map((h) => (
											<option key={h} value={h}>
												{h}
											</option>
										))}
										<option value={CUSTOM_HOUSE}>Other (custom house)</option>
									</select>
								</label>

								{houseSelectValue === CUSTOM_HOUSE && (
									<label class="arm-field">
										<span class="arm-label">Custom house name</span>
										<input
											type="text"
											value={state.house}
											placeholder="Example: Diedne"
											onInput={(e) =>
												onUpdate({
													...state,
													house: (e.target as HTMLInputElement).value,
												})
											}
										/>
									</label>
								)}

								{housePkg && (
									<div class="arm-house-box">
										<div class="arm-house-box-head">
											<strong>House {housePkg.house}</strong>
											<span class="arm-pill arm-pill-subtle">
												{housePkg.lineageType}
											</span>
										</div>
										<p class="arm-tiny arm-muted arm-house-desc">
											{housePkg.summary}
										</p>

										{housePkg.fixedVirtue && (
											<div class="arm-tiny">
												<strong>Free house virtue:</strong>{' '}
												{housePkg.fixedVirtue.virtueName}
												{housePkg.fixedVirtue.target
													? ` (${housePkg.fixedVirtue.target})`
													: ''}{' '}
												<span class="arm-muted">(auto-added in Stage 2)</span>
											</div>
										)}

										{housePkg.virtueChoices && (
											<div class="arm-field">
												<span class="arm-label">Choose free house virtue</span>
												<div class="arm-house-choices">
													{housePkg.virtueChoices.map((choice) => {
														const selected =
															(creation.houseFreeVirtueChoice ??
																housePkg.virtueChoices?.[0]?.id) === choice.id;
														return (
															<button
																key={choice.id}
																type="button"
																class={`arm-choice-chip ${selected ? 'is-active' : ''}`}
																onClick={() =>
																	handleHouseChange(state.house, choice.id)
																}
															>
																{choice.label}
															</button>
														);
													})}
												</div>
											</div>
										)}

										{housePkg.openChoiceNote && (
											<p class="arm-tiny arm-house-note">
												{housePkg.openChoiceNote}
											</p>
										)}
									</div>
								)}
							</>
						)}

						<label class="arm-field">
							<span class="arm-label">Character concept notes</span>
							<textarea
								rows={5}
								class="arm-textarea"
								aria-label="Character concept notes"
								placeholder="Describe your character concept, background, goals, and story hooks..."
								value={body}
								spellcheck={true}
								onInput={(e) =>
									onBodyChange((e.target as HTMLTextAreaElement).value)
								}
							/>
							<span class="arm-tiny arm-muted">
								Saved directly to the note body below the <code>arm-data</code>{' '}
								block (supports Markdown and <code>[[wikilinks]]</code>).
							</span>
						</label>
					</div>
				</section>

				<section class="arm-card">
					<h3 class="arm-section-title">Starting age &amp; life path</h3>
					<div class="arm-creation-form">
						<div class="arm-age-inputs">
							<label class="arm-field">
								<span class="arm-label">Starting age</span>
								<input
									type="number"
									min={5}
									max={200}
									value={ageInput}
									onInput={(e) =>
										handleAgeInput((e.target as HTMLInputElement).value)
									}
									onBlur={handleAgeBlur}
								/>
							</label>

							{isMagus && (
								<>
									<label class="arm-field">
										<span class="arm-label">Apprenticeship start</span>
										<input
											type="number"
											min={5}
											max={100}
											value={appStartInput}
											onInput={(e) =>
												handleAppStartInput(
													(e.target as HTMLInputElement).value,
												)
											}
											onBlur={handleAppStartBlur}
										/>
									</label>
									<label class="arm-field">
										<span class="arm-label">Apprenticeship yrs</span>
										<input
											type="number"
											min={0}
											max={30}
											value={appYearsInput}
											onInput={(e) =>
												handleAppYearsInput(
													(e.target as HTMLInputElement).value,
												)
											}
											onBlur={handleAppYearsBlur}
										/>
									</label>
								</>
							)}
						</div>

						<div class="arm-timeline-wrap">
							<div class="arm-timeline-bar" aria-label="Life path timeline">
								<div
									class="arm-timeline-seg seg-childhood"
									style={{ flex: childhoodYrs / timelineSum }}
									title="Early Childhood: Ages 0–5 (Native Language 5 + 45 XP)"
								>
									<span>0–5</span>
								</div>
								{laterLifeYrs > 0 && (
									<div
										class="arm-timeline-seg seg-later"
										style={{ flex: laterLifeYrs / timelineSum }}
										title={`Later Life: ${laterLifeYrs} yrs (${summary.laterLife.budget} XP)`}
									>
										<span>Later ({laterLifeYrs}y)</span>
									</div>
								)}
								{appYrs > 0 && (
									<div
										class="arm-timeline-seg seg-apprentice"
										style={{ flex: appYrs / timelineSum }}
										title={`Apprenticeship: ${appYrs} yrs (${summary.apprenticeship.xpBudget} XP + ${summary.apprenticeship.spellLevelsBudget} lvls)`}
									>
										<span>Apprentice ({appYrs}y)</span>
									</div>
								)}
								{postYrs > 0 && (
									<div
										class="arm-timeline-seg seg-post"
										style={{ flex: postYrs / timelineSum }}
										title={`Post-Gauntlet: ${postYrs} yrs (${summary.postGauntlet.xpBudget} XP)`}
									>
										<span>Post ({postYrs}y)</span>
									</div>
								)}
							</div>

							<ul class="arm-timeline-legend arm-tiny">
								<li>
									<strong>Early childhood (5 yrs):</strong> Native Language 5 +{' '}
									{summary.earlyChildhood.budget} XP
								</li>
								<li>
									<strong>Later life ({laterLifeYrs} yrs):</strong>{' '}
									{summary.laterLife.budget} XP ({summary.laterLife.rate}{' '}
									XP/yr)
								</li>
								{isMagus && (
									<li>
										<strong>Apprenticeship ({appYrs} yrs):</strong>{' '}
										{summary.apprenticeship.xpBudget} XP +{' '}
										{summary.apprenticeship.spellLevelsBudget} spell levels +
										free Parma Magica 1
									</li>
								)}
								{postYrs > 0 && (
									<li>
										<strong>Post-Gauntlet ({postYrs} yrs):</strong>{' '}
										{summary.postGauntlet.xpBudget} XP (
										{summary.postGauntlet.rate} XP/yr)
									</li>
								)}
								{totalAge >= summary.virtueEffects.agingStartAge && (
									<li>
										<strong>Pre-game aging:</strong> Yearly Winter rolls from
										age {summary.virtueEffects.agingStartAge} to {totalAge} (
										{summary.postGauntlet.aging.requiredYears.length} rolls in
										Stage 7)
									</li>
								)}
							</ul>
						</div>

						<div class="arm-overrides-box">
							<button
								type="button"
								class="arm-link-toggle"
								onClick={() => setShowOverrides((prev) => !prev)}
							>
								{showOverrides ? '▾' : '▸'} Troupe budget overrides (optional)
							</button>

							{showOverrides && (
								<div class="arm-overrides-grid">
									<label class="arm-field">
										<span class="arm-label">Characteristic pts</span>
										<input
											type="number"
											placeholder={String(
												7 + summary.virtueEffects.characteristicPointModifier,
											)}
											value={
												creation.budgetOverrides?.characteristicPoints ?? ''
											}
											onInput={(e) =>
												updateOverride(
													'characteristicPoints',
													(e.target as HTMLInputElement).value,
												)
											}
										/>
									</label>
									<label class="arm-field">
										<span class="arm-label">Virtue/flaw limit</span>
										<input
											type="number"
											placeholder={state.characterType === 'Grog' ? '3' : '10'}
											value={creation.budgetOverrides?.virtueFlawLimit ?? ''}
											onInput={(e) =>
												updateOverride(
													'virtueFlawLimit',
													(e.target as HTMLInputElement).value,
												)
											}
										/>
									</label>
									<label class="arm-field">
										<span class="arm-label">Childhood XP</span>
										<input
											type="number"
											placeholder="45"
											value={creation.budgetOverrides?.childhoodXp ?? ''}
											onInput={(e) =>
												updateOverride(
													'childhoodXp',
													(e.target as HTMLInputElement).value,
												)
											}
										/>
									</label>
									<label class="arm-field">
										<span class="arm-label">Later life XP/yr</span>
										<input
											type="number"
											placeholder={String(
												summary.virtueEffects.laterLifeXpRate,
											)}
											value={creation.budgetOverrides?.laterLifeRate ?? ''}
											onInput={(e) =>
												updateOverride(
													'laterLifeRate',
													(e.target as HTMLInputElement).value,
												)
											}
										/>
									</label>
									{isMagus && (
										<>
											<label class="arm-field">
												<span class="arm-label">Apprenticeship XP</span>
												<input
													type="number"
													placeholder={String(
														240 + summary.virtueEffects.apprenticeshipXpModifier,
													)}
													value={
														creation.budgetOverrides?.apprenticeshipXp ?? ''
													}
													onInput={(e) =>
														updateOverride(
															'apprenticeshipXp',
															(e.target as HTMLInputElement).value,
														)
													}
												/>
											</label>
											<label class="arm-field">
												<span class="arm-label">Starting spell lvls</span>
												<input
													type="number"
													placeholder={String(
														120 +
															summary.virtueEffects
																.apprenticeshipSpellLevelsModifier,
													)}
													value={
														creation.budgetOverrides
															?.apprenticeshipSpellLevels ?? ''
													}
													onInput={(e) =>
														updateOverride(
															'apprenticeshipSpellLevels',
															(e.target as HTMLInputElement).value,
														)
													}
												/>
											</label>
											<label class="arm-field">
												<span class="arm-label">Post-Gauntlet XP/yr</span>
												<input
													type="number"
													placeholder="30"
													value={
														creation.budgetOverrides?.postGauntletRate ?? ''
													}
													onInput={(e) =>
														updateOverride(
															'postGauntletRate',
															(e.target as HTMLInputElement).value,
														)
													}
												/>
											</label>
										</>
									)}
								</div>
							)}
						</div>
					</div>
				</section>
			</div>
		</div>
	);
}
