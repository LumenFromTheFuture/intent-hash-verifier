// Provider-neutral `intent_hash` verifier for x402 pre-settle intent clearance.
// Byte-for-byte compatible with Shxnque/x402-intent-hash-vectors verify.py / verify.mjs
// Source: https://github.com/x402-foundation/x402/issues/3506
// Zero external deps. Deterministic.

import { createHash } from "node:crypto";

const SCHEMA_VERSION = "1";

// ---- field grammar (validated BEFORE hashing; invalid intent => no hash) ----
const CAIP2 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/;
const CAIP10 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}:[-.%a-zA-Z0-9]{1,128}$/;
const CAIP19 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}\/[-a-z0-9]{3,8}:[-.%a-zA-Z0-9]{1,128}$/;

const REQUIRED = ["schema_version", "chain", "asset", "amount", "payer", "payee", "nonce", "expiry"];

export class IntentError extends Error {
  constructor(msg) {
    super(msg);
    this.name = "IntentError";
  }
}

// ---- JCS (RFC 8785) profile for our value space ----
// Object keys sorted by Unicode code point; no insignificant whitespace;
// integers emitted without exponent. Floats are rejected upstream.

function canonicalize(v) {
  if (v === null || v === undefined) {
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) {
    return "[" + v.map(canonicalize).join(",") + "]";
  }
  if (typeof v === "object") {
    const keys = Object.keys(v).sort((a, b) => {
      if (a < b) return -1;
      if (a > b) return 1;
      return 0;
    });
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(v[k])).join(",") + "}";
  }
  if (typeof v === "string") {
    return JSON.stringify(v);
  }
  if (typeof v === "number" && Number.isInteger(v)) {
    // RFC 8785: integers serialised as decimal with no exponent/trailing dot
    return v.toString();
  }
  if (typeof v === "boolean") {
    return v ? "true" : "false";
  }
  return JSON.stringify(v);
}

const isInt = (n) => typeof n === "number" && Number.isInteger(n);

export function validateIntent(x) {
  // Check required fields
  for (const f of REQUIRED) {
    if (!(f in x)) throw new IntentError(`missing required field: ${f}`);
  }
  // Reject unknown fields
  for (const k of Object.keys(x)) {
    if (!REQUIRED.includes(k)) throw new IntentError(`unknown field not permitted: ${k}`);
  }
  // schema_version
  if (x.schema_version !== SCHEMA_VERSION) {
    throw new IntentError("schema_version must be '1'");
  }
  // amount MUST be integer minor-units. Reject bool, float, decimal-string.
  if (typeof x.amount === "boolean" || !isInt(x.amount)) {
    throw new IntentError("amount must be integer minor-units; no floats/strings/decimals");
  }
  if (x.amount <= 0) {
    throw new IntentError("amount must be a positive integer of minor-units");
  }
  // nonce
  if (typeof x.nonce === "boolean" || !isInt(x.nonce) || x.nonce < 0) {
    throw new IntentError("nonce must be a non-negative integer");
  }
  // expiry
  if (typeof x.expiry === "boolean" || !isInt(x.expiry) || x.expiry <= 0) {
    throw new IntentError("expiry must be a positive unix-seconds integer");
  }
  // CAIP format checks
  if (!CAIP2.test(String(x.chain))) {
    throw new IntentError("chain must be a CAIP-2 id (e.g. eip155:8453)");
  }
  if (!CAIP19.test(String(x.asset))) {
    throw new IntentError("asset must be a CAIP-19 id");
  }
  if (!CAIP10.test(String(x.payer))) {
    throw new IntentError("payer must be a CAIP-10 account id");
  }
  if (!CAIP10.test(String(x.payee))) {
    throw new IntentError("payee must be a CAIP-10 account id");
  }
  // Asset chain-namespace must equal declared chain (no cross-chain smuggling)
  if (String(x.asset).split("/", 1)[0] !== String(x.chain)) {
    throw new IntentError("asset CAIP-19 chain component must equal the declared CAIP-2 chain");
  }
}

export function computeIntentHash(intent) {
  validateIntent(intent);
  const canonical = canonicalize(intent);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

/**
 * Verify that the intent produces the expected intent_hash.
 * Returns { valid: boolean, computedHash: string }.
 * If the intent is invalid (IntentError), returns { valid: false, computedHash: null, error: string }.
 */
export function verify(intent, expectedHash) {
  try {
    const computedHash = computeIntentHash(intent);
    return { valid: computedHash === expectedHash, computedHash };
  } catch (e) {
    if (e instanceof IntentError) {
      return { valid: false, computedHash: null, error: e.message };
    }
    throw e;
  }
}
