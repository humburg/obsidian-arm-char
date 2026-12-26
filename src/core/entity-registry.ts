import type { EntityDefinition, EntityTypeId } from './entity-types';

/** Registry mapping entity type identifiers to their schema, rules, and UI definitions. */
export class EntityRegistry {
	private readonly definitions = new Map<
		EntityTypeId,
		EntityDefinition<unknown, unknown>
	>();

	register<TState, TDerived>(
		definition: EntityDefinition<TState, TDerived>,
	): void {
		this.definitions.set(
			definition.typeId,
			definition as EntityDefinition<unknown, unknown>,
		);
	}

	get(typeId: string): EntityDefinition<unknown, unknown> | undefined {
		return this.definitions.get(typeId as EntityTypeId);
	}

	has(typeId: string): boolean {
		return this.definitions.has(typeId as EntityTypeId);
	}

	list(): EntityDefinition<unknown, unknown>[] {
		return Array.from(this.definitions.values());
	}
}
