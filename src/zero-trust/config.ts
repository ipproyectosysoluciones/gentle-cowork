/**
 * Zero-Trust Configuration
 * Centralized configuration for zero-trust security features.
 */

export interface ZeroTrustConfig {
	/** Enable mTLS for all WebSocket connections */
	mtls: {
		enabled: boolean;
		/** Port for mTLS server (default: 4322) */
		port: number;
		/** Path to CA certificate */
		caCertPath?: string;
		/** Path to server certificate */
		certPath?: string;
		/** Path to server private key */
		keyPath?: string;
	};
	
	/** Allowlist configuration */
	allowlist: {
		/** Path to allowlist JSON file */
		filePath: string;
		/** Enable atomic writes (temp + rename) */
		atomicWrites: boolean;
	};
	
	/** Role permissions attestation */
	roleAttestation: {
		/** Enable Ed25519 attestation for role permissions */
		enabled: boolean;
		/** Path to Ed25519 private key for signing */
		privateKeyPath?: string;
		/** Path to Ed25519 public key for verification */
		publicKeyPath?: string;
	};
	
	/** WebSocket replay protection */
	replayProtection: {
		enabled: boolean;
		/** Maximum age of nonce in milliseconds */
		maxNonceAgeMs: number;
	};
}

/** Default configuration */
export const DEFAULT_ZERO_TRUST_CONFIG: ZeroTrustConfig = {
	mtls: {
		enabled: true,  // mTLS enabled by default
		port: 4322,
	},
	allowlist: {
		filePath: "./allowlist.json",
		atomicWrites: true,
	},
	roleAttestation: {
		enabled: true,
	},
	replayProtection: {
		enabled: true,
		maxNonceAgeMs: 60_000, // 60 seconds
	},
};

/**
 * Load configuration from environment variables with defaults.
 */
export function loadZeroTrustConfig(): typeof DEFAULT_ZERO_TRUST_CONFIG {
	return {
		mtls: {
			enabled: process.env.ZT_MTLS_ENABLED !== "false",
			port: parseInt(process.env.ZT_MTLS_PORT || "4322", 10),
			caCertPath: process.env.ZT_CA_CERT_PATH,
			certPath: process.env.ZT_CERT_PATH,
			keyPath: process.env.ZT_KEY_PATH,
		},
		allowlist: {
			filePath: process.env.ZT_ALLOWLIST_PATH || "./allowlist.json",
			atomicWrites: process.env.ZT_ALLOWLIST_ATOMIC !== "false",
		},
		roleAttestation: {
			enabled: process.env.ZT_ROLE_ATTESTATION !== "false",
			privateKeyPath: process.env.ZT_ATTESTATION_PRIVATE_KEY_PATH,
			publicKeyPath: process.env.ZT_ATTESTATION_PUBLIC_KEY_PATH,
		},
		replayProtection: {
			enabled: process.env.ZT_REPLAY_PROTECTION !== "false",
			maxNonceAgeMs: parseInt(process.env.ZT_REPLAY_MAX_AGE_MS || "60000", 10),
		},
	};
}