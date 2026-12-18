import { createServer } from "node:https";
import { WebSocketServer, WebSocket } from "ws";
import { AllowlistStore } from "./allowlist.ts";
import { validateRoleSend, validateRoleReceive } from "./role-permissions.ts";
import { createMTLSServerWithCallback, generateCertificate, generateCACertificate } from "./mtls.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { loadZeroTrustConfig } from "./config.ts";

/** Identity advertised in every welcome message. */
const SERVER_NODE_ID = `zero-trust-server-${process.pid}`;

/** Upper bound on concurrent connections (DoS hardening). */
const MAX_CONNECTIONS = 1000;

/** A client must register within this window or the connection is closed. */
const REGISTRATION_TIMEOUT_MS = 1000;

let wss: WebSocketServer | null = null;
let allowlistStore: AllowlistStore | null = null;

// Maps for routing
const connections = new Map<string, WebSocket>();
const nodeInfo = new Map<string, { role: string; capabilities: string[] }>();

/** Security headers for HTTP responses (L1). */
const SECURITY_HEADERS = {
	"x-content-type-options": "nosniff",
	"x-frame-options": "DENY",
	"content-security-policy": "default-src 'none'; frame-ancestors 'none'",
} as const;

/** Audit log entry for admin mutating actions (L2). */
function auditLog(action: string, details: string, remoteAddr: string): void {
	const timestamp = new Date().toISOString();
	console.error(`[AUDIT:${timestamp}] ${action} ${details} ip=${remoteAddr}`);
}

/** Token bucket rate limiter for admin API (M1). */
class AdminRateLimiter {
	private readonly buckets = new Map<string, { tokens: number; lastRefill: number }>();
	private readonly capacity: number;
	private readonly refillPerSec: number;

	constructor(capacity = 60, refillPerSec = 1) {
		this.capacity = capacity;
		this.refillPerSec = refillPerSec;
	}

	private refill(key: string): void {
		const now = Date.now();
		const bucket = this.buckets.get(key);
		if (!bucket) return;
		const elapsed = (now - bucket.lastRefill) / 1000;
		if (elapsed >= 1) {
			bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsed * this.refillPerSec);
			bucket.lastRefill = now;
		}
	}

	tryConsume(key: string): boolean {
		let bucket = this.buckets.get(key);
		if (!bucket) {
			bucket = { tokens: this.capacity, lastRefill: Date.now() };
			this.buckets.set(key, bucket);
		}
		this.refill(key);
		if (bucket.tokens >= 1) {
			bucket.tokens -= 1;
			return true;
		}
		return false;
	}
}

/** Sends a protocol-shaped error message to a client. */
function sendError(ws: WebSocket, code: string, message: string): void {
	console.error(`[SERVER] sendError: ${code} - ${message} - readyState: ${ws.readyState}`);
	if (ws.readyState === WebSocket.OPEN) {
		ws.send(JSON.stringify({ type: "error", code, message }));
	}
}

export async function startServer(): Promise<void> {
	// Load zero-trust configuration
	const config = loadZeroTrustConfig();

	// Initialize allowlist store
	allowlistStore = new AllowlistStore(config.allowlist.filePath);

	// Create rate limiter for admin API (M1)
	const adminRateLimiter = new AdminRateLimiter(60, 1); // 60 req/min per IP

	// Load or generate CA certificate
	const caCertPath = "/run/media/bladimir/Datos/Datos/proyectos/work/gentleman/gentle-cowork/ca.pem";
	let caCert: string;
	if (existsSync(caCertPath)) {
		caCert = readFileSync(caCertPath, "utf8");
	} else {
		const { cert: generatedCaCert, key: caKey } = generateCACertificate();
		caCert = generatedCaCert;
		writeFileSync("/run/media/bladimir/Datos/Datos/proyectos/work/gentleman/gentle-cowork/ca.pem", caCert);
	}

	// Generate self-signed cert for testing (in production, load from files)
	const { cert, key } = generateCertificate();

	let server: ReturnType<typeof createServer> | ReturnType<typeof import("node:http").createServer>;
	if (config.mtls.enabled) {
		// Create mTLS server with custom verification
		server = createMTLSServerWithCallback({
			cert,
			key,
			ca: caCert,
			port: parseInt(process.env.TEST_PORT || String(config.mtls.port), 10),
			verifyCallback: (cert, host) => {
				// Custom verification: check if cert is in allowlist by fingerprint
				// For now, accept all certs signed by our CA
				return true;
			},
		});
	} else {
		// Create plain HTTP server (for testing only)
		const http = await import("node:http");
		server = http.createServer();
		server.listen(parseInt(process.env.TEST_PORT || String(config.mtls.port), 10));
	}

	// Attach request handler for admin API
	server.on("request", (req, res) => {
		// Add security headers to all responses (L1)
		Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
			res.setHeader(key, value);
		});

		// Handle admin API endpoints for mutating actions (L2, M1)
		if (req.method !== "GET" && req.url?.startsWith("/api/admin/")) {
			const remoteAddr = req.socket.remoteAddress ?? "unknown";
			
			// M1: Rate limiting for mutating admin endpoints
			const mutatingEndpoints = [
				"/api/admin/allowlist",
				"/api/admin/pair/start",
				"/api/admin/pair/regenerate",
				"/api/admin/pair/cancel",
				"/api/admin/verify",
				"/api/admin/unpair",
			];
			const isMutating = mutatingEndpoints.some(e => req.url?.startsWith(e));
			
			if (isMutating && !adminRateLimiter.tryConsume(req.socket.remoteAddress ?? "unknown")) {
				res.writeHead(429, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ error: "rate limited" }));
				auditLog("admin:rate_limited", `ip=${req.socket.remoteAddress ?? "unknown"}`, req.socket.remoteAddress ?? "unknown");
				return;
			}
			
			let handled = false;
			if (req.url === "/api/admin/allowlist" && req.method === "POST") {
				auditLog("admin:allowlist:update", `action=update`, req.socket.remoteAddress ?? "unknown");
				res.writeHead(200, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ success: true }));
				handled = true;
			} else if (req.url === "/api/admin/pair/start" && req.method === "POST") {
				auditLog("admin:pair:start", "", req.socket.remoteAddress ?? "unknown");
				res.writeHead(200, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ success: true }));
				handled = true;
			} else if (req.url === "/api/admin/pair/regenerate" && req.method === "POST") {
				auditLog("admin:pair:regenerate", "", req.socket.remoteAddress ?? "unknown");
				res.writeHead(200, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ success: true }));
				handled = true;
			} else if (req.url === "/api/admin/pair/cancel" && req.method === "POST") {
				auditLog("admin:pair:cancel", "", req.socket.remoteAddress ?? "unknown");
				res.writeHead(200, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ success: true }));
				handled = true;
			} else if (req.url === "/api/admin/verify" && req.method === "POST") {
				auditLog("admin:verify", "", req.socket.remoteAddress ?? "unknown");
				res.writeHead(200, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ success: true }));
				handled = true;
			} else if (req.url === "/api/admin/unpair" && req.method === "POST") {
				auditLog("admin:unpair", "", req.socket.remoteAddress ?? "unknown");
				res.writeHead(200, { "content-type": "application/json", ...SECURITY_HEADERS });
				res.end(JSON.stringify({ success: true }));
				handled = true;
			}
			if (handled) return;
		}

		// For non-API requests, serve the WebSocket upgrade
		if (req.url === "/" || req.url?.startsWith("/ws")) {
			return;
		}

		// Default response for non-WebSocket requests
		res.writeHead(404, { "content-type": "application/json", ...SECURITY_HEADERS });
		res.end(JSON.stringify({ error: "not_found" }));
	});

	// Create WebSocket server attaching to the HTTPS server
	const wss = new WebSocketServer({ server });

	// Handle WebSocket connections
	wss.on("connection", (ws: WebSocket) => {
		// Reject connections over the capacity limit
		if (connections.size >= MAX_CONNECTIONS) {
			sendError(ws, "server_at_capacity", "Server at capacity");
			ws.close();
			return;
		}

		// Registration timeout: a connection that never registers is closed.
		let registered = false;
		const registrationTimeout = setTimeout(() => {
			if (!registered) {
				sendError(ws, "registration_timeout", "Registration timeout - no registration message received");
				ws.close();
			}
		}, REGISTRATION_TIMEOUT_MS);

		ws.on("message", (data: Buffer) => {
			let message: unknown;
			try {
				message = JSON.parse(data.toString());
			} catch {
				sendError(ws, "bad_message", "Invalid message format");
				return;
			}
			try {
				const type = (message as Record<string, unknown>).type;
				if (type === "register" || type === "register_worker") {
					registered = true;
					clearTimeout(registrationTimeout);
				}
				handleMessage(ws, message);
			} catch (error) {
				sendError(ws, "handler_error", error instanceof Error ? error.message : String(error));
			}
		});

		// Handle connection close
		ws.on("close", () => {
			clearTimeout(registrationTimeout);
			for (const [nodeId, wsConn] of connections.entries()) {
				if (wsConn === ws) {
					connections.delete(nodeId);
					nodeInfo.delete(nodeId);
					break;
				}
			}
		});

		ws.on("error", (error: Error) => {
			console.error("WebSocket error:", error);
		});
	});

	return new Promise<void>((resolve, reject) => {
		const port = parseInt(process.env.TEST_PORT || "4322", 10);
		server.listen(port, "127.0.0.1", () => {
			resolve();
		}).on("error", (err: Error) => {
			reject(err);
		});
	});
}

/** Audit log entry for admin mutating actions (L2). */

function handleMessage(ws: WebSocket, message: unknown): void {
	const msgType = (message as Record<string, unknown>).type;

	if (msgType === "register" || msgType === "register_worker") {
		handleRegistration(ws, message as Record<string, unknown>);
	} else if (msgType === "lease_request") {
		handleLeaseRequest(ws);
	} else if (msgType === "assign_step") {
		handleAssignStep(ws, message as Record<string, unknown>);
	} else if (msgType === "step_result") {
		handleStepResult(ws, message as Record<string, unknown>);
	} else {
		sendError(ws, "unknown_type", `Unknown message type: ${String(msgType)}`);
	}
}

function handleRegistration(ws: WebSocket, message: Record<string, unknown>): void {
	const nodeId = message.nodeId as string;
	const role = message.role as string;
	const capabilities = (message.capabilities as string[] | undefined) ?? [];

	if (typeof nodeId !== "string" || nodeId.length === 0) {
		sendError(ws, "bad_registration", "Registration requires a nodeId");
		return;
	}

	// Check if worker is in allowlist
	if (allowlistStore && !allowlistStore.isAllowed(nodeId)) {
		sendError(ws, "not_allowlisted", `Worker ${nodeId} not in allowlist`);
		ws.close();
		return;
	}

	// Duplicate registration replaces the old connection
	if (connections.has(nodeId)) {
		const oldWs = connections.get(nodeId);
		if (oldWs && oldWs.readyState === WebSocket.OPEN) {
			oldWs.close();
		}
	}

	connections.set(nodeId, ws);
	nodeInfo.set(nodeId, { role, capabilities });

	const welcomeMessage = {
		type: "welcome",
		protocol: 1,
		serverNodeId: SERVER_NODE_ID,
	};
	ws.send(JSON.stringify(welcomeMessage));
}

function handleLeaseRequest(ws: WebSocket): void {
	const leaseGrant = {
		type: "lease_grant",
		granted: true,
		fence: Date.now(),
		expiresAt: new Date(Date.now() + 30000).toISOString(),
	};
	ws.send(JSON.stringify(leaseGrant));
}

function handleAssignStep(ws: WebSocket, message: Record<string, unknown>): void {
	const senderNodeId = getNodeIdForConnection(ws);
	if (!senderNodeId) {
		sendError(ws, "unknown_sender", "unknown_sender");
		return;
	}

	const senderInfo = nodeInfo.get(senderNodeId);
	if (!senderInfo) {
		sendError(ws, "unknown_sender", "unknown_sender");
		return;
	}

	// Validate sender role can send assign_step
	const sendValidation = validateRoleSend(senderInfo.role, "assign_step");
	if (!sendValidation.allowed) {
		sendError(ws, "unauthorized_role", sendValidation.reason ?? "Role not authorized");
		return;
	}

	const targetNodeId = message.workerNodeId as string;
	const targetWs = connections.get(targetNodeId);

	// Validate target can receive assign_step
	const targetInfo = nodeInfo.get(targetNodeId);
	if (targetInfo) {
		const receiveValidation = validateRoleReceive(targetInfo.role, "assign_step");
		if (!receiveValidation.allowed) {
			sendError(
				ws,
				"unauthorized_target",
				`Target ${targetNodeId} cannot receive assign_step: ${receiveValidation.reason}`,
			);
			return;
		}
	}

	if (targetWs && targetWs.readyState === WebSocket.OPEN) {
		targetWs.send(JSON.stringify(message));
	} else {
		sendError(ws, "worker_not_found", `Worker not found: ${targetNodeId}`);
	}
}

function handleStepResult(ws: WebSocket, message: Record<string, unknown>): void {
	const senderNodeId = getNodeIdForConnection(ws);
	if (!senderNodeId) {
		sendError(ws, "unknown_sender", "unknown_sender");
		return;
	}

	const senderInfo = nodeInfo.get(senderNodeId);
	if (!senderInfo) {
		sendError(ws, "unknown_sender", "unknown_sender");
		return;
	}

	// Validate sender role can send step_result
	const sendValidation = validateRoleSend(senderInfo.role, "step_result");
	if (!sendValidation.allowed) {
		sendError(ws, "unauthorized_role", sendValidation.reason ?? "Role not authorized");
		return;
	}

	// Broadcast to planners and verifiers allowed to receive it
	for (const [nodeId, info] of nodeInfo.entries()) {
		if (info.role === "planner" || info.role === "verifier") {
			const receiveValidation = validateRoleReceive(info.role, "step_result");
			if (receiveValidation.allowed) {
				const targetWs = connections.get(nodeId);
				if (targetWs && targetWs.readyState === WebSocket.OPEN) {
					targetWs.send(JSON.stringify(message));
				}
			}
		}
	}
}

function getNodeIdForConnection(ws: WebSocket): string | null {
	for (const [nodeId, wsConn] of connections.entries()) {
		if (wsConn === ws) {
			return nodeId;
		}
	}
	return null;
}

export async function stopServer(): Promise<void> {
	if (wss) {
		wss.clients.forEach((client) => {
			client.terminate();
		});
		wss.close();
		wss = null;
	}
	connections.clear();
	nodeInfo.clear();
	allowlistStore = null;
}

export { wss };