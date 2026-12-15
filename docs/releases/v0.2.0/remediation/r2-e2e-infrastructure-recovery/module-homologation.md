# R2-D — Module homologation matrix

Candidate: isolated R2, Web `3100`, API `3102`, Chromium, 1 worker, 0 retries.

| Group                        | Files                                                                               | Passed | Failed | Status          |
| ---------------------------- | ----------------------------------------------------------------------------------- | -----: | -----: | --------------- |
| Core/Shell                   | `minimal-header-and-settings`, `navigation`, `i18n-and-sidebar`, `catalog-redesign` |     23 |      0 | PASS            |
| Quiz/Word Cloud/Engagement   | `live-quiz-v2`, `live-quiz-v21-responsive`, `live-engagement-v22`                   |      8 |      0 | PASS            |
| Live Raffle                  | `raffle-flow`                                                                       |      2 |      2 | BLOCKED         |
| Live Presentations beta      | `presentation-beta-imports`                                                         |      0 |      2 | BLOCKED         |
| Live Presentations universal | `universal-presentation`                                                            |      0 |      3 | BLOCKED/TIMEOUT |
| Mascot Racer                 | five `mascot-racer-*` files                                                         |      0 |      5 | BLOCKED         |
| Settings access control      | `access-control-settings`                                                           |      5 |      0 | PASS            |

The groups are not additive to the global inventory because some historical suites overlap domains. No full-suite approval is claimed.

## Confirmed findings

- `R2D-PRESENTATIONS-001`: Presentation settings tests are anonymous but expect a settings control whose current contract is not rendered in that context.
- `R2D-RAFFLE-001`: Raffle tests assert the obsolete static code `MEET26`; the current backend generates a different session code.
- `R2D-RACER-001`: Mascot Racer tests access the protected dashboard/create API without an authenticated fixture.
- `R2D-PRESENTATIONS-002`: Universal presentation tests time out before producing a functional result; the first failing interaction still requires isolated reproduction.
- `R2D-ENGAGEMENT-001`: Engagement login helper used an ambiguous selector matching two visible email inputs. Fixed by scoping to `:visible`; the affected 8-test group passed afterward.

## Latest execution evidence

- Playwright inventory: **73 tests in 23 files**.
- R2 preflight: **PASS**, Web `3100`, API `3102`, external servers enabled,
  one worker, zero retries.
- Settings access control: **5 passed, 0 failed**.
- Full Campaign A: interrupted by the execution environment with `SIGTERM`
  before suite results; it is not counted as an application pass or failure.
- Quality gates: lint, format, typecheck, tests, build, dependency audits, and
  orchestration all passed. Lint retained 45 existing warnings.
