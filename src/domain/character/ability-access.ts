import { getVirtueFlawAbilityAccessChoices } from '../../vault/frontmatter-parsers';
import type {
	AbilityAccessCategory,
	AbilityRef,
	FlawRef,
	ReferenceLookup,
	VirtueRef,
} from '../../vault/reference-types';
import { formatWikilink, wikilinkDisplayLabel } from '../../vault/wikilink';
import type {
	AbilityCategoryKey,
	GrantedAbilitySpec,
	VirtueEffectCallout,
} from './creation-types';
import type { AbilityEntry, DerivedVirtueFlaw } from './types';

const LEGACY_ACADEMIC_UNLOCKERS = new Set([
	'educated',
	'clerk',
	'magister in artibus',
	'privileged upbringing',
	'noble',
	'landed noble',
	'knight',
	'priest',
	'monk',
	'nun',
	'mendicant friar',
	'student of realm',
	'failed apprentice',
	'gentleman',
	'gentlewoman',
	'redcap',
]);

const LEGACY_MARTIAL_UNLOCKERS = new Set([
	'warrior',
	'knight',
	'mercenary captain',
	'man at arms',
	'privileged upbringing',
	'berserk',
	'noble',
	'landed noble',
	'custos',
]);

const LEGACY_ARCANE_UNLOCKERS = new Set([
	'arcane lore',
	'failed apprentice',
	'faerie friend',
	'magic sensitivity',
	'second sight',
	'redcap',
	'custos',
]);

export function normalizeAbilityAccessName(value: string): string {
	return wikilinkDisplayLabel(value)
		.trim()
		.toLowerCase()
		.replace(/[-–—]+/g, ' ')
		.replace(/\s+/g, ' ');
}

/**
 * Resolves a raw ability wikilink or name against the vault index, falling back to
 * its display alias when folder/basename differs from a local vault layout.
 */
export function resolveAbilityRefNote(
	rawRef: string,
	refs: ReferenceLookup,
): AbilityRef | undefined {
	const direct = refs.getAbility(rawRef);
	if (direct) {
		return direct;
	}
	const label = wikilinkDisplayLabel(rawRef).trim();
	return label ? refs.getAbility(label) : undefined;
}

/**
 * Builds a canonical Score 1 (5 XP) granted-ability specification from a frontmatter
 * `unlocks_abilities` wikilink or plain name.
 */
export function resolveCanonicalAbilityGrant(
	rawRef: string,
	sourceName: string,
	refs: ReferenceLookup,
): GrantedAbilitySpec {
	const resolved = resolveAbilityRefNote(rawRef, refs);
	if (resolved) {
		return {
			ref: formatWikilink(resolved.basename, resolved.name),
			displayName: resolved.name,
			key: resolved.path.toLowerCase(),
			xp: 5,
			sourceName,
		};
	}

	const displayName = wikilinkDisplayLabel(rawRef).trim() || rawRef.trim();
	const canonicalRef = /^\[\[[\s\S]+\]\]$/.test(rawRef.trim())
		? rawRef.trim()
		: formatWikilink(displayName);
	return {
		ref: canonicalRef,
		displayName,
		key: normalizeAbilityAccessName(displayName),
		xp: 5,
		sourceName,
	};
}

export interface AbilityAccessAccumulator {
	unlockedCategories: Set<AbilityCategoryKey>;
	unlockedAbilityKeys: Set<string>;
	unlockedAbilityNames: string[];
	unlockedAbilityNameSeen: Set<string>;
	grantedAbilities: GrantedAbilitySpec[];
	grantedAbilityKeys: Set<string>;
	callouts: VirtueEffectCallout[];
}

export function createAbilityAccessAccumulator(): AbilityAccessAccumulator {
	return {
		unlockedCategories: new Set<AbilityCategoryKey>(['General']),
		unlockedAbilityKeys: new Set<string>(),
		unlockedAbilityNames: [],
		unlockedAbilityNameSeen: new Set<string>(),
		grantedAbilities: [],
		grantedAbilityKeys: new Set<string>(),
		callouts: [],
	};
}

/**
 * Applies ability-category unlocks and specific granted abilities from a single
 * Virtue or Flaw onto the creation accumulator. Uses compendium frontmatter metadata
 * (`unlocks_ability_types`, `unlocks_abilities`, `unlocks_ability_types_note`)
 * whenever present, falling back to legacy name heuristics only when absent.
 */
export function collectTraitAbilityAccess(
	kind: 'virtue' | 'flaw',
	derived: DerivedVirtueFlaw,
	refNote: VirtueRef | FlawRef | undefined,
	refs: ReferenceLookup,
	acc: AbilityAccessAccumulator,
): void {
	if (refNote && refNote.unlocksAbilityTypes !== undefined) {
		const specificAbilities = refNote.unlocksAbilities ?? [];
		const hasSpecificAbilities = specificAbilities.length > 0;

		for (const rawAbRef of specificAbilities) {
			const grant = resolveCanonicalAbilityGrant(
				rawAbRef,
				derived.displayName,
				refs,
			);
			const nameKey = normalizeAbilityAccessName(grant.displayName);
			acc.unlockedAbilityKeys.add(grant.key);
			acc.unlockedAbilityKeys.add(nameKey);

			if (!acc.unlockedAbilityNameSeen.has(grant.key)) {
				acc.unlockedAbilityNameSeen.add(grant.key);
				acc.unlockedAbilityNames.push(grant.displayName);
			}
			if (!acc.grantedAbilityKeys.has(grant.key)) {
				acc.grantedAbilityKeys.add(grant.key);
				acc.grantedAbilities.push(grant);
				acc.callouts.push({
					sourceName: derived.displayName,
					kind,
					summary: `Grants ${grant.displayName} 1 (5 XP free)`,
				});
			}
		}

		if (derived.requiresAbilityAccessChoice) {
			if (derived.chosenAbilityAccess) {
				acc.unlockedCategories.add(derived.chosenAbilityAccess);
				acc.callouts.push({
					sourceName: derived.displayName,
					kind,
					summary: `Unlocks ${derived.chosenAbilityAccess} abilities`,
				});
			} else {
				acc.callouts.push({
					sourceName: derived.displayName,
					kind,
					summary: `Choose 1 ability category (${derived.availableAbilityAccessChoices.join(', ')})`,
				});
			}
			return;
		}

		const unlockedFromTrait: AbilityAccessCategory[] = [];
		for (const cat of refNote.unlocksAbilityTypes) {
			if (cat === 'Supernatural' && hasSpecificAbilities) {
				// Specific Supernatural abilities only — do not unlock the entire Supernatural category.
				continue;
			}
			acc.unlockedCategories.add(cat);
			unlockedFromTrait.push(cat);
		}

		if (unlockedFromTrait.length > 0) {
			const base = `Unlocks ${unlockedFromTrait.join(', ')} abilities`;
			const note = refNote.unlocksAbilityTypesNote;
			acc.callouts.push({
				sourceName: derived.displayName,
				kind,
				summary: note ? `${base} (${note})` : base,
			});
		}
		return;
	}

	// Legacy fallback for older compendiums / minimal homebrew notes lacking ability-access frontmatter.
	const name = normalizeAbilityAccessName(derived.displayName);
	const typesLower = derived.types.map((t) => normalizeAbilityAccessName(t));

	if (kind === 'virtue') {
		if (typesLower.includes('supernatural')) {
			acc.unlockedCategories.add('Supernatural');
		}
		if (LEGACY_ACADEMIC_UNLOCKERS.has(name)) {
			acc.unlockedCategories.add('Academic');
		}
		if (LEGACY_MARTIAL_UNLOCKERS.has(name)) {
			acc.unlockedCategories.add('Martial');
		}
		if (LEGACY_ARCANE_UNLOCKERS.has(name)) {
			acc.unlockedCategories.add('Arcane');
		}
	} else if (name === 'failed apprentice') {
		acc.unlockedCategories.add('Academic');
		acc.unlockedCategories.add('Arcane');
		acc.unlockedCategories.add('Martial');
	}
}

/**
 * Checks whether an ability matches any specifically unlocked Supernatural (or other)
 * Ability granted by the character's Virtues or Flaws.
 */
export function isSpecificAbilityUnlocked(
	ability: { name: string; path?: string },
	unlockedAbilityKeys: ReadonlySet<string> | undefined,
): boolean {
	if (!unlockedAbilityKeys || unlockedAbilityKeys.size === 0) {
		return false;
	}
	if (ability.path && unlockedAbilityKeys.has(ability.path.toLowerCase())) {
		return true;
	}
	return unlockedAbilityKeys.has(normalizeAbilityAccessName(ability.name));
}

/**
 * Non-destructively appends any specific abilities granted by a newly added Virtue
 * or Flaw at Score 1 (5 XP) if they are not already present on the character.
 * Intended for regular Sheet Edit Mode outside guided character creation.
 */
export function appendGrantedAbilities(
	abilities: readonly AbilityEntry[],
	refNote: VirtueRef | FlawRef | undefined,
	refs: ReferenceLookup,
): AbilityEntry[] {
	const granted = refNote?.unlocksAbilities;
	if (!granted || granted.length === 0) {
		return [...abilities];
	}

	const existingKeys = new Set<string>();
	for (const ab of abilities) {
		const resolved = resolveAbilityRefNote(ab.ref, refs);
		if (resolved) {
			existingKeys.add(resolved.path.toLowerCase());
			existingKeys.add(normalizeAbilityAccessName(resolved.name));
		}
		existingKeys.add(normalizeAbilityAccessName(ab.ref));
	}

	const additions: AbilityEntry[] = [];
	for (const rawAbRef of granted) {
		const spec = resolveCanonicalAbilityGrant(
			rawAbRef,
			refNote?.name ?? '',
			refs,
		);
		const nameKey = normalizeAbilityAccessName(spec.displayName);
		if (existingKeys.has(spec.key) || existingKeys.has(nameKey)) {
			continue;
		}
		existingKeys.add(spec.key);
		existingKeys.add(nameKey);
		additions.push({
			ref: spec.ref,
			xp: spec.xp,
		});
	}

	return additions.length > 0 ? [...abilities, ...additions] : [...abilities];
}

/**
 * Builds a concise picker subtitle fragment describing a Virtue/Flaw's ability access
 * or automatic Score 1 Supernatural Ability grant, or null when none applies.
 */
export function formatAbilityAccessSummary(
	ref: Pick<
		VirtueRef | FlawRef,
		'unlocksAbilityTypes' | 'unlocksAbilities' | 'unlocksAbilityTypesNote'
	>,
): string | null {
	const parts: string[] = [];
	const specific = ref.unlocksAbilities ?? [];
	if (specific.length > 0) {
		const names = specific.map((raw) => wikilinkDisplayLabel(raw));
		parts.push(`Grants ${names.map((n) => `${n} 1`).join(', ')}`);
	}

	const choices = getVirtueFlawAbilityAccessChoices(ref);
	if (choices.length > 1) {
		parts.push(`Unlocks ${choices.join(' / ')} (choose one)`);
	} else if (ref.unlocksAbilityTypes && ref.unlocksAbilityTypes.length > 0) {
		const types = ref.unlocksAbilityTypes.filter(
			(cat) => !(cat === 'Supernatural' && specific.length > 0),
		);
		if (types.length > 0) {
			parts.push(`Unlocks ${types.join(', ')}`);
		}
	}

	return parts.length > 0 ? parts.join(' · ') : null;
}
