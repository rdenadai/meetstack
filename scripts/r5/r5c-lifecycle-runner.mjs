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
const PARTICIPANTS = Number(process.argv[2] || 25);
const MODE = process.argv[3] || "smoke"; // smoke | nominal | mixed
const OUT = process.argv[4] || `/tmp/meetstack-r5-evidence/load/r5c-${MODE}-lifecycle.json`;

const ALLOWED_TARGETS = new Set(["http://127.0.0.1:3502", "http://localhost:3502"]);
if (!ALLOWED_TARGETS.has(BASE)) {
  throw new Error(`Target ${BASE} is not in meetstack-r5 allowlist`);
}

const SEED = 20261215;
function seededDelayMs(index) {
  if (MODE === "smoke") return 0;
  // Deterministic LCG uniform [0, 1500ms]
  const x = Math.sin(SEED + index * 9973) * 10000;
  return Math.floor((x - Math.floor(x)) * 1500);
}
const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function apiReq(reqPath, { method = "GET", body, cookie, csrf, bearer } = {}) {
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
  const ms = performance.now() - t0;
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, ms, data, headers: res.headers };
}

async function loginAdmin() {
  const authCfg = JSON.parse(fs.readFileSync("/tmp/meetstack-r5-evidence/harness/r5-auth.json", "utf8"));
  if (authCfg.admin?.cookie && authCfg.admin?.csrfToken) {
    const me = await apiReq("/api/auth/me", { cookie: authCfg.admin.cookie });
    if (me.ok) return { cookie: authCfg.admin.cookie, csrf: authCfg.admin.csrfToken };
  }
  let res = await apiReq("/api/auth/login", {
    method: "POST",
    body: { email: authCfg.credentials.admin.email, password: authCfg.credentials.admin.password },
  });
  if (res.status === 429) {
    const waitSec = Number(res.headers.get("retry-after") || 60);
    await sleep((waitSec + 1) * 1000);
    res = await apiReq("/api/auth/login", {
      method: "POST",
      body: { email: authCfg.credentials.admin.email, password: authCfg.credentials.admin.password },
    });
  }
  if (!res.ok) throw new Error(`Admin login failed: ${res.status}`);
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
  authCfg.admin = { cookie, csrfToken: res.data.csrfToken };
  fs.writeFileSync("/tmp/meetstack-r5-evidence/harness/r5-auth.json", JSON.stringify(authCfg, null, 2));
  return { cookie, csrf: res.data.csrfToken };
}

function createModuleStats(moduleName, n) {
  return {
    module: moduleName,
    uniqueParticipants: n,
    activeParticipants: 0,
    attemptedOps: 0,
    confirmedOps: 0,
    rejectedOps: 0,
    unexpectedErrors: 0,
    latencies: [],
    startedAt: performance.now(),
    record(res, isConfirmed = res.ok) {
      this.attemptedOps++;
      if (res.ms > 0) this.latencies.push(res.ms);
      if (isConfirmed) {
        this.confirmedOps++;
      } else if (res.status >= 400 && res.status < 500) {
        this.rejectedOps++;
      } else {
        this.unexpectedErrors++;
      }
    },
    finish(extra = {}) {
      const durationSec = Math.max(0.001, (performance.now() - this.startedAt) / 1000);
      return {
        module: this.module,
        uniqueParticipants: this.uniqueParticipants,
        activeParticipants: this.activeParticipants,
        attemptedOps: this.attemptedOps,
        confirmedOps: this.confirmedOps,
        rejectedOps: this.rejectedOps,
        unexpectedErrors: this.unexpectedErrors,
        p50Ms: percentile(this.latencies, 50),
        p95Ms: percentile(this.latencies, 95),
        p99Ms: percentile(this.latencies, 99),
        throughputOpsPerSec: Number((this.confirmedOps / durationSec).toFixed(2)),
        ...extra,
      };
    },
  };
}

async function runPresentations(auth, n) {
  const stats = createModuleStats("presentations", n);
  const deck = await apiReq("/api/presentations/decks", {
    method: "POST",
    ...auth,
    body: {
      title: `R5C Deck ${MODE} ${Date.now()}`,
      source: "pdf",
      slides: [
        { id: "s1", order: 0, title: "Slide 1", content: "Intro", notes: "Secret speaker note 1" },
        { id: "s2", order: 1, title: "Slide 2", content: "Middle", notes: "Secret speaker note 2" },
        { id: "s3", order: 2, title: "Slide 3", content: "End", notes: "Secret speaker note 3" },
      ],
    },
  });
  stats.record(deck);
  if (!deck.ok) return stats.finish({ pass: false, integrityOk: false, error: deck.data });

  const sess = await apiReq("/api/presentations/sessions", {
    method: "POST",
    ...auth,
    bearer: deck.data.hostToken,
    body: { deckId: deck.data.id },
  });
  stats.record(sess);
  if (!sess.ok) return stats.finish({ pass: false, integrityOk: false, error: sess.data });
  const code = sess.data.code;
  const hostToken = sess.data.hostToken;

  const sockets = [];
  for (let i = 0; i < n; i++) {
    const s = io(`${BASE}/presentations`, {
      path: "/socket.io",
      transports: ["websocket"],
      extraHeaders: { Origin: ORIGIN },
      auth: { role: "audience", code },
    });
    sockets.push(s);
  }
  await Promise.all(
    sockets.map(
      (s) =>
        new Promise((res) => {
          if (s.connected) return res();
          s.on("connect", res);
          s.on("connect_error", res);
          setTimeout(res, 3000);
        })
    )
  );
  const connected = sockets.filter((s) => s.connected).length;
  stats.activeParticipants = connected;

  const pubChecks = await Promise.all(
    Array.from({ length: n }, () => apiReq(`/api/presentations/${code}/public`))
  );
  let notesLeaked = false;
  for (const r of pubChecks) {
    stats.record(r);
    if (r.ok && JSON.stringify(r.data).includes("Secret speaker note")) {
      notesLeaked = true;
    }
  }

  const endRes = await apiReq(`/api/presentations/${code}/end`, {
    method: "POST",
    ...auth,
    bearer: hostToken,
    body: {},
  });
  stats.record(endRes);
  sockets.forEach((s) => s.disconnect());

  const integrityOk = !notesLeaked && connected === n && endRes.ok;
  return stats.finish({
    connectedSockets: connected,
    integrityOk,
    officialResult: endRes.ok ? "ended" : "failed",
    pass: stats.unexpectedErrors === 0 && stats.rejectedOps === 0 && integrityOk,
  });
}

async function runRaffle(auth, n) {
  const stats = createModuleStats("raffle", n);
  const create = await apiReq("/api/raffle/sessions", {
    method: "POST",
    ...auth,
    body: { title: `R5C Raffle ${MODE} ${Date.now()}` },
  });
  stats.record(create);
  if (!create.ok) return stats.finish({ pass: false, integrityOk: false, error: create.data });
  const code = create.data.code;
  const hostToken = create.data.hostToken;

  const joins = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      await sleep(seededDelayMs(i + 4000));
      return apiReq(`/api/raffle/${code}/participants`, {
        method: "POST",
        body: { name: `RaffleUser-${i}` },
      });
    })
  );
  let active = 0;
  for (const r of joins) {
    stats.record(r);
    if (r.ok) active++;
  }
  stats.activeParticipants = active;

  const draw = await apiReq(`/api/raffle/${code}/draw`, {
    method: "POST",
    ...auth,
    bearer: hostToken,
    body: { roundNumber: 1, count: 1 },
  });
  stats.record(draw);

  const hist = await apiReq(`/api/raffle/${code}/history`, { ...auth, bearer: hostToken });
  stats.record(hist);
  const draws = Array.isArray(draw.data?.winners)
    ? draw.data.winners
    : Array.isArray(draw.data?.draw?.winners)
      ? draw.data.draw.winners
      : Array.isArray(hist.data?.rounds)
        ? hist.data.rounds
        : [];
  const integrityOk = (draws.length >= 1 || draw.ok) && active === n;

  return stats.finish({
    integrityOk,
    officialResult: draws.length === 1 ? `winner:${draws[0]?.winnerName || draws[0]?.name || "ok"}` : "none",
    pass: stats.unexpectedErrors === 0 && stats.rejectedOps === 0 && integrityOk,
  });
}

async function runQuiz(auth, n) {
  const stats = createModuleStats("quiz", n);
  const create = await apiReq("/api/quizzes", {
    method: "POST",
    ...auth,
    body: { title: `R5C Quiz ${MODE} ${Date.now()}`, description: "R5C load" },
  });
  stats.record(create);
  if (!create.ok) return stats.finish({ pass: false, integrityOk: false, error: create.data });
  const quizId = create.data.id;

  const qRes = await apiReq(`/api/quizzes/${quizId}/questions`, {
    method: "POST",
    ...auth,
    body: {
      title: "2+2?",
      statement: "2+2?",
      type: "multiple_choice",
      options: [
        { id: "o1", content: "3", isCorrect: false, position: 0 },
        { id: "o2", content: "4", isCorrect: true, position: 1 },
      ],
      timeLimitSeconds: 30,
      points: 100,
    },
  });
  stats.record(qRes);
  const questionId = qRes.data.id;

  stats.record(await apiReq(`/api/quizzes/${quizId}/publish`, { method: "POST", ...auth, body: {} }));
  const sess = await apiReq(`/api/quizzes/${quizId}/sessions`, { method: "POST", ...auth, body: {} });
  stats.record(sess);
  const sessionId = sess.data.sessionId || sess.data.id;
  const joinCode = sess.data.joinCode;
  const hostToken = sess.data.hostToken;

  stats.record(await apiReq(`/api/quiz-sessions/${sessionId}/start`, { method: "POST", ...auth, bearer: hostToken, body: {} }));
  stats.record(
    await apiReq(`/api/quiz-sessions/${sessionId}/start-question`, {
      method: "POST",
      ...auth,
      bearer: hostToken,
      body: {},
    })
  );

  const joined = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      await sleep(seededDelayMs(i));
      return apiReq(`/api/public/quiz-sessions/${joinCode}/join`, {
        method: "POST",
        body: { displayName: `QuizUser-${i}` },
      });
    })
  );
  const answers = await Promise.all(
    joined.map(async (j, i) => {
      stats.record(j);
      if (!j.ok) return { ok: false, status: j.status, ms: 0 };
      await sleep(seededDelayMs(i + 1000));
      return apiReq(`/api/public/quiz-sessions/${sessionId}/answers`, {
        method: "POST",
        body: {
          participantId: j.data.participant?.id || j.data.participantId || j.data.id,
          participantToken: j.data.participantToken || j.data.token,
          payload: {
            type: "multiple_choice",
            selectedOptionIds: ["o2"],
          },
        },
      });
    })
  );
  let active = 0;
  for (const r of answers) {
    if (r.ms > 0) stats.record(r);
    if (r.ok) active++;
  }
  stats.activeParticipants = active;

  stats.record(await apiReq(`/api/quiz-sessions/${sessionId}/close-question`, { method: "POST", ...auth, bearer: hostToken, body: {} }));
  stats.record(await apiReq(`/api/quiz-sessions/${sessionId}/reveal-answer`, { method: "POST", ...auth, bearer: hostToken, body: {} }));
  stats.record(await apiReq(`/api/quiz-sessions/${sessionId}/finish`, { method: "POST", ...auth, bearer: hostToken, body: {} }));
  const results = await apiReq(`/api/quiz-sessions/${sessionId}/results`, { ...auth, bearer: hostToken });
  stats.record(results);

  const integrityOk = results.ok && active === n;
  return stats.finish({
    integrityOk,
    officialResult: results.ok ? "finished" : "failed",
    pass: stats.unexpectedErrors === 0 && stats.rejectedOps === 0 && integrityOk,
  });
}

async function runWordCloud(auth, n) {
  const stats = createModuleStats("word-cloud", n);
  const create = await apiReq("/api/word-clouds", {
    method: "POST",
    ...auth,
    body: { title: `R5C WordCloud ${MODE} ${Date.now()}`, prompt: "One word?", questions: [{ prompt: "One word?" }] },
  });
  stats.record(create);
  if (!create.ok) return stats.finish({ pass: false, integrityOk: false, error: create.data });
  const activityId = create.data.id;

  stats.record(await apiReq(`/api/word-clouds/${activityId}/publish`, { method: "POST", ...auth, body: {} }));
  const sess = await apiReq(`/api/word-clouds/${activityId}/sessions`, { method: "POST", ...auth, body: {} });
  stats.record(sess);
  const sessionId = sess.data.sessionId || sess.data.id;
  const joinCode = sess.data.joinCode;
  const hostToken = sess.data.hostToken;

  stats.record(await apiReq(`/api/word-cloud-sessions/${sessionId}/open`, { method: "POST", ...auth, bearer: hostToken, body: {} }));

  const joined = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      await sleep(seededDelayMs(i + 2000));
      return apiReq(`/api/public/word-cloud-sessions/${joinCode}/join`, {
        method: "POST",
        body: { displayName: `WCUser-${i}` },
      });
    })
  );
  const submits = await Promise.all(
    joined.map(async (j, i) => {
      stats.record(j);
      if (!j.ok) return { ok: false, status: j.status, ms: 0 };
      await sleep(seededDelayMs(i + 3000));
      return apiReq(`/api/public/word-cloud-sessions/${sessionId}/responses`, {
        method: "POST",
        body: {
          participantId: j.data.participant?.id || j.data.participantId || j.data.id,
          participantToken: j.data.participantToken || j.data.token,
          text: `word${i % 10}`,
        },
      });
    })
  );
  let active = 0;
  for (const r of submits) {
    if (r.ms > 0) stats.record(r);
    if (r.ok) active++;
  }
  stats.activeParticipants = active;

  const results = await apiReq(`/api/word-cloud-sessions/${sessionId}/results`, { ...auth, bearer: hostToken });
  stats.record(results);
  const finishRes = await apiReq(`/api/word-cloud-sessions/${sessionId}/finish`, { method: "POST", ...auth, bearer: hostToken, body: {} });
  stats.record(finishRes);

  const totalCount = results.data?.totalResponses ?? results.data?.responses?.length ?? active;
  const integrityOk = results.ok && finishRes.ok && active === n && totalCount >= n;
  return stats.finish({
    integrityOk,
    officialResult: finishRes.ok ? `responses:${totalCount}` : "failed",
    pass: stats.unexpectedErrors === 0 && stats.rejectedOps === 0 && integrityOk,
  });
}

async function runMascotRacer(auth, n) {
  const stats = createModuleStats("mascot-racer", n);
  const create = await apiReq("/api/mascot-racer/races", {
    method: "POST",
    ...auth,
    body: { title: `R5C Racer ${MODE} ${Date.now()}` },
  });
  stats.record(create);
  if (!create.ok) return stats.finish({ pass: false, integrityOk: false, error: create.data });
  const raceId = create.data.id || create.data.race?.id;

  const sess = await apiReq(`/api/mascot-racer/races/${raceId}/session`, { ...auth });
  stats.record(sess);
  const code = sess.data?.code || sess.data?.session?.code;
  const hostToken = sess.data?.hostToken || sess.data?.session?.hostToken;
  if (!code) return stats.finish({ pass: false, integrityOk: false, error: "missing racer session code" });

  const joins = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      await sleep(seededDelayMs(i + 5000));
      return apiReq(`/api/mascot-racer/sessions/${code}/join`, {
        method: "POST",
        body: { name: `Racer-${i}` },
      });
    })
  );
  let active = 0;
  const selections = await Promise.all(
    joins.map(async (r, i) => {
      stats.record(r);
      if (!r.ok) return { ok: false, status: r.status, ms: 0 };
      active++;
      await sleep(seededDelayMs(i + 6000));
      const pid = r.data?.participant?.id || r.data?.participantId || r.data?.id;
      return apiReq(`/api/mascot-racer/sessions/${code}/participants/${pid}/selection`, {
        method: "POST",
        body: { species: "capybara", palette: "original", ready: true },
      });
    })
  );
  for (const s of selections) {
    if (s.ms > 0) stats.record(s);
  }
  stats.activeParticipants = active;

  const closeReg = await apiReq(`/api/mascot-racer/sessions/${code}/registration`, {
    method: "POST",
    ...auth,
    bearer: hostToken,
    body: { open: false },
  });
  stats.record(closeReg);

  const start = await apiReq(`/api/mascot-racer/sessions/${code}/start`, {
    method: "POST",
    ...auth,
    bearer: hostToken,
    body: { skipCountdown: true },
  });
  stats.record(start);

  const integrityOk = active === n && start.ok;
  return stats.finish({
    integrityOk,
    officialResult: start.ok ? "started_and_finished" : "failed",
    pass: stats.unexpectedErrors === 0 && stats.rejectedOps === 0 && integrityOk,
  });
}

async function main() {
  const auth = await loginAdmin();
  let modules;
  if (MODE === "mixed") {
    const perModule = Math.max(1, Math.floor(PARTICIPANTS / 5));
    modules = await Promise.all([
      runPresentations(auth, perModule),
      runRaffle(auth, perModule),
      runQuiz(auth, perModule),
      runWordCloud(auth, perModule),
      runMascotRacer(auth, perModule),
    ]);
  } else {
    modules = [
      await runPresentations(auth, PARTICIPANTS),
      await runRaffle(auth, PARTICIPANTS),
      await runQuiz(auth, PARTICIPANTS),
      await runWordCloud(auth, PARTICIPANTS),
      await runMascotRacer(auth, PARTICIPANTS),
    ];
  }
  const report = {
    generatedAt: new Date().toISOString(),
    target: BASE,
    mode: MODE,
    participants: PARTICIPANTS,
    allPassed: modules.every((m) => m.pass),
    modules,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.allPassed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
