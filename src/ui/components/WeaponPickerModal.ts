import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import type { WeaponPickerOption } from '../../domain/character/equipment-picker';
import type { ReferenceIndex } from '../../vault/reference-index';
import { LinkPreviewController } from './LinkPreviewController';
import { WeaponPickerView } from './WeaponPickerView';

export interface WeaponPickerModalOptions {
	lordsOfMenCrossbows: boolean;
	sourcePath?: string;
}

/** Obsidian Modal host for picking Weapons with kind/ability filters and hover previews. */
export class WeaponPickerModal extends Modal {
	private readonly referenceIndex: ReferenceIndex;
	private readonly options: WeaponPickerModalOptions;
	private readonly linkPreview: LinkPreviewController;
	private readonly onSelect: (option: WeaponPickerOption) => void;
	private readonly formatRef: (item: {
		path: string;
		basename: string;
		name: string;
	}) => string;
	private readonly createScorer = (query: string) => prepareFuzzySearch(query);
	private unsubscribeIndex: (() => void) | null = null;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		onSelect: (option: WeaponPickerOption) => void,
		options: WeaponPickerModalOptions,
	) {
		super(app);
		this.referenceIndex = referenceIndex;
		this.options = options;
		this.onSelect = onSelect;
		this.formatRef = (item) => this.referenceIndex.formatNoteWikilink(item);
		this.linkPreview = new LinkPreviewController(app, {
			aboveModal: true,
			preferSide: true,
		});
	}

	onOpen(): void {
		this.modalEl.addClass('arm-spell-picker-modal');
		this.contentEl.empty();
		this.renderPicker();
		this.unsubscribeIndex = this.referenceIndex.subscribe(() => {
			this.renderPicker();
		});
	}

	private renderPicker(): void {
		render(
			h(WeaponPickerView, {
				items: this.referenceIndex.listWeapons(),
				lordsOfMenCrossbows: this.options.lordsOfMenCrossbows,
				formatRef: this.formatRef,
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
