const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createAuth } = require('../src/auth');

const auth = createAuth({ secret: 'test-secret-that-is-long-enough-for-the-lab-checks', expiresIn: '1h' });

test('issues a token with the user id, email, and role', () => {
  const token = auth.issueToken({ _id: { toString: () => 'user-123' }, email: 'a@example.com', role: 'user' });
  const payload = jwt.verify(token, 'test-secret-that-is-long-enough-for-the-lab-checks');
  assert.equal(payload.sub, 'user-123');
  assert.equal(payload.email, 'a@example.com');
  assert.equal(payload.role, 'user');
});

test('rejects missing, invalid, and expired bearer tokens', () => {
  for (const authorization of [undefined, 'Basic abc', 'Bearer malformed']) {
    const result = invokeAuth(authorization);
    assert.equal(result.statusCode, 401);
    assert.match(result.body.error, /token/i);
  }
  const expired = jwt.sign({ sub: 'u1' }, 'test-secret-that-is-long-enough-for-the-lab-checks', { expiresIn: -1 });
  const result = invokeAuth(`Bearer ${expired}`);
  assert.equal(result.statusCode, 401);
  assert.match(result.body.error, /expired/i);
});

test('enforces role checks with 403 for a normal user', () => {
  const middleware = auth.requireRole('admin');
  let passed = false;
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  middleware({ auth: { role: 'user' } }, response, () => { passed = true; });
  assert.equal(passed, false);
  assert.equal(response.statusCode, 403);
});

function invokeAuth(authorization) {
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  const request = { get: () => authorization };
  let passed = false;
  auth.requireAuth(request, response, () => { passed = true; });
  return { ...response, passed };
}
