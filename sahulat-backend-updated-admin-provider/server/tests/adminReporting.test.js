const test = require("node:test");
const assert = require("node:assert/strict");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const Provider = require("../models/Provider");
const Customer = require("../models/Customer");
const adminController = require("../controllers/adminController");

test("dashboard filters the requested period and sums paid payments only", async (t) => {
  const originals = {
    bookingCount: Booking.countDocuments,
    bookingAggregate: Booking.aggregate,
    paymentAggregate: Payment.aggregate,
    providerCount: Provider.countDocuments,
    customerCount: Customer.countDocuments
  };
  let bookingCountFilter;
  const bookingPipelines = [];
  let paymentPipeline;
  Booking.countDocuments = async (filter) => {
    bookingCountFilter = filter;
    return 3;
  };
  Booking.aggregate = async (pipeline) => {
    bookingPipelines.push(pipeline);
    return [{ _id: "Completed", count: 3 }];
  };
  Payment.aggregate = async (pipeline) => {
    paymentPipeline = pipeline;
    return [{ _id: null, revenuePKR: 450, count: 2 }];
  };
  Provider.countDocuments = async (filter) => {
    if (!filter) return 8;
    if (filter.verificationStatus === "Pending") return 2;
    return 5;
  };
  Customer.countDocuments = async () => 10;
  t.after(() => {
    Booking.countDocuments = originals.bookingCount;
    Booking.aggregate = originals.bookingAggregate;
    Payment.aggregate = originals.paymentAggregate;
    Provider.countDocuments = originals.providerCount;
    Customer.countDocuments = originals.customerCount;
  });

  let responseBody;
  const res = {
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    }
  };
  await adminController.getDashboard(
    { query: { from: "2026-12-01", to: "2026-12-05" } },
    res,
    assert.fail
  );

  assert.equal(bookingCountFilter.bookedAt.$gte.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(bookingCountFilter.bookedAt.$lte.toISOString(), "2026-12-05T23:59:59.999Z");
  assert.deepEqual(paymentPipeline[0].$match, {
    status: "Paid",
    paidAt: {
      $gte: bookingCountFilter.bookedAt.$gte,
      $lte: bookingCountFilter.bookedAt.$lte
    }
  });
  assert.equal(bookingPipelines.length, 3);
  assert.equal(responseBody.data.simulatedRevenuePKR, 450);
  assert.equal(responseBody.data.paidPaymentCount, 2);
  assert.equal(responseBody.data.pendingProviders, 2);
});
