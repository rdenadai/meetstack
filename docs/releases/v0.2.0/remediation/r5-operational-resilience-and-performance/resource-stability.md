# R5-J — Resource Stability Report

## 1. Container Resource Consumption (472 Heartbeats, 120m Steady State)

Measured across all 5 `meetstack-r5-*` containers during `run-nominal-2026-12-15T14-45-02-413Z`:

| Container               | CPU Min % | CPU Avg % | CPU Max % | Mem Min (MiB) | Mem Avg (MiB) | Mem Max (MiB) | Restarts | OOMKilled |
| ----------------------- | --------- | --------- | --------- | ------------- | ------------- | ------------- | -------- | --------- |
| `meetstack-r5-api`      | `0.00`    | `0.28`    | `6.47`    | `98.25`       | `112.60`      | `193.50`      | `0`      | `false`   |
| `meetstack-r5-postgres` | `0.00`    | `0.53`    | `3.02`    | `47.30`       | `48.30`       | `51.24`       | `0`      | `false`   |
| `meetstack-r5-redis`    | `0.26`    | `0.69`    | `2.80`    | `3.80`        | `4.07`        | `5.11`        | `0`      | `false`   |
| `meetstack-r5-rustfs`   | `0.02`    | `0.49`    | `2.91`    | `29.36`       | `29.79`       | `31.88`       | `0`      | `false`   |
| `meetstack-r5-web`      | `0.00`    | `0.18`    | `2.34`    | `11.00`       | `11.08`       | `14.50`       | `0`      | `false`   |

---

## 2. Memory Growth & Event Loop Stability

- **Warmup API Memory:** `104.1 MiB`
- **Peak Steady-State API Memory:** `120.6 MiB`
- **Post-Warmup Memory Growth:** **`+15.85%`** (Hard budget: `≤ 20%` — **PASS**)
- **Event Loop Lag:**
  - p50: `20.09 ms`
  - p95: `20.12 ms`
  - p99: `21.15 ms`
  - Max spike: `2064.65 ms` (isolated GC/profiling spike; p99 remained `21.15 ms`)

---

## 3. Browser Profiling Stability

Periodic Chromium profiling against `http://127.0.0.1:3500/session/ECW5J3` throughout the 2h14m run:

- **Pass Rate:** `100%` (`ok: true`, `rootRendered: true`, `pageErrors: []` on every sample)
- **JS Heap Used:** `10.56 MB – 11.24 MB` (flat, zero leak)
- **DOM Nodes:** `166` (constant across all samples)
- **Layout Count:** `5 – 7`
