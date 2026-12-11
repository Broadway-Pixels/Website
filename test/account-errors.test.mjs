import assert from 'node:assert/strict';
import test from 'node:test';
import {accountErrorMessage} from '../account/errors.mjs';

test('sign-in offers the same recovery options for an unknown email and an incorrect password', () => {
  const expected = accountErrorMessage('auth/invalid-credential', 'signin');
  assert.match(expected, /reset your password/);
  assert.match(expected, /Create Account/);
  for (const code of ['auth/user-not-found', 'auth/wrong-password']) {
    assert.equal(accountErrorMessage(code, 'signin'), expected);
  }
  assert.doesNotMatch(accountErrorMessage('auth/wrong-password'), /Create Account/);
});

test('provider, connection and security check errors are distinct from credential errors', () => {
  assert.match(accountErrorMessage('auth/web-challenge-required', 'signin'), /security check/);
  assert.match(accountErrorMessage('auth/network-request-failed', 'signin'), /connection/);
  assert.match(accountErrorMessage('auth/unauthorized-domain', 'signin'), /Reference: unauthorized-domain/);
  assert.doesNotMatch(accountErrorMessage('auth/from user@example.com', 'signin'), /Reference|example.com/);
});
