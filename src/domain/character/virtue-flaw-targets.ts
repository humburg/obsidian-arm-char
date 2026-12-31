import type {
	FlawRef,
	ReferenceLookup,
	VirtueFlawTargetKind,
	VirtueRef,
} from '../../vault/reference-types';
import {
	formatWikilink,
	lookupKeysForRef,
	wikilinkDisplayLabel,
} from '../../vault/wikilink';
import {
	FORMS,
	TECHNIQUES,
	type Art,
	type CharacteristicKey,
} from '../shared/types';
import {
	extractGroupAbilityValueFromRef,
	formatGroupAbilityName,
	formatGroupAbilityRef,
	getAbilityInstanceKey,
	parseAbilityGroupTemplate,
} from './ability-groups';
import type { DerivedAbility } from './types';

export interface VirtueFlawTargetSpec {
	targetKind: VirtueFlawTargetKind;
	requiresTarget: boolean;
}

export interface TargetKindMeta {
	label: string;
	placeholder: string;
	missingLabel: string;
}

export interface TargetOption {
	value: string;
	label: string;
}

export interface AbilityTargetGroups {
	characterOptions: TargetOption[];
	vaultOptions: TargetOption[];
}

export interface MatchedTargetValue {
	selectedValue: string;
	fallbackOption?: TargetOption;
}

export const TARGET_KIND_META: Record<VirtueFlawTargetKind, TargetKindMeta> = {
	art: {
		label: 'Art',
		placeholder: 'Select art...',
		missingLabel: 'Select art',
	},
	technique: {
		label: 'Technique',
		placeholder: 'Select technique...',
		missingLabel: 'Select technique',
	},
	form: {
		label: 'Form',
		placeholder: 'Select form...',
		missingLabel: 'Select form',
	},
	ability: {
		label: 'Ability',
		placeholder: 'Select ability...',
		missingLabel: 'Select ability',
	},
	characteristic: {
		label: 'Characteristic',
		placeholder: 'Select characteristic...',
		missingLabel: 'Select characteristic',
	},
	text: {
		label: 'Target',
		placeholder: 'Target (optional)',
		missingLabel: '',
	},
};

const CHARACTERISTIC_CHOICES: readonly {
	key: CharacteristicKey;
	label: string;
	abbr: string;
}[] = [
	{ key: 'int', label: 'Intelligence', abbr: 'Int' },
	{ key: 'per', label: 'Perception', abbr: 'Per' },
	{ key: 'str', label: 'Strength', abbr: 'Str' },
	{ key: 'sta', label: 'Stamina', abbr: 'Sta' },
	{ key: 'pre', label: 'Presence', abbr: 'Pre' },
	{ key: 'com', label: 'Communication', abbr: 'Com' },
	{ key: 'dex', label: 'Dexterity', abbr: 'Dex' },
	{ key: 'qik', label: 'Quickness', abbr: 'Qik' },
];

export const CHARACTERISTIC_TARGET_OPTIONS: readonly TargetOption[] =
	CHARACTERISTIC_CHOICES.map((c) => ({ value: c.label, label: c.label }));

const ALL_ARTS_LIST: readonly Art[] = [...TECHNIQUES, ...FORMS];

const TECHNIQUE_NAMES = new Set([
	'deficient technique',
	'affinity with technique',
	'affinity with a technique',
	'puissant technique',
	'puissant a technique',
	'deft technique',
]);

const FORM_NAMES = new Set([
	'deft form',
	'deficient form',
	'affinity with form',
	'affinity with a form',
	'puissant form',
	'puissant a form',
]);

const ART_NAMES = new Set([
	'affinity with art',
	'affinity with an art',
	'puissant art',
	'puissant an art',
	'deficient art',
	'deficient an art',
]);

const ABILITY_NAMES = new Set([
	'affinity with ability',
	'affinity with an ability',
	'puissant ability',
	'puissant an ability',
	'deficient ability',
	'deficient an ability',
]);

const CHARACTERISTIC_NAMES = new Set([
	'great characteristic',
	'great a characteristic',
	'poor characteristic',
	'poor a characteristic',
	'improved characteristic',
	'decreased characteristic',
]);

const PLACEHOLDER_REGEX =
	/(?:\(|\[)\s*(?:an?\s+)?(art|technique|form|ability|characteristic)\s*(?:\)|\])/i;

function normalizeCandidate(value: string): string {
	return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function detectTargetKindFromName(
	rawName: string,
): VirtueFlawTargetKind | null {
	const normalized = normalizeCandidate(rawName);
	if (!normalized) {
		return null;
	}

	const placeholderMatch = PLACEHOLDER_REGEX.exec(normalized);
	if (placeholderMatch?.[1]) {
		const token = placeholderMatch[1].toLowerCase();
		if (
			token === 'art' ||
			token === 'technique' ||
			token === 'form' ||
			token === 'ability' ||
			token === 'characteristic'
		) {
			return token;
		}
	}

	if (TECHNIQUE_NAMES.has(normalized)) {
		return 'technique';
	}
	if (FORM_NAMES.has(normalized)) {
		return 'form';
	}
	if (ART_NAMES.has(normalized)) {
		return 'art';
	}
	if (ABILITY_NAMES.has(normalized)) {
		return 'ability';
	}
	if (CHARACTERISTIC_NAMES.has(normalized)) {
		return 'characteristic';
	}

	return null;
}

/**
 * Determines which target input/dropdown a Virtue or Flaw expects, checking explicit
 * frontmatter metadata first and falling back to standard Ars Magica 5th Edition names.
 */
export function resolveVirtueFlawTargetSpec(
	displayName: string,
	refNote?: VirtueRef | FlawRef,
): VirtueFlawTargetSpec {
	if (refNote?.targetType) {
		return {
			targetKind: refNote.targetType,
			requiresTarget: refNote.targetType !== 'text',
		};
	}

	const candidates: string[] = [displayName];
	if (refNote) {
		candidates.push(
			refNote.name,
			refNote.basename.replace(/-/g, ' '),
			...refNote.aliases,
		);
	}

	for (const candidate of candidates) {
		const detected = detectTargetKindFromName(candidate);
		if (detected) {
			return {
				targetKind: detected,
				requiresTarget: true,
			};
		}
	}

	return {
		targetKind: 'text',
		requiresTarget: false,
	};
}

export function isExplicitWikilink(value: string): boolean {
	return /^\[\[[\s\S]+\]\]$/.test(value.trim());
}

export function matchCanonicalArt(value: string): Art | null {
	const lower = wikilinkDisplayLabel(value).trim().toLowerCase();
	if (!lower) {
		return null;
	}
	for (const art of ALL_ARTS_LIST) {
		if (art.toLowerCase() === lower) {
			return art;
		}
	}
	return null;
}

export function matchCanonicalCharacteristicKey(
	value: string,
): CharacteristicKey | null {
	const lower = wikilinkDisplayLabel(value).trim().toLowerCase();
	if (!lower) {
		return null;
	}
	for (const c of CHARACTERISTIC_CHOICES) {
		if (
			c.label.toLowerCase() === lower ||
			c.key === lower ||
			c.abbr.toLowerCase() === lower
		) {
			return c.key;
		}
	}
	return null;
}

export function matchCanonicalCharacteristic(value: string): string | null {
	const key = matchCanonicalCharacteristicKey(value);
	if (!key) {
		return null;
	}
	return CHARACTERISTIC_CHOICES.find((c) => c.key === key)?.label ?? null;
}

/**
 * Resolves the human-readable label and optional wikilink reference for displaying a Virtue/Flaw target.
 */
export function resolveTargetPresentation(
	rawTarget: string | undefined,
	targetKind: VirtueFlawTargetKind,
	refs: ReferenceLookup,
): { displayLabel?: string; linkRef?: string } {
	if (!rawTarget || rawTarget.trim().length === 0) {
		return {};
	}

	const trimmed = rawTarget.trim();

	if (targetKind === 'ability') {
		const resolved = refs.getAbility(trimmed);
		if (resolved) {
			const template = parseAbilityGroupTemplate(resolved.name);
			const detail = template
				? extractGroupAbilityValueFromRef(trimmed, template)
				: undefined;
			if (template && detail) {
				return {
					displayLabel: formatGroupAbilityName(template, detail),
					linkRef: formatGroupAbilityRef(resolved, template, detail, trimmed),
				};
			}
			return {
				displayLabel: resolved.name,
				linkRef: formatWikilink(resolved.basename, resolved.name),
			};
		}
		if (isExplicitWikilink(trimmed)) {
			return {
				displayLabel: wikilinkDisplayLabel(trimmed),
				linkRef: trimmed,
			};
		}
		return {
			displayLabel: trimmed,
			linkRef: formatWikilink(trimmed),
		};
	}

	if (isExplicitWikilink(trimmed)) {
		return {
			displayLabel: wikilinkDisplayLabel(trimmed),
			linkRef: trimmed,
		};
	}

	if (
		targetKind === 'art' ||
		targetKind === 'technique' ||
		targetKind === 'form'
	) {
		return { displayLabel: matchCanonicalArt(trimmed) ?? trimmed };
	}

	if (targetKind === 'characteristic') {
		return { displayLabel: matchCanonicalCharacteristic(trimmed) ?? trimmed };
	}

	return { displayLabel: trimmed };
}

/**
 * Builds deduplicated Ability dropdown options grouped by the character's own Abilities first,
 * followed by all remaining vault-indexed Abilities.
 */
export function buildAbilityTargetGroups(
	characterAbilities: readonly DerivedAbility[],
	refs: ReferenceLookup,
): AbilityTargetGroups {
	const seenGenericPaths = new Set<string>();
	const seenInstanceKeys = new Set<string>();
	const seenKeys = new Set<string>();
	const characterOptions: TargetOption[] = [];

	for (const ab of characterAbilities) {
		const refNote = refs.getAbility(ab.ref);
		const template =
			ab.groupTemplate ??
			(refNote ? parseAbilityGroupTemplate(refNote.name) : null);
		const rawDetail =
			ab.detail !== undefined
				? ab.detail
				: template
					? extractGroupAbilityValueFromRef(ab.ref, template)
					: undefined;
		const trimmedDetail = rawDetail?.trim();

		if (template && trimmedDetail) {
			const label = formatGroupAbilityName(template, trimmedDetail);
			const value = refNote
				? formatGroupAbilityRef(refNote, template, trimmedDetail, ab.ref)
				: isExplicitWikilink(ab.ref)
					? ab.ref.trim()
					: formatWikilink(label);
			const instanceKey = getAbilityInstanceKey(value, refs, trimmedDetail);
			const nameKey = label.trim().toLowerCase();

			if (seenInstanceKeys.has(instanceKey) || seenKeys.has(nameKey)) {
				continue;
			}
			seenInstanceKeys.add(instanceKey);
			seenKeys.add(nameKey);
			characterOptions.push({ value, label });
			continue;
		}

		const value = refNote
			? formatWikilink(refNote.basename, refNote.name)
			: isExplicitWikilink(ab.ref)
				? ab.ref.trim()
				: formatWikilink(ab.ref);
		const label = refNote?.name ?? ab.displayName;
		const pathKey = refNote?.path.toLowerCase();
		const instanceKey = getAbilityInstanceKey(value, refs, '');
		const nameKey = label.trim().toLowerCase();

		if (
			(pathKey && seenGenericPaths.has(pathKey)) ||
			seenInstanceKeys.has(instanceKey) ||
			seenKeys.has(nameKey)
		) {
			continue;
		}

		if (pathKey) {
			seenGenericPaths.add(pathKey);
		}
		seenInstanceKeys.add(instanceKey);
		seenKeys.add(nameKey);
		if (refNote) {
			seenKeys.add(refNote.basename.toLowerCase());
		}
		for (const key of lookupKeysForRef(ab.ref)) {
			seenKeys.add(key);
		}

		characterOptions.push({ value, label });
	}

	const vaultOptions: TargetOption[] = [];
	for (const note of refs.listAbilities()) {
		const pathKey = note.path.toLowerCase();
		const nameKey = note.name.trim().toLowerCase();
		const baseKey = note.basename.toLowerCase();
		if (
			seenGenericPaths.has(pathKey) ||
			seenKeys.has(nameKey) ||
			seenKeys.has(baseKey)
		) {
			continue;
		}
		seenGenericPaths.add(pathKey);
		seenKeys.add(nameKey);
		seenKeys.add(baseKey);
		vaultOptions.push({
			value: formatWikilink(note.basename, note.name),
			label: note.name,
		});
	}

	return { characterOptions, vaultOptions };
}

/**
 * Matches a persisted target string (including legacy plain-text or case/abbreviation variants)
 * against a dropdown's option list, returning a preserved fallback option when no standard option matches.
 */
export function matchTargetOptionValue(
	rawTarget: string | undefined,
	targetKind: VirtueFlawTargetKind,
	options: readonly TargetOption[],
	refs: ReferenceLookup,
): MatchedTargetValue {
	if (!rawTarget || rawTarget.trim().length === 0) {
		return { selectedValue: '' };
	}

	const trimmed = rawTarget.trim();

	const exact = options.find((opt) => opt.value === trimmed);
	if (exact) {
		return { selectedValue: exact.value };
	}

	if (
		targetKind === 'art' ||
		targetKind === 'technique' ||
		targetKind === 'form'
	) {
		const canonical = matchCanonicalArt(trimmed);
		if (canonical) {
			const match = options.find((opt) => opt.value === canonical);
			if (match) {
				return { selectedValue: match.value };
			}
		}
	} else if (targetKind === 'characteristic') {
		const canonical = matchCanonicalCharacteristic(trimmed);
		if (canonical) {
			const match = options.find((opt) => opt.value === canonical);
			if (match) {
				return { selectedValue: match.value };
			}
		}
	} else if (targetKind === 'ability') {
		const resolvedTarget = refs.getAbility(trimmed);
		const targetTemplate = resolvedTarget
			? parseAbilityGroupTemplate(resolvedTarget.name)
			: null;
		const targetDetail = targetTemplate
			? extractGroupAbilityValueFromRef(trimmed, targetTemplate)
			: undefined;

		if (resolvedTarget && targetTemplate) {
			const targetInstanceKey = getAbilityInstanceKey(
				trimmed,
				refs,
				targetDetail ?? '',
			);
			const targetDisplay = formatGroupAbilityName(
				targetTemplate,
				targetDetail,
			);
			const targetDisplayLower = targetDisplay.toLowerCase();
			const byInstance = options.find(
				(opt) =>
					getAbilityInstanceKey(opt.value, refs) === targetInstanceKey ||
					opt.label.trim().toLowerCase() === targetDisplayLower,
			);
			if (byInstance) {
				return { selectedValue: byInstance.value };
			}
			return {
				selectedValue: trimmed,
				fallbackOption: {
					value: trimmed,
					label: targetDisplay,
				},
			};
		}

		if (resolvedTarget) {
			const byPath = options.find(
				(opt) => refs.getAbility(opt.value)?.path === resolvedTarget.path,
			);
			if (byPath) {
				return { selectedValue: byPath.value };
			}
		}

		const targetLabel = wikilinkDisplayLabel(trimmed).trim().toLowerCase();
		const targetKeys = new Set(lookupKeysForRef(trimmed));
		const byName = options.find((opt) => {
			if (opt.label.trim().toLowerCase() === targetLabel) {
				return true;
			}
			const optNote = refs.getAbility(opt.value);
			const optTemplate = optNote
				? parseAbilityGroupTemplate(optNote.name)
				: null;
			if (
				optTemplate &&
				extractGroupAbilityValueFromRef(opt.value, optTemplate)
			) {
				return false;
			}
			return lookupKeysForRef(opt.value).some((k) => targetKeys.has(k));
		});
		if (byName) {
			return { selectedValue: byName.value };
		}
	}

	return {
		selectedValue: trimmed,
		fallbackOption: {
			value: trimmed,
			label: wikilinkDisplayLabel(trimmed),
		},
	};
}
