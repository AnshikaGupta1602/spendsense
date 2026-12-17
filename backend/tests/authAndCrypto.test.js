import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  encryptText,
  decryptText,
} from '../src/services/cryptoService.js';
import { requireAuth } from '../src/middleware/auth.js';

test('hashPassword and verifyPassword use salted scrypt and verify accurately', async () => {
  const hash1 = await hashPassword('secret123');
  const hash2 = await hashPassword('secret123');

  assert.notEqual(hash1, hash2); // random salt per hash
  assert.equal(await verifyPassword('secret123', hash1), true);
  assert.equal(await verifyPassword('wrongpass', hash1), false);
});

test('signJwt and verifyJwt issue and validate tokens, rejecting tampered or expired ones', () => {
  const token = signJwt({ sub: 'user123', email: 'a@b.com', mode: 'student' }, 60);
  const payload = verifyJwt(token);
  assert.equal(payload.sub, 'user123');
  assert.equal(payload.email, 'a@b.com');
  assert.equal(payload.mode, 'student');

  const tampered = token.slice(0, -4) + 'xxxx';
  assert.equal(verifyJwt(tampered), null);

  const expired = signJwt({ sub: 'user123' }, -10);
  assert.equal(verifyJwt(expired), null);
});

test('encryptText and decryptText encrypt sensitive strings at rest with AES-256-GCM', () => {
  const plain = 'UPI-SWIGGY-ORDER-98765';
  const encrypted = encryptText(plain);

  assert.ok(encrypted.startsWith('enc:v1:'));
  assert.notEqual(encrypted, plain);
  assert.equal(decryptText(encrypted), plain);
  assert.equal(decryptText('legacy-plaintext'), 'legacy-plaintext');
});

test('requireAuth middleware rejects missing token and attaches req.user for valid token', () => {
  let statusCode = null;
  let jsonBody = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      jsonBody = body;
      return this;
    },
  };

  let nextCalled = false;
  requireAuth({ headers: {} }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 401);
  assert.ok(jsonBody.error);

  const token = signJwt({ sub: 'u1', email: 'test@spendsense.in', mode: 'first_job' });
  const req = { headers: { authorization: `Bearer ${token}` } };
  let nextCalled2 = false;
  requireAuth(req, res, () => {
    nextCalled2 = true;
  });
  assert.equal(nextCalled2, true);
  assert.deepEqual(req.user, {
    id: 'u1',
    email: 'test@spendsense.in',
    mode: 'first_job',
  });
});
