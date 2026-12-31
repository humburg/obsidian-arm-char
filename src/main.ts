import { Plugin } from 'obsidian';
import { EntityRegistry } from './core/entity-registry';
import { registerEntities } from './core/register-entities';
import {
	ARM_SHEET_VIEW_TYPE,
	SheetViewModeController,
} from './core/view-mode-controller';
import { ArmCharSettingTab } from './settings/settings-tab';
import {
	ArmCharSettings,
	DEFAULT_FOLDER_OVERRIDES,
	DEFAULT_LORDS_OF_MEN_RULES,
	DEFAULT_SETTINGS,
} from './settings/types';
import { SchemaMigrationRegistry } from './storage/migrations';
import { RenameLinkSync } from './storage/rename-link-sync';
import { ReferenceIndex } from './vault/reference-index';
import { ArmSheetView } from './views/arm-sheet-view';
import { CreateCharacterModal } from './views/create-entity-modal';
import { DownloadCompendiumModal } from './views/download-compendium-modal';

/**
 * Main entry point for the Ars Magica Character Sheet plugin.
 * Keeps plugin lifecycle minimal and delegates domain, storage, and UI logic to dedicated modules.
 */
export default class ArmCharPlugin extends Plugin {
	settings!: ArmCharSettings;
	registry!: EntityRegistry;
	migrations!: SchemaMigrationRegistry;
	referenceIndex!: ReferenceIndex;
	viewModeController!: SheetViewModeController;
	renameLinkSync!: RenameLinkSync;
	private readonly settingsListeners = new Set<() => void>();

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registry = new EntityRegistry();
		registerEntities(this.registry);

		this.migrations = new SchemaMigrationRegistry();
		this.referenceIndex = new ReferenceIndex(this);
		this.viewModeController = new SheetViewModeController(this);
		this.renameLinkSync = new RenameLinkSync(this);

		this.registerView(
			ARM_SHEET_VIEW_TYPE,
			(leaf) => new ArmSheetView(leaf, this),
		);

		this.referenceIndex.register();
		this.viewModeController.register();
		this.renameLinkSync.register();

		this.addCommand({
			id: 'create-character-sheet',
			name: 'Create new character sheet',
			callback: () => {
				new CreateCharacterModal(this.app, this).open();
			},
		});

		this.addCommand({
			id: 'download-compendium-notes',
			name: 'Download compendium notes',
			callback: () => {
				this.openDownloadCompendiumModal();
			},
		});

		this.addSettingTab(new ArmCharSettingTab(this.app, this));
	}

	openDownloadCompendiumModal(onComplete?: () => void): void {
		new DownloadCompendiumModal(this.app, this, onComplete).open();
	}

	onunload(): void {
		this.settingsListeners.clear();
		// Cleanup is handled automatically via Obsidian's register* helpers.
	}

	subscribeSettings(listener: () => void): () => void {
		this.settingsListeners.add(listener);
		return () => {
			this.settingsListeners.delete(listener);
		};
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<ArmCharSettings> | null;
		const savedLoM = saved?.optionalRules?.lordsOfMen;
		this.settings = {
			...DEFAULT_SETTINGS,
			...saved,
			folderOverrides: {
				...DEFAULT_FOLDER_OVERRIDES,
				...(saved?.folderOverrides ?? {}),
			},
			optionalRules: {
				lordsOfMen: {
					armor:
						typeof savedLoM?.armor === 'boolean'
							? savedLoM.armor
							: DEFAULT_LORDS_OF_MEN_RULES.armor,
					crossbows:
						typeof savedLoM?.crossbows === 'boolean'
							? savedLoM.crossbows
							: DEFAULT_LORDS_OF_MEN_RULES.crossbows,
					mountedCombat:
						typeof savedLoM?.mountedCombat === 'boolean'
							? savedLoM.mountedCombat
							: DEFAULT_LORDS_OF_MEN_RULES.mountedCombat,
					nonLethalCombat:
						typeof savedLoM?.nonLethalCombat === 'boolean'
							? savedLoM.nonLethalCombat
							: DEFAULT_LORDS_OF_MEN_RULES.nonLethalCombat,
				},
			},
		};
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		for (const listener of this.settingsListeners) {
			listener();
		}
	}
}
