import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync, readFileSync, rmSync } from "fs";
import { join } from "path";
import { spawnSync } from "child_process";

const DOGFOOD_SCRIPT = join(process.cwd(), "scripts", "phase8-dogfood-final.mjs");
const BLACKBOARD_DIR = join(process.cwd(), "blackboard-phase8-dogfood");

describe("Phase 8 Dogfood Final — Skill-based Matching Dogfood", () => {
	beforeEach(() => {
		if (existsSync(BLACKBOARD_DIR)) {
			rmSync(BLACKBOARD_DIR, { recursive: true, force: true });
		}
	});

	afterEach(() => {
		if (existsSync(BLACKBOARD_DIR)) {
			rmSync(BLACKBOARD_DIR, { recursive: true, force: true });
		}
	});

	it("should execute dogfood script end-to-end and produce complete report", async () => {
		const result = spawnSync("npx", ["tsx", DOGFOOD_SCRIPT], {
			cwd: process.cwd(),
			encoding: "utf8",
			timeout: 60000,
		});

		// Should succeed
		expect(result.status).toBe(0);
		expect(result.stderr).toBe("");

		const output = result.stdout;

		// Verify key output sections
		expect(output).toContain("Phase 8 Dogfood Complete");
		expect(output).toContain("Contract:");
		expect(output).toContain("BUDGET USAGE");
		expect(output).toContain("BUSINESS REPORT");
		expect(output).toContain("TECHNICAL REPORT");
		expect(output).toContain("BUDGET USAGE");
		expect(output).toContain("SLA STATUS");
		expect(output).toContain("MATCHING RESULTS");

		// Check blackboard file created
		const blackboardPath = join(BLACKBOARD_DIR, "blackboard.json");
		expect(existsSync(blackboardPath)).toBe(true);

		const blackboard = JSON.parse(readFileSync(blackboardPath, "utf8"));
		expect(blackboard.version).toBe(5);
		expect(blackboard.contracts).toBeDefined();
		expect(blackboard.contracts.length).toBeGreaterThan(0);
		expect(blackboard.usage).toBeDefined();

		// Verify usage captured
		const contractUsage = Object.values(blackboard.usage)[0];
		expect(contractUsage.modelCalls).toBeGreaterThan(0);
		expect(contractUsage.wallTimeMs).toBeGreaterThan(0);
	}, 60000);
});