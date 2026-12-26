import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { openNoteLink, resolveLinkFile } from '../../vault/link-actions';
import { parseWikilink, wikilinkDisplayLabel } from '../../vault/wikilink';
import { usePluginContext } from '../context/plugin-context';

export interface VaultLinkProps {
	linkRef: string;
	sourcePath: string;
	displayLabel?: string;
	className?: string;
}

/**
 * Clickable Obsidian wikilink with a custom rendered Markdown hover preview popup.
 */
export function VaultLink({
	linkRef,
	sourcePath,
	displayLabel,
	className,
}: VaultLinkProps): JSX.Element {
	const { app, linkPreview } = usePluginContext();
	const anchorRef = useRef<HTMLAnchorElement | null>(null);
	const trimmed = linkRef.trim();
	const label = displayLabel ?? wikilinkDisplayLabel(trimmed);
	const resolved = trimmed ? resolveLinkFile(app, trimmed, sourcePath) : null;
	const parsed = parseWikilink(trimmed);
	const dataHref = parsed.subpath
		? `${parsed.target}#${parsed.subpath}`
		: parsed.target;

	useEffect(() => {
		const el = anchorRef.current;
		return () => {
			if (el) {
				linkPreview.handleLinkUnmount(el);
			}
		};
	}, [linkPreview]);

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
			ref={anchorRef}
			href={dataHref || '#'}
			data-href={dataHref}
			class={classes}
			onClick={(e) => {
				e.preventDefault();
				linkPreview.hide();
				if (trimmed) {
					void openNoteLink(app, trimmed, sourcePath, e.ctrlKey || e.metaKey);
				}
			}}
			onPointerEnter={(e) => {
				if (e.pointerType === 'touch' || !trimmed) {
					return;
				}
				linkPreview.handleLinkEnter(e.currentTarget, trimmed, sourcePath);
			}}
			onPointerLeave={(e) => {
				if (e.pointerType === 'touch') {
					return;
				}
				linkPreview.handleLinkLeave(e.currentTarget);
			}}
		>
			{label}
		</a>
	);
}
