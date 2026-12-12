# intent-hash-verifier

**Provider-neutral `intent_hash` verifier for x402 pre-settle clearance.**

A zero-dependency TypeScript library that computes and verifies the x402 `intent_hash` — a recomputable SHA-256 commitment over canonicalised payment-intent fields (JCS RFC 8785, integer minor-units, CAIP identifiers).

Reference vectors: [Shxnque/x402-intent-hash-vectors](https://github.com/Shxnque/x402-intent-hash-vectors)  
Source thread: [x402-foundation/x402#3506](https://github.com/x402-foundation/x402/issues/3506)  
Router context: [Merit-Systems/agentcash-router#336](https://github.com/Merit-Systems/agentcash-router/issues/336)

## Usage

```ts
import { computeIntentHash, verify } from './verify.js';

const intent = {
  schema_version: "1",
  chain: "eip155:8453",
  asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  amount: 1500000,
  payer: "eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111",
  payee: "eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC",
  nonce: 7,
  expiry: 1789730000
};

// Compute the intent_hash
const hash = computeIntentHash(intent);
// → "b84330213309a9b9aa707e177d521155e722806f43897337c82b5ebf81f0b02c"

// Verify against an expected hash
const { valid, computedHash } = verify(intent, hash);
// → { valid: true, computedHash: "b8433..." }
```

## Router Plugin Pattern

The `verify` function is designed for use in an `onBeforeSettle` hook:

```ts
import { verify } from './verify.js';

async function onBeforeSettle(ctx, payment) {
  const intent = {
    schema_version: "1",
    chain: payment.chain,
    asset: payment.asset,
    amount: payment.amountMinorUnits,
    payer: payment.payer,
    payee: ctx.actor,
    nonce: payment.nonce,
    expiry: payment.expiry
  };

  const { valid, computedHash } = verify(intent, payment.intentHash);
  if (!valid) {
    return { abort: true, reason: `intent_hash mismatch: expected ${computedHash}, got ${payment.intentHash}` };
  }
  // Proceed with settlement
}
```

## Running the vectors

```bash
node run-vectors.js
```

This runs all vectors from Shxnque's x402-intent-hash-vectors and reports PASS/FAIL for each.

## Design

- **Zero external dependencies** — only `node:crypto`.
- **Byte-for-byte compatible** with [Shxnque's Python reference](https://github.com/Shxnque/x402-intent-hash-vectors/blob/main/verify.py).
- **Fail-closed**: invalid intents (bad amount, wrong CAIP format, unknown fields) throw `IntentError` before hashing.
- **Canonicalisation**: JCS (RFC 8785), keys sorted by Unicode code point, integer minor-units only.
