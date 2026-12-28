import { App, Modal, prepareFuzzySearch } from 'obsidian';
import { h, render } from 'preact';
import type { SpellPickerSelection } from '../../domain/character/spell-picker';
import type { ReferenceIndex } from '../../vault/reference-index';
import type { SpellRef } from '../../vault/reference-types';
import { SpellPickerView } from './SpellPickerView';

export interface SpellPickerInitialFilters {
	technique?: string;
	form?: string;
}

/**
 * Obsidian Modal host for the Add spell picker, providing Technique/Form filters
 * and fuzzy search over indexed vault spells (with General spell level configuration
 * and custom spell entry fallback).
 */
export class SpellPickerModal extends Modal {
	private readonly spells: SpellRef[];
	private readonly initialFilters: SpellPickerInitialFilters;
	private readonly onSelect: (selection: SpellPickerSelection) => void;

	constructor(
		app: App,
		referenceIndex: ReferenceIndex,
		onSelect: (selection: SpellPickerSelection) => void,
		initialFilters: SpellPickerInitialFilters = {},
	) {
		super(app);
		this.spells = referenceIndex.listSpells();
		this.onSelect = onSelect;
		this.initialFilters = initialFilters;
	}

	onOpen(): void {
		this.modalEl.addClass('arm-spell-picker-modal');
		this.contentEl.empty();

		render(
			h(SpellPickerView, {
				spells: this.spells,
				initialTechnique: this.initialFilters.technique,
				initialForm: this.initialFilters.form,
				createScorer: (query) => prepareFuzzySearch(query),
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
