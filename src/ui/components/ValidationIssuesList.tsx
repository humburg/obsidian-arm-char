import type { JSX } from 'preact';
import type { SpellValidationIssue } from '../../domain/character/spell-design';

export interface ValidationIssuesListProps {
	issues: readonly SpellValidationIssue[];
}

/**
 * Shared renderer for blocking error and non-blocking advisory warning lists
 * across spontaneous and formulaic spell designers.
 */
export function ValidationIssuesList({
	issues,
}: ValidationIssuesListProps): JSX.Element | null {
	const errors = issues.filter((issue) => issue.severity === 'error');
	const warnings = issues.filter((issue) => issue.severity === 'warning');

	if (errors.length === 0 && warnings.length === 0) {
		return null;
	}

	return (
		<>
			{errors.length > 0 && (
				<ul class="arm-spont-issues arm-spont-issues-error">
					{errors.map((issue) => (
						<li key={issue.code}>{issue.message}</li>
					))}
				</ul>
			)}

			{warnings.length > 0 && (
				<ul class="arm-spont-issues arm-spont-issues-warn">
					{warnings.map((issue) => (
						<li key={issue.code}>{issue.message}</li>
					))}
				</ul>
			)}
		</>
	);
}
