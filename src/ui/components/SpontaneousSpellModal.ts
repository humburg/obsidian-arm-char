import { App, Modal, TFile } from 'obsidian';
import { h, render } from 'preact';
import {
	parseGuidelineEntries,
	type ParsedGuidelineDocument,
} from '../../domain/character/spontaneous';
import type { TeFoCastingStats } from '../../domain/character/tefo';
import type { Realm } from '../../domain/shared/types';
import { openNoteLink } from '../../vault/link-actions';
import { formatWikilink } from '../../vault/wikilink';
import { SpontaneousSpellDesigner } from './SpontaneousSpellDesigner';

/**
 * Obsidian Modal host for the interactive Preact spontaneous spell designer.
 * Loads and parses the matching TeFo guideline note (if present) asynchronously.
 */
export class SpontaneousSpellModal extends Modal {
	private readonly stats: TeFoCastingStats;
	private readonly auraRating: number;
	private readonly auraType: Realm;
	private readonly guidelineFile: TFile | null;
	private readonly sourcePath: string;
	private guidelineDoc: ParsedGuidelineDocument | null = null;
	private isLoadingGuidelines = false;
	private isClosed = false;

	constructor(
		app: App,
		stats: TeFoCastingStats,
		auraRating: number,
		auraType: Realm,
		guidelineFile: TFile | null,
		sourcePath: string,
	) {
		super(app);
		this.stats = stats;
		this.auraRating = auraRating;
		this.auraType = auraType;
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
				stats: this.stats,
				auraRating: this.auraRating,
				auraType: this.auraType,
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
