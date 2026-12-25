import { parseYaml, stringifyYaml } from 'obsidian';
import type { YamlCodec } from './markdown-codec';

/** Production YAML adapter backed by Obsidian's built-in YAML parser and serializer. */
export const obsidianYamlCodec: YamlCodec = {
	parse: (source: string): unknown => parseYaml(source),
	stringify: (value: unknown): string => stringifyYaml(value),
};
