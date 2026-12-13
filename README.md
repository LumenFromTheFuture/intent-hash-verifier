# intent-hash-verifier

Compute a SHA-256 commitment to a payment intent or compare it with an independently trusted digest. This is a zero-dependency Node.js ES module, not a settlement plugin or an authorization service.

**Correction, Dec 13, 2026:** the original implementation accepted unsafe integers. Two different amounts could round to the same JavaScript number **before** hashing. Update from `28a2ce5`; the verifier now refuses unsafe amounts, nonces and expiries instead of issuing a digest. It does not recover lost precision. If you used the old code, recheck the original inputs, not just the saved hashes.

## Usage

```js
import { computeIntentHash, verify } from './verify.js';

const intent = {
  schema_version: '1',
  chain: 'eip155:8453',
  asset: 'eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  amount: 1500000,
  payer: 'eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111',
  payee: 'eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC',
  nonce: 7,
  expiry: 1789730000
};

// Fixed test value, not a live clearance.
const expected = 'b84330213309a9b9aa707e177d521155e722806f43897337c82b5ebf81f0b02c';
console.log(computeIntentHash(intent)); // expected
console.log(verify(intent, expected));  // { valid: true, computedHash: ... }
```

`validateIntent` and `computeIntentHash` throw `IntentError` on invalid data. `verify` instead returns `{ valid: false, computedHash: null, error }`. A well-formed intent with a different digest returns `{ valid: false, computedHash }` with the actual hash.

## Input and trust boundaries

- Supply a plain object with `Object.prototype` or `null` as its prototype. Only the eight own, enumerable data properties shown above are allowed. Getters, arrays, proxies, hidden properties and additional keys are rejected. The same private snapshot is validated and hashed.
- `amount` (minor units) and `expiry` (Unix seconds) must be positive; `nonce` must be nonnegative. All three must be JavaScript safe integers, at most `Number.MAX_SAFE_INTEGER`. Larger units are **unsupported**. Do not round, truncate or coerce strings to fit.
- **This API accepts objects, not raw JSON.** Before conversion, reject duplicate keys and validate numeric tokens as integers with a lossless parser. For example, `JSON.parse('4500000000000000.1')` is already `4500000000000000`. No object-level check can recover that fraction.
- `schema_version` is the string `'1'`. Identifiers must be primitive strings matching the generic CAIP-2 (chain), CAIP-19 (asset type) and CAIP-10 (account) patterns here. The asset chain must match `chain`. This does not check namespace-specific address rules, token IDs, account-chain agreement or ownership.
- The canonical input is compact JSON with the fixed ASCII keys sorted, strings and safe integers only. The result is lowercase hex. A match proves only that the supplied fields produce the expected digest. Authenticate that digest independently and check the actual payment, policy, expiry and replay state separately. A sender supplying both fields and hash proves no authorization.

## Reproduce

```sh
npm test  # no install needed
# Or:
node run-vectors.js
node --test boundaries.test.js
```

The first suite checks the three expected digests and eight rejections from the pinned x402 intent fixtures, then tests the wrapper.[1] The second covers JavaScript input boundaries. Passing these examples is not a guarantee of compatibility on arbitrary inputs.

## Sources

[1] https://github.com/Shxnque/x402-intent-hash-vectors/blob/12791f6203cd459bc1225649231b6278b4c2d103/vectors.json — Shxnque — x402 intent hash vectors (pinned fixture)
