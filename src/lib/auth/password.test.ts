import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from './password-hash.ts';

describe('password hashing', () => {
  it('stores a salted hash and verifies only the matching password', async () => {
    const first = await hashPassword('a-strong-password');
    const second = await hashPassword('a-strong-password');

    assert.notEqual(first, second);
    assert.equal(await verifyPassword('a-strong-password', first), true);
    assert.equal(await verifyPassword('another-password', first), false);
  });

  it('accepts legacy Supabase bcrypt hashes for migration', async () => {
    const legacyHash = `bcrypt$${await bcrypt.hash('legacy-password', 4)}`;
    assert.equal(await verifyPassword('legacy-password', legacyHash), true);
    assert.equal(await verifyPassword('incorrect-password', legacyHash), false);
  });
});
