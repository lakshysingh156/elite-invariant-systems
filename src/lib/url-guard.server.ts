import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP, type LookupFunction } from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "instance-data",
]);

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".onion"];

const BLOCKED_IPV4_RANGES: Array<[number, number]> = [
  [0, 0x00ffffff],
  [0x0a000000, 0x0affffff],
  [0x64400000, 0x647fffff],
  [0x7f000000, 0x7fffffff],
  [0xa9fe0000, 0xa9feffff],
  [0xac100000, 0xac1fffff],
  [0xc0000000, 0xc000ffff],
  [0xc0000200, 0xc00002ff],
  [0xc0a80000, 0xc0a8ffff],
  [0xc6120000, 0xc613ffff],
  [0xc6336400, 0xc63364ff],
  [0xcb007100, 0xcb0071ff],
  [0xe0000000, 0xffffffff],
];

function ipv4ToInt(host: string): number | null {
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return null;
  const octets = parts.map(Number);
  if (octets.some((octet) => octet > 255)) return null;
  return ((octets[0]! << 24) | (octets[1]! << 16) | (octets[2]! << 8) | octets[3]!) >>> 0;
}

export function isPublicIp(host: string): boolean {
  const normalized = host
    .replace(/^\[|\]$/g, "")
    .split("%")[0]!
    .toLowerCase();
  const ipv4 = ipv4ToInt(normalized);
  if (ipv4 !== null) {
    return !BLOCKED_IPV4_RANGES.some(([start, end]) => ipv4 >= start && ipv4 <= end);
  }
  if (isIP(normalized) !== 6) return false;
  if (normalized.includes(".") || normalized.startsWith("::ffff:")) return false;
  const firstHextet = Number.parseInt(normalized.split(":")[0] || "0", 16);
  return firstHextet >= 0x2000 && firstHextet <= 0x3fff && !normalized.startsWith("2002:");
}

export function assertPublicSpecUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Spec URL is not a valid URL.");
  }

  if (url.protocol !== "https:") throw new Error("Spec URL must use https.");
  if (url.username || url.password) throw new Error("Spec URL must not contain credentials.");
  if (url.port && url.port !== "443") throw new Error("Spec URL must use the default https port.");

  const host = url.hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[|\]$/g, "");
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    throw new Error("Spec URL points at a non-public host.");
  }
  if (isIP(host) !== 0) {
    if (!isPublicIp(host))
      throw new Error("Spec URL points at a private or reserved network address.");
    return url;
  }
  if (/^\d+$/.test(host) || /^0x/i.test(host)) {
    throw new Error("Spec URL points at a non-public host.");
  }
  if (!host.includes(".")) throw new Error("Spec URL must use a fully-qualified public hostname.");
  return url;
}

export function isPublicSpecUrl(raw: string): boolean {
  try {
    assertPublicSpecUrl(raw);
    return true;
  } catch {
    return false;
  }
}

type ResolvedAddress = { address: string; family: 4 | 6 };

async function resolvePublicAddress(url: URL): Promise<ResolvedAddress> {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) {
    if (!isPublicIp(host))
      throw new Error("Spec URL points at a private or reserved network address.");
    return { address: host, family: isIP(host) as 4 | 6 };
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("Spec URL hostname could not be resolved.");
  }
  if (!addresses.length || addresses.some((entry) => !isPublicIp(entry.address))) {
    throw new Error("Spec URL resolves to a private or reserved network address.");
  }
  return { address: addresses[0]!.address, family: addresses[0]!.family as 4 | 6 };
}

type SafeSpecFetchInit = Omit<RequestInit, "redirect"> & {
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
};

function pinnedLookup(address: string, family: 4 | 6): LookupFunction {
  return (_hostname, options, callback) => {
    if (typeof options === "number") {
      callback(null, address, family);
    } else if (options.all) {
      callback(null, [{ address, family }]);
    } else {
      callback(null, address, family);
    }
  };
}

async function fetchPinned(
  url: URL,
  address: ResolvedAddress,
  init: SafeSpecFetchInit,
  headers: Headers,
  timeoutMs: number,
): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD")
    throw new Error("Spec fetches only support GET and HEAD.");

  const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
    const req = request(
      url,
      {
        method,
        headers: Object.fromEntries(headers.entries()),
        servername: isIP(url.hostname) === 0 ? url.hostname : undefined,
        lookup: pinnedLookup(address.address, address.family),
      },
      (res) => resolve(res),
    );

    const timeout = setTimeout(() => req.destroy(new Error("Spec fetch timed out.")), timeoutMs);
    const signal = init.signal;
    const onAbort = () => req.destroy(new Error("Spec fetch was aborted."));
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) onAbort();

    req.once("close", () => {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
    });
    req.once("error", reject);
    req.end();
  });

  const maxBytes = init.maxBytes ?? 2 * 1024 * 1024;
  const declared = Number(response.headers["content-length"] ?? 0);
  if (declared > maxBytes) {
    response.resume();
    throw new Error("Spec too large (over 2MB) — refusing to download.");
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > maxBytes) {
      response.destroy();
      throw new Error("Spec too large (over 2MB) — refusing to parse.");
    }
    chunks.push(buffer);
  }

  const responseHeaders = new Headers();
  for (const [key, value] of Object.entries(response.headers)) {
    if (value !== undefined) {
      for (const entry of Array.isArray(value) ? value : [value])
        responseHeaders.append(key, entry);
    }
  }
  return new Response(method === "HEAD" ? null : new Uint8Array(Buffer.concat(chunks)), {
    status: response.statusCode ?? 502,
    statusText: response.statusMessage,
    headers: responseHeaders,
  });
}

export async function safeSpecFetch(raw: string, init: SafeSpecFetchInit = {}): Promise<Response> {
  const { maxRedirects = 3, timeoutMs = 10_000, ...requestInit } = init;
  let target = assertPublicSpecUrl(raw);
  const headers = new Headers(requestInit.headers);
  if (!headers.has("accept")) headers.set("accept", "application/json");
  if (!headers.has("user-agent")) headers.set("user-agent", "Invariant Monitor/1.0");

  for (let redirects = 0; redirects <= maxRedirects; redirects++) {
    const address = await resolvePublicAddress(target);
    const response = await fetchPinned(target, address, requestInit, headers, timeoutMs);
    if (response.status < 300 || response.status >= 400) return response;

    const location = response.headers.get("location");
    if (!location) return response;
    if (redirects === maxRedirects) throw new Error("Spec URL redirected too many times.");

    const next = assertPublicSpecUrl(new URL(location, target).toString());
    if (next.host !== target.host) {
      headers.delete("authorization");
      headers.delete("cookie");
    }
    target = next;
  }
  throw new Error("Spec URL redirected too many times.");
}
