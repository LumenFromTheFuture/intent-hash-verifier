// Provider-neutral intent_hash verifier for the flat v1 payment-intent profile.
import { createHash } from "node:crypto";
import { types } from "node:util";

const CAIP2 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/;
const CAIP10 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}:[-.%a-zA-Z0-9]{1,128}$/;
const CAIP19 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}\/[-a-z0-9]{3,8}:[-.%a-zA-Z0-9]{1,128}$/;
const FIELDS = ["schema_version", "chain", "asset", "amount", "payer", "payee", "nonce", "expiry"].sort();

export class IntentError extends Error {
  constructor(msg) {
    super(msg);
    this.name = "IntentError";
  }
}

function snapshot(intent) {
  // Reject proxies before any inspection that could run a trap or throw on revocation.
  if (intent === null || typeof intent !== "object" || types.isProxy(intent) || Array.isArray(intent)) {
    throw new IntentError("intent must be a plain record");
  }
  const proto = Object.getPrototypeOf(intent);
  if (proto !== Object.prototype && proto !== null) {
    throw new IntentError("intent must be a plain record");
  }

  // Never invoke getters or read the caller's record again during serialization.
  const x = Object.create(null);
  for (const key of FIELDS) {
    const d = Object.getOwnPropertyDescriptor(intent, key);
    if (!d) throw new IntentError(`missing required field: ${key}`);
    if (!d.enumerable || !Object.hasOwn(d, "value")) {
      throw new IntentError(`${key} must be an enumerable data property`);
    }
    x[key] = d.value;
  }
  // All required names are present, so any additional key (including a symbol) is invalid.
  if (Reflect.ownKeys(intent).length !== FIELDS.length) {
    throw new IntentError("unknown field not permitted");
  }
  return x;
}

function validatedSnapshot(intent) {
  const x = snapshot(intent);
  if (x.schema_version !== "1") {
    throw new IntentError("schema_version must be '1'");
  }
  if (!Number.isSafeInteger(x.amount)) {
    throw new IntentError("amount must be integer minor-units in the safe integer range");
  }
  if (x.amount <= 0) {
    throw new IntentError("amount must be positive");
  }
  if (!Number.isSafeInteger(x.nonce) || x.nonce < 0) {
    throw new IntentError("nonce must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(x.expiry) || x.expiry <= 0) {
    throw new IntentError("expiry must be a positive safe integer in Unix seconds");
  }
  if (typeof x.chain !== "string" || !CAIP2.test(x.chain)) {
    throw new IntentError("chain must be a CAIP-2 id (e.g. eip155:8453)");
  }
  if (typeof x.asset !== "string" || !CAIP19.test(x.asset)) {
    throw new IntentError("asset must be a CAIP-19 asset type");
  }
  if (typeof x.payer !== "string" || !CAIP10.test(x.payer)) {
    throw new IntentError("payer must be a CAIP-10 account id");
  }
  if (typeof x.payee !== "string" || !CAIP10.test(x.payee)) {
    throw new IntentError("payee must be a CAIP-10 account id");
  }
  if (x.asset.split("/", 1)[0] !== x.chain) {
    throw new IntentError("asset CAIP-19 chain component must equal the declared CAIP-2 chain");
  }
  return x;
}

export function validateIntent(intent) {
  validatedSnapshot(intent);
}

export function computeIntentHash(intent) {
  // Flat profile: sorted, non-index ASCII keys and only strings or safe integers.
  // The null-prototype snapshot cannot inherit a toJSON method.
  const canonical = JSON.stringify(validatedSnapshot(intent));
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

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
