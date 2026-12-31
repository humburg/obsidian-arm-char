import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { VaultLink } from '../components/VaultLink';
import { usePluginContext } from '../context/plugin-context';

export interface EquipmentReferencesMenuProps {
	sourcePath: string;
}

/**
 * Compact collapsible quick-reference list of indexed `equipment/references/` notes
 * (price lists, The Grog Pack, Expanded Encumbrance, Ligatures, etc.).
 */
export function EquipmentReferencesMenu({
	sourcePath,
}: EquipmentReferencesMenuProps): JSX.Element | null {
	const { referenceIndex } = usePluginContext();
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) {
			return;
		}
		const doc = rootRef.current?.ownerDocument ?? activeDocument;
		const handlePointerDown = (event: Event) => {
			const target = event.target as Node | null;
			if (rootRef.current && target && !rootRef.current.contains(target)) {
				setOpen(false);
			}
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				setOpen(false);
			}
		};
		doc.addEventListener('pointerdown', handlePointerDown);
		doc.addEventListener('keydown', handleKeyDown);
		return () => {
			doc.removeEventListener('pointerdown', handlePointerDown);
			doc.removeEventListener('keydown', handleKeyDown);
		};
	}, [open]);

	const refs = referenceIndex.listEquipmentReferences();
	if (refs.length === 0) {
		return null;
	}

	return (
		<div ref={rootRef} class="arm-eq-refs">
			<button
				type="button"
				class={`arm-small-btn ${open ? 'is-active' : ''}`}
				aria-expanded={open}
				onClick={() => setOpen((prev) => !prev)}
			>
				References ({refs.length})
			</button>
			{open && (
				<div
					class="arm-eq-refs-panel"
					role="region"
					aria-label="Equipment references"
				>
					{refs.map((note) => (
						<div key={note.path} class="arm-eq-ref-item">
							<VaultLink
								linkRef={referenceIndex.formatNoteWikilink(note)}
								sourcePath={sourcePath}
								displayLabel={note.name}
							/>
							<span class="arm-tiny arm-muted">{note.referenceType}</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
