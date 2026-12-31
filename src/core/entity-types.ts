import type { ComponentType } from 'preact';
import type { OptionalRulesSettings, SheetMode } from '../settings/types';
import type { ReferenceLookup } from '../vault/reference-types';

/** Registered interactive sheet entity types. */
export type EntityTypeId = 'character' | 'laboratory' | 'covenant';

/** Cross-entity context passed into pure domain computations. */
export interface CrossEntityContext {
	linkedData: Record<string, Record<string, unknown>>;
	optionalRules?: OptionalRulesSettings;
}

/** Props passed to any registered entity sheet root component. */
export interface EntitySheetProps<TState, TDerived> {
	state: TState;
	derived: TDerived;
	body: string;
	mode: SheetMode;
	sourcePath: string;
	onChange: (nextState: TState) => void;
	onBodyChange: (nextBody: string) => void;
	onToggleMode: (nextMode: SheetMode) => void;
}

/** Props passed to lightweight read-only embeddable statblock widgets. */
export interface EntityEmbedProps<TState, TDerived> {
	state: TState;
	derived: TDerived;
	sections?: string[];
}

export interface SerializedEntityParts {
	frontmatterPatch: Record<string, unknown>;
	data: Record<string, unknown>;
}

/** Contract implemented by every sheet entity (character, laboratory, covenant). */
export interface EntityDefinition<TState = unknown, TDerived = unknown> {
	readonly typeId: EntityTypeId;
	readonly displayName: string;
	readonly schemaVersion: number;
	createDefault(options?: Record<string, unknown>): TState;
	deserialize(
		frontmatter: Record<string, unknown>,
		data: Record<string, unknown>,
	): TState;
	serialize(state: TState, derived: TDerived): SerializedEntityParts;
	compute(
		state: TState,
		refs: ReferenceLookup,
		linked: CrossEntityContext,
	): TDerived;
	defaultBody?(state: TState): string;
	SheetComponent: ComponentType<EntitySheetProps<TState, TDerived>>;
	EmbedComponent?: ComponentType<EntityEmbedProps<TState, TDerived>>;
}
