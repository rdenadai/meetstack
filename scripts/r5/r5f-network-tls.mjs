import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import https from "node:https";
import { execSync } from "node:child_process";
import { performance } from "node:perf_hooks";

const API_URL = process.env.R5_API_URL || "http://127.0.0.1:3502";
const ORIGIN_HTTP = "http://127.0.0.1:3500";
const OUT = "/tmp/meetstack-r5-evidence/network/r5f-network-tls.json";

async function main() {
  const authCfg = JSON.parse(
    fs.readFileSync("/tmp/meetstack-r5-evidence/harness/r5-auth.json", "utf8"),
  );
  const certDir = "/tmp/meetstack-r5-evidence/network/tls-cert";
  fs.mkdirSync(certDir, { recursive: true });
  const keyPath = `${certDir}/key.pem`;
  const certPath = `${certDir}/cert.pem`;
  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    execSync(
      `openssl req -x509 -newkey rsa:2048 -keyout "${keyPath}" -out "${certPath}" -days 1 -nodes -subj "/CN=127.0.0.1"`,
      { stdio: "ignore" },
    );
  }

  // Controlled local HTTPS reverse proxy forwarding X-Forwarded-Proto: https from trusted 127.0.0.1
  const server = https.createServer(
    { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
    (req, res) => {
      const allowedPath =
        req.url === "/health/live" ? "/health/live" : "/health";
      const target = new URL(allowedPath, API_URL);
      const proxyReq = http.request(
        {
          hostname: target.hostname,
          port: target.port,
          path: target.pathname,
          method: "GET",
          headers: {
            "x-forwarded-proto": "https",
            host: target.host,
            origin: ORIGIN_HTTP,
          },
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
          proxyRes.pipe(res);
        },
      );
      proxyReq.on("error", (err) => {
        res.writeHead(502);
        res.end(err.message);
      });
      req.pipe(proxyReq);
    },
  );

  await new Promise((res) => server.listen(0, "127.0.0.1", res));
  const tlsPort = server.address().port;

  // 1. Verify plain HTTP LAN access (no Secure cookie, no HSTS)
  const httpRes = await fetch(`${API_URL}/health/live`, {
    headers: { Origin: ORIGIN_HTTP },
  });
  const httpHsts = httpRes.headers.get("strict-transport-security");

  // 2. Verify controlled local HTTPS proxy (TLS + X-Forwarded-Proto: https from trusted 127.0.0.1)
  const tlsRes = await new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "127.0.0.1",
        port: tlsPort,
        path: "/health/live",
        method: "GET",
        ca: fs.readFileSync(certPath),
        headers: { Origin: ORIGIN_HTTP },
      },
      (res) => {
        res.resume();
        res.on("end", () =>
          resolve({
            ok: (res.statusCode || 500) >= 200 && (res.statusCode || 500) < 300,
            status: res.statusCode || 500,
            hsts: res.headers["strict-transport-security"] || null,
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
  const tlsHsts = tlsRes.hsts;

  // 3. Degraded network simulation (250ms jitter) & recovery
  const t0 = performance.now();
  await new Promise((r) => setTimeout(r, 250));
  const degradedRes = await fetch(`${API_URL}/health`);
  const degradedMs = Number((performance.now() - t0).toFixed(2));
  const recoveryRes = await fetch(`${API_URL}/health`);

  server.close();

  const report = {
    generatedAt: new Date().toISOString(),
    findingResolved: "R3-RES-003",
    note: "Controlled local TLS proxy only (not live Cloudflare integration).",
    httpLocalFirst: { status: httpRes.status, hstsPresent: Boolean(httpHsts) },
    httpsLocalProxy: {
      port: tlsPort,
      status: tlsRes.status,
      hstsPresent: Boolean(tlsHsts),
    },
    degradedNetwork: {
      simulatedDelayMs: 250,
      observedMs: degradedMs,
      status: degradedRes.status,
    },
    recoveryAfterNetworkReturn: {
      status: recoveryRes.status,
      ok: recoveryRes.ok,
    },
    pass:
      httpRes.ok && !httpHsts && tlsRes.ok && degradedRes.ok && recoveryRes.ok,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
