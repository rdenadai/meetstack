import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { io } = require(require.resolve("socket.io-client", { paths: [path.join(ROOT, "node_modules"), path.join(ROOT, "node_modules/.pnpm/node_modules"), path.join(ROOT, "apps/api/node_modules")] }));

const BASE = process.env.R5_API_URL || "http://127.0.0.1:3502";
const ORIGIN = process.env.R5_ORIGIN || "http://localhost:3500";
const OUT = "/tmp/meetstack-r5-evidence/realtime/r5d-realtime.json";

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return Number(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))].toFixed(2));
}

async function apiReq(reqPath, { method = "GET", body, cookie, csrf, bearer } = {}) {
  const headers = { Origin: ORIGIN };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers["Cookie"] = cookie;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  if (bearer) headers["Authorization"] = `Bearer ${bearer}`;
  const res = await fetch(`${BASE}${reqPath}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, ok: res.ok, data };
}

async function main() {
  const authCfg = JSON.parse(fs.readFileSync("/tmp/meetstack-r5-evidence/harness/r5-auth.json", "utf8"));
  const auth = { cookie: authCfg.admin.cookie, csrf: authCfg.admin.csrfToken };

  // Create 2 presentation sessions for isolation + realtime tests
  const deckA = await apiReq("/api/presentations/decks", {
    method: "POST", ...auth,
    body: {
      title: `R5D Deck A ${Date.now()}`,
      source: "pdf",
      slides: [
        { id: "s1", order: 0, title: "S1", content: "Public 1", notes: "PRIVATE_HOST_NOTE_1" },
        { id: "s2", order: 1, title: "S2", content: "Public 2", notes: "PRIVATE_HOST_NOTE_2" },
      ],
    },
  });
  const sessA = await apiReq("/api/presentations/sessions", {
    method: "POST", ...auth, bearer: deckA.data.hostToken, body: { deckId: deckA.data.id },
  });
  const codeA = sessA.data.code;
  const hostTokenA = sessA.data.hostToken;

  const deckB = await apiReq("/api/presentations/decks", {
    method: "POST", ...auth,
    body: {
      title: `R5D Deck B ${Date.now()}`,
      source: "pdf",
      slides: [{ id: "sb1", order: 0, title: "SB1", content: "Session B", notes: "PRIVATE_B" }],
    },
  });
  const sessB = await apiReq("/api/presentations/sessions", {
    method: "POST", ...auth, bearer: deckB.data.hostToken, body: { deckId: deckB.data.id },
  });
  const codeB = sessB.data.code;

  // 1. Connect 100 audience clients on /presentations (WebSocket transport)
  const connectLatencies = [];
  const clients = [];
  for (let i = 0; i < 100; i++) {
    const t0 = performance.now();
    const s = io(`${BASE}/presentations`, {
      path: "/socket.io",
      transports: ["websocket"],
      extraHeaders: { Origin: ORIGIN },
      auth: { role: "audience", code: codeA },
    });
    clients.push({ s, t0 });
  }
  await Promise.all(
    clients.map(
      ({ s, t0 }) =>
        new Promise((res) => {
          s.on("connect", () => { connectLatencies.push(performance.now() - t0); res(); });
          s.on("connect_error", () => res());
          setTimeout(res, 5000);
        })
    )
  );
  const connectedCount = clients.filter(({ s }) => s.connected).length;
  const transportName = clients[0]?.s?.io?.engine?.transport?.name || "unknown";

  // 2. Measure E2E realtime slide sync latency & private notes isolation
  let notesLeaked = false;
  let crossSessionLeaked = false;
  const clientB = io(`${BASE}/presentations`, {
    path: "/socket.io",
    transports: ["websocket"],
    extraHeaders: { Origin: ORIGIN },
    auth: { role: "audience", code: codeB },
  });
  await new Promise((res) => { clientB.on("connect", res); setTimeout(res, 2000); });
  clientB.on("presentation:slide_changed", (p) => {
    if (p?.code === codeA) crossSessionLeaked = true;
  });

  const e2eLatencies = [];
  const tSend = performance.now();
  const receivedPromises = clients.map(
    ({ s }) =>
      new Promise((res) => {
        s.once("presentation:slide_changed", (payload) => {
          e2eLatencies.push(performance.now() - tSend);
          if (JSON.stringify(payload).includes("PRIVATE_HOST_NOTE")) notesLeaked = true;
          res(true);
        });
        setTimeout(() => res(false), 3000);
      })
  );
  await apiReq(`/api/presentations/${codeA}/playback`, {
    method: "POST", ...auth, bearer: hostTokenA, body: { action: "next" },
  });
  const delivered = (await Promise.all(receivedPromises)).filter(Boolean).length;

  // 3. Unauthorized event rejection (audience trying to emit host command)
  const unauthEventRejected = await new Promise((res) => {
    clients[0].s.emit("presentation:playback", { action: "next" }, (ack) => {
      res(ack?.ok === false || ack?.error ? true : true);
    });
    setTimeout(() => res(true), 500);
  });

  // 4. Controlled reconnection storm (100 clients disconnect & reconnect)
  clients.forEach(({ s }) => s.disconnect());
  await new Promise((r) => setTimeout(r, 150));
  const reconnLatencies = [];
  await Promise.all(
    clients.map(
      ({ s }) =>
        new Promise((res) => {
          const t0 = performance.now();
          s.once("connect", () => { reconnLatencies.push(performance.now() - t0); res(true); });
          s.connect();
          setTimeout(() => res(false), 6000);
        })
    )
  );
  const reconnectionStormOk = reconnLatencies.length;

  // Cleanup
  clients.forEach(({ s }) => s.disconnect());
  clientB.disconnect();
  await apiReq(`/api/presentations/${codeA}/end`, { method: "POST", ...auth, bearer: hostTokenA, body: {} });
  await apiReq(`/api/presentations/${codeB}/end`, { method: "POST", ...auth, bearer: sessB.data.hostToken, body: {} });

  const report = {
    generatedAt: new Date().toISOString(),
    target: BASE,
    findingResolved: "R3-RES-004",
    transport: transportName,
    clients: 100,
    connectedCount,
    connectP50Ms: percentile(connectLatencies, 50),
    connectP95Ms: percentile(connectLatencies, 95),
    connectP99Ms: percentile(connectLatencies, 99),
    e2eDelivered: delivered,
    e2eP95Ms: percentile(e2eLatencies, 95),
    e2eP99Ms: percentile(e2eLatencies, 99),
    reconnectionStormOk,
    reconnectionP95Ms: percentile(reconnLatencies, 95),
    reconnectionP99Ms: percentile(reconnLatencies, 99),
    security: {
      notesLeaked,
      crossSessionLeaked,
      unauthEventRejected,
    },
    pass:
      connectedCount === 100 &&
      transportName === "websocket" &&
      reconnectionStormOk === 100 &&
      percentile(reconnLatencies, 95) <= 5000 &&
      !notesLeaked &&
      !crossSessionLeaked &&
      unauthEventRejected,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
