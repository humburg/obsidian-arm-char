export interface ParsedWikilink {
	raw: string;
	/** Link target without brackets, subpath, alias, or `.md` suffix. */
	target: string;
	/** Optional heading or block subpath (without leading `#`). */
	subpath: string | null;
	/** Optional display alias (without leading `|`). */
	alias: string | null;
}

/**
 * Parses an Obsidian wikilink (`[[Target#Heading|Alias]]`) or plain note name.
 */
export function parseWikilink(input: string): ParsedWikilink {
	const raw = input.trim();
	const bracketMatch = /^\[\[([\s\S]+?)\]\]$/.exec(raw);
	const inner = bracketMatch && bracketMatch[1] ? bracketMatch[1].trim() : raw;

	const pipeIdx = inner.indexOf('|');
	const beforePipe = pipeIdx === -1 ? inner : inner.slice(0, pipeIdx);
	const alias = pipeIdx === -1 ? null : inner.slice(pipeIdx + 1).trim() || null;

	const hashIdx = beforePipe.indexOf('#');
	const rawTarget = (
		hashIdx === -1 ? beforePipe : beforePipe.slice(0, hashIdx)
	).trim();
	const subpath =
		hashIdx === -1 ? null : beforePipe.slice(hashIdx + 1).trim() || null;

	const target = rawTarget.replace(/\.md$/i, '');

	return { raw, target, subpath, alias };
}

/**
 * Formats a note basename/path and optional display alias as a canonical wikilink.
 */
export function formatWikilink(target: string, alias?: string): string {
	const cleanTarget = target.trim().replace(/\.md$/i, '');
	if (alias && alias.trim().length > 0 && alias.trim() !== cleanTarget) {
		return `[[${cleanTarget}|${alias.trim()}]]`;
	}
	return `[[${cleanTarget}]]`;
}

/**
 * Extracts a human-readable display label from a wikilink or note name.
 */
export function wikilinkDisplayLabel(input: string): string {
	const parsed = parseWikilink(input);
	if (parsed.alias) {
		return parsed.alias;
	}
	const slashIdx = parsed.target.lastIndexOf('/');
	const basename =
		slashIdx === -1 ? parsed.target : parsed.target.slice(slashIdx + 1);
	return basename.replace(/-/g, ' ');
}

/**
 * Produces normalized lookup keys for matching a wikilink or plain name against indexed notes.
 */
export function lookupKeysForRef(input: string): string[] {
	const parsed = parseWikilink(input);
	const target = parsed.target.trim();
	if (!target) {
		return [];
	}

	const keys = new Set<string>();
	const lower = target.toLowerCase();
	keys.add(lower);

	const slashIdx = lower.lastIndexOf('/');
	if (slashIdx !== -1) {
		keys.add(lower.slice(slashIdx + 1));
	}

	const spaced = (slashIdx === -1 ? lower : lower.slice(slashIdx + 1)).replace(
		/-/g,
		' ',
	);
	keys.add(spaced);

	return Array.from(keys);
}
