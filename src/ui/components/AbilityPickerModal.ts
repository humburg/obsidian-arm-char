import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import {
	isLordsOfMenCrossbowAbility,
	type AbilityPickerOption,
} from '../../domain/character/ability-picker';
import type { ReferenceIndex } from '../../vault/reference-index';
import type { AbilityRef } from '../../vault/reference-types';
import { AbilityPickerView } from './AbilityPickerView';
import { LinkPreviewController } from './LinkPreviewController';

export interface AbilityPickerModalOptions {
	/** Optional filter restricting which vault Ability notes are displayed. */
	abilityFilter?: (ability: AbilityRef) => boolean;
	/** When false, hides the Lords of Men Crossbow ability. Defaults to true when omitted. */
	lordsOfMenCrossbows?: boolean;
	/** Optional initial ability type filter (e.g. `'Academic'`, `'Martial'`). */
	initialType?: string;
	/** Optional group ability pre-selected into the variable-part prompt step. */
	initialPendingItem?: AbilityRef;
	/** Optional modal heading (defaults to `'Add ability'`). */
	title?: string;
	/** Optional search input placeholder. */
	placeholder?: string;
	/** Source note path used for resolving links inside hover previews. */
	sourcePath?: string;
}

/**
 * Obsidian Modal host for picking Abilities with ability type filters,
 * fuzzy search over indexed vault abilities, and hover note previews.
 */
export class AbilityPickerModal extends Modal {
	private readonly referenceIndex: ReferenceIndex;
	private readonly options: AbilityPickerModalOptions;
	private readonly linkPreview: LinkPreviewController;
	private readonly onSelect: (option: AbilityPickerOption) => void;
	private readonly formatRef: (item: AbilityRef) => string;
	private readonly createScorer = (query: string) => prepareFuzzySearch(query);
	private items: AbilityRef[];
	private unsubscribeIndex: (() => void) | null = null;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		onSelect: (option: AbilityPickerOption) => void,
		options: AbilityPickerModalOptions = {},
	) {
		super(app);
		this.referenceIndex = referenceIndex;
		this.options = options;
		this.onSelect = onSelect;
		this.formatRef = (item) => this.referenceIndex.formatNoteWikilink(item);
		this.items = this.loadItems();
		this.linkPreview = new LinkPreviewController(app, {
			aboveModal: true,
			preferSide: true,
		});
	}

	private loadItems(): AbilityRef[] {
		const abilities = this.referenceIndex.listAbilities();
		const filteredLoM =
			this.options.lordsOfMenCrossbows === false
				? abilities.filter((ab) => !isLordsOfMenCrossbowAbility(ab))
				: abilities;
		return this.options.abilityFilter
			? filteredLoM.filter(this.options.abilityFilter)
			: filteredLoM;
	}

	onOpen(): void {
		this.modalEl.addClass('arm-spell-picker-modal');
		this.contentEl.empty();
		this.renderPicker();

		this.unsubscribeIndex = this.referenceIndex.subscribe(() => {
			this.items = this.loadItems();
			this.renderPicker();
		});
	}

	private renderPicker(): void {
		render(
			h(AbilityPickerView, {
				items: this.items,
				title: this.options.title,
				placeholder: this.options.placeholder,
				initialType: this.options.initialType,
				initialPendingItem: this.options.initialPendingItem,
				formatRef: this.formatRef,
				lordsOfMenCrossbows: this.options.lordsOfMenCrossbows,
				sourcePath: this.options.sourcePath,
				linkPreview: this.linkPreview,
				createScorer: this.createScorer,
				onSelect: (option) => {
					this.linkPreview.hide();
					this.close();
					this.onSelect(option);
				},
			}),
			this.contentEl,
		);
	}

	onClose(): void {
		this.unsubscribeIndex?.();
		this.unsubscribeIndex = null;
		this.linkPreview.dispose();
		render(null, this.contentEl);
		this.contentEl.empty();
	}
}
