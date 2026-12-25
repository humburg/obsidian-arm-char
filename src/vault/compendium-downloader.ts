import { unzipSync } from 'fflate';

export const COMPENDIUM_REPO = 'humburg/obsidian-ars-magica';
export const COMPENDIUM_REPO_URL = `https://github.com/${COMPENDIUM_REPO}`;
export const COMPENDIUM_LATEST_RELEASE_API_URL = `https://api.github.com/repos/${COMPENDIUM_REPO}/releases/latest`;
export const COMPENDIUM_ASSET_NAME = 'obsidian-ars-magica-notes.zip';
export const COMPENDIUM_DIRECT_ZIP_URL = `${COMPENDIUM_REPO_URL}/releases/latest/download/${COMPENDIUM_ASSET_NAME}`;
export const DEFAULT_COMPENDIUM_FOLDER = 'Ars Magica Compendium';

export type ConflictResolutionStrategy = 'skip' | 'overwrite' | 'ask';

export type ConflictDecision =
	| 'skip'
	| 'overwrite'
	| 'skip-all'
	| 'overwrite-all'
	| 'cancel';

export type CompendiumProgressPhase =
	| 'fetching-release'
	| 'downloading'
	| 'extracting'
	| 'writing';

export interface CompendiumProgress {
	phase: CompendiumProgressPhase;
	version: string | null;
	completed: number;
	total: number;
	currentPath?: string;
}

export interface CompendiumDownloadResult {
	version: string | null;
	targetFolder: string;
	totalFiles: number;
	created: number;
	updated: number;
	unchanged: number;
	skipped: number;
	errors: string[];
	cancelled: boolean;
}

export interface CompendiumHttpResponse {
	status: number;
	json: unknown;
	arrayBuffer: ArrayBuffer;
}

export interface CompendiumHttpClient {
	request(params: {
		url: string;
		headers?: Record<string, string>;
	}): Promise<CompendiumHttpResponse>;
}

export type VaultEntryKind = 'file' | 'folder' | null;

export interface CompendiumVaultAdapter {
	normalizePath(path: string): string;
	getEntryKind(path: string): Promise<VaultEntryKind>;
	readText(path: string): Promise<string>;
	readBinary(path: string): Promise<ArrayBuffer>;
	createText(path: string, content: string): Promise<void>;
	createBinary(path: string, content: ArrayBuffer): Promise<void>;
	modifyText(path: string, content: string): Promise<void>;
	modifyBinary(path: string, content: ArrayBuffer): Promise<void>;
	ensureFolder(folderPath: string): Promise<void>;
}

export interface CompendiumReleaseInfo {
	version: string | null;
	downloadUrl: string;
	assetName: string;
}

export interface ExtractedArchiveEntry {
	relativePath: string;
	bytes: Uint8Array;
}

export interface DownloadCompendiumOptions {
	http: CompendiumHttpClient;
	vault: CompendiumVaultAdapter;
	targetFolder: string;
	conflictStrategy: ConflictResolutionStrategy;
	onProgress?: (progress: CompendiumProgress) => void;
	onConflict?: (info: { path: string }) => Promise<ConflictDecision>;
	isCancelled?: () => boolean;
}

const KNOWN_COMPENDIUM_ROOT_DIRS = new Set([
	'abilities',
	'bestiary',
	'equipment',
	'flaws',
	'guidelines',
	'spells',
	'virtues',
]);

const TEXT_FILE_EXTENSIONS = new Set([
	'.md',
	'.base',
	'.txt',
	'.json',
	'.yml',
	'.yaml',
	'.css',
	'.csv',
	'.svg',
]);

const utf8Decoder = new TextDecoder('utf-8');

function normalizeRelativeFolder(folder: string): string {
	return folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

function getFileExtension(path: string): string {
	const lastSlash = path.lastIndexOf('/');
	const filename = lastSlash >= 0 ? path.slice(lastSlash + 1) : path;
	const dotIndex = filename.lastIndexOf('.');
	if (dotIndex <= 0) {
		return '';
	}
	return filename.slice(dotIndex).toLowerCase();
}

function isTextFile(path: string): boolean {
	return TEXT_FILE_EXTENSIONS.has(getFileExtension(path));
}

function normalizeLineEndings(text: string): string {
	return text.replace(/\r\n/g, '\n');
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.byteLength !== b.byteLength) {
		return false;
	}
	for (let i = 0; i < a.byteLength; i++) {
		if (a[i] !== b[i]) {
			return false;
		}
	}
	return true;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	return copy.buffer;
}

function isIgnoredArchiveEntry(rawPath: string): boolean {
	const normalized = rawPath.replace(/\\/g, '/');
	if (normalized.endsWith('/')) {
		return true;
	}
	const segments = normalized.split('/');
	if (segments[0] === '__MACOSX') {
		return true;
	}
	const basename = segments[segments.length - 1] ?? '';
	return basename === '.DS_Store' || basename === 'Thumbs.db';
}

function sanitizeArchivePath(rawPath: string): string {
	let normalized = rawPath.replace(/\\/g, '/');
	while (normalized.startsWith('./')) {
		normalized = normalized.slice(2);
	}
	if (!normalized || normalized.startsWith('/')) {
		throw new Error(`Unsafe archive path: "${rawPath}"`);
	}
	if (normalized.includes('\0')) {
		throw new Error(`Unsafe archive path containing null byte: "${rawPath}"`);
	}

	const segments = normalized.split('/');
	const firstSegment = segments[0] ?? '';
	if (/^[a-zA-Z]:/.test(firstSegment)) {
		throw new Error(`Unsafe absolute drive path in archive: "${rawPath}"`);
	}

	for (const segment of segments) {
		if (!segment || segment === '.' || segment === '..') {
			throw new Error(`Unsafe path traversal segment in archive: "${rawPath}"`);
		}
	}

	return segments.join('/');
}

function stripCommonWrapperDirectory(
	entries: ExtractedArchiveEntry[],
): ExtractedArchiveEntry[] {
	if (entries.length === 0) {
		return entries;
	}

	let commonPrefix: string | null = null;
	for (const entry of entries) {
		const slashIndex = entry.relativePath.indexOf('/');
		if (slashIndex <= 0) {
			return entries;
		}
		const prefix = entry.relativePath.slice(0, slashIndex);
		if (commonPrefix === null) {
			commonPrefix = prefix;
		} else if (commonPrefix !== prefix) {
			return entries;
		}
	}

	if (
		!commonPrefix ||
		KNOWN_COMPENDIUM_ROOT_DIRS.has(commonPrefix.toLowerCase())
	) {
		return entries;
	}

	const stripLen = commonPrefix.length + 1;
	return entries.map((entry) => ({
		relativePath: entry.relativePath.slice(stripLen),
		bytes: entry.bytes,
	}));
}

interface GitHubReleaseAsset {
	name?: unknown;
	browser_download_url?: unknown;
}

interface GitHubReleasePayload {
	tag_name?: unknown;
	name?: unknown;
	zipball_url?: unknown;
	assets?: unknown;
}

/**
 * Resolves the latest release version and ZIP asset URL from GitHub, falling back
 * to the direct latest release asset URL if the GitHub API is rate-limited or unavailable.
 */
export async function fetchLatestCompendiumRelease(
	http: CompendiumHttpClient,
): Promise<CompendiumReleaseInfo> {
	const fallback: CompendiumReleaseInfo = {
		version: null,
		downloadUrl: COMPENDIUM_DIRECT_ZIP_URL,
		assetName: COMPENDIUM_ASSET_NAME,
	};

	try {
		const response = await http.request({
			url: COMPENDIUM_LATEST_RELEASE_API_URL,
			headers: {
				Accept: 'application/vnd.github+json',
			},
		});

		if (
			response.status < 200 ||
			response.status >= 300 ||
			typeof response.json !== 'object' ||
			response.json === null
		) {
			return fallback;
		}

		const payload = response.json as GitHubReleasePayload;
		const version =
			typeof payload.tag_name === 'string' && payload.tag_name.trim().length > 0
				? payload.tag_name.trim()
				: typeof payload.name === 'string' && payload.name.trim().length > 0
					? payload.name.trim()
					: null;

		const assets = Array.isArray(payload.assets)
			? (payload.assets as GitHubReleaseAsset[])
			: [];

		const exactAsset = assets.find(
			(asset) =>
				asset.name === COMPENDIUM_ASSET_NAME &&
				typeof asset.browser_download_url === 'string' &&
				asset.browser_download_url.length > 0,
		);
		if (exactAsset && typeof exactAsset.browser_download_url === 'string') {
			return {
				version,
				downloadUrl: exactAsset.browser_download_url,
				assetName: COMPENDIUM_ASSET_NAME,
			};
		}

		const anyZipAsset = assets.find(
			(asset) =>
				typeof asset.name === 'string' &&
				asset.name.toLowerCase().endsWith('.zip') &&
				typeof asset.browser_download_url === 'string' &&
				asset.browser_download_url.length > 0,
		);
		if (
			anyZipAsset &&
			typeof anyZipAsset.name === 'string' &&
			typeof anyZipAsset.browser_download_url === 'string'
		) {
			return {
				version,
				downloadUrl: anyZipAsset.browser_download_url,
				assetName: anyZipAsset.name,
			};
		}

		if (
			typeof payload.zipball_url === 'string' &&
			payload.zipball_url.length > 0
		) {
			return {
				version,
				downloadUrl: payload.zipball_url,
				assetName: COMPENDIUM_ASSET_NAME,
			};
		}

		return {
			version,
			downloadUrl: COMPENDIUM_DIRECT_ZIP_URL,
			assetName: COMPENDIUM_ASSET_NAME,
		};
	} catch {
		return fallback;
	}
}

/**
 * Extracts and validates all file entries from a compendium ZIP archive.
 */
export function extractCompendiumZip(
	zipBuffer: ArrayBuffer,
): ExtractedArchiveEntry[] {
	const archive = unzipSync(new Uint8Array(zipBuffer));
	const entries: ExtractedArchiveEntry[] = [];

	for (const [rawPath, bytes] of Object.entries(archive)) {
		if (isIgnoredArchiveEntry(rawPath)) {
			continue;
		}
		const relativePath = sanitizeArchivePath(rawPath);
		entries.push({ relativePath, bytes });
	}

	return stripCommonWrapperDirectory(entries).sort((a, b) =>
		a.relativePath.localeCompare(b.relativePath),
	);
}

function escapeQuotedValue(value: string, quote: string): string {
	const escapedBackslashes = value.replace(/\\/g, '\\\\');
	if (quote === '"') {
		return escapedBackslashes.replace(/"/g, '\\"');
	}
	return escapedBackslashes.replace(/'/g, "\\'");
}

/**
 * Rewrites `file.inFolder("...")` filters inside Obsidian `.base` files so they resolve
 * relative to `targetFolder` when the compendium is installed into a vault subfolder.
 */
export function rewriteBaseFilterPaths(
	content: string,
	targetFolder: string,
): string {
	const normTarget = normalizeRelativeFolder(targetFolder);
	if (!normTarget) {
		return content;
	}

	return content.replace(
		/file\.inFolder\(\s*(["'])([^"']*)\1\s*\)/g,
		(_match, quote: string, rawFolder: string) => {
			const cleanInner = normalizeRelativeFolder(rawFolder);
			if (
				cleanInner === normTarget ||
				cleanInner.startsWith(`${normTarget}/`)
			) {
				return `file.inFolder(${quote}${escapeQuotedValue(cleanInner, quote)}${quote})`;
			}
			const combined = cleanInner ? `${normTarget}/${cleanInner}` : normTarget;
			return `file.inFolder(${quote}${escapeQuotedValue(combined, quote)}${quote})`;
		},
	);
}

function getParentFolder(filePath: string): string {
	const lastSlash = filePath.lastIndexOf('/');
	return lastSlash > 0 ? filePath.slice(0, lastSlash) : '';
}

function yieldToEventLoop(): Promise<void> {
	if (typeof window !== 'undefined') {
		return new Promise((resolve) => {
			window.setTimeout(resolve, 0);
		});
	}
	return Promise.resolve();
}

/**
 * Downloads the latest Ars Magica compendium release from GitHub and writes its files
 * into the target vault folder according to the selected conflict resolution strategy.
 */
export async function downloadCompendiumNotes(
	options: DownloadCompendiumOptions,
): Promise<CompendiumDownloadResult> {
	const {
		http,
		vault,
		conflictStrategy,
		onProgress,
		onConflict,
		isCancelled = () => false,
	} = options;

	const targetFolder = normalizeRelativeFolder(options.targetFolder);
	const result: CompendiumDownloadResult = {
		version: null,
		targetFolder,
		totalFiles: 0,
		created: 0,
		updated: 0,
		unchanged: 0,
		skipped: 0,
		errors: [],
		cancelled: false,
	};

	onProgress?.({
		phase: 'fetching-release',
		version: null,
		completed: 0,
		total: 0,
	});

	const release = await fetchLatestCompendiumRelease(http);
	result.version = release.version;

	if (isCancelled()) {
		result.cancelled = true;
		return result;
	}

	onProgress?.({
		phase: 'downloading',
		version: release.version,
		completed: 0,
		total: 0,
	});

	const downloadResponse = await http.request({
		url: release.downloadUrl,
	});
	if (downloadResponse.status < 200 || downloadResponse.status >= 300) {
		throw new Error(
			`Failed to download compendium archive (HTTP ${downloadResponse.status}).`,
		);
	}

	if (isCancelled()) {
		result.cancelled = true;
		return result;
	}

	onProgress?.({
		phase: 'extracting',
		version: release.version,
		completed: 0,
		total: 0,
	});

	const entries = extractCompendiumZip(downloadResponse.arrayBuffer);
	result.totalFiles = entries.length;

	if (entries.length === 0) {
		throw new Error('The downloaded compendium archive contains no files.');
	}

	if (targetFolder) {
		await vault.ensureFolder(vault.normalizePath(targetFolder));
	}

	let activeStrategy: ConflictResolutionStrategy = conflictStrategy;

	for (let index = 0; index < entries.length; index++) {
		if (isCancelled()) {
			result.cancelled = true;
			break;
		}

		const entry = entries[index];
		if (!entry) {
			continue;
		}

		const rawDestPath = targetFolder
			? `${targetFolder}/${entry.relativePath}`
			: entry.relativePath;
		const destPath = vault.normalizePath(rawDestPath);

		onProgress?.({
			phase: 'writing',
			version: release.version,
			completed: index,
			total: entries.length,
			currentPath: destPath,
		});

		try {
			const existingKind = await vault.getEntryKind(destPath);
			if (existingKind === 'folder') {
				result.errors.push(
					`Cannot write "${destPath}" because a folder already exists at that path.`,
				);
				continue;
			}

			const exists = existingKind === 'file';
			if (exists && activeStrategy === 'skip') {
				result.skipped += 1;
				if ((index + 1) % 50 === 0) {
					await yieldToEventLoop();
				}
				continue;
			}

			const isText = isTextFile(entry.relativePath);
			let textContent: string | null = null;
			if (isText) {
				const decoded = utf8Decoder.decode(entry.bytes);
				textContent =
					getFileExtension(entry.relativePath) === '.base'
						? rewriteBaseFilterPaths(decoded, targetFolder)
						: decoded;
			}

			if (exists) {
				const isIdentical =
					isText && textContent !== null
						? normalizeLineEndings(await vault.readText(destPath)) ===
							normalizeLineEndings(textContent)
						: bytesEqual(
								new Uint8Array(await vault.readBinary(destPath)),
								entry.bytes,
							);

				if (isIdentical) {
					result.unchanged += 1;
					if ((index + 1) % 50 === 0) {
						await yieldToEventLoop();
					}
					continue;
				}

				if (activeStrategy === 'ask') {
					const decision: ConflictDecision = onConflict
						? await onConflict({ path: destPath })
						: 'skip';

					if (decision === 'cancel') {
						result.cancelled = true;
						break;
					}
					if (decision === 'skip') {
						result.skipped += 1;
						continue;
					}
					if (decision === 'skip-all') {
						activeStrategy = 'skip';
						result.skipped += 1;
						continue;
					}
					if (decision === 'overwrite-all') {
						activeStrategy = 'overwrite';
					}
				}

				if (isText && textContent !== null) {
					await vault.modifyText(destPath, textContent);
				} else {
					await vault.modifyBinary(destPath, toArrayBuffer(entry.bytes));
				}
				result.updated += 1;
			} else {
				const parentFolder = getParentFolder(destPath);
				if (parentFolder) {
					await vault.ensureFolder(parentFolder);
				}
				if (isText && textContent !== null) {
					await vault.createText(destPath, textContent);
				} else {
					await vault.createBinary(destPath, toArrayBuffer(entry.bytes));
				}
				result.created += 1;
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			result.errors.push(`${destPath}: ${message}`);
		}
	}

	onProgress?.({
		phase: 'writing',
		version: release.version,
		completed: result.cancelled
			? result.created +
				result.updated +
				result.unchanged +
				result.skipped +
				result.errors.length
			: entries.length,
		total: entries.length,
	});

	return result;
}
