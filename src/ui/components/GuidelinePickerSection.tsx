import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type {
	ParsedGuidelineDocument,
	ParsedGuidelineEntry,
} from '../../domain/character/spontaneous-guidelines';
import type { Form, Technique } from '../../domain/shared/types';

export interface GuidelinePickerSectionProps {
	technique: Technique;
	form: Form;
	mode: 'spontaneous' | 'formulaic';
	guidelineDoc: ParsedGuidelineDocument | null;
	isLoadingGuidelines: boolean;
	hasGuidelineFile: boolean;
	selectedGuidelineId: string | null;
	guidelineQuery: string;
	onQueryChange: (query: string) => void;
	onSelectGuideline: (entry: ParsedGuidelineEntry) => void;
	onClearGuideline: () => void;
	onOpenGuidelineNote?: (newLeaf: boolean) => void;
}

/**
 * Shared filterable TeFo spell guideline selector reused by both the spontaneous
 * and formulaic spell designers.
 */
export function GuidelinePickerSection({
	technique,
	form,
	mode,
	guidelineDoc,
	isLoadingGuidelines,
	hasGuidelineFile,
	selectedGuidelineId,
	guidelineQuery,
	onQueryChange,
	onSelectGuideline,
	onClearGuideline,
	onOpenGuidelineNote,
}: GuidelinePickerSectionProps): JSX.Element {
	const selectedGuideline: ParsedGuidelineEntry | null = useMemo(() => {
		if (!selectedGuidelineId || !guidelineDoc) {
			return null;
		}
		return (
			guidelineDoc.entries.find((entry) => entry.id === selectedGuidelineId) ??
			null
		);
	}, [guidelineDoc, selectedGuidelineId]);

	const filteredGroups = useMemo(() => {
		if (!guidelineDoc) {
			return [];
		}
		const query = guidelineQuery.trim().toLowerCase();
		if (!query) {
			return guidelineDoc.groups;
		}
		return guidelineDoc.groups
			.map((group) => ({
				...group,
				entries: group.entries.filter((entry) => {
					const haystack =
						`${entry.levelLabel} ${entry.description}`.toLowerCase();
					return haystack.includes(query);
				}),
			}))
			.filter((group) => group.entries.length > 0);
	}, [guidelineDoc, guidelineQuery]);

	return (
		<section class="arm-spont-guideline-section">
			<div class="arm-spont-section-head">
				<span class="arm-subsection-title">Guideline</span>
				{hasGuidelineFile && onOpenGuidelineNote && (
					<button
						type="button"
						class="arm-small-btn"
						onClick={(e) => onOpenGuidelineNote(e.ctrlKey || e.metaKey)}
					>
						Open note
					</button>
				)}
			</div>

			{isLoadingGuidelines ? (
				<p class="arm-empty-hint">Loading guidelines...</p>
			) : guidelineDoc && guidelineDoc.entries.length > 0 ? (
				<>
					<input
						type="search"
						class="arm-full-input"
						aria-label="Filter guidelines"
						placeholder="Filter guidelines..."
						value={guidelineQuery}
						onInput={(e) =>
							onQueryChange((e.target as HTMLInputElement).value)
						}
					/>

					{selectedGuideline && (
						<div class="arm-spont-selected-bar">
							<span class="arm-spont-selected-text">
								<strong>{selectedGuideline.levelLabel}:</strong>{' '}
								{selectedGuideline.description}
							</span>
							<button
								type="button"
								class="arm-small-btn"
								onClick={onClearGuideline}
							>
								Clear
							</button>
						</div>
					)}

					<div
						class="arm-spont-guideline-list"
						role="listbox"
						aria-label={`${technique} ${form} guidelines`}
					>
						{filteredGroups.length === 0 ? (
							<p class="arm-empty-hint">
								No guidelines match the current filter.
							</p>
						) : (
							filteredGroups.map((group) => (
								<div
									key={group.levelLabel}
									class="arm-spont-guideline-group"
								>
									<div class="arm-spont-guideline-group-title">
										{group.levelLabel}
									</div>
									{group.entries.map((entry) => {
										const isSelected = selectedGuidelineId === entry.id;
										const isDimmedRitual =
											mode === 'spontaneous' && entry.requiresRitual;
										return (
											<button
												key={entry.id}
												type="button"
												role="option"
												aria-selected={isSelected}
												class={`arm-spont-guideline-item ${isSelected ? 'is-selected' : ''} ${isDimmedRitual ? 'is-ritual' : ''}`}
												onClick={() => onSelectGuideline(entry)}
											>
												<span class="arm-spont-guideline-level arm-tabular">
													{entry.level !== null
														? `Lvl ${entry.level}`
														: entry.isGeneral
															? 'Gen'
															: entry.levelLabel}
												</span>
												<span class="arm-spont-guideline-desc">
													{entry.description}
													{entry.requiresRitual && (
														<span
															class={`arm-pill ${
																mode === 'spontaneous'
																	? 'arm-pill-warn'
																	: 'arm-pill-major'
															} arm-spont-inline-tag`}
														>
															{mode === 'spontaneous'
																? 'Ritual only'
																: 'Ritual'}
														</span>
													)}
													{entry.hasCustomBaseRdt && (
														<span class="arm-pill arm-spont-inline-tag">
															Base {entry.baseRange}/{entry.baseDuration}/
															{entry.baseTarget}
														</span>
													)}
												</span>
											</button>
										);
									})}
								</div>
							))
						)}
					</div>

					{guidelineDoc.notes.length > 0 && (
						<details class="arm-spont-notes-details">
							<summary class="arm-tiny arm-muted">
								Guideline modifier notes ({guidelineDoc.notes.length})
							</summary>
							<ul class="arm-spont-notes-list">
								{guidelineDoc.notes.map((note, idx) => (
									<li key={idx}>{note}</li>
								))}
							</ul>
						</details>
					)}
				</>
			) : (
				<p class="arm-empty-hint">
					No parsed guidelines found for {technique} {form}—enter a base level
					manually below.
				</p>
			)}
		</section>
	);
}
