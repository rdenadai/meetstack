# R5 Operational Resilience and Performance — Benchmark Methodology

## Benchmark Classification: Short vs. Mandatory Soak

Benchmarks are classified into two categories with distinct repetition requirements:

### Short Benchmarks

- **Scope**: Smoke tests, HTTP Baseline, Profiling, per-module validation
- **Repetition**: 3 independent repetitions where technically applicable
- **Soak duration**: No mandatory 120-minute soak; runs are brief (seconds to minutes)
- **Purpose**: Quick validation, development iteration, parameter sweeps

### Mandatory Soak (R5 Requirement)

- **Scope**: Nominal, Elevated, Stress profiles — only the nominal profile (N=100 VUs) requires the full soak as a gate
- **Repetition**: **1 full mandatory run** (repeat only on failure, candidate change, or inconclusive evidence)
- **Soak duration**: 5m warm-up + 2m ramp-up + 120m steady state + 2m ramp-down + 5m cooldown = **134 minutes total**
- **Stress 500 VUs does NOT run for 120 minutes**: The Stress profile uses a maximum of 500 VUs but the 120-minute soak is only mandatory for the Nominal profile. Stress runs may be shortened or use reduced soak durations depending on the test objectives, but this must be explicitly documented per run.
- **Purpose**: Validated resilience over sustained operation; the Nominal soak is the mandatory gate; Elevated and Stress profiles validate margins and breaking points but do not require the full 120-minute mandatory soak unless specifically approved as a candidate change investigation.

> **Critical**: No 3x120m soak per profile. The mandatory soak is **1 run** for Nominal only. Elevated and Stress profiles may have reduced or no soak depending on the test objectives, and this must be documented.

---

## Phases (Mandatory Soak Only)

Each mandatory soak follows this deterministic sequence:

| Phase            | Duration    | Description                                                                                                                                                                                                   |
| ---------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Warm-up**      | 5 minutes   | Allows the system to reach steady-state conditions, JIT compilation to complete, and caches to populate. No metrics are collected during this phase.                                                          |
| **Ramp-up**      | 2 minutes   | Gradually increases load from 0 to the target level. Linear or step-wise progression depending on workload type. Metrics during ramp-up are used for trend analysis but not included in final aggregates.     |
| **Steady state** | 120 minutes | The primary data-collection phase at constant target load. All metrics are collected and aggregated across this period. Must remain uninterrupted unless a failure condition triggers the safe stop criteria. |
| **Ramp-down**    | 2 minutes   | Gradually decreases load from target to 0. Mirrors the ramp-up profile. Used to observe graceful degradation and cleanup.                                                                                     |
| **Cooldown**     | 5 minutes   | System returns to idle. Final metrics snapshot taken after complete idle state is reached.                                                                                                                    |

> **Total mandatory soak duration**: 134 minutes (5 + 2 + 120 + 2 + 5). The Stress profile with 500 VUs does **not** execute the full 120-minute steady state unless explicitly approved as a candidate change investigation.

---

## Reproducibility

To ensure deterministic, repeatable results:

- **Random seeds**: All stochastic elements (e.g., think times, randomized payload selection) use a fixed seed per workload configuration. Seeds are logged at the start of each run.
- **Think-time**: Fixed distribution (e.g., constant 1s, uniform [0.5s, 2s], or normal μ=1s σ=0.2s) per workload profile. Distribution parameters are part of the configuration.
- **Payload sizes**: Defined per workload profile. Payload size is deterministic for a given run.
- **Dataset profile**: A predefined set of data objects representing typical participant/slide states. The same dataset is used across all runs for a given profile.
- **Memory baseline**: Recorded after representative workload stabilization (end of Warm-up phase). This is the baseline for sustained memory growth calculations. Transient memory peaks are separated from sustained growth.
- **Repetitions**:
  - **Short benchmarks**: 3 independent repetitions, mean and standard deviation computed.
  - **Mandatory soak (Nominal profile)**: 1 full run minimum. Repeat only on failure, candidate change, or inconclusive evidence.
- **Safe stop criteria**: The benchmark runner monitors these thresholds and will halt a run if any are breached:
  - CPU utilization > 90% sustained over 30 seconds
  - Memory growth rate > 50 MB/min sustained over 30 minutes (applies during soak only)
  - Error rate > 2% of total requests over 5 minutes
  - Any OOM or fatal process error

All parameters (seeds, think-time distribution, payload sizes, dataset profile, file sizes for heavy operations) are version-controlled in the benchmark configuration YAML files alongside this methodology document.

---

## Metric Definitions

| Metric                                | Definition                                                                         | Unit          | Notes                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------- |
| **Per-endpoint latency p50**          | Median latency for a single endpoint                                               | ms            | Measured per endpoint; per-endpoint budgets take precedence over aggregate when tighter |
| **Aggregate latency p50**             | Weighted median latency across all HTTP endpoints                                  | ms            | Used for overall health; superseded by tighter per-endpoint budgets                     |
| **Per-endpoint latency p95**          | 95th-percentile latency for a single endpoint                                      | ms            |                                                                                         |
| **Aggregate latency p95**             | Weighted 95th-percentile across all HTTP endpoints                                 | ms            |                                                                                         |
| **Per-endpoint latency p99**          | 99th-percentile latency for a single endpoint                                      | ms            |                                                                                         |
| **Aggregate latency p99**             | Weighted 99th-percentile across all HTTP endpoints                                 | ms            |                                                                                         |
| **Real-time latency p95**             | End-to-end latency for real-time events (slide changes, reactions)                 | ms            | Measured from send to receiver display update                                           |
| **Real-time latency p99**             | End-to-end latency p99 for real-time events                                        | ms            |                                                                                         |
| **Throughput per window**             | Events processed per measurement window (e.g., per 10s bucket)                     | events/window | Replaces ambiguous "EPS p95/p99" with per-window granularity                            |
| **Event delivery rate**               | Fraction of sent events successfully delivered within the real-time latency budget | fraction      | Confirmed / total sent                                                                  |
| **Confirmed ops**                     | Participant actions definitively persisted and acknowledged                        | count         | Audit-verified; part of integrity budgets                                               |
| **Rejected ops**                      | Participant actions explicitly rejected (validation failure, auth failure)         | count         | Distinct from uncertain outcomes                                                        |
| **Uncertain outcome ops**             | Actions where final state is undetermined after retry/reconciliation               | count         | Requires manual review; not counted as confirmed or rejected                            |
| **Durable ops effectively recovered** | Actions that were temporarily lost but recovered via replay/reconciliation         | count         | Meets integrity budget of 0 lost confirmed ops                                          |
| **HTTP RPS**                          | Requests per second processed across all endpoints                                 | req/s         | Aggregate across the steady-state window                                                |
| **Open connections**                  | TCP connections currently open between clients and server                          | count         | Snapshot at measurement intervals                                                       |
| **Unique participants**               | Distinct user/device identities that connected during the run                      | count         |                                                                                         |
| **Active participants**               | Participants currently engaged (sent/received within last 10s)                     | count         | Sliding-window subset                                                                   |
| **Virtual Users (VUs)**               | Concurrent simulated clients generating load                                       | count         | May differ from unique participants due to replay/logging behavior                      |

---

## Workload Profiles

| Profile                                | Label | Concurrency                    | Soak Duration                                                                                      | Description                                                                                                                                                                                                                                           |
| -------------------------------------- | ----- | ------------------------------ | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Smoke**                              | S     | 25 VUs                         | None (short benchmark)                                                                             | Quick validation smoke test. Verifies basic functionality under light load.                                                                                                                                                                           |
| **Nominal**                            | N     | 100 VUs                        | **134m mandatory soak** (5m warm-up + 2m ramp-up + 120m steady state + 2m ramp-down + 5m cooldown) | The baseline profile. All performance budgets are validated against this profile. Must pass before any elevated profile is attempted. This is the **only** profile where the 120-minute steady-state soak is mandatory.                               |
| **Elevated**                           | E     | 250 VUs                        | Reduced/No mandatory soak                                                                          | Stress test beyond nominal to identify bottlenecks and verify resilience margins. Soak duration, if any, is reduced and must be documented per run.                                                                                                   |
| **Stress**                             | X     | up to 500 VUs                  | **NOT 120m steady state**                                                                          | Maximum sustainable load. Used to find breaking points and verify recovery. The 120-minute steady-state soak is **not** required for this profile — runs may be shortened, run to failure, or use reduced soak durations as documented per test plan. |
| **Mixed Event Workload**               | —     | 100 VUs with mixed event types | Short benchmark                                                                                    | Combines slide navigation, reactions, and backend operations at nominal concurrency to validate inter-event interference.                                                                                                                             |
| **120-minute Supervised Nominal Soak** | —     | 100 VUs                        | **134m mandatory soak**                                                                            | The primary validation run. All functional and performance requirements must be met sustained over the full 120 minutes with 100 VUs. This is the mandatory gate.                                                                                     |

> **Mandatory gate**: The Nominal profile with its 134-minute mandatory soak is the only profile requiring the full 120-minute steady state. Elevated and Stress profiles do not require the full 120-minute soak; their duration is determined by the test objectives and must be documented. Stress 500 VUs does **not** run for 120 minutes as a mandatory steady state.

---

## Repetition and Averaging

- **Short benchmarks**: 3 independent repetitions. Per-run metrics are collected. The mean and standard deviation are computed across runs. A run is considered a success if all applicable budgets are met.
- **Mandatory soak (Nominal profile)**: **1 full run** minimum. Repeat only on failure, candidate change, or inconclusive evidence. If the mandatory soak fails, the configuration is investigated before proceeding.
- **Elevated and Stress profiles**: Repetition is determined by the test objectives and must be documented. If repeated, results are averaged with standard deviation reported.
- A run is considered a **success** if all budgets in the associated performance-budgets.md are met for that profile's scope.
- If any run fails, the full configuration is investigated before proceeding to higher-load profiles or modifying the test plan.

---
