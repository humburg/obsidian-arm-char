import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import type { VirtueFlawEntry } from '../../domain/character/types';
import type {
	VirtueFlawKind,
	VirtueFlawPickerSelection,
	VirtueFlawRef,
} from '../../domain/character/virtue-flaw-picker';
import type { VirtueFlawRestrictionMode } from '../../domain/character/virtue-flaw-restrictions';
import type { CharacterType } from '../../domain/shared/types';
import type { ReferenceIndex } from '../../vault/reference-index';
import { LinkPreviewController } from './LinkPreviewController';
import { VirtueFlawPickerView } from './VirtueFlawPickerView';

export interface VirtueFlawPickerInitialFilters {
	type?: string;
	cost?: string;
	characterType?: CharacterType;
	restrictionMode?: VirtueFlawRestrictionMode;
	existingVirtues?: readonly VirtueFlawEntry[];
	existingFlaws?: readonly VirtueFlawEntry[];
}

/**
 * Obsidian Modal host for picking Virtues or Flaws with individual Type and Cost
 * filters, compatibility/selection-limit warnings, hover note previews, and an
 * integrated option picker for multi-cost or multi-type entries.
 */
export class VirtueFlawPickerModal extends Modal {
	private readonly referenceIndex: ReferenceIndex;
	private readonly kind: VirtueFlawKind;
	private items: VirtueFlawRef[];
	private readonly initialFilters: VirtueFlawPickerInitialFilters;
	private readonly linkPreview: LinkPreviewController;
	private readonly onSelect: (selection: VirtueFlawPickerSelection) => void;
	private unsubscribeIndex: (() => void) | null = null;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		kind: VirtueFlawKind,
		onSelect: (selection: VirtueFlawPickerSelection) => void,
		initialFilters: VirtueFlawPickerInitialFilters = {},
	) {
		super(app);
		this.referenceIndex = referenceIndex;
		this.kind = kind;
		this.items =
			kind === 'virtue'
				? referenceIndex.listVirtues()
				: referenceIndex.listFlaws();
		this.onSelect = onSelect;
		this.initialFilters = initialFilters;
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
			this.items =
				this.kind === 'virtue'
					? this.referenceIndex.listVirtues()
					: this.referenceIndex.listFlaws();
			this.renderPicker();
		});

		if (this.initialFilters.characterType === 'Grog') {
			void this.referenceIndex.ensureVirtueFlawDescriptionsLoaded();
		}
	}

	private renderPicker(): void {
		render(
			h(VirtueFlawPickerView, {
				kind: this.kind,
				items: this.items,
				initialType: this.initialFilters.type,
				initialCost: this.initialFilters.cost,
				characterType: this.initialFilters.characterType,
				restrictionMode: this.initialFilters.restrictionMode,
				existingVirtues: this.initialFilters.existingVirtues,
				existingFlaws: this.initialFilters.existingFlaws,
				referenceLookup: this.referenceIndex,
				linkPreview: this.linkPreview,
				createScorer: (query) => prepareFuzzySearch(query),
				onSelect: (selection) => {
					this.linkPreview.hide();
					this.close();
					this.onSelect(selection);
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
