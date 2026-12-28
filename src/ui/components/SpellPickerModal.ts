import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import type { SpellPickerSelection } from '../../domain/character/spell-picker';
import type { ReferenceIndex } from '../../vault/reference-index';
import type { SpellRef } from '../../vault/reference-types';
import type { SpellPickerDesignContext } from './FormulaicSpellDesigner';
import { SpellPickerView } from './SpellPickerView';

export interface SpellPickerInitialFilters {
	technique?: string;
	form?: string;
}

/**
 * Obsidian Modal host for the Add spell picker, providing Technique/Form filters,
 * fuzzy search over indexed vault spells, General spell level configuration,
 * and an integrated formulaic/ritual spell designer.
 */
export class SpellPickerModal extends Modal {
	private readonly referenceIndex: ReferenceIndex;
	private readonly spells: SpellRef[];
	private readonly initialFilters: SpellPickerInitialFilters;
	private readonly designContext?: SpellPickerDesignContext;
	private readonly onSelect: (selection: SpellPickerSelection) => void;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		onSelect: (selection: SpellPickerSelection) => void,
		initialFilters: SpellPickerInitialFilters = {},
		designContext?: SpellPickerDesignContext,
	) {
		super(app);
		this.referenceIndex = referenceIndex;
		this.spells = referenceIndex.listSpells();
		this.onSelect = onSelect;
		this.initialFilters = initialFilters;
		this.designContext = designContext;
	}

	onOpen(): void {
		this.modalEl.addClass('arm-spell-picker-modal');
		this.contentEl.empty();

		render(
			h(SpellPickerView, {
				app: this.app,
				referenceIndex: this.referenceIndex,
				spells: this.spells,
				initialTechnique: this.initialFilters.technique,
				initialForm: this.initialFilters.form,
				designContext: this.designContext,
				createScorer: (query) => prepareFuzzySearch(query),
				onDesignModeChange: (isDesigning) => {
					this.modalEl.toggleClass('arm-spont-modal', isDesigning);
				},
				onCloseModal: () => {
					this.close();
				},
				onSelect: (selection) => {
					this.close();
					this.onSelect(selection);
				},
			}),
			this.contentEl,
		);
	}

	onClose(): void {
		render(null, this.contentEl);
		this.contentEl.empty();
	}
}
