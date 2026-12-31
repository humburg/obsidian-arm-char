import type {
	FlawRef,
	ReferenceLookup,
	VirtueRef,
} from '../../vault/reference-types';
import { lookupKeysForRef, wikilinkDisplayLabel } from '../../vault/wikilink';
import type { DerivedVirtueFlaw, VirtueFlawEntry } from './types';

export interface SelectedTraitRecord {
	kind: 'virtue' | 'flaw';
	index: number;
	entry: VirtueFlawEntry;
	derived: DerivedVirtueFlaw;
	refNote?: VirtueRef | FlawRef;
	canonicalId: string;
	matchKeys: Set<string>;
}

export interface CandidateCompatibilityIssue {
	kind: 'limit' | 'incompatible' | 'exclusivity' | 'restriction';
	label: string;
	detail?: string;
}

function normalizeName(value: string): string {
	return wikilinkDisplayLabel(value).trim().toLowerCase();
}

function buildMatchKeys(
	rawRef: string,
	displayName: string,
	refNote?: VirtueRef | FlawRef,
): Set<string> {
	const keys = new Set<string>();
	const add = (val: string) => {
		const norm = val.trim().toLowerCase();
		if (norm) keys.add(norm);
	};

	add(displayName);
	add(normalizeName(rawRef));
	for (const k of lookupKeysForRef(rawRef)) {
		add(k);
	}
	if (refNote) {
		add(refNote.path.replace(/\.md$/i, ''));
		add(refNote.basename);
		add(refNote.name);
		for (const alias of refNote.aliases) {
			add(alias);
		}
	}
	return keys;
}

function buildCanonicalId(
	kind: 'virtue' | 'flaw',
	displayName: string,
	refNote?: VirtueRef | FlawRef,
): string {
	if (refNote) {
		return `${kind}:${refNote.path.toLowerCase()}`;
	}
	return `${kind}:${displayName.trim().toLowerCase()}`;
}

function refMatchesRecord(
	incompRef: string,
	record: SelectedTraitRecord,
	refs: ReferenceLookup,
): boolean {
	for (const key of lookupKeysForRef(incompRef)) {
		if (record.matchKeys.has(key)) {
			return true;
		}
	}
	const resolved = refs.getVirtue(incompRef) ?? refs.getFlaw(incompRef);
	if (resolved) {
		if (
			record.matchKeys.has(resolved.path.replace(/\.md$/i, '').toLowerCase()) ||
			record.matchKeys.has(resolved.basename.toLowerCase()) ||
			record.matchKeys.has(resolved.name.toLowerCase())
		) {
			return true;
		}
	}
	return false;
}

function requiresUniqueTarget(selectionNote: string | undefined): boolean {
	if (!selectionNote) {
		return false;
	}
	const lower = selectionNote.toLowerCase();
	if (lower.includes('twice per characteristic')) {
		return false; // handled separately by Great/Poor Characteristic 2-stack rule
	}
	return /\b(?:different|once per)\b/i.test(lower);
}

/**
 * Checks the explicit Ars Magica rule exception: characters with The Gift may take
 * Alluring to (Beings) if they also possess Gentle Gift or Inoffensive to (Beings).
 */
function isGiftAlluringExceptionSatisfied(
	nameA: string,
	nameB: string,
	allRecords: readonly SelectedTraitRecord[],
): boolean {
	const pair = [nameA.toLowerCase(), nameB.toLowerCase()].sort();
	if (pair[0] !== 'alluring to (beings)' || pair[1] !== 'the gift') {
		return false;
	}
	return allRecords.some((rec) => {
		const n = rec.derived.displayName.trim().toLowerCase();
		return n === 'gentle gift' || n === 'inoffensive to (beings)';
	});
}

function formatIncompatibleMessage(
	otherName: string,
	noteA?: string,
	noteB?: string,
): string {
	const note = noteA || noteB;
	return note
		? `Incompatible with ${otherName} (${note})`
		: `Incompatible with ${otherName}`;
}

/**
 * Evaluates selection multiplicity (`Once` / `Twice` / `Multiple` + unique-target notes),
 * explicit `incompatible_with` pairs, and `exclusivity_group` conflicts across all
 * selected Virtues and Flaws, populating `derived.selectionWarnings` in place.
 */
export function applyVirtueFlawCompatibilityChecks(
	virtueEntries: readonly VirtueFlawEntry[],
	virtues: DerivedVirtueFlaw[],
	flawEntries: readonly VirtueFlawEntry[],
	flaws: DerivedVirtueFlaw[],
	refs: ReferenceLookup,
): void {
	const records: SelectedTraitRecord[] = [];

	for (let i = 0; i < virtues.length; i++) {
		const derived = virtues[i];
		const entry = virtueEntries[i];
		if (!derived || !entry) continue;
		const refNote = refs.getVirtue(entry.ref);
		records.push({
			kind: 'virtue',
			index: i,
			entry,
			derived,
			refNote,
			canonicalId: buildCanonicalId('virtue', derived.displayName, refNote),
			matchKeys: buildMatchKeys(entry.ref, derived.displayName, refNote),
		});
	}

	for (let i = 0; i < flaws.length; i++) {
		const derived = flaws[i];
		const entry = flawEntries[i];
		if (!derived || !entry) continue;
		const refNote = refs.getFlaw(entry.ref);
		records.push({
			kind: 'flaw',
			index: i,
			entry,
			derived,
			refNote,
			canonicalId: buildCanonicalId('flaw', derived.displayName, refNote),
			matchKeys: buildMatchKeys(entry.ref, derived.displayName, refNote),
		});
	}

	const pushUnique = (derived: DerivedVirtueFlaw, message: string) => {
		if (!derived.selectionWarnings.includes(message)) {
			derived.selectionWarnings.push(message);
		}
	};

	// 1. Multiplicity & per-target uniqueness checks
	const byCanonical = new Map<string, SelectedTraitRecord[]>();
	for (const rec of records) {
		const list = byCanonical.get(rec.canonicalId) ?? [];
		list.push(rec);
		byCanonical.set(rec.canonicalId, list);
	}

	for (const group of byCanonical.values()) {
		if (group.length <= 1) continue;
		const sample = group[0];
		const selection = sample?.refNote?.selection;
		const selectionNote = sample?.refNote?.selectionNote;

		if (selection === 'once') {
			for (let i = 1; i < group.length; i++) {
				const rec = group[i];
				if (rec) {
					pushUnique(rec.derived, 'May only be taken once');
				}
			}
		} else if (selection === 'twice' && group.length > 2) {
			for (let i = 2; i < group.length; i++) {
				const rec = group[i];
				if (rec) {
					pushUnique(rec.derived, 'May be taken at most twice');
				}
			}
		}

		if (requiresUniqueTarget(selectionNote)) {
			const seenTargets = new Map<string, SelectedTraitRecord>();
			for (const rec of group) {
				const rawTarget = rec.entry.target?.trim();
				if (!rawTarget) continue;
				const normTarget = normalizeName(rawTarget);
				if (!normTarget) continue;
				const prior = seenTargets.get(normTarget);
				if (prior) {
					const label = rec.derived.targetDisplayLabel ?? rawTarget;
					const msg = selectionNote
						? `Duplicate target (${label}) — ${selectionNote}`
						: `Duplicate target (${label})`;
					pushUnique(rec.derived, msg);
				} else {
					seenTargets.set(normTarget, rec);
				}
			}
		}
	}

	// 2. Pairwise incompatibility (`incompatible_with` and `exclusivity_group`)
	for (let i = 0; i < records.length; i++) {
		const recA = records[i];
		if (!recA) continue;
		for (let j = i + 1; j < records.length; j++) {
			const recB = records[j];
			if (!recB) continue;
			if (recA.canonicalId === recB.canonicalId) continue;

			const aListsB = Boolean(
				recA.refNote?.incompatibleWith?.some((ref) =>
					refMatchesRecord(ref, recB, refs),
				),
			);
			const bListsA = Boolean(
				recB.refNote?.incompatibleWith?.some((ref) =>
					refMatchesRecord(ref, recA, refs),
				),
			);

			const groupA = recA.refNote?.exclusivityGroup?.trim();
			const groupB = recB.refNote?.exclusivityGroup?.trim();
			const sharedGroup =
				groupA && groupB && groupA.toLowerCase() === groupB.toLowerCase()
					? groupA
					: null;

			if (!aListsB && !bListsA && !sharedGroup) {
				continue;
			}

			if (
				isGiftAlluringExceptionSatisfied(
					recA.derived.displayName,
					recB.derived.displayName,
					records,
				)
			) {
				continue;
			}

			if (aListsB || bListsA) {
				pushUnique(
					recA.derived,
					formatIncompatibleMessage(
						recB.derived.displayName,
						recA.refNote?.incompatibilityNote,
						recB.refNote?.incompatibilityNote,
					),
				);
				pushUnique(
					recB.derived,
					formatIncompatibleMessage(
						recA.derived.displayName,
						recB.refNote?.incompatibilityNote,
						recA.refNote?.incompatibilityNote,
					),
				);
			} else if (sharedGroup) {
				pushUnique(
					recA.derived,
					`Mutually exclusive (${sharedGroup}) with ${recB.derived.displayName}`,
				);
				pushUnique(
					recB.derived,
					`Mutually exclusive (${sharedGroup}) with ${recA.derived.displayName}`,
				);
			}
		}
	}
}

/**
 * Evaluates whether adding `candidate` in the Virtue/Flaw picker would violate a
 * selection limit (`Once` / `Twice`) or conflict with any currently selected Virtue or Flaw.
 */
export function evaluateCandidateCompatibility(
	candidate: VirtueRef | FlawRef,
	existingVirtues: readonly VirtueFlawEntry[],
	existingFlaws: readonly VirtueFlawEntry[],
	refs: ReferenceLookup,
): CandidateCompatibilityIssue[] {
	const existingRecords: SelectedTraitRecord[] = [];
	const pushExisting = (
		kind: 'virtue' | 'flaw',
		entries: readonly VirtueFlawEntry[],
	) => {
		entries.forEach((entry, index) => {
			const refNote =
				kind === 'virtue'
					? refs.getVirtue(entry.ref)
					: refs.getFlaw(entry.ref);
			const displayName = refNote?.name ?? wikilinkDisplayLabel(entry.ref);
			const dummyDerived = {
				index,
				ref: entry.ref,
				displayName,
			} as DerivedVirtueFlaw;
			existingRecords.push({
				kind,
				index,
				entry,
				derived: dummyDerived,
				refNote,
				canonicalId: buildCanonicalId(kind, displayName, refNote),
				matchKeys: buildMatchKeys(entry.ref, displayName, refNote),
			});
		});
	};

	pushExisting('virtue', existingVirtues);
	pushExisting('flaw', existingFlaws);

	const candKind: 'virtue' | 'flaw' =
		candidate.category === 'virtue' ? 'virtue' : 'flaw';
	const candCanonicalId = buildCanonicalId(candKind, candidate.name, candidate);
	const candMatchKeys = buildMatchKeys(
		candidate.basename,
		candidate.name,
		candidate,
	);
	const candRecord: SelectedTraitRecord = {
		kind: candKind,
		index: -1,
		entry: { ref: candidate.basename },
		derived: { displayName: candidate.name } as DerivedVirtueFlaw,
		refNote: candidate,
		canonicalId: candCanonicalId,
		matchKeys: candMatchKeys,
	};

	const issues: CandidateCompatibilityIssue[] = [];

	// 1. Multiplicity limit check
	const existingCount = existingRecords.filter(
		(r) => r.canonicalId === candCanonicalId,
	).length;
	if (candidate.selection === 'once' && existingCount >= 1) {
		issues.push({
			kind: 'limit',
			label: 'Already taken (max 1)',
		});
	} else if (candidate.selection === 'twice' && existingCount >= 2) {
		issues.push({
			kind: 'limit',
			label: 'Limit reached (max 2)',
		});
	}

	// 2. Incompatibility & exclusivity group checks
	const seenConflicts = new Set<string>();
	for (const existing of existingRecords) {
		if (existing.canonicalId === candCanonicalId) continue;

		const candListsExisting = Boolean(
			candidate.incompatibleWith?.some((ref) =>
				refMatchesRecord(ref, existing, refs),
			),
		);
		const existingListsCand = Boolean(
			existing.refNote?.incompatibleWith?.some((ref) =>
				refMatchesRecord(ref, candRecord, refs),
			),
		);
		const groupCand = candidate.exclusivityGroup?.trim();
		const groupExisting = existing.refNote?.exclusivityGroup?.trim();
		const sharedGroup =
			groupCand &&
			groupExisting &&
			groupCand.toLowerCase() === groupExisting.toLowerCase()
				? groupCand
				: null;

		if (!candListsExisting && !existingListsCand && !sharedGroup) {
			continue;
		}

		if (
			isGiftAlluringExceptionSatisfied(
				candidate.name,
				existing.derived.displayName,
				existingRecords,
			)
		) {
			continue;
		}

		const conflictKey = existing.canonicalId;
		if (seenConflicts.has(conflictKey)) continue;
		seenConflicts.add(conflictKey);

		const detail =
			candidate.incompatibilityNote || existing.refNote?.incompatibilityNote;
		if (candListsExisting || existingListsCand) {
			issues.push({
				kind: 'incompatible',
				label: `Incompatible with ${existing.derived.displayName}`,
				...(detail ? { detail } : {}),
			});
		} else if (sharedGroup) {
			issues.push({
				kind: 'exclusivity',
				label: `Conflicts with ${existing.derived.displayName} (${sharedGroup})`,
				...(detail ? { detail } : {}),
			});
		}
	}

	return issues;
}
