const test = require("node:test");
const assert = require("node:assert/strict");
const bookingService = require("../services/bookingService");
const providerService = require("../services/providerService");

test("customers may cancel but cannot perform provider status updates", () => {
  assert.doesNotThrow(() =>
    bookingService.assertStatusTransition("Customer", "Requested", "Cancelled")
  );

  assert.throws(
    () => bookingService.assertStatusTransition("Customer", "Requested", "Accepted"),
    { statusCode: 403 }
  );
});

test("providers may only make permitted transitions in the booking lifecycle", () => {
  assert.doesNotThrow(() =>
    bookingService.assertStatusTransition("Provider", "Requested", "Accepted")
  );

  assert.throws(
    () => bookingService.assertStatusTransition("Provider", "Requested", "Completed"),
    { statusCode: 409 }
  );
});

test("public tracking data excludes schedule and location details", () => {
  assert.deepEqual(
    bookingService.toPublicTrackingDetails({
      trackingNumber: "SH-2026-0001",
      status: "Accepted",
      scheduledFor: new Date(),
      area: "Private area",
      customerId: "customer-id"
    }),
    { trackingNumber: "SH-2026-0001", status: "Accepted" }
  );
});

test("public provider data excludes email and verification documents", () => {
  const provider = providerService.toPublicProvider({
    _id: "provider-id",
    providerName: "Provider",
    serviceIds: [],
    category: "Repair",
    areasServed: [],
    ratingAvg: 0,
    yearsExperience: 0,
    verified: true,
    verificationStatus: "Approved",
    documents: [{ url: "private-document-url" }],
    userId: { _id: "user-id", name: "Provider Name", email: "private@example.test" }
  });

  assert.deepEqual(provider.user, { _id: "user-id", name: "Provider Name" });
  assert.equal(Object.hasOwn(provider, "documents"), false);
  assert.equal(provider.user.email, undefined);
});
