#!/usr/bin/env node
/**
 * Phase 8 Dogfood Final — Dogfooding Phase 8: Skill-based Matching Demo
 * 
 * Pipeline: ProjectContract (with requiredSkills) → interpretContract → TaskContracts
 *          → WorkerRegistry (workers with skills) → WorkerMatcher.findBestMatch
 *          → meteredStepExecutor → evaluateGuards → generateReport
 */

import { openBlackboard, defaultBlackboardPath } from "../src/blackboard.js";
import { interpretContract } from "../src/contract/interpreter.js";
import { evaluateGuards } from "../src/contract/guards.js";
import { meteredStepExecutor } from "../src/orchestrator/executor.js";
import { generateReport } from "../src/reports.js";
import { WorkerMatcher, WorkerRegistry, createWorkerRegistration } from "../src/worker-matcher.js";
import { t8Contract } from "../src/contract/fixtures.js";
import { mkdirSync, rmSync, existsSync } from "fs";
import { join } from "path";

const BLACKBOARD_DIR = "blackboard-phase8-dogfood";
const BLACKBOARD_PATH = join(BLACKBOARD_DIR, "blackboard.json");

async function main() {
	console.log("🚀 Phase 8 Dogfood Final — Skill-based Matching Dogfood\n");

	// Clean up previous run
	if (existsSync(BLACKBOARD_DIR)) {
		rmSync(BLACKBOARD_DIR, { recursive: true, force: true });
	}
	mkdirSync(BLACKBOARD_DIR, { recursive: true });

	// 1. Open blackboard
	console.log("📋 Opening blackboard...");
	const bb = openBlackboard(join("blackboard-phase8-dogfood", "blackboard.json"));

	// 2. Create ProjectContract with heterogeneous requiredSkills
	// Skills: concurrency, crypto, db-relational, observability
	const contract = {
		...t8Contract,
		id: "phase8-dogfood-matching",
		title: "Phase 8 Matching Demo — Heterogeneous Skills Contract",
		budget: {
			modelCalls: { limit: 100, measured: null },
			tokens: { limit: 50000, measured: null },
			wallTime: { limit: 600000, measured: null }, // 10 minutes
		},
		deliverables: [
			{
				id: "D1",
				title: "Concurrency Control Module",
				specRef: "odd/tasks/phase8.md#concurrency",
				acceptance: [
					{ kind: "tests", assert: "Concurrency control passes stress tests" },
					{ kind: "e2e-live", assert: "Deadlock-free under load" },
				],
				status: "pending",
				requiredSkills: [
					{ skillId: "backend.concurrency", minProficiency: "expert", weight: 1.0 },
					{ skillId: "backend.database-design", minProficiency: "proficient", weight: 0.5 },
				],
			},
			{
				id: "D2",
				title: "Crypto Key Management",
				specRef: "odd/tasks/phase8.md#crypto",
				acceptance: [
					{ kind: "tests", assert: "Key rotation passes security audit" },
					{ kind: "typecheck", assert: "tsc --noEmit clean" },
				],
				status: "pending",
				requiredSkills: [
					{ skillId: "security.crypto", minProficiency: "expert", weight: 1.0 },
					{ skillId: "security.compliance", minProficiency: "proficient", weight: 0.3 },
				],
			},
			{
				id: "D3",
				title: "Database Schema Migration",
				specRef: "odd/tasks/phase8.md#db-relational",
				acceptance: [
					{ kind: "tests", assert: "Zero-downtime migration verified" },
					{ kind: "e2e-live", assert: "Migration rollback tested" },
				],
				status: "pending",
				requiredSkills: [
					{ skillId: "backend.database-design", minProficiency: "expert", weight: 1.0 },
					{ skillId: "devops.migration", minProficiency: "proficient", weight: 0.5 },
				],
			},
			{
				id: "D4",
				title: "Observability Stack Integration",
				specRef: "odd/tasks/phase8.md#observability",
				acceptance: [
					{ kind: "tests", assert: "Metrics + traces + logs integrated" },
					{ kind: "e2e-live", assert: "SLO dashboards operational" },
				],
				status: "pending",
				requiredSkills: [
					{ skillId: "observability.metrics", minProficiency: "expert", weight: 1.0 },
					{ skillId: "observability.tracing", minProficiency: "proficient", weight: 0.5 },
					{ skillId: "observability.logging", minProficiency: "proficient", weight: 0.3 },
				],
			},
		],
	};


	// 2. Put contract in blackboard
	console.log(`📄 Contract: ${contract.title} (${contract.id})`);
	console.log(`   Deliverables: ${contract.deliverables.length}`);
	console.log(`   Budget: modelCalls=${contract.budget.modelCalls.limit}, tokens=${contract.budget.tokens.limit}, wallTimeMs=${contract.budget.wallTime.limit}\n`);

	console.log("✅ Contract stored\n");

	// 3. Interpret contract → TaskContracts
	console.log("🔍 Interpreting contract...");
	const interpretation = interpretContract(contract, { now: new Date() });
	console.log(`✅ Generated ${interpretation.contracts.length} TaskContracts`);

	// Copy requiredSkills from deliverables to TaskContracts
	const deliverableSkills = new Map();
	for (const d of contract.deliverables) {
		if (d.requiredSkills) {
			deliverableSkills.set(d.id, d.requiredSkills);
		}
	}

	for (const tc of interpretation.contracts) {
		const deliverableId = tc.id.split("-").pop(); // D1, D2, etc.
		if (deliverableSkills.has(deliverableId)) {
			tc.requiredSkills = deliverableSkills.get(deliverableId);
		}
		console.log(`   - ${tc.id}: ${tc.objective}`);
		if (tc.requiredSkills) {
			console.log(`     Required skills: ${tc.requiredSkills.map(s => `${s.skillId} (${s.minProficiency}, w=${s.weight})`).join(", ")}`);
		}
		bb.putContract(tc);
	}
	console.log();

	// 4. Register workers with complementary skills
	console.log("👥 Registering workers with complementary skills...");
	const workerRegistry = new WorkerRegistry();

	// Worker 1: Concurrency & Database expert
	workerRegistry.registerWorker(createWorkerRegistration({
		nodeId: "worker-concurrency-db",
		role: "worker",
		capabilities: ["implementer"],
		skills: [
			{ skillId: "backend.concurrency", proficiency: "expert", evidence: [{ type: "project", reference: "lock-free-queue", date: "2024-01-15" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "backend.database-design", proficiency: "expert", evidence: [{ type: "project", reference: "migration-engine", date: "2024-03-20" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "backend.testing", proficiency: "proficient", evidence: [{ type: "project", reference: "stress-tests", date: "2024-02-10" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
		],
		currentLoad: 20,
		capacity: 100,
		costPerToken: 0.001,
		assignedTasks: 2,
	}));

	// Worker 2: Crypto & Security expert
	workerRegistry.registerWorker(createWorkerRegistration({
		nodeId: "worker-crypto-security",
		role: "worker",
		capabilities: ["implementer"],
		skills: [
			{ skillId: "security.crypto", proficiency: "expert", evidence: [{ type: "certification", reference: "CISSP", date: "2023-06-15" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "security.compliance", proficiency: "expert", evidence: [{ type: "certification", reference: "SOC2-Type2", date: "2023-09-01" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "security.audit", proficiency: "proficient", evidence: [{ type: "project", reference: "security-audit-2024", date: "2024-04-15" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
		],
		currentLoad: 30,
		capacity: 100,
		costPerToken: 0.002,
		assignedTasks: 1,
	}));

	// Worker 3: Database & DevOps expert
	workerRegistry.registerWorker(createWorkerRegistration({
		nodeId: "worker-db-devops",
		role: "worker",
		capabilities: ["implementer"],
		skills: [
			{ skillId: "backend.database-design", proficiency: "expert", evidence: [{ type: "project", reference: "zero-downtime-migrations", date: "2024-05-20" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "devops.migration", proficiency: "expert", evidence: [{ type: "project", reference: "blue-green-deploy", date: "2024-06-10" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "backend.testing", proficiency: "proficient", evidence: [{ type: "project", reference: "migration-tests", date: "2024-07-01" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
		],
		currentLoad: 10,
		capacity: 100,
		costPerToken: 0.0015,
		assignedTasks: 0,
	}));

	// Worker 4: Observability expert
	workerRegistry.registerWorker(createWorkerRegistration({
		nodeId: "worker-observability",
		role: "worker",
		capabilities: ["implementer"],
		skills: [
			{ skillId: "observability.metrics", proficiency: "expert", evidence: [{ type: "project", reference: "prometheus-grafana-stack", date: "2024-02-20" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "observability.tracing", proficiency: "expert", evidence: [{ type: "project", reference: "jaeger-integration", date: "2024-03-15" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
			{ skillId: "observability.logging", proficiency: "expert", evidence: [{ type: "project", reference: "elk-stack", date: "2024-04-01" }], lastValidated: "2024-11-01", decayFactor: 0.1 },
		],
		currentLoad: 15,
		capacity: 100,
		costPerToken: 0.0012,
		assignedTasks: 1,
	}));

	// Register workers in blackboard
	for (const worker of workerRegistry.listWorkers()) {
		bb.registerWorker(worker);
	}
	console.log(`✅ Registered ${workerRegistry.listWorkers().length} workers\n`);

	// 5. Match workers to TaskContracts
	console.log("🎯 Matching workers to TaskContracts...");
	const matcher = new WorkerMatcher(workerRegistry);
	const matches = [];

	for (const tc of interpretation.contracts) {
		if (!tc.requiredSkills || tc.requiredSkills.length === 0) {
			console.log(`   ⏭ ${tc.id}: No required skills, skipping matching`);
			continue;
		}

		const context = { budget: contract.budget };
		const match = matcher.findBestMatch(tc.requiredSkills, context);

		if (match.matchedWorkerId) {
			console.log(`   ✅ ${tc.id} → ${match.matchedWorkerId} (score: ${match.score.toFixed(2)})`);
			console.log(`      Matched skills: ${match.matchedSkills.join(", ")}`);
			if (match.missingSkills.length > 0) {
				console.log(`      Missing: ${match.missingSkills.join(", ")}`);
			}
			matches.push({ taskContract: tc, match });
		} else {
			console.log(`   ❌ ${tc.id}: No match — ${match.reason}`);
		}
	}
	console.log();

	// 6. Execute matched TaskContracts with metered executor
	console.log("⚙️  Executing matched TaskContracts with metered executor...");
	const guardConfig = {
		warningThreshold: 0.8,
		pauseThreshold: 1.0,
		onExceeded: "pause+escalate",
	};

	let totalModelCalls = 0;
	let totalWallTime = 0;

	for (const { taskContract: tc, match } of matches) {
		console.log(`   ▶ Executing ${tc.id} on ${match.matchedWorkerId}...`);

		// Evaluate guards before execution
		const currentUsage = { modelCalls: totalModelCalls, tokens: totalModelCalls * 100, wallTimeMs: totalWallTime };
		const guardResult = evaluateGuards(contract.budget, guardConfig);

		const exceeded = Object.entries(guardResult).filter(([_, v]) => v.state === "exceeded");
		if (exceeded.length > 0) {
			console.log(`   ⏸ Guard paused execution: ${exceeded.map(([dim, _]) => dim).join(", ")}`);
			continue;
		}
		const warnings = Object.entries(guardResult).filter(([_, v]) => v.state === "warning");
		if (warnings.length > 0) {
			console.log(`   ⚠ Guard warning: ${warnings.map(([dim, _]) => dim).join(", ")}`);
		}

		// Execute with metered executor
		const innerExecutor = {
			execute: async (contract) => {
				await new Promise(r => setTimeout(r, 100)); // Simulate work
				return {
					contractId: contract.id,
					workerNodeId: match.matchedWorkerId,
					status: "completed",
					criteria: contract.acceptanceCriteria.map(c => ({ criterion: c, satisfied: true, evidence: "simulated" })),
					artifacts: [],
					executedAt: new Date().toISOString(),
				};
			},
		};
		const executor = meteredStepExecutor(innerExecutor, bb, match.matchedWorkerId);

		const result = await executor.execute(tc);
		totalModelCalls += 1;
		totalWallTime += 100;
		console.log(`   ✅ ${tc.id} completed on ${match.matchedWorkerId}`);
	}

	console.log();

	// 7. Generate report
	console.log("📊 Generating contractual closeout report...");
	const report = generateReport(contract, {
		usageByContract: (id) => ({
			modelCalls: totalModelCalls,
			tokens: totalModelCalls * 100,
			wallTimeMs: totalWallTime,
			events: interpretation.contracts.length,
			byNode: { "matched-workers": { modelCalls: totalModelCalls, tokens: totalModelCalls * 100, wallTimeMs: totalWallTime, events: interpretation.contracts.length } },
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
						evidence: `Executed on matched worker`,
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

	// 8. Output report
	console.log("\n" + "=".repeat(70));
	console.log("📊 BUSINESS REPORT — Phase 8 Matching Dogfood Closeout");
	console.log("=".repeat(70));
	console.log(`Contract: ${report.contractId}`);
	console.log(`Generated: ${report.generatedAt}`);
	if (report.summary) {
		console.log(`\nCompletion: ${report.summary.completionPercent}% (${report.summary.deliveredDeliverables}/${report.summary.totalDeliverables})`);
		console.log(`Budget Health: ${report.summary.budgetHealth}`);
		console.log(`SLA Health: ${report.summary.slaHealth}`);
	}

	console.log("\n" + "-".repeat(70));
	console.log("📋 TECHNICAL REPORT — Matching Results");
	console.log("-".repeat(70));
	if (report.deliverables) {
		for (const d of report.deliverables) {
			console.log(`\n  ${d.id}: ${d.title}`);
			console.log(`  Status: ${d.status}`);
			for (const a of d.acceptance) {
				console.log(`  - ${a.kind}: ${a.assert}`);
			}
		}
	}

	console.log("\n" + "-".repeat(70));
	console.log("🎯 MATCHING RESULTS");
	console.log("-".repeat(70));
	for (const { taskContract: tc, match } of matches) {
		console.log(`\n  ${tc.id} → ${match.matchedWorkerId}`);
		console.log(`  Score: ${match.score.toFixed(2)} | Matched: ${match.matchedSkills.join(", ")}`);
		if (match.missingSkills.length > 0) {
			console.log(`  Missing: ${match.missingSkills.join(", ")}`);
		}
	}

	console.log("\n" + "-".repeat(70));
	console.log("💰 BUDGET USAGE");
	console.log("-".repeat(70));
	console.log(`Model Calls: ${report.budgetUsage.modelCalls.measured}/${report.budgetUsage.modelCalls.limit} (${report.budgetUsage.modelCalls.percent}%)`);
	console.log(`Tokens: ${report.budgetUsage.tokens.measured}/${report.budgetUsage.tokens.limit} (${report.budgetUsage.tokens.percent}%)`);
	console.log(`Wall Time: ${(report.budgetUsage.wallTime.measured / 1000).toFixed(1)}s / ${(report.budgetUsage.wallTime.limit / 1000).toFixed(1)}s (${report.budgetUsage.wallTime.percent}%)`);

	console.log("\n" + "-".repeat(70));
	console.log("🛡️  SLA STATUS");
	console.log("-".repeat(70));
	console.log(`Overall: ${report.slaStatus.overall}`);
	for (const gate of report.slaStatus.gates) {
		console.log(`  ${gate.id} (${gate.kind}): ${gate.state} - ${gate.evidence}`);
	}

	console.log("\n✅ Phase 8 Dogfood Complete — Matching by microhabilidad DEMOSTRADO!");
}

main().catch(err => {
	console.error("❌ Dogfood failed:", err);
	process.exit(1);
});