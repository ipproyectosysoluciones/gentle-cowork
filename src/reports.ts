/**
 * Reports (Phase 6.5): generate business + technical reports from contract + blackboard.
 *
 * Pure function: no side effects, no I/O, no runtime dependencies.
 * Input: ProjectContract, Blackboard, ReportOptions
 * Output: ProjectReport
 */

import type { ProjectContract } from "./contract/schema.ts";
import type { ContractUsage } from "./metering.ts";
import type { Blackboard } from "./blackboard.ts";
import type { TaskContract } from "./types.ts";

export type ReportFormat = "business" | "technical" | "both";

export interface ReportOptions {
	/** Output format: business (executive), technical (detail), or both */
	format: ReportFormat;
	/** Include evidence details from gates and deliverables */
	includeEvidences?: boolean;
	/** Include contract changelog */
	includeChangelog?: boolean;
}

export interface BudgetUsageReport {
	modelCalls: BudgetDimensionReport;
	tokens: BudgetDimensionReport;
	wallTime: BudgetDimensionReport;
}

export interface BudgetDimensionReport {
	limit: number | null;
	measured: number | null;
	percent: number | null;
	ratio: number | null; // measured / limit when both known
	state: "ok" | "warning" | "exceeded" | "unknown";
}

export interface SlaStatusReport {
	overall: "healthy" | "at-risk" | "paused";
	gates: GateStatusReport[];
}

export interface GateStatusReport {
	id: string;
	kind: string;
	appliesTo: string;
	state: "passed" | "failed" | "paused" | "open";
	evidence: string;
}

export interface DeliverableReport {
	id: string;
	title: string;
	specRef: string;
	status: "pending" | "delivered" | "blocked";
	acceptance: DeliverableAcceptanceReport[];
}

export interface DeliverableAcceptanceReport {
	kind: string;
	assert: string;
}

export interface EvidenceReport {
	source: "gate" | "deliverable" | "usage" | "changelog";
	id: string;
	description: string;
	details: string;
}

export interface ChangelogReport {
	version: number;
	at: string;
	summary: string;
}

export interface ProjectReport {
	generatedAt: string;
	contractId: string;
	format: ReportFormat;
	summary?: BusinessSummaryReport;
	deliverables?: DeliverableReport[];
	budgetUsage: BudgetUsageReport;
	slaStatus: SlaStatusReport;
	evidences?: EvidenceReport[];
	changelog?: ChangelogReport[];
}

export interface BusinessSummaryReport {
	totalDeliverables: number;
	deliveredDeliverables: number;
	pendingDeliverables: number;
	blockedDeliverables: number;
	completionPercent: number;
	budgetHealth: "healthy" | "warning" | "exceeded" | "unknown";
	slaHealth: "healthy" | "at-risk" | "paused";
}

/**
 * Main entry point: generates a project report from contract and blackboard state.
 * Pure function — no side effects, no I/O.
 */
export function generateReport(
	contract: ProjectContract,
	blackboard: Blackboard,
	options: ReportOptions,
): ProjectReport {
	const generatedAt = new Date().toISOString();

	// Get usage data from blackboard
	const contractUsage = blackboard.usageByContract?.(contract.id) ?? null;
	const totals = blackboard.usageTotals?.() ?? { modelCalls: 0, tokens: 0, wallTimeMs: 0, events: 0, contracts: 0 };
	const byNode = blackboard.usageByContract?.(contract.id)?.byNode ?? {};

	// Get contract from blackboard
	const contractState = blackboard.getContract?.(contract.id);
	const history = contractState?.history ?? [];

	// Build budget usage report
	// If we have contract-specific usage, use it; otherwise fall back to totals
	// But tokens should be null when there's no contract-specific data (unknown vs zero)
	const usageForReport = contractUsage ?? { ...totals, tokens: null };
	const budgetUsage = buildBudgetUsageReport(contract.budget, usageForReport);

	// Build SLA status
	const slaStatus = buildSlaStatusReport(contract.gates, history);

	// Build deliverables report
	const deliverables = buildDeliverablesReport(contract.deliverables, history);

	// Build evidences
	const evidences = options.includeEvidences ? buildEvidencesReport(contract.gates, contract.deliverables, contractUsage ?? totals, history) : [];

	// Build changelog report
	const changelog = options.includeChangelog ? buildChangelogReport([]) : [];

	// Build business summary
	const summary = buildBusinessSummary(contract.deliverables, budgetUsage, slaStatus);

	const baseReport = {
		generatedAt: new Date().toISOString(),
		contractId: contract.id,
		format: options.format,
		budgetUsage,
		slaStatus,
		evidences,
		changelog,
	};

	if (options.format === "business") {
		return {
			...baseReport,
			summary: buildBusinessSummary(contract.deliverables, budgetUsage, buildSlaStatusReport(contract.gates, [])),
		};
	}

	// Technical or both format
	return {
		...baseReport,
		summary: options.format === "both" ? buildBusinessSummary(contract.deliverables, buildBudgetUsageReport(contract.budget, contractUsage ?? { ...blackboard.usageTotals?.(), tokens: null }), buildSlaStatusReport(contract.gates, [])) : undefined,
		deliverables: buildDeliverablesReport(contract.deliverables, contractState?.history ?? []),
	};
}

function buildBudgetUsageReport(budget: ProjectContract["budget"], usage: { modelCalls: number; tokens: number | null; wallTimeMs: number } | null): BudgetUsageReport {
	const u = usage ?? { modelCalls: 0, tokens: null, wallTimeMs: 0 };

	return {
		modelCalls: buildDimensionReport(budget.modelCalls.limit, u.modelCalls),
		tokens: buildDimensionReport(budget.tokens.limit, u.tokens),
		wallTime: buildDimensionReport(budget.wallTime.limit, u.wallTimeMs / 1000), // convert to seconds for consistency
	};
}

function buildDimensionReport(limit: number | null, measured: number | null): BudgetDimensionReport {
	if (limit === null && measured === null) {
		return { limit: null, measured: null, percent: null, ratio: null, state: "unknown" };
	}
	if (limit === null) {
		return { limit: null, measured, percent: null, ratio: null, state: "unknown" };
	}
	if (measured === null) {
		return { limit, measured: null, percent: null, ratio: null, state: "unknown" };
	}

	const ratio = measured / limit;
	const percent = Math.round(ratio * 100);
	let state: BudgetDimensionReport["state"] = "ok";
	if (ratio >= 1) state = "exceeded";
	else if (ratio >= 0.8) state = "warning";

	return { limit, measured, percent, ratio, state };
}

function buildSlaStatusReport(gates: ProjectContract["gates"], history: Array<{ status: string; gate?: string; evidence?: string }>): SlaStatusReport {
	const gateReports: GateStatusReport[] = gates.map(gate => {
		const hist = history.find(h => h.gate === gate.id);
		return {
			id: gate.id,
			kind: gate.kind,
			appliesTo: gate.appliesTo,
			state: gate.state,
			evidence: gate.evidence ?? hist?.evidence ?? "no evidence",
		};
	});

	const hasFailed = gateReports.some(g => g.state === "failed");
	const hasPaused = gateReports.some(g => g.state === "paused");

	let overall: SlaStatusReport["overall"] = "healthy";
	if (hasFailed) overall = "at-risk";
	else if (hasPaused) overall = "paused";

	return { overall, gates: gateReports };
}

function buildDeliverablesReport(
	contractDeliverables: ProjectContract["deliverables"],
	history: Array<{ status: string; gate?: string; evidence?: string }>
): DeliverableReport[] {
	return contractDeliverables.map(d => ({
		id: d.id,
		title: d.title,
		specRef: d.specRef ?? "",
		status: d.status,
		acceptance: d.acceptance.map(a => ({ kind: a.kind, assert: a.assert })),
	}));
}

function buildEvidencesReport(
	gates: ProjectContract["gates"],
	deliverables: ProjectContract["deliverables"],
	usage: { modelCalls: number; tokens: number | null; wallTimeMs: number } | null,
	history: Array<{ status: string; gate?: string; evidence?: string }>
): EvidenceReport[] {
	const evidences: EvidenceReport[] = [];

	// Gate evidences
	for (const gate of gates) {
		evidences.push({
			source: "gate",
			id: gate.id,
			description: `Gate ${gate.kind}: ${gate.appliesTo}`,
			details: `State: ${gate.state}. Evidence: ${gate.evidence}`,
		});
	}

	// Deliverable evidences
	for (const d of deliverables) {
		for (const a of d.acceptance) {
			evidences.push({
				source: "deliverable",
				id: `${d.id}-${a.kind}`,
				description: `${d.title}: ${a.kind}`,
				details: a.assert,
			});
		}
	}

	// Usage evidence
	if (usage) {
		evidences.push({
			source: "usage",
			id: "usage-summary",
			description: "Usage summary",
			details: `modelCalls: ${usage.modelCalls}, tokens: ${usage.tokens ?? "unknown"}, wallTimeMs: ${usage.wallTimeMs}`,
		});
	}

	return evidences;
}

function buildChangelogReport(changelog: Array<{ version: number; at: string; summary: string }>): ChangelogReport[] {
	return changelog.map(c => ({
		version: c.version,
		at: c.at,
		summary: c.summary,
	}));
}

function buildBusinessSummary(
	deliverables: ProjectContract["deliverables"],
	budgetUsage: BudgetUsageReport,
	slaStatus: SlaStatusReport
): BusinessSummaryReport {
	const total = deliverables.length;
	const delivered = deliverables.filter(d => d.status === "delivered").length;
	const blocked = deliverables.filter(d => d.status === "blocked").length;
	const skipped = 0; // DeliverableStatus doesn't have skipped
	const pending = total - delivered - blocked;

	const completionPercent = total > 0 ? Math.round((delivered / total) * 100) : 0;

	const budgetStates = [budgetUsage.modelCalls.state, budgetUsage.tokens.state, budgetUsage.wallTime.state];
	const budgetHealth = budgetStates.includes("exceeded") ? "exceeded" :
		budgetStates.includes("warning") ? "warning" :
		budgetStates.includes("ok") ? "healthy" : "unknown";

	return {
		totalDeliverables: total,
		deliveredDeliverables: delivered,
		pendingDeliverables: total - delivered - blocked,
		blockedDeliverables: blocked,
		completionPercent,
		budgetHealth,
		slaHealth: slaStatus.overall,
	};
}