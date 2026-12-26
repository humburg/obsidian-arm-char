import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
	COMPENDIUM_ASSET_NAME,
	COMPENDIUM_DIRECT_ZIP_URL,
	COMPENDIUM_LATEST_RELEASE_API_URL,
	downloadCompendiumNotes,
	extractCompendiumZip,
	fetchLatestCompendiumRelease,
	rewriteBaseFilterPaths,
	type CompendiumHttpClient,
	type CompendiumHttpResponse,
	type CompendiumVaultAdapter,
	type ConflictDecision,
} from '../../src/vault/compendium-downloader';

function makeZipBuffer(files: Record<string, string | Uint8Array>): ArrayBuffer {
	const input: Record<string, Uint8Array> = {};
	for (const [path, value] of Object.entries(files)) {
		input[path] = typeof value === 'string' ? strToU8(value) : value;
	}
	const zipped = zipSync(input);
	const copy = new Uint8Array(zipped.byteLength);
	copy.set(zipped);
	return copy.buffer;
}

function createMemoryVault(
	initialFiles: Record<string, string> = {},
	options: { caseInsensitive?: boolean } = {},
) {
	const files = new Map<string, string | Uint8Array>();
	const folders = new Set<string>();
	const writes: string[] = [];

	const normalize = (path: string) =>
		path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').replace(/\/+/g, '/');

	const findFileKey = (path: string): string | null => {
		const norm = normalize(path);
		if (files.has(norm)) {
			return norm;
		}
		if (options.caseInsensitive) {
			const lower = norm.toLowerCase();
			for (const existing of files.keys()) {
				if (existing.toLowerCase() === lower) {
					return existing;
				}
			}
		}
		return null;
	};

	const hasFolder = (path: string): boolean => {
		const norm = normalize(path);
		if (folders.has(norm)) {
			return true;
		}
		if (options.caseInsensitive) {
			const lower = norm.toLowerCase();
			for (const existing of folders) {
				if (existing.toLowerCase() === lower) {
					return true;
				}
			}
		}
		return false;
	};

	const recordAncestors = (filePath: string) => {
		const parts = filePath.split('/');
		parts.pop();
		let current = '';
		for (const part of parts) {
			current = current ? `${current}/${part}` : part;
			folders.add(current);
		}
	};

	for (const [path, content] of Object.entries(initialFiles)) {
		const norm = normalize(path);
		recordAncestors(norm);
		files.set(norm, content);
	}

	const adapter: CompendiumVaultAdapter = {
		normalizePath: normalize,
		getEntryKind(path) {
			if (hasFolder(path)) {
				return Promise.resolve('folder');
			}
			if (findFileKey(path) !== null) {
				return Promise.resolve('file');
			}
			return Promise.resolve(null);
		},
		readText(path) {
			const key = findFileKey(path);
			const value = key ? files.get(key) : undefined;
			if (typeof value !== 'string') {
				return Promise.reject(new Error(`Missing text file: ${path}`));
			}
			return Promise.resolve(value);
		},
		readBinary(path) {
			const key = findFileKey(path);
			const value = key ? files.get(key) : undefined;
			if (!(value instanceof Uint8Array)) {
				return Promise.reject(new Error(`Missing binary file: ${path}`));
			}
			const copy = new Uint8Array(value.byteLength);
			copy.set(value);
			return Promise.resolve(copy.buffer);
		},
		createText(path, content) {
			const norm = normalize(path);
			if (findFileKey(norm) !== null) {
				return Promise.reject(new Error('File already exists.'));
			}
			files.set(norm, content);
			writes.push(`create:${norm}`);
			return Promise.resolve();
		},
		createBinary(path, content) {
			const norm = normalize(path);
			if (findFileKey(norm) !== null) {
				return Promise.reject(new Error('File already exists.'));
			}
			files.set(norm, new Uint8Array(content));
			writes.push(`createBinary:${norm}`);
			return Promise.resolve();
		},
		modifyText(path, content) {
			const key = findFileKey(path) ?? normalize(path);
			files.set(key, content);
			writes.push(`modify:${key}`);
			return Promise.resolve();
		},
		modifyBinary(path, content) {
			const key = findFileKey(path) ?? normalize(path);
			files.set(key, new Uint8Array(content));
			writes.push(`modifyBinary:${key}`);
			return Promise.resolve();
		},
		ensureFolder(folderPath) {
			const norm = normalize(folderPath);
			if (!norm) {
				return Promise.resolve();
			}
			const parts = norm.split('/');
			let current = '';
			for (const part of parts) {
				current = current ? `${current}/${part}` : part;
				if (!hasFolder(current)) {
					folders.add(current);
				}
			}
			return Promise.resolve();
		},
	};

	return { adapter, files, folders, writes };
}

function createMockHttp(
	routes: Record<string, Partial<CompendiumHttpResponse> | Error>,
): CompendiumHttpClient {
	return {
		request({ url }) {
			const entry = routes[url];
			if (!entry) {
				return Promise.resolve({
					status: 404,
					json: null,
					arrayBuffer: new ArrayBuffer(0),
				});
			}
			if (entry instanceof Error) {
				return Promise.reject(entry);
			}
			return Promise.resolve({
				status: entry.status ?? 200,
				json: entry.json ?? null,
				arrayBuffer: entry.arrayBuffer ?? new ArrayBuffer(0),
			});
		},
	};
}

describe('fetchLatestCompendiumRelease', () => {
	it('prefers obsidian-ars-magica-notes.zip from latest GitHub release', async () => {
		const http = createMockHttp({
			[COMPENDIUM_LATEST_RELEASE_API_URL]: {
				status: 200,
				json: {
					tag_name: 'v1.1.0',
					assets: [
						{
							name: 'obsidian-ars-magica-notes-v1.1.0.zip',
							browser_download_url: 'https://example.test/versioned.zip',
						},
						{
							name: COMPENDIUM_ASSET_NAME,
							browser_download_url: 'https://example.test/notes.zip',
						},
					],
				},
			},
		});

		const release = await fetchLatestCompendiumRelease(http);
		expect(release).toEqual({
			version: 'v1.1.0',
			downloadUrl: 'https://example.test/notes.zip',
			assetName: COMPENDIUM_ASSET_NAME,
		});
	});

	it('falls back to first .zip asset or zipball_url when canonical asset is absent', async () => {
		const httpZipAsset = createMockHttp({
			[COMPENDIUM_LATEST_RELEASE_API_URL]: {
				status: 200,
				json: {
					tag_name: 'v1.2.0',
					assets: [
						{
							name: 'custom-compendium.zip',
							browser_download_url: 'https://example.test/custom.zip',
						},
					],
				},
			},
		});

		expect(await fetchLatestCompendiumRelease(httpZipAsset)).toEqual({
			version: 'v1.2.0',
			downloadUrl: 'https://example.test/custom.zip',
			assetName: 'custom-compendium.zip',
		});

		const httpZipball = createMockHttp({
			[COMPENDIUM_LATEST_RELEASE_API_URL]: {
				status: 200,
				json: {
					tag_name: 'v1.3.0',
					assets: [],
					zipball_url: 'https://example.test/zipball',
				},
			},
		});

		expect(await fetchLatestCompendiumRelease(httpZipball)).toEqual({
			version: 'v1.3.0',
			downloadUrl: 'https://example.test/zipball',
			assetName: COMPENDIUM_ASSET_NAME,
		});
	});

	it('falls back to direct latest asset URL when GitHub API is rate-limited or throws', async () => {
		const rateLimited = createMockHttp({
			[COMPENDIUM_LATEST_RELEASE_API_URL]: {
				status: 403,
				json: { message: 'API rate limit exceeded' },
			},
		});

		expect(await fetchLatestCompendiumRelease(rateLimited)).toEqual({
			version: null,
			downloadUrl: COMPENDIUM_DIRECT_ZIP_URL,
			assetName: COMPENDIUM_ASSET_NAME,
		});

		const errored = createMockHttp({
			[COMPENDIUM_LATEST_RELEASE_API_URL]: new Error('Network unavailable'),
		});

		expect(await fetchLatestCompendiumRelease(errored)).toEqual({
			version: null,
			downloadUrl: COMPENDIUM_DIRECT_ZIP_URL,
			assetName: COMPENDIUM_ASSET_NAME,
		});
	});
});

describe('extractCompendiumZip', () => {
	it('extracts UTF-8 filenames and ignores OS junk entries', () => {
		const zip = makeZipBuffer({
			'abilities/Chirurgy.md': '# Chirurgy\n',
			'bestiary/Południca.md': '# Południca\n',
			'__MACOSX/abilities/._Chirurgy.md': 'junk',
			'.DS_Store': 'junk',
			'abilities/Thumbs.db': 'junk',
		});

		const entries = extractCompendiumZip(zip);
		expect(entries.map((entry) => entry.relativePath)).toEqual([
			'abilities/Chirurgy.md',
			'bestiary/Południca.md',
		]);
	});

	it('strips a single top-level wrapper folder from GitHub zipball archives', () => {
		const zip = makeZipBuffer({
			'humburg-obsidian-ars-magica-abc123/abilities/Chirurgy.md': '# Chirurgy\n',
			'humburg-obsidian-ars-magica-abc123/spells/Pilum-of-Fire.md': '# Pilum\n',
		});

		const entries = extractCompendiumZip(zip);
		expect(entries.map((entry) => entry.relativePath)).toEqual([
			'abilities/Chirurgy.md',
			'spells/Pilum-of-Fire.md',
		]);
	});

	it('does not strip a single top-level folder when it is a known compendium root', () => {
		const zip = makeZipBuffer({
			'abilities/Chirurgy.md': '# Chirurgy\n',
			'abilities/Brawl.md': '# Brawl\n',
		});

		const entries = extractCompendiumZip(zip);
		expect(entries.map((entry) => entry.relativePath)).toEqual([
			'abilities/Brawl.md',
			'abilities/Chirurgy.md',
		]);
	});

	it('rejects zip-slip traversal paths', () => {
		const zip = makeZipBuffer({
			'../escape.md': 'bad',
		});

		expect(() => extractCompendiumZip(zip)).toThrow(/Unsafe/);
	});
});

describe('rewriteBaseFilterPaths', () => {
	const sampleBase = [
		'filters:',
		'  and:',
		'    - file.inFolder("abilities")',
		'    - file.inFolder(\'equipment/armor\')',
	].join('\n');

	it('prefixes file.inFolder paths when extracting into a subfolder', () => {
		const rewritten = rewriteBaseFilterPaths(sampleBase, 'Reference notes');
		expect(rewritten).toContain('file.inFolder("Reference notes/abilities")');
		expect(rewritten).toContain(
			"file.inFolder('Reference notes/equipment/armor')",
		);
	});

	it('leaves paths untouched when extracting to vault root and avoids double-prefixing', () => {
		expect(rewriteBaseFilterPaths(sampleBase, '')).toBe(sampleBase);

		const once = rewriteBaseFilterPaths(sampleBase, 'Compendium');
		const twice = rewriteBaseFilterPaths(once, 'Compendium');
		expect(twice).toBe(once);
	});
});

describe('downloadCompendiumNotes', () => {
	const sampleZip = makeZipBuffer({
		'abilities/Chirurgy.md': '# Chirurgy (v1.1)\n',
		'abilities/Brawl.md': '# Brawl (v1.1)\n',
		'abilities.base': 'filters:\n  and:\n    - file.inFolder("abilities")\n',
	});

	const standardRoutes = {
		[COMPENDIUM_LATEST_RELEASE_API_URL]: {
			status: 200,
			json: {
				tag_name: 'v1.1.0',
				assets: [
					{
						name: COMPENDIUM_ASSET_NAME,
						browser_download_url: 'https://example.test/notes.zip',
					},
				],
			},
		},
		'https://example.test/notes.zip': {
			status: 200,
			arrayBuffer: sampleZip,
		},
	};

	it('downloads and writes all files into a fresh folder and rewrites .base filters', async () => {
		const vault = createMemoryVault();
		const result = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Reference notes',
			conflictStrategy: 'skip',
		});

		expect(result).toEqual({
			version: 'v1.1.0',
			targetFolder: 'Reference notes',
			totalFiles: 3,
			created: 3,
			updated: 0,
			unchanged: 0,
			skipped: 0,
			errors: [],
			cancelled: false,
		});
		expect(vault.files.get('Reference notes/abilities/Chirurgy.md')).toBe(
			'# Chirurgy (v1.1)\n',
		);
		expect(vault.files.get('Reference notes/abilities.base')).toContain(
			'file.inFolder("Reference notes/abilities")',
		);
	});

	it('rewrites embedded ```base blocks inside imported guideline markdown notes', async () => {
		const guidelineMd = [
			'---',
			'name: "Creo Ignem Guidelines"',
			'---',
			'',
			'```base',
			'filters:',
			'  and:',
			'    - file.inFolder("spells")',
			'    - \'technique == "Creo"\'',
			'```',
			'',
		].join('\n');

		const zipWithGuideline = makeZipBuffer({
			'guidelines/Creo-Ignem-Guidelines.md': guidelineMd,
			'spells/Pilum-of-Fire.md': '# Pilum of Fire\n',
		});

		const vault = createMemoryVault();
		const result = await downloadCompendiumNotes({
			http: createMockHttp({
				[COMPENDIUM_LATEST_RELEASE_API_URL]: {
					status: 200,
					json: {
						tag_name: 'v1.1.0',
						assets: [
							{
								name: COMPENDIUM_ASSET_NAME,
								browser_download_url: 'https://example.test/guidelines.zip',
							},
						],
					},
				},
				'https://example.test/guidelines.zip': {
					status: 200,
					arrayBuffer: zipWithGuideline,
				},
			}),
			vault: vault.adapter,
			targetFolder: 'Ars Magica Compendium',
			conflictStrategy: 'overwrite',
		});

		expect(result.errors).toEqual([]);
		expect(result.created).toBe(2);
		expect(
			vault.files.get(
				'Ars Magica Compendium/guidelines/Creo-Ignem-Guidelines.md',
			),
		).toContain('file.inFolder("Ars Magica Compendium/spells")');
	});

	it('skips existing files under the skip strategy', async () => {
		const vault = createMemoryVault({
			'Compendium/abilities/Chirurgy.md': '# Custom Chirurgy\n',
		});

		const result = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'skip',
		});

		expect(result.created).toBe(2);
		expect(result.skipped).toBe(1);
		expect(result.updated).toBe(0);
		expect(vault.files.get('Compendium/abilities/Chirurgy.md')).toBe(
			'# Custom Chirurgy\n',
		);
	});

	it('overwrites only differing files under the overwrite strategy and leaves identical files untouched', async () => {
		const vault = createMemoryVault({
			'Compendium/abilities/Chirurgy.md': '# Custom Chirurgy\n',
			'Compendium/abilities/Brawl.md': '# Brawl (v1.1)\r\n',
		});

		const result = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'overwrite',
		});

		expect(result.created).toBe(1);
		expect(result.updated).toBe(1);
		expect(result.unchanged).toBe(1);
		expect(vault.files.get('Compendium/abilities/Chirurgy.md')).toBe(
			'# Chirurgy (v1.1)\n',
		);
		expect(vault.writes).not.toContain('modify:Compendium/abilities/Brawl.md');
	});

	it('prompts only for differing files under the ask strategy and honors skip/overwrite-all decisions', async () => {
		const vault = createMemoryVault({
			'Compendium/abilities/Brawl.md': '# Brawl (v1.1)\n',
			'Compendium/abilities/Chirurgy.md': '# Custom Chirurgy\n',
			'Compendium/abilities.base': 'filters:\n  and:\n    - file.inFolder("old")\n',
		});

		const prompted: string[] = [];
		const decisions: ConflictDecision[] = ['skip', 'overwrite-all'];

		const result = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'ask',
			onConflict: ({ path }) => {
				prompted.push(path);
				return Promise.resolve(decisions.shift() ?? 'skip');
			},
		});

		// Brawl.md is identical so it is counted as unchanged without prompting.
		expect(prompted).toEqual([
			'Compendium/abilities.base',
			'Compendium/abilities/Chirurgy.md',
		]);
		expect(result.unchanged).toBe(1);
		expect(result.skipped).toBe(1);
		expect(result.updated).toBe(1);
		expect(vault.files.get('Compendium/abilities.base')).toBe(
			'filters:\n  and:\n    - file.inFolder("old")\n',
		);
		expect(vault.files.get('Compendium/abilities/Chirurgy.md')).toBe(
			'# Chirurgy (v1.1)\n',
		);
	});

	it('stops cleanly when cancelled via conflict prompt or cancellation callback', async () => {
		const vault = createMemoryVault({
			'Compendium/abilities.base': 'different',
		});

		const result = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'ask',
			onConflict: () => Promise.resolve('cancel'),
		});

		expect(result.cancelled).toBe(true);
		expect(result.created).toBe(0);
		expect(result.updated).toBe(0);
	});

	it('handles case-insensitive collisions on existing files without failing', async () => {
		const vault = createMemoryVault(
			{
				'Compendium/abilities/chirurgy.md': '# Old Chirurgy\n',
			},
			{ caseInsensitive: true },
		);

		const skippedResult = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'skip',
		});

		expect(skippedResult.errors).toEqual([]);
		expect(skippedResult.skipped).toBe(1);
		expect(skippedResult.created).toBe(2);
		expect(vault.files.get('Compendium/abilities/chirurgy.md')).toBe(
			'# Old Chirurgy\n',
		);

		const overwrittenResult = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'overwrite',
		});

		expect(overwrittenResult.errors).toEqual([]);
		expect(overwrittenResult.updated).toBe(1);
		expect(overwrittenResult.unchanged).toBe(2);
		expect(vault.files.get('Compendium/abilities/chirurgy.md')).toBe(
			'# Chirurgy (v1.1)\n',
		);
	});

	it('records an error when a folder already occupies a target file path', async () => {
		const vault = createMemoryVault();
		vault.folders.add('Compendium/abilities/Brawl.md');

		const result = await downloadCompendiumNotes({
			http: createMockHttp(standardRoutes),
			vault: vault.adapter,
			targetFolder: 'Compendium',
			conflictStrategy: 'overwrite',
		});

		expect(result.errors).toHaveLength(1);
		expect(result.errors[0]).toContain('Compendium/abilities/Brawl.md');
		expect(result.created).toBe(2);
	});

	it('throws a clear error when archive download returns non-2xx HTTP status', async () => {
		const vault = createMemoryVault();
		const http = createMockHttp({
			[COMPENDIUM_LATEST_RELEASE_API_URL]: { status: 403 },
			[COMPENDIUM_DIRECT_ZIP_URL]: { status: 500 },
		});

		await expect(
			downloadCompendiumNotes({
				http,
				vault: vault.adapter,
				targetFolder: 'Compendium',
				conflictStrategy: 'skip',
			}),
		).rejects.toThrow(/HTTP 500/);
	});
});
