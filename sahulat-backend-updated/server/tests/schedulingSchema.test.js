const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const ProviderAvailability = require("../models/ProviderAvailability");
const Service = require("../models/Service");

const objectId = () => new mongoose.Types.ObjectId();

test("service duration accepts only positive whole minutes", async () => {
  const validService = new Service({
    category: "Repair",
    serviceName: "Appliance repair",
    minPricePKR: 100,
    maxPricePKR: 500,
    durationMinutes: 45
  });
  await validService.validate();

  for (const durationMinutes of [0, -5, 30.5]) {
    const invalidService = new Service({
      category: "Repair",
      serviceName: "Appliance repair",
      minPricePKR: 100,
      maxPricePKR: 500,
      durationMinutes
    });
    await assert.rejects(
      invalidService.validate(),
      (error) => Boolean(error.errors.durationMinutes)
    );
  }
});

test("availability requires both interval endpoints and a positive interval", async () => {
  const startsAt = new Date("2026-12-10T09:00:00Z");
  const endsAt = new Date("2026-12-10T10:00:00Z");
  const validSlot = new ProviderAvailability({
    providerId: objectId(),
    date: startsAt,
    slot: "Morning service",
    startsAt,
    endsAt
  });
  await validSlot.validate();

  const missingEnd = new ProviderAvailability({
    providerId: objectId(),
    date: startsAt,
    slot: "Morning service",
    startsAt
  });
  await assert.rejects(
    missingEnd.validate(),
    (error) => Boolean(error.errors.startsAt)
  );

  const reversedInterval = new ProviderAvailability({
    providerId: objectId(),
    date: startsAt,
    slot: "Morning service",
    startsAt,
    endsAt: new Date("2026-12-10T08:59:00Z")
  });
  await assert.rejects(
    reversedInterval.validate(),
    (error) => Boolean(error.errors.endsAt)
  );
});

test("bookings linked to availability require an end after the start", async () => {
  const scheduledFor = new Date("2026-12-10T09:00:00Z");
  const validBooking = new Booking({
    trackingNumber: "SH-2026-0001",
    customerId: objectId(),
    providerId: objectId(),
    availabilityId: objectId(),
    serviceId: objectId(),
    area: "Test area",
    scheduledFor,
    scheduledEndAt: new Date("2026-12-10T09:45:00Z"),
    quotedPricePKR: 100
  });
  await validBooking.validate();

  const missingEnd = new Booking({
    trackingNumber: "SH-2026-0002",
    customerId: objectId(),
    providerId: objectId(),
    availabilityId: objectId(),
    serviceId: objectId(),
    area: "Test area",
    scheduledFor,
    quotedPricePKR: 100
  });
  await assert.rejects(
    missingEnd.validate(),
    (error) => Boolean(error.errors.scheduledEndAt)
  );

  const reversedInterval = new Booking({
    trackingNumber: "SH-2026-0003",
    customerId: objectId(),
    providerId: objectId(),
    availabilityId: objectId(),
    serviceId: objectId(),
    area: "Test area",
    scheduledFor,
    scheduledEndAt: scheduledFor,
    quotedPricePKR: 100
  });
  await assert.rejects(
    reversedInterval.validate(),
    (error) => Boolean(error.errors.scheduledEndAt)
  );
});
