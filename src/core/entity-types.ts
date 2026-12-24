import type { ComponentType } from 'preact';
import type { SheetMode } from '../settings/types';

/** Registered interactive sheet entity types. */
export type EntityTypeId = 'character' | 'laboratory' | 'covenant';

/** Cross-entity context passed into pure domain computations. */
export interface CrossEntityContext {
	linkedData: Record<string, Record<string, unknown>>;
}

/** Props passed to any registered entity sheet root component. */
export interface EntitySheetProps<TState, TDerived> {
	state: TState;
	derived: TDerived;
	mode: SheetMode;
	onChange: (nextState: TState) => void;
	onToggleMode: (nextMode: SheetMode) => void;
}

/** Props passed to lightweight read-only embeddable statblock widgets. */
export interface EntityEmbedProps<TState, TDerived> {
	state: TState;
	derived: TDerived;
	sections?: string[];
}

/** Contract implemented by every sheet entity (character, laboratory, covenant). */
export interface EntityDefinition<TState = unknown, TDerived = unknown> {
	readonly typeId: EntityTypeId;
	readonly displayName: string;
	readonly schemaVersion: number;
	createDefault(options?: Record<string, unknown>): TState;
	extractFrontmatterSummary(
		state: TState,
		derived: TDerived,
	): Record<string, unknown>;
	compute(state: TState, linked: CrossEntityContext): TDerived;
	SheetComponent: ComponentType<EntitySheetProps<TState, TDerived>>;
	EmbedComponent?: ComponentType<EntityEmbedProps<TState, TDerived>>;
}
