export type SheetMode = 'play' | 'edit';

export interface ReferenceFolderOverrides {
	abilities: string;
	virtues: string;
	flaws: string;
	spells: string;
	guidelines: string;
	armor: string;
	meleeWeapons: string;
	missileWeapons: string;
	naturalWeapons: string;
}

export interface ArmCharSettings {
	/** Optional root folder containing obsidian-ars-magica notes. Blank searches the whole vault by category. */
	referenceRootFolder: string;
	/** Optional override folder where newly designed spell notes are saved by default. */
	designedSpellsFolder: string;
	/** Optional per-category subfolder overrides relative to vault root. */
	folderOverrides: ReferenceFolderOverrides;
	/** Automatically switch notes with an `arm_sheet` frontmatter key into the interactive sheet view. */
	autoOpenSheetView: boolean;
	/** Initial interaction mode when opening a sheet. */
	defaultSheetMode: SheetMode;
	/** Keep wikilinks inside `arm-data` blocks synchronized when vault notes are renamed. */
	syncLinksOnRename: boolean;
}

export const DEFAULT_FOLDER_OVERRIDES: ReferenceFolderOverrides = {
	abilities: '',
	virtues: '',
	flaws: '',
	spells: '',
	guidelines: '',
	armor: '',
	meleeWeapons: '',
	missileWeapons: '',
	naturalWeapons: '',
};

export const DEFAULT_SETTINGS: ArmCharSettings = {
	referenceRootFolder: '',
	designedSpellsFolder: '',
	folderOverrides: { ...DEFAULT_FOLDER_OVERRIDES },
	autoOpenSheetView: true,
	defaultSheetMode: 'edit',
	syncLinksOnRename: true,
};
