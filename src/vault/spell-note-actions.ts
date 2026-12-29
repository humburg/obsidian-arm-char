import { App, TFile, normalizePath } from 'obsidian';
import {
	parseGuidelineEntries,
	type ParsedGuidelineDocument,
} from '../domain/character/spontaneous-guidelines';
import { findGuidelineForTeFo } from '../domain/character/tefo';
import type { Form, Technique } from '../domain/shared/types';
import { obsidianYamlCodec } from '../storage/obsidian-yaml';
import { resolveLinkFile } from './link-actions';
import type { ReferenceIndex } from './reference-index';
import type { GuidelineRef } from './reference-types';
import {
	buildDesignedSpellFrontmatter,
	extractSpellDescriptionFromMarkdown,
	formatDesignedSpellMarkdown,
	sanitizeSpellFilename,
	type DesignedSpellNoteInput,
} from './spell-note-format';
import { formatWikilink } from './wikilink';

/**
 * Resolves the vault `TFile` for a Technique/Form spell guidelines note using the
 * reference index first, then falling back to standard link resolution.
 */
export function resolveGuidelineFileForTeFo(
	app: App,
	guidelines: readonly GuidelineRef[],
	technique: Technique,
	form: Form,
	sourcePath: string,
): TFile | null {
	const matched = findGuidelineForTeFo(guidelines, technique, form);
	if (matched) {
		const abstractFile = app.vault.getAbstractFileByPath(matched.path);
		if (abstractFile instanceof TFile) {
			return abstractFile;
		}
	}
	return resolveLinkFile(app, `${technique}-${form}-Guidelines`, sourcePath);
}

/**
 * Reads and parses a guideline Markdown note asynchronously.
 */
export async function loadParsedGuidelineDoc(
	app: App,
	file: TFile,
): Promise<ParsedGuidelineDocument | null> {
	try {
		const rawContent = await app.vault.cachedRead(file);
		return parseGuidelineEntries(rawContent);
	} catch {
		return null;
	}
}

/**
 * Reads an existing vault spell note and extracts its editable description prose.
 */
export async function loadSpellDescription(
	app: App,
	spellPath: string,
): Promise<string> {
	const file = app.vault.getAbstractFileByPath(spellPath);
	if (!(file instanceof TFile)) {
		return '';
	}
	try {
		const rawContent = await app.vault.cachedRead(file);
		return extractSpellDescriptionFromMarkdown(rawContent);
	} catch {
		return '';
	}
}

async function ensureFolderRecursive(
	app: App,
	folderPath: string,
): Promise<void> {
	const normalized = normalizePath(folderPath);
	if (!normalized || normalized === '.' || normalized === '/') {
		return;
	}
	const segments = normalized.split('/').filter(Boolean);
	let current = '';
	for (const segment of segments) {
		current = current ? `${current}/${segment}` : segment;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

export interface CreatedSpellNoteResult {
	file: TFile;
	ref: string;
}

/**
 * Creates a new `obsidian-ars-magica`-compatible spell note in the vault and immediately
 * registers it in `ReferenceIndex` so character sheets resolve it without waiting on cache lag.
 */
export async function createDesignedSpellNote(
	app: App,
	referenceIndex: ReferenceIndex,
	folderPath: string,
	input: DesignedSpellNoteInput,
): Promise<CreatedSpellNoteResult> {
	const basename = sanitizeSpellFilename(input.name);
	if (!basename) {
		throw new Error('Please enter a valid spell name.');
	}

	const cleanFolder = folderPath
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '')
		.trim();
	if (cleanFolder) {
		await ensureFolderRecursive(app, cleanFolder);
	}

	const filePath = normalizePath(
		cleanFolder ? `${cleanFolder}/${basename}.md` : `${basename}.md`,
	);
	if (app.vault.getAbstractFileByPath(filePath)) {
		throw new Error(`A note already exists at "${filePath}".`);
	}

	const markdown = formatDesignedSpellMarkdown(input, obsidianYamlCodec);
	const file = await app.vault.create(filePath, markdown);
	const frontmatter = buildDesignedSpellFrontmatter(input);
	referenceIndex.registerFromFrontmatter(file, frontmatter);

	return {
		file,
		ref: formatWikilink(file.basename, input.name.trim()),
	};
}
