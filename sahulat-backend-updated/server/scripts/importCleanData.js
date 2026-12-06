require("dotenv").config();

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const connectDatabase = require("../config/db");
const models = require("../models");
const {
  parseCsv,
  getValue,
  toNumber,
  toDate,
  splitList,
  toBoolean
} = require("./datasetImportUtils");

const execute = process.argv.includes("--execute");
const dataDirectory = path.resolve(
  process.env.SAHULAT_DATA_DIR || path.join(__dirname, "..", "data")
);

const cleanFileNames = [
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
  mode: execute ? "execute" : "dry-run",
  availableFiles: [],
  missingFiles: [],
  imported: {},
  skipped: {},
  errors: []
};

const initializeReport = (fileName) => {
  report.imported[fileName] = 0;
  report.skipped[fileName] = 0;
};

const readCsvIfPresent = (fileName) => {
  const filePath = path.join(dataDirectory, fileName);
  if (!fs.existsSync(filePath)) {
    report.missingFiles.push(fileName);
    return null;
  }
  report.availableFiles.push(fileName);
  initializeReport(fileName);
  return parseCsv(filePath);
};

const skip = (fileName, rowNumber, reason) => {
  report.skipped[fileName] += 1;
  report.errors.push({
    file: fileName,
    row: rowNumber,
    reason
  });
};

const findExistingByOriginalId = async (Model, field, value) => {
  if (!value) {
    return null;
  }
  return Model.findOne({ [field]: String(value).trim() }).lean();
};

const importServices = async () => {
  const fileName = "services.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const serviceId = getValue(record, ["serviceid", "service_id", "id"]);
    const category = getValue(record, ["category", "service_category"]);
    const serviceName = getValue(record, [
      "servicename",
      "service_name",
      "name"
    ]);
    const minPrice = toNumber(
      getValue(record, ["minpricepkr", "min_price_pkr", "minprice", "minimum_price"])
    );
    const maxPrice = toNumber(
      getValue(record, ["maxpricepkr", "max_price_pkr", "maxprice", "maximum_price"])
    );
    const durationMinutes = toNumber(
      getValue(record, ["durationminutes", "duration_minutes", "duration_min", "duration"])
    );

    if (!category || !serviceName || minPrice == null || maxPrice == null) {
      skip(fileName, record.__rowNumber, "Missing required service fields");
      continue;
    }
    if (maxPrice < minPrice) {
      skip(fileName, record.__rowNumber, "Maximum price is below minimum price");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    if (serviceId) {
      const existing = await findExistingByOriginalId(
        models.Service,
        "serviceId",
        serviceId
      );
      if (existing) {
        skip(fileName, record.__rowNumber, "Service already exists");
        continue;
      }
    }

    await models.Service.create({
      serviceId: serviceId || undefined,
      category,
      serviceName,
      minPricePKR: minPrice,
      maxPricePKR: maxPrice,
      // Services without an explicit duration are imported inactive. Admin must
      // configure a real duration before customers can book them.
      durationMinutes: Number.isInteger(durationMinutes) && durationMinutes > 0 ? durationMinutes : undefined,
      isActive: Number.isInteger(durationMinutes) && durationMinutes > 0
    });
    report.imported[fileName] += 1;
  }
};

const importCustomers = async () => {
  const fileName = "customers.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const customerId = getValue(record, ["customerid", "customer_id", "id"]);
    const email = getValue(record, ["email", "customer_email"]).trim();
    const phone = getValue(record, ["phone", "phone_number", "mobile"]);
    const gender = getValue(record, ["gender"]);
    const area = getValue(record, ["area"]);
    const city = getValue(record, ["city"]);
    const preferredLanguage = getValue(record, [
      "preferredlanguage",
      "preferred_language",
      "language"
    ]);
    const signupDate =
      toDate(getValue(record, ["signupdate", "signup_date", "created_at"])) ||
      undefined;

    if (!customerId) {
      skip(fileName, record.__rowNumber, "Missing original customerId");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    const existing = await findExistingByOriginalId(
      models.Customer,
      "customerId",
      customerId
    );
    if (existing) {
      skip(fileName, record.__rowNumber, "Customer already exists");
      continue;
    }

    let user = null;
    if (email) {
      user = await models.User.findOne({ email: email.toLowerCase() }).lean();
    }
    if (!user) {
      skip(
        fileName,
        record.__rowNumber,
        "No existing matching Customer user found; passwords cannot be invented"
      );
      continue;
    }

    await models.Customer.create({
      userId: user._id,
      customerId,
      phone,
      gender,
      area,
      city,
      preferredLanguage,
      signupDate
    });
    report.imported[fileName] += 1;
  }
};

const importProviders = async () => {
  const fileName = "providers.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const providerId = getValue(record, ["providerid", "provider_id", "id"]);
    const providerName = getValue(record, [
      "providername",
      "provider_name",
      "name",
      "business_name"
    ]);
    const email = getValue(record, ["email", "provider_email"]).trim();
    const category = getValue(record, ["category", "service_category"]);
    const areas = splitList(getValue(record, ["areasserved", "areas_served", "area", "areas"]));
    const ratingAvg = toNumber(getValue(record, ["ratingavg", "rating_avg", "rating"]));
    const yearsExperience = toNumber(
      getValue(record, ["yearsexperience", "years_experience", "experience"])
    );
    const verified =
      toBoolean(getValue(record, ["verified", "is_verified", "verification_status"])) ||
      false;
    const verificationStatus =
      getValue(record, ["verificationstatus", "verification_status"]) ||
      (verified ? "Approved" : "Pending");
    const minPrice = toNumber(getValue(record, ["minprice", "min_price"]));
    const maxPrice = toNumber(getValue(record, ["maxprice", "max_price"]));

    if (!providerId || !providerName) {
      skip(fileName, record.__rowNumber, "Missing required provider fields");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    const existing = await findExistingByOriginalId(
      models.Provider,
      "providerId",
      providerId
    );
    if (existing) {
      skip(fileName, record.__rowNumber, "Provider already exists");
      continue;
    }

    let user = null;
    if (email) {
      user = await models.User.findOne({ email: email.toLowerCase() }).lean();
    }
    if (!user) {
      skip(
        fileName,
        record.__rowNumber,
        "No existing matching Provider user found; passwords cannot be invented"
      );
      continue;
    }

    await models.Provider.create({
      userId: user._id,
      providerId,
      providerName,
      category,
      areasServed: areas,
      ratingAvg: ratingAvg ?? 0,
      yearsExperience: yearsExperience ?? 0,
      verified,
      verificationStatus: ["Pending", "Approved", "Rejected"].includes(
        verificationStatus
      )
        ? verificationStatus
        : "Pending",
      minPrice,
      maxPrice
    });
    report.imported[fileName] += 1;
  }
};

const importAvailability = async () => {
  const fileName = "provider_availability.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const providerId = getValue(record, ["providerid", "provider_id"]);
    const date = toDate(getValue(record, ["date", "available_date"]));
    const slot = getValue(record, ["slot", "time_slot", "time"]);
    const startsAt = toDate(getValue(record, ["startsat", "starts_at", "start_time", "start"]));
    const endsAt = toDate(getValue(record, ["endsat", "ends_at", "end_time", "end"]));
    const isBooked =
      toBoolean(getValue(record, ["isbooked", "is_booked", "booked"])) ?? false;

    if (!providerId || !date || !slot) {
      skip(fileName, record.__rowNumber, "Missing required availability fields");
      continue;
    }
    if (!startsAt || !endsAt || endsAt <= startsAt) {
      skip(fileName, record.__rowNumber, "Explicit valid start and end timestamps are required for overlap-safe availability");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    const provider = await models.Provider.findOne({
      providerId: String(providerId).trim()
    }).lean();
    if (!provider) {
      skip(fileName, record.__rowNumber, "Referenced provider was not found");
      continue;
    }

    const overlappingSlot = await models.ProviderAvailability.findOne({
      providerId: provider._id,
      startsAt: { $lt: endsAt },
      endsAt: { $gt: startsAt }
    }).lean();
    if (overlappingSlot) {
      skip(fileName, record.__rowNumber, "Availability interval overlaps an existing provider slot");
      continue;
    }

    try {
      await models.ProviderAvailability.updateOne(
        { providerId: provider._id, date, slot },
        {
          $setOnInsert: { providerId: provider._id, date, slot, startsAt, endsAt, isBooked }
        },
        { upsert: true }
      );
      report.imported[fileName] += 1;
    } catch (error) {
      if (error.code === 11000) {
        skip(fileName, record.__rowNumber, "Availability slot already exists");
      } else {
        throw error;
      }
    }
  }
};

const importBookings = async () => {
  const fileName = "bookings.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const bookingId = getValue(record, ["bookingid", "booking_id", "id"]);
    const trackingNumber = getValue(record, [
      "trackingnumber",
      "tracking_number",
      "tracking"
    ]);
    const customerId = getValue(record, ["customerid", "customer_id"]);
    const providerId = getValue(record, ["providerid", "provider_id"]);
    const serviceId = getValue(record, ["serviceid", "service_id"]);
    const area = getValue(record, ["area", "address_area"]);
    const scheduledFor = toDate(
      getValue(record, ["scheduledfor", "scheduled_for", "scheduled_at", "date"])
    );
    const status = getValue(record, ["status"]) || "Requested";
    const quotedPrice = toNumber(
      getValue(record, ["quotedpricepkr", "quoted_price_pkr", "quotedprice", "price"])
    );
    const confirmedPrice = toNumber(
      getValue(record, ["confirmedpricepkr", "confirmed_price_pkr", "confirmedprice"])
    );
    const validStatuses = [
      "Requested",
      "Accepted",
      "On the way",
      "In Progress",
      "Completed",
      "Cancelled"
    ];

    if (
      !trackingNumber ||
      !customerId ||
      !providerId ||
      !serviceId ||
      !area ||
      !scheduledFor ||
      quotedPrice == null
    ) {
      skip(fileName, record.__rowNumber, "Missing required booking fields");
      continue;
    }
    if (!validStatuses.includes(status)) {
      skip(fileName, record.__rowNumber, "Invalid booking status");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    if (
      bookingId &&
      (await findExistingByOriginalId(models.Booking, "bookingId", bookingId))
    ) {
      skip(fileName, record.__rowNumber, "Booking already exists");
      continue;
    }
    if (
      await models.Booking.exists({ trackingNumber: trackingNumber.toUpperCase() })
    ) {
      skip(fileName, record.__rowNumber, "Tracking number already exists");
      continue;
    }

    const [customer, provider, service] = await Promise.all([
      models.Customer.findOne({ customerId: String(customerId).trim() }).lean(),
      models.Provider.findOne({ providerId: String(providerId).trim() }).lean(),
      models.Service.findOne({ serviceId: String(serviceId).trim() }).lean()
    ]);
    if (!customer || !provider || !service) {
      skip(
        fileName,
        record.__rowNumber,
        "Missing customer, provider or service reference"
      );
      continue;
    }

    if (!Number.isInteger(service.durationMinutes) || service.durationMinutes < 1) {
      skip(fileName, record.__rowNumber, "Referenced service has no configured duration; configure the service before importing bookings");
      continue;
    }

    const scheduledEndAt = new Date(scheduledFor.getTime() + service.durationMinutes * 60 * 1000);
    if (["Requested", "Accepted", "On the way", "In Progress"].includes(status)) {
      const overlappingBooking = await models.Booking.exists({
        providerId: provider._id,
        status: { $in: ["Requested", "Accepted", "On the way", "In Progress"] },
        scheduledFor: { $lt: scheduledEndAt },
        scheduledEndAt: { $gt: scheduledFor }
      });
      if (overlappingBooking) {
        skip(fileName, record.__rowNumber, "Active booking overlaps an existing provider booking");
        continue;
      }
    }
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [createdBooking] = await models.Booking.create([{
          bookingId: bookingId || undefined,
          trackingNumber: trackingNumber.toUpperCase(),
          customerId: customer._id,
          providerId: provider._id,
          serviceId: service._id,
          area,
          scheduledFor,
          scheduledEndAt,
          status,
          quotedPricePKR: quotedPrice,
          confirmedPricePKR: confirmedPrice,
          channel: getValue(record, ["channel"]) || "App"
        }], { session });
        await models.BookingStatusHistory.create([{
          bookingId: createdBooking._id,
          previousStatus: status,
          newStatus: status,
          changedBy: customer.userId,
          note: "Initial status imported from clean dataset"
        }], { session });
      });
      report.imported[fileName] += 1;
    } finally {
      await session.endSession();
    }
  }
};

const importPayments = async () => {
  const fileName = "payments.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const paymentId = getValue(record, ["paymentid", "payment_id", "id"]);
    const bookingId = getValue(record, ["bookingid", "booking_id"]);
    const customerId = getValue(record, ["customerid", "customer_id"]);
    const method = getValue(record, ["method", "payment_method"]) || "Wallet";
    const amount = toNumber(getValue(record, ["amountpkr", "amount_pkr", "amount"]));
    const status = getValue(record, ["status"]) || "Pending";
    const idempotencyKey = getValue(record, [
      "idempotencykey",
      "idempotency_key"
    ]);
    const paidAt = toDate(getValue(record, ["paidat", "paid_at"]));
    const receiptNumber = getValue(record, ["receiptnumber", "receipt_number"]);

    if (!bookingId || !customerId || amount == null || !idempotencyKey) {
      skip(
        fileName,
        record.__rowNumber,
        "Missing booking, customer, amount or idempotency key"
      );
      continue;
    }

    if (!["Wallet", "Cash", "Simulated"].includes(method)) {
      skip(fileName, record.__rowNumber, "Invalid payment method");
      continue;
    }

    if (!["Pending", "Paid", "Failed", "Refunded"].includes(status)) {
      skip(fileName, record.__rowNumber, "Invalid payment status");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    const existing = await models.Payment.findOne({ idempotencyKey }).lean();
    if (existing) {
      skip(fileName, record.__rowNumber, "Payment idempotency key already exists");
      continue;
    }

    const [booking, customer] = await Promise.all([
      models.Booking.findOne({ bookingId: String(bookingId).trim() }).lean(),
      models.Customer.findOne({ customerId: String(customerId).trim() }).lean()
    ]);
    if (!booking || !customer) {
      skip(fileName, record.__rowNumber, "Missing booking or customer reference");
      continue;
    }

    await models.Payment.create({
      paymentId: paymentId || undefined,
      bookingId: booking._id,
      customerId: customer._id,
      method,
      amountPKR: amount,
      status,
      idempotencyKey,
      paidAt,
      receiptNumber: receiptNumber || undefined
    });
    report.imported[fileName] += 1;
  }
};

const importReviews = async () => {
  const fileName = "reviews.csv";
  const csv = readCsvIfPresent(fileName);
  if (!csv) {
    return;
  }

  for (const record of csv.records) {
    const reviewId = getValue(record, ["reviewid", "review_id", "id"]);
    const bookingId = getValue(record, ["bookingid", "booking_id"]);
    const customerId = getValue(record, ["customerid", "customer_id"]);
    const providerId = getValue(record, ["providerid", "provider_id"]);
    const rating = toNumber(getValue(record, ["rating"]));
    const comment = getValue(record, ["comment", "review"]);
    const reviewedAt =
      toDate(getValue(record, ["reviewedat", "reviewed_at", "date"])) ||
      undefined;

    if (!bookingId || !customerId || !providerId || rating == null) {
      skip(
        fileName,
        record.__rowNumber,
        "Missing booking, customer, provider or rating"
      );
      continue;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      skip(fileName, record.__rowNumber, "Rating must be an integer from 1 to 5");
      continue;
    }

    if (!execute) {
      report.imported[fileName] += 1;
      continue;
    }

    const [booking, customer, provider] = await Promise.all([
      models.Booking.findOne({ bookingId: String(bookingId).trim() }).lean(),
      models.Customer.findOne({ customerId: String(customerId).trim() }).lean(),
      models.Provider.findOne({ providerId: String(providerId).trim() }).lean()
    ]);
    if (!booking || !customer || !provider) {
      skip(
        fileName,
        record.__rowNumber,
        "Missing booking, customer or provider reference"
      );
      continue;
    }
    if (booking.status !== "Completed") {
      skip(fileName, record.__rowNumber, "Booking is not completed");
      continue;
    }
    if (
      String(booking.customerId) !== String(customer._id) ||
      String(booking.providerId) !== String(provider._id)
    ) {
      skip(
        fileName,
        record.__rowNumber,
        "Review references do not match the booking"
      );
      continue;
    }

    const existing = await models.Review.findOne({ bookingId: booking._id }).lean();
    if (existing) {
      skip(fileName, record.__rowNumber, "Review already exists for booking");
      continue;
    }

    await models.Review.create({
      reviewId: reviewId || undefined,
      bookingId: booking._id,
      customerId: customer._id,
      providerId: provider._id,
      rating,
      comment,
      reviewedAt
    });
    report.imported[fileName] += 1;
  }
};

const run = async () => {
  cleanFileNames.forEach((fileName) => {
    report.imported[fileName] = 0;
    report.skipped[fileName] = 0;
  });

  const providersJsonPath = path.join(dataDirectory, "providers.json");
  if (fs.existsSync(providersJsonPath)) {
    report.availableFiles.push("providers.json");
  } else {
    report.missingFiles.push("providers.json");
  }

  if (!execute) {
    await importServices();
    await importCustomers();
    await importProviders();
    await importAvailability();
    await importBookings();
    await importPayments();
    await importReviews();
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required for --execute");
  }

  await connectDatabase();
  await importServices();
  await importCustomers();
  await importProviders();
  await importAvailability();
  await importBookings();
  await importPayments();
  await importReviews();
  console.log(JSON.stringify(report, null, 2));
  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error(JSON.stringify({
    success: false,
    message: error.message,
    errors: [error.message]
  }, null, 2));
  await mongoose.disconnect();
  process.exit(1);
});
