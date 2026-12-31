import type {
	ArmorRef,
	FormulaItemRef,
	GearRef,
	ThingOfVirtueRef,
	WeaponKind,
	WeaponRef,
} from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';
import { formatLoad, isLordsOfMenArmor } from './equipment-rules';

export interface SearchMatchScore {
	score: number;
}

export type EquipmentSearchScorer = (text: string) => SearchMatchScore | null;
export type EquipmentScorerFactory = (query: string) => EquipmentSearchScorer;

function defaultFormatRef(item: { basename: string; name: string }): string {
	return formatWikilink(item.basename, item.name);
}

function defaultTokenScore(
	haystack: string,
	name: string,
	tokens: readonly string[],
): number | null {
	const lowerHay = haystack.toLowerCase();
	for (const token of tokens) {
		if (!lowerHay.includes(token)) {
			return null;
		}
	}
	const lowerName = name.toLowerCase();
	const joined = tokens.join(' ');
	if (lowerName === joined) return 100;
	if (lowerName.startsWith(joined)) return 50;
	if (lowerName.includes(joined)) return 25;
	return 0;
}

function rankItems<T extends { name: string }>(
	items: readonly T[],
	query: string,
	getSearchText: (item: T) => string,
	createScorer?: EquipmentScorerFactory,
): T[] {
	const trimmed = query.trim();
	if (!trimmed) {
		return [...items].sort((a, b) => a.name.localeCompare(b.name));
	}
	if (createScorer) {
		const scorer = createScorer(trimmed);
		const scored: { item: T; score: number }[] = [];
		for (const item of items) {
			const nameMatch = scorer(item.name);
			const fullMatch = scorer(getSearchText(item));
			if (!nameMatch && !fullMatch) {
				continue;
			}
			const score =
				nameMatch && fullMatch
					? Math.max(nameMatch.score, fullMatch.score)
					: (nameMatch ?? fullMatch)!.score;
			scored.push({ item, score });
		}
		scored.sort(
			(a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name),
		);
		return scored.map((entry) => entry.item);
	}
	const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
	const scored: { item: T; score: number }[] = [];
	for (const item of items) {
		const score = defaultTokenScore(getSearchText(item), item.name, tokens);
		if (score !== null) {
			scored.push({ item, score });
		}
	}
	scored.sort(
		(a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name),
	);
	return scored.map((entry) => entry.item);
}

// ---------------------------------------------------------------------------
// Armor Picker
// ---------------------------------------------------------------------------

export interface ArmorPickerFilters {
	query: string;
	armorType: string;
	includeAnimal: boolean;
}

export interface ArmorPickerOptions {
	lordsOfMenArmor: boolean;
	formatRef?: (item: ArmorRef) => string;
}

export interface ArmorPickerOption {
	ref: string;
	label: string;
	armorType: string;
	defaultCoverage: 'partial' | 'full';
	subtitle: string;
	source: string | null;
	perceptionPenalty: number | null;
	animalOnly: boolean;
	isCustom: boolean;
	item?: ArmorRef;
}

export interface PickerResult<TOption> {
	options: TOption[];
	matchedCount: number;
	totalCount: number;
}

function getArmorSubtitle(item: ArmorRef): string {
	const parts: string[] = [];
	const hasPartial = item.partialProt !== null || item.partialLoad !== null;
	const hasFull = item.fullProt !== null || item.fullLoad !== null;
	if (hasPartial && hasFull) {
		parts.push(`Prot ${item.partialProt ?? '—'}/${item.fullProt ?? '—'}`);
		parts.push(
			`Load ${item.partialLoad !== null ? formatLoad(item.partialLoad) : '—'}/${item.fullLoad !== null ? formatLoad(item.fullLoad) : '—'}`,
		);
	} else if (hasFull) {
		parts.push(`Full Prot ${item.fullProt ?? '—'}`);
		if (item.fullLoad !== null) {
			parts.push(`Load ${formatLoad(item.fullLoad)}`);
		}
	} else if (hasPartial) {
		parts.push(`Prot ${item.partialProt ?? '—'}`);
		if (item.partialLoad !== null) {
			parts.push(`Load ${formatLoad(item.partialLoad)}`);
		}
	}
	if (item.perceptionPenalty !== null && item.perceptionPenalty !== 0) {
		parts.push(`Per ${item.perceptionPenalty}`);
	}
	if (item.cost) {
		parts.push(item.cost);
	}
	if (item.source && item.source !== 'Definitive Edition') {
		parts.push(item.source);
	}
	return parts.join(' · ');
}

export function extractArmorTypes(
	items: readonly ArmorRef[],
	options: Pick<ArmorPickerOptions, 'lordsOfMenArmor'>,
	includeAnimal: boolean,
): string[] {
	const order = ['Body Armor', 'Helmet', 'Surcoat/Greaves', 'Barding'];
	const seen = new Set<string>();
	for (const item of items) {
		if (!options.lordsOfMenArmor && isLordsOfMenArmor(item)) {
			continue;
		}
		if (!includeAnimal && item.animalOnly) {
			continue;
		}
		seen.add(item.armorType || 'Body Armor');
	}
	return Array.from(seen).sort((a, b) => {
		const ai = order.indexOf(a);
		const bi = order.indexOf(b);
		if (ai !== -1 && bi !== -1) return ai - bi;
		if (ai !== -1) return -1;
		if (bi !== -1) return 1;
		return a.localeCompare(b);
	});
}

export function filterAndRankArmor(
	items: readonly ArmorRef[],
	filters: ArmorPickerFilters,
	options: ArmorPickerOptions,
	createScorer?: EquipmentScorerFactory,
): PickerResult<ArmorPickerOption> {
	const formatRef = options.formatRef ?? defaultFormatRef;
	const eligible = items.filter((item) => {
		if (!options.lordsOfMenArmor && isLordsOfMenArmor(item)) {
			return false;
		}
		if (!filters.includeAnimal && item.animalOnly) {
			return false;
		}
		return true;
	});

	const normType = filters.armorType.trim().toLowerCase();
	const filtered = normType
		? eligible.filter(
				(item) => (item.armorType || 'Body Armor').toLowerCase() === normType,
			)
		: eligible;

	const ranked = rankItems(
		filtered,
		filters.query,
		(item) =>
			[
				item.name,
				...item.aliases,
				item.armorType,
				item.cost ?? '',
				item.source ?? '',
			]
				.filter(Boolean)
				.join(' '),
		createScorer,
	);

	const optionsList: ArmorPickerOption[] = ranked.map((item) => {
		const hasPartial = item.partialProt !== null || item.partialLoad !== null;
		const hasFull = item.fullProt !== null || item.fullLoad !== null;
		const defaultCoverage: 'partial' | 'full' =
			!hasPartial && hasFull ? 'full' : 'partial';
		return {
			ref: formatRef(item),
			label: item.name,
			armorType: item.armorType || 'Body Armor',
			defaultCoverage,
			subtitle: getArmorSubtitle(item),
			source: item.source,
			perceptionPenalty: item.perceptionPenalty,
			animalOnly: item.animalOnly,
			isCustom: false,
			item,
		};
	});

	const trimmedQuery = filters.query.trim();
	if (
		trimmedQuery.length > 0 &&
		!optionsList.some(
			(opt) => opt.label.toLowerCase() === trimmedQuery.toLowerCase(),
		)
	) {
		optionsList.push({
			ref: formatWikilink(trimmedQuery),
			label: trimmedQuery,
			armorType: 'Body Armor',
			defaultCoverage: 'partial',
			subtitle: 'Add custom armor',
			source: null,
			perceptionPenalty: null,
			animalOnly: false,
			isCustom: true,
		});
	}

	return {
		options: optionsList,
		matchedCount: ranked.length,
		totalCount: eligible.length,
	};
}

// ---------------------------------------------------------------------------
// Weapon Picker
// ---------------------------------------------------------------------------

export interface WeaponPickerFilters {
	query: string;
	kind: '' | WeaponKind;
	ability: string;
	includeAnimal: boolean;
}

export interface WeaponPickerOptions {
	lordsOfMenCrossbows: boolean;
	formatRef?: (item: WeaponRef) => string;
}

export interface WeaponPickerOption {
	ref: string;
	label: string;
	weaponKind: WeaponKind;
	ability: string;
	subtitle: string;
	twoHanded: boolean;
	damageTypes: string[];
	availability: string | null;
	source: string | null;
	isCustom: boolean;
	item?: WeaponRef;
}

function isCrossbowWeapon(item: WeaponRef): boolean {
	const trailing = (item.ability.split(/[/\\]/).pop() ?? item.ability)
		.trim()
		.toLowerCase();
	return trailing === 'crossbow' || trailing === 'crossbows';
}

function formatSignedShort(val: number): string {
	return val >= 0 ? `+${val}` : String(val);
}

function getWeaponSubtitle(item: WeaponRef): string {
	const parts: string[] = [];
	if (item.ability) {
		parts.push(item.ability);
	}
	if (item.init !== null) parts.push(`Init ${formatSignedShort(item.init)}`);
	if (item.atk !== null) parts.push(`Atk ${formatSignedShort(item.atk)}`);
	if (item.dfn !== null) parts.push(`Dfn ${formatSignedShort(item.dfn)}`);
	if (item.dam !== null) parts.push(`Dam ${formatSignedShort(item.dam)}`);
	if (item.range !== null) parts.push(`Rng ${item.range}`);
	if (item.load !== null) parts.push(`Load ${formatLoad(item.load)}`);
	if (item.availability && item.availability.toLowerCase() !== 'all') {
		parts.push(item.availability);
	}
	if (item.damageTypes.length > 0) {
		parts.push(item.damageTypes.join('/'));
	}
	if (item.source && item.source !== 'Definitive Edition') {
		parts.push(item.source);
	}
	return parts.join(' · ');
}

export function extractWeaponAbilities(
	items: readonly WeaponRef[],
	options: Pick<WeaponPickerOptions, 'lordsOfMenCrossbows'>,
	filters: Pick<WeaponPickerFilters, 'kind' | 'includeAnimal'>,
): string[] {
	const order = [
		'Brawl',
		'Single Weapon',
		'Great Weapon',
		'Bows',
		'Crossbow',
		'Thrown Weapon',
	];
	const seen = new Map<string, string>();
	for (const item of items) {
		if (item.isAmmunition) continue;
		if (!filters.includeAnimal && item.animalOnly) continue;
		if (!options.lordsOfMenCrossbows && isCrossbowWeapon(item)) continue;
		if (filters.kind === '' && item.weaponKind === 'natural') continue;
		if (filters.kind !== '' && item.weaponKind !== filters.kind) continue;
		const ab = item.ability.trim();
		if (ab && !seen.has(ab.toLowerCase())) {
			seen.set(ab.toLowerCase(), ab);
		}
	}
	return Array.from(seen.values()).sort((a, b) => {
		const ai = order.indexOf(a);
		const bi = order.indexOf(b);
		if (ai !== -1 && bi !== -1) return ai - bi;
		if (ai !== -1) return -1;
		if (bi !== -1) return 1;
		return a.localeCompare(b);
	});
}

export function filterAndRankWeapons(
	items: readonly WeaponRef[],
	filters: WeaponPickerFilters,
	options: WeaponPickerOptions,
	createScorer?: EquipmentScorerFactory,
): PickerResult<WeaponPickerOption> {
	const formatRef = options.formatRef ?? defaultFormatRef;
	const eligible = items.filter((item) => {
		if (item.isAmmunition) {
			return false;
		}
		if (!filters.includeAnimal && item.animalOnly) {
			return false;
		}
		if (!options.lordsOfMenCrossbows && isCrossbowWeapon(item)) {
			return false;
		}
		return true;
	});

	const normAbility = filters.ability.trim().toLowerCase();
	const kindScoped = eligible.filter((item) => {
		if (filters.kind === '') {
			return item.weaponKind !== 'natural';
		}
		return item.weaponKind === filters.kind;
	});
	const filtered = normAbility
		? kindScoped.filter(
				(item) => item.ability.trim().toLowerCase() === normAbility,
			)
		: kindScoped;

	const ranked = rankItems(
		filtered,
		filters.query,
		(item) =>
			[
				item.name,
				...item.aliases,
				item.ability,
				item.weaponKind,
				...item.damageTypes,
				item.availability ?? '',
				item.source ?? '',
			]
				.filter(Boolean)
				.join(' '),
		createScorer,
	);

	const optionsList: WeaponPickerOption[] = ranked.map((item) => ({
		ref: formatRef(item),
		label: item.name,
		weaponKind: item.weaponKind,
		ability: item.ability,
		subtitle: getWeaponSubtitle(item),
		twoHanded: item.twoHanded,
		damageTypes: item.damageTypes,
		availability: item.availability,
		source: item.source,
		isCustom: false,
		item,
	}));

	const trimmedQuery = filters.query.trim();
	if (
		trimmedQuery.length > 0 &&
		!optionsList.some(
			(opt) => opt.label.toLowerCase() === trimmedQuery.toLowerCase(),
		)
	) {
		optionsList.push({
			ref: formatWikilink(trimmedQuery),
			label: trimmedQuery,
			weaponKind: 'melee',
			ability: '',
			subtitle: 'Add custom weapon',
			twoHanded: false,
			damageTypes: [],
			availability: null,
			source: null,
			isCustom: true,
		});
	}

	return {
		options: optionsList,
		matchedCount: ranked.length,
		totalCount: kindScoped.length,
	};
}

// ---------------------------------------------------------------------------
// Gear / Alchemy & Medicine / Things of Virtue Picker (NO Vehicles)
// ---------------------------------------------------------------------------

export type GearPickerCategory =
	| ''
	| 'gear'
	| 'alchemy-medicine'
	| 'thing-of-virtue';

export interface GearPickerCatalog {
	gear: readonly GearRef[];
	formulae: readonly FormulaItemRef[];
	thingsOfVirtue: readonly ThingOfVirtueRef[];
}

export interface GearPickerFilters {
	query: string;
	category: GearPickerCategory;
	subtype: string;
}

export interface GearPickerOptions {
	formatRef?: (item: { path: string; basename: string; name: string }) => string;
}

export interface GearPickerOption {
	ref: string;
	label: string;
	category: Exclude<GearPickerCategory, ''> | 'custom';
	subtype: string;
	subtitle: string;
	isPoison?: boolean;
	visBadge?: string;
	source: string | null;
	path?: string;
	isCustom: boolean;
}

type UnifiedGearItem = GearRef | FormulaItemRef | ThingOfVirtueRef;

function getUnifiedSubtype(item: UnifiedGearItem): string {
	switch (item.category) {
		case 'gear':
			return item.gearType;
		case 'alchemy-medicine':
			return item.formulaType;
		case 'thing-of-virtue':
			return item.virtueItemType;
	}
}

function getUnifiedSubtitle(item: UnifiedGearItem): string {
	const parts: string[] = [];
	if (item.category === 'gear') {
		if (item.ability) {
			parts.push(
				item.specialty ? `${item.ability} (${item.specialty})` : item.ability,
			);
		}
		if (item.assistance) {
			parts.push(item.assistance);
		}
		if (item.bonusNote) {
			parts.push(item.bonusNote);
		}
	} else if (item.category === 'alchemy-medicine') {
		if (item.level !== null) parts.push(`Lv ${item.level}`);
		if (item.parameter) parts.push(item.parameter);
		if (item.ability) parts.push(item.ability);
		if (item.visCost) parts.push(`Vis: ${item.visCost}`);
	} else {
		if (item.shapeMaterialBonuses.length > 0) {
			parts.push(item.shapeMaterialBonuses.join(', '));
		}
	}
	if (item.source) {
		parts.push(item.source);
	}
	return parts.join(' · ');
}

function getUnifiedSearchText(item: UnifiedGearItem): string {
	const extra =
		item.category === 'gear'
			? [
					item.gearType,
					item.ability ?? '',
					item.specialty ?? '',
					item.assistance ?? '',
					item.bonusNote ?? '',
				]
			: item.category === 'alchemy-medicine'
				? [
						item.formulaType,
						item.parameter ?? '',
						item.ability ?? '',
						item.isPoison ? 'poison' : '',
					]
				: [
						item.virtueItemType,
						item.visArt ?? '',
						...item.shapeMaterialBonuses,
					];
	return [item.name, ...item.aliases, ...extra, item.source ?? '']
		.filter(Boolean)
		.join(' ');
}

export function extractGearSubtypes(
	catalog: GearPickerCatalog,
	category: GearPickerCategory,
): string[] {
	const list: UnifiedGearItem[] =
		category === 'gear'
			? [...catalog.gear]
			: category === 'alchemy-medicine'
				? [...catalog.formulae]
				: category === 'thing-of-virtue'
					? [...catalog.thingsOfVirtue]
					: [...catalog.gear, ...catalog.formulae, ...catalog.thingsOfVirtue];
	const seen = new Set<string>();
	for (const item of list) {
		seen.add(getUnifiedSubtype(item));
	}
	return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function filterAndRankGear(
	catalog: GearPickerCatalog,
	filters: GearPickerFilters,
	options: GearPickerOptions = {},
	createScorer?: EquipmentScorerFactory,
): PickerResult<GearPickerOption> {
	const formatRef = options.formatRef ?? defaultFormatRef;
	const all: UnifiedGearItem[] = [
		...catalog.gear,
		...catalog.formulae,
		...catalog.thingsOfVirtue,
	];

	const normSub = filters.subtype.trim().toLowerCase();
	const filtered = all.filter((item) => {
		if (filters.category && item.category !== filters.category) {
			return false;
		}
		if (normSub && getUnifiedSubtype(item).toLowerCase() !== normSub) {
			return false;
		}
		return true;
	});

	const ranked = rankItems(
		filtered,
		filters.query,
		getUnifiedSearchText,
		createScorer,
	);

	const optionsList: GearPickerOption[] = ranked.map((item) => ({
		ref: formatRef(item),
		label: item.name,
		category: item.category,
		subtype: getUnifiedSubtype(item),
		subtitle: getUnifiedSubtitle(item),
		isPoison: item.category === 'alchemy-medicine' ? item.isPoison : false,
		visBadge:
			item.category === 'thing-of-virtue' &&
			item.visPawns !== null &&
			item.visPawns > 0 &&
			item.visArt
				? `${item.visPawns}p ${item.visArt}`
				: undefined,
		source: item.source,
		path: item.path,
		isCustom: false,
	}));

	const trimmedQuery = filters.query.trim();
	if (
		trimmedQuery.length > 0 &&
		!optionsList.some(
			(opt) => opt.label.toLowerCase() === trimmedQuery.toLowerCase(),
		)
	) {
		optionsList.push({
			ref: formatWikilink(trimmedQuery),
			label: trimmedQuery,
			category: 'custom',
			subtype: 'Custom',
			subtitle: 'Add custom gear item',
			source: null,
			isCustom: true,
		});
	}

	return {
		options: optionsList,
		matchedCount: ranked.length,
		totalCount: all.length,
	};
}
