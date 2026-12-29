import { formatSigned } from '../domain/character/rules';
import {
	FORM_ABBREVIATIONS,
	TECHNIQUE_ABBREVIATIONS,
	formatTeFoCode,
	type Form,
	type Technique,
} from '../domain/shared/types';
import type { ArmCharSettings } from '../settings/types';
import type { YamlCodec } from '../storage/markdown-codec';

export interface DesignedSpellNoteInput {
	name: string;
	technique: Technique;
	form: Form;
	level: number;
	techniqueRequisites: readonly Technique[];
	formRequisites: readonly Form[];
	range: string;
	duration: string;
	target: string;
	ritual: boolean;
	baseLevel: number;
	isGeneralGuideline: boolean;
	rangeMagnitude: number;
	durationMagnitude: number;
	targetMagnitude: number;
	additionalMagnitudes: number;
	totalMagnitudes: number;
	guidelineNoteBasename?: string | null;
	description?: string;
}

/**
 * Resolves the default vault folder for newly created spell notes from plugin settings.
 */
export function resolveDefaultSpellsFolder(settings: ArmCharSettings): string {
	const cleanDesigned = settings.designedSpellsFolder
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '');
	if (cleanDesigned) {
		return cleanDesigned;
	}
	const cleanOverride = settings.folderOverrides.spells
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '');
	if (cleanOverride) {
		return cleanOverride;
	}
	const cleanRoot = settings.referenceRootFolder
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '');
	if (cleanRoot) {
		return `${cleanRoot}/spells`;
	}
	return 'spells';
}

/**
 * Produces a hyphenated filename basename matching `obsidian-ars-magica` compendium spell notes.
 */
export function sanitizeSpellFilename(name: string): string {
	return name
		.trim()
		.replace(/[\\/:*?"<>|#'’`]/g, '')
		.replace(/\s+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-+|-+$/g, '');
}

function formatArtsShorthand(
	technique: Technique,
	form: Form,
	techniqueRequisites: readonly Technique[],
	formRequisites: readonly Form[],
): string {
	const primary = formatTeFoCode(technique, form);
	const reqParts = [
		...techniqueRequisites.map((t) => TECHNIQUE_ABBREVIATIONS[t]),
		...formRequisites.map((f) => FORM_ABBREVIATIONS[f]),
	];
	return reqParts.length > 0 ? `${primary}(${reqParts.join(', ')})` : primary;
}

function buildGuidelineLinks(input: DesignedSpellNoteInput): {
	frontmatterLink: string;
	displayLink: string;
} {
	const targetBasename =
		input.guidelineNoteBasename?.trim() ||
		`${input.technique}-${input.form}-Guidelines`;

	if (input.isGeneralGuideline) {
		return {
			frontmatterLink: `[[${targetBasename}#Level General]]`,
			displayLink: `[[${targetBasename}#Level General|${input.technique} ${input.form} Base General]]`,
		};
	}

	if (input.baseLevel > 0) {
		return {
			frontmatterLink: `[[${targetBasename}#Level ${input.baseLevel}]]`,
			displayLink: `[[${targetBasename}#Level ${input.baseLevel}|${input.technique} ${input.form} Base ${input.baseLevel}]]`,
		};
	}

	return {
		frontmatterLink: `[[${targetBasename}]]`,
		displayLink: `[[${targetBasename}|${input.technique} ${input.form} Guidelines]]`,
	};
}

/**
 * Builds `obsidian-ars-magica`-compatible YAML frontmatter for a newly designed spell note.
 */
export function buildDesignedSpellFrontmatter(
	input: DesignedSpellNoteInput,
): Record<string, unknown> {
	const name = input.name.trim();
	const primaryArts = formatTeFoCode(input.technique, input.form);
	const shorthand = formatArtsShorthand(
		input.technique,
		input.form,
		input.techniqueRequisites,
		input.formRequisites,
	);
	const aliases = Array.from(
		new Set([
			name,
			`${primaryArts} ${input.level}`,
			`${shorthand} ${input.level}`,
		]),
	);
	const tags = Array.from(
		new Set([
			'spell',
			input.technique.toLowerCase(),
			input.form.toLowerCase(),
			primaryArts.toLowerCase(),
			...(input.ritual ? ['ritual'] : []),
			...input.techniqueRequisites.map((t) => `requisite/${t.toLowerCase()}`),
			...input.formRequisites.map((f) => `requisite/${f.toLowerCase()}`),
		]),
	);
	const { frontmatterLink } = buildGuidelineLinks(input);

	return {
		name,
		category: 'Spell',
		technique: input.technique,
		form: input.form,
		arts: primaryArts,
		level: input.level,
		technique_requisites: [...input.techniqueRequisites],
		form_requisites: [...input.formRequisites],
		range: input.range,
		duration: input.duration,
		target: input.target,
		ritual: input.ritual,
		base_level: input.baseLevel,
		range_magnitude: input.rangeMagnitude,
		duration_magnitude: input.durationMagnitude,
		target_magnitude: input.targetMagnitude,
		additional_magnitudes: input.additionalMagnitudes,
		total_magnitudes: input.totalMagnitudes,
		guideline: frontmatterLink,
		aliases,
		tags,
	};
}

/**
 * Formats a complete `obsidian-ars-magica`-compatible Markdown document for a newly designed spell.
 */
export function formatDesignedSpellMarkdown(
	input: DesignedSpellNoteInput,
	yamlCodec: YamlCodec,
): string {
	const name = input.name.trim();
	const fm = buildDesignedSpellFrontmatter(input);
	const yamlText = yamlCodec.stringify(fm).trimEnd();
	const shorthand = formatArtsShorthand(
		input.technique,
		input.form,
		input.techniqueRequisites,
		input.formRequisites,
	);
	const ritualBadge = input.ritual ? ' | **Ritual**' : '';
	const reqList = [...input.techniqueRequisites, ...input.formRequisites];
	const reqLine =
		reqList.length > 0 ? `\n> - **Req:** ${reqList.join(', ')}` : '';

	const breakdownParts: string[] = [];
	if (input.rangeMagnitude !== 0) {
		breakdownParts.push(`${formatSigned(input.rangeMagnitude)} ${input.range}`);
	}
	if (input.durationMagnitude !== 0) {
		breakdownParts.push(
			`${formatSigned(input.durationMagnitude)} ${input.duration}`,
		);
	}
	if (input.targetMagnitude !== 0) {
		breakdownParts.push(
			`${formatSigned(input.targetMagnitude)} ${input.target}`,
		);
	}
	if (input.additionalMagnitudes !== 0) {
		breakdownParts.push(
			`${formatSigned(input.additionalMagnitudes)} additional`,
		);
	}
	const breakdownStr =
		breakdownParts.length > 0 ? ` (${breakdownParts.join(', ')})` : '';
	const { displayLink } = buildGuidelineLinks(input);

	const callout = [
		`> [!metadata] **${shorthand} ${input.level}**${ritualBadge}`,
		`> - **R:** ${input.range}, **D:** ${input.duration}, **T:** ${input.target}${reqLine}`,
		`> - **Base:** ${input.baseLevel} | **Total Magnitudes:** ${formatSigned(input.totalMagnitudes)}${breakdownStr}`,
		`> - **Guideline:** ${displayLink}`,
	].join('\n');

	const designFormulaParts = [`Base ${input.baseLevel}`, ...breakdownParts];
	const designFormula = `(${designFormulaParts.join(', ')})`;
	const description = input.description?.trim() ?? '';
	const bodySection = description
		? `${description}\n\n${designFormula}`
		: designFormula;

	return `---\n${yamlText}\n---\n\n# ${name}\n\n${callout}\n\n${bodySection}\n`;
}

/**
 * Extracts editable spell description prose from a compendium or plugin-generated
 * spell note, stripping YAML frontmatter, top heading, `[!metadata]` callout,
 * compendium page anchors, trailing rules, and the trailing `(Base ...)` design formula.
 */
export function extractSpellDescriptionFromMarkdown(markdown: string): string {
	let text = markdown.replace(/\r\n/g, '\n');

	// Strip leading YAML frontmatter
	text = text.replace(/^---\n[\s\S]*?\n---\n*/, '');

	// Strip leading H1 title
	text = text.replace(/^\s*#\s+[^\n]+\n*/, '');

	// Strip leading metadata callout block
	text = text.replace(/^\s*>\s*\[!metadata\][^\n]*(?:\n>[^\n]*)*\n*/i, '');

	// Remove compendium page anchors like `<!-- p. 371 --><a id="page-371"></a>`
	text = text.replace(
		/<!--\s*p\.\s*\d+\s*-->(?:\s*<a\s+id="page-\d+"><\/a>)?/gi,
		'',
	);

	// Remove trailing horizontal rule separators
	text = text.replace(/(?:\n\s*---\s*)+$/g, '');

	// Strip trailing `(Base ...)` design formula line (with optional `<br>` before it)
	text = text.replace(
		/(?:\s*<br\s*\/?>)?\s*(?:^|\n)\(\s*Base\b[^\n]*\)\s*$/i,
		'',
	);

	// Clean any stray trailing `<br>` and collapse excessive blank lines
	text = text.replace(/\s*<br\s*\/?>\s*$/i, '');
	text = text.replace(/\n{3,}/g, '\n\n');

	return text.trim();
}
