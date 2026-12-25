import { App, Modal, Notice, Setting, normalizePath } from 'obsidian';
import type ArmCharPlugin from '../main';
import { CHARACTER_TYPES, type CharacterType } from '../domain/shared/types';
import { createHybridMarkdown } from '../storage/markdown-codec';
import { obsidianYamlCodec } from '../storage/obsidian-yaml';

function sanitizeFileName(name: string): string {
	return name
		.trim()
		.replace(/[\\/:*?"<>|]/g, '-')
		.replace(/\s+/g, ' ');
}

/**
 * Modal for creating a new Ars Magica character note and opening it in the interactive sheet view.
 */
export class CreateCharacterModal extends Modal {
	private readonly plugin: ArmCharPlugin;
	private characterName = '';
	private characterType: CharacterType = 'Magus';
	private folderPath = '';

	constructor(app: App, plugin: ArmCharPlugin) {
		super(app);
		this.plugin = plugin;

		const activeFile = app.workspace.getActiveFile();
		if (activeFile?.parent && activeFile.parent.path !== '/') {
			this.folderPath = activeFile.parent.path;
		}
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		new Setting(contentEl).setName('New character sheet').setHeading();

		new Setting(contentEl).setName('Character name').addText((text) =>
			text
				.setPlaceholder('Example: Marius of Tremere')
				.setValue(this.characterName)
				.onChange((value) => {
					this.characterName = value;
				}),
		);

		new Setting(contentEl).setName('Character type').addDropdown((dropdown) => {
			for (const type of CHARACTER_TYPES) {
				dropdown.addOption(type, type);
			}
			dropdown.setValue(this.characterType).onChange((value) => {
				this.characterType = value as CharacterType;
			});
		});

		new Setting(contentEl)
			.setName('Folder')
			.setDesc('Optional vault folder where the character note will be created.')
			.addText((text) =>
				text
					.setPlaceholder('Vault root')
					.setValue(this.folderPath)
					.onChange((value) => {
						this.folderPath = value.trim();
					}),
			);

		new Setting(contentEl).addButton((btn) =>
			btn
				.setButtonText('Create character')
				.setCta()
				.onClick(() => {
					void this.handleCreate();
				}),
		);
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private async handleCreate(): Promise<void> {
		const cleanName = sanitizeFileName(this.characterName);
		if (!cleanName) {
			new Notice('Please enter a character name.');
			return;
		}

		const def = this.plugin.registry.get('character');
		if (!def) {
			new Notice('Character sheet handler is not registered.');
			return;
		}

		const folder = normalizePath(this.folderPath);
		if (folder && !this.app.vault.getAbstractFileByPath(folder)) {
			await this.app.vault.createFolder(folder);
		}

		const filePath = normalizePath(
			folder ? `${folder}/${cleanName}.md` : `${cleanName}.md`,
		);

		if (this.app.vault.getAbstractFileByPath(filePath)) {
			new Notice(`A note already exists at ${filePath}.`);
			return;
		}

		const initialState = def.createDefault({
			name: this.characterName.trim(),
			characterType: this.characterType,
		});
		const derived = def.compute(initialState, this.plugin.referenceIndex, {
			linkedData: {},
		});
		const serialized = def.serialize(initialState, derived);
		const body = def.defaultBody ? def.defaultBody(initialState) : '';

		const markdown = createHybridMarkdown(
			serialized.frontmatterPatch,
			serialized.data,
			body,
			obsidianYamlCodec,
		);

		const createdFile = await this.app.vault.create(filePath, markdown);
		this.close();

		const leaf = this.app.workspace.getLeaf(false);
		await this.plugin.viewModeController.switchLeafToSheet(leaf, createdFile);
	}
}
