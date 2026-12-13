// Run all vectors from Shxnque/x402-intent-hash-vectors through verify.js
// Reports PASS/FAIL for each, exits non-zero on any failure.

import { computeIntentHash, validateIntent, IntentError, verify } from "./verify.js";

// Inline vectors: all 11 from Shxnque/x402-intent-hash-vectors vectors.json
const vectors = [
  {
    name: "V1-baseline-base-usdc",
    equivalence_class: "canon-A",
    intent: {
      schema_version: "1",
      chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 1500000,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7,
      expiry: 1789730000
    },
    expect: { result: "valid", intent_hash: "b84330213309a9b9aa707e177d521155e722806f43897337c82b5ebf81f0b02c" }
  },
  {
    name: "V2-canonical-reorder-equals-V1",
    equivalence_class: "canon-A",
    intent: {
      expiry: 1789730000,
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      amount: 1500000,
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      chain: "eip155:8453",
      nonce: 7,
      schema_version: "1"
    },
    expect: { result: "valid", intent_hash: "b84330213309a9b9aa707e177d521155e722806f43897337c82b5ebf81f0b02c" }
  },
  {
    name: "V3-different-amount-different-hash",
    intent: {
      schema_version: "1",
      chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 2500000,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7,
      expiry: 1789730000
    },
    expect: { result: "valid", intent_hash: "68765b897b787dcea6aea2d70499f7802c09ebbc7d76012c46fcf129fe37cc73" }
  },
  // Negative vectors
  {
    name: "N1-amount-float-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 1.5,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000
    },
    expect: { result: "reject", reason: "amount must be integer" }
  },
  {
    name: "N2-amount-decimal-string-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: "1500000",
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000
    },
    expect: { result: "reject", reason: "amount must be integer" }
  },
  {
    name: "N3-amount-negative-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: -100,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000
    },
    expect: { result: "reject", reason: "amount must be positive" }
  },
  {
    name: "N4-chain-not-caip2-rejected",
    intent: {
      schema_version: "1", chain: "base",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 1500000,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000
    },
    expect: { result: "reject", reason: "CAIP-2" }
  },
  {
    name: "N5-cross-chain-asset-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:1/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 1500000,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000
    },
    expect: { result: "reject", reason: "chain component must equal" }
  },
  {
    name: "N6-missing-field-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 1500000,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7
      // missing expiry
    },
    expect: { result: "reject", reason: "missing required field" }
  },
  {
    name: "N7-unknown-field-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: 1500000,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000,
      memo: "pay for api call"  // unknown field
    },
    expect: { result: "reject", reason: "unknown field" }
  },
  {
    name: "N8-amount-bool-rejected",
    intent: {
      schema_version: "1", chain: "eip155:8453",
      asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amount: true,
      payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
      payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
      nonce: 7, expiry: 1789730000
    },
    expect: { result: "reject", reason: "amount must be integer" }
  }
];

let passed = 0;
let failed = 0;

for (const v of vectors) {
  const expectedValid = v.expect.result === "valid";

  if (expectedValid) {
    try {
      const hash = computeIntentHash(v.intent);
      if (hash === v.expect.intent_hash) {
        console.log(`PASS  ${v.name} → ${hash}`);
        passed++;
      } else {
        console.log(`FAIL  ${v.name}: expected ${v.expect.intent_hash}, got ${hash}`);
        failed++;
      }
    } catch (e) {
      console.log(`FAIL  ${v.name}: unexpected exception: ${e.message}`);
      failed++;
    }
  } else {
    // Negative vector: should throw
    try {
      computeIntentHash(v.intent);
      console.log(`FAIL  ${v.name}: expected rejection but got hash`);
      failed++;
    } catch (e) {
      if (e instanceof IntentError && e.message.includes(v.expect.reason)) {
        console.log(`PASS  ${v.name} → rejected (${e.message})`);
        passed++;
      } else {
        console.log(`FAIL  ${v.name}: expected IntentError containing "${v.expect.reason}", got ${e}`);
        failed++;
      }
    }
  }
}

// Also test the verify() wrapper function
console.log("\n--- verify() wrapper ---");

// Test 1: matching hashes
const intent1 = {
  schema_version: "1", chain: "eip155:8453",
  asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  amount: 1500000,
  payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
  payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
  nonce: 7, expiry: 1789730000
};
const v1 = verify(intent1, "b84330213309a9b9aa707e177d521155e722806f43897337c82b5ebf81f0b02c");
if (v1.valid) { console.log("PASS  verify(): matching hashes"); passed++; }
else { console.log(`FAIL  verify(): expected valid, got ${JSON.stringify(v1)}`); failed++; }

// Test 2: mismatched hashes
const v2 = verify(intent1, "0000000000000000000000000000000000000000000000000000000000000000");
if (!v2.valid && v2.computedHash) { console.log("PASS  verify(): mismatched hashes"); passed++; }
else { console.log(`FAIL  verify(): expected invalid, got ${JSON.stringify(v2)}`); failed++; }

// Test 3: invalid intent
const v3 = verify({ ...intent1, amount: -5 }, "");
if (!v3.valid && v3.error) { console.log("PASS  verify(): invalid intent"); passed++; }
else { console.log(`FAIL  verify(): expected error, got ${JSON.stringify(v3)}`); failed++; }

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
