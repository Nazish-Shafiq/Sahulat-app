const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
  buildSeedPlan,
  buildHistory,
  bookingStatuses,
  isPaymentEligible
} = require("../scripts/seedDatabase");
const User = require("../models/User");
const Customer = require("../models/Customer");
const Provider = require("../models/Provider");
const Service = require("../models/Service");
const ProviderAvailability = require("../models/ProviderAvailability");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const BookingStatusHistory = require("../models/BookingStatusHistory");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/WalletTransaction");
const Notification = require("../models/Notification");
const Review = require("../models/Review");
const { intervalsOverlap } = require("../utils/scheduling");

test("seed plan has required development accounts, statuses, and provider ownership", async () => {
  const plan = buildSeedPlan();
  assert.equal(plan.users.filter((user) => user.role === "Admin").length, 1);
  assert.equal(plan.users.filter((user) => user.role === "Customer").length, 5);
  assert.equal(plan.users.filter((user) => user.role === "Provider").length, 5);
  assert.equal(plan.services.length, 12);
  assert.equal(plan.bookings.length, 16);
  assert.equal(plan.bookings.filter((booking) => booking.status === "Completed").length, 4);
  assert.deepEqual(new Set(plan.bookings.map((booking) => booking.status)), new Set(bookingStatuses));

  const approvedProviderKeys = new Set(
    plan.providers
      .filter((provider) => provider.verified && provider.verificationStatus === "Approved")
      .map((provider) => provider.userKey)
  );
  const services = new Map(plan.services.map((service) => [service.key, service]));
  for (const service of plan.services) {
    assert.ok(approvedProviderKeys.has(service.providerKey));
    const model = new Service({
      ...service,
      providerId: new mongoose.Types.ObjectId()
    });
    await model.validate();
  }

  for (const booking of plan.bookings) {
    const service = services.get(booking.serviceKey);
    assert.equal(service.providerKey, booking.providerKey);
    assert.equal(service.isActive, true);
    assert.ok(booking.scheduledEndAt > booking.scheduledFor);
    assert.ok(plan.customers.some((customer) => customer.userKey === booking.customerKey));
  }

  const paymentTotals = new Map(plan.customers.map((customer) => [customer.userKey, 0]));
  for (const booking of plan.bookings) {
    if (isPaymentEligible(booking.status)) {
      paymentTotals.set(
        booking.customerKey,
        paymentTotals.get(booking.customerKey) + booking.confirmedPricePKR
      );
    }
  }
  for (const total of paymentTotals.values()) assert.ok(total < 25000);

  for (let first = 0; first < plan.bookings.length; first += 1) {
    for (let second = first + 1; second < plan.bookings.length; second += 1) {
      const a = plan.bookings[first];
      const b = plan.bookings[second];
      if (a.providerKey === b.providerKey) {
        assert.equal(
          intervalsOverlap(a.scheduledFor, a.scheduledEndAt, b.scheduledFor, b.scheduledEndAt),
          false
        );
      }
    }
  }

  const statuses = new Set(["Requested", "Accepted", "On the way", "In Progress", "Completed", "Cancelled"]);
  assert.deepEqual(new Set(bookingStatuses), statuses);
});

test("seed records validate against existing account, availability, booking, and payment schemas", async () => {
  const plan = buildSeedPlan();
  const objectId = () => new mongoose.Types.ObjectId();

  for (const user of plan.users) {
    await new User(user).validate();
  }
  for (const profile of plan.customers) {
    await new Customer({ ...profile, userId: objectId() }).validate();
    await new Wallet({
      customerId: objectId(),
      balancePKR: 25000,
      currency: "PKR"
    }).validate();
  }
  for (const profile of plan.providers) {
    await new Provider({
      ...profile,
      userId: objectId(),
      providerName: profile.providerName,
      serviceIds: [],
      documents: []
    }).validate();
  }

  const services = new Map();
  for (const service of plan.services) {
    const model = new Service({
      ...service,
      providerId: objectId()
    });
    await model.validate();
    services.set(service.key, model);
  }

  for (const [index, booking] of plan.bookings.entries()) {
    const service = services.get(booking.serviceKey);
    const providerId = objectId();
    const customerId = objectId();
    const availability = new ProviderAvailability({
      providerId,
      date: new Date(Date.UTC(
        booking.scheduledFor.getUTCFullYear(),
        booking.scheduledFor.getUTCMonth(),
        booking.scheduledFor.getUTCDate()
      )),
      slot: booking.availabilitySlot,
      startsAt: booking.scheduledFor,
      endsAt: new Date(booking.scheduledEndAt.getTime() + 30 * 60 * 1000),
      isBooked: booking.isSlotBooked
    });
    await availability.validate();
    const bookingModel = new Booking({
      trackingNumber: `SH-2026-${String(index + 1).padStart(4, "0")}`,
      customerId,
      providerId,
      availabilityId: availability._id,
      serviceId: service._id,
      area: booking.area,
      bookedAt: new Date(booking.scheduledFor.getTime() - 3 * 24 * 60 * 60 * 1000),
      scheduledFor: booking.scheduledFor,
      scheduledEndAt: booking.scheduledEndAt,
      status: booking.status,
      quotedPricePKR: booking.quotedPricePKR,
      confirmedPricePKR: booking.confirmedPricePKR
    });
    await bookingModel.validate();

    if (isPaymentEligible(booking.status)) {
      await new WalletTransaction({
        walletId: objectId(),
        bookingId: bookingModel._id,
        idempotencyKey: `seed-payment-${booking.key}`,
        type: "Debit",
        amountPKR: booking.confirmedPricePKR,
        status: "Completed"
      }).validate();
      await new Payment({
        bookingId: bookingModel._id,
        customerId,
        method: "Wallet",
        amountPKR: booking.confirmedPricePKR,
        status: "Paid",
        idempotencyKey: `seed-payment-${booking.key}`,
        paidAt: new Date(),
        receiptNumber: `SH-RCP-SEED-${String(index + 1).padStart(4, "0")}`
      }).validate();
    }
    await new Notification({
      userId: objectId(),
      bookingId: bookingModel._id,
      title: "Development sample booking",
      message: "Sample notification for a booking.",
      type: "Booking",
      isRead: index % 2 === 0
    }).validate();
    if (booking.status === "Completed") {
      await new Review({
        bookingId: bookingModel._id,
        customerId,
        providerId,
        rating: 5,
        comment: "Excellent service."
      }).validate();
    }
  }
});

test("seed writes require development mode before a database connection", () => {
  const { spawnSync } = require("node:child_process");
  const path = require("node:path");
  const result = spawnSync(process.execPath, [
    path.join(__dirname, "..", "scripts", "seedDatabase.js"),
    "--confirm-write"
  ], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
    env: { ...process.env, NODE_ENV: "test" }
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Writes are allowed only when NODE_ENV=development/);
});

test("every planned booking receives a valid status-history timeline", async () => {
  const plan = buildSeedPlan();
  const customerUser = { _id: new mongoose.Types.ObjectId() };
  const providerUser = { _id: new mongoose.Types.ObjectId() };

  for (const bookingPlan of plan.bookings) {
    const history = buildHistory(
      bookingPlan,
      {
        _id: new mongoose.Types.ObjectId(),
        bookedAt: new Date(bookingPlan.scheduledFor.getTime() - 3 * 24 * 60 * 60 * 1000)
      },
      customerUser,
      providerUser
    );
    assert.ok(history.length > 0);
    assert.equal(history[history.length - 1].newStatus, bookingPlan.status);
    for (const entry of history) {
      await new BookingStatusHistory(entry).validate();
    }
  }
});
