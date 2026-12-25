import { MarkdownView, TFile, WorkspaceLeaf } from 'obsidian';
import type ArmCharPlugin from '../main';

export const ARM_SHEET_VIEW_TYPE = 'arm-sheet-view';

/**
 * Coordinates automatic opening of `arm_sheet` notes in `ArmSheetView`
 * and seamless Sheet <-> Markdown toggling without hijacking standard Markdown files.
 */
export class SheetViewModeController {
	private readonly plugin: ArmCharPlugin;
	/** Per-leaf override storing a file path explicitly toggled back to Markdown view. */
	private readonly markdownOverrides = new WeakMap<WorkspaceLeaf, string>();
	/** Tracks injected header action buttons on MarkdownView instances to avoid duplicates. */
	private readonly markdownActions = new WeakMap<MarkdownView, HTMLElement>();

	constructor(plugin: ArmCharPlugin) {
		this.plugin = plugin;
	}

	register(): void {
		const { workspace, metadataCache } = this.plugin.app;

		this.plugin.registerEvent(
			workspace.on('active-leaf-change', (leaf) => {
				if (leaf) {
					void this.handleLeafUpdate(leaf);
				}
			}),
		);

		this.plugin.registerEvent(
			workspace.on('file-open', () => {
				const leaf = workspace.getMostRecentLeaf();
				if (leaf) {
					void this.handleLeafUpdate(leaf);
				}
			}),
		);

		this.plugin.registerEvent(
			metadataCache.on('changed', (file) => {
				workspace.iterateAllLeaves((leaf) => {
					if (
						leaf.view instanceof MarkdownView &&
						leaf.view.file?.path === file.path
					) {
						this.syncMarkdownActionButton(leaf.view);
					}
				});
			}),
		);

		this.plugin.addCommand({
			id: 'toggle-sheet-view',
			name: 'Toggle Ars Magica sheet view',
			checkCallback: (checking: boolean) => {
				const leaf = workspace.getMostRecentLeaf();
				if (!leaf) {
					return false;
				}
				if (leaf.view.getViewType() === ARM_SHEET_VIEW_TYPE) {
					const stateFile = (leaf.view as { file?: TFile | null }).file;
					if (!stateFile) {
						return false;
					}
					if (!checking) {
						void this.switchLeafToMarkdown(leaf, stateFile);
					}
					return true;
				}
				if (leaf.view instanceof MarkdownView && leaf.view.file) {
					const sheetType = this.getRegisteredSheetType(leaf.view.file);
					if (!sheetType) {
						return false;
					}
					if (!checking) {
						void this.switchLeafToSheet(leaf, leaf.view.file);
					}
					return true;
				}
				return false;
			},
		});
	}

	getRegisteredSheetType(file: TFile): string | null {
		const fm = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
		const sheetType: unknown = fm?.['arm_sheet'];
		if (typeof sheetType === 'string' && this.plugin.registry.has(sheetType)) {
			return sheetType;
		}
		return null;
	}

	async switchLeafToSheet(leaf: WorkspaceLeaf, file: TFile): Promise<void> {
		this.markdownOverrides.delete(leaf);
		await leaf.setViewState({
			type: ARM_SHEET_VIEW_TYPE,
			active: true,
			state: { file: file.path },
		});
	}

	async switchLeafToMarkdown(leaf: WorkspaceLeaf, file: TFile): Promise<void> {
		this.markdownOverrides.set(leaf, file.path);
		await leaf.setViewState({
			type: 'markdown',
			active: true,
			state: { file: file.path, mode: 'source' },
		});
	}

	private async handleLeafUpdate(leaf: WorkspaceLeaf): Promise<void> {
		if (!(leaf.view instanceof MarkdownView) || !leaf.view.file) {
			return;
		}

		const file = leaf.view.file;
		this.syncMarkdownActionButton(leaf.view);

		const sheetType = this.getRegisteredSheetType(file);
		if (!sheetType) {
			if (this.markdownOverrides.get(leaf) !== file.path) {
				this.markdownOverrides.delete(leaf);
			}
			return;
		}

		if (!this.plugin.settings.autoOpenSheetView) {
			return;
		}

		if (this.markdownOverrides.get(leaf) === file.path) {
			return;
		}

		await this.switchLeafToSheet(leaf, file);
	}

	private syncMarkdownActionButton(view: MarkdownView): void {
		const isSheet = view.file
			? this.getRegisteredSheetType(view.file) !== null
			: false;

		let actionEl = this.markdownActions.get(view);
		if (!actionEl && isSheet) {
			actionEl = view.addAction(
				'scroll-text',
				'Open as Ars Magica sheet',
				() => {
					if (view.file) {
						void this.switchLeafToSheet(view.leaf, view.file);
					}
				},
			);
			this.markdownActions.set(view, actionEl);
		}

		if (actionEl) {
			actionEl.toggleClass('arm-hidden', !isSheet);
		}
	}
}
