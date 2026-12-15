const base = process.env.R1_API_URL || "http://127.0.0.1:3102";
const email = "r1-admin@example.test";
const password = "R1-Admin-password-2026!";
const token = process.env.MEETSTACK_BOOTSTRAP_TOKEN || "r1-bootstrap-token";
const jar = new Map();

async function request(path, init = {}) {
  const headers = new Headers(init.headers);
  if (jar.size)
    headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const cookie = response.headers.get("set-cookie");
  if (cookie)
    for (const part of cookie.split(/, (?=[^;]+=)/)) {
      const [pair] = part.split(";");
      const [key, value] = pair.split("=");
      jar.set(key, value);
    }
  return response;
}

const body = JSON.stringify({
  email,
  password,
  name: "R1 Admin",
  bootstrapToken: token,
});
const statusRes = await request("/api/auth/bootstrap/status");
if (statusRes.status !== 200)
  throw new Error(`bootstrap status failed: ${statusRes.status}`);
const statusData = await statusRes.json();
let bootstrapStatus = "skipped";
if (statusData.needsBootstrap) {
  const bootstrap = await request("/api/auth/bootstrap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  if (![201, 409].includes(bootstrap.status))
    throw new Error(`bootstrap failed: ${bootstrap.status}`);
  bootstrapStatus = String(bootstrap.status);
}
const login = await request("/api/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
if (login.status !== 200) throw new Error(`login failed: ${login.status}`);
const loginData = await login.json();
const me = await request("/api/auth/me");
if (me.status !== 200) throw new Error(`identity failed: ${me.status}`);
const logout = await request("/api/auth/logout", {
  method: "POST",
  headers: { "x-csrf-token": loginData.csrfToken },
});
if (![200, 204].includes(logout.status))
  throw new Error(`logout failed: ${logout.status}`);
console.log(
  `bootstrap=${bootstrapStatus} login=${login.status} identity=${me.status} logout=${logout.status}`,
);
