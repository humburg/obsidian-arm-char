import { App, Modal, Notice, Setting, normalizePath } from 'obsidian';
import type ArmCharPlugin from '../main';
import { formatCharacterNoteName } from '../domain/character/defaults';
import {
	applyMagusStarterVirtues,
	createInitialCreationState,
	syncCharacterFromCreation,
} from '../domain/character/creation-sync';
import type { CharacterData } from '../domain/character/types';
import {
	CHARACTER_TYPES,
	HERMETIC_HOUSES,
	type CharacterType,
} from '../domain/shared/types';
import { createHybridMarkdown } from '../storage/markdown-codec';
import { obsidianYamlCodec } from '../storage/obsidian-yaml';

const CUSTOM_HOUSE_OPTION = '__custom__';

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
	private houseSelection = '';
	private customHouse = '';
	private folderPath = '';
	private creationMode: 'guided' | 'blank' = 'guided';
	private houseSettingEl: HTMLElement | null = null;
	private customHouseSettingEl: HTMLElement | null = null;
	private customHouseInputEl: HTMLInputElement | null = null;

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
				.setPlaceholder('Example: Marius')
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
				this.updateHouseVisibility();
			});
		});

		const houseSetting = new Setting(contentEl)
			.setName('House')
			.addDropdown((dropdown) => {
				dropdown.addOption('', 'Select a house');
				for (const house of HERMETIC_HOUSES) {
					dropdown.addOption(house, house);
				}
				dropdown.addOption(CUSTOM_HOUSE_OPTION, 'Other (write in)');
				dropdown.setValue(this.houseSelection).onChange((value) => {
					this.houseSelection = value;
					this.updateHouseVisibility();
					if (value === CUSTOM_HOUSE_OPTION) {
						this.customHouseInputEl?.focus();
					}
				});
			});
		this.houseSettingEl = houseSetting.settingEl;

		const customHouseSetting = new Setting(contentEl)
			.setName('Custom house')
			.addText((text) => {
				this.customHouseInputEl = text.inputEl;
				text
					.setPlaceholder('Example: Diedne')
					.setValue(this.customHouse)
					.onChange((value) => {
						this.customHouse = value;
					});
			});
		this.customHouseSettingEl = customHouseSetting.settingEl;

		this.updateHouseVisibility();

		new Setting(contentEl)
			.setName('Creation mode')
			.setDesc(
				'Step through Ars Magica Definitive Edition creation stages with remaining point tracking, or start with a blank sheet.',
			)
			.addDropdown((dropdown) => {
				dropdown.addOption('guided', 'Guided character creation');
				dropdown.addOption('blank', 'Blank sheet (manual edit)');
				dropdown.setValue(this.creationMode).onChange((value) => {
					this.creationMode = value === 'blank' ? 'blank' : 'guided';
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
		this.houseSettingEl = null;
		this.customHouseSettingEl = null;
		this.customHouseInputEl = null;
		this.contentEl.empty();
	}

	private getResolvedHouse(): string {
		if (this.characterType !== 'Magus') {
			return '';
		}
		if (this.houseSelection === CUSTOM_HOUSE_OPTION) {
			return this.customHouse.trim();
		}
		return this.houseSelection.trim();
	}

	private updateHouseVisibility(): void {
		const isMagus = this.characterType === 'Magus';
		const isCustom = isMagus && this.houseSelection === CUSTOM_HOUSE_OPTION;
		this.houseSettingEl?.classList.toggle('arm-hidden', !isMagus);
		this.customHouseSettingEl?.classList.toggle('arm-hidden', !isCustom);
	}

	private async handleCreate(): Promise<void> {
		const trimmedName = this.characterName.trim();
		const cleanName = sanitizeFileName(trimmedName);
		if (!cleanName) {
			new Notice('Please enter a character name.');
			return;
		}

		const resolvedHouse = this.getResolvedHouse();
		if (this.characterType === 'Magus' && !sanitizeFileName(resolvedHouse)) {
			new Notice('Please select or enter a house.');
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

		const noteBaseName = sanitizeFileName(
			formatCharacterNoteName(trimmedName, this.characterType, resolvedHouse),
		);
		const filePath = normalizePath(
			folder ? `${folder}/${noteBaseName}.md` : `${noteBaseName}.md`,
		);

		if (this.app.vault.getAbstractFileByPath(filePath)) {
			new Notice(`A note already exists at ${filePath}.`);
			return;
		}

		let initialState = def.createDefault({
			name: trimmedName,
			characterType: this.characterType,
			house: resolvedHouse,
		}) as CharacterData;

		if (this.creationMode === 'guided') {
			initialState = {
				...initialState,
				creation: createInitialCreationState(
					this.characterType,
					resolvedHouse,
					initialState.characteristics,
				),
			};
			if (this.characterType === 'Magus') {
				initialState = applyMagusStarterVirtues(
					initialState,
					this.plugin.referenceIndex,
				);
			}
			initialState = syncCharacterFromCreation(
				initialState,
				this.plugin.referenceIndex,
			);
		}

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
