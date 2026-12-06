require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { parseCsv } = require("./datasetImportUtils");

const dataDirectory = path.resolve(
  process.env.SAHULAT_DATA_DIR || path.join(__dirname, "..", "data")
);
const fileNames = [
  "customers.csv",
  "providers.csv",
  "services.csv",
  "bookings.csv",
  "payments.csv",
  "reviews.csv",
  "provider_availability.csv",
  "providers.json"
];

const report = {
  dataDirectory,
  files: []
};

for (const fileName of fileNames) {
  const filePath = path.join(dataDirectory, fileName);
  if (!fs.existsSync(filePath)) {
    report.files.push({ fileName, status: "missing" });
    continue;
  }

  if (fileName.endsWith(".csv")) {
    const parsed = parseCsv(filePath);
    report.files.push({
      fileName,
      status: "available",
      rowCount: parsed.records.length,
      columns: parsed.headers
    });
  } else if (fileName.endsWith(".json")) {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    report.files.push({
      fileName,
      status: "available",
      rowCount: Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length,
      format: "json"
    });
  }
}

console.log(JSON.stringify(report, null, 2));
