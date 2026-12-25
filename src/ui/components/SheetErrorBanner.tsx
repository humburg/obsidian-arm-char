import type { JSX } from 'preact';

export interface SheetErrorBannerProps {
	title: string;
	message: string;
	onOpenMarkdown: () => void;
}

/**
 * Non-destructive error state shown when a sheet file has malformed YAML or an unsupported type.
 */
export function SheetErrorBanner({
	title,
	message,
	onOpenMarkdown,
}: SheetErrorBannerProps): JSX.Element {
	return (
		<div class="arm-sheet">
			<div class="arm-card arm-error-card">
				<h2 class="arm-card-title">{title}</h2>
				<p class="arm-error-message">{message}</p>
				<p class="arm-muted">
					The file has not been modified. Switch to Markdown view to inspect or
					fix the source.
				</p>
				<div class="arm-actions">
					<button
						type="button"
						class="mod-cta"
						onClick={onOpenMarkdown}
					>
						Open as Markdown
					</button>
				</div>
			</div>
		</div>
	);
}
