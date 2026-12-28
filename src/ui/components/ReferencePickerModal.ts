import { App, FuzzyMatch, FuzzySuggestModal } from 'obsidian';
import type { ReferenceIndex } from '../../vault/reference-index';
import type {
	AbilityRef,
	ArmorRef,
	FlawRef,
	SpellRef,
	VirtueRef,
	WeaponRef,
} from '../../vault/reference-types';
import { formatWikilink } from '../../vault/wikilink';

export type PickerKind =
	| 'ability'
	| 'virtue'
	| 'flaw'
	| 'spell'
	| 'armor'
	| 'weapon';

export interface ReferencePickerItem {
	ref: string;
	label: string;
	subtitle: string;
	isCustom?: boolean;
}

function formatAbilityOption(item: AbilityRef): ReferencePickerItem {
	const details = [item.abilityType];
	if (item.specialties.length > 0) {
		details.push(item.specialties.slice(0, 3).join(', '));
	}
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		subtitle: details.filter(Boolean).join(' · '),
	};
}

function formatVirtueFlawOption(
	item: VirtueRef | FlawRef,
): ReferencePickerItem {
	const details = [item.cost, ...item.types].filter(Boolean);
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		subtitle: details.join(' · '),
	};
}

function formatSpellOption(item: SpellRef): ReferencePickerItem {
	const rdt = [item.range, item.duration, item.target]
		.filter(Boolean)
		.join(' / ');
	const levelLabel = item.isGeneral
		? 'Gen'
		: item.level !== null
			? String(item.level)
			: '';
	const arts = item.arts || `${item.technique} ${item.form}`.trim();
	const head = `${[arts, levelLabel].filter(Boolean).join(' ')}${
		item.ritual ? ' (Ritual)' : ''
	}`;
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		subtitle: [head, rdt].filter(Boolean).join(' · '),
	};
}

function formatArmorOption(item: ArmorRef): ReferencePickerItem {
	const parts: string[] = [];
	if (item.partialProt !== null || item.fullProt !== null) {
		parts.push(`Prot ${item.partialProt ?? '—'}/${item.fullProt ?? '—'}`);
	}
	if (item.partialLoad !== null || item.fullLoad !== null) {
		parts.push(`Load ${item.partialLoad ?? '—'}/${item.fullLoad ?? '—'}`);
	}
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		subtitle: parts.join(' · '),
	};
}

function formatWeaponOption(item: WeaponRef): ReferencePickerItem {
	const parts: string[] = [];
	if (item.ability) {
		parts.push(item.ability);
	}
	if (item.init !== null) {
		parts.push(`Init ${item.init >= 0 ? `+${item.init}` : item.init}`);
	}
	if (item.atk !== null) {
		parts.push(`Atk ${item.atk >= 0 ? `+${item.atk}` : item.atk}`);
	}
	if (item.dfn !== null) {
		parts.push(`Dfn ${item.dfn >= 0 ? `+${item.dfn}` : item.dfn}`);
	}
	if (item.dam !== null) {
		parts.push(`Dam ${item.dam >= 0 ? `+${item.dam}` : item.dam}`);
	}
	return {
		ref: formatWikilink(item.basename, item.name),
		label: item.name,
		subtitle: parts.join(' · '),
	};
}

const PICKER_PLACEHOLDERS: Record<PickerKind, string> = {
	ability: 'Select an ability or type a custom name...',
	virtue: 'Select a virtue or type a custom name...',
	flaw: 'Select a flaw or type a custom name...',
	spell: 'Select a spell or type a custom name...',
	armor: 'Select armor or type a custom name...',
	weapon: 'Select a weapon or type a custom name...',
};

export interface ReferencePickerOptions {
	/** Optional filter restricting which Ability notes are displayed in the picker. */
	abilityFilter?: (ability: AbilityRef) => boolean;
}

/**
 * Native Obsidian fuzzy-search picker for adding vault reference notes (with custom entry fallback).
 */
export class ReferencePickerModal extends FuzzySuggestModal<ReferencePickerItem> {
	private readonly items: ReferencePickerItem[];
	private readonly onSelect: (item: ReferencePickerItem) => void;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		kind: PickerKind,
		onSelect: (item: ReferencePickerItem) => void,
		options?: ReferencePickerOptions,
	) {
		super(app);
		this.onSelect = onSelect;
		this.setPlaceholder(PICKER_PLACEHOLDERS[kind]);

		switch (kind) {
			case 'ability': {
				const abilities = referenceIndex.listAbilities();
				const filtered = options?.abilityFilter
					? abilities.filter(options.abilityFilter)
					: abilities;
				this.items = filtered.map(formatAbilityOption);
				break;
			}
			case 'virtue':
				this.items = referenceIndex.listVirtues().map(formatVirtueFlawOption);
				break;
			case 'flaw':
				this.items = referenceIndex.listFlaws().map(formatVirtueFlawOption);
				break;
			case 'spell':
				this.items = referenceIndex.listSpells().map(formatSpellOption);
				break;
			case 'armor':
				this.items = referenceIndex.listArmor().map(formatArmorOption);
				break;
			case 'weapon':
				this.items = referenceIndex.listWeapons().map(formatWeaponOption);
				break;
		}
	}

	getItems(): ReferencePickerItem[] {
		return this.items;
	}

	getItemText(item: ReferencePickerItem): string {
		return item.subtitle ? `${item.label} ${item.subtitle}` : item.label;
	}

	override getSuggestions(query: string): FuzzyMatch<ReferencePickerItem>[] {
		const results = super.getSuggestions(query);
		const trimmed = query.trim();
		if (trimmed.length === 0) {
			return results;
		}

		const lower = trimmed.toLowerCase();
		const hasExact = results.some(
			(entry) => entry.item.label.toLowerCase() === lower,
		);
		if (!hasExact) {
			results.push({
				item: {
					ref: formatWikilink(trimmed),
					label: trimmed,
					subtitle: 'Add custom entry',
					isCustom: true,
				},
				match: { score: -1000, matches: [] },
			});
		}

		return results;
	}

	override renderSuggestion(
		match: FuzzyMatch<ReferencePickerItem>,
		el: HTMLElement,
	): void {
		const item = match.item;
		const titleEl = el.createDiv({ cls: 'arm-picker-title' });
		titleEl.setText(item.isCustom ? `Add "${item.label}"` : item.label);
		if (item.subtitle) {
			const subEl = el.createDiv({ cls: 'arm-picker-subtitle' });
			subEl.setText(item.subtitle);
		}
	}

	onChooseItem(item: ReferencePickerItem): void {
		this.onSelect(item);
	}
}
