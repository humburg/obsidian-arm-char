import { describe, expect, it } from 'vitest';
import {
	computePopoverPosition,
	extractPreviewMarkdown,
	resolvePreviewTitle,
	stripYamlFrontmatter,
} from '../../src/vault/note-preview';

describe('stripYamlFrontmatter', () => {
	it('strips standard YAML frontmatter and leading blank lines', () => {
		const doc = [
			'---',
			'name: Blatant Gift',
			'category: Flaw',
			'cost: Major',
			'---',
			'',
			'Your Gift is unusually strong and disturbing.',
		].join('\n');

		const result = stripYamlFrontmatter(doc);
		expect(result.body).toBe('Your Gift is unusually strong and disturbing.');
		expect(doc.slice(result.bodyStartOffset)).toBe(result.body);
	});

	it('handles empty frontmatter blocks and CRLF line endings', () => {
		const doc = '---\r\n---\r\n\r\n# Heading\r\nBody text.';
		const result = stripYamlFrontmatter(doc);
		expect(result.body).toBe('# Heading\r\nBody text.');
		expect(doc.slice(result.bodyStartOffset)).toBe(result.body);
	});

	it('handles leading UTF-8 BOM', () => {
		const doc = '\uFEFF---\nname: Chirurgy\n---\n\nTreat wounds and illness.';
		const result = stripYamlFrontmatter(doc);
		expect(result.body).toBe('Treat wounds and illness.');
		expect(doc.slice(result.bodyStartOffset)).toBe(result.body);
	});

	it('preserves documents without frontmatter including horizontal rules', () => {
		const doc = 'Intro paragraph.\n\n---\n\nSecond section.';
		const result = stripYamlFrontmatter(doc);
		expect(result.body).toBe(doc);
		expect(result.bodyStartOffset).toBe(0);
	});

	it('preserves indentation on the first non-blank body line', () => {
		const doc = '---\nname: Test\n---\n\n    indented code line\n';
		const result = stripYamlFrontmatter(doc);
		expect(result.body).toBe('    indented code line\n');
	});
});

describe('extractPreviewMarkdown', () => {
	const sampleNote = [
		'---',
		'name: Ball of Abysmal Flame',
		'---',
		'',
		'A ball of roaring fire erupts from the caster.',
		'',
		'## Mastery',
		'Fast casting is a common choice. ^mastery-tip',
		'',
		'## Notes',
		'Often used in Wizard War.',
	].join('\n');

	it('returns stripped body for whole-note previews', () => {
		const md = extractPreviewMarkdown(sampleNote);
		expect(md).toBe(
			[
				'A ball of roaring fire erupts from the caster.',
				'',
				'## Mastery',
				'Fast casting is a common choice. ^mastery-tip',
				'',
				'## Notes',
				'Often used in Wizard War.',
			].join('\n'),
		);
	});

	it('slices a heading section when given start and end offsets', () => {
		const startOffset = sampleNote.indexOf('## Mastery');
		const endOffset = sampleNote.indexOf('## Notes');
		const md = extractPreviewMarkdown(sampleNote, { startOffset, endOffset });
		expect(md).toBe(
			'## Mastery\nFast casting is a common choice. ^mastery-tip',
		);
	});

	it('slices to end of file when endOffset is null', () => {
		const startOffset = sampleNote.indexOf('## Notes');
		const md = extractPreviewMarkdown(sampleNote, {
			startOffset,
			endOffset: null,
		});
		expect(md).toBe('## Notes\nOften used in Wizard War.');
	});

	it('slices a single block range cleanly', () => {
		const blockText = 'Fast casting is a common choice. ^mastery-tip';
		const startOffset = sampleNote.indexOf(blockText);
		const endOffset = startOffset + blockText.length;
		const md = extractPreviewMarkdown(sampleNote, { startOffset, endOffset });
		expect(md).toBe(blockText);
	});

	it('clamps out-of-bounds offsets safely', () => {
		const md = extractPreviewMarkdown(sampleNote, {
			startOffset: -50,
			endOffset: 99999,
		});
		expect(md).toContain('A ball of roaring fire erupts from the caster.');
		expect(md).not.toContain('name: Ball of Abysmal Flame');
	});

	it('returns empty string when note has only frontmatter', () => {
		const emptyNote = '---\nname: Empty\n---\n   \n';
		expect(extractPreviewMarkdown(emptyNote)).toBe('');
	});
});

describe('resolvePreviewTitle', () => {
	it('prefers non-empty frontmatter name over file basename', () => {
		expect(resolvePreviewTitle('Blatant-Gift', 'Blatant Gift', null)).toEqual({
			title: 'Blatant Gift',
			subpathLabel: null,
		});
	});

	it('falls back to file basename when frontmatter name is missing or blank', () => {
		expect(resolvePreviewTitle('Covenant of Fengheld', '   ', null)).toEqual({
			title: 'Covenant of Fengheld',
			subpathLabel: null,
		});
		expect(resolvePreviewTitle('2026-Session-01', undefined)).toEqual({
			title: '2026-Session-01',
			subpathLabel: null,
		});
	});

	it('formats heading and block subpath labels with a single leading #', () => {
		expect(resolvePreviewTitle('Chirurgy', 'Chirurgy', 'Specialties')).toEqual({
			title: 'Chirurgy',
			subpathLabel: '#Specialties',
		});
		expect(resolvePreviewTitle('Chirurgy', 'Chirurgy', '^block1')).toEqual({
			title: 'Chirurgy',
			subpathLabel: '#^block1',
		});
		expect(resolvePreviewTitle('Chirurgy', 'Chirurgy', '#Overview')).toEqual({
			title: 'Chirurgy',
			subpathLabel: '#Overview',
		});
	});
});

describe('computePopoverPosition', () => {
	const viewport = { width: 1000, height: 700 };
	const popover = { width: 420, height: 240 };

	it('places popover below the anchor when space permits', () => {
		const anchor = {
			top: 100,
			bottom: 120,
			left: 150,
			right: 260,
			width: 110,
			height: 20,
		};
		expect(computePopoverPosition(anchor, popover, viewport)).toEqual({
			top: 128,
			left: 150,
			placement: 'below',
		});
	});

	it('flips popover above the anchor when near the bottom edge', () => {
		const anchor = {
			top: 620,
			bottom: 640,
			left: 150,
			right: 260,
			width: 110,
			height: 20,
		};
		expect(computePopoverPosition(anchor, popover, viewport)).toEqual({
			top: 372,
			left: 150,
			placement: 'above',
		});
	});

	it('clamps horizontally against the right and left viewport edges', () => {
		const rightAnchor = {
			top: 100,
			bottom: 120,
			left: 850,
			right: 980,
			width: 130,
			height: 20,
		};
		expect(computePopoverPosition(rightAnchor, popover, viewport)).toEqual({
			top: 128,
			left: 568,
			placement: 'below',
		});

		const leftAnchor = {
			top: 100,
			bottom: 120,
			left: -20,
			right: 80,
			width: 100,
			height: 20,
		};
		expect(computePopoverPosition(leftAnchor, popover, viewport)).toEqual({
			top: 128,
			left: 12,
			placement: 'below',
		});
	});

	it('clamps oversized popovers safely within viewport margins', () => {
		const smallViewport = { width: 320, height: 200 };
		const anchor = {
			top: 110,
			bottom: 130,
			left: 200,
			right: 280,
			width: 80,
			height: 20,
		};
		const pos = computePopoverPosition(anchor, popover, smallViewport);
		expect(pos.top).toBe(12);
		expect(pos.left).toBe(12);
	});

	it('places popover to the right or left when preferSide is enabled and falls back when narrow', () => {
		const wideViewport = { width: 1400, height: 800 };
		const centeredRow = {
			top: 200,
			bottom: 244,
			left: 380,
			right: 920,
			width: 540,
			height: 44,
		};
		expect(
			computePopoverPosition(centeredRow, popover, wideViewport, {
				preferSide: true,
				gap: 10,
			}),
		).toEqual({
			top: 200,
			left: 930,
			placement: 'right',
		});

		const rightRow = {
			top: 200,
			bottom: 244,
			left: 600,
			right: 1150,
			width: 550,
			height: 44,
		};
		expect(
			computePopoverPosition(rightRow, popover, wideViewport, {
				preferSide: true,
				gap: 10,
			}),
		).toEqual({
			top: 200,
			left: 170,
			placement: 'left',
		});

		const narrowViewport = { width: 700, height: 800 };
		const fullRow = {
			top: 200,
			bottom: 244,
			left: 40,
			right: 660,
			width: 620,
			height: 44,
		};
		expect(
			computePopoverPosition(fullRow, popover, narrowViewport, {
				preferSide: true,
				gap: 10,
			}).placement,
		).toBe('below');
	});
});
