import type { LinkRef } from '../shared/types';
import type { WeaponRef } from '../../vault/reference-types';
import { wikilinkDisplayLabel } from '../../vault/wikilink';

const IRREGULAR_SINGULARS: Readonly<Record<string, string>> = {
	axes: 'axe',
	knives: 'knife',
	staves: 'staff',
	hooves: 'hoof',
	teeth: 'tooth',
};

const STOPWORDS = new Set([
	'a',
	'an',
	'the',
	'of',
	'in',
	'on',
	'at',
	'to',
	'with',
	'from',
	'for',
	'by',
	'vs',
	'versus',
	'against',
	'using',
	'use',
	'fighting',
	'combat',
]);

function singularizeWord(word: string): string {
	const irregular = IRREGULAR_SINGULARS[word];
	if (irregular) {
		return irregular;
	}
	if (word.length <= 3) {
		return word;
	}
	if (word.endsWith('knives')) {
		return `${word.slice(0, -6)}knife`;
	}
	if (word.endsWith('staves')) {
		return `${word.slice(0, -6)}staff`;
	}
	if (word.endsWith('axes')) {
		return word.slice(0, -1);
	}
	if (word.endsWith('ies') && word.length > 4) {
		return `${word.slice(0, -3)}y`;
	}
	if (/(?:shes|ches|sses|zes)$/.test(word) && word.length > 4) {
		return word.slice(0, -2);
	}
	if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) {
		return word.slice(0, -1);
	}
	return word;
}

function tokenizeNormalized(raw: string): string[] {
	const cleaned = wikilinkDisplayLabel(raw)
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
	if (!cleaned) {
		return [];
	}
	return cleaned
		.split(/\s+/)
		.filter(Boolean)
		.map(singularizeWord);
}

function tokenMatches(a: string, b: string): boolean {
	if (a === b) {
		return true;
	}
	if (a.endsWith('ing') && a.length >= 5) {
		const stem = a.slice(0, -3);
		if (b === stem || b === `${stem}e`) {
			return true;
		}
	}
	if (b.endsWith('ing') && b.length >= 5) {
		const stem = b.slice(0, -3);
		if (a === stem || a === `${stem}e`) {
			return true;
		}
	}
	return false;
}

function splitSpecialtyClauses(specialty: string): string[] {
	return wikilinkDisplayLabel(specialty)
		.split(/[,/;&]|\band\b/i)
		.map((part) => part.trim())
		.filter(Boolean);
}

function clauseMatchesWeapon(
	clauseTokens: readonly string[],
	weaponTokens: readonly string[],
): boolean {
	if (clauseTokens.length === 0 || weaponTokens.length === 0) {
		return false;
	}

	const meaningfulClause = clauseTokens.filter((t) => !STOPWORDS.has(t));
	if (meaningfulClause.length === 0) {
		return false;
	}

	const weaponCollapsed = weaponTokens.join('');
	const clauseCollapsed = clauseTokens.join('');
	const meaningfulCollapsed = meaningfulClause.join('');

	// 1. Exact or collapsed match (e.g. "longsword" <-> "Long Sword", "dodging" <-> "Dodge").
	if (
		clauseCollapsed === weaponCollapsed ||
		meaningfulCollapsed === weaponCollapsed ||
		(meaningfulClause.length === 1 &&
			weaponTokens.length === 1 &&
			tokenMatches(meaningfulClause[0]!, weaponTokens[0]!))
	) {
		return true;
	}

	// 2. Specialty is a broader weapon category contained in the weapon name
	//    (e.g. "shield" -> "Heater Shield", "sword" -> "Long Sword", "staff" -> "Quarterstaff").
	if (
		meaningfulClause.every((ct) =>
			weaponTokens.some((wt) => tokenMatches(ct, wt)),
		)
	) {
		return true;
	}
	if (
		meaningfulClause.length === 1 &&
		meaningfulCollapsed.length >= 3 &&
		weaponCollapsed.endsWith(meaningfulCollapsed)
	) {
		return true;
	}

	// 3. Full weapon name appears as a contiguous phrase or collapsed word inside a longer specialty
	//    (e.g. "Long Sword" inside "long sword (defending)" or "longsword (mounted)").
	if (clauseTokens.some((ct) => tokenMatches(ct, weaponCollapsed))) {
		return true;
	}
	for (let start = 0; start < clauseTokens.length; start++) {
		let joined = '';
		for (let end = start; end < clauseTokens.length; end++) {
			joined += clauseTokens[end]!;
			if (joined === weaponCollapsed) {
				return true;
			}
			if (joined.length >= weaponCollapsed.length) {
				break;
			}
		}
	}
	if (weaponTokens.length <= clauseTokens.length) {
		for (let start = 0; start <= clauseTokens.length - weaponTokens.length; start++) {
			let allMatch = true;
			for (let offset = 0; offset < weaponTokens.length; offset++) {
				if (!tokenMatches(clauseTokens[start + offset]!, weaponTokens[offset]!)) {
					allMatch = false;
					break;
				}
			}
			if (allMatch) {
				return true;
			}
		}
	}

	return false;
}

/**
 * Collects candidate weapon names (display name, basename, aliases, and link label)
 * used to guess whether a weapon qualifies for its Ability's speciality.
 */
export function collectWeaponCandidateNames(
	ref: LinkRef,
	weaponRef?: WeaponRef,
): string[] {
	const seen = new Set<string>();
	const names: string[] = [];
	const push = (value: string | undefined) => {
		const trimmed = value?.trim();
		if (!trimmed) {
			return;
		}
		const key = trimmed.toLowerCase();
		if (!seen.has(key)) {
			seen.add(key);
			names.push(trimmed);
		}
	};

	if (weaponRef) {
		push(weaponRef.name);
		push(weaponRef.basename.replace(/[-_]+/g, ' '));
		for (const alias of weaponRef.aliases) {
			push(alias);
		}
	}
	push(wikilinkDisplayLabel(ref).replace(/[-_]+/g, ' '));
	return names;
}

/**
 * Guesses whether a weapon matches an Ability's speciality text by comparing
 * normalized weapon candidate names against the speciality clauses.
 */
export function doesWeaponMatchSpecialty(
	weaponNames: readonly string[],
	specialty: string | undefined,
): boolean {
	if (!specialty || !specialty.trim() || weaponNames.length === 0) {
		return false;
	}

	const clauses = splitSpecialtyClauses(specialty)
		.map(tokenizeNormalized)
		.filter((tokens) => tokens.length > 0);
	if (clauses.length === 0) {
		return false;
	}

	const weaponTokenLists = weaponNames
		.map(tokenizeNormalized)
		.filter((tokens) => tokens.length > 0);

	for (const clauseTokens of clauses) {
		for (const weaponTokens of weaponTokenLists) {
			if (clauseMatchesWeapon(clauseTokens, weaponTokens)) {
				return true;
			}
		}
	}

	return false;
}

export interface ResolveWeaponSpecialtyOptions {
	entryApplySpecialty?: boolean;
	baseAbilityScore: number;
	abilitySpecialty?: string;
	weaponNames: readonly string[];
}

export interface ResolvedWeaponSpecialty {
	applySpecialty: boolean;
	isSpecialtyAuto: boolean;
	specialtyBonus: number;
}

/**
 * Resolves whether a weapon receives the +1 Ability speciality bonus.
 * Untrained abilities (score <= 0) never grant a speciality bonus.
 */
export function resolveWeaponSpecialty(
	options: ResolveWeaponSpecialtyOptions,
): ResolvedWeaponSpecialty {
	const isSpecialtyAuto = options.entryApplySpecialty === undefined;
	if (options.baseAbilityScore <= 0) {
		return {
			applySpecialty: false,
			isSpecialtyAuto,
			specialtyBonus: 0,
		};
	}

	const applySpecialty = isSpecialtyAuto
		? doesWeaponMatchSpecialty(options.weaponNames, options.abilitySpecialty)
		: Boolean(options.entryApplySpecialty);

	return {
		applySpecialty,
		isSpecialtyAuto,
		specialtyBonus: applySpecialty ? 1 : 0,
	};
}
