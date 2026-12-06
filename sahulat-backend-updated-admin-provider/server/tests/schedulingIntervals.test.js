const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isValidDurationMinutes,
  intervalsOverlap,
  calculateEndTime
} = require("../utils/scheduling");

test("interval overlap detects partial overlaps, not just identical starts", () => {
  assert.equal(
    intervalsOverlap("2026-12-10T10:00:00Z", "2026-12-10T11:30:00Z", "2026-12-10T11:00:00Z", "2026-12-10T12:00:00Z"),
    true
  );
  assert.equal(
    intervalsOverlap("2026-12-10T10:00:00Z", "2026-12-10T11:00:00Z", "2026-12-10T11:00:00Z", "2026-12-10T12:00:00Z"),
    false
  );
});

test("service durations must be positive whole minutes no longer than one day", () => {
  assert.equal(isValidDurationMinutes(60), true);
  for (const value of [0, -10, 1.5, 1441, "60", null]) {
    assert.equal(isValidDurationMinutes(value), false);
  }
});

test("booking end time is calculated from the configured service duration", () => {
  assert.equal(
    calculateEndTime("2026-12-10T10:00:00Z", 90).toISOString(),
    "2026-12-10T11:30:00.000Z"
  );
  assert.throws(() => calculateEndTime("2026-12-10T10:00:00Z", undefined), /duration/);
});
