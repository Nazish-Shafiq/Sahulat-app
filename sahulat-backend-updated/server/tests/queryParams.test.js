const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getPagination,
  getStringFilter,
  getSort,
  getDateRange,
  escapeRegex
} = require("../utils/queryParams");

test("pagination rejects invalid values and caps page size", () => {
  assert.deepEqual(getPagination({}), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(getPagination({ page: "3", limit: "25" }), {
    page: 3,
    limit: 25,
    skip: 50
  });
  assert.throws(() => getPagination({ page: "0" }), { statusCode: 400 });
  assert.throws(() => getPagination({ limit: "101" }), { statusCode: 400 });
  assert.throws(() => getPagination({ limit: { $gt: 1 } }), { statusCode: 400 });
});

test("string filters reject arrays, objects, blanks, and oversized input", () => {
  assert.throws(() => getStringFilter({ search: ["a", "b"] }, "search"), {
    statusCode: 400
  });
  assert.throws(() => getStringFilter({ search: { $ne: "" } }, "search"), {
    statusCode: 400
  });
  assert.throws(() => getStringFilter({ search: " " }, "search"), {
    statusCode: 400
  });
  assert.throws(
    () => getStringFilter({ search: "x".repeat(101) }, "search"),
    { statusCode: 400 }
  );
});

test("sorting accepts only declared fields and directions", () => {
  assert.deepEqual(
    getSort({ sortBy: "ratingAvg", sortOrder: "asc" }, ["ratingAvg"], { createdAt: -1 }),
    { ratingAvg: 1 }
  );
  assert.throws(
    () => getSort({ sortBy: "password" }, ["ratingAvg"], { createdAt: -1 }),
    { statusCode: 400 }
  );
  assert.throws(
    () => getSort({ sortBy: "ratingAvg", sortOrder: "sideways" }, ["ratingAvg"], {}),
    { statusCode: 400 }
  );
});

test("date filters reject invalid dates and reverse ranges", () => {
  assert.throws(() => getDateRange({ from: "2026-02-31" }), { statusCode: 400 });
  assert.throws(
    () => getDateRange({ from: "2026-12-10", to: "2026-12-01" }),
    { statusCode: 400 }
  );
  assert.equal(escapeRegex("a.*b"), "a\\.\\*b");
});
