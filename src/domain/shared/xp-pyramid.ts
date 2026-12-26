/** Multiplier for Ars Magica XP pyramids: 5 for Abilities/Warping/Decrepitude, 1 for Hermetic Arts. */
export type XpMultiplier = 1 | 5;

/**
 * Computes effective experience points after applying an optional Affinity (1.5x, rounded up).
 */
export function effectiveXp(rawXp: number, affinity = false): number {
	const clamped = Math.max(0, Math.floor(rawXp));
	return affinity ? Math.ceil(clamped * 1.5) : clamped;
}

/**
 * Returns the minimum total XP required to reach `score` on the given pyramid.
 */
export function xpForScore(score: number, multiplier: XpMultiplier): number {
	const normalized = Math.max(0, Math.floor(score));
	return (multiplier * normalized * (normalized + 1)) / 2;
}

/**
 * Computes the current score from total XP on the given pyramid.
 */
export function scoreFromXp(
	rawXp: number,
	multiplier: XpMultiplier,
	affinity = false,
): number {
	const totalXp = effectiveXp(rawXp, affinity);
	const triangularUnits = Math.floor(totalXp / multiplier);
	if (triangularUnits <= 0) {
		return 0;
	}
	return Math.floor((Math.sqrt(1 + 8 * triangularUnits) - 1) / 2);
}

/**
 * Computes remaining effective XP needed to reach the next score level.
 */
export function xpToNextScore(
	rawXp: number,
	multiplier: XpMultiplier,
	affinity = false,
): number {
	const totalXp = effectiveXp(rawXp, affinity);
	const current = scoreFromXp(rawXp, multiplier, affinity);
	const nextThreshold = xpForScore(current + 1, multiplier);
	return Math.max(0, nextThreshold - totalXp);
}
