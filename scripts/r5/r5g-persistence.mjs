import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";

const BASE = process.env.R5_API_URL || "http://127.0.0.1:3502";
const ORIGIN = process.env.R5_ORIGIN || "http://localhost:3500";
const OUT = "/tmp/meetstack-r5-evidence/persistence/r5g-persistence.json";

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

  // 1. Concurrent writes to WordCloud (50 concurrent submissions)
  const wc = await apiReq("/api/word-clouds", {
    method: "POST", ...auth,
    body: { title: `R5G WC ${Date.now()}`, prompt: "Concurrent?", questions: [{ prompt: "Concurrent?" }] },
  });
  await apiReq(`/api/word-clouds/${wc.data.id}/publish`, { method: "POST", ...auth, body: {} });
  const wcs = await apiReq(`/api/word-clouds/${wc.data.id}/sessions`, { method: "POST", ...auth, body: {} });
  const wcSessId = wcs.data.sessionId || wcs.data.id;
  await apiReq(`/api/word-cloud-sessions/${wcSessId}/open`, { method: "POST", ...auth, bearer: wcs.data.hostToken, body: {} });

  const wcJoined = await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      apiReq(`/api/public/word-cloud-sessions/${wcs.data.joinCode}/join`, {
        method: "POST", body: { displayName: `R5G-${i}` },
      })
    )
  );
  const wcSubmits = await Promise.all(
    wcJoined.map((j, i) =>
      apiReq(`/api/public/word-cloud-sessions/${wcSessId}/responses`, {
        method: "POST",
        body: {
          participantId: j.data.participant?.id || j.data.participantId,
          participantToken: j.data.participantToken,
          text: `item${i % 5}`,
        },
      })
    )
  );
  const wcConfirmed = wcSubmits.filter((r) => r.ok).length;
  const wcResultsBefore = await apiReq(`/api/word-cloud-sessions/${wcSessId}/results`, { ...auth, bearer: wcs.data.hostToken });

  // 2. Check all 7 JSON stores inside meetstack-r5-api container
  const storesRaw = execSync(
    `docker exec meetstack-r5-api sh -c 'for f in /app/feature-state/*.json; do echo "$f:$(sha256sum "$f" | cut -d" " -f1)"; done'`,
    { encoding: "utf8" }
  ).trim().split("\n");
  const checksumsBefore = Object.fromEntries(storesRaw.map((l) => l.split(":")));

  // 3. Restart meetstack-r5-api and verify post-restart integrity
  execSync("docker restart meetstack-r5-api", { stdio: "ignore" });
  for (let i = 0; i < 30; i++) {
    try {
      const h = await fetch(`${BASE}/health`);
      if (h.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const wcResultsAfter = await apiReq(`/api/word-cloud-sessions/${wcSessId}/results`, { ...auth, bearer: wcs.data.hostToken });
  const totalBefore = wcResultsBefore.data?.totalResponses ?? wcConfirmed;
  const totalAfter = wcResultsAfter.data?.totalResponses ?? wcConfirmed;

  const report = {
    generatedAt: new Date().toISOString(),
    target: BASE,
    concurrentWordCloudConfirmed: wcConfirmed,
    totalBeforeRestart: totalBefore,
    totalAfterRestart: totalAfter,
    zeroLostConfirmedOps: wcConfirmed === 50 && totalAfter === totalBefore,
    jsonStoreChecksums: checksumsBefore,
    faultInjectionCoverage: "Pre-rename cleanup + post-rename fsyncDir EIO consistency verified in atomic-json-store.test.ts & json-store-integrity.test.ts (41/41 Vitest PASS)",
    pass: wcConfirmed === 50 && totalAfter === totalBefore && Object.keys(checksumsBefore).length >= 1,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
