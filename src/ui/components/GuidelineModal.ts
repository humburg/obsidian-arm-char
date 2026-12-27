import {
	App,
	Component,
	MarkdownRenderer,
	Modal,
	TFile,
	requireApiVersion,
} from 'obsidian';
import {
	formatTeFoCode,
	type Form,
	type Technique,
} from '../../domain/shared/types';
import { openNoteLink } from '../../vault/link-actions';
import { extractPreviewMarkdown } from '../../vault/note-preview';
import { formatWikilink } from '../../vault/wikilink';

/**
 * Modal rendering the Markdown content of a TeFo spell guidelines note
 * without navigating away from the active character sheet.
 */
export class GuidelineModal extends Modal {
	private readonly technique: Technique;
	private readonly form: Form;
	private readonly file: TFile | null;
	private readonly sourcePath: string;
	private renderComponent: Component | null = null;
	private isClosed = false;

	constructor(
		app: App,
		technique: Technique,
		form: Form,
		file: TFile | null,
		sourcePath: string,
	) {
		super(app);
		this.technique = technique;
		this.form = form;
		this.file = file;
		this.sourcePath = sourcePath;
	}

	onOpen(): void {
		this.isClosed = false;
		this.modalEl.addClass('arm-guideline-modal');

		const { contentEl } = this;
		contentEl.empty();

		const code = formatTeFoCode(this.technique, this.form);
		const headerEl = contentEl.createDiv({ cls: 'arm-guideline-modal-header' });
		const titleWrap = headerEl.createDiv({
			cls: 'arm-guideline-modal-title-wrap',
		});
		titleWrap.createEl('h2', {
			cls: 'arm-section-title',
			text: `${this.technique} ${this.form} guidelines`,
		});
		titleWrap.createSpan({
			cls: 'arm-tefo-code',
			text: code,
		});

		const file = this.file;
		if (file) {
			const openBtn = headerEl.createEl('button', {
				cls: 'arm-small-btn',
				text: 'Open note',
				attr: { type: 'button' },
			});
			openBtn.addEventListener('click', (event) => {
				this.close();
				void openNoteLink(
					this.app,
					formatWikilink(file.path),
					this.sourcePath,
					event.ctrlKey || event.metaKey,
				);
			});
		}

		const bodyEl = contentEl.createDiv({
			cls: 'arm-guideline-modal-body markdown-rendered',
		});

		if (!file) {
			bodyEl.createEl('p', {
				cls: 'arm-empty-hint',
				text: `No guideline note found for ${this.technique} ${this.form} in your vault.`,
			});
			return;
		}

		void this.renderFile(file, bodyEl);
	}

	onClose(): void {
		this.isClosed = true;
		if (this.renderComponent) {
			this.renderComponent.unload();
			this.renderComponent = null;
		}
		this.contentEl.empty();
	}

	private async renderFile(file: TFile, bodyEl: HTMLElement): Promise<void> {
		let rawContent: string;
		try {
			rawContent = await this.app.vault.cachedRead(file);
		} catch {
			if (!this.isClosed) {
				bodyEl.createEl('p', {
					cls: 'arm-empty-hint',
					text: 'Unable to read this guideline note.',
				});
			}
			return;
		}

		if (this.isClosed) {
			return;
		}

		const markdown = extractPreviewMarkdown(rawContent);
		const component = new Component();
		component.load();
		this.renderComponent = component;

		try {
			if (markdown.length === 0) {
				bodyEl.createEl('p', {
					cls: 'arm-empty-hint',
					text: 'No content in this guideline note.',
				});
			} else if (requireApiVersion('1.3.5')) {
				await MarkdownRenderer.render(
					this.app,
					markdown,
					bodyEl,
					file.path,
					component,
				);
			} else {
				bodyEl.createDiv({
					cls: 'arm-link-preview-plain',
					text: markdown,
				});
			}
		} catch {
			if (!this.isClosed) {
				bodyEl.createEl('p', {
					cls: 'arm-empty-hint',
					text: 'Unable to render this guideline note.',
				});
			}
			return;
		}

		if (this.isClosed) {
			return;
		}

		bodyEl.addEventListener('click', (event) => {
			const target = event.target as HTMLElement | null;
			const anchor = target?.closest('a.internal-link');
			if (!anchor) {
				return;
			}
			const href =
				anchor.getAttribute('data-href') ?? anchor.getAttribute('href') ?? '';
			if (!href) {
				return;
			}
			event.preventDefault();
			this.close();
			void this.app.workspace.openLinkText(
				href,
				file.path,
				event.ctrlKey || event.metaKey,
			);
		});
	}
}
