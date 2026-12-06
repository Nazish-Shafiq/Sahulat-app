const isValidDurationMinutes = (value) =>
  Number.isInteger(value) && value >= 1 && value <= 1440;

const intervalsOverlap = (firstStart, firstEnd, secondStart, secondEnd) => {
  const aStart = new Date(firstStart).getTime();
  const aEnd = new Date(firstEnd).getTime();
  const bStart = new Date(secondStart).getTime();
  const bEnd = new Date(secondEnd).getTime();
  if (![aStart, aEnd, bStart, bEnd].every(Number.isFinite) || aEnd <= aStart || bEnd <= bStart) {
    throw new TypeError("Both intervals must have valid start and end times");
  }
  return aStart < bEnd && aEnd > bStart;
};

const calculateEndTime = (start, durationMinutes) => {
  if (!isValidDurationMinutes(durationMinutes)) {
    throw new TypeError("Service duration must be a whole number between 1 and 1440 minutes");
  }
  const startTime = new Date(start).getTime();
  if (!Number.isFinite(startTime)) throw new TypeError("A valid booking start time is required");
  return new Date(startTime + durationMinutes * 60 * 1000);
};

module.exports = { isValidDurationMinutes, intervalsOverlap, calculateEndTime };
