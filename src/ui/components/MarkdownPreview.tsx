import { Component, MarkdownRenderer, requireApiVersion } from 'obsidian';
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { usePluginContext } from '../context/plugin-context';

export interface MarkdownPreviewProps {
	markdown: string;
	sourcePath: string;
	className?: string;
}

/**
 * Renders Obsidian Markdown with managed Component lifecycle, native internal
 * link navigation, and hover previews via LinkPreviewController.
 */
export function MarkdownPreview({
	markdown,
	sourcePath,
	className,
}: MarkdownPreviewProps): JSX.Element {
	const { app, linkPreview } = usePluginContext();
	const containerRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}

		let cancelled = false;
		const component = new Component();
		component.load();
		container.empty();

		const renderContent = async () => {
			try {
				if (requireApiVersion('1.3.5')) {
					await MarkdownRenderer.render(
						app,
						markdown,
						container,
						sourcePath,
						component,
					);
				} else {
					container.createDiv({
						cls: 'arm-link-preview-plain',
						text: markdown,
					});
				}
			} catch {
				if (!cancelled) {
					container.empty();
					container.createEl('p', {
						cls: 'arm-empty-hint',
						text: 'Unable to render Markdown notes.',
					});
				}
			}
		};

		void renderContent();

		return () => {
			cancelled = true;
			component.unload();
			container.empty();
		};
	}, [app, markdown, sourcePath]);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}

		const handleClick = (event: MouseEvent) => {
			const target = event.target as HTMLElement | null;
			const anchor = target?.closest('a.internal-link');
			if (!anchor) {
				return;
			}
			const href =
				anchor.getAttribute('data-href') ?? anchor.getAttribute('href') ?? '';
			if (!href) {
				return;
			}
			event.preventDefault();
			linkPreview.hide();
			void app.workspace.openLinkText(
				href,
				sourcePath,
				event.ctrlKey || event.metaKey,
			);
		};

		const handlePointerOver = (event: PointerEvent) => {
			if (event.pointerType === 'touch') {
				return;
			}
			const target = event.target as HTMLElement | null;
			const anchor = target?.closest<HTMLAnchorElement>('a.internal-link');
			if (!anchor) {
				return;
			}
			const related = event.relatedTarget as Node | null;
			if (related && anchor.contains(related)) {
				return;
			}
			const href =
				anchor.getAttribute('data-href') ?? anchor.getAttribute('href') ?? '';
			if (!href) {
				return;
			}
			linkPreview.handleLinkEnter(anchor, href, sourcePath);
		};

		const handlePointerOut = (event: PointerEvent) => {
			if (event.pointerType === 'touch') {
				return;
			}
			const target = event.target as HTMLElement | null;
			const anchor = target?.closest<HTMLAnchorElement>('a.internal-link');
			if (!anchor) {
				return;
			}
			const related = event.relatedTarget as Node | null;
			if (related && anchor.contains(related)) {
				return;
			}
			linkPreview.handleLinkLeave(anchor);
		};

		container.addEventListener('click', handleClick);
		container.addEventListener('pointerover', handlePointerOver);
		container.addEventListener('pointerout', handlePointerOut);

		return () => {
			container.removeEventListener('click', handleClick);
			container.removeEventListener('pointerover', handlePointerOver);
			container.removeEventListener('pointerout', handlePointerOut);
			linkPreview.hide();
		};
	}, [app, linkPreview, sourcePath]);

	const classes = ['markdown-rendered', className ?? '']
		.filter(Boolean)
		.join(' ');

	return <div ref={containerRef} class={classes} />;
}
