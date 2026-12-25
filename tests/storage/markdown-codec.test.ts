import { describe, expect, it } from 'vitest';
import {
	createHybridMarkdown,
	parseHybridMarkdown,
	serializeHybridMarkdown,
} from '../../src/storage/markdown-codec';
import { testYamlCodec } from '../helpers/yaml-codec';

const SAMPLE_DOC = [
	'---',
	'arm_sheet: character',
	'name: Marius of Tremere',
	'custom_user_prop: keep-me',
	'tags:',
	'  - character',
	'  - tremere',
	'---',
	'',
	'Introductory text before the data block.',
	'',
	'```markdown',
	'Example fence that mentions:',
	'```arm-data',
	'ignored: true',
	'```',
	'',
	'```arm-data',
	'identity:',
	'  sigil: Loud bangs',
	'abilities:',
	'  - ref: "[[Chirurgy]]"',
	'    xp: 15',
	'```',
	'',
	'## Biography',
	'',
	'Freeform prose with [[Wikilinks]] and *formatting* must stay untouched.',
	'',
].join('\n');

describe('Hybrid Markdown codec', () => {
	it('parses frontmatter, arm-data, and preserves surrounding prose boundaries', () => {
		const parsed = parseHybridMarkdown(SAMPLE_DOC, testYamlCodec);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;

		expect(parsed.frontmatter['arm_sheet']).toBe('character');
		expect(parsed.frontmatter['custom_user_prop']).toBe('keep-me');
		expect(parsed.hasDataBlock).toBe(true);
		expect(parsed.data['identity']).toEqual({ sigil: 'Loud bangs' });
		expect(parsed.bodyBefore).toContain('Introductory text before the data block.');
		expect(parsed.bodyAfter).toContain(
			'Freeform prose with [[Wikilinks]] and *formatting* must stay untouched.',
		);
	});

	it('surgically updates frontmatter and arm-data without clobbering user keys or prose', () => {
		const updated = serializeHybridMarkdown(
			SAMPLE_DOC,
			{
				frontmatterPatch: {
					name: 'Marius the Elder',
					warping_score: 2,
				},
				data: {
					identity: { sigil: 'Thunderous flame' },
				},
			},
			testYamlCodec,
		);

		const reparsed = parseHybridMarkdown(updated, testYamlCodec);
		expect(reparsed.ok).toBe(true);
		if (!reparsed.ok) return;

		expect(reparsed.frontmatter['name']).toBe('Marius the Elder');
		expect(reparsed.frontmatter['warping_score']).toBe(2);
		expect(reparsed.frontmatter['custom_user_prop']).toBe('keep-me');
		expect(reparsed.frontmatter['tags']).toEqual(['character', 'tremere']);
		expect(reparsed.data).toEqual({
			identity: { sigil: 'Thunderous flame' },
		});
		expect(reparsed.bodyBefore).toContain('Introductory text before the data block.');
		expect(reparsed.bodyAfter).toBe(
			'\n\n## Biography\n\nFreeform prose with [[Wikilinks]] and *formatting* must stay untouched.\n',
		);
	});

	it('preserves CRLF line endings and UTF-8 BOM', () => {
		const crlfDoc =
			'\uFEFF---\r\narm_sheet: character\r\nname: Test\r\n---\r\n\r\n```arm-data\r\nage: 25\r\n```\r\n\r\nNotes\r\n';
		const updated = serializeHybridMarkdown(
			crlfDoc,
			{
				frontmatterPatch: { name: 'Updated' },
				data: { age: 30 },
			},
			testYamlCodec,
		);

		expect(updated.startsWith('\uFEFF')).toBe(true);
		expect(updated).toContain('\r\n');
		expect(updated.replace(/\r\n/g, '')).not.toContain('\n');
	});

	it('inserts an arm-data block when missing while keeping existing body prose', () => {
		const noBlock = '---\narm_sheet: character\nname: New\n---\n\nExisting notes.\n';
		const updated = serializeHybridMarkdown(
			noBlock,
			{
				frontmatterPatch: { age: 28 },
				data: { identity: { gender: 'Female' } },
			},
			testYamlCodec,
		);

		const reparsed = parseHybridMarkdown(updated, testYamlCodec);
		expect(reparsed.ok).toBe(true);
		if (!reparsed.ok) return;
		expect(reparsed.hasDataBlock).toBe(true);
		expect(reparsed.data).toEqual({ identity: { gender: 'Female' } });
		expect(reparsed.bodyAfter).toContain('Existing notes.');
	});

	it('returns non-destructive errors for malformed YAML in arm-data or frontmatter', () => {
		const badData =
			'---\narm_sheet: character\n---\n\n```arm-data\nabilities: [unclosed\n```\n';
		const dataResult = parseHybridMarkdown(badData, testYamlCodec);
		expect(dataResult.ok).toBe(false);
		if (!dataResult.ok) {
			expect(dataResult.section).toBe('arm-data');
		}

		const badFm = '---\nname: [broken\n---\n';
		const fmResult = parseHybridMarkdown(badFm, testYamlCodec);
		expect(fmResult.ok).toBe(false);
		if (!fmResult.ok) {
			expect(fmResult.section).toBe('frontmatter');
		}
	});

	it('creates fresh hybrid Markdown documents that round-trip cleanly', () => {
		const created = createHybridMarkdown(
			{ arm_sheet: 'character', name: 'Aurelia' },
			{ status: { warping_xp: 5 } },
			'## Notes\n',
			testYamlCodec,
		);
		const parsed = parseHybridMarkdown(created, testYamlCodec);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.frontmatter['name']).toBe('Aurelia');
		expect(parsed.data['status']).toEqual({ warping_xp: 5 });
		expect(parsed.bodyAfter).toContain('## Notes');
	});
});
