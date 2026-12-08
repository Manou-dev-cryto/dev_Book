import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { LookupAddress, LookupOptions } from 'node:dns';
import type { IncomingMessage } from 'node:http';
import * as cheerio from 'cheerio';
import type { UrlMetadataPreview } from '../types/devbook.ts';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);
const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.home.arpa',
  '.test',
  '.example',
  '.invalid',
  '.onion',
];
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 5500;

type PinnedLookup = (
  hostname: string,
  options: LookupOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number
  ) => void
) => void;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number.parseInt(part, 10));
  if (
    parts.length !== 4 ||
    parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)
  ) {
    return true;
  }
  const [a, b, c] = parts;

  if (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0) ||
    a >= 224
  ) {
    return true;
  }
  return false;
}

function ipv6ToBigInt(address: string): bigint | null {
  const normalized = address.toLowerCase().split('%')[0];
  if (!normalized) return null;

  let value = normalized;
  if (value.includes('.')) {
    const lastColon = value.lastIndexOf(':');
    const ipv4 = value.slice(lastColon + 1);
    if (net.isIP(ipv4) !== 4) return null;
    const parts = ipv4.split('.').map(Number);
    const high = ((parts[0] << 8) | parts[1]).toString(16);
    const low = ((parts[2] << 8) | parts[3]).toString(16);
    value = `${value.slice(0, lastColon)}:${high}:${low}`;
  }

  const halves = value.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const zeroCount = 8 - left.length - right.length;
  if (
    zeroCount < 0 ||
    (halves.length === 1 && zeroCount !== 0) ||
    [...left, ...right].some((part) => !/^[0-9a-f]{1,4}$/.test(part))
  ) {
    return null;
  }
  const groups = [
    ...left,
    ...Array.from({ length: zeroCount }, () => '0'),
    ...right,
  ];
  return BigInt(`0x${groups.map((group) => group.padStart(4, '0')).join('')}`);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIpv4(ip);
  if (version !== 6) return true;

  const value = ipv6ToBigInt(ip);
  if (value === null) return true;
  if (value <= 1n) return true;

  const ipv4MappedPrefix = value >> 32n;
  if (ipv4MappedPrefix === 0xffffn) {
    const ipv4Value = Number(value & 0xffffffffn);
    const ipv4 = [
      (ipv4Value >>> 24) & 255,
      (ipv4Value >>> 16) & 255,
      (ipv4Value >>> 8) & 255,
      ipv4Value & 255,
    ].join('.');
    return isPrivateOrReservedIpv4(ipv4);
  }

  const globalUnicast = value >> 125n === 1n;
  if (!globalUnicast) return true;

  const isDocumentation = value >> 96n === 0x20010db8n;
  const firstGroup = value >> 112n;
  const secondGroup = (value >> 96n) & 0xffffn;
  const isSpecial2001Block =
    firstGroup === 0x2001n && secondGroup <= 0x01ffn;
  const isSixToFour = firstGroup === 0x2002n;
  const isIpv6Documentation = value >> 108n === 0x3fff0n;
  return (
    isDocumentation ||
    isSpecial2001Block ||
    isSixToFour ||
    isIpv6Documentation
  );
}

function normalizedHostname(url: URL): string {
  return url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
}

function isBlockedHostname(hostname: string): boolean {
  return (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  );
}

async function assertSafeUrl(
  rawUrl: string
): Promise<{ url: URL; addresses: LookupAddress[] }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('URL invalide.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }
  if (url.username || url.password) {
    throw new Error('Les identifiants intégrés dans l’URL sont interdits.');
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new Error('Port non autorisé pour la récupération d’aperçu.');
  }

  const hostname = normalizedHostname(url);
  if (!hostname || isBlockedHostname(hostname)) {
    throw new Error('Destination interne ou réservée non autorisée.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Adresse IP privée ou réservée interdite.');
    }
    return {
      url,
      addresses: [{ address: hostname, family: net.isIP(hostname) }],
    };
  }

  let addresses: LookupAddress[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('Impossible de résoudre le nom de domaine.');
  }

  if (!addresses.length) {
    throw new Error('Aucune adresse IP résolue pour ce domaine.');
  }
  if (addresses.some(({ address }) => isPrivateOrReservedIp(address))) {
    throw new Error('Destination réseau privée ou réservée bloquée.');
  }

  return { url, addresses };
}

function pinnedLookup(addresses: LookupAddress[]): PinnedLookup {
  return (_hostname, options, callback) => {
    const compatible = addresses.filter(
      (address) => !options.family || address.family === options.family
    );
    if (compatible.length === 0) {
      callback(new Error('Aucune adresse sûre compatible.'), '', 0);
      return;
    }
    if (options.all) {
      callback(null, compatible);
      return;
    }
    callback(null, compatible[0].address, compatible[0].family);
  };
}

function requestPinned(
  url: URL,
  addresses: LookupAddress[]
): Promise<{ response: IncomingMessage; cancelTimeout: () => void }> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    const request = transport.request(
      url,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'DevBookPreviewBot/1.0 (+https://devbook.app)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'Accept-Language': 'fr,en;q=0.8',
        },
        lookup: pinnedLookup(addresses),
        maxHeaderSize: 16 * 1024,
      },
      (response) => resolve({ response, cancelTimeout })
    );
    const timer = setTimeout(
      () => request.destroy(new Error('Délai de récupération dépassé.')),
      REQUEST_TIMEOUT_MS
    );
    const cancelTimeout = () => clearTimeout(timer);
    request.once('error', (error) => {
      cancelTimeout();
      reject(error);
    });
    request.end();
  });
}

function readLimitedText(
  response: IncomingMessage,
  maxBytes: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    };

    response.on('data', (chunk: Buffer | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const available = maxBytes - total;
      chunks.push(bytes.subarray(0, available));
      total += Math.min(bytes.byteLength, available);
      if (bytes.byteLength > available) {
        response.destroy();
        finish();
      }
    });
    response.once('end', finish);
    response.once('error', (error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
  });
}

function resolvePublicHttpUrl(
  candidate: string | undefined,
  baseUrl: string
): string | null {
  if (!candidate?.trim()) return null;
  try {
    const resolved = new URL(candidate.trim(), baseUrl);
    if (
      (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') ||
      resolved.username ||
      resolved.password
    ) {
      return null;
    }
    const hostname = normalizedHostname(resolved);
    if (
      isBlockedHostname(hostname) ||
      (net.isIP(hostname) !== 0 && isPrivateOrReservedIp(hostname))
    ) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function fallbackPreview(url: URL, warning: string): UrlMetadataPreview {
  return {
    url: url.toString(),
    title: url.hostname.replace(/^www\./, ''),
    description: '',
    imageUrl: null,
    faviconUrl: null,
    fetchedSuccessfully: false,
    warning,
  };
}

export async function fetchSafeUrlMetadata(
  rawUrl: string
): Promise<UrlMetadataPreview> {
  let current = await assertSafeUrl(rawUrl);

  try {
    let response: IncomingMessage | undefined;
    let cancelTimeout = () => {};
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const request = await requestPinned(current.url, current.addresses);
      response = request.response;
      cancelTimeout = request.cancelTimeout;

      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        const location = response.headers.location;
        cancelTimeout();
        response.destroy();
        if (!location || hop === MAX_REDIRECTS) break;
        current = await assertSafeUrl(
          new URL(location, current.url.toString()).toString()
        );
        continue;
      }
      break;
    }

    if (!response || !response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
      cancelTimeout();
      return fallbackPreview(
        current.url,
        'Ce site ne permet pas de lire automatiquement son aperçu. Tu peux saisir les informations manuellement.'
      );
    }

    const contentType = (response.headers['content-type'] ?? '').toLowerCase();
    if (
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml')
    ) {
      cancelTimeout();
      response.destroy();
      return fallbackPreview(
        current.url,
        'Le lien ne pointe pas vers une page HTML standard. Tu peux compléter les informations manuellement.'
      );
    }

    let html: string;
    try {
      html = await readLimitedText(response, MAX_HTML_BYTES);
    } finally {
      cancelTimeout();
    }

    const $ = cheerio.load(html);
    const fallbackTitle = current.url.hostname.replace(/^www\./, '');
    const title = (
      $('meta[property="og:title"]').attr('content')?.trim() ||
      $('meta[name="twitter:title"]').attr('content')?.trim() ||
      $('title').first().text().trim() ||
      fallbackTitle
    ).slice(0, 120);
    const description = (
      $('meta[property="og:description"]').attr('content')?.trim() ||
      $('meta[name="twitter:description"]').attr('content')?.trim() ||
      $('meta[name="description"]').attr('content')?.trim() ||
      ''
    ).slice(0, 320);
    const imageCandidate =
      $('meta[property="og:image"]').attr('content') ||
      $('meta[property="og:image:secure_url"]').attr('content') ||
      $('meta[name="twitter:image"]').attr('content');
    const iconCandidate =
      $('link[rel="icon"]').attr('href') ||
      $('link[rel="shortcut icon"]').attr('href') ||
      $('link[rel="apple-touch-icon"]').attr('href') ||
      '/favicon.ico';

    return {
      url: current.url.toString(),
      title,
      description,
      imageUrl: resolvePublicHttpUrl(imageCandidate, current.url.toString()),
      faviconUrl: resolvePublicHttpUrl(iconCandidate, current.url.toString()),
      fetchedSuccessfully: true,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('interdit') ||
        error.message.includes('autorisée') ||
        error.message.includes('bloquée') ||
        error.message.includes('invalide'))
    ) {
      throw error;
    }
    return fallbackPreview(
      current.url,
      'Impossible de récupérer les métadonnées automatiquement (délai dépassé ou accès restreint). Complète les champs manuellement.'
    );
  }
}
