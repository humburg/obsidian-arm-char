export const TECHNIQUES = [
	'Creo',
	'Intellego',
	'Muto',
	'Perdo',
	'Rego',
] as const;

export type Technique = (typeof TECHNIQUES)[number];

export const FORMS = [
	'Animal',
	'Aquam',
	'Auram',
	'Corpus',
	'Herbam',
	'Ignem',
	'Imaginem',
	'Mentem',
	'Terram',
	'Vim',
] as const;

export type Form = (typeof FORMS)[number];

export type Art = Technique | Form;

export const CHARACTERISTIC_KEYS = [
	'int',
	'per',
	'str',
	'sta',
	'pre',
	'com',
	'dex',
	'qik',
] as const;

export type CharacteristicKey = (typeof CHARACTERISTIC_KEYS)[number];

export const CHARACTER_TYPES = ['Magus', 'Companion', 'Grog'] as const;

export type CharacterType = (typeof CHARACTER_TYPES)[number];

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;

export type Season = (typeof SEASONS)[number];

/** Wikilink string referencing another Obsidian note, e.g. `[[Ball-of-Abysmal-Flame]]`. */
export type LinkRef = string;
