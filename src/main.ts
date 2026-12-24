import { Plugin } from 'obsidian';
import { EntityRegistry } from './core/entity-registry';
import { ArmCharSettingTab } from './settings/settings-tab';
import {
	ArmCharSettings,
	DEFAULT_FOLDER_OVERRIDES,
	DEFAULT_SETTINGS,
} from './settings/types';

/**
 * Main entry point for the Ars Magica Character Sheet plugin.
 * Keeps plugin lifecycle minimal and delegates domain, storage, and UI logic to dedicated modules.
 */
export default class ArmCharPlugin extends Plugin {
	settings!: ArmCharSettings;
	registry!: EntityRegistry;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.registry = new EntityRegistry();
		this.addSettingTab(new ArmCharSettingTab(this.app, this));
	}

	onunload(): void {
		// Cleanup is handled automatically via Obsidian's register* helpers.
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<ArmCharSettings> | null;
		this.settings = {
			...DEFAULT_SETTINGS,
			...saved,
			folderOverrides: {
				...DEFAULT_FOLDER_OVERRIDES,
				...(saved?.folderOverrides ?? {}),
			},
		};
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
