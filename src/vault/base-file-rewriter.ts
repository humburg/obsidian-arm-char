/**
 * Utilities for rewriting Obsidian Bases `file.inFolder(...)` filter paths
 * in both standalone `.base` files and embedded ```` ```base ```` Markdown code blocks.
 */

export function normalizeRelativeFolder(folder: string): string {
	return folder.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

function unescapeJsString(value: string, quote: string): string {
	return value.replace(/\\(.)/g, (_match, ch: string) => {
		if (ch === '\\' || ch === quote) {
			return ch;
		}
		return `\\${ch}`;
	});
}

function escapeJsString(value: string, quote: string): string {
	const escapedBackslashes = value.replace(/\\/g, '\\\\');
	if (quote === '"') {
		return escapedBackslashes.replace(/"/g, '\\"');
	}
	return escapedBackslashes.replace(/'/g, "\\'");
}

function rewriteInFolderCalls(expression: string, normTarget: string): {
	rewritten: string;
	changed: boolean;
} {
	let changed = false;
	const rewritten = expression.replace(
		/file\.inFolder\(\s*(["'])((?:\\.|(?!\1)[^\\])*)\1\s*\)/g,
		(match, quote: string, rawFolder: string) => {
			const unescaped = unescapeJsString(rawFolder, quote);
			const cleanInner = normalizeRelativeFolder(unescaped);
			const combined =
				cleanInner === normTarget || cleanInner.startsWith(`${normTarget}/`)
					? cleanInner
					: cleanInner
						? `${normTarget}/${cleanInner}`
						: normTarget;
			const replacement = `file.inFolder(${quote}${escapeJsString(combined, quote)}${quote})`;
			if (replacement !== match) {
				changed = true;
			}
			return replacement;
		},
	);
	return { rewritten, changed };
}

function needsYamlScalarQuoting(scalar: string): boolean {
	if (/(?:^|\s)#|:\s|:$|\t/.test(scalar)) {
		return true;
	}
	return /^['"[\]{},&*!|>%@`?]/.test(scalar);
}

function decodeYamlSingleQuoted(raw: string): string {
	return raw.replace(/''/g, "'");
}

function encodeYamlSingleQuoted(value: string): string {
	return `'${value.replace(/'/g, "''")}'`;
}

function decodeYamlDoubleQuoted(raw: string): string {
	return raw.replace(/\\(.)/g, (_match, ch: string) => {
		if (ch === '\\' || ch === '"') {
			return ch;
		}
		return `\\${ch}`;
	});
}

function encodeYamlDoubleQuoted(value: string): string {
	return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function rewriteYamlFilterLine(line: string, normTarget: string): string {
	if (!line.includes('file.inFolder(')) {
		return line;
	}

	const yamlItemMatch = /^([ \t]*(?:-[ \t]+|filters[ \t]*:[ \t]+))(.*)$/.exec(
		line,
	);
	if (!yamlItemMatch) {
		return rewriteInFolderCalls(line, normTarget).rewritten;
	}

	const prefix = yamlItemMatch[1] ?? '';
	const rest = yamlItemMatch[2] ?? '';

	const singleQuotedMatch = /^'((?:''|[^'])*)'([ \t]*(?:#.*)?)$/.exec(rest);
	if (singleQuotedMatch) {
		const inner = decodeYamlSingleQuoted(singleQuotedMatch[1] ?? '');
		const suffix = singleQuotedMatch[2] ?? '';
		const { rewritten, changed } = rewriteInFolderCalls(inner, normTarget);
		if (!changed) {
			return line;
		}
		return `${prefix}${encodeYamlSingleQuoted(rewritten)}${suffix}`;
	}

	const doubleQuotedMatch = /^"((?:\\.|[^"\\])*)"([ \t]*(?:#.*)?)$/.exec(rest);
	if (doubleQuotedMatch) {
		const inner = decodeYamlDoubleQuoted(doubleQuotedMatch[1] ?? '');
		const suffix = doubleQuotedMatch[2] ?? '';
		const { rewritten, changed } = rewriteInFolderCalls(inner, normTarget);
		if (!changed) {
			return line;
		}
		return `${prefix}${encodeYamlDoubleQuoted(rewritten)}${suffix}`;
	}

	const { rewritten, changed } = rewriteInFolderCalls(rest, normTarget);
	if (!changed) {
		return line;
	}

	const trimmed = rewritten.trimEnd();
	const trailingWhitespace = rewritten.slice(trimmed.length);
	if (needsYamlScalarQuoting(trimmed)) {
		return `${prefix}${encodeYamlSingleQuoted(trimmed)}${trailingWhitespace}`;
	}
	return `${prefix}${rewritten}`;
}

/**
 * Rewrites `file.inFolder("...")` filters inside Obsidian `.base` YAML content
 * so they resolve relative to `targetFolder` when installed into a vault subfolder.
 */
export function rewriteBaseFilterPaths(
	content: string,
	targetFolder: string,
): string {
	const normTarget = normalizeRelativeFolder(targetFolder);
	if (!normTarget || !content.includes('file.inFolder(')) {
		return content;
	}

	const parts = content.split(/(\r?\n)/);
	for (let i = 0; i < parts.length; i += 2) {
		const line = parts[i];
		if (line !== undefined) {
			parts[i] = rewriteYamlFilterLine(line, normTarget);
		}
	}
	return parts.join('');
}

interface ActiveFence {
	char: '`' | '~';
	length: number;
	isBase: boolean;
}

const BLOCKQUOTE_PREFIX_RE = /^([ \t]*(?:>[ \t]*)*)(.*)$/;
const FENCE_OPEN_RE = /^([`]{3,}|[~]{3,})[ \t]*([^\r\n]*)$/;

function isClosingFence(body: string, fence: ActiveFence): boolean {
	const trimmed = body.trimEnd();
	if (trimmed.length < fence.length) {
		return false;
	}
	for (let i = 0; i < trimmed.length; i++) {
		if (trimmed[i] !== fence.char) {
			return false;
		}
	}
	return true;
}

/**
 * Rewrites `file.inFolder("...")` filters inside embedded ```` ```base ```` (or `~~~base`)
 * fenced code blocks within a Markdown note, leaving all prose, frontmatter,
 * and non-`base` code blocks untouched.
 */
export function rewriteMarkdownBaseBlocks(
	content: string,
	targetFolder: string,
): string {
	const normTarget = normalizeRelativeFolder(targetFolder);
	if (!normTarget || !content.includes('file.inFolder(')) {
		return content;
	}

	const parts = content.split(/(\r?\n)/);
	let activeFence: ActiveFence | null = null;
	let modified = false;

	for (let i = 0; i < parts.length; i += 2) {
		const line = parts[i];
		if (line === undefined) {
			continue;
		}

		const bqMatch = BLOCKQUOTE_PREFIX_RE.exec(line);
		const bqPrefix = bqMatch?.[1] ?? '';
		const body = bqMatch?.[2] ?? line;

		if (activeFence === null) {
			const openMatch = FENCE_OPEN_RE.exec(body);
			if (openMatch) {
				const marker = openMatch[1] ?? '';
				const info = openMatch[2] ?? '';
				const char = marker[0] === '~' ? '~' : '`';
				// CommonMark forbids backticks in the info string of a backtick fence.
				if (char === '`' && info.includes('`')) {
					continue;
				}
				const lang = info.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
				activeFence = {
					char,
					length: marker.length,
					isBase: lang === 'base',
				};
			}
			continue;
		}

		if (isClosingFence(body, activeFence)) {
			activeFence = null;
			continue;
		}

		if (activeFence.isBase) {
			const rewrittenBody = rewriteYamlFilterLine(body, normTarget);
			if (rewrittenBody !== body) {
				parts[i] = `${bqPrefix}${rewrittenBody}`;
				modified = true;
			}
		}
	}

	return modified ? parts.join('') : content;
}
