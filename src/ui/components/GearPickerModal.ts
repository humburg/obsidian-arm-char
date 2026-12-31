import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import type {
	GearPickerCatalog,
	GearPickerCategory,
	GearPickerOption,
} from '../../domain/character/equipment-picker';
import type { ReferenceIndex } from '../../vault/reference-index';
import { GearPickerView } from './GearPickerView';
import { LinkPreviewController } from './LinkPreviewController';

export interface GearPickerModalOptions {
	initialCategory?: GearPickerCategory;
	title?: string;
	sourcePath?: string;
}

/** Obsidian Modal host for picking Tools & Gear, Alchemy & Medicine, and Things of Virtue. */
export class GearPickerModal extends Modal {
	private readonly referenceIndex: ReferenceIndex;
	private readonly options: GearPickerModalOptions;
	private readonly linkPreview: LinkPreviewController;
	private readonly onSelect: (option: GearPickerOption) => void;
	private readonly formatRef: (item: {
		path: string;
		basename: string;
		name: string;
	}) => string;
	private readonly createScorer = (query: string) => prepareFuzzySearch(query);
	private catalog: GearPickerCatalog;
	private unsubscribeIndex: (() => void) | null = null;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		onSelect: (option: GearPickerOption) => void,
		options: GearPickerModalOptions = {},
	) {
		super(app);
		this.referenceIndex = referenceIndex;
		this.options = options;
		this.onSelect = onSelect;
		this.formatRef = (item) => this.referenceIndex.formatNoteWikilink(item);
		this.catalog = this.loadCatalog();
		this.linkPreview = new LinkPreviewController(app, {
			aboveModal: true,
			preferSide: true,
		});
	}

	private loadCatalog(): GearPickerCatalog {
		return {
			gear: this.referenceIndex.listGear(),
			formulae: this.referenceIndex.listFormulaItems(),
			thingsOfVirtue: this.referenceIndex.listThingsOfVirtue(),
		};
	}

	onOpen(): void {
		this.modalEl.addClass('arm-spell-picker-modal');
		this.contentEl.empty();
		this.catalog = this.loadCatalog();
		this.renderPicker();
		this.unsubscribeIndex = this.referenceIndex.subscribe(() => {
			this.catalog = this.loadCatalog();
			this.renderPicker();
		});
	}

	private renderPicker(): void {
		render(
			h(GearPickerView, {
				catalog: this.catalog,
				initialCategory: this.options.initialCategory,
				title: this.options.title,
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
