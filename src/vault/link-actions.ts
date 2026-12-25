import { App, TFile } from 'obsidian';
import { parseWikilink } from './wikilink';

/**
 * Resolves a wikilink or note name to its target `TFile` via Obsidian's `MetadataCache`.
 */
export function resolveLinkFile(
	app: App,
	ref: string,
	sourcePath: string,
): TFile | null {
	const { target } = parseWikilink(ref);
	if (!target) {
		return null;
	}
	return app.metadataCache.getFirstLinkpathDest(target, sourcePath);
}

/**
 * Opens a referenced note using Obsidian's link navigation (honoring subpaths and new-pane modifiers).
 */
export async function openNoteLink(
	app: App,
	ref: string,
	sourcePath: string,
	newLeaf = false,
): Promise<void> {
	const parsed = parseWikilink(ref);
	if (!parsed.target) {
		return;
	}
	const linktext = parsed.subpath
		? `${parsed.target}#${parsed.subpath}`
		: parsed.target;
	await app.workspace.openLinkText(linktext, sourcePath, newLeaf);
}

/**
 * Triggers Obsidian's native Page Preview hover popover for a referenced note.
 */
export function triggerHoverPreview(
	app: App,
	event: MouseEvent,
	targetEl: HTMLElement,
	ref: string,
	sourcePath: string,
	sourceId = 'arm-char',
): void {
	const parsed = parseWikilink(ref);
	if (!parsed.target) {
		return;
	}
	const linktext = parsed.subpath
		? `${parsed.target}#${parsed.subpath}`
		: parsed.target;

	app.workspace.trigger('hover-link', {
		event,
		source: sourceId,
		hoverParent: targetEl,
		targetEl,
		linktext,
		sourcePath,
	});
}
