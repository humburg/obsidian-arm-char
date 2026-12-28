import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/settings/types';
import { parseReferenceFrontmatter } from '../../src/vault/frontmatter-parsers';
import {
	buildDesignedSpellFrontmatter,
	formatDesignedSpellMarkdown,
	resolveDefaultSpellsFolder,
	sanitizeSpellFilename,
} from '../../src/vault/spell-note-format';
import { testYamlCodec } from '../helpers/yaml-codec';

describe('Designed spell note formatting and round-trip parsing', () => {
	it('resolves default spells folder from settings overrides and root folder', () => {
		expect(resolveDefaultSpellsFolder(DEFAULT_SETTINGS)).toBe('spells');

		expect(
			resolveDefaultSpellsFolder({
				...DEFAULT_SETTINGS,
				referenceRootFolder: 'Ars Magica Compendium/',
			}),
		).toBe('Ars Magica Compendium/spells');

		expect(
			resolveDefaultSpellsFolder({
				...DEFAULT_SETTINGS,
				referenceRootFolder: 'Ars Magica Compendium',
				folderOverrides: {
					...DEFAULT_SETTINGS.folderOverrides,
					spells: '/Homebrew/Spells/',
				},
			}),
		).toBe('Homebrew/Spells');

		expect(
			resolveDefaultSpellsFolder({
				...DEFAULT_SETTINGS,
				referenceRootFolder: 'Ars Magica Compendium',
				designedSpellsFolder: '/Campaign/Custom Spells/',
				folderOverrides: {
					...DEFAULT_SETTINGS.folderOverrides,
					spells: '/Homebrew/Spells/',
				},
			}),
		).toBe('Campaign/Custom Spells');
	});

	it('sanitizes spell titles to compendium-style hyphenated filenames', () => {
		expect(sanitizeSpellFilename("Lance of Winter's Wrath")).toBe(
			'Lance-of-Winters-Wrath',
		);
		expect(sanitizeSpellFilename('  Ward: Fire / Ice  ')).toBe('Ward-Fire-Ice');
	});

	it('formats an obsidian-ars-magica spell note that round-trips through parseReferenceFrontmatter', () => {
		const input = {
			name: "Lance of Winter's Wrath",
			technique: 'Creo' as const,
			form: 'Ignem' as const,
			level: 30,
			techniqueRequisites: ['Rego' as const],
			formRequisites: ['Aquam' as const],
			range: 'Voice',
			duration: 'Sun',
			target: 'Individual',
			ritual: false,
			baseLevel: 10,
			isGeneralGuideline: false,
			rangeMagnitude: 2,
			durationMagnitude: 2,
			targetMagnitude: 0,
			additionalMagnitudes: 0,
			totalMagnitudes: 4,
			guidelineNoteBasename: 'Creo-Ignem-Guidelines',
			description: 'Hurls a spear of freezing blue fire.',
		};

		const markdown = formatDesignedSpellMarkdown(input, testYamlCodec);
		expect(markdown).toContain('# Lance of Winter\'s Wrath');
		expect(markdown).toContain('> [!metadata] **CrIg(Re, Aq) 30**');
		expect(markdown).toContain('> - **Req:** Rego, Aquam');
		expect(markdown).toContain('Hurls a spear of freezing blue fire.');
		expect(markdown).toContain('(Base 10, +2 Voice, +2 Sun)');

		const fmMatch = /^---\n([\s\S]*?)\n---\n/.exec(markdown);
		expect(fmMatch?.[1]).toBeTruthy();
		const parsedYaml = testYamlCodec.parse(fmMatch![1]!) as Record<
			string,
			unknown
		>;
		const parsedRef = parseReferenceFrontmatter(
			{
				path: 'spells/Lance-of-Winters-Wrath.md',
				basename: 'Lance-of-Winters-Wrath',
			},
			parsedYaml,
		);

		expect(parsedRef?.category).toBe('spell');
		if (parsedRef?.category === 'spell') {
			expect(parsedRef.name).toBe("Lance of Winter's Wrath");
			expect(parsedRef.technique).toBe('Creo');
			expect(parsedRef.form).toBe('Ignem');
			expect(parsedRef.arts).toBe('CrIg');
			expect(parsedRef.level).toBe(30);
			expect(parsedRef.isGeneral).toBe(false);
			expect(parsedRef.ritual).toBe(false);
			expect(parsedRef.techniqueRequisites).toEqual(['Rego']);
			expect(parsedRef.formRequisites).toEqual(['Aquam']);
			expect(parsedRef.range).toBe('Voice');
			expect(parsedRef.duration).toBe('Sun');
			expect(parsedRef.target).toBe('Individual');
			expect(parsedRef.baseLevel).toBe(10);
			expect(parsedRef.totalMagnitudes).toBe(4);
			expect(parsedRef.guideline).toBe('[[Creo-Ignem-Guidelines#Level 10]]');
		}

		// Ritual > 50 frontmatter includes ritual tag and Ritual badge
		const ritualFm = buildDesignedSpellFrontmatter({
			...input,
			level: 55,
			ritual: true,
			isGeneralGuideline: true,
		});
		expect(ritualFm['ritual']).toBe(true);
		expect(ritualFm['tags']).toContain('ritual');
		expect(ritualFm['guideline']).toBe('[[Creo-Ignem-Guidelines#Level General]]');
	});
});
