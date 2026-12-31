import { TAbstractFile, TFile } from 'obsidian';
import type ArmCharPlugin from '../main';
import type { ReferenceFolderOverrides } from '../settings/types';
import {
	descriptionDisallowsGrogs,
	parseReferenceFrontmatter,
} from './frontmatter-parsers';
import type {
	AbilityRef,
	AnyReferenceNote,
	ArmorRef,
	BaseReferenceNote,
	EquipmentReferenceRef,
	FlawRef,
	FormulaItemRef,
	GearRef,
	GuidelineRef,
	ReferenceCategory,
	ReferenceLookup,
	SpellRef,
	ThingOfVirtueRef,
	VirtueRef,
	WeaponKind,
	WeaponRef,
} from './reference-types';
import {
	findNoteByPath,
	formatDisambiguatedWikilink,
	isPathQualifiedRef,
} from './lookup-helpers';
import { lookupKeysForRef, parseWikilink } from './wikilink';

type IndexListener = () => void;

const DEFAULT_SUBFOLDERS: Record<
	keyof ReferenceFolderOverrides,
	{ subfolder: string; category: ReferenceCategory }
> = {
	abilities: { subfolder: 'abilities', category: 'ability' },
	virtues: { subfolder: 'virtues', category: 'virtue' },
	flaws: { subfolder: 'flaws', category: 'flaw' },
	spells: { subfolder: 'spells', category: 'spell' },
	guidelines: { subfolder: 'guidelines', category: 'guideline' },
	armor: { subfolder: 'equipment/armor', category: 'armor' },
	meleeWeapons: {
		subfolder: 'equipment/melee-weapons',
		category: 'melee-weapon',
	},
	missileWeapons: {
		subfolder: 'equipment/missile-weapons',
		category: 'missile-weapon',
	},
	naturalWeapons: {
		subfolder: 'equipment/natural-weapons',
		category: 'natural-weapon',
	},
	toolsAndGear: {
		subfolder: 'equipment/tools-and-gear',
		category: 'gear',
	},
	alchemyAndMedicine: {
		subfolder: 'equipment/alchemy-and-medicine',
		category: 'alchemy-medicine',
	},
	thingsOfVirtue: {
		subfolder: 'equipment/things-of-virtue',
		category: 'thing-of-virtue',
	},
	equipmentReferences: {
		subfolder: 'equipment/references',
		category: 'equipment-reference',
	},
};

function normalizeFolder(folder: string): string {
	return folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function isInFolder(filePath: string, folder: string): boolean {
	const normFolder = normalizeFolder(folder);
	if (!normFolder) {
		return false;
	}
	return filePath.startsWith(`${normFolder}/`);
}

/**
 * Reactive in-memory index of `obsidian-ars-magica` (and compatible homebrew) vault notes,
 * powered purely by Obsidian's `MetadataCache` without disk body reads.
 */
export class ReferenceIndex implements ReferenceLookup {
	private readonly plugin: ArmCharPlugin;
	private readonly byPath = new Map<string, AnyReferenceNote>();
	private readonly byCategory = new Map<
		ReferenceCategory,
		Map<string, AnyReferenceNote>
	>();
	private readonly keyIndex = new Map<
		ReferenceCategory,
		Map<string, AnyReferenceNote>
	>();
	private readonly basenameCounts = new Map<string, number>();
	private readonly listeners = new Set<IndexListener>();
	private readonly descriptionCheckedPaths = new Set<string>();
	private descriptionsActivated = false;
	private descriptionScanPromise: Promise<void> | null = null;
	private revision = 0;

	constructor(plugin: ArmCharPlugin) {
		this.plugin = plugin;
	}

	get version(): number {
		return this.revision;
	}

	register(): void {
		const { metadataCache, vault } = this.plugin.app;

		this.plugin.registerEvent(
			metadataCache.on('resolved', () => {
				this.rebuild();
			}),
		);

		this.plugin.registerEvent(
			metadataCache.on('changed', (file: TFile) => {
				this.descriptionCheckedPaths.delete(file.path);
				this.indexFile(file);
				this.notify();
				if (this.descriptionsActivated) {
					const indexed = this.byPath.get(file.path);
					if (indexed?.category === 'virtue' || indexed?.category === 'flaw') {
						void this.ensureVirtueFlawDescriptionsLoaded();
					}
				}
			}),
		);

		this.plugin.registerEvent(
			vault.on('delete', (file: TAbstractFile) => {
				if (file instanceof TFile && this.removeFile(file.path)) {
					this.notify();
				}
			}),
		);

		this.plugin.registerEvent(
			vault.on('rename', (file: TAbstractFile, oldPath: string) => {
				if (!(file instanceof TFile)) {
					return;
				}
				const removed = this.removeFile(oldPath);
				const added = this.indexFile(file);
				if (removed || added) {
					this.notify();
				}
				if (this.descriptionsActivated) {
					const indexed = this.byPath.get(file.path);
					if (indexed?.category === 'virtue' || indexed?.category === 'flaw') {
						void this.ensureVirtueFlawDescriptionsLoaded();
					}
				}
			}),
		);

		// Populate immediately from whatever MetadataCache already has ready.
		this.rebuild();
	}

	subscribe(listener: IndexListener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	rebuild(): void {
		this.byPath.clear();
		this.byCategory.clear();
		this.keyIndex.clear();
		this.basenameCounts.clear();
		this.descriptionCheckedPaths.clear();

		for (const file of this.plugin.app.vault.getMarkdownFiles()) {
			this.indexFile(file);
		}
		this.notify();
		if (this.descriptionsActivated) {
			void this.ensureVirtueFlawDescriptionsLoaded();
		}
	}

	/**
	 * Lazily scans indexed Virtue and Flaw markdown note bodies (using Obsidian's
	 * `vault.cachedRead`) to detect descriptions stating that Grogs may not take
	 * the trait. Avoids startup disk reads and caches results per file path until
	 * the file changes or the index rebuilds.
	 */
	ensureVirtueFlawDescriptionsLoaded(): Promise<void> {
		this.descriptionsActivated = true;
		if (this.descriptionScanPromise) {
			return this.descriptionScanPromise;
		}

		const runScan = async (): Promise<void> => {
			let updatedAny = false;
			const targets = [
				...(this.byCategory.get('virtue')?.values() ?? []),
				...(this.byCategory.get('flaw')?.values() ?? []),
			] as (VirtueRef | FlawRef)[];

			for (const note of targets) {
				if (this.descriptionCheckedPaths.has(note.path)) {
					continue;
				}
				this.descriptionCheckedPaths.add(note.path);
				if (note.grogDisallowed) {
					continue;
				}
				const file = this.plugin.app.vault.getAbstractFileByPath(note.path);
				if (!(file instanceof TFile)) {
					continue;
				}
				try {
					const content = await this.plugin.app.vault.cachedRead(file);
					const current = this.byPath.get(note.path);
					if (
						current &&
						(current.category === 'virtue' || current.category === 'flaw') &&
						!current.grogDisallowed &&
						descriptionDisallowsGrogs(content)
					) {
						current.grogDisallowed = true;
						updatedAny = true;
					}
				} catch {
					// Ignore transient read errors; frontmatter & built-in rules remain active.
				}
			}

			if (updatedAny) {
				this.notify();
			}
		};

		const promise = runScan().finally(() => {
			if (this.descriptionScanPromise === promise) {
				this.descriptionScanPromise = null;
			}
		});
		this.descriptionScanPromise = promise;
		return promise;
	}

	getAbility(ref: string): AbilityRef | undefined {
		return this.lookup('ability', ref) as AbilityRef | undefined;
	}

	getVirtue(ref: string): VirtueRef | undefined {
		return this.lookup('virtue', ref) as VirtueRef | undefined;
	}

	getFlaw(ref: string): FlawRef | undefined {
		return this.lookup('flaw', ref) as FlawRef | undefined;
	}

	getSpell(ref: string): SpellRef | undefined {
		return this.lookup('spell', ref) as SpellRef | undefined;
	}

	getGuideline(ref: string): GuidelineRef | undefined {
		return this.lookup('guideline', ref) as GuidelineRef | undefined;
	}

	getArmor(ref: string): ArmorRef | undefined {
		return this.lookup('armor', ref) as ArmorRef | undefined;
	}

	getWeapon(ref: string): WeaponRef | undefined {
		const weaponCategories: readonly ReferenceCategory[] = [
			'melee-weapon',
			'missile-weapon',
			'natural-weapon',
		];
		if (isPathQualifiedRef(ref)) {
			const { target } = parseWikilink(ref);
			for (const category of weaponCategories) {
				const catMap = this.byCategory.get(category);
				if (!catMap) {
					continue;
				}
				const pathMatch = findNoteByPath(catMap.values(), target);
				if (pathMatch) {
					return pathMatch as WeaponRef;
				}
			}
			return undefined;
		}
		for (const category of weaponCategories) {
			const match = this.lookup(category, ref);
			if (match) {
				return match as WeaponRef;
			}
		}
		return undefined;
	}

	getGear(ref: string): GearRef | undefined {
		return this.lookup('gear', ref) as GearRef | undefined;
	}

	getFormulaItem(ref: string): FormulaItemRef | undefined {
		return this.lookup('alchemy-medicine', ref) as FormulaItemRef | undefined;
	}

	getThingOfVirtue(ref: string): ThingOfVirtueRef | undefined {
		return this.lookup('thing-of-virtue', ref) as ThingOfVirtueRef | undefined;
	}

	getEquipmentReference(ref: string): EquipmentReferenceRef | undefined {
		return this.lookup('equipment-reference', ref) as
			| EquipmentReferenceRef
			| undefined;
	}

	formatNoteWikilink(
		note: Pick<BaseReferenceNote, 'path' | 'basename' | 'name'>,
	): string {
		return formatDisambiguatedWikilink(note, this.basenameCounts);
	}

	listAbilities(): AbilityRef[] {
		return this.listCategory<AbilityRef>('ability');
	}

	listVirtues(): VirtueRef[] {
		return this.listCategory<VirtueRef>('virtue');
	}

	listFlaws(): FlawRef[] {
		return this.listCategory<FlawRef>('flaw');
	}

	listSpells(): SpellRef[] {
		return this.listCategory<SpellRef>('spell');
	}

	listGuidelines(): GuidelineRef[] {
		return this.listCategory<GuidelineRef>('guideline');
	}

	listArmor(): ArmorRef[] {
		return this.listCategory<ArmorRef>('armor');
	}

	listWeapons(kind?: WeaponKind): WeaponRef[] {
		if (kind === 'melee') {
			return this.listCategory<WeaponRef>('melee-weapon');
		}
		if (kind === 'missile') {
			return this.listCategory<WeaponRef>('missile-weapon');
		}
		if (kind === 'natural') {
			return this.listCategory<WeaponRef>('natural-weapon');
		}
		return [
			...this.listCategory<WeaponRef>('melee-weapon'),
			...this.listCategory<WeaponRef>('missile-weapon'),
			...this.listCategory<WeaponRef>('natural-weapon'),
		].sort((a, b) => a.name.localeCompare(b.name));
	}

	listGear(): GearRef[] {
		return this.listCategory<GearRef>('gear');
	}

	listFormulaItems(): FormulaItemRef[] {
		return this.listCategory<FormulaItemRef>('alchemy-medicine');
	}

	listThingsOfVirtue(): ThingOfVirtueRef[] {
		return this.listCategory<ThingOfVirtueRef>('thing-of-virtue');
	}

	listEquipmentReferences(): EquipmentReferenceRef[] {
		return this.listCategory<EquipmentReferenceRef>('equipment-reference');
	}

	getStats(): Record<ReferenceCategory, number> {
		return {
			ability: this.byCategory.get('ability')?.size ?? 0,
			virtue: this.byCategory.get('virtue')?.size ?? 0,
			flaw: this.byCategory.get('flaw')?.size ?? 0,
			spell: this.byCategory.get('spell')?.size ?? 0,
			guideline: this.byCategory.get('guideline')?.size ?? 0,
			armor: this.byCategory.get('armor')?.size ?? 0,
			'melee-weapon': this.byCategory.get('melee-weapon')?.size ?? 0,
			'missile-weapon': this.byCategory.get('missile-weapon')?.size ?? 0,
			'natural-weapon': this.byCategory.get('natural-weapon')?.size ?? 0,
			gear: this.byCategory.get('gear')?.size ?? 0,
			'alchemy-medicine': this.byCategory.get('alchemy-medicine')?.size ?? 0,
			'thing-of-virtue': this.byCategory.get('thing-of-virtue')?.size ?? 0,
			'equipment-reference':
				this.byCategory.get('equipment-reference')?.size ?? 0,
		};
	}

	private listCategory<T extends AnyReferenceNote>(
		category: ReferenceCategory,
	): T[] {
		const map = this.byCategory.get(category);
		if (!map) {
			return [];
		}
		return Array.from(map.values()).sort((a, b) =>
			a.name.localeCompare(b.name),
		) as T[];
	}

	private lookup(
		category: ReferenceCategory,
		ref: string,
	): AnyReferenceNote | undefined {
		if (isPathQualifiedRef(ref)) {
			const catMap = this.byCategory.get(category);
			if (!catMap) {
				return undefined;
			}
			return findNoteByPath(catMap.values(), parseWikilink(ref).target);
		}
		const map = this.keyIndex.get(category);
		if (!map) {
			return undefined;
		}
		for (const key of lookupKeysForRef(ref)) {
			const match = map.get(key);
			if (match) {
				return match;
			}
		}
		return undefined;
	}

	private resolveFolderHint(filePath: string): {
		allowed: boolean;
		hint?: ReferenceCategory;
	} {
		const { referenceRootFolder, designedSpellsFolder, folderOverrides } =
			this.plugin.settings;
		const normRoot = normalizeFolder(referenceRootFolder);
		const normDesignedSpells = normalizeFolder(designedSpellsFolder);
		if (normDesignedSpells && isInFolder(filePath, normDesignedSpells)) {
			return { allowed: true, hint: 'spell' };
		}

		for (const [overrideKey, cfg] of Object.entries(DEFAULT_SUBFOLDERS) as [
			keyof ReferenceFolderOverrides,
			{ subfolder: string; category: ReferenceCategory },
		][]) {
			const override = normalizeFolder(folderOverrides[overrideKey]);
			if (override && isInFolder(filePath, override)) {
				return { allowed: true, hint: cfg.category };
			}
			const combined = normRoot ? `${normRoot}/${cfg.subfolder}` : cfg.subfolder;
			if (isInFolder(filePath, combined)) {
				return { allowed: true, hint: cfg.category };
			}
		}

		if (normRoot) {
			return { allowed: isInFolder(filePath, normRoot) };
		}

		return { allowed: true };
	}

	private indexFile(file: TFile): boolean {
		const previous = this.byPath.get(file.path);
		if (previous) {
			this.removeFile(file.path);
		}

		const { allowed, hint } = this.resolveFolderHint(file.path);
		if (!allowed) {
			return Boolean(previous);
		}

		const fm = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
		if (!fm) {
			return Boolean(previous);
		}

		const parsed = parseReferenceFrontmatter(
			{ path: file.path, basename: file.basename },
			fm,
			hint,
		);
		if (!parsed) {
			return Boolean(previous);
		}

		this.storeParsedNote(parsed);
		return true;
	}

	/**
	 * Immediately indexes a freshly created note from its known frontmatter without
	 * waiting for Obsidian's asynchronous `MetadataCache` update event.
	 */
	registerFromFrontmatter(
		file: TFile,
		frontmatter: Record<string, unknown>,
	): boolean {
		const previous = this.byPath.get(file.path);
		if (previous) {
			this.removeFile(file.path);
		}

		const { allowed, hint } = this.resolveFolderHint(file.path);
		const parsed = parseReferenceFrontmatter(
			{ path: file.path, basename: file.basename },
			frontmatter,
			allowed ? hint : undefined,
		);
		if (!parsed) {
			return false;
		}

		this.storeParsedNote(parsed);
		this.notify();
		return true;
	}

	private storeParsedNote(parsed: AnyReferenceNote): void {
		this.byPath.set(parsed.path, parsed);

		let catMap = this.byCategory.get(parsed.category);
		if (!catMap) {
			catMap = new Map<string, AnyReferenceNote>();
			this.byCategory.set(parsed.category, catMap);
		}
		catMap.set(parsed.path, parsed);

		const baseKey = parsed.basename.toLowerCase();
		this.basenameCounts.set(
			baseKey,
			(this.basenameCounts.get(baseKey) ?? 0) + 1,
		);

		this.addLookupKeys(parsed);
	}

	private removeFile(filePath: string): boolean {
		this.descriptionCheckedPaths.delete(filePath);
		const existing = this.byPath.get(filePath);
		if (!existing) {
			return false;
		}
		const baseKey = existing.basename.toLowerCase();
		const prevCount = this.basenameCounts.get(baseKey) ?? 0;
		if (prevCount <= 1) {
			this.basenameCounts.delete(baseKey);
		} else {
			this.basenameCounts.set(baseKey, prevCount - 1);
		}
		this.byPath.delete(filePath);
		this.byCategory.get(existing.category)?.delete(filePath);
		this.rebuildCategoryKeys(existing.category);
		return true;
	}

	private addLookupKeys(note: AnyReferenceNote): void {
		let keys = this.keyIndex.get(note.category);
		if (!keys) {
			keys = new Map<string, AnyReferenceNote>();
			this.keyIndex.set(note.category, keys);
		}

		const pathNoExt = note.path.replace(/\.md$/i, '').toLowerCase();
		keys.set(pathNoExt, note);
		keys.set(note.basename.toLowerCase(), note);
		keys.set(note.name.toLowerCase(), note);
		for (const alias of note.aliases) {
			keys.set(alias.toLowerCase(), note);
		}
	}

	private rebuildCategoryKeys(category: ReferenceCategory): void {
		const keys = new Map<string, AnyReferenceNote>();
		this.keyIndex.set(category, keys);
		const catMap = this.byCategory.get(category);
		if (!catMap) {
			return;
		}
		for (const note of catMap.values()) {
			this.addLookupKeys(note);
		}
	}

	private notify(): void {
		this.revision += 1;
		for (const listener of this.listeners) {
			listener();
		}
	}
}
