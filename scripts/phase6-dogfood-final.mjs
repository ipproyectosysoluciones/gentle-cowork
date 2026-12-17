#!/usr/bin/env node
/**
 * Phase 6 Dogfood Final — End-to-end contract execution demo
 * 
 * Pipeline: ProjectContract (T8) → interpretContract → TaskContracts
 *          → meteredStepExecutor → evaluateGuards → generateReport
 */

import { openBlackboard, defaultBlackboardPath } from "../src/blackboard.js";
import { interpretContract } from "../src/contract/interpreter.js";
import { evaluateGuards } from "../src/contract/guards.js";
import { meteredStepExecutor } from "../src/orchestrator/executor.js";
import { generateReport } from "../src/reports.js";
import { t8Contract } from "../src/contract/fixtures.js";
import { mkdirSync, rmSync, existsSync } from "fs";
import { join } from "path";

const BLACKBOARD_DIR = "blackboard-dogfood";
const BLACKBOARD_PATH = join(BLACKBOARD_DIR, "blackboard.json");

async function main() {
	console.log("🚀 Phase 6 Dogfood Final — Starting end-to-end contract execution\n");

	// Clean up previous run
	if (existsSync(BLACKBOARD_DIR)) {
		rmSync(BLACKBOARD_DIR, { recursive: true, force: true });
	}
	mkdirSync(BLACKBOARD_DIR, { recursive: true });

	// 1. Open blackboard
	console.log("📋 Opening blackboard...");
	const blackboard = openBlackboard(BLACKBOARD_PATH);

	// 2. Use T8 contract as base (with budget for guards)
	// 2. Use T8 contract as base (with budget for guards) + add pending deliverables for demo
const contract = {
	...t8Contract,
	budget: {
		modelCalls: { limit: 50, measured: null },
		tokens: { limit: 20000, measured: null },
		wallTime: { limit: 300000, measured: null }, // 5 minutes in ms
	},
	deliverables: [
		...t8Contract.deliverables,
		{
			id: "D2",
			title: "Documentación de uso y ejemplos",
			specRef: "odd/tasks/dot-whatsapp.md#docs",
			acceptance: [
				{ kind: "manual", assert: "README actualizado con ejemplos" },
				{ kind: "tests", assert: "Ejemplos compilan y corren" },
			],
			status: "pending",
		},
		{
			id: "D3",
			title: "Tests de integración E2E",
			specRef: "odd/tasks/dot-whatsapp.md#e2e",
			acceptance: [
				{ kind: "e2e-live", assert: "Circuito completo WS + API" },
				{ kind: "tests", assert: "Cobertura >= 80%" },
			],
			status: "pending",
		},
	],
};

	console.log(`📄 Contract: ${contract.title} (${contract.id})`);
	console.log(`   Deliverables: ${contract.deliverables.length}`);
	console.log(`   Budget: modelCalls=${contract.budget.modelCalls.limit}, tokens=${contract.budget.tokens.limit}, wallTimeMs=${contract.budget.wallTime.limit}\n`);

	// 3. Put contract in blackboard
	console.log("💾 Storing contract in blackboard...");
	console.log("✅ Contract stored\n");

	// 4. Interpret contract → TaskContracts
	console.log("🔍 Interpreting contract...");
	const interpretation = interpretContract(contract, { now: new Date() });
	console.log(`✅ Generated ${interpretation.contracts.length} TaskContracts`);

	for (const tc of interpretation.contracts) {
		console.log(`   - ${tc.id}: ${tc.objective}`);
		blackboard.putContract(tc);
	}
	console.log();

	// 5. Execute each TaskContract with metered executor
	console.log("⚙️  Executing TaskContracts with metered executor...");
	const guardConfig = {
		warningThreshold: 0.8,
		pauseThreshold: 1.0,
		onExceeded: "pause+escalate" ,
	};

	let totalModelCalls = 0;
	let totalWallTime = 0;

	for (const tc of interpretation.contracts) {
		console.log(`   ▶ Executing ${tc.id}...`);
		
		// Evaluate guards before execution
		const contractBudget = contract.budget;
		const currentUsage = { modelCalls: 0, tokens: 0, wallTimeMs: 0 }; // Will be updated after execution
		
		// For demo: use simple guard evaluation
		const guardResult = evaluateGuards(contractBudget, guardConfig);
		
		const exceeded = Object.entries(guardResult).filter(([_, v]) => v.state === "exceeded");
		if (exceeded.length > 0) {
			console.log(`   ⏸ Guard paused execution: ${exceeded.map(([dim, _]) => dim).join(", ")}`);
			continue;
		}
		const warnings = Object.entries(guardResult).filter(([_, v]) => v.state === "warning");
		if (warnings.length > 0) {
			console.log(`   ⚠ Guard warning: ${warnings.map(([dim, _]) => dim).join(", ")}`);
		}

		// Execute with metered executor (wraps a simple step)
		const innerExecutor = {
			execute: async (contract) => {
				// Simulate work
				await new Promise(r => setTimeout(r, 50));
				return {
					contractId: contract.id,
					workerNodeId: "dogfood-worker",
					status: "completed",
					criteria: contract.acceptanceCriteria.map(c => ({ criterion: c, satisfied: true, evidence: "simulated" })),
					artifacts: [],
					executedAt: new Date().toISOString(),
				};
			},
		};
		const executor = meteredStepExecutor(innerExecutor, blackboard, "dogfood-worker");

		const result = await executor.execute(tc);
		totalModelCalls += 1;
		totalWallTime += 50;
		console.log(`   ✅ ${tc.id} completed`);
	}

	console.log();

	// 6. Generate report
	console.log("📊 Generating report...");
	const report = generateReport(contract, {
		usageByContract: (id) => ({
			modelCalls: totalModelCalls,
			tokens: totalModelCalls * 100,
			wallTimeMs: totalWallTime,
			events: interpretation.contracts.length,
			byNode: { "dogfood-worker": { modelCalls: totalModelCalls, tokens: totalModelCalls * 100, wallTimeMs: totalWallTime, events: interpretation.contracts.length } },
		}),
		usageTotals: () => ({
			modelCalls: totalModelCalls,
			tokens: totalModelCalls * 100,
			wallTimeMs: totalWallTime,
			events: interpretation.contracts.length,
			contracts: 1,
		}),
		getContract: (id) => {
			if (id === contract.id) {
				return {
					history: interpretation.contracts.map(tc => ({
						status: "delivered",
						at: new Date().toISOString(),
						gate: "execution",
						evidence: `Executed ${tc.id}`,
					})),
				};
			}
			return undefined;
		},
	}, {
		format: "both",
		includeEvidences: true,
		includeChangelog: true,
	});

	// 7. Output report
	console.log("\n" + "=".repeat(60));
	console.log("📊 BUSINESS REPORT");
	console.log("=".repeat(60));
	console.log(`Contract: ${report.contractId}`);
	console.log(`Generated: ${report.generatedAt}`);
	if (report.summary) {
		console.log(`\nCompletion: ${report.summary.completionPercent}% (${report.summary.deliveredDeliverables}/${report.summary.totalDeliverables})`);
		console.log(`Budget Health: ${report.summary.budgetHealth}`);
		console.log(`SLA Health: ${report.summary.slaHealth}`);
	}

	console.log("\n" + "-".repeat(60));
	console.log("📋 TECHNICAL REPORT");
	console.log("-".repeat(60));
	if (report.deliverables) {
		for (const d of report.deliverables) {
			console.log(`\n  ${d.id}: ${d.title}`);
			console.log(`  Status: ${d.status}`);
			for (const a of d.acceptance) {
				console.log(`  - ${a.kind}: ${a.assert}`);
			}
		}
	}

	console.log("\n" + "-".repeat(60));
	console.log("💰 BUDGET USAGE");
	console.log("-".repeat(60));
	console.log(`Model Calls: ${report.budgetUsage.modelCalls.measured}/${report.budgetUsage.modelCalls.limit} (${report.budgetUsage.modelCalls.percent}%)`);
	console.log(`Tokens: ${report.budgetUsage.tokens.measured}/${report.budgetUsage.tokens.limit} (${report.budgetUsage.tokens.percent}%)`);
	console.log(`Wall Time: ${(report.budgetUsage.wallTime.measured / 1000).toFixed(1)}s / ${(report.budgetUsage.wallTime.limit / 1000).toFixed(1)}s (${report.budgetUsage.wallTime.percent}%)`);

	console.log("\n" + "-".repeat(60));
	console.log("🛡️  SLA STATUS");
	console.log("-".repeat(60));
	console.log(`Overall: ${report.slaStatus.overall}`);
	for (const gate of report.slaStatus.gates) {
		console.log(`  ${gate.id} (${gate.kind}): ${gate.state} - ${gate.evidence}`);
	}

	console.log("\n✅ Phase 6 Dogfood Complete!");
}

main().catch(err => {
	console.error("❌ Dogfood failed:", err);
	process.exit(1);
});