import type { ReferenceLookup } from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';
import type { HermeticHouse } from '../shared/types';
import type { VirtueFlawEntry } from './types';

export interface HouseVirtueOption {
	id: string;
	label: string;
	virtueName: string;
	target?: string;
}

export interface HousePackageSpec {
	house: HermeticHouse;
	lineageType: 'True Lineage' | 'Mystery Cult' | 'Societas';
	summary: string;
	/** Fixed free virtue granted automatically (when not a player choice). */
	fixedVirtue?: {
		virtueName: string;
		target?: string;
	};
	/** Explicit player choice between named free virtues (e.g. Bonisagus, Flambeau). */
	virtueChoices?: readonly HouseVirtueOption[];
	/** Free open-choice slot description (e.g. Jerbiton, Mercere, Ex Miscellanea). */
	openChoiceNote?: string;
	/** Special Ex Miscellanea package (1 Major non-Hermetic V + 1 Minor Hermetic V + 1 Major non-Hermetic F). */
	isExMiscellanea?: boolean;
}

/**
 * Canonical Hermetic House free Virtue packages in Ars Magica 5th Edition / Definitive Edition.
 * Bonisagus grants a choice between Puissant Magic Theory (Bonisagus line) or Puissant Intrigue (Trianoma line).
 */
export const HOUSE_PACKAGES: Record<HermeticHouse, HousePackageSpec> = {
	Bjornaer: {
		house: 'Bjornaer',
		lineageType: 'Mystery Cult',
		summary: 'Shapechangers bound to an inner animal Heartbeast.',
		fixedVirtue: { virtueName: 'Heartbeast' },
	},
	Bonisagus: {
		house: 'Bonisagus',
		lineageType: 'True Lineage',
		summary:
			'Founders of Hermetic theory and politics (Bonisagus or Trianoma lineage).',
		virtueChoices: [
			{
				id: 'puissant-magic-theory',
				label: 'Puissant Magic Theory (Bonisagus line)',
				virtueName: 'Puissant Ability',
				target: 'Magic Theory',
			},
			{
				id: 'puissant-intrigue',
				label: 'Puissant Intrigue (Trianoma line)',
				virtueName: 'Puissant Ability',
				target: 'Intrigue',
			},
		],
	},
	Criamon: {
		house: 'Criamon',
		lineageType: 'Mystery Cult',
		summary: 'Mystics seeking to escape the cycle of Time through the Enigma.',
		fixedVirtue: { virtueName: 'The Enigma' },
	},
	'Ex Miscellanea': {
		house: 'Ex Miscellanea',
		lineageType: 'Societas',
		summary:
			'Diverse hedge and non-standard magical traditions welcomed into the Order.',
		isExMiscellanea: true,
		openChoiceNote:
			'Free package: 1 Major non-Hermetic Virtue, 1 Minor Hermetic Virtue, and 1 Major non-Hermetic Flaw (mark them as Free in Virtues & flaws).',
	},
	Flambeau: {
		house: 'Flambeau',
		lineageType: 'Societas',
		summary: 'Militant magi specializing in destructive Perdo or Ignem magic.',
		virtueChoices: [
			{
				id: 'puissant-ignem',
				label: 'Puissant Ignem',
				virtueName: 'Puissant Art',
				target: 'Ignem',
			},
			{
				id: 'puissant-perdo',
				label: 'Puissant Perdo',
				virtueName: 'Puissant Art',
				target: 'Perdo',
			},
		],
	},
	Guernicus: {
		house: 'Guernicus',
		lineageType: 'True Lineage',
		summary: 'Quaesitores who uphold and investigate the Code of Hermes.',
		fixedVirtue: { virtueName: 'Hermetic Prestige' },
	},
	Jerbiton: {
		house: 'Jerbiton',
		lineageType: 'Societas',
		summary:
			'Scholars of mundane beauty, art, and noble society.',
		openChoiceNote:
			'Choose any 1 Minor Virtue as your free House Virtue and mark it Free in Virtues & flaws.',
	},
	Mercere: {
		house: 'Mercere',
		lineageType: 'True Lineage',
		summary: 'Redcap messengers and the rare Gifted heirs of Mercere.',
		openChoiceNote:
			'Choose your free House Virtue (e.g. a Gifted Mercere or Redcap virtue) and mark it Free in Virtues & flaws.',
	},
	Merinita: {
		house: 'Merinita',
		lineageType: 'Mystery Cult',
		summary: 'Magi initiated into Faerie Magic and the ways of Arcadia.',
		fixedVirtue: { virtueName: 'Faerie Magic' },
	},
	Tremere: {
		house: 'Tremere',
		lineageType: 'True Lineage',
		summary: 'Disciplined, hierarchical masters of Certamen and organization.',
		fixedVirtue: {
			virtueName: 'Minor Magical Focus',
			target: 'Certamen',
		},
	},
	Tytalus: {
		house: 'Tytalus',
		lineageType: 'Societas',
		summary: 'Provocateurs who grow stronger through conflict and challenge.',
		fixedVirtue: { virtueName: 'Self-Confident' },
	},
	Verditius: {
		house: 'Verditius',
		lineageType: 'Mystery Cult',
		summary: 'Master enchanters who forge wondrous items with casting tools.',
		fixedVirtue: { virtueName: 'Verditius Magic' },
	},
};

export function getHousePackage(house: string): HousePackageSpec | null {
	const trimmed = house.trim();
	if (!trimmed) {
		return null;
	}
	const key = (Object.keys(HOUSE_PACKAGES) as HermeticHouse[]).find(
		(h) => h.toLowerCase() === trimmed.toLowerCase(),
	);
	return key ? HOUSE_PACKAGES[key] : null;
}

/**
 * Resolves a canonical Virtue name (and optional target) to a vault wikilink when indexed,
 * falling back cleanly to a plain wikilink when no compendium note is installed yet.
 */
export function resolveVirtueEntry(
	virtueName: string,
	refs: ReferenceLookup,
	target?: string,
	notes?: string,
): VirtueFlawEntry {
	const candidates = [virtueName];
	if (virtueName === 'Puissant Ability') {
		candidates.push('Puissant (Ability)', 'Puissant [Ability]');
	} else if (virtueName === 'Puissant Art') {
		candidates.push('Puissant (Art)', 'Puissant [Art]');
	}

	let matched = undefined;
	for (const candidate of candidates) {
		matched = refs.getVirtue(candidate);
		if (matched) {
			break;
		}
	}

	let resolvedTarget = target;
	if (target && virtueName === 'Puissant Ability') {
		const ab = refs.getAbility(target);
		resolvedTarget = ab ? formatWikilink(ab.basename, ab.name) : formatWikilink(target);
	}

	return {
		ref: matched
			? formatWikilink(matched.basename, matched.name)
			: formatWikilink(virtueName),
		...(resolvedTarget ? { target: resolvedTarget } : {}),
		...(notes ? { notes } : {}),
	};
}

/**
 * Returns the concrete free House Virtue entry for a House and optional choice ID,
 * or null for open-choice / custom Houses where the user selects the virtue manually.
 */
export function buildHouseFreeVirtueEntry(
	house: string,
	choiceId: string | undefined,
	refs: ReferenceLookup,
): VirtueFlawEntry | null {
	const pkg = getHousePackage(house);
	if (!pkg) {
		return null;
	}
	if (pkg.fixedVirtue) {
		return resolveVirtueEntry(
			pkg.fixedVirtue.virtueName,
			refs,
			pkg.fixedVirtue.target,
			`House ${pkg.house} free virtue`,
		);
	}
	if (pkg.virtueChoices && pkg.virtueChoices.length > 0) {
		const selected =
			pkg.virtueChoices.find((c) => c.id === choiceId) ?? pkg.virtueChoices[0];
		if (!selected) {
			return null;
		}
		return resolveVirtueEntry(
			selected.virtueName,
			refs,
			selected.target,
			`House ${pkg.house} free virtue`,
		);
	}
	return null;
}
