import { FORMS, type Art, type Form } from '../shared/types';
import type {
	CombatModifierEntry,
	CombatModifierTarget,
	DerivedArt,
	DerivedCombatModifier,
	DerivedCombatSummary,
	DerivedFormSoak,
	DerivedSituationalSoakTrait,
	DerivedVirtueFlaw,
	VirtueFlawEntry,
} from './types';

export const TOUGH_SOAK_BONUS = 3;
export const BERSERK_ATTACK_BONUS = 2;
export const BERSERK_DEFENSE_PENALTY = 2;
export const BERSERK_SOAK_BONUS = 2;

export const COMBAT_MODIFIER_TARGET_OPTIONS: readonly {
	value: CombatModifierTarget;
	label: string;
	shortLabel: string;
}[] = [
	{ value: 'soak', label: 'Soak', shortLabel: 'Soak' },
	{ value: 'init', label: 'Init', shortLabel: 'Init' },
	{ value: 'attack', label: 'Attack', shortLabel: 'Atk' },
	{ value: 'defense', label: 'Defense', shortLabel: 'Dfn' },
	{ value: 'damage', label: 'Damage', shortLabel: 'Dam' },
];

export const COMBAT_MODIFIER_SHORT_LABELS: Record<CombatModifierTarget, string> =
	{
		soak: 'Soak',
		init: 'Init',
		attack: 'Atk',
		defense: 'Dfn',
		damage: 'Dam',
	};

/** Concise Ars Magica 5th Edition damage-source examples for each Hermetic Form. */
export const FORM_SOAK_EXAMPLES: Record<Form, string> = {
	Animal: 'Claws, bites, animal poisons',
	Aquam: 'Drowning, acid, scalding water, liquid poisons',
	Auram: 'Lightning, wind, suffocation, noxious gas',
	Corpus: 'Unarmed strikes, disease, bodily harm',
	Herbam: 'Wooden weapons, thorns, plant poisons',
	Ignem: 'Fire, heat, cold',
	Imaginem: 'Blinding light, deafening sound',
	Mentem: 'Mental assault',
	Terram: 'Metal weapons, falling, stone',
	Vim: 'Raw magical damage',
};

function normalizeTraitName(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[-–—]+/g, ' ')
		.replace(/\s+/g, ' ');
}

function formatSignedValue(value: number): string {
	return value > 0 ? `+${value}` : String(value);
}

function formatAddedTerm(label: string, amount: number): string {
	return amount >= 0
		? `+ ${label} ${amount}`
		: `− ${label} ${Math.abs(amount)}`;
}

export interface ComputeSoakInput {
	sta: number;
	armorProtection: number;
	arts: Record<Art, DerivedArt>;
	virtues: readonly DerivedVirtueFlaw[];
	virtueEntries: readonly VirtueFlawEntry[];
	customModifiers: readonly CombatModifierEntry[];
	berserkRequested: boolean;
}

export interface ComputedSoakSummary {
	soak: number;
	permanentSoak: number;
	virtueSoakBonus: number;
	customPermanentSoakBonus: number;
	activeSituationalSoakBonus: number;
	hasBerserk: boolean;
	berserkActive: boolean;
	berserkAttackBonus: number;
	berserkDefensePenalty: number;
	berserkSoakBonus: number;
	initModifier: number;
	attackModifier: number;
	defenseModifier: number;
	damageModifier: number;
	combatModifiers: DerivedCombatModifier[];
	soakModifiers: DerivedCombatModifier[];
	situationalSoakTraits: DerivedSituationalSoakTrait[];
	formSoaks: DerivedFormSoak[];
	formSoakByForm: Record<Form, DerivedFormSoak>;
}

/**
 * Computes permanent and active situational combat modifiers (Soak, Init, Attack, Defense, Damage),
 * Berserk combat modifiers, situational Virtue callouts, and sorted Magus Form Soak entries (⌊Form / 5⌋).
 */
export function computeSoakSummary(
	input: ComputeSoakInput,
): ComputedSoakSummary {
	const {
		sta,
		armorProtection,
		arts,
		virtues,
		virtueEntries,
		customModifiers,
		berserkRequested,
	} = input;

	const combatModifiers: DerivedCombatModifier[] = [];
	const soakModifiers: DerivedCombatModifier[] = [];
	const situationalSoakTraits: DerivedSituationalSoakTrait[] = [];
	let hasTough = false;
	let hasBerserk = false;
	let virtueSoakBonus = 0;

	for (let i = 0; i < virtues.length; i++) {
		const derived = virtues[i];
		const raw = virtueEntries[i];
		if (!derived || !raw) {
			continue;
		}
		const name = normalizeTraitName(derived.displayName);
		if (name === 'tough') {
			if (!hasTough) {
				hasTough = true;
				virtueSoakBonus += TOUGH_SOAK_BONUS;
				const mod: DerivedCombatModifier = {
					source: 'virtue',
					label: derived.displayName,
					target: 'soak',
					bonus: TOUGH_SOAK_BONUS,
					permanent: true,
					active: true,
				};
				combatModifiers.push(mod);
				soakModifiers.push(mod);
			}
		} else if (name === 'berserk') {
			hasBerserk = true;
		} else if (
			name.startsWith('greater immunity') ||
			name.startsWith('lesser immunity')
		) {
			const target = (
				derived.targetDisplayLabel ??
				raw.target ??
				''
			).trim();
			situationalSoakTraits.push({
				label: target
					? `${derived.displayName}: ${target}`
					: derived.displayName,
				detail: 'Immune to specified damage source',
			});
		}
	}

	let customPermanentSoakBonus = 0;
	let customActiveSituationalSoakBonus = 0;
	let initModifier = 0;
	let attackModifier = 0;
	let defenseModifier = 0;
	let damageModifier = 0;

	for (let index = 0; index < customModifiers.length; index++) {
		const entry = customModifiers[index];
		if (!entry) {
			continue;
		}
		const bonus = Number.isFinite(entry.bonus) ? Math.trunc(entry.bonus) : 0;
		const permanent = entry.permanent;
		const active = permanent ? true : Boolean(entry.active);
		const label = entry.label.trim() || 'Custom modifier';
		const mod: DerivedCombatModifier = {
			source: 'custom',
			index,
			label,
			target: entry.target,
			bonus,
			permanent,
			active,
			...(entry.notes ? { notes: entry.notes } : {}),
		};
		combatModifiers.push(mod);

		if (entry.target === 'soak') {
			soakModifiers.push(mod);
			if (permanent) {
				customPermanentSoakBonus += bonus;
			} else if (active) {
				customActiveSituationalSoakBonus += bonus;
			}
		} else if (active) {
			if (entry.target === 'init') {
				initModifier += bonus;
			} else if (entry.target === 'attack') {
				attackModifier += bonus;
			} else if (entry.target === 'defense') {
				defenseModifier += bonus;
			} else if (entry.target === 'damage') {
				damageModifier += bonus;
			}
		}
	}

	const berserkActive = hasBerserk && berserkRequested;
	const berserkSoakBonus = berserkActive ? BERSERK_SOAK_BONUS : 0;
	const berserkAttackBonus = berserkActive ? BERSERK_ATTACK_BONUS : 0;
	const berserkDefensePenalty = berserkActive ? BERSERK_DEFENSE_PENALTY : 0;
	const activeSituationalSoakBonus =
		customActiveSituationalSoakBonus + berserkSoakBonus;

	const permanentSoak =
		sta + armorProtection + virtueSoakBonus + customPermanentSoakBonus;
	const soak = permanentSoak + activeSituationalSoakBonus;

	const formSoakByForm = {} as Record<Form, DerivedFormSoak>;
	const formSoaks: DerivedFormSoak[] = [];
	for (const form of FORMS) {
		const formScore = arts[form].effectiveScore;
		const bonus = Math.max(0, Math.floor(formScore / 5));
		const entry: DerivedFormSoak = {
			form,
			formScore,
			bonus,
			total: soak + bonus,
		};
		formSoakByForm[form] = entry;
		formSoaks.push(entry);
	}

	formSoaks.sort(
		(a, b) =>
			b.bonus - a.bonus ||
			b.formScore - a.formScore ||
			a.form.localeCompare(b.form),
	);

	return {
		soak,
		permanentSoak,
		virtueSoakBonus,
		customPermanentSoakBonus,
		activeSituationalSoakBonus,
		hasBerserk,
		berserkActive,
		berserkAttackBonus,
		berserkDefensePenalty,
		berserkSoakBonus,
		initModifier,
		attackModifier,
		defenseModifier,
		damageModifier,
		combatModifiers,
		soakModifiers,
		situationalSoakTraits,
		formSoaks,
		formSoakByForm,
	};
}

/**
 * Formats the compact breakdown line displayed inside the Combat summary Soak tile.
 */
export function formatSoakSubtext(
	sta: number,
	combat: DerivedCombatSummary,
): string {
	const parts: string[] = [
		`Sta ${formatSignedValue(sta)}`,
		`+ Armor ${combat.armorProtection}`,
	];

	const activeExtras: Array<{ label: string; bonus: number }> = [];
	for (const mod of combat.soakModifiers) {
		if (mod.active && mod.bonus !== 0) {
			activeExtras.push({ label: mod.label, bonus: mod.bonus });
		}
	}
	if (combat.berserkActive) {
		activeExtras.push({ label: 'Berserk', bonus: combat.berserkSoakBonus });
	}

	if (activeExtras.length === 1 && activeExtras[0]) {
		parts.push(formatAddedTerm(activeExtras[0].label, activeExtras[0].bonus));
	} else if (activeExtras.length > 1) {
		const sum = activeExtras.reduce((acc, item) => acc + item.bonus, 0);
		if (sum !== 0) {
			parts.push(formatAddedTerm('Mod', sum));
		}
	}

	return parts.join(' ');
}

/**
 * Formats a full itemized Soak tooltip listing Stamina, Armor, and every active modifier.
 */
export function formatSoakTooltip(
	sta: number,
	combat: DerivedCombatSummary,
	hint?: string,
): string {
	const parts: string[] = [
		`Stamina ${formatSignedValue(sta)}`,
		`+ Armor ${combat.armorProtection}`,
	];

	for (const mod of combat.soakModifiers) {
		if (mod.active && mod.bonus !== 0) {
			parts.push(formatAddedTerm(mod.label, mod.bonus));
		}
	}
	if (combat.berserkActive) {
		parts.push(formatAddedTerm('Berserk', combat.berserkSoakBonus));
	}

	const equation = `${parts.join(' ')} = ${formatSignedValue(combat.soak)}`;
	return hint ? `${equation} · ${hint}` : equation;
}
