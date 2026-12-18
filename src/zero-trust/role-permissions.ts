/**
 * T5.7 Zero-Trust - Per-Role Permissions Implementation
 *
 * Defines what message types each role is allowed to send/receive.
 */

import { 
  type RegisterWorker, 
  type AssignStep, 
  type StepResult, 
  type Heartbeat,
  type LeaseRequest,
  type LeaseGrant,
  type LeaseRelease,
  type WelcomeMessage,
  type ErrorMessage
} from "../ws/protocol.ts";
import { timingSafeEqual, randomBytes } from "node:crypto";
import { ed25519SignString, ed25519VerifyString, generateEd25519KeyPairBase64, loadEd25519PrivateKey, loadEd25519PublicKey } from "./crypto.ts";

/**
 * Define what message types each role is allowed to SEND
 */
export const RoleSendPermissions: Record<string, string[]> = {
  "planner": [
    "welcome",           // System messages
    "error",             // System messages
    "assign_step"        // Planner can assign steps
  ],
  "implementer": [
    "welcome",           // System messages
    "error",             // System messages
    "step_result",       // Implementer can report results
    "heartbeat",         // Implementer can send heartbeats
    "lease_request",     // Implementer can request leases
    "lease_release"      // Implementer can release leases
  ],
  "worker": [
    "welcome",           // System messages
    "error",             // System messages
    "step_result",       // Worker can report results
    "heartbeat",         // Worker can send heartbeats
    "lease_request",     // Worker can request leases
    "lease_release"      // Worker can release leases
  ],
  "verifier": [
    "welcome",           // System messages
    "error",             // System messages
    // Verifier doesn't typically send messages in this flow
    // They receive step results and send verdicts
  ]
};

/**
 * Define what message types each role is allowed to RECEIVE
 */
export const RoleReceivePermissions: Record<string, string[]> = {
  "planner": [
    "welcome",           // System messages
    "error",             // System messages
    "step_result",       // Planner can receive step results (to verify completion)
    "heartbeat",         // Planner can receive heartbeats
    "lease_grant"        // Planner can receive lease grants
  ],
  "implementer": [
    "welcome",           // System messages
    "error",             // System messages
    "assign_step",       // Implementer can receive assignments
    "heartbeat",         // Implementer can receive heartbeats
    "lease_grant"        // Implementer can receive lease grants
  ],
  "worker": [
    "welcome",           // System messages
    "error",             // System messages
    "assign_step",       // Worker can receive assignments
    "heartbeat",         // Worker can receive heartbeats
    "lease_grant"        // Worker can receive lease grants
  ],
  "verifier": [
    "welcome",           // System messages
    "error",             // System messages
    "step_result",       // Verifier can receive step results to make verdicts
    "heartbeat"          // Verifier can receive heartbeats
  ]
};

/**
 * Check if a role is allowed to send a specific message type
 */
export function canSendRole(role: string, messageType: string): boolean {
  const allowedTypes = RoleSendPermissions[role] || [];
  return allowedTypes.includes(messageType);
}

/**
 * Check if a role is allowed to receive a specific message type
 */
export function canReceiveRole(role: string, messageType: string): boolean {
  const allowedTypes = RoleReceivePermissions[role] || [];
  return allowedTypes.includes(messageType);
}

/**
 * Validate that a worker with given role is allowed to send a message
 */
export function validateRoleSend(role: string, messageType: string): { allowed: boolean; reason?: string } {
  if (!canSendRole(role, messageType)) {
    return {
      allowed: false,
      reason: `Role '${role}' is not authorized to send message type '${messageType}'`
    };
  }
  return { allowed: true };
}

/**
 * Validate that a worker with given role is allowed to receive a message
 */
export function validateRoleReceive(role: string, messageType: string): { allowed: boolean; reason?: string } {
  if (!canReceiveRole(role, messageType)) {
    return {
      allowed: false,
      reason: `Role '${role}' is not authorized to receive message type '${messageType}'`
    };
  }
  return { allowed: true };
}


/** Ed25519 key pair for attestation (loaded from config or generated). */
let attestationKeyPair: { privateKey: any; publicKey: any } | null = null;

/** Initialize attestation keys from config or generate new ones. */
function initAttestationKeys(): void {
  if (attestationKeyPair) return;
  
  const privateKeyB64 = process.env.ROLE_ATTESTATION_PRIVATE_KEY;
  const publicKeyB64 = process.env.ROLE_ATTESTATION_PUBLIC_KEY;
  
  if (privateKeyB64 && publicKeyB64) {
    const { loadEd25519PrivateKey, loadEd25519PublicKey } = require("./crypto.ts");
    const privateKey = loadEd25519PrivateKey(Buffer.from(privateKeyB64, "base64"));
    const publicKey = loadEd25519PublicKey(Buffer.from(publicKeyB64, "base64"));
    attestationKeyPair = { privateKey, publicKey };
  } else {
    // Generate new key pair for this session
    const { generateEd25519KeyPair } = require("./crypto.ts");
    const keyPair = generateEd25519KeyPair();
    const { loadEd25519PrivateKey, loadEd25519PublicKey } = require("./crypto.ts");
    const privateKey = loadEd25519PrivateKey(Buffer.from(keyPair.privateKey));
    const publicKey = loadEd25519PublicKey(Buffer.from(keyPair.publicKey));
    attestationKeyPair = { privateKey, publicKey };
    
    // Log the keys for config (in production, store these securely)
    console.log(`[ATTESTATION] Generated new Ed25519 key pair`);
    console.log(`  Public Key (base64): ${Buffer.from(keyPair.publicKey).toString("base64")}`);
    console.log(`  Private Key (base64): ${Buffer.from(keyPair.privateKey).toString("base64")}`);
  }
}

/** Ensure attestation keys are initialized */
function ensureAttestationKeys(): void {
  if (!attestationKeyPair) {
    initAttestationKeys();
  }
}

/** Generates an Ed25519 attestation for a role permission check. */
export function createAttestation(role: string, messageType: string, allowed: boolean): string {
  ensureAttestationKeys();
  const payload = `${role}:${messageType}:${allowed}:${Date.now()}`;
  const { ed25519SignString } = require("./crypto.ts");
  const signature = ed25519SignString(attestationKeyPair!.privateKey, payload);
  return Buffer.from(signature).toString("base64");
}

/** Verifies an Ed25519 attestation for a role permission check. */
export function verifyAttestation(role: string, messageType: string, allowed: boolean, attestation: string, maxAgeMs = 60_000): boolean {
  try {
    ensureAttestationKeys();
    const payload = `${role}:${messageType}:${allowed}:${Date.now()}`;
    const { ed25519VerifyString } = require("./crypto.ts");
    const signature = Buffer.from(attestation, "base64");
    return ed25519VerifyString(attestationKeyPair!.publicKey, payload, signature);
  } catch {
    return false;
  }
}

/** Validates role send with attestation. */
export function validateRoleSendWithAttestation(
  role: string, 
  messageType: string, 
  attestation?: string
): { allowed: boolean; reason?: string; attestation?: string } {
  const result = validateRoleSend(role, messageType);
  if (!result.allowed) return result;
  
  const attest = createAttestation(role, messageType, true);
  if (attestation && !verifyAttestation(role, messageType, true, attestation)) {
    return { allowed: false, reason: "Invalid attestation" };
  }
  return { ...result, attestation: attest };
}

/** Validates role receive with attestation. */
export function validateRoleReceiveWithAttestation(
  role: string, 
  messageType: string, 
  attestation?: string
): { allowed: boolean; reason?: string; attestation?: string } {
  const result = validateRoleReceive(role, messageType);
  if (!result.allowed) return result;
  
  const attest = createAttestation(role, messageType, true);
  if (attestation && !verifyAttestation(role, messageType, true, attestation)) {
    return { allowed: false, reason: "Invalid attestation" };
  }
  return { ...result, attestation: attest };
}