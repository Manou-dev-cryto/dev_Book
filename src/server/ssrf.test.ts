import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  fetchSafeUrlMetadata,
  isPrivateOrReservedIp,
} from './ssrf.ts';

describe('metadata destination checks', () => {
  it('blocks private, loopback, link-local, and reserved IP ranges', () => {
    for (const address of [
      '127.0.0.1',
      '10.20.30.40',
      '172.20.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '224.0.0.1',
      '::1',
      'fc00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '2001:db8::1',
      '3fff::1',
    ]) {
      assert.equal(isPrivateOrReservedIp(address), true, address);
    }
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
    assert.equal(isPrivateOrReservedIp('2001:4860:4860::8888'), false);
  });

  it('rejects internal hosts, credentials, disallowed ports, and protocols', async () => {
    for (const url of [
      'http://localhost',
      'http://127.0.0.1',
      'http://169.254.169.254',
      'http://user:pass@example.com',
      'http://example.com:8080',
      'file:///etc/passwd',
    ]) {
      await assert.rejects(fetchSafeUrlMetadata(url));
    }
  });
});
