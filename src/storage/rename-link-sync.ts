import { TAbstractFile, TFile, requireApiVersion } from 'obsidian';
import type ArmCharPlugin from '../main';
import { replaceWikilinksInArmData } from './arm-data-links';

/**
 * Listens for vault note renames and synchronizes wikilinks inside `arm-data` blocks
 * of all managed Ars Magica sheet files.
 */
export class RenameLinkSync {
	private readonly plugin: ArmCharPlugin;

	constructor(plugin: ArmCharPlugin) {
		this.plugin = plugin;
	}

	register(): void {
		this.plugin.registerEvent(
			this.plugin.app.vault.on(
				'rename',
				(file: TAbstractFile, oldPath: string) => {
					if (!(file instanceof TFile) || file.extension !== 'md') {
						return;
					}
					if (!this.plugin.settings.syncLinksOnRename) {
						return;
					}
					void this.syncAllSheets(oldPath, file.path);
				},
			),
		);
	}

	private async syncAllSheets(oldPath: string, newPath: string): Promise<void> {
		const { vault, metadataCache } = this.plugin.app;
		const files = vault.getMarkdownFiles();

		for (const sheetFile of files) {
			const fm = metadataCache.getFileCache(sheetFile)?.frontmatter;
			if (!fm || typeof fm['arm_sheet'] !== 'string') {
				continue;
			}

			if (requireApiVersion('1.1.0')) {
				await vault.process(sheetFile, (content) => {
					const result = replaceWikilinksInArmData(content, oldPath, newPath);
					return result.changed ? result.updated : content;
				});
			} else {
				const content = await vault.read(sheetFile);
				const result = replaceWikilinksInArmData(content, oldPath, newPath);
				if (result.changed) {
					await vault.modify(sheetFile, result.updated);
				}
			}
		}
	}
}
