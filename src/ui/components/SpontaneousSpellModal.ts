import { App, Modal, TFile } from 'obsidian';
import { h, render } from 'preact';
import {
	parseGuidelineEntries,
	type ParsedGuidelineDocument,
} from '../../domain/character/spontaneous';
import type { DerivedCharacterSummary } from '../../domain/character/types';
import type {
	Form,
	Realm,
	RealmAlignment,
	Technique,
} from '../../domain/shared/types';
import { openNoteLink } from '../../vault/link-actions';
import { formatWikilink } from '../../vault/wikilink';
import { SpontaneousSpellDesigner } from './SpontaneousSpellDesigner';

/**
 * Obsidian Modal host for the interactive Preact spontaneous spell designer.
 * Loads and parses the matching TeFo guideline note (if present) asynchronously.
 */
export class SpontaneousSpellModal extends Modal {
	private readonly technique: Technique;
	private readonly form: Form;
	private readonly derived: DerivedCharacterSummary;
	private readonly auraRating: number;
	private readonly auraType: Realm;
	private readonly auraModifier: number;
	private readonly realmAlignment: RealmAlignment;
	private readonly guidelineFile: TFile | null;
	private readonly sourcePath: string;
	private guidelineDoc: ParsedGuidelineDocument | null = null;
	private isLoadingGuidelines = false;
	private isClosed = false;

	constructor(
		app: App,
		technique: Technique,
		form: Form,
		derived: DerivedCharacterSummary,
		auraRating: number,
		auraType: Realm,
		auraModifier: number,
		realmAlignment: RealmAlignment,
		guidelineFile: TFile | null,
		sourcePath: string,
	) {
		super(app);
		this.technique = technique;
		this.form = form;
		this.derived = derived;
		this.auraRating = auraRating;
		this.auraType = auraType;
		this.auraModifier = auraModifier;
		this.realmAlignment = realmAlignment;
		this.guidelineFile = guidelineFile;
		this.sourcePath = sourcePath;
	}

	onOpen(): void {
		this.isClosed = false;
		this.modalEl.addClass('arm-spont-modal');
		this.contentEl.empty();

		if (this.guidelineFile) {
			this.isLoadingGuidelines = true;
			this.renderContent();
			void this.loadGuidelines(this.guidelineFile);
		} else {
			this.isLoadingGuidelines = false;
			this.guidelineDoc = null;
			this.renderContent();
		}
	}

	onClose(): void {
		this.isClosed = true;
		render(null, this.contentEl);
		this.contentEl.empty();
	}

	private async loadGuidelines(file: TFile): Promise<void> {
		let parsed: ParsedGuidelineDocument | null = null;
		try {
			const rawContent = await this.app.vault.cachedRead(file);
			parsed = parseGuidelineEntries(rawContent);
		} catch {
			parsed = null;
		}

		if (this.isClosed) {
			return;
		}

		this.guidelineDoc = parsed;
		this.isLoadingGuidelines = false;
		this.renderContent();
	}

	private renderContent(): void {
		const file = this.guidelineFile;
		render(
			h(SpontaneousSpellDesigner, {
				technique: this.technique,
				form: this.form,
				derived: this.derived,
				auraRating: this.auraRating,
				auraType: this.auraType,
				auraModifier: this.auraModifier,
				realmAlignment: this.realmAlignment,
				guidelineDoc: this.guidelineDoc,
				isLoadingGuidelines: this.isLoadingGuidelines,
				hasGuidelineFile: Boolean(file),
				onOpenGuidelineNote: file
					? (newLeaf: boolean) => {
							this.close();
							void openNoteLink(
								this.app,
								formatWikilink(file.path),
								this.sourcePath,
								newLeaf,
							);
						}
					: undefined,
			}),
			this.contentEl,
		);
	}
}
