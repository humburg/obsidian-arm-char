import { dump, load } from 'js-yaml';
import type { YamlCodec } from '../../src/storage/markdown-codec';

/** Test YAML adapter using js-yaml (the same parser Obsidian uses internally). */
export const testYamlCodec: YamlCodec = {
	parse: (source: string): unknown => load(source),
	stringify: (value: unknown): string => dump(value),
};
