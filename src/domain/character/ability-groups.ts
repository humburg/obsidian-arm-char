import type { AbilityRef, ReferenceLookup } from '../../vault/reference-types';
import {
	formatWikilink,
	parseWikilink,
	wikilinkDisplayLabel,
} from '../../vault/wikilink';

export interface AbilityGroupTemplate {
	/** Original canonical template name, e.g. "(Area) Lore" or "Craft (Type)". */
	templateName: string;
	/** Text before the bracketed placeholder, e.g. "" or "Craft " or "Enchanting ". */
	prefix: string;
	/** Text inside parentheses (trimmed), e.g. "Area", "Living Language", "Type", "Ability". */
	placeholder: string;
	/** Text after the bracketed placeholder, e.g. " Lore" or "". */
	suffix: string;
	/**
	 * Whether formatted names separate prefix and value with a colon
	 * (e.g. "Craft (Type)" + "Blacksmith" -> "Craft: Blacksmith",
	 * "Profession (Type)" + "Scribe" -> "Profession: Scribe").
	 */
	useColonSeparator: boolean;
}

const GROUP_TEMPLATE_REGEX = /^([^()]*)\(([^()]+)\)([^()]*)$/;

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizePlainText(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[-–—]+/g, ' ')
		.replace(/\s+/g, ' ');
}

/**
 * Strips parentheses from a template name so e.g. "(Area) Lore" becomes "Area Lore"
 * and "(Living Language)" becomes "Living Language".
 */
export function stripAbilityGroupParens(name: string): string {
	return name.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Parses an ability name containing a single parenthesized placeholder
 * (e.g. "(Area) Lore", "(Living Language)", "Craft (Type)", "Enchanting (Ability)")
 * into a structured template, or returns null for regular non-group abilities.
 */
export function parseAbilityGroupTemplate(
	name: string,
): AbilityGroupTemplate | null {
	const trimmed = name.trim();
	if (!trimmed) {
		return null;
	}
	const match = GROUP_TEMPLATE_REGEX.exec(trimmed);
	if (!match) {
		return null;
	}
	const prefix = match[1] ?? '';
	const placeholder = (match[2] ?? '').trim();
	const suffix = match[3] ?? '';
	if (!placeholder) {
		return null;
	}

	const useColonSeparator =
		prefix.trim().length > 0 &&
		suffix.trim().length === 0 &&
		placeholder.toLowerCase() === 'type';

	return {
		templateName: trimmed,
		prefix,
		placeholder,
		suffix,
		useColonSeparator,
	};
}

/**
 * Resolves the group template for an ability entry, preferring the indexed vault note's
 * canonical `name` and falling back to the wikilink display label when unindexed.
 */
export function resolveAbilityGroupTemplate(
	rawRef: string,
	refNote?: Pick<AbilityRef, 'name'>,
): AbilityGroupTemplate | null {
	if (refNote) {
		return parseAbilityGroupTemplate(refNote.name);
	}
	return parseAbilityGroupTemplate(wikilinkDisplayLabel(rawRef));
}

/**
 * Formats the display name of a group ability for a given variable value (`detail`).
 * Returns the original template name when `detail` is blank.
 */
export function formatGroupAbilityName(
	template: AbilityGroupTemplate,
	detail: string | undefined,
): string {
	const trimmed = (detail ?? '').trim();
	if (!trimmed) {
		return template.templateName;
	}
	if (template.useColonSeparator) {
		return `${template.prefix.trimEnd()}: ${trimmed}`;
	}
	return `${template.prefix}${trimmed}${template.suffix}`;
}

/**
 * Builds a canonical aliased wikilink pointing to the base group ability note while
 * carrying the formatted display name as its alias (e.g. `[[Area-Lore|Normandy Lore]]`).
 */
export function formatGroupAbilityRef(
	refNote: Pick<AbilityRef, 'path' | 'basename' | 'name'> | undefined,
	template: AbilityGroupTemplate,
	detail: string | undefined,
	fallbackRef?: string,
): string {
	const displayName = formatGroupAbilityName(template, detail);

	let target = refNote?.basename ?? '';
	let subpath: string | null = null;

	if (fallbackRef && fallbackRef.trim().length > 0) {
		const parsed = parseWikilink(fallbackRef);
		if (parsed.target) {
			if (!refNote) {
				target = parsed.target;
				subpath = parsed.subpath;
			} else {
				const targetLower = parsed.target.toLowerCase();
				const pathNoExtLower = refNote.path.replace(/\.md$/i, '').toLowerCase();
				const baseLower = refNote.basename.toLowerCase();
				if (targetLower === pathNoExtLower || targetLower === baseLower) {
					target = parsed.target;
					subpath = parsed.subpath;
				}
			}
		}
	}

	if (!target) {
		return formatWikilink(displayName);
	}

	const fullTarget = subpath ? `${target}#${subpath}` : target;
	return formatWikilink(fullTarget, displayName);
}

/**
 * Extracts the variable part (`detail`) from an aliased wikilink referencing a group ability
 * (supporting canonical display aliases like `[[Area-Lore|Normandy Lore]]`, `[[Living-Language|French]]`,
 * `[[Craft-Type|Craft: Blacksmith]]`, parenthesized `Craft (Blacksmith)`, and legacy
 * `Area Lore: Normandy` / `Living Language: French` formats).
 */
export function extractGroupAbilityValueFromRef(
	rawRef: string,
	template: AbilityGroupTemplate,
): string | undefined {
	const parsed = parseWikilink(rawRef);
	const alias = parsed.alias?.trim();
	if (!alias) {
		return undefined;
	}

	const aliasLower = alias.toLowerCase();
	const templateLower = template.templateName.toLowerCase();
	const plainBase = stripAbilityGroupParens(template.templateName);

	if (aliasLower === templateLower || aliasLower === plainBase.toLowerCase()) {
		return undefined;
	}

	const legacyColonMatch = new RegExp(
		`^${escapeRegExp(plainBase)}\\s*:\\s*(.+)$`,
		'i',
	).exec(alias);
	if (legacyColonMatch?.[1]?.trim()) {
		return legacyColonMatch[1].trim();
	}

	const hasPrefix = template.prefix.trim().length > 0;
	const hasSuffix = template.suffix.trim().length > 0;

	if (template.useColonSeparator) {
		const prefixEsc = escapeRegExp(template.prefix.trim());
		const colonMatch = new RegExp(`^${prefixEsc}\\s*:\\s*(.+)$`, 'i').exec(
			alias,
		);
		if (colonMatch?.[1]?.trim()) {
			return colonMatch[1].trim();
		}
		const parenMatch = new RegExp(`^${prefixEsc}\\s*\\((.+)\\)$`, 'i').exec(
			alias,
		);
		if (parenMatch?.[1]?.trim()) {
			const inner = parenMatch[1].trim();
			return inner.toLowerCase() === template.placeholder.toLowerCase()
				? undefined
				: inner;
		}
		const spaceMatch = new RegExp(`^${prefixEsc}\\s+(.+)$`, 'i').exec(alias);
		if (spaceMatch?.[1]?.trim()) {
			return spaceMatch[1].trim();
		}
	}

	if (hasPrefix || hasSuffix) {
		const prefixSep = /\s$/.test(template.prefix) ? '\\s+' : '\\s*';
		const suffixSep = /^\s/.test(template.suffix) ? '\\s+' : '\\s*';
		const pattern = new RegExp(
			`^${hasPrefix ? `${escapeRegExp(template.prefix.trim())}${prefixSep}` : ''}(.+?)${hasSuffix ? `${suffixSep}${escapeRegExp(template.suffix.trim())}` : ''}$`,
			'i',
		);
		const match = pattern.exec(alias);
		if (match?.[1]?.trim()) {
			return match[1].trim();
		}
	}

	return alias;
}

/**
 * Normalizes a group ability's variable value for case-insensitive identity comparison.
 */
export function normalizeAbilityDetailKey(detail: string | undefined): string {
	return (detail ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Returns a canonical lookup key for an ability instance:
 * - Non-group abilities: resolved note path (lowercase), or normalized display label.
 * - Group abilities: `<resolved note path>::<normalized detail>`, distinguishing multiple
 *   instances of the same group ability note (e.g. Normandy Lore vs Stonehenge Lore).
 */
export function getAbilityInstanceKey(
	rawRef: string,
	refs: ReferenceLookup,
	explicitDetail?: string,
): string {
	const resolved = refs.getAbility(rawRef);
	const template = resolveAbilityGroupTemplate(rawRef, resolved);
	if (resolved && template) {
		const detail =
			explicitDetail !== undefined
				? explicitDetail
				: extractGroupAbilityValueFromRef(rawRef, template);
		return `${resolved.path.toLowerCase()}::${normalizeAbilityDetailKey(detail)}`;
	}
	if (resolved) {
		return resolved.path.toLowerCase();
	}
	return normalizePlainText(wikilinkDisplayLabel(rawRef));
}

/**
 * Returns alternative normalized lookup keys for a specialized group ability
 * (canonical display name plus legacy colon/parenthesized formats) for matching
 * plain-text Virtue/Flaw targets such as "Area Lore: Normandy" or "Normandy Lore".
 */
export function getSpecializedGroupAbilityMatchKeys(
	template: AbilityGroupTemplate,
	detail: string,
): string[] {
	const trimmed = detail.trim();
	if (!trimmed) {
		return [];
	}
	const keys = new Set<string>();
	keys.add(formatGroupAbilityName(template, trimmed).toLowerCase());

	const plainBase = stripAbilityGroupParens(template.templateName).toLowerCase();
	const detailLower = trimmed.toLowerCase();
	keys.add(`${plainBase}: ${detailLower}`);

	if (template.useColonSeparator) {
		const prefixLower = template.prefix.trim().toLowerCase();
		keys.add(`${prefixLower} (${detailLower})`);
		keys.add(`${prefixLower} ${detailLower}`);
	}

	return Array.from(keys);
}

/**
 * Finds a vault group ability note by base name with or without parentheses
 * (e.g. "Living Language", "(Living Language)", "Area Lore", "(Area) Lore").
 */
export function findGroupAbilityNoteByBaseName(
	baseName: string,
	refs: ReferenceLookup,
): AbilityRef | undefined {
	const direct = refs.getAbility(baseName);
	if (direct) {
		return direct;
	}
	const target = normalizePlainText(stripAbilityGroupParens(baseName));
	if (!target) {
		return undefined;
	}
	return refs.listAbilities().find((ab) => {
		if (normalizePlainText(stripAbilityGroupParens(ab.name)) === target) {
			return true;
		}
		return ab.aliases.some(
			(alias) => normalizePlainText(stripAbilityGroupParens(alias)) === target,
		);
	});
}

const KNOWN_SPECIALIZED_GROUP_DEFAULTS: Readonly<
	Record<string, { baseName: string; detail: string }>
> = {
	latin: { baseName: 'Dead Language', detail: 'Latin' },
	'order of hermes lore': {
		baseName: 'Organization Lore',
		detail: 'Order of Hermes',
	},
};

/**
 * Resolves a raw ability name or wikilink to a canonical wikilink and optional group detail:
 * - Preserves existing group aliases on linked group ability notes.
 * - Maps well-known specialized ArM5 names ("Latin", "Order of Hermes Lore") to their
 *   compendium group notes ("(Dead Language)", "(Organization) Lore") when no standalone note exists.
 * - Maps legacy "<Base>: <Detail>" names (e.g. "Area Lore: Normandy") to their group note when indexed.
 */
export function resolveKnownGroupedAbilityRef(
	rawNameOrRef: string,
	refs: ReferenceLookup,
): { ref: string; detail?: string } {
	const trimmed = rawNameOrRef.trim();
	if (!trimmed) {
		return { ref: '' };
	}

	const direct = refs.getAbility(trimmed);
	if (direct) {
		const template = parseAbilityGroupTemplate(direct.name);
		if (template) {
			const detail = extractGroupAbilityValueFromRef(trimmed, template);
			return {
				ref: formatGroupAbilityRef(direct, template, detail, trimmed),
				...(detail ? { detail } : {}),
			};
		}
		return { ref: formatWikilink(direct.basename, direct.name) };
	}

	const label = wikilinkDisplayLabel(trimmed).trim();
	const normLabel = normalizePlainText(label);

	const known = KNOWN_SPECIALIZED_GROUP_DEFAULTS[normLabel];
	if (known) {
		const groupNote = findGroupAbilityNoteByBaseName(known.baseName, refs);
		const template = groupNote ? parseAbilityGroupTemplate(groupNote.name) : null;
		if (groupNote && template) {
			return {
				ref: formatGroupAbilityRef(groupNote, template, known.detail),
				detail: known.detail,
			};
		}
	}

	const colonIdx = label.indexOf(':');
	if (colonIdx > 0) {
		const basePart = label.slice(0, colonIdx).trim();
		const detailPart = label.slice(colonIdx + 1).trim();
		if (basePart && detailPart) {
			const groupNote = findGroupAbilityNoteByBaseName(basePart, refs);
			const template = groupNote
				? parseAbilityGroupTemplate(groupNote.name)
				: null;
			if (groupNote && template) {
				return {
					ref: formatGroupAbilityRef(groupNote, template, detailPart),
					detail: detailPart,
				};
			}
		}
	}

	const ref = /^\[\[[\s\S]+\]\]$/.test(trimmed)
		? trimmed
		: formatWikilink(trimmed);
	return { ref };
}
