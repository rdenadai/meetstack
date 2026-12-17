import { BlockList, isIP } from "node:net";

// Named ranges accepted by Fastify's trustProxy (proxy-addr).
const NAMED_RANGES: Record<string, string[]> = {
  loopback: ["127.0.0.1/8", "::1/128"],
  linklocal: ["169.254.0.0/16", "fe80::/10"],
  uniquelocal: ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"],
};

function addEntry(list: BlockList, entry: string): void {
  const [address = "", prefix] = entry.split("/");
  const family = isIP(address);
  if (family === 0) return;
  const type = family === 4 ? "ipv4" : "ipv6";
  if (prefix === undefined) {
    list.addAddress(address, type);
  } else {
    list.addSubnet(address, Number(prefix), type);
  }
}

/**
 * Resolves the client IP of a Socket.IO handshake with the same trust list
 * Fastify uses for `request.ip`: X-Forwarded-For hops are only honored while
 * the current hop is a trusted proxy, walking from the closest hop outwards.
 */
export function createSocketClientIpResolver(trustProxy: readonly string[]) {
  const trusted = new BlockList();
  for (const raw of trustProxy) {
    const entry = raw.trim().toLowerCase();
    for (const item of NAMED_RANGES[entry] ?? [entry]) addEntry(trusted, item);
  }
  const isTrusted = (address: string) => {
    const family = isIP(address);
    return (
      family !== 0 && trusted.check(address, family === 4 ? "ipv4" : "ipv6")
    );
  };

  return (handshake: {
    address: string;
    headers: Record<string, string | string[] | undefined>;
  }): string => {
    const header = handshake.headers["x-forwarded-for"];
    const hops = (Array.isArray(header) ? header.join(",") : (header ?? ""))
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    let address = handshake.address;
    while (hops.length > 0 && isTrusted(address)) {
      address = hops.pop()!;
    }
    return address;
  };
}
