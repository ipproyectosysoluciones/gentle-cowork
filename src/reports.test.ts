import { describe, it, expect } from "vitest";
import type { ProjectContract, AcceptanceKind, DeliverableStatus } from "./contract/schema.ts";
import type { ContractUsage } from "./metering.ts";
import type { Blackboard } from "./blackboard.ts";
import { generateReport, type ReportOptions } from "./reports.ts";

// Fixture: T8 contract (from contract/fixtures.ts)
const t8Contract: ProjectContract = {
	schema: "gentle-cowork.projectcontract/v1",
	id: "dot-whatsapp-admin-api",
	title: "Admin API local para el panel Channels (T8)",
	objective: "Que el panel Channels de gentle-dot opere el bridge sin shell",
	branch: "main",
	deliverables: [
		{
			id: "D1",
			title: "Admin API según S6 (status/allowlist/pair/verify/unpair)",
			specRef: "odd/tasks/dot-whatsapp.md#S6",
			acceptance: [
				{ kind: "tests", assert: "51/51 green; 29 pre-existing unmodified" },
				{ kind: "typecheck", assert: "tsc --noEmit clean" },
				{ kind: "e2e-live", assert: "GET /status + /allowlist + circuito WS responden" },
			],
			status: "delivered",
		},
		{
			id: "D2",
			title: "Documentación de uso",
			specRef: "odd/tasks/dot-whatsapp.md#docs",
			acceptance: [{ kind: "manual", assert: "README actualizado con ejemplos" }],
			status: "pending",
		},
	],
	scopeClauses: [
		{ id: "SC1", rule: "Additive-only: el relay Baileys queda behaviorally idéntico", enforcement: "existing-tests-unmodified" },
		{ id: "SC2", rule: "El número completo nunca cruza el daemon ni la UI (últimos 4)", enforcement: "contract-tests" },
	],
	deadlines: { soft: null, hard: null },
	qualityMetrics: [
		{ metric: "test-count", target: ">= 51", measured: 51 },
		{ metric: "typecheck", target: "clean", measured: "clean" },
	],
	budget: {
		modelCalls: { limit: 100, measured: null },
		tokens: { limit: 50000, measured: null },
		wallTime: { limit: 3600000, measured: null },
	},
	gates: [
		{ id: "G1", kind: "user-decision", appliesTo: "arquitectura", state: "passed", evidence: "'externo ahora, hijo después'" },
		{ id: "G2", kind: "slice-boundary", appliesTo: "~400 líneas", state: "passed", evidence: "boundary registrado" },
		{ id: "G3", kind: "native-review", appliesTo: "unidad T8", state: "paused", evidence: "provider storm" },
		{ id: "G4", kind: "publish", appliesTo: "push/PR", state: "passed", evidence: "push + PR" },
	],
	meta: {
		commits: ["ac95a26", "67e82ca", "45b8f26"],
		reviewLineage: "review-b9b28abce22be44e",
		issueRef: "gentle-dot#65",
	},
};

const ledgerWithUsage: ContractUsage = {
	modelCalls: 42,
	tokens: 12500,
	wallTimeMs: 180000,
	events: 42,
	byNode: {
		"dogfood-worker": {
			modelCalls: 30,
			tokens: 8500,
			wallTimeMs: 120000,
			events: 30,
		},
		"remote-worker-1": {
			modelCalls: 12,
			tokens: 4000,
			wallTimeMs: 60000,
			events: 12,
		},
	},
};

const mockBlackboard = {
	usageByContract: (id: string) => {
		if (id === "dot-whatsapp-admin-api") {
			return ledgerWithUsage;
		}
		return undefined;
	},
	usageTotals: () => ({
		modelCalls: 42,
		tokens: 12500,
		wallTimeMs: 180000,
		events: 42,
		contracts: 1,
	}),
	getContract: (id: string) => {
		if (id === "dot-whatsapp-admin-api") {
			return {
				id: "dot-whatsapp-admin-api",
				history: [
					{ status: "delivered", at: "2026-12-17T10:00:00Z", gate: "G1", evidence: "passed" },
					{ status: "pending", at: "2026-12-17T10:00:00Z", gate: "G2", evidence: "passed" },
					{ status: "paused", at: "2026-12-17T10:00:00Z", gate: "G3", evidence: "provider storm" },
				],
			};
		}
		return undefined;
	},
} as unknown as Blackboard;

describe("generateReport", () => {
	it("should generate business format report with summary", () => {
		const report = generateReport(t8Contract, mockBlackboard, { format: "business" });
		expect(report.format).toBe("business");
		expect(report.contractId).toBe("dot-whatsapp-admin-api");
		expect(report.summary).toBeDefined();
		expect(report.summary!.totalDeliverables).toBe(2);
		expect(report.summary!.deliveredDeliverables).toBe(1);
		expect(report.summary!.pendingDeliverables).toBe(1);
		expect(report.summary!.completionPercent).toBe(50);
	});

	it("should generate technical format report with deliverable details", () => {
		const report = generateReport(t8Contract, mockBlackboard, { format: "technical" });
		expect(report.format).toBe("technical");
		expect(report.deliverables).toBeDefined();
		expect(report.deliverables!.length).toBe(2);
		expect(report.deliverables![0].id).toBe("D1");
		expect(report.deliverables![0].status).toBe("delivered");
		expect(report.deliverables![1].id).toBe("D2");
		expect(report.deliverables![1].status).toBe("pending");
	});

	it("should generate both formats when requested", () => {
		const report = generateReport(t8Contract, mockBlackboard, { format: "both" });
		expect(report.format).toBe("both");
		expect(report.summary).toBeDefined();
		expect(report.deliverables).toBeDefined();
	});

	it("should include budget usage when available", () => {
		const report = generateReport(t8Contract, mockBlackboard, { format: "business" });
		expect(report.budgetUsage).toBeDefined();
		expect(report.budgetUsage.modelCalls.limit).toBe(100);
		expect(report.budgetUsage.modelCalls.measured).toBe(42);
		expect(report.budgetUsage.modelCalls.percent).toBe(42);
		expect(report.budgetUsage.tokens.measured).toBe(12500);
	});

	it("should include SLA status from gates", () => {
		const report = generateReport(t8Contract, mockBlackboard, { format: "business" });
		expect(report.slaStatus).toBeDefined();
		expect(report.slaStatus.gates).toHaveLength(4);
		expect(["healthy", "at-risk", "paused"]).toContain(report.slaStatus.overall);
	});

	it("should include evidences when requested", () => {
		const report = generateReport(t8Contract, mockBlackboard, {
			format: "technical",
			includeEvidences: true,
		});
		expect(report.evidences).toBeDefined();
		expect(report.evidences!.length).toBeGreaterThan(0);
	});

	it("should include changelog when requested", () => {
		const report = generateReport(t8Contract, mockBlackboard, {
			format: "technical",
			includeChangelog: true,
		});
		expect(report.changelog).toBeDefined();
	});

	it("should handle empty ledger gracefully", () => {
		const emptyBlackboard = {
			usageByContract: () => undefined,
			usageTotals: () => ({ modelCalls: 0, tokens: 0, wallTimeMs: 0, events: 0, contracts: 0 }),
			getContract: () => undefined,
		} as unknown as Blackboard;

		const report = generateReport(t8Contract, emptyBlackboard, { format: "business" });
		expect(report.budgetUsage.modelCalls.measured).toBe(0);
		expect(report.budgetUsage.tokens.measured).toBeNull();
	});

	it("should handle contract without budget gracefully", () => {
		const contractNoBudget: ProjectContract = {
			...t8Contract,
			budget: { modelCalls: { limit: null, measured: null }, tokens: { limit: null, measured: null }, wallTime: { limit: null, measured: null } },
		};
		const report = generateReport(contractNoBudget, mockBlackboard, { format: "business" });
		expect(report.budgetUsage.modelCalls.limit).toBeNull();
		expect(report.budgetUsage.modelCalls.percent).toBeNull();
	});

	it("should include generatedAt timestamp", () => {
		const before = new Date().toISOString();
		const report = generateReport(t8Contract, mockBlackboard, { format: "business" });
		const after = new Date().toISOString();
		expect(report.generatedAt >= before && report.generatedAt <= after).toBe(true);
	});
});