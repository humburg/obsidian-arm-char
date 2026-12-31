import type { BaseReferenceNote } from './reference-types';
import { formatWikilink, parseWikilink } from './wikilink';

/**
 * Returns true when a parsed wikilink target contains a folder path separator (`/` or `\`).
 */
export function isPathQualifiedRef(ref: string): boolean {
	const parsed = parseWikilink(ref);
	return /[/\\]/.test(parsed.target);
}

/**
 * Normalizes a wikilink target or vault path for case-insensitive path comparison.
 */
export function normalizeLookupPath(rawPath: string): string {
	return rawPath
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '')
		.replace(/\.md$/i, '')
		.toLowerCase();
}

/**
 * Finds a note matching a path-qualified target by exact path or trailing path suffix.
 */
export function findNoteByPath<
	T extends Pick<BaseReferenceNote, 'path'>,
>(notes: Iterable<T>, rawTarget: string): T | undefined {
	const targetLower = normalizeLookupPath(rawTarget);
	if (!targetLower) {
		return undefined;
	}
	const suffix = `/${targetLower}`;
	for (const note of notes) {
		const pathNoExt = normalizeLookupPath(note.path);
		if (pathNoExt === targetLower || pathNoExt.endsWith(suffix)) {
			return note;
		}
	}
	return undefined;
}

/**
 * Formats a wikilink for a reference note, using the vault-relative path (without `.md`)
 * when multiple indexed notes share the same basename (e.g. Crossbow, Knife).
 */
export function formatDisambiguatedWikilink(
	note: Pick<BaseReferenceNote, 'path' | 'basename' | 'name'>,
	basenameCounts: ReadonlyMap<string, number>,
): string {
	const count = basenameCounts.get(note.basename.toLowerCase()) ?? 0;
	const target =
		count > 1 ? note.path.replace(/\\/g, '/').replace(/\.md$/i, '') : note.basename;
	return formatWikilink(target, note.name);
}
