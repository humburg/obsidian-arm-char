import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { App } from 'obsidian';
import type { ArmCharSettings } from '../../settings/types';
import type { ReferenceIndex } from '../../vault/reference-index';
import type { LinkPreviewController } from '../components/LinkPreviewController';

export interface PluginContextValue {
	app: App;
	settings: ArmCharSettings;
	referenceIndex: ReferenceIndex;
	indexVersion: number;
	linkPreview: LinkPreviewController;
}

export const PluginContext = createContext<PluginContextValue | null>(null);

export function usePluginContext(): PluginContextValue {
	const ctx = useContext(PluginContext);
	if (!ctx) {
		throw new Error('usePluginContext must be used inside PluginContext.Provider');
	}
	return ctx;
}
