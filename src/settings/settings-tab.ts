import { App, PluginSettingTab, Setting } from 'obsidian';
import type ArmCharPlugin from '../main';

/** Settings tab for the Ars Magica Character Sheet plugin. */
export class ArmCharSettingTab extends PluginSettingTab {
	plugin: ArmCharPlugin;

	constructor(app: App, plugin: ArmCharPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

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
