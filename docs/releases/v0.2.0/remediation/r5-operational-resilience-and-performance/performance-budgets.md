# R5 Operational Resilience and Performance — Performance Budgets

## Common HTTP Operations (Nominal Profile, N=100 VUs)

These budgets apply to all standard HTTP API endpoints during the nominal workload. All thresholds are **hard limits** — a single violation anywhere in the run triggers a fail. **No retroactive budget weakening is permitted** — budgets may only be strengthened (stricter) after evidence review, never relaxed.

| Metric                       | Target                                | Threshold                |
| ---------------------------- | ------------------------------------- | ------------------------ |
| **Per-endpoint latency p50** | ≤ 100 ms                              | ≤ 100 ms                 |
| **Aggregate latency p50**    | ≤ 100 ms (weighted across endpoints)  | ≤ 100 ms                 |
| **Per-endpoint latency p95** | ≤ 300 ms                              | ≤ 300 ms                 |
| **Aggregate latency p95**    | ≤ 300 ms (weighted across endpoints)  | ≤ 300 ms                 |
| **Per-endpoint latency p99** | ≤ 1000 ms                             | ≤ 1000 ms                |
| **Aggregate latency p99**    | ≤ 1000 ms (weighted across endpoints) | ≤ 1000 ms                |
| **Unexpected error rate**    | ≤ 0.5%                                | ≤ 0.5% of total requests |

> **Per-endpoint vs Aggregate**: Per-endpoint budgets take precedence when they are tighter than the aggregate. The aggregate is a weighted average across all HTTP endpoints combined. These four latency metrics are the common HTTP core budgets; all other budgets (real-time, heavy ops, integrity) are separate and independent.

---

## Real-Time End-to-End Delivery (Nominal Profile, N=100 VUs)

Budgets for Socket.IO / WebSocket real-time event delivery. Measured on per-window throughput and end-to-end latency from sender to receiver display. **No retroactive budget weakening is permitted**.

| Metric                        | Target                                        | Threshold            |
| ----------------------------- | --------------------------------------------- | -------------------- |
| **Real-time latency p95**     | ≤ 500 ms                                      | ≤ 500 ms             |
| **Real-time latency p99**     | ≤ 1500 ms                                     | ≤ 1500 ms            |
| **Throughput per window p95** | ≥ 80% of configured event rate per 10s window | ≥ 80% per 10s window |
| **Throughput per window p99** | ≥ 70% of configured event rate per 10s window | ≥ 70% per 10s window |
| **Event delivery rate**       | Confirmed deliveries / total sent events      | ≥ 95%                | Confirmed ops per integrity budget |

> **Technical clarification**: "EPS p95/p99" is replaced with **throughput per window** (events processed per measurement window, e.g., per 10s bucket) and **event delivery rate** (confirmed deliveries divided by total sent events). This provides per-window granularity rather than a single percentile, making it interpretable for diagnosing transient vs sustained delivery issues. The delivery rate is the fraction of sent events that are confirmed delivered within the real-time latency budget.

> **Confirmed ops** are counted toward the integrity budget of 0 lost confirmed ops. Rejected and uncertain outcome ops are tracked separately and do not count toward lost confirmed ops if they were explicitly rejected or could not be resolved via reconciliation.

---

## Reconnection After Network Return

When a participant's network is interrupted and then restored, the system must reconnect and resume operation without manual intervention.

| Metric                    | Target | Threshold |
| ------------------------- | ------ | --------- |
| **Reconnection p95 time** | ≤ 3 s  | ≤ 5 s     |

> Measured from the moment the network interface becomes available to the moment the participant's client is back in the "active" state and events are flowing. A hard ≤ 5 s threshold ensures the soak test can proceed without stall.

---

## Functional Recovery After API Restart

When the backend API is restarted (e.g., deployment, crash recovery), all connected clients must recover functional operation within this window.

| Metric                 | Target | Threshold |
| ---------------------- | ------ | --------- |
| **Full recovery time** | —      | ≤ 30 s    |

> "Full recovery" means: all participants have reconnected, all pending operations have been retried or resolved, the slide state on all displays is consistent, and no manual intervention is required. Measured from the API restart event to the last participant reaching functional state.

---

## Heavy Operations — Separate Budgets (Not Mixed into Common HTTP)

Heavy operations have dedicated budgets that are **independent** of the common HTTP budgets above. They are evaluated separately and do not substitute for the common budgets. **No retroactive budget weakening is permitted**.

### PDF / PPTX / Slidev ZIP Upload & Import

> **File size documentation**: Budgets apply with representative file sizes as documented per test configuration. A 331-byte synthetic PDF used in minimal testing is **NOT** full import performance approval. Real-world PDFs, PPTXs, and Slidev ZIPs have larger sizes and longer processing times; budgets must be validated with representative file sizes that match expected operational workloads.

| Metric                    | Target | Threshold                               |
| ------------------------- | ------ | --------------------------------------- |
| **Upload p95 latency**    | —      | ≤ 5 s (with representative file sizes)  |
| **Upload p99 latency**    | —      | ≤ 15 s (with representative file sizes) |
| **Import p95 latency**    | —      | ≤ 10 s (with representative file sizes) |
| **Import p99 latency**    | —      | ≤ 30 s (with representative file sizes) |
| **Unexpected error rate** | —      | ≤ 1% of upload/import attempts          |

> **File size requirement**: Each heavy-operation budget must be validated with file sizes that represent realistic participant workloads. The 331-byte synthetic PDF is a minimal test artifact only; it does not constitute approval for full-import performance with production-sized files.

### Downloads

| Metric                    | Target | Threshold                 |
| ------------------------- | ------ | ------------------------- |
| **Download p95 latency**  | —      | ≤ 3 s                     |
| **Download p99 latency**  | —      | ≤ 8 s                     |
| **Unexpected error rate** | —      | ≤ 1% of download attempts |

### Exports (Slidev ZIP, PDF, PPTX)

| Metric                    | Target | Threshold               |
| ------------------------- | ------ | ----------------------- |
| **Export p95 latency**    | —      | ≤ 5 s                   |
| **Export p99 latency**    | —      | ≤ 15 s                  |
| **Unexpected error rate** | —      | ≤ 1% of export attempts |

### Backup / Restore

Backup and restore are separated from normal online operations and must preserve R4 write-quiescence guarantees.

| Metric                    | Target | Threshold                         |
| ------------------------- | ------ | --------------------------------- |
| **Backup p95 latency**    | —      | ≤ 10 s                            |
| **Backup p99 latency**    | —      | ≤ 30 s                            |
| **Restore p95 latency**   | —      | ≤ 10 s                            |
| **Restore p99 latency**   | —      | ≤ 30 s                            |
| **Unexpected error rate** | —      | ≤ 0.5% of backup/restore attempts |

> **R4 write-quiescence**: Backup operations must preserve the R4 write-quiescence guarantee — no in-flight writes may be lost or corrupted during backup. Backup and restore operations are separate from normal online operations and must not interfere with active participant actions. They are scheduled during maintenance windows or under explicit quiescence conditions.

> **Separation from online operations**: Backup/restore latencies are measured during dedicated quiescent periods, not mixed with nominal online workload latencies. They have their own budget tables and are evaluated independently.

---

## Integrity Budgets

These are absolute requirements that must hold across the entire run, regardless of load profile. Any violation is an immediate fail. **No retroactive budget weakening is permitted**.

| Integrity Property               | Requirement                                                                                                                                                                                                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0 lost confirmed ops**         | No confirmed participant action (slide advance, reaction, vote, etc.) may be lost. If the system cannot persist an action, it must be retried and eventually confirmed. This is distinct from rejected ops (explicitly declined) and uncertain outcome ops (state undetermined after retry). |
| **0 corruption**                 | No data corruption is acceptable in slide state, participant records, or event logs. Any corruption detected (checksum mismatch, invalid state) is a fail.                                                                                                                                   |
| **0 duplicate official results** | The final results output (e.g., winner announcement, score summary) must be generated exactly once. Duplicate outputs from retries or race conditions are not allowed.                                                                                                                       |
| **0 authorization violations**   | No participant may perform an action outside their authorized scope. No token leakage, no privilege escalation, no cross-participant data exposure.                                                                                                                                          |

> **Op classification**:
>
> - **Confirmed ops**: Definitively persisted and acknowledged — count toward the 0 lost budget.
> - **Rejected ops**: Explicitly declined by the system (validation failure, auth failure) — tracked separately, do not count as "lost."
> - **Uncertain outcome ops**: Actions where final state is undetermined after retry/reconciliation — require manual review; not counted as confirmed or rejected until resolved.
> - **Durable ops effectively recovered**: Temporarily lost actions that were recovered via replay/reconciliation — these meet the 0 lost confirmed ops budget because they were eventually confirmed.

> **Integrity budgets are checked via automated audit scripts run after each benchmark run**. They are in addition to, not substitutes for, the performance budgets above.

---

## Resource Stability (120-Minute Soak)

Sustained resource growth during the 120-minute nominal soak must remain within bounds. Measured per run and must pass across all applicable repetitions. **No retroactive budget weakening is permitted**.

| Metric                                  | Target | Threshold                                                                                      |
| --------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| **Sustained post-warmup memory growth** | —      | ≤ 20% increase over warmup baseline, measured over the final 90 minutes of the 120-minute soak |
| **OOMKilled**                           | —      | 0 instances. No process or container may be OOM-killed during any run.                         |
| **Write-quiescence during soak**        | —      | 0 unexpected write stalls or gaps during the 120-minute steady state. R4 guarantees preserved. |

> **Memory growth calculation**: `(peak_memory_during_soak - warmup_memory_base) / warmup_memory_base * 100`. The "warmup baseline" is the memory usage at the end of the Warm-up phase (representative workload stabilization). Transient memory peaks that self-correct are excluded; only creeping sustained growth over the final 90 minutes is measured.

> **Sustained growth**: Means the memory usage trends upward linearly or stepwise over the 90-minute window, not transient spikes that self-correct. A one-time spike that returns to baseline is acceptable; creeping growth is not.

> **Write-quiescence**: During the 120-minute steady state, there should be no unexpected write stalls or gaps that violate R4 write-quiescence guarantees. This ensures that participant actions are not buffered or delayed excessively during sustained operation.

---
