export type SheetMode = 'play' | 'edit';

export interface LordsOfMenRulesSettings {
	/** Expanded armor materials, helmets, surcoats/greaves, fractional rounding, and advisories. */
	armor: boolean;
	/** Lords of Men Crossbow ability and crossbow weapons (fixed damage without Strength). */
	crossbows: boolean;
	/** Switch mounted combat from Definitive Edition rules to Lords of Men rules. */
	mountedCombat: boolean;
	/** Non-lethal combat bruise tracking alongside wounds. */
	nonLethalCombat: boolean;
}

export interface OptionalRulesSettings {
	lordsOfMen: LordsOfMenRulesSettings;
}

export const DEFAULT_LORDS_OF_MEN_RULES: LordsOfMenRulesSettings = {
	armor: false,
	crossbows: false,
	mountedCombat: false,
	nonLethalCombat: false,
};

export const DEFAULT_OPTIONAL_RULES: OptionalRulesSettings = {
	lordsOfMen: { ...DEFAULT_LORDS_OF_MEN_RULES },
};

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
	toolsAndGear: string;
	alchemyAndMedicine: string;
	thingsOfVirtue: string;
	equipmentReferences: string;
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
	/** Optional supplement rule toggles (Lords of Men, etc.). */
	optionalRules: OptionalRulesSettings;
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
	toolsAndGear: '',
	alchemyAndMedicine: '',
	thingsOfVirtue: '',
	equipmentReferences: '',
};

export const DEFAULT_SETTINGS: ArmCharSettings = {
	referenceRootFolder: '',
	designedSpellsFolder: '',
	folderOverrides: { ...DEFAULT_FOLDER_OVERRIDES },
	autoOpenSheetView: true,
	defaultSheetMode: 'edit',
	syncLinksOnRename: true,
	optionalRules: {
		lordsOfMen: { ...DEFAULT_LORDS_OF_MEN_RULES },
	},
};
