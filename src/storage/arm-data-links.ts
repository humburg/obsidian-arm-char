import { findArmDataBlock } from './markdown-codec';

export interface LinkReplaceResult {
	updated: string;
	changed: boolean;
}

function stripMdExtension(pathOrName: string): string {
	return pathOrName.replace(/\.md$/i, '');
}

function getBasename(path: string): string {
	const withoutExt = stripMdExtension(path);
	const slashIdx = withoutExt.lastIndexOf('/');
	return slashIdx === -1 ? withoutExt : withoutExt.slice(slashIdx + 1);
}

function frontmatterLength(markdown: string): number {
	const emptyMatch = /^---[ \t]*\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown);
	if (emptyMatch) {
		return emptyMatch[0].length;
	}
	const match = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(
		markdown,
	);
	return match ? match[0].length : 0;
}

/**
 * Pure helper that rewrites matching wikilinks strictly inside the `arm-data` fenced block,
 * leaving YAML frontmatter and freeform Markdown prose untouched (Obsidian updates those itself).
 */
export function replaceWikilinksInArmData(
	markdown: string,
	oldPath: string,
	newPath: string,
): LinkReplaceResult {
	const fmOffset = frontmatterLength(markdown);
	const body = markdown.slice(fmOffset);
	const span = findArmDataBlock(body);
	if (!span) {
		return { updated: markdown, changed: false };
	}

	const oldFull = stripMdExtension(oldPath);
	const oldBase = getBasename(oldPath);
	const newFull = stripMdExtension(newPath);
	const newBase = getBasename(newPath);

	const oldFullLower = oldFull.toLowerCase();
	const oldBaseLower = oldBase.toLowerCase();

	let changed = false;
	const replacedInner = span.rawYaml.replace(
		/\[\[([^[\]|#]+)(#[^[\]|]*)?(\|[^[\]]*)?\]\]/g,
		(
			match,
			target: string,
			subpath: string | undefined,
			alias: string | undefined,
		) => {
			const trimmedTarget = stripMdExtension(target.trim());
			const lowerTarget = trimmedTarget.toLowerCase();

			let replacementTarget: string | null = null;
			if (lowerTarget === oldFullLower) {
				replacementTarget = target.includes('/') ? newFull : newBase;
			} else if (!target.includes('/') && lowerTarget === oldBaseLower) {
				replacementTarget = newBase;
			}

			if (replacementTarget === null || replacementTarget === trimmedTarget) {
				return match;
			}

			changed = true;
			return `[[${replacementTarget}${subpath ?? ''}${alias ?? ''}]]`;
		},
	);

	if (!changed) {
		return { updated: markdown, changed: false };
	}

	const absStart = fmOffset + span.contentStart;
	const absEnd = fmOffset + span.contentEnd;
	const updated =
		markdown.slice(0, absStart) + replacedInner + markdown.slice(absEnd);

	return { updated, changed: true };
}
