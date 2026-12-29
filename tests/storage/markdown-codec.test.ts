import { describe, expect, it } from 'vitest';
import {
	createHybridMarkdown,
	extractNoteBody,
	parseHybridMarkdown,
	serializeHybridMarkdown,
	updateHybridMarkdownBody,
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
		expect(extractNoteBody(parsed)).toBe('## Notes');
	});

	it('extracts and updates note body text without modifying frontmatter, bodyBefore, or arm-data', () => {
		const updated = updateHybridMarkdownBody(
			SAMPLE_DOC,
			'## Session log\n\nMet [[Gaius]] at the covenant.',
		);

		const reparsed = parseHybridMarkdown(updated, testYamlCodec);
		expect(reparsed.ok).toBe(true);
		if (!reparsed.ok) return;

		expect(reparsed.frontmatter['name']).toBe('Marius of Tremere');
		expect(reparsed.frontmatter['custom_user_prop']).toBe('keep-me');
		expect(reparsed.data['identity']).toEqual({ sigil: 'Loud bangs' });
		expect(reparsed.bodyBefore).toContain(
			'Introductory text before the data block.',
		);
		expect(extractNoteBody(reparsed)).toBe(
			'## Session log\n\nMet [[Gaius]] at the covenant.',
		);
		expect(reparsed.bodyAfter).toBe(
			'\n\n## Session log\n\nMet [[Gaius]] at the covenant.\n',
		);
	});

	it('round-trips empty body, trailing newlines, and leading blank lines exactly', () => {
		const base = createHybridMarkdown(
			{ arm_sheet: 'character', name: 'Aurelia' },
			{ age: 25 },
			'## Biography & notes\n',
			testYamlCodec,
		);

		const cases = [
			'',
			'Single line',
			'Line with trailing newline\n',
			'\nLeading blank line\n\nSecond paragraph',
			'   ',
			'\n',
		];

		for (const nextBody of cases) {
			const updated = updateHybridMarkdownBody(base, nextBody);
			const parsed = parseHybridMarkdown(updated, testYamlCodec);
			expect(parsed.ok).toBe(true);
			if (!parsed.ok) return;
			expect(extractNoteBody(parsed)).toBe(nextBody);
		}
	});

	it('preserves CRLF endings and UTF-8 BOM when updating note body text', () => {
		const crlfDoc =
			'\uFEFF---\r\narm_sheet: character\r\nname: Test\r\n---\r\n\r\n```arm-data\r\nage: 25\r\n```\r\n\r\nOld notes\r\n';
		const updated = updateHybridMarkdownBody(
			crlfDoc,
			'## Notes\nLine 1\nLine 2',
		);

		expect(updated.startsWith('\uFEFF')).toBe(true);
		expect(updated).toContain('\r\n');
		expect(updated.replace(/\r\n/g, '')).not.toContain('\n');

		const reparsed = parseHybridMarkdown(updated, testYamlCodec);
		expect(reparsed.ok).toBe(true);
		if (!reparsed.ok) return;
		expect(extractNoteBody(reparsed)).toBe('## Notes\nLine 1\nLine 2');
	});

	it('updates note body cleanly when no arm-data block is present', () => {
		const noBlock =
			'---\narm_sheet: character\nname: Minimal\n---\n\nExisting prose.\n';
		const initial = parseHybridMarkdown(noBlock, testYamlCodec);
		expect(initial.ok).toBe(true);
		if (!initial.ok) return;
		expect(extractNoteBody(initial)).toBe('Existing prose.');

		const updated = updateHybridMarkdownBody(noBlock, 'Updated prose.');
		const reparsed = parseHybridMarkdown(updated, testYamlCodec);
		expect(reparsed.ok).toBe(true);
		if (!reparsed.ok) return;
		expect(reparsed.frontmatter['name']).toBe('Minimal');
		expect(reparsed.hasDataBlock).toBe(false);
		expect(extractNoteBody(reparsed)).toBe('Updated prose.');

		const cleared = updateHybridMarkdownBody(updated, '');
		const reparsedCleared = parseHybridMarkdown(cleared, testYamlCodec);
		expect(reparsedCleared.ok).toBe(true);
		if (!reparsedCleared.ok) return;
		expect(extractNoteBody(reparsedCleared)).toBe('');
	});

	it('interleaves note body updates and structured data updates without losing either', () => {
		const withBody = updateHybridMarkdownBody(
			SAMPLE_DOC,
			'## Campaign notes\n\nFound a regio.',
		);
		const withStats = serializeHybridMarkdown(
			withBody,
			{
				frontmatterPatch: { name: 'Marius the Wise' },
				data: { identity: { sigil: 'Crackling thunder' } },
			},
			testYamlCodec,
		);
		const withMoreBody = updateHybridMarkdownBody(
			withStats,
			'## Campaign notes\n\nFound a regio.\n- Level 4 Magic aura',
		);

		const reparsed = parseHybridMarkdown(withMoreBody, testYamlCodec);
		expect(reparsed.ok).toBe(true);
		if (!reparsed.ok) return;
		expect(reparsed.frontmatter['name']).toBe('Marius the Wise');
		expect(reparsed.data).toEqual({
			identity: { sigil: 'Crackling thunder' },
		});
		expect(extractNoteBody(reparsed)).toBe(
			'## Campaign notes\n\nFound a regio.\n- Level 4 Magic aura',
		);
	});
});
