# Security Policy

## Supported Versions

| Version | Supported                                        |
| ------- | ------------------------------------------------ |
| v0.2.x  | Yes (homologated candidate; publication pending) |
| v0.1.x  | Security fixes only                              |

## Reporting a Vulnerability

Please **do not** open public GitHub issues for security vulnerabilities.
Report security issues privately to the project maintainers with:

- Affected module or endpoint
- Reproduction steps or proof of concept
- Potential impact

## Security Architecture & Boundaries

- **Authoritative Server State**: quiz scoring, timers, Live Draw selection (`node:crypto.randomInt`), Word Cloud moderation, and Mascot Racer winner selection run exclusively on the backend.
- **Identity & RBAC**: authentication uses `HttpOnly` session cookies (`meetstack_session` / `__Host-meetstack_session`), CSRF validation via `x-csrf-token`, dynamic RBAC with a permission registry, and last-admin protection. Bootstrap requires `MEETSTACK_BOOTSTRAP_TOKEN` when configured.
- **No Unsanitized Uploads**: custom mascot uploads are restricted to PNG and WebP (`<= 400 KB`); SVG uploads are rejected.
- **Feature Flags & RBAC**: module availability and workspace isolation are enforced server-side on REST endpoints (`/api/*`) and Socket.IO namespaces (`/`, `/presentations`, `/quiz`, `/wordcloud`).
- **Local-First & Tunnel**: PostgreSQL, Redis, and RustFS administrative ports must never be exposed directly to the public internet. Restrict the optional tunnel metrics port (`2000`) to loopback or trusted networks in production.
- **Recovery Bundle**: backup and restore scripts include main-stack safety locks (`CONFIRM_MAIN_STACK=sim`, `CONFIRM_LIVE_RESTORE=sim`) and checksum verification; never commit `.env`, backups, or recovery bundles.
