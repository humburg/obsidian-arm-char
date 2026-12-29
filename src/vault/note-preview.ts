export interface StrippedFrontmatter {
	/** Markdown body after the YAML frontmatter block, with leading blank lines removed. */
	body: string;
	/** Character offset in the original document where `body` starts. */
	bodyStartOffset: number;
}

export interface SubpathOffsetRange {
	startOffset: number;
	endOffset: number | null;
}

export interface PreviewTitleInfo {
	title: string;
	subpathLabel: string | null;
}

export interface RectLike {
	top: number;
	bottom: number;
	left: number;
	right: number;
	width: number;
	height: number;
}

export interface SizeLike {
	width: number;
	height: number;
}

export interface PositionOptions {
	gap?: number;
	margin?: number;
	/** Prefer placing the popover to the right or left of the anchor (ideal for vertical modal lists). */
	preferSide?: boolean;
}

export interface PopoverPosition {
	top: number;
	left: number;
	placement: 'below' | 'above' | 'right' | 'left';
}

const LEADING_BLANK_LINES_RE = /^(?:[ \t]*\r?\n)+/;

/**
 * Strips leading YAML frontmatter (`--- ... ---`) and optional UTF-8 BOM from Markdown content.
 * Horizontal rules (`---`) inside the document body are preserved.
 */
export function stripYamlFrontmatter(content: string): StrippedFrontmatter {
	const bomOffset = content.startsWith('\uFEFF') ? 1 : 0;
	const withoutBom = bomOffset ? content.slice(1) : content;

	let bodyStartInRest = 0;

	const emptyMatch = /^---[ \t]*\r?\n---[ \t]*(?:\r?\n|$)/.exec(withoutBom);
	if (emptyMatch) {
		bodyStartInRest = emptyMatch[0].length;
	} else {
		const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(
			withoutBom,
		);
		if (match) {
			bodyStartInRest = match[0].length;
		}
	}

	const afterFrontmatter = withoutBom.slice(bodyStartInRest);
	const leadingBlanks = LEADING_BLANK_LINES_RE.exec(afterFrontmatter);
	const blankLen = leadingBlanks ? leadingBlanks[0].length : 0;

	return {
		body: afterFrontmatter.slice(blankLen),
		bodyStartOffset: bomOffset + bodyStartInRest + blankLen,
	};
}

/**
 * Extracts renderable Markdown content for a hover preview.
 * When `subpathRange` is supplied (resolved from a `#Heading` or `#^block` subpath),
 * slices that section; otherwise strips YAML frontmatter and returns the note body.
 */
export function extractPreviewMarkdown(
	content: string,
	subpathRange?: SubpathOffsetRange | null,
): string {
	if (subpathRange) {
		const start = Math.max(0, Math.min(subpathRange.startOffset, content.length));
		const rawEnd =
			subpathRange.endOffset === null
				? content.length
				: subpathRange.endOffset;
		const end = Math.max(start, Math.min(rawEnd, content.length));
		const slice = content.slice(start, end);
		const normalized =
			start === 0 ? stripYamlFrontmatter(slice).body : slice;
		return normalized.replace(LEADING_BLANK_LINES_RE, '').trimEnd();
	}

	const { body } = stripYamlFrontmatter(content);
	return body.trimEnd();
}

/**
 * Resolves the popup header title and optional subpath badge text for a linked note.
 */
export function resolvePreviewTitle(
	fileBasename: string,
	frontmatterName?: unknown,
	subpath?: string | null,
): PreviewTitleInfo {
	const cleanFmName =
		typeof frontmatterName === 'string' ? frontmatterName.trim() : '';
	const title = cleanFmName || fileBasename;

	const cleanSubpath = subpath?.trim() ?? '';
	const subpathLabel = cleanSubpath
		? cleanSubpath.startsWith('#')
			? cleanSubpath
			: `#${cleanSubpath}`
		: null;

	return { title, subpathLabel };
}

/**
 * Computes fixed viewport coordinates for a hover popover anchored to `anchor`.
 * Prefers placing the popover below the anchor, flips above when space below is
 * insufficient and space above is larger, and clamps within the viewport margins.
 */
export function computePopoverPosition(
	anchor: RectLike,
	popover: SizeLike,
	viewport: SizeLike,
	options?: PositionOptions,
): PopoverPosition {
	const gap = options?.gap ?? 8;
	const margin = options?.margin ?? 12;

	if (options?.preferSide) {
		const spaceRight = viewport.width - anchor.right - gap - margin;
		const spaceLeft = anchor.left - gap - margin;
		const maxTop = Math.max(margin, viewport.height - popover.height - margin);
		const sideTop = Math.round(Math.max(margin, Math.min(anchor.top, maxTop)));

		if (popover.width <= spaceRight) {
			return {
				top: sideTop,
				left: Math.round(anchor.right + gap),
				placement: 'right',
			};
		}
		if (popover.width <= spaceLeft) {
			return {
				top: sideTop,
				left: Math.round(anchor.left - gap - popover.width),
				placement: 'left',
			};
		}
	}

	const spaceBelow = viewport.height - anchor.bottom - gap - margin;
	const spaceAbove = anchor.top - gap - margin;

	let placement: 'below' | 'above';
	let rawTop: number;

	if (popover.height <= spaceBelow || spaceBelow >= spaceAbove) {
		placement = 'below';
		rawTop = anchor.bottom + gap;
	} else {
		placement = 'above';
		rawTop = anchor.top - gap - popover.height;
	}

	const maxTop = Math.max(margin, viewport.height - popover.height - margin);
	const top = Math.round(Math.max(margin, Math.min(rawTop, maxTop)));

	const maxLeft = Math.max(margin, viewport.width - popover.width - margin);
	const left = Math.round(Math.max(margin, Math.min(anchor.left, maxLeft)));

	return { top, left, placement };
}
