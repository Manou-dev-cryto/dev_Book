import assert from 'node:assert/strict';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import {
  fetchSafeUrlMetadata,
  isPublicAddress,
  requestPinned,
  UnsafeUrlError,
} from './ssrf.ts';

test('IPv4 public-address checks reject private, local, and reserved ranges', () => {
  for (const address of [
    '0.1.2.3',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.0.0.1',
    '192.0.2.1',
    '192.88.99.1',
    '192.168.1.1',
    '198.18.0.1',
    '198.51.100.1',
    '203.0.113.1',
    '224.0.0.1',
    '240.0.0.1',
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress('8.8.8.8'), true);
});

test('IPv6 public-address checks reject local, mapped, and reserved ranges', () => {
  for (const address of [
    '::',
    '::1',
    '::ffff:127.0.0.1',
    'fc00::1',
    'fe80::1',
    'ff02::1',
    '2001:db8::1',
    '2002::1',
    '3fff::1',
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});

test('URL validation rejects internal hosts, credentials, non-HTTP schemes, and unusual ports', async () => {
  for (const url of [
    'http://localhost/',
    'http://preview.example/',
    'http://service.invalid/',
    'http://hidden-service.onion/',
    'http://127.0.0.1/',
    'http://[::1]/',
    'http://user:pass@example.com/',
    'file:///etc/passwd',
    'http://example.com:8080/',
  ]) {
    await assert.rejects(
      fetchSafeUrlMetadata(url, {
        resolveAddresses: async () => [{ address: '8.8.8.8', family: 4 }],
      }),
      UnsafeUrlError,
      url
    );
  }
});

test('mixed public and private DNS answers are rejected before requesting', async () => {
  let requestCount = 0;
  await assert.rejects(
    fetchSafeUrlMetadata('https://mixed.example.com/', {
      resolveAddresses: async () => [
        { address: '8.8.8.8', family: 4 },
        { address: '10.0.0.1', family: 4 },
      ],
      requestPinned: async () => {
        requestCount += 1;
        throw new Error('must not request');
      },
    }),
    UnsafeUrlError
  );
  assert.equal(requestCount, 0);
});

test('DNS rebinding cannot change the IP passed to the pinned request', async () => {
  let lookupCount = 0;
  const usedAddresses: string[] = [];
  const result = await fetchSafeUrlMetadata('https://rebind.example.com/', {
    resolveAddresses: async () => {
      lookupCount += 1;
      return lookupCount === 1
        ? [{ address: '8.8.8.8', family: 4 }]
        : [{ address: '127.0.0.1', family: 4 }];
    },
    requestPinned: async (_url, address) => {
      usedAddresses.push(address.address);
      return {
        status: 200,
        headers: { 'content-type': 'text/html' },
        body: Buffer.from('<title>Safe response</title>'),
      };
    },
  });

  assert.equal(result.title, 'Safe response');
  assert.equal(lookupCount, 1);
  assert.deepEqual(usedAddresses, ['8.8.8.8']);
});

test('each redirect is resolved and validated before the next request', async () => {
  let requestCount = 0;
  await assert.rejects(
    fetchSafeUrlMetadata('https://start.example.com/', {
      resolveAddresses: async (hostname) =>
        hostname === 'start.example.com'
          ? [{ address: '8.8.8.8', family: 4 }]
          : [{ address: '169.254.169.254', family: 4 }],
      requestPinned: async () => {
        requestCount += 1;
        return {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
          body: Buffer.alloc(0),
        };
      },
    }),
    UnsafeUrlError
  );
  assert.equal(requestCount, 1);
});

async function withLocalServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
  run: (port: number) => Promise<void>
): Promise<void> {
  const server = createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  try {
    await run(port);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('the HTTP request connects to the selected IP while retaining the host header', async () => {
  let hostHeader = '';
  await withLocalServer(
    (request, response) => {
      hostHeader = request.headers.host ?? '';
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<title>pinned</title>');
    },
    async (port) => {
      const response = await requestPinned(
        new URL(`http://pinned.example.com:${port}/`),
        { address: '127.0.0.1', family: 4 },
        1000,
        1024
      );
      assert.equal(response.status, 200);
      assert.equal(response.body.toString(), '<title>pinned</title>');
    }
  );
  assert.match(hostHeader, /^pinned\.example\.com:/);
});

test('pinned HTTP requests time out and enforce the response-size cap', async () => {
  await withLocalServer(
    (_request, _response) => {},
    async (port) => {
      await assert.rejects(
        requestPinned(
          new URL(`http://timeout.example.com:${port}/`),
          { address: '127.0.0.1', family: 4 },
          30,
          1024
        ),
        /Délai/
      );
    }
  );

  await withLocalServer(
    (_request, response) => {
      response.writeHead(200, {
        'content-type': 'text/html',
        'content-length': '32',
      });
      response.end('x'.repeat(32));
    },
    async (port) => {
      await assert.rejects(
        requestPinned(
          new URL(`http://large.example.com:${port}/`),
          { address: '127.0.0.1', family: 4 },
          1000,
          16
        ),
        /taille maximale/
      );
    }
  );
});

test('metadata lookup has a deadline even when DNS stalls', async () => {
  const result = await fetchSafeUrlMetadata('https://slow.example.com/', {
    resolveAddresses: () => new Promise(() => {}),
    timeoutMs: 20,
  });
  assert.equal(result.fetchedSuccessfully, false);
  assert.match(result.warning ?? '', /délai dépassé/i);
});
