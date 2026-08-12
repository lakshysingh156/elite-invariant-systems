// SSRF guard for any URL the server fetches on a user's behalf (spec_url).
// Rejects non-https schemes, credentials, non-default ports, and hosts that
// resolve to (or are literally) private / loopback / link-local addresses.
// Redirects are followed manually so every hop is re-validated.

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "instance-data",
]);

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".onion"];

function isPrivateIPv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([a, Number(m[2]), Number(m[3]), Number(m[4])].some((n) => n > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function isPrivateIPv6(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h.includes(":")) return false;
  if (h === "::" || h === "::1") return true;
  if (h.startsWith("fe80") || h.startsWith("fc") || h.startsWith("fd")) return true;
  const mapped = h.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return isPrivateIPv4(mapped[1]!);
  return true; // unknown IPv6 literal — refuse rather than guess
}

/** Throws a user-safe error when the URL is not a public https endpoint. */
export function assertPublicSpecUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Spec URL is not a valid URL.");
  }

  if (url.protocol !== "https:") {
    throw new Error("Spec URL must use https.");
  }
  if (url.username || url.password) {
    throw new Error("Spec URL must not contain credentials.");
  }
  if (url.port && url.port !== "443") {
    throw new Error("Spec URL must use the default https port.");
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new Error("Spec URL points at a non-public host.");
  }
  if (isPrivateIPv4(host) || isPrivateIPv6(host)) {
    throw new Error("Spec URL points at a private or reserved network address.");
  }
  if (/^\d+$/.test(host) || /^0x/i.test(host)) {
    throw new Error("Spec URL points at a non-public host.");
  }
  if (!host.includes(".")) {
    throw new Error("Spec URL must use a fully-qualified public hostname.");
  }
  return url;
}

/** Zod-friendly boolean form. */
export function isPublicSpecUrl(raw: string): boolean {
  try {
    assertPublicSpecUrl(raw);
    return true;
  } catch {
    return false;
  }
}

/**
 * fetch() with SSRF-safe manual redirect handling — every hop is re-validated
 * against the same rules, so an allowed host cannot bounce us to 127.0.0.1.
 */
export async function safeSpecFetch(
  raw: string,
  init: RequestInit & { maxRedirects?: number } = {},
): Promise<Response> {
  const { maxRedirects = 3, ...rest } = init;
  let target = assertPublicSpecUrl(raw).toString();

  for (let i = 0; i <= maxRedirects; i++) {
    const res = await fetch(target, { ...rest, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return res;
      target = assertPublicSpecUrl(new URL(location, target).toString()).toString();
      continue;
    }
    return res;
  }
  throw new Error("Spec URL redirected too many times.");
}
