/** Minimal YAML adapter allowing pure-TS testing alongside Obsidian's built-in YAML helpers. */
export interface YamlCodec {
	parse(source: string): unknown;
	stringify(value: unknown): string;
}

export interface DocumentParseOk {
	ok: true;
	frontmatter: Record<string, unknown>;
	hasFrontmatter: boolean;
	data: Record<string, unknown>;
	hasDataBlock: boolean;
	rawDataYaml: string;
	bodyBefore: string;
	bodyAfter: string;
	eol: '\r\n' | '\n';
	hasBom: boolean;
	fenceMarker: string;
}

export interface DocumentParseError {
	ok: false;
	section: 'frontmatter' | 'arm-data';
	message: string;
	frontmatter?: Record<string, unknown>;
}

export type DocumentParseResult = DocumentParseOk | DocumentParseError;

export interface SerializeHybridOptions {
	frontmatterPatch: Record<string, unknown>;
	data: Record<string, unknown>;
	/** Optional keys to explicitly remove from frontmatter. */
	removeFrontmatterKeys?: string[];
}

const ARM_DATA_INFO = 'arm-data';

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function detectEol(text: string): '\r\n' | '\n' {
	return text.includes('\r\n') ? '\r\n' : '\n';
}

function normalizeEol(text: string, eol: '\r\n' | '\n'): string {
	const lf = text.replace(/\r\n/g, '\n');
	return eol === '\r\n' ? lf.replace(/\n/g, '\r\n') : lf;
}

interface FrontmatterSplit {
	hasFrontmatter: boolean;
	rawYaml: string;
	rest: string;
}

function splitFrontmatter(text: string): FrontmatterSplit {
	const emptyMatch = /^---[ \t]*\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
	if (emptyMatch) {
		return {
			hasFrontmatter: true,
			rawYaml: '',
			rest: text.slice(emptyMatch[0].length),
		};
	}

	const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
	if (!match) {
		return { hasFrontmatter: false, rawYaml: '', rest: text };
	}

	return {
		hasFrontmatter: true,
		rawYaml: match[1] ?? '',
		rest: text.slice(match[0].length),
	};
}

export interface ArmDataBlockSpan {
	/** Character offset in `body` where the opening fence line starts. */
	blockStart: number;
	/** Character offset in `body` right after the closing fence (excluding trailing newline). */
	blockEnd: number;
	/** Character offset in `body` where the inner YAML starts. */
	contentStart: number;
	/** Character offset in `body` where the inner YAML ends. */
	contentEnd: number;
	/** The fence marker used (e.g. ```). */
	fenceMarker: string;
	/** Raw YAML content inside the fenced block. */
	rawYaml: string;
}

/**
 * Locates the first fenced ```arm-data code block in `body`, ignoring nested code fences.
 */
export function findArmDataBlock(body: string): ArmDataBlockSpan | null {
	let offset = 0;
	let inOtherFenceChar: '`' | '~' | null = null;
	let inOtherFenceLen = 0;

	let armBlockStart = -1;
	let armContentStart = -1;
	let armFenceChar: '`' | '~' | null = null;
	let armFenceLen = 0;
	let armFenceMarker = '```';

	while (offset <= body.length) {
		const nextLf = body.indexOf('\n', offset);
		const lineEndWithEol = nextLf === -1 ? body.length : nextLf + 1;
		const lineEnd =
			nextLf === -1
				? body.length
				: nextLf > offset && body[nextLf - 1] === '\r'
					? nextLf - 1
					: nextLf;
		const line = body.slice(offset, lineEnd);

		if (armFenceChar !== null) {
			const closeMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
			if (
				closeMatch &&
				closeMatch[1] &&
				closeMatch[1][0] === armFenceChar &&
				closeMatch[1].length >= armFenceLen
			) {
				const rawYaml = body.slice(armContentStart, offset);
				return {
					blockStart: armBlockStart,
					blockEnd: lineEnd,
					contentStart: armContentStart,
					contentEnd: offset,
					fenceMarker: armFenceMarker,
					rawYaml,
				};
			}
		} else if (inOtherFenceChar !== null) {
			const closeMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
			if (
				closeMatch &&
				closeMatch[1] &&
				closeMatch[1][0] === inOtherFenceChar &&
				closeMatch[1].length >= inOtherFenceLen
			) {
				inOtherFenceChar = null;
				inOtherFenceLen = 0;
			}
		} else {
			const openMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`~]*)[ \t]*$/.exec(line);
			if (openMatch && openMatch[1]) {
				const marker = openMatch[1];
				const info = (openMatch[2] ?? '').trim().toLowerCase();
				if (info === ARM_DATA_INFO) {
					armBlockStart = offset;
					armContentStart = lineEndWithEol;
					armFenceChar = marker[0] as '`' | '~';
					armFenceLen = marker.length;
					armFenceMarker = marker;
				} else {
					inOtherFenceChar = marker[0] as '`' | '~';
					inOtherFenceLen = marker.length;
				}
			}
		}

		if (nextLf === -1) {
			break;
		}
		offset = lineEndWithEol;
	}

	return null;
}

/**
 * Parses a hybrid Ars Magica Markdown note into frontmatter, structured `arm-data`, and surrounding prose.
 */
export function parseHybridMarkdown(
	content: string,
	yaml: YamlCodec,
): DocumentParseResult {
	const hasBom = content.startsWith('\uFEFF');
	const text = hasBom ? content.slice(1) : content;
	const eol = detectEol(text);

	const fmSplit = splitFrontmatter(text);
	let frontmatter: Record<string, unknown> = {};

	if (fmSplit.hasFrontmatter && fmSplit.rawYaml.trim().length > 0) {
		try {
			const parsed = yaml.parse(fmSplit.rawYaml);
			if (parsed !== null && parsed !== undefined) {
				if (!isPlainObject(parsed)) {
					return {
						ok: false,
						section: 'frontmatter',
						message: 'YAML frontmatter must be a key-value mapping.',
					};
				}
				frontmatter = { ...parsed };
			}
		} catch (err) {
			return {
				ok: false,
				section: 'frontmatter',
				message:
					err instanceof Error ? err.message : 'Invalid YAML frontmatter.',
			};
		}
	}

	const span = findArmDataBlock(fmSplit.rest);
	if (!span) {
		return {
			ok: true,
			frontmatter,
			hasFrontmatter: fmSplit.hasFrontmatter,
			data: {},
			hasDataBlock: false,
			rawDataYaml: '',
			bodyBefore: '',
			bodyAfter: fmSplit.rest,
			eol,
			hasBom,
			fenceMarker: '```',
		};
	}

	let data: Record<string, unknown> = {};
	if (span.rawYaml.trim().length > 0) {
		try {
			const parsedData = yaml.parse(span.rawYaml);
			if (parsedData !== null && parsedData !== undefined) {
				if (!isPlainObject(parsedData)) {
					return {
						ok: false,
						section: 'arm-data',
						message: 'The arm-data block must contain a YAML mapping.',
						frontmatter,
					};
				}
				data = { ...parsedData };
			}
		} catch (err) {
			return {
				ok: false,
				section: 'arm-data',
				message:
					err instanceof Error ? err.message : 'Invalid YAML in arm-data block.',
				frontmatter,
			};
		}
	}

	return {
		ok: true,
		frontmatter,
		hasFrontmatter: fmSplit.hasFrontmatter,
		data,
		hasDataBlock: true,
		rawDataYaml: span.rawYaml,
		bodyBefore: fmSplit.rest.slice(0, span.blockStart),
		bodyAfter: fmSplit.rest.slice(span.blockEnd),
		eol,
		hasBom,
		fenceMarker: span.fenceMarker,
	};
}

function formatYamlBlock(
	value: Record<string, unknown>,
	yaml: YamlCodec,
	eol: '\r\n' | '\n',
): string {
	if (Object.keys(value).length === 0) {
		return '';
	}
	const raw = normalizeEol(yaml.stringify(value), eol);
	return raw.endsWith(eol) ? raw : `${raw}${eol}`;
}

/**
 * Surgically merges frontmatter summary fields and replaces only the `arm-data` fenced block,
 * preserving unknown frontmatter properties and all surrounding Markdown prose byte-for-byte.
 */
export function serializeHybridMarkdown(
	originalContent: string,
	options: SerializeHybridOptions,
	yaml: YamlCodec,
): string {
	const parsed = parseHybridMarkdown(originalContent, yaml);
	if (!parsed.ok) {
		throw new Error(
			`Cannot serialize over malformed ${parsed.section}: ${parsed.message}`,
		);
	}

	const { eol, hasBom, fenceMarker } = parsed;
	const mergedFrontmatter: Record<string, unknown> = { ...parsed.frontmatter };

	if (options.removeFrontmatterKeys) {
		for (const key of options.removeFrontmatterKeys) {
			delete mergedFrontmatter[key];
		}
	}

	for (const [key, val] of Object.entries(options.frontmatterPatch)) {
		if (val !== undefined) {
			mergedFrontmatter[key] = val;
		}
	}

	const fmYaml = formatYamlBlock(mergedFrontmatter, yaml, eol);
	const fmBlock = `---${eol}${fmYaml}---${eol}`;

	const dataYaml = formatYamlBlock(options.data, yaml, eol);
	const dataBlock = `${fenceMarker}${ARM_DATA_INFO}${eol}${dataYaml}${fenceMarker}`;

	let body: string;
	if (parsed.hasDataBlock) {
		body = `${parsed.bodyBefore}${dataBlock}${parsed.bodyAfter}`;
	} else if (parsed.bodyAfter.length > 0) {
		const leadingSep = parsed.bodyAfter.startsWith(eol) ? '' : `${eol}${eol}`;
		body = `${eol}${dataBlock}${leadingSep}${parsed.bodyAfter}`;
	} else {
		body = `${eol}${dataBlock}${eol}`;
	}

	return `${hasBom ? '\uFEFF' : ''}${fmBlock}${body}`;
}

/**
 * Extracts the editable Markdown note body located after the `arm-data` block
 * (or after YAML frontmatter when no `arm-data` block is present), normalized to LF.
 */
export function extractNoteBody(
	parsed: Pick<
		DocumentParseOk,
		'bodyAfter' | 'hasDataBlock' | 'hasFrontmatter'
	>,
): string {
	let text = parsed.bodyAfter.replace(/\r\n/g, '\n');

	if (parsed.hasDataBlock) {
		if (text.startsWith('\n\n')) {
			text = text.slice(2);
		} else if (text.startsWith('\n')) {
			text = text.slice(1);
		}
	} else if (parsed.hasFrontmatter) {
		if (text.startsWith('\n')) {
			text = text.slice(1);
		}
	}

	if (text.endsWith('\n')) {
		text = text.slice(0, -1);
	}

	return text;
}

/**
 * Surgically replaces only the Markdown note body after the `arm-data` fenced block
 * (or after YAML frontmatter when no `arm-data` block is present), leaving frontmatter,
 * `bodyBefore`, `arm-data`, UTF-8 BOM, and line endings untouched.
 */
export function updateHybridMarkdownBody(
	originalContent: string,
	nextBody: string,
): string {
	const hasBom = originalContent.startsWith('\uFEFF');
	const text = hasBom ? originalContent.slice(1) : originalContent;
	const eol = detectEol(text);
	const fmSplit = splitFrontmatter(text);
	const fmLength = text.length - fmSplit.rest.length;
	const span = findArmDataBlock(fmSplit.rest);
	const normalizedBody = normalizeEol(nextBody, eol);

	let updatedText: string;
	if (span) {
		const prefix = text.slice(0, fmLength + span.blockEnd);
		const bodyAfter =
			normalizedBody.length > 0
				? `${eol}${eol}${normalizedBody}${eol}`
				: eol;
		updatedText = `${prefix}${bodyAfter}`;
	} else if (fmSplit.hasFrontmatter) {
		let prefix = text.slice(0, fmLength);
		if (!/\r?\n$/.test(prefix)) {
			prefix = `${prefix}${eol}`;
		}
		const bodyAfter =
			normalizedBody.length > 0 ? `${eol}${normalizedBody}${eol}` : '';
		updatedText = `${prefix}${bodyAfter}`;
	} else {
		updatedText = normalizedBody.length > 0 ? `${normalizedBody}${eol}` : '';
	}

	return `${hasBom ? '\uFEFF' : ''}${updatedText}`;
}

/**
 * Creates a brand-new hybrid Markdown document with frontmatter, `arm-data` block, and starter prose.
 */
export function createHybridMarkdown(
	frontmatter: Record<string, unknown>,
	data: Record<string, unknown>,
	body: string,
	yaml: YamlCodec,
	eol: '\r\n' | '\n' = '\n',
): string {
	const fmYaml = formatYamlBlock(frontmatter, yaml, eol);
	const dataYaml = formatYamlBlock(data, yaml, eol);
	const normalizedBody = normalizeEol(body, eol);
	const bodySuffix =
		normalizedBody.length > 0
			? `${eol}${eol}${normalizedBody.endsWith(eol) ? normalizedBody : `${normalizedBody}${eol}`}`
			: eol;

	return `---${eol}${fmYaml}---${eol}${eol}\`\`\`${ARM_DATA_INFO}${eol}${dataYaml}\`\`\`${bodySuffix}`;
}
