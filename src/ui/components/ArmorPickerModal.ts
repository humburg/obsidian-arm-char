import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import type { ArmorPickerOption } from '../../domain/character/equipment-picker';
import type { ReferenceIndex } from '../../vault/reference-index';
import { ArmorPickerView } from './ArmorPickerView';
import { LinkPreviewController } from './LinkPreviewController';

export interface ArmorPickerModalOptions {
	lordsOfMenArmor: boolean;
	sourcePath?: string;
}

/** Obsidian Modal host for picking Armor with type filters, animal toggle, and hover previews. */
export class ArmorPickerModal extends Modal {
	private readonly referenceIndex: ReferenceIndex;
	private readonly options: ArmorPickerModalOptions;
	private readonly linkPreview: LinkPreviewController;
	private readonly onSelect: (option: ArmorPickerOption) => void;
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
		onSelect: (option: ArmorPickerOption) => void,
		options: ArmorPickerModalOptions,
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
			h(ArmorPickerView, {
				items: this.referenceIndex.listArmor(),
				lordsOfMenArmor: this.options.lordsOfMenArmor,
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
