import type { EntityTypeId } from '../core/entity-types';

export type MigrationStep = (
	data: Record<string, unknown>,
) => Record<string, unknown>;

export interface MigrationResult {
	data: Record<string, unknown>;
	fromVersion: number;
	toVersion: number;
	migrated: boolean;
}

/**
 * Registry of sequential `version -> version + 1` schema migrations per entity type.
 */
export class SchemaMigrationRegistry {
	private readonly migrations = new Map<
		EntityTypeId,
		Map<number, MigrationStep>
	>();

	register(
		typeId: EntityTypeId,
		fromVersion: number,
		step: MigrationStep,
	): void {
		let entityMigrations = this.migrations.get(typeId);
		if (!entityMigrations) {
			entityMigrations = new Map<number, MigrationStep>();
			this.migrations.set(typeId, entityMigrations);
		}
		entityMigrations.set(fromVersion, step);
	}

	migrate(
		typeId: EntityTypeId,
		currentVersion: number,
		targetVersion: number,
		data: Record<string, unknown>,
	): MigrationResult {
		const startVersion =
			Number.isFinite(currentVersion) && currentVersion >= 1
				? Math.floor(currentVersion)
				: 1;

		if (startVersion >= targetVersion) {
			return {
				data,
				fromVersion: startVersion,
				toVersion: startVersion,
				migrated: false,
			};
		}

		const entityMigrations = this.migrations.get(typeId);
		let working = { ...data };
		let version = startVersion;

		while (version < targetVersion) {
			const step = entityMigrations?.get(version);
			if (step) {
				working = step(working);
			}
			version += 1;
		}

		return {
			data: working,
			fromVersion: startVersion,
			toVersion: version,
			migrated: true,
		};
	}
}
