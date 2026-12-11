import test from 'node:test';
import assert from 'node:assert/strict';
import { Bucket, backoffMs } from '../app/js/net.js';
test('token bucket allows a burst then spaces calls', () => {
  let t = 0; const b = new Bucket(2, 1000, () => t);
  assert.equal(b.delayFor(), 0); b.take(); b.take();
  assert.equal(b.delayFor(), 1000); t = 500; assert.equal(b.delayFor(), 500); t = 1000; assert.equal(b.delayFor(), 0);
});
test('backoff doubles and honours Retry-After', () => {
  assert.equal(backoffMs(0), 2000); assert.equal(backoffMs(2), 8000); assert.equal(backoffMs(10), 30000); assert.equal(backoffMs(0, '20'), 20000);
});
