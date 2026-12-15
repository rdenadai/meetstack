# Isolation validation

`make r1-config` exited 0. The rendered configuration showed project `meetstack-r1`, network `meetstack-r1-network`, volumes `meetstack-r1-*`, containers `meetstack-r1-*`, synthetic PostgreSQL/Redis/RustFS credentials, and no active tunnel service. The API targets service DNS names `postgres`, `redis`, and `rustfs`; it does not target the existing stack.
