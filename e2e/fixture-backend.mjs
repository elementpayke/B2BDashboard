// A stand-in for Mboka-Backend. It holds no money and knows no real client. Unknown routes answer 404 and are listed
// in GET /__calls, so a test can tell "the page asked for something new" from "the page is broken".
import http from "node:http";

const ok = (data) => [200, { status: "success", message: "ok", data }];
const ME = {
  id: 1, user_id: 1, email: "owner@mboka-fixture.com", first_name: "Test", last_name: "Owner", email_verified: true,
  business_id: 1, business_name: "Example Importers Ltd", role: "owner", permissions: ["*"], kyb_status: "approved",
  mfa: { enabled: true }, mfa_enabled: true,
};
const SESSION = { access_token: "fixture-access-token", refresh_token: "fixture-refresh-token", token_type: "bearer", ...ME };
let calls = [];
let expired = false;

function answer(method, path, body, bearer) {
  if (method === "POST" && path === "/api/auth/businesses/login") {
    return body.password === "correct horse battery" ? ok(SESSION) : [401, { status: "error", message: "Wrong email or password", data: null }];
  }
  if (path === "/api/auth/refresh") return expired ? [401, { status: "error", message: "expired", data: null }] : ok(SESSION);
  if (expired) return [401, { status: "error", message: "expired", data: null }];
  if (bearer !== `Bearer ${SESSION.access_token}`) return [401, { status: "error", message: "log in first", data: null }];
  if (path === "/api/auth/me") return ok(ME);
  if (method === "GET" && /^\/api\/v1\//.test(path)) return ok([]);
  return [404, { status: "error", message: "not in the fixture", data: null }];
}

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const path = new URL(req.url, "http://x").pathname;
    const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    if (path === "/__calls") return send(200, calls);
    if (path === "/__reset") { calls = []; expired = false; return send(200, {}); }
    if (path === "/__expire") { expired = true; return send(200, {}); }
    let body = {};
    try { body = JSON.parse(raw || "{}"); } catch { /* not JSON */ }
    const [code, out] = answer(req.method, path, body, req.headers.authorization);
    calls.push({ method: req.method, path, code, signed: Boolean(req.headers["x-mboka-signature"] || req.headers["x-signature"]) });
    send(code, out);
  });
}).listen(Number(process.env.FIXTURE_PORT || 8097), "127.0.0.1");
