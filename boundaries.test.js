import assert from 'node:assert/strict';
import test from 'node:test';
import { computeIntentHash, IntentError, validateIntent, verify } from './verify.js';

const sample = Object.freeze({
  schema_version: '1', chain: 'eip155:8453',
  asset: 'eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  amount: 1500000,
  payer: 'eip155:8453:0xA0b8991216c7f43F7F7cC0C6D2f3aBc3D2b6a111',
  payee: 'eip155:8453:0xF977814e90dA44bFA03b6295A0616a897441aceC',
  nonce: 7, expiry: 1789730000,
});
const digest = 'b84330213309a9b9aa707e177d521155e722806f43897337c82b5ebf81f0b02c';

function rejected(intent) {
  assert.throws(() => validateIntent(intent), IntentError);
  assert.throws(() => computeIntentHash(intent), IntentError);
  const result = verify(intent, digest);
  assert.equal(result.valid, false);
  assert.equal(result.computedHash, null);
  assert.equal(typeof result.error, 'string');
  assert.ok(result.error.length > 0);
}

test('B01: when distinct wire integers round together, neither gets a digest', () => {
  const a = JSON.parse('9007199254740992');
  const b = JSON.parse('9007199254740993');
  assert.equal(a, b);
  for (const key of ['amount', 'nonce', 'expiry']) {
    for (const value of [a, b, 1e21, NaN, Infinity, 1.5, '1', true, 1n]) {
      rejected({ ...sample, [key]: value });
    }
  }
});

test('safe adjacent integers stay distinct; nonce may be zero', () => {
  for (const key of ['amount', 'nonce', 'expiry']) {
    const top = { ...sample, [key]: Number.MAX_SAFE_INTEGER };
    const previous = { ...sample, [key]: Number.MAX_SAFE_INTEGER - 1 };
    assert.notEqual(computeIntentHash(top), computeIntentHash(previous));
  }
  assert.doesNotThrow(() => validateIntent({ ...sample, nonce: 0 }));
  rejected({ ...sample, nonce: -1 });
  rejected({ ...sample, amount: 0 });
  rejected({ ...sample, expiry: 0 });
});

test('B03: identifier fields require primitive strings, with no coercion', () => {
  for (const key of ['chain', 'asset', 'payer', 'payee']) {
    rejected({ ...sample, [key]: [sample[key]] });
    rejected({ ...sample, [key]: new String(sample[key]) });
    rejected({ ...sample, [key]: { toString() { assert.fail('coercion'); } } });
  }
});

test('B05: reject inherited, hidden, extra and array-backed fields', () => {
  rejected(Object.create(sample));
  rejected(Object.defineProperty({ ...sample }, 'amount', { enumerable: false }));
  rejected(Object.defineProperty({ ...sample }, 'memo', { value: 'hidden' }));
  rejected({ ...sample, [Symbol('memo')]: 1 });
  rejected(Object.assign([], sample));
});

test('B06: do not call an accessor, even once', () => {
  let reads = 0;
  rejected({ ...sample, get amount() { reads++; return 1; } });
  assert.equal(reads, 0);
});

test('B07: malformed roots follow the invalid-intent contract', () => {
  for (const root of [null, undefined, 42, true, 'intent', [], {}, () => {}]) rejected(root);
});

test('reject proxies before inspecting the record', () => {
  const pair = Proxy.revocable(sample, { getPrototypeOf() { assert.fail('trap'); } });
  rejected(pair.proxy);
  pair.revoke();
  rejected(pair.proxy);
});

test('frozen and null-prototype data records retain the known digest', () => {
  for (const intent of [sample, Object.assign(Object.create(null), sample)]) {
    assert.deepEqual(verify(intent, digest), { valid: true, computedHash: digest });
  }
});
