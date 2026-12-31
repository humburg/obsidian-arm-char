import { describe, expect, it } from 'vitest';
import {
	findNoteByPath,
	formatDisambiguatedWikilink,
	isPathQualifiedRef,
} from '../../src/vault/lookup-helpers';

describe('vault lookup helpers & basename disambiguation', () => {
	const meleeKnife = {
		path: 'Compendium/equipment/melee-weapons/Knife.md',
		basename: 'Knife',
		name: 'Knife',
	};
	const missileKnife = {
		path: 'Compendium/equipment/missile-weapons/Knife.md',
		basename: 'Knife',
		name: 'Knife',
	};
	const longSword = {
		path: 'Compendium/equipment/melee-weapons/Long-Sword.md',
		basename: 'Long-Sword',
		name: 'Long Sword',
	};

	it('detects path-qualified refs with forward or backward slashes', () => {
		expect(isPathQualifiedRef('[[equipment/missile-weapons/Knife|Knife]]')).toBe(
			true,
		);
		expect(isPathQualifiedRef('Compendium\\abilities\\Crossbow')).toBe(true);
		expect(isPathQualifiedRef('[[Long-Sword|Long Sword]]')).toBe(false);
		expect(isPathQualifiedRef('Knife')).toBe(false);
	});

	it('resolves exact and suffix path matches without falling back to wrong category', () => {
		expect(
			findNoteByPath([meleeKnife], 'Compendium/equipment/missile-weapons/Knife'),
		).toBeUndefined();
		expect(
			findNoteByPath([missileKnife], 'equipment/missile-weapons/Knife'),
		).toBe(missileKnife);
		expect(
			findNoteByPath(
				[missileKnife],
				'Compendium/equipment/missile-weapons/Knife.md',
			),
		).toBe(missileKnife);
		expect(findNoteByPath([longSword], 'equipment/melee-weapons/Long-Sword')).toBe(
			longSword,
		);
		expect(findNoteByPath([longSword], 'melee-weapons/Long-Sword')).toBe(
			longSword,
		);
	});

	it('formats disambiguated wikilinks only when basename collides', () => {
		const counts = new Map<string, number>([
			['knife', 2],
			['long-sword', 1],
		]);
		expect(formatDisambiguatedWikilink(missileKnife, counts)).toBe(
			'[[Compendium/equipment/missile-weapons/Knife|Knife]]',
		);
		expect(formatDisambiguatedWikilink(meleeKnife, counts)).toBe(
			'[[Compendium/equipment/melee-weapons/Knife|Knife]]',
		);
		expect(formatDisambiguatedWikilink(longSword, counts)).toBe(
			'[[Long-Sword|Long Sword]]',
		);
	});
});
