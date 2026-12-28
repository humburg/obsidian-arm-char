import {
	App,
	PluginSettingTab,
	Setting,
	type SettingDefinitionItem,
} from 'obsidian';
import type ArmCharPlugin from '../main';
import { DEFAULT_SETTINGS, type ArmCharSettings } from './types';

/** Settings tab for the Ars Magica Character Sheet plugin. */
export class ArmCharSettingTab extends PluginSettingTab {
	plugin: ArmCharPlugin;

	constructor(app: App, plugin: ArmCharPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem<keyof ArmCharSettings>[] {
		return [
			{
				name: 'Reference notes folder',
				desc: 'Optional vault folder containing reference notes. Leave blank to discover notes anywhere in the vault by frontmatter category.',
				control: {
					type: 'folder',
					key: 'referenceRootFolder',
					placeholder: 'Example: Reference notes',
					defaultValue: DEFAULT_SETTINGS.referenceRootFolder,
				},
			},
			{
				name: 'Designed spells folder',
				desc: 'Optional override folder where newly designed spell notes are saved by default. Leave blank to use the reference spells folder.',
				control: {
					type: 'folder',
					key: 'designedSpellsFolder',
					placeholder: 'Example: Homebrew/Spells',
					defaultValue: DEFAULT_SETTINGS.designedSpellsFolder,
				},
			},
			{
				name: 'Compendium notes',
				desc: 'Download the latest Ars Magica compendium notes from GitHub into your reference notes folder.',
				render: (setting) => {
					setting.addButton((btn) =>
						btn
							.setButtonText('Download compendium')
							.setCta()
							.onClick(() => {
								this.plugin.openDownloadCompendiumModal(() => {
									this.update();
								});
							}),
					);
				},
			},
			{
				name: 'Automatically open sheet view',
				desc: 'Open notes marked with an arm_sheet frontmatter property directly in the interactive sheet view.',
				control: {
					type: 'toggle',
					key: 'autoOpenSheetView',
					defaultValue: DEFAULT_SETTINGS.autoOpenSheetView,
				},
			},
			{
				name: 'Default sheet mode',
				desc: 'Choose whether sheets open in edit mode or play mode by default.',
				control: {
					type: 'dropdown',
					key: 'defaultSheetMode',
					options: {
						edit: 'Edit mode',
						play: 'Play mode',
					},
					defaultValue: DEFAULT_SETTINGS.defaultSheetMode,
				},
			},
			{
				name: 'Update sheet links on rename',
				desc: 'Automatically update wikilinks inside arm-data blocks when referenced vault notes are renamed.',
				control: {
					type: 'toggle',
					key: 'syncLinksOnRename',
					defaultValue: DEFAULT_SETTINGS.syncLinksOnRename,
				},
			},
		];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		let rebuildIndex = false;
		switch (key) {
			case 'referenceRootFolder':
				this.plugin.settings.referenceRootFolder =
					typeof value === 'string' ? value.trim() : '';
				rebuildIndex = true;
				break;
			case 'designedSpellsFolder':
				this.plugin.settings.designedSpellsFolder =
					typeof value === 'string' ? value.trim() : '';
				rebuildIndex = true;
				break;
			case 'autoOpenSheetView':
				this.plugin.settings.autoOpenSheetView = Boolean(value);
				break;
			case 'defaultSheetMode':
				this.plugin.settings.defaultSheetMode =
					value === 'play' ? 'play' : 'edit';
				break;
			case 'syncLinksOnRename':
				this.plugin.settings.syncLinksOnRename = Boolean(value);
				break;
			default:
				return;
		}
		await this.plugin.saveSettings();
		if (rebuildIndex) {
			this.plugin.referenceIndex.rebuild();
		}
	}

	/** Legacy fallback renderer for Obsidian versions prior to 1.13.0. */
	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Reference notes folder')
			.setDesc(
				'Optional vault folder containing reference notes. Leave blank to discover notes anywhere in the vault by frontmatter category.',
			)
			.addText((text) =>
				text
					.setPlaceholder('Example: Reference notes')
					.setValue(this.plugin.settings.referenceRootFolder)
					.onChange(async (value) => {
						this.plugin.settings.referenceRootFolder = value.trim();
						await this.plugin.saveSettings();
						this.plugin.referenceIndex.rebuild();
					}),
			);

		new Setting(containerEl)
			.setName('Designed spells folder')
			.setDesc(
				'Optional override folder where newly designed spell notes are saved by default. Leave blank to use the reference spells folder.',
			)
			.addText((text) =>
				text
					.setPlaceholder('Example: Homebrew/Spells')
					.setValue(this.plugin.settings.designedSpellsFolder)
					.onChange(async (value) => {
						this.plugin.settings.designedSpellsFolder = value.trim();
						await this.plugin.saveSettings();
						this.plugin.referenceIndex.rebuild();
					}),
			);

		new Setting(containerEl)
			.setName('Compendium notes')
			.setDesc(
				'Download the latest Ars Magica compendium notes from GitHub into your reference notes folder.',
			)
			.addButton((btn) =>
				btn
					.setButtonText('Download compendium')
					.setCta()
					.onClick(() => {
						this.plugin.openDownloadCompendiumModal(() => {
							this.display();
						});
					}),
			);

		new Setting(containerEl)
			.setName('Automatically open sheet view')
			.setDesc(
				'Open notes marked with an arm_sheet frontmatter property directly in the interactive sheet view.',
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoOpenSheetView)
					.onChange(async (value) => {
						this.plugin.settings.autoOpenSheetView = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Default sheet mode')
			.setDesc(
				'Choose whether sheets open in edit mode or play mode by default.',
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption('edit', 'Edit mode')
					.addOption('play', 'Play mode')
					.setValue(this.plugin.settings.defaultSheetMode)
					.onChange(async (value) => {
						this.plugin.settings.defaultSheetMode =
							value === 'play' ? 'play' : 'edit';
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Update sheet links on rename')
			.setDesc(
				'Automatically update wikilinks inside arm-data blocks when referenced vault notes are renamed.',
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.syncLinksOnRename)
					.onChange(async (value) => {
						this.plugin.settings.syncLinksOnRename = value;
						await this.plugin.saveSettings();
					}),
			);
	}
}
