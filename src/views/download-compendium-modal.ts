import {
	App,
	ButtonComponent,
	DropdownComponent,
	Modal,
	Notice,
	Setting,
	TextComponent,
	ToggleComponent,
	normalizePath,
} from 'obsidian';
import type ArmCharPlugin from '../main';
import {
	COMPENDIUM_REPO,
	DEFAULT_COMPENDIUM_FOLDER,
	downloadCompendiumNotes,
	type CompendiumDownloadResult,
	type CompendiumProgress,
	type ConflictDecision,
	type ConflictResolutionStrategy,
} from '../vault/compendium-downloader';
import {
	createObsidianHttpClient,
	createObsidianVaultAdapter,
} from '../vault/obsidian-compendium-adapters';

function formatDownloadSummary(result: CompendiumDownloadResult): string {
	const versionLabel = result.version ? ` ${result.version}` : '';
	const parts: string[] = [];
	if (result.created > 0) {
		parts.push(`${result.created} created`);
	}
	if (result.updated > 0) {
		parts.push(`${result.updated} updated`);
	}
	if (result.unchanged > 0) {
		parts.push(`${result.unchanged} unchanged`);
	}
	if (result.skipped > 0) {
		parts.push(`${result.skipped} skipped`);
	}
	if (result.errors.length > 0) {
		parts.push(`${result.errors.length} failed`);
	}

	const stats = parts.length > 0 ? parts.join(', ') : 'no changes';
	const errorHint =
		result.errors.length > 0 ? ' Check the developer console for details.' : '';
	if (result.cancelled) {
		return `Compendium download cancelled (${stats}).${errorHint}`;
	}
	return `Compendium${versionLabel} download complete: ${stats}.${errorHint}`;
}

/**
 * Modal for downloading the latest Ars Magica compendium release from GitHub
 * into the vault's reference notes folder.
 */
export class DownloadCompendiumModal extends Modal {
	private readonly plugin: ArmCharPlugin;
	private readonly onComplete?: () => void;

	private targetFolder: string;
	private saveAsReferenceFolder = true;
	private conflictStrategy: ConflictResolutionStrategy = 'skip';

	private isRunning = false;
	private cancelled = false;
	private pendingConflictResolver: ((decision: ConflictDecision) => void) | null =
		null;

	private folderInput: TextComponent | null = null;
	private saveFolderToggle: ToggleComponent | null = null;
	private conflictDropdown: DropdownComponent | null = null;
	private downloadButton: ButtonComponent | null = null;
	private cancelButton: ButtonComponent | null = null;

	private progressContainerEl: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private progressBarEl: HTMLProgressElement | null = null;
	private detailEl: HTMLElement | null = null;
	private conflictContainerEl: HTMLElement | null = null;
	private conflictPathEl: HTMLElement | null = null;
	private errorEl: HTMLElement | null = null;

	constructor(app: App, plugin: ArmCharPlugin, onComplete?: () => void) {
		super(app);
		this.plugin = plugin;
		this.onComplete = onComplete;

		const configured = plugin.settings.referenceRootFolder.trim();
		this.targetFolder = configured || DEFAULT_COMPENDIUM_FOLDER;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		new Setting(contentEl).setName('Download compendium notes').setHeading();

		contentEl.createEl('p', {
			cls: 'arm-muted arm-compendium-intro',
			text: `Downloads the latest release archive from GitHub (${COMPENDIUM_REPO}) into your vault.`,
		});

		new Setting(contentEl)
			.setName('Target folder')
			.setDesc(
				'Vault folder where the compendium notes will be extracted. Leave blank to extract into the vault root.',
			)
			.addText((text) => {
				this.folderInput = text;
				text
					.setPlaceholder(DEFAULT_COMPENDIUM_FOLDER)
					.setValue(this.targetFolder)
					.onChange((value) => {
						this.targetFolder = value.trim();
					});
			});

		new Setting(contentEl)
			.setName('Set as reference notes folder')
			.setDesc(
				'Update the plugin reference notes folder setting after download.',
			)
			.addToggle((toggle) => {
				this.saveFolderToggle = toggle;
				toggle
					.setValue(this.saveAsReferenceFolder)
					.onChange((value) => {
						this.saveAsReferenceFolder = value;
					});
			});

		new Setting(contentEl)
			.setName('Existing files')
			.setDesc(
				'Choose how to handle files that already exist in the target folder.',
			)
			.addDropdown((dropdown) => {
				this.conflictDropdown = dropdown;
				dropdown
					.addOption('skip', 'Skip existing files')
					.addOption('overwrite', 'Overwrite existing files')
					.addOption('ask', 'Ask for each conflict')
					.setValue(this.conflictStrategy)
					.onChange((value) => {
						if (value === 'skip' || value === 'overwrite' || value === 'ask') {
							this.conflictStrategy = value;
						}
					});
			});

		this.progressContainerEl = contentEl.createDiv({
			cls: 'arm-compendium-progress arm-hidden',
		});
		this.statusEl = this.progressContainerEl.createEl('p', {
			cls: 'arm-compendium-status',
		});
		this.progressBarEl = this.progressContainerEl.createEl('progress', {
			cls: 'arm-compendium-bar',
		});
		this.detailEl = this.progressContainerEl.createEl('p', {
			cls: 'arm-compendium-detail arm-muted',
		});

		this.conflictContainerEl = contentEl.createDiv({
			cls: 'arm-card arm-compendium-conflict arm-hidden',
		});
		this.conflictContainerEl.createEl('p', {
			cls: 'arm-compendium-conflict-title',
			text: 'This file already exists with different content:',
		});
		this.conflictPathEl = this.conflictContainerEl.createEl('code', {
			cls: 'arm-compendium-conflict-path',
		});
		const conflictActions = this.conflictContainerEl.createDiv({
			cls: 'arm-compendium-conflict-actions',
		});
		this.addConflictButton(conflictActions, 'Skip', 'skip');
		this.addConflictButton(conflictActions, 'Overwrite', 'overwrite', true);
		this.addConflictButton(conflictActions, 'Skip all', 'skip-all');
		this.addConflictButton(conflictActions, 'Overwrite all', 'overwrite-all');
		this.addConflictButton(conflictActions, 'Cancel', 'cancel');

		this.errorEl = contentEl.createEl('p', {
			cls: 'arm-error-message arm-hidden',
		});

		new Setting(contentEl)
			.addButton((btn) => {
				this.cancelButton = btn;
				btn.setButtonText('Cancel').onClick(() => {
					if (this.isRunning) {
						this.requestCancel();
					} else {
						this.close();
					}
				});
			})
			.addButton((btn) => {
				this.downloadButton = btn;
				btn
					.setButtonText('Download')
					.setCta()
					.onClick(() => {
						void this.handleDownload();
					});
			});
	}

	onClose(): void {
		if (this.isRunning) {
			this.requestCancel();
		}
		this.folderInput = null;
		this.saveFolderToggle = null;
		this.conflictDropdown = null;
		this.downloadButton = null;
		this.cancelButton = null;
		this.progressContainerEl = null;
		this.statusEl = null;
		this.progressBarEl = null;
		this.detailEl = null;
		this.conflictContainerEl = null;
		this.conflictPathEl = null;
		this.errorEl = null;
		this.contentEl.empty();
	}

	private addConflictButton(
		container: HTMLElement,
		label: string,
		decision: ConflictDecision,
		isCta = false,
	): void {
		const button = container.createEl('button', {
			text: label,
			cls: isCta ? 'mod-cta' : undefined,
		});
		button.type = 'button';
		button.addEventListener('click', () => {
			this.resolveConflict(decision);
		});
	}

	private requestCancel(): void {
		this.cancelled = true;
		this.resolveConflict('cancel');
		if (this.statusEl) {
			this.statusEl.setText('Cancelling download...');
		}
		this.cancelButton?.setDisabled(true);
	}

	private resolveConflict(decision: ConflictDecision): void {
		const resolver = this.pendingConflictResolver;
		this.pendingConflictResolver = null;
		this.conflictContainerEl?.classList.add('arm-hidden');
		if (resolver) {
			resolver(decision);
		}
	}

	private promptConflict(path: string): Promise<ConflictDecision> {
		if (this.cancelled) {
			return Promise.resolve('cancel');
		}
		if (this.conflictPathEl) {
			this.conflictPathEl.setText(path);
		}
		this.conflictContainerEl?.classList.remove('arm-hidden');

		return new Promise<ConflictDecision>((resolve) => {
			this.pendingConflictResolver = resolve;
		});
	}

	private setControlsDisabled(disabled: boolean): void {
		this.folderInput?.setDisabled(disabled);
		this.saveFolderToggle?.setDisabled(disabled);
		this.conflictDropdown?.setDisabled(disabled);
		this.downloadButton?.setDisabled(disabled);
	}

	private renderProgress(progress: CompendiumProgress): void {
		this.progressContainerEl?.classList.remove('arm-hidden');
		const versionSuffix = progress.version ? ` (${progress.version})` : '';

		if (!this.statusEl || !this.progressBarEl || !this.detailEl) {
			return;
		}

		switch (progress.phase) {
			case 'fetching-release':
				this.statusEl.setText('Checking latest release...');
				this.progressBarEl.removeAttribute('value');
				this.detailEl.setText('');
				break;
			case 'downloading':
				this.statusEl.setText(
					`Downloading compendium archive${versionSuffix}...`,
				);
				this.progressBarEl.removeAttribute('value');
				this.detailEl.setText('');
				break;
			case 'extracting':
				this.statusEl.setText(`Extracting notes${versionSuffix}...`);
				this.progressBarEl.removeAttribute('value');
				this.detailEl.setText('');
				break;
			case 'writing':
				this.statusEl.setText(
					`Writing notes${versionSuffix}: ${progress.completed} / ${progress.total}`,
				);
				this.progressBarEl.max = Math.max(progress.total, 1);
				this.progressBarEl.value = progress.completed;
				this.detailEl.setText(progress.currentPath ?? '');
				break;
		}
	}

	private showError(message: string): void {
		if (!this.errorEl) {
			return;
		}
		this.errorEl.setText(message);
		this.errorEl.classList.remove('arm-hidden');
	}

	private clearError(): void {
		if (!this.errorEl) {
			return;
		}
		this.errorEl.setText('');
		this.errorEl.classList.add('arm-hidden');
	}

	private async handleDownload(): Promise<void> {
		if (this.isRunning) {
			return;
		}

		this.clearError();
		this.isRunning = true;
		this.cancelled = false;
		this.setControlsDisabled(true);
		this.downloadButton?.setButtonText('Downloading...');

		const normalizedTarget = this.targetFolder
			? normalizePath(this.targetFolder)
			: '';

		try {
			const result = await downloadCompendiumNotes({
				http: createObsidianHttpClient(),
				vault: createObsidianVaultAdapter(this.app.vault),
				targetFolder: normalizedTarget,
				conflictStrategy: this.conflictStrategy,
				onProgress: (progress) => this.renderProgress(progress),
				onConflict: ({ path }) => this.promptConflict(path),
				isCancelled: () => this.cancelled,
			});

			if (result.errors.length > 0) {
				console.error(
					'[arm-char] Errors while downloading compendium notes:',
					result.errors,
				);
			}

			if (!result.cancelled && this.saveAsReferenceFolder) {
				this.plugin.settings.referenceRootFolder = result.targetFolder;
				await this.plugin.saveSettings();
			}

			this.plugin.referenceIndex.rebuild();
			this.onComplete?.();

			new Notice(formatDownloadSummary(result));
			this.isRunning = false;
			this.close();
		} catch (error) {
			const message =
				error instanceof Error ? error.message : String(error);
			console.error('[arm-char] Compendium download failed:', error);
			this.showError(`Download failed: ${message}`);
			new Notice(`Failed to download compendium notes: ${message}`);
		} finally {
			this.isRunning = false;
			this.pendingConflictResolver = null;
			this.conflictContainerEl?.classList.add('arm-hidden');
			this.setControlsDisabled(false);
			this.cancelButton?.setDisabled(false);
			this.downloadButton?.setButtonText('Download');
		}
	}
}
