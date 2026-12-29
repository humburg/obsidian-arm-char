import type { JSX } from 'preact';
import type { CreationValidationIssue } from '../../domain/character/creation-types';

export interface BudgetMetricPill {
	label: string;
	value: string;
	tone?: 'default' | 'accent' | 'ok' | 'warn';
}

export interface CreationBudgetBannerProps {
	title: string;
	subtitle?: string;
	metrics?: readonly BudgetMetricPill[];
	issues?: readonly CreationValidationIssue[];
}

/**
 * Shared stage header card showing live remaining-point pills and non-blocking advisory warnings.
 */
export function CreationBudgetBanner({
	title,
	subtitle,
	metrics = [],
	issues = [],
}: CreationBudgetBannerProps): JSX.Element {
	return (
		<section class="arm-card arm-creation-banner">
			<div class="arm-creation-banner-head">
				<div>
					<h2 class="arm-section-title">{title}</h2>
					{subtitle && <p class="arm-muted arm-tiny arm-creation-sub">{subtitle}</p>}
				</div>
				{metrics.length > 0 && (
					<div class="arm-creation-metrics">
						{metrics.map((metric) => (
							<div
								key={metric.label}
								class={`arm-metric-chip is-${metric.tone ?? 'default'}`}
							>
								<span class="arm-metric-label">{metric.label}</span>
								<span class="arm-metric-value arm-tabular">{metric.value}</span>
							</div>
						))}
					</div>
				)}
			</div>

			{issues.length > 0 && (
				<ul class="arm-spont-issues arm-spont-issues-warn arm-creation-issues">
					{issues.map((issue) => (
						<li key={issue.code}>{issue.message}</li>
					))}
				</ul>
			)}
		</section>
	);
}
