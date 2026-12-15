import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function parseIpv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function isPrivateIpv4Parts(parts: number[]): boolean {
  const [a, b, c] = parts;
  if (a === undefined || b === undefined || c === undefined) return true;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmark)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function expandIpv6(ip: string): number[] | null {
  const zoneIdx = ip.indexOf("%");
  const clean = (zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip).toLowerCase();

  // Handle IPv4-embedded IPv6 suffix (e.g. ::ffff:127.0.0.1)
  let normalized = clean;
  const lastColon = clean.lastIndexOf(":");
  if (lastColon !== -1 && clean.slice(lastColon + 1).includes(".")) {
    const v4 = parseIpv4(clean.slice(lastColon + 1));
    if (!v4) return null;
    const [v0, v1, v2, v3] = v4;
    if (
      v0 === undefined ||
      v1 === undefined ||
      v2 === undefined ||
      v3 === undefined
    ) {
      return null;
    }
    const hi = ((v0 << 8) | v1).toString(16);
    const lo = ((v2 << 8) | v3).toString(16);
    normalized = `${clean.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right =
    halves.length === 2 && halves[1]
      ? halves[1].split(":").filter(Boolean)
      : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;

  const groups = [
    ...left,
    ...Array.from({ length: missing }, () => "0"),
    ...right,
  ];
  if (groups.length !== 8) return null;

  const parsed: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    parsed.push(parseInt(g, 16));
  }
  return parsed;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, "");
  const version = isIP(ip);
  if (version === 4) {
    const parts = parseIpv4(ip);
    return !parts || isPrivateIpv4Parts(parts);
  }
  if (version === 6) {
    const groups = expandIpv6(ip);
    if (!groups || groups.length !== 8) return true;
    const g0 = groups[0]!;
    const g1 = groups[1]!;
    const g2 = groups[2]!;
    const g5 = groups[5]!;
    const g6 = groups[6]!;
    const g7 = groups[7]!;
    const allZero = groups.every((g) => g === 0);
    if (allZero) return true; // ::
    const isLoopback = groups.slice(0, 7).every((g) => g === 0) && g7 === 1;
    if (isLoopback) return true; // ::1
    // IPv4-mapped ::ffff:0:0/96 or IPv4-compatible ::/96
    const isIpv4Mapped =
      groups.slice(0, 5).every((g) => g === 0) && g5 === 0xffff;
    const isIpv4Compatible = groups.slice(0, 6).every((g) => g === 0);
    if (isIpv4Mapped || isIpv4Compatible) {
      const v4 = [(g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff, g7 & 0xff];
      return isPrivateIpv4Parts(v4);
    }
    // 6to4 (2002::/16) embedding private IPv4
    if (g0 === 0x2002) {
      const v4 = [(g1 >> 8) & 0xff, g1 & 0xff, (g2 >> 8) & 0xff, g2 & 0xff];
      if (isPrivateIpv4Parts(v4)) return true;
    }
    // Teredo (2001:0000::/32)
    if (groups[0] === 0x2001 && groups[1] === 0x0000) return true;
    // Unique local addresses fc00::/7
    if ((g0 & 0xfe00) === 0xfc00) return true;
    // Link-local fe80::/10
    if ((g0 & 0xffc0) === 0xfe80) return true;
    // Multicast ff00::/8
    if ((g0 & 0xff00) === 0xff00) return true;
    // Documentation 2001:db8::/32
    if (g0 === 0x2001 && g1 === 0x0db8) return true;
    return false;
  }
  return true;
}

export type DnsResolverFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: number }>>;

const defaultDnsResolver: DnsResolverFn = (hostname) =>
  lookup(hostname, { all: true, verbatim: true });

export interface ValidatedPublicUrl {
  url: URL;
  pinnedIp: string;
  family: number;
}

export async function resolveAndValidatePublicUrl(
  rawUrl: string,
  options: {
    dnsResolver?: DnsResolverFn;
    allowedProtocols?: string[];
  } = {},
): Promise<ValidatedPublicUrl> {
  const allowedProtocols = options.allowedProtocols ?? ["https:"];
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw Object.assign(new Error("URL inválida"), { statusCode: 400 });
  }

  if (!allowedProtocols.includes(parsed.protocol)) {
    throw Object.assign(new Error("Apenas URLs HTTPS são permitidas"), {
      statusCode: 400,
    });
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error("Credenciais em URL não são permitidas"), {
      statusCode: 400,
    });
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localdomain")
  ) {
    throw Object.assign(new Error("Endereço não permitido"), {
      statusCode: 403,
    });
  }

  // Reject alternative numeric/octal/hex IPv4 literals (e.g. 2130706433, 0177.0.0.1, 0x7f000001)
  if (
    /^\d+$/.test(hostname) ||
    /^0x[0-9a-f]+$/i.test(hostname) ||
    /^0[0-7]+\./.test(hostname)
  ) {
    throw Object.assign(new Error("Endereço não permitido"), {
      statusCode: 403,
    });
  }

  const ipVersion = isIP(hostname);
  if (ipVersion) {
    if (isPrivateOrReservedIp(hostname)) {
      throw Object.assign(new Error("Endereço não permitido"), {
        statusCode: 403,
      });
    }
    return { url: parsed, pinnedIp: hostname, family: ipVersion };
  }

  const resolver = options.dnsResolver ?? defaultDnsResolver;
  let records: Array<{ address: string; family: number }>;
  try {
    records = await resolver(hostname);
  } catch {
    throw Object.assign(new Error("Não foi possível resolver o host remoto"), {
      statusCode: 400,
    });
  }

  if (!records || records.length === 0) {
    throw Object.assign(new Error("Não foi possível resolver o host remoto"), {
      statusCode: 400,
    });
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw Object.assign(new Error("Endereço não permitido"), {
        statusCode: 403,
      });
    }
  }

  const first = records[0]!;
  return { url: parsed, pinnedIp: first.address, family: first.family };
}

export async function assertSafePublicUrl(
  rawUrl: string,
  options: {
    dnsResolver?: DnsResolverFn;
    allowedProtocols?: string[];
  } = {},
): Promise<URL> {
  const validated = await resolveAndValidatePublicUrl(rawUrl, options);
  return validated.url;
}

async function pinnedHttpsRequest(
  target: ValidatedPublicUrl,
  init: RequestInit,
  maxBytes = 15 * 1024 * 1024,
): Promise<Response> {
  const https = await import("node:https");
  const { url, pinnedIp, family } = target;
  return new Promise<Response>((resolveResponse, rejectResponse) => {
    const reqHeaders: Record<string, string> = {};
    if (init.headers) {
      const h = new Headers(init.headers);
      h.forEach((v, k) => {
        reqHeaders[k] = v;
      });
    }
    reqHeaders.host = url.host;

    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port ? Number(url.port) : 443,
        path: `${url.pathname}${url.search}`,
        method: init.method || "GET",
        headers: reqHeaders,
        servername: url.hostname,
        lookup: (_host, _opts, cb) => {
          cb(null, pinnedIp, family);
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on("data", (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxBytes) {
            req.destroy(
              Object.assign(
                new Error("Resposta remota excede o limite de tamanho"),
                {
                  statusCode: 413,
                },
              ),
            );
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) {
              for (const v of value) responseHeaders.append(key, v);
            } else if (typeof value === "string") {
              responseHeaders.set(key, value);
            }
          }
          const body = Buffer.concat(chunks);
          const status = res.statusCode ?? 502;
          const isNullBody =
            status === 204 ||
            status === 205 ||
            status === 304 ||
            (init.method || "GET").toUpperCase() === "HEAD";
          resolveResponse(
            new Response(isNullBody ? null : body, {
              status,
              headers: responseHeaders,
            }),
          );
        });
        res.on("error", rejectResponse);
      },
    );

    if (init.signal) {
      if (init.signal.aborted) {
        req.destroy(new Error("Request aborted"));
        return;
      }
      const onAbort = () => req.destroy(new Error("Request aborted"));
      init.signal.addEventListener("abort", onAbort, { once: true });
      req.on("close", () => init.signal?.removeEventListener("abort", onAbort));
    }

    req.on("error", rejectResponse);
    req.end();
  });
}

export async function safeFetchWithRedirectValidation(
  rawUrl: string,
  init: RequestInit = {},
  options: {
    maxRedirects?: number;
    dnsResolver?: DnsResolverFn;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<{ response: Response; finalUrl: URL }> {
  const maxRedirects = options.maxRedirects ?? 3;
  let current = await resolveAndValidatePublicUrl(rawUrl, {
    dnsResolver: options.dnsResolver,
  });

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = options.fetchImpl
      ? await options.fetchImpl(current.url.toString(), {
          ...init,
          redirect: "manual",
        })
      : await pinnedHttpsRequest(current, init);

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get("location")
    ) {
      if (hop === maxRedirects) {
        throw Object.assign(new Error("Limite de redirecionamentos excedido"), {
          statusCode: 400,
        });
      }
      const nextRaw = new URL(
        response.headers.get("location")!,
        current.url,
      ).toString();
      current = await resolveAndValidatePublicUrl(nextRaw, {
        dnsResolver: options.dnsResolver,
      });
      continue;
    }

    return { response, finalUrl: current.url };
  }

  throw Object.assign(new Error("Limite de redirecionamentos excedido"), {
    statusCode: 400,
  });
}
