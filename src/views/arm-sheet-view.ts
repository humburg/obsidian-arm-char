import { TextFileView, WorkspaceLeaf } from 'obsidian';
import { h, render } from 'preact';
import type ArmCharPlugin from '../main';
import type { EntityDefinition } from '../core/entity-types';
import { ARM_SHEET_VIEW_TYPE } from '../core/view-mode-controller';
import type { SheetMode } from '../settings/types';
import {
	extractNoteBody,
	parseHybridMarkdown,
	serializeHybridMarkdown,
	updateHybridMarkdownBody,
} from '../storage/markdown-codec';
import { obsidianYamlCodec } from '../storage/obsidian-yaml';
import { LinkPreviewController } from '../ui/components/LinkPreviewController';
import { SheetErrorBanner } from '../ui/components/SheetErrorBanner';
import { PluginContext } from '../ui/context/plugin-context';

interface ViewErrorState {
	title: string;
	message: string;
}

/**
 * Custom Obsidian TextFileView hosting interactive Preact Ars Magica entity sheets.
 */
export class ArmSheetView extends TextFileView {
	private readonly plugin: ArmCharPlugin;
	private readonly linkPreview: LinkPreviewController;
	private entityDef: EntityDefinition<unknown, unknown> | null = null;
	private entityState: unknown = null;
	private noteBody = '';
	private errorState: ViewErrorState | null = null;
	private sheetMode: SheetMode;
	private unsubscribeIndex: (() => void) | null = null;
	private unsubscribeSettings: (() => void) | null = null;
	private modeActionEl: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: ArmCharPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.linkPreview = new LinkPreviewController(this.app);
		this.sheetMode = plugin.settings.defaultSheetMode;
	}

	getViewType(): string {
		return ARM_SHEET_VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.file?.basename ?? 'Ars Magica sheet';
	}

	getIcon(): string {
		return 'scroll-text';
	}

	async onOpen(): Promise<void> {
		await super.onOpen();

		this.modeActionEl = this.addAction(
			this.sheetMode === 'edit' ? 'lock' : 'pencil',
			this.sheetMode === 'edit' ? 'Switch to play mode' : 'Switch to edit mode',
			() => {
				this.setSheetMode(this.sheetMode === 'edit' ? 'play' : 'edit');
			},
		);

		this.addAction('file-code', 'Open as Markdown', () => {
			if (this.file) {
				void this.plugin.viewModeController.switchLeafToMarkdown(
					this.leaf,
					this.file,
				);
			}
		});

		this.unsubscribeIndex?.();
		this.unsubscribeIndex = this.plugin.referenceIndex.subscribe(() => {
			if (this.entityDef && this.entityState !== null) {
				this.renderView();
			}
		});

		this.unsubscribeSettings?.();
		this.unsubscribeSettings = this.plugin.subscribeSettings(() => {
			if (this.entityDef && this.entityState !== null) {
				this.renderView();
			}
		});
	}

	async onClose(): Promise<void> {
		this.linkPreview.dispose();
		this.unsubscribeIndex?.();
		this.unsubscribeIndex = null;
		this.unsubscribeSettings?.();
		this.unsubscribeSettings = null;
		render(null, this.contentEl);
		await super.onClose();
	}

	getViewData(): string {
		return this.data;
	}

	setViewData(data: string, _clear: boolean): void {
		this.data = data;
		this.parseCurrentData();
		this.renderView();
	}

	clear(): void {
		this.linkPreview.hide();
		this.entityDef = null;
		this.entityState = null;
		this.noteBody = '';
		this.errorState = null;
		render(null, this.contentEl);
	}

	private setSheetMode(nextMode: SheetMode): void {
		this.linkPreview.hide();
		this.sheetMode = nextMode;
		if (this.modeActionEl) {
			this.modeActionEl.setAttribute(
				'aria-label',
				nextMode === 'edit' ? 'Switch to play mode' : 'Switch to edit mode',
			);
		}
		this.renderView();
	}

	private parseCurrentData(): void {
		this.entityDef = null;
		this.entityState = null;
		this.noteBody = '';
		this.errorState = null;

		const parsed = parseHybridMarkdown(this.data, obsidianYamlCodec);
		if (!parsed.ok) {
			this.errorState = {
				title: `Invalid YAML in ${parsed.section}`,
				message: parsed.message,
			};
			return;
		}

		const rawType = parsed.frontmatter['arm_sheet'];
		if (typeof rawType !== 'string' || !this.plugin.registry.has(rawType)) {
			this.errorState = {
				title: 'Unsupported sheet type',
				message:
					typeof rawType === 'string'
						? `No Ars Magica sheet handler is registered for "${rawType}".`
						: 'This note does not specify an arm_sheet frontmatter property.',
			};
			return;
		}

		const def = this.plugin.registry.get(rawType);
		if (!def) {
			return;
		}

		const rawVersion = parsed.frontmatter['schema_version'];
		const currentVersion =
			typeof rawVersion === 'number' && Number.isFinite(rawVersion)
				? rawVersion
				: 1;

		const migrated = this.plugin.migrations.migrate(
			def.typeId,
			currentVersion,
			def.schemaVersion,
			parsed.data,
		);

		this.entityDef = def;
		this.entityState = def.deserialize(parsed.frontmatter, migrated.data);
		this.noteBody = extractNoteBody(parsed);
	}

	private handleBodyChange = (nextBody: string): void => {
		if (!this.entityDef) {
			return;
		}

		this.noteBody = nextBody;
		this.data = updateHybridMarkdownBody(this.data, nextBody);
		this.requestSave();
		this.renderView();
	};

	private handleStateChange = (nextState: unknown): void => {
		if (!this.entityDef) {
			return;
		}

		this.entityState = nextState;
		const derived = this.entityDef.compute(
			nextState,
			this.plugin.referenceIndex,
			{
				linkedData: {},
				optionalRules: this.plugin.settings.optionalRules,
			},
		);
		const serialized = this.entityDef.serialize(nextState, derived);

		try {
			this.data = serializeHybridMarkdown(
				this.data,
				serialized,
				obsidianYamlCodec,
			);
			this.requestSave();
		} catch (err) {
			this.errorState = {
				title: 'Unable to save sheet data',
				message: err instanceof Error ? err.message : 'Serialization error.',
			};
		}

		this.renderView();
	};

	private handleOpenMarkdown = (): void => {
		if (this.file) {
			void this.plugin.viewModeController.switchLeafToMarkdown(
				this.leaf,
				this.file,
			);
		}
	};

	private renderView(): void {
		if (this.errorState) {
			render(
				h(SheetErrorBanner, {
					title: this.errorState.title,
					message: this.errorState.message,
					onOpenMarkdown: this.handleOpenMarkdown,
				}),
				this.contentEl,
			);
			return;
		}

		if (!this.entityDef || this.entityState === null) {
			render(null, this.contentEl);
			return;
		}

		const derived = this.entityDef.compute(
			this.entityState,
			this.plugin.referenceIndex,
			{
				linkedData: {},
				optionalRules: this.plugin.settings.optionalRules,
			},
		);

		render(
			h(
				PluginContext.Provider,
				{
					value: {
						app: this.app,
						settings: this.plugin.settings,
						referenceIndex: this.plugin.referenceIndex,
						indexVersion: this.plugin.referenceIndex.version,
						linkPreview: this.linkPreview,
					},
				},
				h(this.entityDef.SheetComponent, {
					state: this.entityState,
					derived,
					body: this.noteBody,
					mode: this.sheetMode,
					sourcePath: this.file?.path ?? '',
					onChange: this.handleStateChange,
					onBodyChange: this.handleBodyChange,
					onToggleMode: (nextMode: SheetMode) => this.setSheetMode(nextMode),
				}),
			),
			this.contentEl,
		);
	}
}
