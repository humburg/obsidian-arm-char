import { describe, expect, it } from 'vitest';
import {
	effectiveXp,
	scoreFromXp,
	xpForScore,
	xpToNextScore,
} from '../../src/domain/shared/xp-pyramid';

describe('Ars Magica XP pyramids', () => {
	it('calculates Ability XP thresholds (5x pyramid)', () => {
		expect(xpForScore(0, 5)).toBe(0);
		expect(xpForScore(1, 5)).toBe(5);
		expect(xpForScore(2, 5)).toBe(15);
		expect(xpForScore(3, 5)).toBe(30);
		expect(xpForScore(4, 5)).toBe(50);
		expect(xpForScore(5, 5)).toBe(75);
		expect(xpForScore(10, 5)).toBe(275);
	});

	it('calculates Hermetic Art XP thresholds (1x pyramid)', () => {
		expect(xpForScore(0, 1)).toBe(0);
		expect(xpForScore(1, 1)).toBe(1);
		expect(xpForScore(5, 1)).toBe(15);
		expect(xpForScore(10, 1)).toBe(55);
		expect(xpForScore(15, 1)).toBe(120);
		expect(xpForScore(20, 1)).toBe(210);
	});

	it('derives Ability and Art scores from XP', () => {
		expect(scoreFromXp(-5, 5)).toBe(0);
		expect(scoreFromXp(0, 5)).toBe(0);
		expect(scoreFromXp(4, 5)).toBe(0);
		expect(scoreFromXp(5, 5)).toBe(1);
		expect(scoreFromXp(14, 5)).toBe(1);
		expect(scoreFromXp(15, 5)).toBe(2);
		expect(scoreFromXp(50, 5)).toBe(4);
		expect(scoreFromXp(75, 5)).toBe(5);

		expect(scoreFromXp(0, 1)).toBe(0);
		expect(scoreFromXp(1, 1)).toBe(1);
		expect(scoreFromXp(54, 1)).toBe(9);
		expect(scoreFromXp(55, 1)).toBe(10);
	});

	it('applies Affinity (1.5x rounded up) to effective XP and scores', () => {
		expect(effectiveXp(5, true)).toBe(8);
		expect(effectiveXp(10, true)).toBe(15);
		expect(scoreFromXp(10, 5, true)).toBe(2);
		expect(scoreFromXp(50, 5, true)).toBe(5);
		expect(scoreFromXp(37, 1, true)).toBe(10);
	});

	it('computes remaining XP to the next score level', () => {
		expect(xpToNextScore(0, 5)).toBe(5);
		expect(xpToNextScore(5, 5)).toBe(10);
		expect(xpToNextScore(12, 5)).toBe(3);
		expect(xpToNextScore(55, 1)).toBe(11);
	});
});
