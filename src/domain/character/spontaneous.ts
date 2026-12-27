import { stripYamlFrontmatter } from '../../vault/note-preview';
import type { Technique } from '../shared/types';
import type { TeFoCastingStats } from './tefo';

export interface SpellParameterOption {
	name: string;
	magnitude: number;
	intellegoOnly?: boolean;
}

/** Ars Magica 5th Edition core Ranges legal for spontaneous casting. */
export const SPONTANEOUS_RANGES: readonly SpellParameterOption[] = [
	{ name: 'Personal', magnitude: 0 },
	{ name: 'Touch', magnitude: 1 },
	{ name: 'Eye', magnitude: 1 },
	{ name: 'Voice', magnitude: 2 },
	{ name: 'Sight', magnitude: 3 },
	{ name: 'Arcane Connection', magnitude: 4 },
];

/** Ars Magica 5th Edition core Durations legal for spontaneous casting (Ritual-only Year omitted). */
export const SPONTANEOUS_DURATIONS: readonly SpellParameterOption[] = [
	{ name: 'Momentary', magnitude: 0 },
	{ name: 'Concentration', magnitude: 1 },
	{ name: 'Diameter', magnitude: 1 },
	{ name: 'Sun', magnitude: 2 },
	{ name: 'Ring', magnitude: 2 },
	{ name: 'Moon', magnitude: 3 },
];

/** Ars Magica 5th Edition core Targets legal for spontaneous casting (Ritual-only Boundary omitted). */
export const SPONTANEOUS_TARGETS: readonly SpellParameterOption[] = [
	{ name: 'Individual', magnitude: 0 },
	{ name: 'Circle', magnitude: 0 },
	{ name: 'Taste', magnitude: 0, intellegoOnly: true },
	{ name: 'Part', magnitude: 1 },
	{ name: 'Touch', magnitude: 1, intellegoOnly: true },
	{ name: 'Group', magnitude: 2 },
	{ name: 'Room', magnitude: 2 },
	{ name: 'Smell', magnitude: 2, intellegoOnly: true },
	{ name: 'Structure', magnitude: 3 },
	{ name: 'Hearing', magnitude: 3, intellegoOnly: true },
	{ name: 'Vision', magnitude: 4, intellegoOnly: true },
];

/** Returns spontaneous-legal Target options for a Technique (sensory targets for Intellego only). */
export function getSpontaneousTargets(
	technique: Technique,
): readonly SpellParameterOption[] {
	if (technique === 'Intellego') {
		return SPONTANEOUS_TARGETS;
	}
	return SPONTANEOUS_TARGETS.filter((option) => !option.intellegoOnly);
}

export interface ParsedGuidelineEntry {
	id: string;
	level: number | null;
	levelLabel: string;
	isGeneral: boolean;
	description: string;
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
}

const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})/;
const KNOWN_SPELLS_RE = /^##\s+Known\s+Spells\b/i;
const LEVEL_HEADING_RE = /^#{2,4}\s+(?:Level|Base)\s+(.+?)\s*$/i;
const BULLET_RE = /^\s*[-*•]\s+(.+)$/;
const BLOCK_ID_RE = /\s+\^[A-Za-z0-9-]+$/;
const WIKILINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;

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

/**
 * Parses a compendium or homebrew Spell Guidelines Markdown note into grouped selectable entries.
 * Strips YAML frontmatter, skips fenced code blocks, stops before `## Known Spells`,
 * and cleans trailing Obsidian block IDs and inline wikilinks.
 */
export function parseGuidelineEntries(
	rawMarkdown: string,
): ParsedGuidelineDocument {
	const { body } = stripYamlFrontmatter(rawMarkdown);
	const lines = body.split(/\r?\n/);

	const groups: ParsedGuidelineGroup[] = [];
	const entries: ParsedGuidelineEntry[] = [];

	let activeFenceChar: string | null = null;
	let activeFenceLen = 0;
	let currentGroup: ParsedGuidelineGroup | null = null;
	let lastEntry: ParsedGuidelineEntry | null = null;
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
			let level: number | null = null;
			let isGeneral = false;
			let levelLabel = rawToken;

			if (/^\d+$/.test(rawToken)) {
				level = Number(rawToken);
				levelLabel = `Level ${level}`;
			} else if (/^general$/i.test(rawToken)) {
				isGeneral = true;
				levelLabel = 'General';
			}

			currentGroup = {
				level,
				levelLabel,
				isGeneral,
				entries: [],
			};
			groups.push(currentGroup);
			lastEntry = null;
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
			const entry: ParsedGuidelineEntry = {
				id: `g-${nextId++}`,
				level: currentGroup.level,
				levelLabel: currentGroup.levelLabel,
				isGeneral: currentGroup.isGeneral,
				description,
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
			}
		} else if (trimmed.length === 0) {
			lastEntry = null;
		}
	}

	const nonEmptyGroups = groups.filter((group) => group.entries.length > 0);
	return { groups: nonEmptyGroups, entries };
}

/** Maximum spell level allowed for spontaneous casting in Ars Magica 5th Edition. */
export const MAX_SPONTANEOUS_LEVEL = 50;

/**
 * Applies Ars Magica 5th Edition magnitude scaling to a base level:
 * - Between Levels 1 and 5, 1 magnitude = 1 level.
 * - At Level 5 and above, 1 magnitude = 5 levels.
 * Clamps the resulting level to a minimum of 1.
 */
export function addMagnitudes(baseLevel: number, magnitudes: number): number {
	const safeBase = Math.max(
		1,
		Number.isFinite(baseLevel) ? Math.trunc(baseLevel) : 1,
	);
	const steps = Number.isFinite(magnitudes) ? Math.trunc(magnitudes) : 0;

	let level = safeBase;
	if (steps > 0) {
		for (let i = 0; i < steps; i++) {
			level = level < 5 ? level + 1 : level + 5;
		}
	} else if (steps < 0) {
		for (let i = 0; i < -steps; i++) {
			if (level <= 1) {
				return 1;
			}
			level = level <= 5 ? level - 1 : Math.max(5, level - 5);
		}
	}

	return Math.max(1, level);
}

export interface SpontaneousDesignInput {
	baseLevel: number;
	range: SpellParameterOption;
	duration: SpellParameterOption;
	target: SpellParameterOption;
	additionalMagnitudes: number;
}

export interface SpontaneousSpellDesign {
	baseLevel: number;
	range: SpellParameterOption;
	duration: SpellParameterOption;
	target: SpellParameterOption;
	additionalMagnitudes: number;
	totalMagnitudes: number;
	finalLevel: number;
	exceedsSpontaneousLimit: boolean;
	canCastWithoutFatigue: boolean;
	fatigueDivisor: 2 | 4;
	neededStressDie: number;
}

/**
 * Computes the final level, magnitude total, Ritual-limit status, and spontaneous casting
 * feasibility (No-Fatigue auto-cast and minimum Fatigue stress die) for a designed effect.
 */
export function computeSpontaneousDesign(
	input: SpontaneousDesignInput,
	stats: TeFoCastingStats,
): SpontaneousSpellDesign {
	const baseLevel = Math.max(
		1,
		Number.isFinite(input.baseLevel) ? Math.trunc(input.baseLevel) : 1,
	);
	const additionalMagnitudes = Number.isFinite(input.additionalMagnitudes)
		? Math.trunc(input.additionalMagnitudes)
		: 0;

	const totalMagnitudes =
		input.range.magnitude +
		input.duration.magnitude +
		input.target.magnitude +
		additionalMagnitudes;

	const finalLevel = addMagnitudes(baseLevel, totalMagnitudes);
	const exceedsSpontaneousLimit = finalLevel > MAX_SPONTANEOUS_LEVEL;
	const canCastWithoutFatigue =
		!exceedsSpontaneousLimit && stats.spontaneousNoFatigue >= finalLevel;
	const fatigueDivisor: 2 | 4 = stats.isDeficient ? 4 : 2;
	const neededStressDie = Math.max(
		0,
		finalLevel * fatigueDivisor - stats.unhalvedTotal,
	);

	return {
		baseLevel,
		range: input.range,
		duration: input.duration,
		target: input.target,
		additionalMagnitudes,
		totalMagnitudes,
		finalLevel,
		exceedsSpontaneousLimit,
		canCastWithoutFatigue,
		fatigueDivisor,
		neededStressDie,
	};
}
