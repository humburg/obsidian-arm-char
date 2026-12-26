import { describe, expect, it } from 'vitest';
import { SchemaMigrationRegistry } from '../../src/storage/migrations';
import { replaceWikilinksInArmData } from '../../src/storage/arm-data-links';

describe('SchemaMigrationRegistry', () => {
	it('returns original data without running migrations when already up to date', () => {
		const registry = new SchemaMigrationRegistry();
		const input = { name: 'Aurelia' };
		const result = registry.migrate('character', 1, 1, input);

		expect(result.migrated).toBe(false);
		expect(result.fromVersion).toBe(1);
		expect(result.toVersion).toBe(1);
		expect(result.data).toBe(input);
	});

	it('applies sequential migrations from version 1 to 3', () => {
		const registry = new SchemaMigrationRegistry();
		registry.register('character', 1, (data) => ({
			...data,
			step1: true,
		}));
		registry.register('character', 2, (data) => ({
			...data,
			step2: true,
		}));

		const result = registry.migrate('character', 1, 3, { initial: 1 });
		expect(result.migrated).toBe(true);
		expect(result.fromVersion).toBe(1);
		expect(result.toVersion).toBe(3);
		expect(result.data).toEqual({ initial: 1, step1: true, step2: true });
	});
});

describe('replaceWikilinksInArmData', () => {
	it('rewrites matching wikilinks inside arm-data while leaving frontmatter and prose untouched', () => {
		const doc = [
			'---',
			'covenant: "[[Old-Spell]]"',
			'---',
			'',
			'```arm-data',
			'spells:',
			'  - ref: "[[Old-Spell]]"',
			'  - ref: "[[Old-Spell|Flame Bolt]]"',
			'  - ref: "[[spells/Old-Spell#Level 25]]"',
			'  - ref: "[[Unrelated-Spell]]"',
			'```',
			'',
			'Prose reference to [[Old-Spell]] stays untouched.',
		].join('\n');

		const res = replaceWikilinksInArmData(
			doc,
			'spells/Old-Spell.md',
			'spells/New-Spell.md',
		);

		expect(res.changed).toBe(true);
		expect(res.updated).toContain('covenant: "[[Old-Spell]]"');
		expect(res.updated).toContain('ref: "[[New-Spell]]"');
		expect(res.updated).toContain('ref: "[[New-Spell|Flame Bolt]]"');
		expect(res.updated).toContain('ref: "[[spells/New-Spell#Level 25]]"');
		expect(res.updated).toContain('ref: "[[Unrelated-Spell]]"');
		expect(res.updated).toContain(
			'Prose reference to [[Old-Spell]] stays untouched.',
		);
	});

	it('reports changed=false when no links match', () => {
		const doc = '```arm-data\nspells:\n  - ref: "[[Other-Spell]]"\n```\n';
		const res = replaceWikilinksInArmData(
			doc,
			'spells/Old-Spell.md',
			'spells/New-Spell.md',
		);
		expect(res.changed).toBe(false);
		expect(res.updated).toBe(doc);
	});
});
