import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
const { io } = require(
  path.join(
    REPO_ROOT,
    "node_modules/.pnpm/socket.io-client@4.8.4/node_modules/socket.io-client/build/cjs/index.js",
  ),
);
const { chromium } = require(
  require.resolve("playwright", {
    paths: [path.join(REPO_ROOT, "node_modules/.pnpm/node_modules")],
  }),
);

const args = process.argv.slice(2);
const profileIdx = args.indexOf("--profile");
const PROFILE =
  profileIdx >= 0 && args[profileIdx + 1] ? args[profileIdx + 1] : "nominal";

const cfg = JSON.parse(
  fs.readFileSync(new URL("./soak-config.json", import.meta.url), "utf8"),
);
if (!cfg.profiles[PROFILE]) {
  throw new Error(
    `Unknown profile: ${PROFILE}. Supported: ${Object.keys(cfg.profiles).join(", ")}`,
  );
}

const BASE = process.env.R5_API_URL || "http://127.0.0.1:3502";
const WEB_URL = process.env.R5_WEB_URL || "http://127.0.0.1:3500";
const ORIGIN = process.env.R5_ORIGIN || cfg.origin;

if (!cfg.targetAllowlist.includes(BASE)) {
  throw new Error(`Target API ${BASE} is not in meetstack-r5 allowlist`);
}
if (!cfg.webAllowlist.includes(WEB_URL)) {
  throw new Error(`Target Web ${WEB_URL} is not in meetstack-r5 allowlist`);
}

// Unique non-overwriting run directory
const OUT_BASE = "/tmp/meetstack-r5-evidence/soak";
fs.mkdirSync(OUT_BASE, { recursive: true });
const runStamp = new Date().toISOString().replace(/[:.]/g, "-");
const RUN_DIR = path.join(OUT_BASE, `run-${PROFILE}-${runStamp}`);
if (fs.existsSync(RUN_DIR)) {
  throw new Error(`Refusing to overwrite existing evidence dir: ${RUN_DIR}`);
}
fs.mkdirSync(RUN_DIR, { recursive: true });

const pidFile = path.join(RUN_DIR, "soak.pid");
const logFile = path.join(RUN_DIR, `soak-${PROFILE}.jsonl`);
const summaryFile = path.join(RUN_DIR, `soak-${PROFILE}-summary.json`);
const latestPointer = path.join(OUT_BASE, `latest-${PROFILE}.txt`);
fs.writeFileSync(pidFile, String(process.pid));
fs.writeFileSync(latestPointer, RUN_DIR + "\n");

const DURABLE_STORES = [
  "features-state.json",
  "module-settings.json",
  "settings-state.json",
  "mascot-racer.json",
  "quizzes.json",
  "quiz-sessions.json",
  "word-clouds.json",
];

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return Number(
    s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))].toFixed(2),
  );
}

function parseMemMb(memUsageStr) {
  if (!memUsageStr) return 0;
  const used = String(memUsageStr).split("/")[0]?.trim() || "";
  const m = used.match(/^([\d.]+)\s*([KMG]i?B|B)$/i);
  if (!m) return 0;
  const val = Number(m[1]);
  const unit = m[2].toUpperCase();
  if (unit.startsWith("G")) return Number((val * 1024).toFixed(2));
  if (unit.startsWith("M")) return Number(val.toFixed(2));
  if (unit.startsWith("K")) return Number((val / 1024).toFixed(4));
  return Number((val / (1024 * 1024)).toFixed(6));
}

function parseCpuPct(cpuStr) {
  return Number(String(cpuStr || "0").replace("%", "")) || 0;
}

function logEvent(ev) {
  const safe = {
    ts: new Date().toISOString(),
    pid: process.pid,
    profile: PROFILE,
    ...ev,
  };
  fs.appendFileSync(logFile, JSON.stringify(safe) + "\n");
}

function sampleDockerStats() {
  try {
    const names = cfg.containers.join(" ");
    const raw = execSync(
      `docker stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}" ${names}`,
      { encoding: "utf8", timeout: 8000 },
    ).trim();
    return raw
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [name, cpu, mem] = line.split("|");
        return {
          name,
          cpuPct: parseCpuPct(cpu),
          memMb: parseMemMb(mem),
          memRaw: mem,
        };
      });
  } catch {
    return [];
  }
}

function checkOomKilled() {
  try {
    const names = cfg.containers.join(" ");
    const raw = execSync(
      `docker inspect --format "{{.Name}}|{{.State.OOMKilled}}" ${names}`,
      { encoding: "utf8", timeout: 5000 },
    ).trim();
    return raw
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [name, oom] = line.split("|");
        return { name: name.replace(/^\//, ""), oomKilled: oom === "true" };
      });
  } catch {
    return [];
  }
}

async function sampleBrowserProfile(stagePath) {
  let browser;
  const pageErrors = [];
  const t0 = performance.now();
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => pageErrors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    await page.goto(`${WEB_URL}${stagePath}`, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    await page.waitForTimeout(300);
    const rootLen = await page.evaluate(
      () => document.getElementById("root")?.innerHTML?.length || 0,
    );
    const { metrics } = await cdp.send("Performance.getMetrics");
    const metricMap = Object.fromEntries(metrics.map((m) => [m.name, m.value]));
    await context.close();
    await browser.close();
    return {
      ts: new Date().toISOString(),
      url: `${WEB_URL}${stagePath}`,
      loadMs: Number((performance.now() - t0).toFixed(2)),
      rootRendered: rootLen > 0,
      jsHeapUsedMb: Number(
        ((metricMap.JSHeapUsedSize || 0) / (1024 * 1024)).toFixed(2),
      ),
      jsHeapTotalMb: Number(
        ((metricMap.JSHeapTotalSize || 0) / (1024 * 1024)).toFixed(2),
      ),
      domNodes: metricMap.Nodes || 0,
      layoutCount: metricMap.LayoutCount || 0,
      pageErrors,
      ok: rootLen > 0 && pageErrors.length === 0,
    };
  } catch (err) {
    if (browser) await browser.close().catch(() => {});
    return {
      ts: new Date().toISOString(),
      url: `${WEB_URL}${stagePath}`,
      loadMs: Number((performance.now() - t0).toFixed(2)),
      rootRendered: false,
      pageErrors: [...pageErrors, err.message],
      ok: false,
    };
  }
}

const moduleMetrics = new Map();
const endpointMetrics = new Map();

function ensureBucket(map, key) {
  if (!map.has(key)) {
    map.set(key, { count: 0, errors: 0, latencies: [] });
  }
  return map.get(key);
}

function recordMetric(moduleName, endpointKey, ms, ok) {
  const mb = ensureBucket(moduleMetrics, moduleName);
  mb.count++;
  mb.latencies.push(ms);
  if (!ok) mb.errors++;

  const eb = ensureBucket(endpointMetrics, endpointKey);
  eb.count++;
  eb.latencies.push(ms);
  if (!ok) eb.errors++;
}

async function apiReq(
  reqPath,
  { method = "GET", body, cookie, csrf, bearer, moduleName, endpointKey } = {},
) {
  const t0 = performance.now();
  const headers = { Origin: ORIGIN };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers["Cookie"] = cookie;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  if (bearer) headers["Authorization"] = `Bearer ${bearer}`;
  const res = await fetch(`${BASE}${reqPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ms = Number((performance.now() - t0).toFixed(2));
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (moduleName && endpointKey) {
    recordMetric(moduleName, endpointKey, ms, res.ok);
  }
  return { status: res.status, ok: res.ok, ms, data };
}

function summarizeBucketMap(map) {
  const out = {};
  for (const [key, b] of map.entries()) {
    const errorRatePct =
      b.count > 0 ? Number(((b.errors / b.count) * 100).toFixed(3)) : 0;
    const p50Ms = percentile(b.latencies, 50);
    const p95Ms = percentile(b.latencies, 95);
    const p99Ms = percentile(b.latencies, 99);
    out[key] = {
      count: b.count,
      errors: b.errors,
      errorRatePct,
      p50Ms,
      p95Ms,
      p99Ms,
      budgetPass:
        p50Ms <= cfg.budgets.httpP50Ms &&
        p95Ms <= cfg.budgets.httpP95Ms &&
        p99Ms <= cfg.budgets.httpP99Ms &&
        errorRatePct <= cfg.budgets.maxErrorRatePct,
    };
  }
  return out;
}

function verifyDurableStores() {
  try {
    const verifyScript = `const fs=require("fs"),c=require("crypto"),o={};for(const f of ${JSON.stringify(DURABLE_STORES)}){const p="/app/feature-state/"+f;if(!fs.existsSync(p)){o[f]={exists:false};continue;}const r=fs.readFileSync(p,"utf8");JSON.parse(r);o[f]={exists:true,bytes:Buffer.byteLength(r),validJson:true,sha256:c.createHash("sha256").update(r).digest("hex")};}console.log(JSON.stringify(o));`;
    const stores = JSON.parse(
      execSync(`docker exec meetstack-r5-api node -e '${verifyScript}'`, {
        encoding: "utf8",
        timeout: 10000,
      }).trim(),
    );
    const allValid = DURABLE_STORES.every(
      (s) => stores[s]?.exists && stores[s]?.validJson,
    );
    return {
      expectedCount: DURABLE_STORES.length,
      verifiedCount: Object.values(stores).filter(
        (v) => v.exists && v.validJson,
      ).length,
      allValid,
      stores,
    };
  } catch (err) {
    return {
      expectedCount: DURABLE_STORES.length,
      verifiedCount: 0,
      allValid: false,
      error: err.message,
    };
  }
}

function scanEvidenceForSecrets(dirPath, sensitiveValues) {
  const forbidden = [
    "r5_postgres_secret",
    "r5_storage_secret",
    "r5-bootstrap-token",
    "meetstack_session=",
    "__Host-meetstack_session=",
    ...sensitiveValues.filter((v) => typeof v === "string" && v.length >= 12),
  ];
  const files = fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith(".json") || f.endsWith(".jsonl"));
  const leaks = [];
  for (const f of files) {
    const content = fs.readFileSync(path.join(dirPath, f), "utf8");
    for (const needle of forbidden) {
      if (content.includes(needle)) {
        leaks.push({ file: f, patternLength: needle.length });
      }
    }
  }
  return { scannedFiles: files.length, secretLeakCount: leaks.length, leaks };
}

async function run() {
  const pCfg = cfg.profiles[PROFILE];
  const perModule =
    cfg.participantsPerModule || Math.floor(cfg.participants / 5);
  const manifestPath =
    "/tmp/meetstack-r5-evidence/baseline/pre-soak-candidate-manifest.json";
  const fallbackManifest =
    "/tmp/meetstack-r5-evidence/baseline/candidate-manifest.json";
  const candidate = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    : fs.existsSync(fallbackManifest)
      ? JSON.parse(fs.readFileSync(fallbackManifest, "utf8"))
      : {};

  const authCfg = JSON.parse(
    fs.readFileSync("/tmp/meetstack-r5-evidence/harness/r5-auth.json", "utf8"),
  );
  const auth = {
    cookie: authCfg.admin.cookie,
    csrf: authCfg.admin.csrfToken,
  };
  const sensitiveValues = [auth.cookie, auth.csrf];

  const elMonitor = monitorEventLoopDelay({ resolution: 20 });
  elMonitor.enable();

  let interrupted = false;
  let interruptSignal = null;
  const onSignal = (sig) => {
    if (interrupted) return;
    interrupted = true;
    interruptSignal = sig;
    logEvent({ phase: "signal", status: "received", signal: sig });
  };
  process.on("SIGTERM", () => onSignal("SIGTERM"));
  process.on("SIGINT", () => onSignal("SIGINT"));

  logEvent({
    phase: "init",
    status: "started",
    runDir: RUN_DIR,
    targetApi: BASE,
    targetWeb: WEB_URL,
    origin: ORIGIN,
    participants: cfg.participants,
    participantsPerModule: perModule,
    candidateHead: candidate.head || "unknown",
  });

  const stamp = Date.now();
  const distinctIdentities = new Set();

  // 1) Presentations (20 distinct WebSocket audience clients)
  const presDeck = await apiReq("/api/presentations/decks", {
    method: "POST",
    ...auth,
    body: {
      title: `Soak Deck ${PROFILE} ${stamp}`,
      source: "pdf",
      slides: [
        {
          id: "s1",
          order: 0,
          title: "Soak Slide 1",
          content: "Public 1",
          notes: "PRIVATE_SOAK_NOTE_1",
        },
        {
          id: "s2",
          order: 1,
          title: "Soak Slide 2",
          content: "Public 2",
          notes: "PRIVATE_SOAK_NOTE_2",
        },
      ],
    },
  });
  if (!presDeck.ok) {
    throw new Error(`Failed to create soak deck: ${presDeck.status}`);
  }
  sensitiveValues.push(presDeck.data.hostToken);
  const presSess = await apiReq("/api/presentations/sessions", {
    method: "POST",
    ...auth,
    bearer: presDeck.data.hostToken,
    body: { deckId: presDeck.data.id },
  });
  if (!presSess.ok) {
    throw new Error(
      `Failed to create soak presentation session: ${presSess.status}`,
    );
  }
  const presCode = presSess.data.code;
  const presHostToken = presSess.data.hostToken;
  sensitiveValues.push(presHostToken);

  const presSockets = [];
  for (let i = 0; i < perModule; i++) {
    distinctIdentities.add(`pres-audience-${i}`);
    const s = io(`${BASE}/presentations`, {
      path: "/socket.io",
      transports: ["websocket"],
      extraHeaders: { Origin: ORIGIN },
      auth: { role: "audience", code: presCode },
    });
    presSockets.push(s);
  }
  await Promise.all(
    presSockets.map(
      (s) =>
        new Promise((res) => {
          if (s.connected) return res(true);
          s.once("connect", () => res(true));
          s.once("connect_error", () => res(false));
          setTimeout(() => res(false), 5000);
        }),
    ),
  );

  // 2) Raffle (20 distinct registered participants)
  const raffleSess = await apiReq("/api/raffle/sessions", {
    method: "POST",
    ...auth,
    body: { title: `Soak Raffle ${PROFILE} ${stamp}` },
  });
  if (!raffleSess.ok) {
    throw new Error(`Failed to create soak raffle: ${raffleSess.status}`);
  }
  const raffleCode = raffleSess.data.code;
  const raffleHostToken = raffleSess.data.hostToken;
  sensitiveValues.push(raffleHostToken);
  const raffleParticipants = [];
  for (let i = 0; i < perModule; i++) {
    const r = await apiReq(`/api/raffle/${raffleCode}/participants`, {
      method: "POST",
      body: { name: `SoakRaffle-${i}-${stamp}` },
    });
    if (r.ok) {
      const pid = r.data.participant?.id || r.data.id;
      raffleParticipants.push(pid);
      distinctIdentities.add(`raffle-${pid}`);
    }
  }

  // 3) Quiz (20 distinct joined participants)
  const quizCreate = await apiReq("/api/quizzes", {
    method: "POST",
    ...auth,
    body: { title: `Soak Quiz ${PROFILE} ${stamp}`, description: "Soak" },
  });
  if (!quizCreate.ok) {
    throw new Error(`Failed to create soak quiz: ${quizCreate.status}`);
  }
  const quizId = quizCreate.data.id;
  await apiReq(`/api/quizzes/${quizId}/questions`, {
    method: "POST",
    ...auth,
    body: {
      title: "Soak Q1",
      statement: "2+2?",
      type: "multiple_choice",
      options: [
        { id: "o1", content: "3", isCorrect: false, position: 0 },
        { id: "o2", content: "4", isCorrect: true, position: 1 },
      ],
      timeLimitSeconds: 300,
      points: 100,
    },
  });
  await apiReq(`/api/quizzes/${quizId}/publish`, {
    method: "POST",
    ...auth,
    body: {},
  });
  const quizSess = await apiReq(`/api/quizzes/${quizId}/sessions`, {
    method: "POST",
    ...auth,
    body: {},
  });
  const quizSessionId = quizSess.data.sessionId || quizSess.data.id;
  const quizJoinCode = quizSess.data.joinCode;
  const quizHostToken = quizSess.data.hostToken;
  sensitiveValues.push(quizHostToken);
  await apiReq(`/api/quiz-sessions/${quizSessionId}/start`, {
    method: "POST",
    ...auth,
    bearer: quizHostToken,
    body: {},
  });
  await apiReq(`/api/quiz-sessions/${quizSessionId}/start-question`, {
    method: "POST",
    ...auth,
    bearer: quizHostToken,
    body: {},
  });

  const quizParticipants = [];
  let quizConfirmedAnswers = 0;
  for (let i = 0; i < perModule; i++) {
    const j = await apiReq(`/api/public/quiz-sessions/${quizJoinCode}/join`, {
      method: "POST",
      body: { displayName: `SoakQuiz-${i}-${stamp}` },
    });
    if (j.ok) {
      const pid = j.data.participant?.id || j.data.participantId || j.data.id;
      const ptok = j.data.participantToken || j.data.token;
      quizParticipants.push({ pid, ptok });
      distinctIdentities.add(`quiz-${pid}`);
      const ans = await apiReq(
        `/api/public/quiz-sessions/${quizSessionId}/answers`,
        {
          method: "POST",
          body: {
            participantId: pid,
            participantToken: ptok,
            payload: { type: "multiple_choice", selectedOptionIds: ["o2"] },
          },
        },
      );
      if (ans.ok) quizConfirmedAnswers++;
    }
  }

  // 4) Word Cloud (20 distinct joined participants, 5 questions x 20 max submissions = 2,000 capacity)
  const WC_QUESTION_COUNT = 5;
  const WC_MAX_SUBS_PER_PARTICIPANT = 20;
  let wcQuestionIndex = 0;
  const wcCreate = await apiReq("/api/word-clouds", {
    method: "POST",
    ...auth,
    body: {
      title: `Soak WC ${PROFILE} ${stamp}`,
      prompt: "Soak Q1?",
      questions: Array.from({ length: WC_QUESTION_COUNT }, (_, idx) => ({
        prompt: `Soak Q${idx + 1}?`,
        maxSubmissionsPerParticipant: WC_MAX_SUBS_PER_PARTICIPANT,
        preventDuplicatePerParticipant: false,
      })),
    },
  });
  await apiReq(`/api/word-clouds/${wcCreate.data.id}/publish`, {
    method: "POST",
    ...auth,
    body: {},
  });
  const wcSess = await apiReq(`/api/word-clouds/${wcCreate.data.id}/sessions`, {
    method: "POST",
    ...auth,
    body: {},
  });
  const wcSessionId = wcSess.data.sessionId || wcSess.data.id;
  const wcJoinCode = wcSess.data.joinCode;
  const wcHostToken = wcSess.data.hostToken;
  sensitiveValues.push(wcHostToken);
  await apiReq(`/api/word-cloud-sessions/${wcSessionId}/open`, {
    method: "POST",
    ...auth,
    bearer: wcHostToken,
    body: {},
  });

  const wcParticipants = [];
  for (let i = 0; i < perModule; i++) {
    const j = await apiReq(
      `/api/public/word-cloud-sessions/${wcJoinCode}/join`,
      {
        method: "POST",
        body: { displayName: `SoakWC-${i}-${stamp}` },
      },
    );
    if (j.ok) {
      const pid = j.data.participant?.id || j.data.participantId || j.data.id;
      const ptok = j.data.participantToken || j.data.token;
      wcParticipants.push({ pid, ptok, subCount: 0 });
      distinctIdentities.add(`wc-${pid}`);
    }
  }

  // 5) Mascot Racer (20 distinct joined participants)
  const mrCreate = await apiReq("/api/mascot-racer/races", {
    method: "POST",
    ...auth,
    body: { title: `Soak Racer ${PROFILE} ${stamp}` },
  });
  const mrRaceId = mrCreate.data.id || mrCreate.data.race?.id;
  const mrSess = await apiReq(`/api/mascot-racer/races/${mrRaceId}/session`, {
    ...auth,
  });
  const mrCode = mrSess.data?.code || mrSess.data?.session?.code;
  const mrHostToken = mrSess.data?.hostToken || mrSess.data?.session?.hostToken;
  sensitiveValues.push(mrHostToken);
  const mrParticipants = [];
  for (let i = 0; i < perModule; i++) {
    const j = await apiReq(`/api/mascot-racer/sessions/${mrCode}/join`, {
      method: "POST",
      body: { name: `SoakRacer-${i}-${stamp}` },
    });
    if (j.ok) {
      const pid =
        j.data?.participant?.id || j.data?.participantId || j.data?.id;
      mrParticipants.push(pid);
      distinctIdentities.add(`mr-${pid}`);
      await apiReq(
        `/api/mascot-racer/sessions/${mrCode}/participants/${pid}/selection`,
        {
          method: "POST",
          body: { species: "capybara", palette: "original", ready: true },
        },
      );
    }
  }

  const realtimeLatencies = [];
  let realtimeSent = 0;
  let realtimeDelivered = 0;
  let realtimeNotesLeaked = false;
  let wcConfirmedResponses = 0;
  let aborted = false;
  let abortReason = null;
  let consecutiveCpuBreaches = 0;
  let warmupApiMemMb = null;
  let peakSteadyApiMemMb = 0;
  let steadyStartTs = null;
  const browserProfiles = [];

  browserProfiles.push(await sampleBrowserProfile(`/session/${presCode}`));

  const phases = [
    ["warmup", pCfg.warmupMs],
    ["ramp_up", pCfg.rampUpMs],
    ["steady_state", pCfg.steadyStateMs],
    ["ramp_down", pCfg.rampDownMs],
    ["cooldown", pCfg.cooldownMs],
  ];

  let slideToggle = 0;
  let globalTick = 0;

  for (const [phase, durationMs] of phases) {
    if (aborted || interrupted) break;
    const end = Date.now() + durationMs;
    if (phase === "steady_state") steadyStartTs = Date.now();
    logEvent({ phase, status: "enter", durationMs });

    while (Date.now() < end && !aborted && !interrupted) {
      globalTick++;
      const activePerMod =
        phase === "warmup" || phase === "cooldown"
          ? Math.max(4, Math.floor(perModule / 4))
          : phase === "ramp_up" || phase === "ramp_down"
            ? Math.max(10, Math.floor(perModule / 2))
            : perModule;

      const batch = [];
      for (let i = 0; i < Math.min(activePerMod, perModule); i++) {
        batch.push(
          apiReq(`/api/presentations/${presCode}/public`, {
            moduleName: "presentations",
            endpointKey: "GET /api/presentations/:code/public",
          }),
        );
      }
      for (
        let i = 0;
        i < Math.min(activePerMod, raffleParticipants.length);
        i++
      ) {
        batch.push(
          apiReq(`/api/raffle/${raffleCode}/public`, {
            moduleName: "raffle",
            endpointKey: "GET /api/raffle/:code/public",
          }),
        );
      }
      for (
        let i = 0;
        i < Math.min(activePerMod, quizParticipants.length);
        i++
      ) {
        batch.push(
          apiReq(`/api/public/quiz-sessions/${quizJoinCode}`, {
            moduleName: "quiz",
            endpointKey: "GET /api/public/quiz-sessions/:id",
          }),
        );
      }
      const wcIdx = globalTick % Math.max(1, wcParticipants.length);
      const wcActor = wcParticipants[wcIdx];
      if (wcActor) {
        if (
          wcActor.subCount >= WC_MAX_SUBS_PER_PARTICIPANT &&
          wcQuestionIndex + 1 < WC_QUESTION_COUNT
        ) {
          await apiReq(`/api/word-cloud-sessions/${wcSessionId}/next`, {
            method: "POST",
            ...auth,
            bearer: wcHostToken,
            body: {},
          });
          await apiReq(`/api/word-cloud-sessions/${wcSessionId}/open`, {
            method: "POST",
            ...auth,
            bearer: wcHostToken,
            body: {},
          });
          wcQuestionIndex += 1;
          for (const p of wcParticipants) p.subCount = 0;
        }
        batch.push(
          apiReq(`/api/public/word-cloud-sessions/${wcSessionId}/responses`, {
            method: "POST",
            body: {
              participantId: wcActor.pid,
              participantToken: wcActor.ptok,
              text: `soak${globalTick % 12}`,
            },
            moduleName: "word-cloud",
            endpointKey: "POST /api/public/word-cloud-sessions/:id/responses",
          }).then((r) => {
            if (r.ok) {
              wcConfirmedResponses++;
              wcActor.subCount++;
            }
            return r;
          }),
        );
      }
      for (let i = 0; i < Math.min(activePerMod, wcParticipants.length); i++) {
        batch.push(
          apiReq(`/api/public/word-cloud-sessions/${wcJoinCode}`, {
            moduleName: "word-cloud",
            endpointKey: "GET /api/public/word-cloud-sessions/:id",
          }),
        );
      }
      for (let i = 0; i < Math.min(activePerMod, mrParticipants.length); i++) {
        batch.push(
          apiReq(`/api/mascot-racer/sessions/${mrCode}/public`, {
            moduleName: "mascot-racer",
            endpointKey: "GET /api/mascot-racer/sessions/:code/public",
          }),
        );
      }

      slideToggle = slideToggle === 0 ? 1 : 0;
      const connectedSockets = presSockets.filter((s) => s.connected);
      const tSend = performance.now();
      const rtPromises = connectedSockets.map(
        (s) =>
          new Promise((res) => {
            const onEvt = (payload) => {
              realtimeLatencies.push(performance.now() - tSend);
              if (JSON.stringify(payload).includes("PRIVATE_SOAK_NOTE")) {
                realtimeNotesLeaked = true;
              }
              res(true);
            };
            s.once("presentation:slide_changed", onEvt);
            setTimeout(() => {
              s.off("presentation:slide_changed", onEvt);
              res(false);
            }, 3000);
          }),
      );
      realtimeSent += connectedSockets.length;
      const navPromise = apiReq(`/api/presentations/${presCode}/nav`, {
        method: "POST",
        ...auth,
        bearer: presHostToken,
        body: { slideIndex: slideToggle, stepIndex: 0 },
        moduleName: "presentations",
        endpointKey: "POST /api/presentations/:code/nav",
      });

      const [, , rtRes] = await Promise.all([
        Promise.all(batch),
        navPromise,
        Promise.all(rtPromises),
      ]);
      realtimeDelivered += rtRes.filter(Boolean).length;

      if (globalTick % (pCfg.browserProfileEveryTicks || 10) === 0) {
        browserProfiles.push(
          await sampleBrowserProfile(`/session/${presCode}`),
        );
      }

      const stats = sampleDockerStats();
      const apiStat = stats.find((s) => s.name === "meetstack-r5-api");
      if (apiStat) {
        if (phase === "warmup") {
          warmupApiMemMb = apiStat.memMb;
        } else if (phase === "steady_state") {
          if (warmupApiMemMb === null) warmupApiMemMb = apiStat.memMb;
          if (apiStat.memMb > peakSteadyApiMemMb) {
            peakSteadyApiMemMb = apiStat.memMb;
          }
        }
        if (apiStat.cpuPct > cfg.safeStop.maxCpuPct) {
          consecutiveCpuBreaches++;
        } else {
          consecutiveCpuBreaches = 0;
        }
      }

      const totals = Array.from(moduleMetrics.values()).reduce(
        (acc, b) => ({ ops: acc.ops + b.count, errs: acc.errs + b.errors }),
        { ops: 0, errs: 0 },
      );
      const errPct = totals.ops > 0 ? (totals.errs / totals.ops) * 100 : 0;
      const elLagP95 = Number((elMonitor.percentile(95) / 1e6).toFixed(2));
      const elLagMax = Number((elMonitor.max / 1e6).toFixed(2));

      logEvent({
        phase,
        heartbeat: true,
        tick: globalTick,
        activeParticipants: distinctIdentities.size,
        totalOps: totals.ops,
        errorOps: totals.errs,
        errorRatePct: Number(errPct.toFixed(3)),
        realtimeDeliveryPct:
          realtimeSent > 0
            ? Number(((realtimeDelivered / realtimeSent) * 100).toFixed(2))
            : 100,
        realtimeP95Ms: percentile(realtimeLatencies.slice(-500), 95),
        eventLoopLagP95Ms: elLagP95,
        eventLoopLagMaxMs: elLagMax,
        services: stats,
      });

      if (totals.ops >= 20 && errPct > cfg.safeStop.maxErrorRatePct) {
        aborted = true;
        abortReason = `errorRatePct ${errPct.toFixed(2)}% > ${cfg.safeStop.maxErrorRatePct}%`;
      } else if (
        consecutiveCpuBreaches >= (cfg.safeStop.consecutiveCpuBreaches || 3)
      ) {
        aborted = true;
        abortReason = `API CPU > ${cfg.safeStop.maxCpuPct}% for ${consecutiveCpuBreaches} consecutive samples`;
      } else if (
        phase === "steady_state" &&
        steadyStartTs &&
        warmupApiMemMb &&
        apiStat
      ) {
        const elapsedMin = Math.max(1, (Date.now() - steadyStartTs) / 60000);
        const growthMbPerMin = (apiStat.memMb - warmupApiMemMb) / elapsedMin;
        if (
          elapsedMin >= 2 &&
          growthMbPerMin > cfg.safeStop.maxMemGrowthMbPerMin
        ) {
          aborted = true;
          abortReason = `API memory growth ${growthMbPerMin.toFixed(2)} MB/min > ${cfg.safeStop.maxMemGrowthMbPerMin} MB/min`;
        }
      }

      if (aborted) {
        logEvent({ phase, status: "safe_stop_triggered", reason: abortReason });
        break;
      }

      const sleepMs = Math.min(
        pCfg.heartbeatIntervalMs,
        Math.max(250, end - Date.now()),
      );
      if (sleepMs > 0 && !interrupted) {
        await new Promise((r) => setTimeout(r, sleepMs));
      }
    }
    logEvent({ phase, status: "exit" });
  }

  if (!interrupted) {
    browserProfiles.push(await sampleBrowserProfile(`/session/${presCode}`));
  }

  presSockets.forEach((s) => s.disconnect());
  await apiReq(`/api/presentations/${presCode}/end`, {
    method: "POST",
    ...auth,
    bearer: presHostToken,
    body: {},
  }).catch(() => {});

  const wcResults = await apiReq(
    `/api/word-cloud-sessions/${wcSessionId}/results`,
    { ...auth, bearer: wcHostToken },
  );
  const wcPersistedCount =
    wcResults.data?.totalResponses ?? wcResults.data?.responses?.length ?? 0;
  const rafflePub = await apiReq(`/api/raffle/${raffleCode}/public`);
  const rafflePersistedCount =
    rafflePub.data?.participantCount ?? raffleParticipants.length;
  const quizResults = await apiReq(
    `/api/quiz-sessions/${quizSessionId}/results`,
    { ...auth, bearer: quizHostToken },
  );
  const mrPub = await apiReq(`/api/mascot-racer/sessions/${mrCode}/public`);
  const durableStoresAudit = verifyDurableStores();
  const oomChecks = checkOomKilled();
  const anyOom = oomChecks.some((c) => c.oomKilled);

  const durableAudit = {
    wordCloudConfirmedClient: wcConfirmedResponses,
    wordCloudPersistedServer: wcPersistedCount,
    wordCloudLostOps: Math.max(0, wcConfirmedResponses - wcPersistedCount),
    raffleRegisteredClient: raffleParticipants.length,
    rafflePersistedServer: rafflePersistedCount,
    quizConfirmedAnswers,
    quizResultsOk: quizResults.ok,
    mascotRacerPublicOk: mrPub.ok,
    durableStores: durableStoresAudit,
    zeroLostConfirmedOps:
      wcPersistedCount >= wcConfirmedResponses &&
      rafflePersistedCount >= raffleParticipants.length &&
      durableStoresAudit.allValid,
  };

  const modulesSummary = summarizeBucketMap(moduleMetrics);
  const endpointsSummary = summarizeBucketMap(endpointMetrics);
  const allLatencies = Array.from(moduleMetrics.values()).flatMap(
    (b) => b.latencies,
  );
  const totalOps = Array.from(moduleMetrics.values()).reduce(
    (a, b) => a + b.count,
    0,
  );
  const errorOps = Array.from(moduleMetrics.values()).reduce(
    (a, b) => a + b.errors,
    0,
  );
  const errorRatePct =
    totalOps > 0 ? Number(((errorOps / totalOps) * 100).toFixed(3)) : 0;
  const realtimeDeliveryPct =
    realtimeSent > 0
      ? Number(((realtimeDelivered / realtimeSent) * 100).toFixed(2))
      : 0;
  const realtimeP95Ms = percentile(realtimeLatencies, 95);
  const realtimeP99Ms = percentile(realtimeLatencies, 99);
  const postWarmupMemGrowthPct =
    warmupApiMemMb && peakSteadyApiMemMb
      ? Number(
          (
            ((peakSteadyApiMemMb - warmupApiMemMb) / warmupApiMemMb) *
            100
          ).toFixed(2),
        )
      : 0;

  const eventLoopLag = {
    p50Ms: Number((elMonitor.percentile(50) / 1e6).toFixed(2)),
    p95Ms: Number((elMonitor.percentile(95) / 1e6).toFixed(2)),
    p99Ms: Number((elMonitor.percentile(99) / 1e6).toFixed(2)),
    maxMs: Number((elMonitor.max / 1e6).toFixed(2)),
  };
  elMonitor.disable();

  const exitCode = interrupted
    ? interruptSignal === "SIGTERM"
      ? 143
      : 130
    : aborted
      ? 1
      : 0;

  const allModuleBudgetsPass = Object.values(modulesSummary).every(
    (m) => m.budgetPass,
  );
  const allEndpointBudgetsPass = Object.values(endpointsSummary).every(
    (e) => e.budgetPass,
  );
  const realtimePass =
    realtimeDelivered > 0 &&
    realtimeDeliveryPct >= cfg.budgets.minRealtimeDeliveryPct &&
    realtimeP95Ms <= cfg.budgets.realtimeP95Ms &&
    realtimeP99Ms <= cfg.budgets.realtimeP99Ms &&
    !realtimeNotesLeaked;
  const browserPass =
    browserProfiles.length > 0 && browserProfiles.every((b) => b.ok);
  const resourcePass =
    !anyOom && postWarmupMemGrowthPct <= cfg.budgets.maxPostWarmupMemGrowthPct;

  const summary = {
    generatedAt: new Date().toISOString(),
    profile: PROFILE,
    runDir: RUN_DIR,
    targetApi: BASE,
    targetWeb: WEB_URL,
    candidateHead: candidate.head || "unknown",
    distinctActiveParticipants: distinctIdentities.size,
    configuredParticipants: cfg.participants,
    interrupted,
    interruptSignal,
    aborted,
    abortReason,
    totalOps,
    errorOps,
    errorRatePct,
    p50Ms: percentile(allLatencies, 50),
    p95Ms: percentile(allLatencies, 95),
    p99Ms: percentile(allLatencies, 99),
    modules: modulesSummary,
    endpoints: endpointsSummary,
    realtime: {
      sent: realtimeSent,
      delivered: realtimeDelivered,
      deliveryRatePct: realtimeDeliveryPct,
      p50Ms: percentile(realtimeLatencies, 50),
      p95Ms: realtimeP95Ms,
      p99Ms: realtimeP99Ms,
      notesLeaked: realtimeNotesLeaked,
      pass: realtimePass,
    },
    eventLoopLag,
    resources: {
      warmupApiMemMb,
      peakSteadyApiMemMb,
      postWarmupMemGrowthPct,
      oomChecks,
      anyOom,
      pass: resourcePass,
    },
    browserProfiling: {
      samples: browserProfiles,
      pass: browserPass,
    },
    durableAudit,
    secretScan: { pending: true },
    exitCode,
    pass: false,
  };

  fs.writeFileSync(summaryFile, JSON.stringify(summary, null, 2));
  const secretScan = scanEvidenceForSecrets(RUN_DIR, sensitiveValues);
  summary.secretScan = secretScan;
  summary.pass =
    !aborted &&
    !interrupted &&
    distinctIdentities.size === cfg.participants &&
    allModuleBudgetsPass &&
    allEndpointBudgetsPass &&
    realtimePass &&
    browserPass &&
    resourcePass &&
    durableAudit.zeroLostConfirmedOps &&
    secretScan.secretLeakCount === 0;
  summary.exitCode = interrupted ? exitCode : summary.pass ? 0 : 1;

  fs.writeFileSync(summaryFile, JSON.stringify(summary, null, 2));
  logEvent({
    phase: "complete",
    status: "done",
    exitCode: summary.exitCode,
    pass: summary.pass,
  });
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.exitCode);
}

run().catch((err) => {
  logEvent({ phase: "error", message: err.message, exitCode: 1 });
  console.error(err);
  process.exit(1);
});
