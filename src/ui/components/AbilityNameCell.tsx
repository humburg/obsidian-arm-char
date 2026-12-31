import type { JSX } from 'preact';
import type { AbilityGroupTemplate } from '../../domain/character/ability-groups';
import { VaultLink } from './VaultLink';

export interface AbilityNameCellProps {
	linkRef: string;
	displayName: string;
	baseName: string;
	groupTemplate: AbilityGroupTemplate | null;
	detail?: string;
	isEdit: boolean;
	sourcePath: string;
	onDetailChange?: (nextDetail: string) => void;
}

/**
 * Renders an Ability name cell in either Play or Edit mode:
 * - In Play mode (or for standard non-group abilities), renders a single clickable/hoverable `VaultLink`.
 * - In Edit mode for group abilities (e.g. `(Area) Lore`, `(Living Language)`, `Craft (Type)`),
 *   renders an inline text input for the variable part while preserving a clickable/hoverable
 *   `VaultLink` to the underlying compendium note.
 */
export function AbilityNameCell({
	linkRef,
	displayName,
	baseName,
	groupTemplate,
	detail,
	isEdit,
	sourcePath,
	onDetailChange,
}: AbilityNameCellProps): JSX.Element {
	if (!isEdit || !groupTemplate || !onDetailChange) {
		return (
			<VaultLink
				linkRef={linkRef}
				sourcePath={sourcePath}
				displayLabel={displayName}
			/>
		);
	}

	const prefixText = groupTemplate.prefix.trim();
	const suffixText = groupTemplate.suffix.trim();
	const hasPrefix = prefixText.length > 0;
	const hasSuffix = suffixText.length > 0;

	return (
		<span class="arm-ability-group-editor">
			{hasPrefix && (
				<VaultLink
					linkRef={linkRef}
					sourcePath={sourcePath}
					displayLabel={
						groupTemplate.useColonSeparator ? `${prefixText}:` : prefixText
					}
					className="arm-ability-group-affix"
				/>
			)}
			<input
				type="text"
				class="arm-table-input arm-ability-detail-input"
				aria-label={`${baseName} — ${groupTemplate.placeholder}`}
				placeholder={groupTemplate.placeholder}
				value={detail ?? ''}
				onInput={(e) =>
					onDetailChange((e.target as HTMLInputElement).value)
				}
			/>
			{hasSuffix && (
				<VaultLink
					linkRef={linkRef}
					sourcePath={sourcePath}
					displayLabel={suffixText}
					className="arm-ability-group-affix"
				/>
			)}
			{!hasPrefix && !hasSuffix && (
				<VaultLink
					linkRef={linkRef}
					sourcePath={sourcePath}
					displayLabel={groupTemplate.placeholder}
					className="arm-ability-group-link"
				/>
			)}
		</span>
	);
}
