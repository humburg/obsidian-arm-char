import type { JSX } from 'preact';
import {
	openNoteLink,
	resolveLinkFile,
	triggerHoverPreview,
} from '../../vault/link-actions';
import { parseWikilink, wikilinkDisplayLabel } from '../../vault/wikilink';
import { usePluginContext } from '../context/plugin-context';

export interface VaultLinkProps {
	linkRef: string;
	sourcePath: string;
	displayLabel?: string;
	className?: string;
}

/**
 * Clickable Obsidian wikilink with native Page Preview hover popover support.
 */
export function VaultLink({
	linkRef,
	sourcePath,
	displayLabel,
	className,
}: VaultLinkProps): JSX.Element {
	const { app } = usePluginContext();
	const trimmed = linkRef.trim();
	const label = displayLabel ?? wikilinkDisplayLabel(trimmed);
	const resolved = trimmed ? resolveLinkFile(app, trimmed, sourcePath) : null;
	const parsed = parseWikilink(trimmed);
	const dataHref = parsed.subpath
		? `${parsed.target}#${parsed.subpath}`
		: parsed.target;

	const classes = [
		'internal-link',
		'arm-vault-link',
		resolved ? '' : 'is-unresolved',
		className ?? '',
	]
		.filter(Boolean)
		.join(' ');

	return (
		<a
			href={dataHref || '#'}
			data-href={dataHref}
			class={classes}
			onClick={(e) => {
				e.preventDefault();
				if (trimmed) {
					void openNoteLink(app, trimmed, sourcePath, e.ctrlKey || e.metaKey);
				}
			}}
			onMouseEnter={(e) => {
				if (trimmed) {
					triggerHoverPreview(app, e, e.currentTarget, trimmed, sourcePath);
				}
			}}
		>
			{label}
		</a>
	);
}
