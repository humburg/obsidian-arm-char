import type { JSX } from 'preact';
import { formatSigned } from '../../domain/character/rules';
import type {
	CharacterData,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import {
	FORMS,
	TECHNIQUES,
	type Art,
	type Realm,
} from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { VaultLink } from '../components/VaultLink';
import { AuraControl } from './AuraControl';
import { MagicResistanceSection } from './MagicResistanceSection';

export interface MagicTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	auraRating: number;
	auraType: Realm;
	auraModifier: number;
	onAuraRatingChange: (nextRating: number) => void;
	onAuraTypeChange: (nextType: Realm) => void;
	onChange: (nextState: CharacterData) => void;
}

const FORMS_COL_1 = FORMS.slice(0, 5);
const FORMS_COL_2 = FORMS.slice(5, 10);

/**
 * Tab 3 (mirrors Page 3 of the official sheet, shown for Magi):
 * Magic Resistance, 3-column Magical Arts, Base Casting & Hermetic Totals, Lab & Longevity.
 */
export function MagicTab({
	state,
	derived,
	mode,
	sourcePath,
	auraRating,
	auraType,
	auraModifier,
	onAuraRatingChange,
	onAuraTypeChange,
	onChange,
}: MagicTabProps): JSX.Element {
	const isEdit = mode === 'edit';

	const updateArtXp = (art: Art, xp: number) => {
		onChange({
			...state,
			arts: {
				...state.arts,
				[art]: { xp: Math.max(0, xp) },
			},
		});
	};

	const updateStatus = (patch: Partial<CharacterData['status']>) => {
		onChange({
			...state,
			status: {
				...state.status,
				...patch,
			},
		});
	};

	const renderArtColumn = (heading: string, artList: readonly Art[]) => (
		<div class="arm-arts-column">
			<table class="arm-table arm-arts-table">
				<thead>
					<tr>
						<th class="arm-num-col">Exp</th>
						<th>{heading}</th>
						<th class="arm-num-col">Score</th>
					</tr>
				</thead>
				<tbody>
					{artList.map((art) => {
						const info = derived.arts[art];
						return (
							<tr key={art}>
								<td class="arm-num-col">
									{isEdit ? (
										<input
											type="number"
											min={0}
											class="arm-num-input"
											aria-label={`${art} XP`}
											value={info.xp}
											onInput={(e) =>
												updateArtXp(
													art,
													Number((e.target as HTMLInputElement).value) || 0,
												)
											}
										/>
									) : (
										<span
											class="arm-xp-cell"
											title={`${info.xpToNext} XP to next score`}
										>
											{info.xp}
										</span>
									)}
								</td>
								<td>
									<div class="arm-ability-cell">
										<span>{art}</span>
										{info.hasAffinity && (
											<span class="arm-tag-mini" title="Affinity (1.5x XP)">
												Aff
											</span>
										)}
										{info.puissantBonus > 0 && (
											<span
												class="arm-tag-mini"
												title={`Puissant (+${info.puissantBonus})`}
											>
												+{info.puissantBonus}
											</span>
										)}
										{info.isDeficient && (
											<span
												class="arm-tag-mini arm-tag-warn"
												title="Deficient art (casting and lab totals halved)"
											>
												Def
											</span>
										)}
									</div>
								</td>
								<td class="arm-num-col">
									<span
										class="arm-score-cell"
										title={
											info.puissantBonus > 0
												? `${info.baseScore} base + ${info.puissantBonus} Puissant`
												: `${info.xpToNext} XP to next`
										}
									>
										{isEdit ? (
											<>
												{info.baseScore}
												{info.puissantBonus > 0 && (
													<span class="arm-bonus-inline">
														+{info.puissantBonus}
													</span>
												)}
											</>
										) : (
											info.effectiveScore
										)}
									</span>
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);

	const showLongevityMod =
		isEdit || state.status.longevityRitualModifier !== undefined;
	const showTwilightScars =
		isEdit || Boolean(state.status.twilightScars?.trim());
	const showLongevitySection = showLongevityMod || showTwilightScars;
	const showCarriedVisLab =
		derived.vis.totalPawns > 0 ||
		derived.vis.shapeMaterialItems.length > 0 ||
		derived.vis.apparatusItems.length > 0;

	const sta = derived.characteristics.sta.effectiveScore;
	const enc = derived.combat.encumbrance;
	const pen = derived.totalPenalty;
	const qik = derived.characteristics.qik.effectiveScore;
	const per = derived.characteristics.per.effectiveScore;
	const int = derived.characteristics.int.effectiveScore;
	const h = derived.hermetic;

	return (
		<div class="arm-tab-stack">
			<MagicResistanceSection magicResistance={derived.magicResistance} />

			<section class="arm-card">
				<h2 class="arm-section-title">Magical arts</h2>
				<div class="arm-arts-grid">
					{renderArtColumn('Technique', TECHNIQUES)}
					{renderArtColumn('Form', FORMS_COL_1)}
					{renderArtColumn('Form', FORMS_COL_2)}
				</div>
			</section>

			<div class="arm-two-col">
				<section class="arm-card">
					<div class="arm-section-header">
						<h2 class="arm-section-title">Base casting totals</h2>
						<AuraControl
							auraRating={auraRating}
							auraType={auraType}
							realmAlignment={state.identity.realmAlignment}
							auraModifier={auraModifier}
							onAuraRatingChange={onAuraRatingChange}
							onAuraTypeChange={onAuraTypeChange}
						/>
					</div>

					<ul class="arm-formula-list">
						<li>
							<strong>Casting score:</strong> Te + Fo + Sta ({formatSigned(sta)}
							){enc > 0 ? ` − Enc (${enc})` : ' − Enc (0)'} + Aura (
							{formatSigned(auraModifier)})
							{pen !== 0 ? ` + Penalties (${formatSigned(pen)})` : ''}
						</li>
						<li>
							<strong>Formulaic:</strong> Casting Score + die
						</li>
						<li>
							<strong>Ritual:</strong> Casting Score + AL ({h.artesLiberales})
							+ Phil ({h.philosophiae}) + stress die
						</li>
						<li>
							<strong>Spontaneous (fatigue):</strong> (Casting Score + stress
							die) / 2
						</li>
						<li>
							<strong>Spontaneous (no fatigue):</strong> Casting Score / 5
						</li>
					</ul>

					<div class="arm-hermetic-totals">
						<div class="arm-total-row">
							<div>
								<div class="arm-total-name">Fast casting speed</div>
								<div class="arm-tiny arm-muted">
									Qik ({formatSigned(qik)}) + Finesse ({h.finesse}) + stress die
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.fastCastingSpeed)}
							</span>
						</div>

						<div class="arm-total-row">
							<div>
								<div class="arm-total-name">Determining effect</div>
								<div class="arm-tiny arm-muted">
									Per ({formatSigned(per)}) + Awareness ({h.awareness}) + die
									vs. 15 − mag
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.determiningEffect)}
							</span>
						</div>

						<div class="arm-total-row">
							<div>
								<div class="arm-total-name">Base targeting</div>
								<div class="arm-tiny arm-muted">
									Per ({formatSigned(per)}) + Finesse ({h.finesse}) + die
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.baseTargeting)}
							</span>
						</div>

						<div class="arm-total-row">
							<div>
								<div class="arm-total-name">Concentration</div>
								<div class="arm-tiny arm-muted">
									Sta ({formatSigned(sta)}) + Concentration ({h.concentration})
									+ die
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.concentrationTotal)}
							</span>
						</div>

						<div class="arm-total-row">
							<div>
								<div class="arm-total-name">Multiple casting</div>
								<div class="arm-tiny arm-muted">
									Int ({formatSigned(int)}) + Finesse ({h.finesse}) + stress die
									− spells vs. 9
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.multipleCasting)}
							</span>
						</div>
					</div>
				</section>

				<div class="arm-col-stack">
					<section class="arm-card">
						<h2 class="arm-section-title">Laboratory</h2>
						<div class="arm-total-row">
							<div>
								<div class="arm-total-name">Basic lab total</div>
								<div class="arm-tiny arm-muted">
									Int ({formatSigned(int)}) + Magic Theory ({h.magicTheory}) +
									Aura ({formatSigned(auraModifier)}) + Te + Fo
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.basicLabTotal + auraModifier)}
							</span>
						</div>
						{state.laboratory.trim() && (
							<div class="arm-note-block">
								<span class="arm-label">Linked laboratory</span>
								<div>
									<VaultLink
										linkRef={state.laboratory}
										sourcePath={sourcePath}
									/>
								</div>
							</div>
						)}
					</section>

					{showCarriedVisLab && (
						<section class="arm-card">
							<div class="arm-section-header">
								<h2 class="arm-section-title">Carried vis &amp; lab gear</h2>
								{derived.vis.totalPawns > 0 && (
									<span class="arm-pill arm-pill-minor">
										{derived.vis.totalPawns}{' '}
										{derived.vis.totalPawns === 1 ? 'pawn' : 'pawns'}
									</span>
								)}
							</div>
							{derived.vis.byArt.length > 0 && (
								<div class="arm-note-block">
									<span class="arm-label">Raw vis carried</span>
									<div class="arm-vis-grid">
										{derived.vis.byArt.map((group) => (
											<div key={group.art} class="arm-vis-group">
												<span class="arm-pill arm-pill-minor">
													{group.art}: {group.pawns}p
												</span>
												<span class="arm-tiny arm-muted">
													{group.items.map((item, idx) => (
														<span key={`${item.index}-${idx}`}>
															{idx > 0 ? ', ' : ''}
															<VaultLink
																linkRef={item.ref}
																sourcePath={sourcePath}
																displayLabel={
																	item.quantity > 1
																		? `${item.displayName} ×${item.quantity}`
																		: item.displayName
																}
															/>
														</span>
													))}
												</span>
											</div>
										))}
									</div>
								</div>
							)}
							{derived.vis.shapeMaterialItems.length > 0 && (
								<div class="arm-note-block">
									<span class="arm-label">Shape &amp; material bonuses</span>
									<div class="arm-vis-list">
										{derived.vis.shapeMaterialItems.map((item) => (
											<div key={item.index} class="arm-ability-cell">
												<VaultLink
													linkRef={item.ref}
													sourcePath={sourcePath}
													displayLabel={item.displayName}
												/>
												{item.bonuses.map((bonus) => (
													<span key={bonus} class="arm-pill arm-pill-subtle">
														{bonus}
													</span>
												))}
											</div>
										))}
									</div>
								</div>
							)}
							{derived.vis.apparatusItems.length > 0 && (
								<div class="arm-note-block">
									<span class="arm-label">Alchemical apparatus</span>
									<div class="arm-vis-list">
										{derived.vis.apparatusItems.map((item) => (
											<div key={item.index} class="arm-ability-cell">
												<VaultLink
													linkRef={item.ref}
													sourcePath={sourcePath}
													displayLabel={item.displayName}
												/>
												{item.quantity > 1 && (
													<span class="arm-tiny arm-muted">
														×{item.quantity}
													</span>
												)}
											</div>
										))}
									</div>
								</div>
							)}
						</section>
					)}

					{showLongevitySection && (
						<section class="arm-card">
							<h2 class="arm-section-title">Longevity ritual &amp; twilight</h2>
							{showLongevityMod && (
								<div class="arm-xp-row">
									<span class="arm-label">Aging roll modifier</span>
									{isEdit ? (
										<input
											type="number"
											class="arm-num-input"
											aria-label="Longevity ritual aging roll modifier"
											value={state.status.longevityRitualModifier ?? ''}
											placeholder="e.g. -6"
											onInput={(e) => {
												const text = (
													e.target as HTMLInputElement
												).value.trim();
												updateStatus({
													longevityRitualModifier:
														text === '' ? undefined : Number(text),
												});
											}}
										/>
									) : (
										<span class="arm-score-cell">
											{state.status.longevityRitualModifier !== undefined
												? formatSigned(state.status.longevityRitualModifier)
												: ''}
										</span>
									)}
								</div>
							)}
							{showTwilightScars && (
								<div class="arm-note-block">
									<span class="arm-label">Twilight scars</span>
									{isEdit ? (
										<textarea
											rows={3}
											class="arm-textarea"
											value={state.status.twilightScars ?? ''}
											placeholder="Optional twilight scars"
											onInput={(e) =>
												updateStatus({
													twilightScars:
														(e.target as HTMLTextAreaElement).value ||
														undefined,
												})
											}
										/>
									) : (
										<p class="arm-note-text arm-prewrap">
											{state.status.twilightScars}
										</p>
									)}
								</div>
							)}
						</section>
					)}
				</div>
			</div>
		</div>
	);
}
