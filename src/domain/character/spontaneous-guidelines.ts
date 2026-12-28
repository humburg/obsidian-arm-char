import { stripYamlFrontmatter } from '../../vault/note-preview';

export interface ParsedGuidelineEntry {
	id: string;
	level: number | null;
	levelLabel: string;
	isGeneral: boolean;
	description: string;
	requiresRitual: boolean;
	baseRange: string;
	baseDuration: string;
	baseTarget: string;
	hasCustomBaseRdt: boolean;
}

export interface ParsedGuidelineGroup {
	level: number | null;
	levelLabel: string;
	isGeneral: boolean;
	entries: ParsedGuidelineEntry[];
}

export interface ParsedGuidelineDocument {
	groups: ParsedGuidelineGroup[];
	entries: ParsedGuidelineEntry[];
	notes: string[];
}

const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})/;
const KNOWN_SPELLS_RE = /^##\s+Known\s+Spells\b/i;
const LEVEL_HEADING_RE = /^#{2,4}\s+(?:Level|Base)\s+(.+?)\s*$/i;
const BULLET_RE = /^\s*[-*•]\s+(.+)$/;
const BLOCK_ID_RE = /\s+\^[A-Za-z0-9-]+$/;
const WIKILINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;
const RITUAL_TAG_RE = /\(\s*ritual\s*\)/i;
const RDT_TUPLE_RE = /\(\s*([A-Za-z][A-Za-z ]*?)\s*,\s*([A-Za-z][A-Za-z ]*?)\s*,\s*([A-Za-z][A-Za-z ]*?)\s*\)/g;
const TARGET_TAG_RE = /\(\s*([A-Za-z]+)\s+target\s*\)/i;

const CANONICAL_RANGES = new Map<string, string>([
	['personal', 'Personal'],
	['touch', 'Touch'],
	['eye', 'Eye'],
	['voice', 'Voice'],
	['sight', 'Sight'],
	['arcane connection', 'Arcane Connection'],
]);

const CANONICAL_DURATIONS = new Map<string, string>([
	['momentary', 'Momentary'],
	['concentration', 'Concentration'],
	['diameter', 'Diameter'],
	['sun', 'Sun'],
	['ring', 'Ring'],
	['moon', 'Moon'],
	['year', 'Year'],
]);

const CANONICAL_TARGETS = new Map<string, string>([
	['individual', 'Individual'],
	['circle', 'Circle'],
	['part', 'Part'],
	['group', 'Group'],
	['room', 'Room'],
	['structure', 'Structure'],
	['boundary', 'Boundary'],
	['taste', 'Taste'],
	['touch', 'Touch'],
	['smell', 'Smell'],
	['hearing', 'Hearing'],
	['vision', 'Vision'],
]);

function cleanGuidelineBullet(raw: string): string {
	return raw
		.replace(BLOCK_ID_RE, '')
		.replace(WIKILINK_RE, (_match, target: string, alias?: string) => {
			const label = (alias ?? target).trim();
			return label.replace(/-/g, ' ');
		})
		.replace(/\s+/g, ' ')
		.trim();
}

function extractGuidelineMetadata(description: string): {
	requiresRitual: boolean;
	baseRange: string;
	baseDuration: string;
	baseTarget: string;
	hasCustomBaseRdt: boolean;
} {
	const requiresRitual = RITUAL_TAG_RE.test(description);
	let baseRange = 'Personal';
	let baseDuration = 'Momentary';
	let baseTarget = 'Individual';

	RDT_TUPLE_RE.lastIndex = 0;
	let tupleMatch = RDT_TUPLE_RE.exec(description);
	while (tupleMatch) {
		const r = CANONICAL_RANGES.get((tupleMatch[1] ?? '').trim().toLowerCase());
		const d = CANONICAL_DURATIONS.get((tupleMatch[2] ?? '').trim().toLowerCase());
		const t = CANONICAL_TARGETS.get((tupleMatch[3] ?? '').trim().toLowerCase());
		if (r && d && t) {
			baseRange = r;
			baseDuration = d;
			baseTarget = t;
			break;
		}
		tupleMatch = RDT_TUPLE_RE.exec(description);
	}

	if (baseRange === 'Personal' && baseDuration === 'Momentary' && baseTarget === 'Individual') {
		const targetMatch = TARGET_TAG_RE.exec(description);
		const matchedTarget = targetMatch?.[1]
			? CANONICAL_TARGETS.get(targetMatch[1].trim().toLowerCase())
			: undefined;
		if (matchedTarget) {
			baseTarget = matchedTarget;
		}
	}

	const hasCustomBaseRdt =
		baseRange !== 'Personal' ||
		baseDuration !== 'Momentary' ||
		baseTarget !== 'Individual';

	return {
		requiresRitual,
		baseRange,
		baseDuration,
		baseTarget,
		hasCustomBaseRdt,
	};
}

/**
 * Parses a compendium or homebrew Spell Guidelines Markdown note into grouped selectable entries
 * and separate modifier notes (`### Level Notes`).
 * Strips YAML frontmatter, skips fenced code blocks, stops before `## Known Spells`,
 * cleans trailing Obsidian block IDs and inline wikilinks, and detects `(Ritual)` and
 * non-default base R/D/T annotations such as `(Touch, Ring, Circle)` and `(Vision target)`.
 */
export function parseGuidelineEntries(
	rawMarkdown: string,
): ParsedGuidelineDocument {
	const { body } = stripYamlFrontmatter(rawMarkdown);
	const lines = body.split(/\r?\n/);

	const groups: ParsedGuidelineGroup[] = [];
	const entries: ParsedGuidelineEntry[] = [];
	const notes: string[] = [];

	let activeFenceChar: string | null = null;
	let activeFenceLen = 0;
	let currentGroup: ParsedGuidelineGroup | null = null;
	let inNotesSection = false;
	let lastEntry: ParsedGuidelineEntry | null = null;
	let lastNoteIndex: number | null = null;
	let nextId = 1;

	for (const line of lines) {
		const fenceMatch = FENCE_RE.exec(line);
		if (fenceMatch?.[1]) {
			const marker = fenceMatch[1];
			const char = marker[0] ?? '';
			if (activeFenceChar === null) {
				activeFenceChar = char;
				activeFenceLen = marker.length;
			} else if (
				char === activeFenceChar &&
				marker.length >= activeFenceLen &&
				/^[ \t]*$/.test(line.slice(fenceMatch[0].length))
			) {
				activeFenceChar = null;
				activeFenceLen = 0;
			}
			continue;
		}
		if (activeFenceChar !== null) {
			continue;
		}

		const trimmed = line.trim();
		if (KNOWN_SPELLS_RE.test(trimmed)) {
			break;
		}

		const headingMatch = LEVEL_HEADING_RE.exec(trimmed);
		if (headingMatch?.[1]) {
			const rawToken = headingMatch[1].trim();
			lastEntry = null;
			lastNoteIndex = null;

			if (/^\d+$/.test(rawToken)) {
				const level = Number(rawToken);
				inNotesSection = false;
				currentGroup = {
					level,
					levelLabel: `Level ${level}`,
					isGeneral: false,
					entries: [],
				};
				groups.push(currentGroup);
			} else if (/^general$/i.test(rawToken)) {
				inNotesSection = false;
				currentGroup = {
					level: null,
					levelLabel: 'General',
					isGeneral: true,
					entries: [],
				};
				groups.push(currentGroup);
			} else {
				// Non-level headings such as `### Level Notes` are captured as advisory notes, not base levels.
				currentGroup = null;
				inNotesSection = true;
			}
			continue;
		}

		if (inNotesSection) {
			const bulletMatch = BULLET_RE.exec(line);
			if (bulletMatch?.[1]) {
				const cleaned = cleanGuidelineBullet(bulletMatch[1]);
				if (cleaned) {
					notes.push(cleaned);
					lastNoteIndex = notes.length - 1;
				}
			} else if (
				lastNoteIndex !== null &&
				/^\s{2,}\S/.test(line) &&
				!trimmed.startsWith('#')
			) {
				const extra = cleanGuidelineBullet(trimmed);
				if (extra) {
					notes[lastNoteIndex] = `${notes[lastNoteIndex]} ${extra}`;
				}
			} else if (trimmed.length === 0) {
				lastNoteIndex = null;
			}
			continue;
		}

		if (!currentGroup) {
			continue;
		}

		const bulletMatch = BULLET_RE.exec(line);
		if (bulletMatch?.[1]) {
			const description = cleanGuidelineBullet(bulletMatch[1]);
			if (!description) {
				continue;
			}
			const meta = extractGuidelineMetadata(description);
			const entry: ParsedGuidelineEntry = {
				id: `g-${nextId++}`,
				level: currentGroup.level,
				levelLabel: currentGroup.levelLabel,
				isGeneral: currentGroup.isGeneral,
				description,
				...meta,
			};
			currentGroup.entries.push(entry);
			entries.push(entry);
			lastEntry = entry;
			continue;
		}

		if (lastEntry && /^\s{2,}\S/.test(line) && !trimmed.startsWith('#')) {
			const extra = cleanGuidelineBullet(trimmed);
			if (extra) {
				lastEntry.description = `${lastEntry.description} ${extra}`;
				const updatedMeta = extractGuidelineMetadata(lastEntry.description);
				lastEntry.requiresRitual = updatedMeta.requiresRitual;
				lastEntry.baseRange = updatedMeta.baseRange;
				lastEntry.baseDuration = updatedMeta.baseDuration;
				lastEntry.baseTarget = updatedMeta.baseTarget;
				lastEntry.hasCustomBaseRdt = updatedMeta.hasCustomBaseRdt;
			}
		} else if (trimmed.length === 0) {
			lastEntry = null;
		}
	}

	const nonEmptyGroups = groups.filter((group) => group.entries.length > 0);
	return { groups: nonEmptyGroups, entries, notes };
}
