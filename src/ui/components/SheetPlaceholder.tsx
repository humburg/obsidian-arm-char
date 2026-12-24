import type { JSX } from 'preact';

export interface SheetPlaceholderProps {
	title: string;
	message: string;
}

/** Minimal Preact component verifying JSX compilation during Phase 0 scaffolding. */
export function SheetPlaceholder({
	title,
	message,
}: SheetPlaceholderProps): JSX.Element {
	return (
		<div class="arm-sheet">
			<div class="arm-card">
				<h2 class="arm-card-title">{title}</h2>
				<p class="arm-muted">{message}</p>
			</div>
		</div>
	);
}
