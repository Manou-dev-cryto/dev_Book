import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { passwordRegistrationSchema } from './auth.ts';

describe('password registration validation', () => {
  it('normalizes e-mail and requires a strong password', () => {
    const result = passwordRegistrationSchema.safeParse({
      email: '  DEVBOOK@example.com ',
      password: 'a-strong-password',
      displayName: 'DevBook User',
    });

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.email, 'devbook@example.com');
    }
  });

  it('rejects short passwords and client-supplied ownership data', () => {
    assert.equal(
      passwordRegistrationSchema.safeParse({
        email: 'devbook@example.com',
        password: 'short',
        displayName: 'DevBook User',
      }).success,
      false
    );
    assert.equal(
      passwordRegistrationSchema.safeParse({
        email: 'devbook@example.com',
        password: 'a-strong-password',
        displayName: 'DevBook User',
        userId: 'other-user',
      }).success,
      false
    );
  });
});
