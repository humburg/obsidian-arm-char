import {
	TAbstractFile,
	TFile,
	TFolder,
	Vault,
	normalizePath,
	requestUrl,
} from 'obsidian';
import type {
	CompendiumHttpClient,
	CompendiumVaultAdapter,
	VaultEntryKind,
} from './compendium-downloader';

/**
 * Obsidian `requestUrl`-backed HTTP client that works across desktop and mobile without CORS issues.
 */
export function createObsidianHttpClient(): CompendiumHttpClient {
	return {
		async request({ url, headers }) {
			const response = await requestUrl({
				url,
				method: 'GET',
				headers,
				throw: false,
			});

			let parsedJson: unknown = null;
			try {
				parsedJson = response.json;
			} catch {
				parsedJson = null;
			}

			return {
				status: response.status,
				json: parsedJson,
				arrayBuffer: response.arrayBuffer,
			};
		},
	};
}

/**
 * Obsidian `Vault`-backed file adapter with cached recursive folder creation
 * and case-insensitive filesystem collision handling (e.g. Windows/macOS).
 */
export function createObsidianVaultAdapter(
	vault: Vault,
): CompendiumVaultAdapter {
	const knownFolders = new Set<string>();
	const lowerPathMap = new Map<string, TAbstractFile>();
	const resolvedFiles = new Map<string, TFile>();

	for (const entry of vault.getAllLoadedFiles()) {
		lowerPathMap.set(entry.path.toLowerCase(), entry);
	}

	const resolveExisting = async (
		path: string,
	): Promise<{ abstract: TAbstractFile | null; kind: VaultEntryKind }> => {
		const exact = vault.getAbstractFileByPath(path);
		if (exact instanceof TFile) {
			resolvedFiles.set(path, exact);
			return { abstract: exact, kind: 'file' };
		}
		if (exact instanceof TFolder) {
			return { abstract: exact, kind: 'folder' };
		}

		// On case-insensitive filesystems (Windows/macOS), an existing file/folder
		// with different capitalization collides with `vault.create` even though
		// `getAbstractFileByPath` is case-sensitive.
		const lowerMatch = lowerPathMap.get(path.toLowerCase());
		if (lowerMatch && (await vault.adapter.exists(path))) {
			if (lowerMatch instanceof TFile) {
				resolvedFiles.set(path, lowerMatch);
				return { abstract: lowerMatch, kind: 'file' };
			}
			if (lowerMatch instanceof TFolder) {
				return { abstract: lowerMatch, kind: 'folder' };
			}
		}

		const diskStat = await vault.adapter.stat(path);
		if (diskStat?.type === 'folder') {
			return { abstract: null, kind: 'folder' };
		}
		if (diskStat?.type === 'file') {
			return { abstract: null, kind: 'file' };
		}

		return { abstract: null, kind: null };
	};

	const resolveFile = async (path: string): Promise<TFile | null> => {
		const cached = resolvedFiles.get(path);
		if (cached) {
			return cached;
		}
		const { abstract } = await resolveExisting(path);
		return abstract instanceof TFile ? abstract : null;
	};

	return {
		normalizePath(path: string): string {
			return normalizePath(path);
		},

		async getEntryKind(path: string): Promise<VaultEntryKind> {
			const { kind } = await resolveExisting(path);
			return kind;
		},

		async readText(path: string): Promise<string> {
			const file = await resolveFile(path);
			if (file) {
				return vault.read(file);
			}
			return vault.adapter.read(path);
		},

		async readBinary(path: string): Promise<ArrayBuffer> {
			const file = await resolveFile(path);
			if (file) {
				return vault.readBinary(file);
			}
			return vault.adapter.readBinary(path);
		},

		async createText(path: string, content: string): Promise<void> {
			const created = await vault.create(path, content);
			lowerPathMap.set(created.path.toLowerCase(), created);
			resolvedFiles.set(path, created);
		},

		async createBinary(path: string, content: ArrayBuffer): Promise<void> {
			const created = await vault.createBinary(path, content);
			lowerPathMap.set(created.path.toLowerCase(), created);
			resolvedFiles.set(path, created);
		},

		async modifyText(path: string, content: string): Promise<void> {
			const file = await resolveFile(path);
			if (file) {
				await vault.modify(file, content);
				return;
			}
			await vault.adapter.write(path, content);
		},

		async modifyBinary(path: string, content: ArrayBuffer): Promise<void> {
			const file = await resolveFile(path);
			if (file) {
				await vault.modifyBinary(file, content);
				return;
			}
			await vault.adapter.writeBinary(path, content);
		},

		async ensureFolder(folderPath: string): Promise<void> {
			const normalized = normalizePath(folderPath);
			if (!normalized || normalized === '/' || knownFolders.has(normalized)) {
				return;
			}

			const segments = normalized.split('/');
			let current = '';
			for (const segment of segments) {
				if (!segment) {
					continue;
				}
				current = current ? `${current}/${segment}` : segment;
				if (knownFolders.has(current)) {
					continue;
				}
				const { kind } = await resolveExisting(current);
				if (kind === 'folder') {
					knownFolders.add(current);
					continue;
				}
				if (kind === 'file') {
					throw new Error(
						`Cannot create folder "${current}" because a file already exists at that path.`,
					);
				}
				await vault.createFolder(current);
				const created = vault.getAbstractFileByPath(current);
				if (created) {
					lowerPathMap.set(created.path.toLowerCase(), created);
				}
				knownFolders.add(current);
			}
		},
	};
}
