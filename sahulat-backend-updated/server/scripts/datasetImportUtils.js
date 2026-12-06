const fs = require("fs");

const parseCsv = (filePath) => {
  const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (insideQuotes && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (character === "," && !insideQuotes) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !insideQuotes) {
      if (character === "\r" && text[index + 1] === "\n") {
        index += 1;
      }
      row.push(field);
      if (row.some((value) => value.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (insideQuotes) {
    throw new Error(`Unclosed quoted field in ${filePath}`);
  }

  row.push(field);
  if (row.some((value) => value.trim() !== "")) {
    rows.push(row);
  }

  if (rows.length === 0) {
    throw new Error(`CSV file is empty: ${filePath}`);
  }

  const headers = rows[0].map((header) =>
    header.trim().replace(/\s+/g, "_").toLowerCase()
  );
  const records = rows.slice(1).map((values, rowIndex) => {
    const record = {};
    headers.forEach((header, columnIndex) => {
      record[header] = (values[columnIndex] ?? "").trim();
    });
    record.__rowNumber = rowIndex + 2;
    return record;
  });

  return { headers, records };
};

const getValue = (record, names) => {
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(record, name)) {
      return record[name];
    }
  }
  return "";
};

const toNumber = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

const toDate = (value) => {
  if (!value) {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const splitList = (value) =>
  String(value)
    .split(/[;,|]/)
    .map((item) => item.trim())
    .filter(Boolean);

const toBoolean = (value) => {
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["true", "yes", "1", "verified", "approved"].includes(normalized)) {
    return true;
  }
  if (["false", "no", "0", "pending", "rejected", "unverified"].includes(normalized)) {
    return false;
  }
  return undefined;
};

module.exports = {
  parseCsv,
  getValue,
  toNumber,
  toDate,
  splitList,
  toBoolean
};
