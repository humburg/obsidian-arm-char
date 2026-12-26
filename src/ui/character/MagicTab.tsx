import type { JSX } from 'preact';
import { formatSigned } from '../../domain/character/rules';
import type {
	CharacterData,
	CharacterIdentity,
	DerivedCharacterSummary,
} from '../../domain/character/types';
import { FORMS, TECHNIQUES, type Art } from '../../domain/shared/types';
import type { SheetMode } from '../../settings/types';
import { VaultLink } from '../components/VaultLink';

export interface MagicTabProps {
	state: CharacterData;
	derived: DerivedCharacterSummary;
	mode: SheetMode;
	sourcePath: string;
	aura: number;
	onAuraChange: (nextAura: number) => void;
	onChange: (nextState: CharacterData) => void;
}

const FORMS_COL_1 = FORMS.slice(0, 5);
const FORMS_COL_2 = FORMS.slice(5, 10);

/**
 * Tab 3 (mirrors Page 3 of the official sheet, shown for Magi):
 * Hermetic identity, 3-column Magical Arts, Base Casting & Hermetic Totals, Lab & Longevity.
 */
export function MagicTab({
	state,
	derived,
	mode,
	sourcePath,
	aura,
	onAuraChange,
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

	const updateIdentity = (patch: Partial<CharacterIdentity>) => {
		onChange({
			...state,
			identity: {
				...state.identity,
				...patch,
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

	const hermeticItems: {
		key: string;
		label: string;
		value: string;
		isLink?: boolean;
		onEdit: (val: string) => void;
		placeholder?: string;
	}[] = [
		{
			key: 'sigil',
			label: "Wizard's sigil",
			value: state.identity.sigil,
			placeholder: 'Signature sensory effect',
			onEdit: (val) => updateIdentity({ sigil: val }),
		},
		{
			key: 'parens',
			label: 'Parens',
			value: state.identity.parens,
			isLink: true,
			placeholder: '[[Parens]]',
			onEdit: (val) => updateIdentity({ parens: val }),
		},
		{
			key: 'domusMagna',
			label: 'Domus Magna',
			value: state.identity.domusMagna ?? '',
			placeholder: 'Optional',
			onEdit: (val) => updateIdentity({ domusMagna: val || undefined }),
		},
		{
			key: 'covenantOfApprenticeship',
			label: 'Covenant of apprenticeship',
			value: state.identity.covenantOfApprenticeship ?? '',
			placeholder: 'Optional',
			onEdit: (val) =>
				updateIdentity({ covenantOfApprenticeship: val || undefined }),
		},
	];

	const visibleHermeticItems = isEdit
		? hermeticItems
		: hermeticItems.filter((item) => item.value.trim().length > 0);

	const showLongevityMod =
		isEdit || state.status.longevityRitualModifier !== undefined;
	const showTwilightScars =
		isEdit || Boolean(state.status.twilightScars?.trim());
	const showLongevitySection = showLongevityMod || showTwilightScars;

	const sta = derived.characteristics.sta.effectiveScore;
	const qik = derived.characteristics.qik.effectiveScore;
	const per = derived.characteristics.per.effectiveScore;
	const int = derived.characteristics.int.effectiveScore;
	const h = derived.hermetic;

	return (
		<div class="arm-tab-stack">
			{visibleHermeticItems.length > 0 && (
				<section class="arm-card">
					<h2 class="arm-section-title">Hermetic background</h2>
					<div class="arm-bio-grid">
						{visibleHermeticItems.map((item) => (
							<div key={item.key} class="arm-field">
								<span class="arm-label">{item.label}</span>
								{isEdit ? (
									<input
										type="text"
										value={item.value}
										placeholder={item.placeholder}
										onInput={(e) =>
											item.onEdit((e.target as HTMLInputElement).value)
										}
									/>
								) : item.isLink ? (
									<VaultLink linkRef={item.value} sourcePath={sourcePath} />
								) : (
									<span class="arm-field-value">{item.value}</span>
								)}
							</div>
						))}
					</div>
				</section>
			)}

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
						<div class="arm-aura-control" title="Session Magic Aura (not saved)">
							<span class="arm-label">Aura</span>
							<button
								type="button"
								class="arm-icon-btn"
								aria-label="Decrease session aura"
								onClick={() => onAuraChange(Math.max(-10, aura - 1))}
							>
								−
							</button>
							<span class="arm-tabular arm-aura-val">
								{formatSigned(aura)}
							</span>
							<button
								type="button"
								class="arm-icon-btn"
								aria-label="Increase session aura"
								onClick={() => onAuraChange(Math.min(10, aura + 1))}
							>
								+
							</button>
						</div>
					</div>

					<ul class="arm-formula-list">
						<li>
							<strong>Formulaic:</strong> Te + Fo + Sta ({formatSigned(sta)}) +
							Aura ({formatSigned(aura)}) + die
						</li>
						<li>
							<strong>Ritual:</strong> Te + Fo + Sta ({formatSigned(sta)}) +
							Aura ({formatSigned(aura)}) + AL ({h.artesLiberales}) + Phil (
							{h.philosophiae}) + die
						</li>
						<li>
							<strong>Spontaneous (fatigue):</strong> (Te + Fo + Sta + Aura +
							stress die) / 2
						</li>
						<li>
							<strong>Spontaneous (no fatigue):</strong> (Te + Fo + Sta + Aura)
							/ 5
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
								<div class="arm-total-name">Magic resistance</div>
								<div class="arm-tiny arm-muted">
									Parma Magica ({h.parmaMagica}) × 5 (+ Form)
								</div>
							</div>
							<span class="arm-score-badge">{h.magicResistance}</span>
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
									Aura ({formatSigned(aura)}) + Te + Fo
								</div>
							</div>
							<span class="arm-score-badge">
								{formatSigned(h.basicLabTotal + aura)}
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
