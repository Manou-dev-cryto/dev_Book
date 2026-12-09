import dns from 'node:dns/promises';
import http, { type IncomingHttpHeaders } from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { LookupAddress } from 'node:dns';
import * as cheerio from 'cheerio';
import type { UrlMetadataPreview } from '../types/devbook.ts';

const REQUEST_TIMEOUT_MS = 5500;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 3;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.azure.internal',
  'instance-data',
]);

const BLOCKED_IPV4_RANGES: ReadonlyArray<readonly [bigint, number]> = [
  [0x00000000n, 8],
  [0x0a000000n, 8],
  [0x64400000n, 10],
  [0x7f000000n, 8],
  [0xa9fe0000n, 16],
  [0xac100000n, 12],
  [0xc0000000n, 24],
  [0xc0000200n, 24],
  [0xc0586300n, 24],
  [0xc0a80000n, 16],
  [0xc21fc400n, 24],
  [0xc234c100n, 24],
  [0xc2af3000n, 24],
  [0xc6120000n, 15],
  [0xc6336400n, 24],
  [0xcb007100n, 24],
  [0xe0000000n, 4],
  [0xf0000000n, 4],
];

const IPV6_GLOBAL_UNICAST = 0x20000000000000000000000000000000n;
const IPV6_2001_SPECIAL = 0x20010000000000000000000000000000n;
const IPV6_DOCUMENTATION = 0x20010db8000000000000000000000000n;
const IPV6_6TO4 = 0x20020000000000000000000000000000n;
const IPV6_DOCUMENTATION_2 = 0x3fff0000000000000000000000000000n;

export interface SafeAddress extends LookupAddress {}

export interface SafeHttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

export interface MetadataNetwork {
  resolveAddresses?: (hostname: string) => Promise<LookupAddress[]>;
  requestPinned?: (
    url: URL,
    address: SafeAddress,
    timeoutMs: number,
    maxBytes: number
  ) => Promise<SafeHttpResponse>;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function isInCidr(address: bigint, network: bigint, prefix: number): boolean {
  const mask = ((1n << BigInt(prefix)) - 1n) << BigInt(128 - prefix);
  return (address & mask) === (network & mask);
}

function isInIpv4Cidr(address: bigint, network: bigint, prefix: number): boolean {
  const mask = ((1n << BigInt(prefix)) - 1n) << BigInt(32 - prefix);
  return (address & mask) === (network & mask);
}

function ipv4ToBigInt(ip: string): bigint | null {
  const octets = ip.split('.');
  if (
    octets.length !== 4 ||
    octets.some(
      (octet) =>
        !/^\d{1,3}$/.test(octet) ||
        Number(octet) > 255
    )
  ) {
    return null;
  }
  return octets.reduce((value, octet) => (value << 8n) + BigInt(octet), 0n);
}

function ipv6ToBigInt(ip: string): bigint | null {
  let normalized = ip.toLowerCase().split('%', 1)[0];
  if (normalized.includes('.')) {
    const lastColon = normalized.lastIndexOf(':');
    const ipv4Value = ipv4ToBigInt(normalized.slice(lastColon + 1));
    if (lastColon < 0 || ipv4Value === null) return null;
    const upper = Number((ipv4Value >> 16n) & 0xffffn).toString(16);
    const lower = Number(ipv4Value & 0xffffn).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${upper}:${lower}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missingWords = 8 - left.length - right.length;
  if (
    (halves.length === 1 && missingWords !== 0) ||
    (halves.length === 2 && missingWords < 1)
  ) {
    return null;
  }

  const words = [
    ...left,
    ...Array.from({ length: missingWords }, () => '0'),
    ...right,
  ];
  if (words.length !== 8 || words.some((word) => !/^[\da-f]{1,4}$/.test(word))) {
    return null;
  }
  return words.reduce(
    (value, word) => (value << 16n) + BigInt(`0x${word}`),
    0n
  );
}

export function isPublicAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const value = ipv4ToBigInt(ip);
    if (value === null) return false;
    return !BLOCKED_IPV4_RANGES.some(([network, prefix]) =>
      isInIpv4Cidr(value, network, prefix)
    );
  }
  if (family !== 6) return false;

  const value = ipv6ToBigInt(ip);
  if (value === null) return false;

  const high96 = value >> 32n;
  if (high96 === 0n) return false;
  if (high96 === 0xffffn) {
    const mappedIpv4 = (value & 0xffffffffn)
      .toString()
      .split('')
      .reduce((acc, digit) => acc * 10 + Number(digit), 0);
    const dotted = [
      (mappedIpv4 >>> 24) & 255,
      (mappedIpv4 >>> 16) & 255,
      (mappedIpv4 >>> 8) & 255,
      mappedIpv4 & 255,
    ].join('.');
    return isPublicAddress(dotted);
  }

  if (!isInCidr(value, IPV6_GLOBAL_UNICAST, 3)) return false;
  if (isInCidr(value, IPV6_2001_SPECIAL, 23)) return false;
  if (isInCidr(value, IPV6_DOCUMENTATION, 32)) return false;
  if (isInCidr(value, IPV6_6TO4, 16)) return false;
  if (isInCidr(value, IPV6_DOCUMENTATION_2, 20)) return false;
  return true;
}

function normalizeHostname(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
}

function isBlockedHostname(hostname: string): boolean {
  return (
    BLOCKED_HOSTNAMES.has(hostname) ||
    [
      '.localhost',
      '.local',
      '.internal',
      '.home.arpa',
      '.lan',
      '.test',
      '.example',
      '.invalid',
      '.onion',
    ].some((suffix) => hostname.endsWith(suffix))
  );
}

function parseHttpUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError('URL invalide.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError('Les identifiants intégrés dans l’URL sont interdits.');
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new UnsafeUrlError('Port non autorisé pour la récupération d’aperçu.');
  }

  const hostname = normalizeHostname(url);
  if (!hostname || isBlockedHostname(hostname)) {
    throw new UnsafeUrlError('Destination interne ou réservée non autorisée.');
  }
  return url;
}

async function resolveValidatedAddresses(
  hostname: string,
  resolver: (hostname: string) => Promise<LookupAddress[]>
): Promise<SafeAddress[]> {
  const family = net.isIP(hostname);
  if (family !== 0) {
    if (!isPublicAddress(hostname)) {
      throw new UnsafeUrlError('Adresse IP privée ou réservée interdite.');
    }
    return [{ address: hostname, family }];
  }

  let addresses: LookupAddress[];
  try {
    addresses = await resolver(hostname);
  } catch {
    throw new Error('Impossible de résoudre le nom de domaine.');
  }
  if (addresses.length === 0) {
    throw new Error('Aucune adresse IP résolue pour ce domaine.');
  }
  if (addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new UnsafeUrlError('Destination réseau privée ou réservée bloquée.');
  }

  return [
    ...new Map(
      addresses.map((address) => [
        `${address.family}:${address.address}`,
        address,
      ])
    ).values(),
  ];
}

function makePinnedLookup(
  address: SafeAddress
): NonNullable<http.RequestOptions['lookup']> {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [address]);
      return;
    }
    callback(null, address.address, address.family);
  };
}

export function requestPinned(
  url: URL,
  address: SafeAddress,
  timeoutMs = REQUEST_TIMEOUT_MS,
  maxBytes = MAX_RESPONSE_BYTES
): Promise<SafeHttpResponse> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let request: http.ClientRequest;
    let timer: ReturnType<typeof setTimeout>;

    const finish = (
      error: Error | null,
      response?: SafeHttpResponse
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else if (response) resolve(response);
    };

    const onResponse = (incoming: http.IncomingMessage) => {
      const contentLength = Number(incoming.headers['content-length']);
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        finish(new Error('La réponse dépasse la taille maximale autorisée.'));
        incoming.destroy();
        request.destroy();
        return;
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      incoming.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buffer.byteLength;
        if (totalBytes > maxBytes) {
          finish(new Error('La réponse dépasse la taille maximale autorisée.'));
          incoming.destroy();
          request.destroy();
          return;
        }
        chunks.push(buffer);
      });
      incoming.on('end', () =>
        finish(null, {
          status: incoming.statusCode ?? 0,
          headers: incoming.headers,
          body: Buffer.concat(chunks),
        })
      );
      incoming.on('aborted', () =>
        finish(new Error('La réponse a été interrompue.'))
      );
      incoming.on('error', (error) => finish(error));
    };

    const options: http.RequestOptions = {
      method: 'GET',
      headers: {
        'User-Agent': 'DevBookPreviewBot/1.0 (+https://devbook.app)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        'Accept-Language': 'fr,en;q=0.8',
      },
      lookup: makePinnedLookup(address),
    };

    if (url.protocol === 'https:') {
      const hostname = normalizeHostname(url);
      request = https.request(
        url,
        net.isIP(hostname) === 0 ? { ...options, servername: hostname } : options,
        onResponse
      );
    } else {
      request = http.request(url, options, onResponse);
    }
    timer = setTimeout(() => {
      request.destroy(new Error('Délai de récupération dépassé.'));
    }, timeoutMs);
    request.on('error', (error) => finish(error));
    request.end();
  });
}

async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  message: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isSafeImageUrl(candidate: string | undefined, baseUrl: string): string | null {
  if (!candidate) return null;
  try {
    const url = new URL(candidate.trim(), baseUrl);
    const hostname = normalizeHostname(url);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      url.username ||
      url.password ||
      (url.port && url.port !== '80' && url.port !== '443') ||
      isBlockedHostname(hostname) ||
      (net.isIP(hostname) !== 0 && !isPublicAddress(hostname))
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function fallbackMetadata(url: URL, warning: string): UrlMetadataPreview {
  return {
    url: url.toString(),
    title: normalizeHostname(url).replace(/^www\./, ''),
    description: '',
    imageUrl: null,
    faviconUrl: null,
    fetchedSuccessfully: false,
    warning,
  };
}

function readMeta($: cheerio.CheerioAPI, selectors: string[]): string | undefined {
  for (const selector of selectors) {
    const value = $(selector).first().attr('content')?.trim();
    if (value) return value;
  }
  return undefined;
}

export async function fetchSafeUrlMetadata(
  rawUrl: string,
  network: MetadataNetwork = {}
): Promise<UrlMetadataPreview> {
  const resolver =
    network.resolveAddresses ??
    ((hostname) => dns.lookup(hostname, { all: true, verbatim: true }));
  const requester = network.requestPinned ?? requestPinned;
  const timeoutMs = network.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const maxResponseBytes = network.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  let currentUrl = parseHttpUrl(rawUrl);
  const fallbackTitle = normalizeHostname(currentUrl).replace(/^www\./, '');
  const deadline = Date.now() + timeoutMs;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        throw new Error('Délai de récupération dépassé.');
      }

      const hostname = normalizeHostname(currentUrl);
      if (isBlockedHostname(hostname)) {
        throw new UnsafeUrlError('Destination interne ou réservée non autorisée.');
      }

      const addresses = await withTimeout(
        resolveValidatedAddresses(hostname, resolver),
        remainingMs,
        'Délai de résolution DNS dépassé.'
      );
      const address = addresses[0];
      const response = await requester(
        currentUrl,
        address,
        Math.max(1, deadline - Date.now()),
        maxResponseBytes
      );

      if (response.body.byteLength > maxResponseBytes) {
        throw new Error('La réponse dépasse la taille maximale autorisée.');
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.location;
        if (typeof location !== 'string' || hop === MAX_REDIRECTS) break;
        currentUrl = parseHttpUrl(new URL(location, currentUrl).toString());
        continue;
      }

      if (response.status < 200 || response.status >= 300) {
        return fallbackMetadata(
          currentUrl,
          'Ce site n’autorise pas la lecture automatique de son aperçu. Tu peux saisir les informations manuellement.'
        );
      }

      const contentType = String(response.headers['content-type'] ?? '').toLowerCase();
      if (
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml')
      ) {
        return fallbackMetadata(
          currentUrl,
          'Le lien ne pointe pas vers une page HTML standard. Tu peux compléter le titre et la description manuellement.'
        );
      }

      const $ = cheerio.load(response.body.toString('utf8'));
      const title = (
        readMeta($, [
          'meta[property="og:title"]',
          'meta[name="twitter:title"]',
        ]) ||
        $('title').first().text().trim() ||
        fallbackTitle
      ).slice(0, 120);
      const description = (
        readMeta($, [
          'meta[property="og:description"]',
          'meta[name="twitter:description"]',
          'meta[name="description"]',
        ]) || ''
      ).slice(0, 320);
      const imageCandidate =
        readMeta($, [
          'meta[property="og:image"]',
          'meta[property="og:image:secure_url"]',
          'meta[name="twitter:image"]',
        ]);
      const iconCandidate =
        $('link[rel="icon"]').first().attr('href') ||
        $('link[rel="shortcut icon"]').first().attr('href') ||
        $('link[rel="apple-touch-icon"]').first().attr('href') ||
        '/favicon.ico';

      return {
        url: currentUrl.toString(),
        title,
        description,
        imageUrl: isSafeImageUrl(imageCandidate, currentUrl.toString()),
        faviconUrl: isSafeImageUrl(iconCandidate, currentUrl.toString()),
        fetchedSuccessfully: true,
      };
    }

    return fallbackMetadata(
      currentUrl,
      'Ce site n’autorise pas la lecture automatique de son aperçu. Tu peux saisir les informations manuellement.'
    );
  } catch (error) {
    if (error instanceof UnsafeUrlError) throw error;
    // TODO(error-handling): Classify DNS, timeout, redirect, and invalid-response failures for safe recovery.
    return fallbackMetadata(
      currentUrl,
      'Impossible de récupérer les métadonnées automatiquement (délai dépassé ou accès restreint). Complète les champs manuellement.'
    );
  }
}
