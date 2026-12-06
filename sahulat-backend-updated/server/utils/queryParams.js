const AppError = require("./AppError");

const getScalar = (query, key) => {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string" && typeof value !== "number") {
    throw new AppError(`${key} must be a single value`, 400);
  }
  return String(value).trim();
};

const parsePositiveInteger = (value, fieldName, fallback, maximum) => {
  if (value === undefined) return fallback;
  const text = String(value).trim();
  if (!/^[1-9]\d*$/.test(text)) {
    throw new AppError(`${fieldName} must be a positive integer`, 400);
  }
  const number = Number(text);
  if (!Number.isSafeInteger(number) || number > maximum) {
    throw new AppError(`${fieldName} exceeds the allowed maximum`, 400);
  }
  return number;
};

const getPagination = (query, { defaultLimit = 20, maxLimit = 100 } = {}) => {
  const page = parsePositiveInteger(getScalar(query, "page"), "page", 1, 1000000);
  const limit = parsePositiveInteger(
    getScalar(query, "limit"),
    "limit",
    defaultLimit,
    maxLimit
  );
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new AppError("Pagination offset exceeds the allowed maximum", 400);
  }
  return { page, limit, skip };
};

const getStringFilter = (query, key, { maxLength = 100 } = {}) => {
  const value = getScalar(query, key);
  if (value === undefined) return undefined;
  if (!value || value.length > maxLength) {
    throw new AppError(`${key} must contain 1 to ${maxLength} characters`, 400);
  }
  return value;
};

const getEnumFilter = (query, key, allowedValues) => {
  const value = getStringFilter(query, key);
  if (value === undefined) return undefined;
  if (!allowedValues.includes(value)) {
    throw new AppError(`Invalid ${key} filter`, 400);
  }
  return value;
};

const getSort = (query, allowedFields, defaultSort) => {
  const sortBy = getStringFilter(query, "sortBy", { maxLength: 40 });
  const sortOrder = getStringFilter(query, "sortOrder", { maxLength: 4 });
  if (sortBy === undefined && sortOrder === undefined) return defaultSort;
  if (!sortBy || !allowedFields.includes(sortBy)) {
    throw new AppError("Invalid sortBy field", 400);
  }
  if (sortOrder !== undefined && !["asc", "desc"].includes(sortOrder.toLowerCase())) {
    throw new AppError("sortOrder must be asc or desc", 400);
  }
  return { [sortBy]: sortOrder?.toLowerCase() === "asc" ? 1 : -1 };
};

const parseDate = (value, fieldName, endOfDate = false) => {
  let date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date = new Date(`${value}T${endOfDate ? "23:59:59.999" : "00:00:00.000"}Z`);
    if (date.toISOString().slice(0, 10) !== value) {
      throw new AppError(`${fieldName} must be a valid date`, 400);
    }
    return date;
  }
  if (!/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) {
    throw new AppError(`${fieldName} must be an ISO date or timestamp with timezone`, 400);
  }
  date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`${fieldName} must be a valid date`, 400);
  }
  return date;
};

const getDateRange = (query, fromKey = "from", toKey = "to") => {
  const fromValue = getStringFilter(query, fromKey, { maxLength: 40 });
  const toValue = getStringFilter(query, toKey, { maxLength: 40 });
  if (fromValue === undefined && toValue === undefined) return undefined;
  const from = fromValue === undefined ? undefined : parseDate(fromValue, fromKey);
  const to =
    toValue === undefined ? undefined : parseDate(toValue, toKey, /^\d{4}-\d{2}-\d{2}$/.test(toValue));
  if (from && to && from > to) {
    throw new AppError(`${fromKey} must be earlier than or equal to ${toKey}`, 400);
  }
  return { from, to };
};

const applyDateRange = (filter, fieldName, range) => {
  if (!range) return filter;
  filter[fieldName] = {};
  if (range.from) filter[fieldName].$gte = range.from;
  if (range.to) filter[fieldName].$lte = range.to;
  return filter;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const setPaginationHeaders = (res, { page, limit, total }) => {
  res.set("X-Total-Count", String(total));
  res.set("X-Page", String(page));
  res.set("X-Page-Size", String(limit));
};

module.exports = {
  getPagination,
  getStringFilter,
  getEnumFilter,
  getSort,
  getDateRange,
  applyDateRange,
  escapeRegex,
  setPaginationHeaders
};
