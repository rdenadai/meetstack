import { describe, expect, it } from "vitest";
import { createSocketClientIpResolver } from "../src/socket-client-ip.js";

const handshake = (address: string, forwarded?: string | string[]) => ({
  address,
  headers: forwarded === undefined ? {} : { "x-forwarded-for": forwarded },
});

describe("createSocketClientIpResolver", () => {
  const resolve = createSocketClientIpResolver(["127.0.0.1", "::1"]);

  it("uses the socket address when there is no forwarded header", () => {
    expect(resolve(handshake("198.51.100.4"))).toBe("198.51.100.4");
  });

  it("honors X-Forwarded-For from a trusted proxy", () => {
    expect(resolve(handshake("127.0.0.1", "203.0.113.7"))).toBe("203.0.113.7");
    expect(resolve(handshake("::ffff:127.0.0.1", "203.0.113.7"))).toBe(
      "203.0.113.7",
    );
    expect(resolve(handshake("::1", ["203.0.113.7"]))).toBe("203.0.113.7");
  });

  it("ignores X-Forwarded-For from untrusted peers", () => {
    expect(resolve(handshake("198.51.100.4", "203.0.113.7"))).toBe(
      "198.51.100.4",
    );
  });

  it("stops at the first untrusted hop so clients cannot spoof their IP", () => {
    expect(resolve(handshake("127.0.0.1", "1.1.1.1, 203.0.113.7"))).toBe(
      "203.0.113.7",
    );
  });

  it("walks through chained trusted proxies, including CIDR and named ranges", () => {
    const chained = createSocketClientIpResolver(["10.0.0.0/8", "loopback"]);
    expect(
      chained(handshake("127.0.0.2", "203.0.113.7, 10.1.2.3, 10.9.9.9")),
    ).toBe("203.0.113.7");
    expect(chained(handshake("10.1.2.3", "10.0.0.5"))).toBe("10.0.0.5");
  });

  it("trusts nothing when the trust list is empty", () => {
    const none = createSocketClientIpResolver([]);
    expect(none(handshake("127.0.0.1", "203.0.113.7"))).toBe("127.0.0.1");
  });
});
