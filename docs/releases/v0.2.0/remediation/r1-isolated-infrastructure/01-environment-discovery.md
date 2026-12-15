# Environment discovery

Observed on 2026-12-14: Docker Engine 29.4.0, Compose v5.1.1, Node v24.15.0, pnpm 10.34.9. The daemon was accessible. The existing `meetstack` project had six running containers on ports 3000/3002 and fixed resources; it was left untouched.

The validation environment uses ports 3100/3102, 55432, 56379, 59000/59001 and resources prefixed `meetstack-r1-`.
