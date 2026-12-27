import type { JSX } from 'preact';
import { formatSigned } from '../../domain/character/rules';
import {
	REALMS,
	type Realm,
	type RealmAlignment,
} from '../../domain/shared/types';

export interface AuraControlProps {
	auraRating: number;
	auraType: Realm;
	realmAlignment: RealmAlignment;
	auraModifier: number;
	onAuraRatingChange: (nextRating: number) => void;
	onAuraTypeChange: (nextType: Realm) => void;
}

/**
 * Transient session Aura strength (0–10) and Realm type selector shared across the Magic and Spells tabs.
 */
export function AuraControl({
	auraRating,
	auraType,
	realmAlignment,
	auraModifier,
	onAuraRatingChange,
	onAuraTypeChange,
}: AuraControlProps): JSX.Element {
	const summaryTitle =
		auraRating > 0
			? `Session aura (not saved) — ${realmAlignment} alignment in ${auraType} ${auraRating} aura: ${formatSigned(auraModifier)}`
			: `Session aura (not saved) — ${realmAlignment} alignment`;

	const modClass =
		auraModifier > 0
			? 'is-bonus'
			: auraModifier < 0
				? 'is-penalty'
				: '';

	return (
		<div class="arm-aura-control" title={summaryTitle}>
			<span class="arm-label">Aura</span>
			<button
				type="button"
				class="arm-icon-btn"
				aria-label="Decrease session aura"
				disabled={auraRating <= 0}
				onClick={() => onAuraRatingChange(Math.max(0, auraRating - 1))}
			>
				−
			</button>
			<span class="arm-tabular arm-aura-val">{auraRating}</span>
			<button
				type="button"
				class="arm-icon-btn"
				aria-label="Increase session aura"
				disabled={auraRating >= 10}
				onClick={() => onAuraRatingChange(Math.min(10, auraRating + 1))}
			>
				+
			</button>
			<select
				class="arm-compact-select arm-aura-select"
				aria-label="Aura type"
				value={auraType}
				onChange={(e) =>
					onAuraTypeChange((e.target as HTMLSelectElement).value as Realm)
				}
			>
				{REALMS.map((realm) => (
					<option key={realm} value={realm}>
						{realm}
					</option>
				))}
			</select>
			{auraRating > 0 && (
				<span
					class={`arm-tabular arm-aura-mod ${modClass}`}
					aria-label={`Aura modifier ${formatSigned(auraModifier)}`}
				>
					{formatSigned(auraModifier)}
				</span>
			)}
		</div>
	);
}
