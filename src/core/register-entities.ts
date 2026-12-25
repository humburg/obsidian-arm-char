import type { EntityRegistry } from './entity-registry';
import {
	computeCharacterSummary,
	deserializeCharacter,
	serializeCharacter,
} from '../domain/character/serialization';
import { createDefaultCharacter } from '../domain/character/defaults';
import { CHARACTER_TYPES, type CharacterType } from '../domain/shared/types';
import { CharacterSheet } from '../ui/character/CharacterSheet';

function parseCharacterType(value: unknown): CharacterType {
	if (
		typeof value === 'string' &&
		(CHARACTER_TYPES as readonly string[]).includes(value)
	) {
		return value as CharacterType;
	}
	return 'Magus';
}

/** Registers all supported Ars Magica entity definitions on the plugin registry. */
export function registerEntities(registry: EntityRegistry): void {
	registry.register({
		typeId: 'character',
		displayName: 'Character',
		schemaVersion: 1,
		createDefault: (options) =>
			createDefaultCharacter({
				name:
					typeof options?.['name'] === 'string' ? options['name'] : undefined,
				characterType: parseCharacterType(options?.['characterType']),
				house:
					typeof options?.['house'] === 'string' ? options['house'] : undefined,
			}),
		deserialize: deserializeCharacter,
		serialize: serializeCharacter,
		compute: computeCharacterSummary,
		defaultBody: () => '## Biography & notes\n',
		SheetComponent: CharacterSheet,
	});
}
