import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SheetMode } from '../../settings/types';
import { MarkdownPreview } from '../components/MarkdownPreview';

export interface NotesTabProps {
	body: string;
	mode: SheetMode;
	sourcePath: string;
	onBodyChange: (nextBody: string) => void;
}

/**
 * Character sheet Notes tab.
 * Edits and previews freeform Obsidian Markdown stored directly in the note body
 * below the `arm-data` block.
 */
export function NotesTab({
	body,
	mode,
	sourcePath,
	onBodyChange,
}: NotesTabProps): JSX.Element {
	const [isWriting, setIsWriting] = useState<boolean>(mode === 'edit');

	useEffect(() => {
		setIsWriting(mode === 'edit');
	}, [mode, sourcePath]);

	return (
		<section class="arm-card arm-notes-card">
			<div class="arm-section-header">
				<h2 class="arm-section-title">Notes</h2>
				<div
					class="arm-notes-controls"
					role="group"
					aria-label="Notes view mode"
				>
					<button
						type="button"
						class={`arm-small-btn ${isWriting ? 'is-active' : ''}`}
						aria-pressed={isWriting}
						onClick={() => setIsWriting(true)}
					>
						Write
					</button>
					<button
						type="button"
						class={`arm-small-btn ${!isWriting ? 'is-active' : ''}`}
						aria-pressed={!isWriting}
						onClick={() => setIsWriting(false)}
					>
						Preview
					</button>
				</div>
			</div>

			{isWriting ? (
				<div class="arm-notes-editor-wrap">
					<textarea
						class="arm-textarea arm-notes-editor"
						rows={14}
						aria-label="Character notes"
						value={body}
						spellcheck={true}
						placeholder="Write Markdown notes, session logs, [[wikilinks]], or biography details..."
						onInput={(e) =>
							onBodyChange((e.target as HTMLTextAreaElement).value)
						}
					/>
					<p class="arm-notes-footer arm-muted arm-tiny">
						Stored as the note body below the <code>arm-data</code> block.
						Supports Markdown and <code>[[wikilinks]]</code>.
					</p>
				</div>
			) : body.trim().length > 0 ? (
				<MarkdownPreview
					markdown={body}
					sourcePath={sourcePath}
					className="arm-notes-preview"
				/>
			) : (
				<div class="arm-notes-empty">
					<p class="arm-empty-hint">No notes yet.</p>
					<button
						type="button"
						class="arm-small-btn"
						onClick={() => setIsWriting(true)}
					>
						Write notes
					</button>
				</div>
			)}
		</section>
	);
}
