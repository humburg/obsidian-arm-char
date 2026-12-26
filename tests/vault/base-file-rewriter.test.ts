import { describe, expect, it } from 'vitest';
import {
	normalizeRelativeFolder,
	rewriteBaseFilterPaths,
	rewriteMarkdownBaseBlocks,
} from '../../src/vault/base-file-rewriter';
import { testYamlCodec } from '../helpers/yaml-codec';

describe('normalizeRelativeFolder', () => {
	it('trims whitespace, converts backslashes, and strips leading/trailing slashes', () => {
		expect(normalizeRelativeFolder('  /Ars Magica Compendium/  ')).toBe(
			'Ars Magica Compendium',
		);
		expect(normalizeRelativeFolder('Reference\\Ars Magica\\')).toBe(
			'Reference/Ars Magica',
		);
		expect(normalizeRelativeFolder('/')).toBe('');
		expect(normalizeRelativeFolder('   ')).toBe('');
	});
});

describe('rewriteBaseFilterPaths', () => {
	const sampleBase = [
		'filters:',
		'  and:',
		'    - file.inFolder("abilities")',
		"    - file.inFolder('equipment/armor')",
	].join('\n');

	it('prefixes nested target folders and remains idempotent', () => {
		const rewritten = rewriteBaseFilterPaths(
			sampleBase,
			'Campaign/Ars Magica Compendium',
		);
		expect(rewritten).toContain(
			'file.inFolder("Campaign/Ars Magica Compendium/abilities")',
		);
		expect(rewritten).toContain(
			"file.inFolder('Campaign/Ars Magica Compendium/equipment/armor')",
		);
		expect(
			rewriteBaseFilterPaths(rewritten, 'Campaign/Ars Magica Compendium'),
		).toBe(rewritten);
	});

	it('produces valid YAML when targetFolder contains YAML-special characters', () => {
		const targets = [
			'Campaign #1/Compendium',
			'Notes: Ars Magica',
			"Peter's #1 Saga",
			'My "Best" Saga',
		];

		for (const target of targets) {
			const rewritten = rewriteBaseFilterPaths(sampleBase, target);
			const parsed = testYamlCodec.parse(rewritten) as {
				filters: { and: string[] };
			};
			expect(parsed.filters.and).toHaveLength(2);
			expect(parsed.filters.and[0]).toContain('/abilities"');
			expect(parsed.filters.and[1]).toContain("/equipment/armor'");
			expect(rewriteBaseFilterPaths(rewritten, target)).toBe(rewritten);
		}
	});

	it('preserves and properly escapes already single- or double-quoted YAML filter lines', () => {
		const quotedBase = [
			'filters:',
			'  and:',
			'    - \'file.inFolder("abilities")\'',
			'    - "file.inFolder(\'spells\')"',
		].join('\n');

		const rewritten = rewriteBaseFilterPaths(quotedBase, "Peter's Saga");
		const parsed = testYamlCodec.parse(rewritten) as {
			filters: { and: string[] };
		};
		expect(parsed.filters.and).toEqual([
			'file.inFolder("Peter\'s Saga/abilities")',
			"file.inFolder('Peter\\'s Saga/spells')",
		]);
		expect(rewriteBaseFilterPaths(rewritten, "Peter's Saga")).toBe(rewritten);
	});

	it('preserves CRLF line endings', () => {
		const crlfBase =
			'filters:\r\n  and:\r\n    - file.inFolder("spells")\r\n';
		const rewritten = rewriteBaseFilterPaths(crlfBase, 'Compendium');
		expect(rewritten).toBe(
			'filters:\r\n  and:\r\n    - file.inFolder("Compendium/spells")\r\n',
		);
	});
});

describe('rewriteMarkdownBaseBlocks', () => {
	const guidelineNote = [
		'---',
		'name: "Creo Ignem Guidelines"',
		'category: "Guideline"',
		'---',
		'',
		'# Creo Ignem Guidelines',
		'',
		'Prose mentioning file.inFolder("spells") should not change.',
		'',
		'```yaml',
		'filters:',
		'  and:',
		'    - file.inFolder("spells")',
		'```',
		'',
		'## Known Spells',
		'',
		'```base',
		'filters:',
		'  and:',
		'    - file.inFolder("spells")',
		'    - \'technique == "Creo"\'',
		'    - \'form == "Ignem"\'',
		'formulas:',
		"  name: 'file.asLink(note.name)'",
		'```',
		'',
	].join('\n');

	it('rewrites only embedded ```base blocks and leaves prose and other code fences untouched', () => {
		const rewritten = rewriteMarkdownBaseBlocks(
			guidelineNote,
			'Ars Magica Compendium',
		);

		expect(rewritten).toContain(
			'Prose mentioning file.inFolder("spells") should not change.',
		);
		expect(rewritten).toContain(
			'```yaml\nfilters:\n  and:\n    - file.inFolder("spells")\n```',
		);
		expect(rewritten).toContain(
			'```base\nfilters:\n  and:\n    - file.inFolder("Ars Magica Compendium/spells")',
		);
		expect(
			rewriteMarkdownBaseBlocks(rewritten, 'Ars Magica Compendium'),
		).toBe(rewritten);
	});

	it('supports tilde fences, blockquoted base blocks, and ignores nested examples inside outer fences', () => {
		const doc = [
			'````markdown',
			'```base',
			'filters:',
			'  and:',
			'    - file.inFolder("spells")',
			'```',
			'````',
			'',
			'> ~~~base',
			'> filters:',
			'>   and:',
			'>     - file.inFolder("spells")',
			'> ~~~',
		].join('\n');

		const rewritten = rewriteMarkdownBaseBlocks(doc, 'Ref');
		expect(rewritten).toContain(
			'````markdown\n```base\nfilters:\n  and:\n    - file.inFolder("spells")\n```\n````',
		);
		expect(rewritten).toContain(
			'> ~~~base\n> filters:\n>   and:\n>     - file.inFolder("Ref/spells")\n> ~~~',
		);
	});

	it('returns content byte-for-byte unchanged when extracting to vault root', () => {
		expect(rewriteMarkdownBaseBlocks(guidelineNote, '')).toBe(guidelineNote);
		expect(rewriteMarkdownBaseBlocks(guidelineNote, '/')).toBe(guidelineNote);
	});
});
