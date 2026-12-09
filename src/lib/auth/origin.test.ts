import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { isSameOriginRequest } from './origin.ts';

describe('same-origin request validation', () => {
  it('accepts requests from the configured app origin only', () => {
    const previousUrl = process.env.AUTH_URL;
    process.env.AUTH_URL = 'https://devbook.example';
    try {
      assert.equal(
        isSameOriginRequest(
          new Request('http://internal/api', {
            headers: { origin: 'https://devbook.example' },
          })
        ),
        true
      );
      assert.equal(
        isSameOriginRequest(
          new Request('https://devbook.example/api', {
            headers: { origin: 'https://attacker.example' },
          })
        ),
        false
      );
    } finally {
      if (previousUrl === undefined) delete process.env.AUTH_URL;
      else process.env.AUTH_URL = previousUrl;
    }
  });
});
