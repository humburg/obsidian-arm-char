import {
	App,
	Component,
	MarkdownRenderer,
	TFile,
	requireApiVersion,
	resolveSubpath,
} from 'obsidian';
import { openNoteLink, resolveLinkFile } from '../../vault/link-actions';
import {
	computePopoverPosition,
	extractPreviewMarkdown,
	resolvePreviewTitle,
	type SubpathOffsetRange,
} from '../../vault/note-preview';
import { parseWikilink } from '../../vault/wikilink';

const OPEN_DELAY_MS = 250;
const SWITCH_DELAY_MS = 150;
const CLOSE_DELAY_MS = 180;

export interface LinkPreviewOptions {
	/** Render above Obsidian modals (`z-index > --layer-modal`). */
	aboveModal?: boolean;
	/** Prefer placing the popover beside the anchor (right/left) instead of covering rows below. */
	preferSide?: boolean;
}

/**
 * Manages a single custom Markdown hover preview popover for an `ArmSheetView` or picker `Modal`.
 * Renders linked note Markdown via `MarkdownRenderer` with a dedicated `Component`
 * lifecycle, hover-bridge grace period, viewport clamping, and full cleanup on dispose.
 */
export class LinkPreviewController {
	private readonly app: App;
	private readonly options: LinkPreviewOptions;
	private activeTargetEl: HTMLElement | null = null;
	private pendingTargetEl: HTMLElement | null = null;
	private popoverEl: HTMLElement | null = null;
	private renderComponent: Component | null = null;
	private openTimer: number | null = null;
	private closeTimer: number | null = null;
	private requestId = 0;
	private pointerInTarget = false;
	private pointerInPopover = false;
	private activeDoc: Document | null = null;
	private activeWin: Window | null = null;
	private keydownHandler: ((event: KeyboardEvent) => void) | null = null;
	private scrollHandler: ((event: Event) => void) | null = null;
	private resizeHandler: (() => void) | null = null;

	constructor(app: App, options: LinkPreviewOptions = {}) {
		this.app = app;
		this.options = options;
	}

	handleLinkEnter(
		targetEl: HTMLElement,
		linkRef: string,
		sourcePath: string,
		explicitFilePath?: string,
	): void {
		const trimmed = linkRef.trim();
		if (!trimmed && !explicitFilePath) {
			return;
		}

		// Moving pointer back onto the currently active link keeps it open.
		if (targetEl === this.activeTargetEl && this.popoverEl) {
			this.pointerInTarget = true;
			this.clearCloseTimer();
			return;
		}

		let file: TFile | null = null;
		if (explicitFilePath) {
			const candidate = this.app.vault.getAbstractFileByPath(explicitFilePath);
			if (candidate instanceof TFile) {
				file = candidate;
			}
		}
		if (!file && trimmed) {
			file = resolveLinkFile(this.app, trimmed, sourcePath);
		}
		if (!file) {
			return;
		}

		const effectiveRef = trimmed || file.path;

		this.clearOpenTimer();
		this.clearCloseTimer();
		this.pendingTargetEl = targetEl;
		const delay = this.popoverEl ? SWITCH_DELAY_MS : OPEN_DELAY_MS;

		this.openTimer = window.setTimeout(() => {
			this.openTimer = null;
			this.pendingTargetEl = null;
			void this.showForFile(targetEl, file, effectiveRef, sourcePath);
		}, delay);
	}

	handleLinkLeave(targetEl: HTMLElement): void {
		if (targetEl === this.pendingTargetEl) {
			this.clearOpenTimer();
			this.pendingTargetEl = null;
		}

		if (targetEl === this.activeTargetEl) {
			this.pointerInTarget = false;
		}

		if (
			this.popoverEl &&
			!this.pointerInTarget &&
			!this.pointerInPopover &&
			this.pendingTargetEl === null
		) {
			this.scheduleClose();
		}
	}

	handleLinkUnmount(targetEl: HTMLElement): void {
		if (targetEl === this.pendingTargetEl) {
			this.clearOpenTimer();
			this.pendingTargetEl = null;
		}
		if (targetEl === this.activeTargetEl) {
			this.hide();
		}
	}

	hide(): void {
		this.requestId += 1;
		this.clearOpenTimer();
		this.clearCloseTimer();
		this.pendingTargetEl = null;
		this.teardownPopover();
	}

	dispose(): void {
		this.hide();
	}

	private clearOpenTimer(): void {
		if (this.openTimer !== null) {
			window.clearTimeout(this.openTimer);
			this.openTimer = null;
		}
	}

	private clearCloseTimer(): void {
		if (this.closeTimer !== null) {
			window.clearTimeout(this.closeTimer);
			this.closeTimer = null;
		}
	}

	private scheduleClose(): void {
		this.clearCloseTimer();
		this.closeTimer = window.setTimeout(() => {
			this.closeTimer = null;
			if (
				!this.pointerInTarget &&
				!this.pointerInPopover &&
				this.pendingTargetEl === null
			) {
				this.hide();
			}
		}, CLOSE_DELAY_MS);
	}

	private detachGlobalListeners(): void {
		if (this.activeDoc && this.keydownHandler) {
			this.activeDoc.removeEventListener('keydown', this.keydownHandler);
		}
		if (this.activeDoc && this.scrollHandler) {
			this.activeDoc.removeEventListener('scroll', this.scrollHandler, true);
		}
		if (this.activeWin && this.resizeHandler) {
			this.activeWin.removeEventListener('resize', this.resizeHandler);
		}
		this.keydownHandler = null;
		this.scrollHandler = null;
		this.resizeHandler = null;
		this.activeDoc = null;
		this.activeWin = null;
	}

	private teardownPopover(): void {
		this.detachGlobalListeners();
		if (this.renderComponent) {
			this.renderComponent.unload();
			this.renderComponent = null;
		}
		if (this.popoverEl) {
			this.popoverEl.remove();
			this.popoverEl = null;
		}
		this.activeTargetEl = null;
		this.pointerInTarget = false;
		this.pointerInPopover = false;
	}

	private async showForFile(
		targetEl: HTMLElement,
		file: TFile,
		linkRef: string,
		sourcePath: string,
	): Promise<void> {
		const currentRequest = ++this.requestId;
		if (!targetEl.isConnected) {
			return;
		}

		let rawContent: string;
		try {
			rawContent = await this.app.vault.cachedRead(file);
		} catch {
			return;
		}

		if (currentRequest !== this.requestId || !targetEl.isConnected) {
			return;
		}

		const parsed = parseWikilink(linkRef);
		const cache = this.app.metadataCache.getFileCache(file);
		let subpathRange: SubpathOffsetRange | null = null;

		if (parsed.subpath && cache) {
			const resolved = resolveSubpath(cache, `#${parsed.subpath}`);
			if (resolved?.start) {
				subpathRange = {
					startOffset: resolved.start.offset,
					endOffset: resolved.end ? resolved.end.offset : null,
				};
			}
		}

		const markdown = extractPreviewMarkdown(rawContent, subpathRange);
		const fmName: unknown = cache?.frontmatter?.['name'];
		const { title, subpathLabel } = resolvePreviewTitle(
			file.basename,
			fmName,
			parsed.subpath,
		);

		const doc = targetEl.ownerDocument;
		const win = doc.defaultView ?? window;

		this.teardownPopover();

		const popoverEl = doc.body.createDiv({
			cls: this.options.aboveModal
				? 'arm-link-preview-popover is-above-modal is-measuring'
				: 'arm-link-preview-popover is-measuring',
			attr: {
				role: 'dialog',
				'aria-label': title,
			},
		});

		const headerEl = popoverEl.createDiv({ cls: 'arm-link-preview-header' });
		const titleLink = headerEl.createEl('a', {
			cls: 'arm-link-preview-title',
			text: title,
			attr: { href: '#' },
		});
		titleLink.addEventListener('click', (event) => {
			event.preventDefault();
			this.hide();
			void openNoteLink(
				this.app,
				linkRef,
				sourcePath,
				event.ctrlKey || event.metaKey,
			);
		});

		if (subpathLabel) {
			headerEl.createSpan({
				cls: 'arm-link-preview-subpath',
				text: subpathLabel,
			});
		}

		const bodyEl = popoverEl.createDiv({
			cls: 'arm-link-preview-body markdown-rendered',
		});

		const component = new Component();
		component.load();

		try {
			if (markdown.length === 0) {
				bodyEl.createEl('p', {
					cls: 'arm-link-preview-empty',
					text: 'No content in this note.',
				});
			} else if (requireApiVersion('1.3.5')) {
				await MarkdownRenderer.render(
					this.app,
					markdown,
					bodyEl,
					file.path,
					component,
				);
			} else {
				bodyEl.createDiv({
					cls: 'arm-link-preview-plain',
					text: markdown,
				});
			}
		} catch {
			component.unload();
			popoverEl.remove();
			return;
		}

		if (currentRequest !== this.requestId || !targetEl.isConnected) {
			component.unload();
			popoverEl.remove();
			return;
		}

		bodyEl.addEventListener('click', (event) => {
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
			this.hide();
			void this.app.workspace.openLinkText(
				href,
				file.path,
				event.ctrlKey || event.metaKey,
			);
		});

		popoverEl.addEventListener('mouseenter', () => {
			this.pointerInPopover = true;
			this.clearCloseTimer();
		});

		popoverEl.addEventListener('mouseleave', () => {
			this.pointerInPopover = false;
			if (!this.pointerInTarget && this.pendingTargetEl === null) {
				this.scheduleClose();
			}
		});

		this.popoverEl = popoverEl;
		this.renderComponent = component;
		this.activeTargetEl = targetEl;
		this.pointerInTarget = true;
		this.pointerInPopover = false;
		this.activeDoc = doc;
		this.activeWin = win;

		this.keydownHandler = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				this.hide();
			}
		};
		doc.addEventListener('keydown', this.keydownHandler);

		this.scrollHandler = (event: Event) => {
			const eventTarget = event.target as Node | null;
			if (
				eventTarget &&
				typeof eventTarget.nodeType === 'number' &&
				this.popoverEl?.contains(eventTarget)
			) {
				return;
			}
			this.hide();
		};
		doc.addEventListener('scroll', this.scrollHandler, true);

		this.resizeHandler = () => {
			this.reposition();
		};
		win.addEventListener('resize', this.resizeHandler);

		this.reposition();
		popoverEl.removeClass('is-measuring');
		popoverEl.addClass('is-visible');
	}

	private reposition(): void {
		if (!this.popoverEl || !this.activeTargetEl || !this.activeWin) {
			return;
		}
		if (!this.activeTargetEl.isConnected) {
			this.hide();
			return;
		}

		const anchorRect = this.activeTargetEl.getBoundingClientRect();
		const popoverRect = this.popoverEl.getBoundingClientRect();
		const pos = computePopoverPosition(
			anchorRect,
			popoverRect,
			{
				width: this.activeWin.innerWidth,
				height: this.activeWin.innerHeight,
			},
			this.options.preferSide ? { preferSide: true, gap: 10 } : undefined,
		);

		this.popoverEl.style.top = `${pos.top}px`;
		this.popoverEl.style.left = `${pos.left}px`;
	}
}
