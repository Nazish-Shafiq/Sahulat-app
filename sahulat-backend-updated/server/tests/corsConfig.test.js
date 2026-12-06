const test = require("node:test");
const assert = require("node:assert/strict");
const { allowedOrigins, getCorsOptions } = require("../config/cors");

test("CORS allows only the configured local frontend origin", () => {
  assert.deepEqual(allowedOrigins, ["http://localhost:5173"]);
  const origin = getCorsOptions().origin;

  origin("http://localhost:5173", (error, allowed) => {
    assert.equal(error, null);
    assert.equal(allowed, true);
  });
  origin("https://unapproved.example", (error, allowed) => {
    assert.equal(error.statusCode, 403);
    assert.equal(allowed, undefined);
  });
});
