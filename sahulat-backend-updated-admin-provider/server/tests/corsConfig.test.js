const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const http = require("node:http");
const app = require("../app");
const { allowedOrigins, getCorsOptions } = require("../config/cors");

test("CORS_ORIGINS parses comma-separated values and trims whitespace", () => {
  const result = spawnSync(process.execPath, [
    "-e",
    "process.stdout.write(JSON.stringify(require('./config/cors').allowedOrigins))"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      CORS_ORIGINS: " http://localhost:5173 , http://localhost:5174 "
    }
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    "http://localhost:5173",
    "http://localhost:5174"
  ]);
});

test("CORS allows the configured Vite development origins and rejects others", () => {
  assert.deepEqual(allowedOrigins, [
    "http://localhost:5173",
    "http://localhost:5174"
  ]);
  const origin = getCorsOptions().origin;

  for (const allowedOrigin of allowedOrigins) {
    origin(allowedOrigin, (error, allowed) => {
      assert.equal(error, null);
      assert.equal(allowed, true);
    });
  }
  origin("https://unapproved.example", (error, allowed) => {
    assert.equal(error.statusCode, 403);
    assert.equal(allowed, undefined);
  });
});

test("CORS answers preflight before authentication with required headers", async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  for (const origin of ["http://localhost:5173", "http://localhost:5174"]) {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type"
      }
    });

    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    assert.match(response.headers.get("access-control-allow-methods"), /POST/);
    assert.match(response.headers.get("access-control-allow-headers"), /authorization/i);
    assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
    assert.match(response.headers.get("vary"), /Origin/);
  }
});

test("CORS rejects unauthorized preflight origins", async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://unapproved.example",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization,content-type"
    }
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("login POST continues through the existing login route", async (t) => {
  const authService = require("../services/authService");
  const originalLogin = authService.login;
  authService.login = async () => ({
    user: { _id: "test-user", role: "Customer" },
    token: "test-token"
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    authService.login = originalLogin;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
    method: "POST",
    headers: {
      Origin: "http://localhost:5174",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email: "cors-test@example.test", password: "test-password" })
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:5174");
  assert.equal((await response.json()).data.token, "test-token");
});
