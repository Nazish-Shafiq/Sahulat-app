const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const readline = require("node:readline/promises");
const mongoose = require("mongoose");
const connectDatabase = require("../config/db");
const {
  User,
  Customer,
  Provider,
  Service,
  Booking,
  BookingStatusHistory,
  ProviderAvailability,
  Wallet,
  WalletTransaction,
  Payment,
  Notification,
  Review
} = require("../models");
const { calculateEndTime } = require("../utils/scheduling");

const DEVELOPMENT_PASSWORD = "Sahulat-Dev-Only-2026!";
const SEED_YEAR = 2026;
const seedUsers = [
  {
    key: "admin",
    name: "Sahulat Development Admin",
    email: "admin.seed@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Admin"
  },
  {
    key: "customer-ali",
    name: "Ali Ahmed",
    email: "ali.ahmed@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Customer"
  },
  {
    key: "customer-ayesha",
    name: "Ayesha Khan",
    email: "ayesha.khan@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Customer"
  },
  {
    key: "customer-usman",
    name: "Usman Malik",
    email: "usman.malik@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Customer"
  },
  {
    key: "customer-fatima",
    name: "Fatima Noor",
    email: "fatima.noor@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Customer"
  },
  {
    key: "customer-hamza",
    name: "Hamza Sheikh",
    email: "hamza.sheikh@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Customer"
  },
  {
    key: "provider-ahmed",
    name: "Ahmed Raza",
    email: "ahmed.services@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Provider"
  },
  {
    key: "provider-cleanpro",
    name: "Ayesha Siddiqui",
    email: "cleanpro@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Provider"
  },
  {
    key: "provider-fastfix",
    name: "Bilal Khan",
    email: "fastfix@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Provider"
  },
  {
    key: "provider-plumbing",
    name: "Usman Iqbal",
    email: "smartplumbing@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Provider"
  },
  {
    key: "provider-ac",
    name: "Hassan Malik",
    email: "professionalac@sahulat.test",
    password: DEVELOPMENT_PASSWORD,
    role: "Provider"
  }
];

const customerProfiles = [
  { userKey: "customer-ali", phone: "+923001234501", area: "Gulshan", city: "Karachi", preferredLanguage: "English" },
  { userKey: "customer-ayesha", phone: "+923001234502", area: "Gulberg", city: "Lahore", preferredLanguage: "Urdu" },
  { userKey: "customer-usman", phone: "+923001234503", area: "F-10", city: "Islamabad", preferredLanguage: "English" },
  { userKey: "customer-fatima", phone: "+923001234504", area: "Satellite Town", city: "Rawalpindi", preferredLanguage: "Urdu" },
  { userKey: "customer-hamza", phone: "+923001234505", area: "North Nazimabad", city: "Karachi", preferredLanguage: "English" }
];

const providerProfiles = [
  {
    userKey: "provider-ahmed",
    providerName: "Ahmed Home Services",
    category: "Home Services",
    areasServed: ["Gulshan", "Clifton", "DHA"],
    yearsExperience: 8,
    verified: true,
    verificationStatus: "Approved"
  },
  {
    userKey: "provider-cleanpro",
    providerName: "CleanPro Services",
    category: "Cleaning",
    areasServed: ["Gulberg", "Model Town", "DHA"],
    yearsExperience: 6,
    verified: true,
    verificationStatus: "Approved"
  },
  {
    userKey: "provider-fastfix",
    providerName: "FastFix Electricians",
    category: "Electrical",
    areasServed: ["F-10", "F-11", "G-11"],
    yearsExperience: 10,
    verified: true,
    verificationStatus: "Approved"
  },
  {
    userKey: "provider-plumbing",
    providerName: "Smart Plumbing Solutions",
    category: "Plumbing",
    areasServed: ["Satellite Town", "Bahria Town", "Saddar"],
    yearsExperience: 5,
    verified: false,
    verificationStatus: "Pending"
  },
  {
    userKey: "provider-ac",
    providerName: "Professional AC Services",
    category: "Air Conditioning",
    areasServed: ["Gulshan", "North Nazimabad", "PECHS"],
    yearsExperience: 9,
    verified: true,
    verificationStatus: "Approved"
  }
];

const servicePlans = [
  { key: "home-cleaning", providerKey: "provider-ahmed", category: "Cleaning", serviceName: "Home Cleaning", minPricePKR: 2500, maxPricePKR: 4500, durationMinutes: 120, isActive: true },
  { key: "plumbing-repair", providerKey: "provider-ahmed", category: "Home Services", serviceName: "Plumbing Repair", minPricePKR: 2000, maxPricePKR: 6000, durationMinutes: 90, isActive: true },
  { key: "water-tank-cleaning", providerKey: "provider-ahmed", category: "Cleaning", serviceName: "Water Tank Cleaning", minPricePKR: 3500, maxPricePKR: 7000, durationMinutes: 150, isActive: true },
  { key: "painting", providerKey: "provider-ahmed", category: "Home Services", serviceName: "Room Painting", minPricePKR: 6000, maxPricePKR: 15000, durationMinutes: 360, isActive: false },
  { key: "deep-cleaning", providerKey: "provider-cleanpro", category: "Cleaning", serviceName: "Deep Cleaning", minPricePKR: 5000, maxPricePKR: 9000, durationMinutes: 240, isActive: true },
  { key: "kitchen-cleaning", providerKey: "provider-cleanpro", category: "Cleaning", serviceName: "Kitchen Cleaning", minPricePKR: 2200, maxPricePKR: 4000, durationMinutes: 90, isActive: true },
  { key: "pest-control", providerKey: "provider-cleanpro", category: "Home Services", serviceName: "Pest Control", minPricePKR: 3000, maxPricePKR: 7500, durationMinutes: 120, isActive: true },
  { key: "electrical-repair", providerKey: "provider-fastfix", category: "Electrical", serviceName: "Electrical Repair", minPricePKR: 1800, maxPricePKR: 5000, durationMinutes: 75, isActive: true },
  { key: "appliance-repair", providerKey: "provider-fastfix", category: "Appliance Repair", serviceName: "Appliance Repair", minPricePKR: 2000, maxPricePKR: 6500, durationMinutes: 90, isActive: true },
  { key: "furniture-assembly", providerKey: "provider-fastfix", category: "Home Services", serviceName: "Furniture Assembly", minPricePKR: 2500, maxPricePKR: 5500, durationMinutes: 120, isActive: false },
  { key: "ac-installation", providerKey: "provider-ac", category: "Air Conditioning", serviceName: "AC Installation", minPricePKR: 5000, maxPricePKR: 12000, durationMinutes: 180, isActive: true },
  { key: "ac-repair", providerKey: "provider-ac", category: "Air Conditioning", serviceName: "AC Repair", minPricePKR: 2500, maxPricePKR: 8000, durationMinutes: 120, isActive: true }
].map((service, index) => ({
  ...service,
  serviceId: `seed-service-${String(index + 1).padStart(2, "0")}`
}));

const bookingStatuses = [
  "Requested", "Requested", "Requested",
  "Accepted", "Accepted", "Accepted",
  "On the way", "On the way",
  "In Progress", "In Progress",
  "Completed", "Completed", "Completed", "Completed",
  "Cancelled", "Cancelled"
];

const slotLabels = [
  { slot: "Morning", hour: 9 },
  { slot: "Afternoon", hour: 13 },
  { slot: "Evening", hour: 17 }
];

const buildSeedPlan = () => {
  const activeServices = servicePlans.filter((service) => service.isActive);
  const servicesByProvider = new Map();
  for (const service of activeServices) {
    const services = servicesByProvider.get(service.providerKey) || [];
    services.push(service);
    servicesByProvider.set(service.providerKey, services);
  }

  const providerKeys = providerProfiles
    .filter((provider) => provider.verified && provider.verificationStatus === "Approved")
    .map((provider) => provider.userKey);
  const providerUsage = new Map();
  const bookings = bookingStatuses.map((status, index) => {
    const providerKey = providerKeys[index % providerKeys.length];
    const useCount = providerUsage.get(providerKey) || 0;
    providerUsage.set(providerKey, useCount + 1);
    const providerServices = servicesByProvider.get(providerKey);
    const service = providerServices[useCount % providerServices.length];
    const customerKey = customerProfiles[index % customerProfiles.length].userKey;
    const serviceDuration = service.durationMinutes;
    const isHistorical = status === "Completed" || status === "Cancelled";
    const activeVisit = status === "On the way" || status === "In Progress";
    const day = isHistorical ? 15 + index : activeVisit ? 6 : 10 + index;
    const month = isHistorical ? 11 : 12;
    const timeSlot = status === "On the way"
      ? { slot: "Evening", hour: 11 }
      : status === "In Progress"
        ? { slot: "Morning", hour: 9 }
        : slotLabels[index % slotLabels.length];
    const scheduledFor = new Date(Date.UTC(
      SEED_YEAR,
      month - 1,
      day,
      timeSlot.hour,
      status === "In Progress" ? 30 : 0
    ));

    return {
      key: `seed-booking-${String(index + 1).padStart(2, "0")}`,
      customerKey,
      providerKey,
      serviceKey: service.key,
      status,
      area: customerProfiles[index % customerProfiles.length].area,
      scheduledFor,
      scheduledEndAt: calculateEndTime(scheduledFor, serviceDuration),
      slot: timeSlot.slot,
      availabilitySlot: `Seed ${String(index + 1).padStart(2, "0")} ${timeSlot.slot}`,
      isSlotBooked: status !== "Cancelled",
      quotedPricePKR: Math.round((service.minPricePKR + service.maxPricePKR) / 2),
      confirmedPricePKR: Math.round((service.minPricePKR + service.maxPricePKR) / 2)
    };
  });

  return {
    users: seedUsers,
    customers: customerProfiles,
    providers: providerProfiles,
    services: servicePlans,
    bookings
  };
};

const emptyCounts = () => ({
  users: { inserted: 0, skipped: 0 },
  customers: { inserted: 0, skipped: 0 },
  providers: { inserted: 0, skipped: 0 },
  wallets: { inserted: 0, skipped: 0 },
  services: { inserted: 0, skipped: 0 },
  providerAvailability: { inserted: 0, skipped: 0 },
  bookings: { inserted: 0, skipped: 0 },
  bookingStatusHistory: { inserted: 0, skipped: 0 },
  walletTransactions: { inserted: 0, skipped: 0 },
  payments: { inserted: 0, skipped: 0 },
  notifications: { inserted: 0, skipped: 0 },
  reviews: { inserted: 0, skipped: 0 }
});

const mark = (counts, collection, result) => {
  counts[collection][result] += 1;
};

const findOne = (Model, filter, session) => Model.findOne(filter).session(session);

const ensureUser = async (plan, session, counts) => {
  let user = await findOne(User, { email: plan.email }, session);
  if (user) {
    if (user.role !== plan.role) {
      throw new Error(`Seed email ${plan.email} already belongs to a different role; no records were changed`);
    }
    mark(counts, "users", "skipped");
    return user;
  }

  [user] = await User.create([{
    name: plan.name,
    email: plan.email,
    password: plan.password,
    role: plan.role
  }], { session });
  mark(counts, "users", "inserted");
  return user;
};

const ensureCustomer = async (plan, user, session, counts) => {
  let customer = await findOne(Customer, { userId: user._id }, session);
  if (customer) {
    mark(counts, "customers", "skipped");
  } else {
    [customer] = await Customer.create([{
      userId: user._id,
      phone: plan.phone,
      area: plan.area,
      city: plan.city,
      preferredLanguage: plan.preferredLanguage,
      signupDate: new Date("2026-12-01T00:00:00.000Z")
    }], { session });
    mark(counts, "customers", "inserted");
  }

  let wallet = await findOne(Wallet, { customerId: customer._id }, session);
  if (wallet) {
    mark(counts, "wallets", "skipped");
  } else {
    [wallet] = await Wallet.create([{
      customerId: customer._id,
      balancePKR: 0,
      currency: "PKR"
    }], { session });
    mark(counts, "wallets", "inserted");
  }
  return { customer, wallet };
};

const ensureWalletCredit = async (customer, wallet, adminUser, session, counts) => {
  const amountPKR = 25000;
  const idempotencyKey = `seed-wallet-credit-${customer._id}`;
  const existing = await findOne(WalletTransaction, { idempotencyKey }, session);
  if (existing) {
    if (
      existing.type !== "Credit" ||
      String(existing.walletId) !== String(wallet._id) ||
      existing.amountPKR !== amountPKR
    ) {
      throw new Error("Existing seed wallet transaction conflicts with this seed plan");
    }
    mark(counts, "walletTransactions", "skipped");
    return;
  }

  await Wallet.updateOne(
    { _id: wallet._id },
    { $inc: { balancePKR: amountPKR }, $set: { updatedAt: new Date() } },
    { session, runValidators: true }
  );
  await WalletTransaction.create([{
    walletId: wallet._id,
    actorUserId: adminUser._id,
    reason: "Development sample wallet funding",
    idempotencyKey,
    type: "Credit",
    amountPKR,
    status: "Completed"
  }], { session });
  mark(counts, "walletTransactions", "inserted");
};

const ensureProvider = async (plan, user, session, counts) => {
  let provider = await findOne(Provider, { userId: user._id }, session);
  if (provider) {
    mark(counts, "providers", "skipped");
    return provider;
  }

  [provider] = await Provider.create([{
    userId: user._id,
    providerName: plan.providerName,
    category: plan.category,
    areasServed: plan.areasServed,
    yearsExperience: plan.yearsExperience,
    verified: plan.verified,
    verificationStatus: plan.verificationStatus,
    serviceIds: [],
    documents: []
  }], { session });
  mark(counts, "providers", "inserted");
  return provider;
};

const ownsService = (provider, service) =>
  service.providerId
    ? String(service.providerId) === String(provider._id)
    : provider.serviceIds.some((serviceId) => String(serviceId) === String(service._id));

const ensureService = async (plan, provider, session, counts) => {
  if (!provider.verified || provider.verificationStatus !== "Approved") {
    mark(counts, "services", "skipped");
    return null;
  }

  let service = await findOne(Service, { serviceId: plan.serviceId }, session);
  if (service) {
    mark(counts, "services", "skipped");
    if (!ownsService(provider, service)) return null;
  } else {
    [service] = await Service.create([{
      serviceId: plan.serviceId,
      providerId: provider._id,
      category: plan.category,
      serviceName: plan.serviceName,
      minPricePKR: plan.minPricePKR,
      maxPricePKR: plan.maxPricePKR,
      durationMinutes: plan.durationMinutes,
      isActive: plan.isActive
    }], { session });
    mark(counts, "services", "inserted");
  }

  await Provider.updateOne(
    { _id: provider._id },
    { $addToSet: { serviceIds: service._id } },
    { session }
  );
  if (!provider.serviceIds.some((serviceId) => String(serviceId) === String(service._id))) {
    provider.serviceIds.push(service._id);
  }
  return service;
};

const ensureAvailability = async (bookingPlan, provider, session, counts) => {
  const date = new Date(Date.UTC(
    bookingPlan.scheduledFor.getUTCFullYear(),
    bookingPlan.scheduledFor.getUTCMonth(),
    bookingPlan.scheduledFor.getUTCDate()
  ));
  const filter = {
    providerId: provider._id,
    date,
    slot: bookingPlan.availabilitySlot
  };
  let availability = await findOne(ProviderAvailability, filter, session);
  if (availability) {
    mark(counts, "providerAvailability", "skipped");
    if (
      !availability.startsAt ||
      !availability.endsAt ||
      availability.startsAt > bookingPlan.scheduledFor ||
      availability.endsAt < bookingPlan.scheduledEndAt
    ) return null;
    return availability;
  }

  [availability] = await ProviderAvailability.create([{
    ...filter,
    startsAt: bookingPlan.scheduledFor,
    endsAt: new Date(bookingPlan.scheduledEndAt.getTime() + 30 * 60 * 1000),
    isBooked: bookingPlan.isSlotBooked
  }], { session });
  mark(counts, "providerAvailability", "inserted");
  return availability;
};

const buildHistory = (bookingPlan, booking, customerUser, providerUser) => {
  const initial = {
    previousStatus: "Requested",
    newStatus: "Requested",
    changedBy: customerUser._id,
    note: "Development sample booking created"
  };
  const historyByStatus = {
    Requested: [initial],
    Accepted: [initial, {
      previousStatus: "Requested",
      newStatus: "Accepted",
      changedBy: providerUser._id,
      note: "Provider accepted the request"
    }],
    "On the way": [initial, {
      previousStatus: "Requested",
      newStatus: "Accepted",
      changedBy: providerUser._id,
      note: "Provider accepted the request"
    }, {
      previousStatus: "Accepted",
      newStatus: "On the way",
      changedBy: providerUser._id,
      note: "Provider is travelling to the customer"
    }],
    "In Progress": [initial, {
      previousStatus: "Requested",
      newStatus: "Accepted",
      changedBy: providerUser._id
    }, {
      previousStatus: "Accepted",
      newStatus: "On the way",
      changedBy: providerUser._id
    }, {
      previousStatus: "On the way",
      newStatus: "In Progress",
      changedBy: providerUser._id,
      note: "Service work has started"
    }],
    Completed: [initial, {
      previousStatus: "Requested",
      newStatus: "Accepted",
      changedBy: providerUser._id
    }, {
      previousStatus: "Accepted",
      newStatus: "On the way",
      changedBy: providerUser._id
    }, {
      previousStatus: "On the way",
      newStatus: "In Progress",
      changedBy: providerUser._id
    }, {
      previousStatus: "In Progress",
      newStatus: "Completed",
      changedBy: providerUser._id,
      note: "Service completed"
    }]
  };
  const timeline = historyByStatus[bookingPlan.status] || [
    initial,
    ...(bookingPlan.key.endsWith("14") ? [{
      previousStatus: "Requested",
      newStatus: "Accepted",
      changedBy: providerUser._id,
      note: "Provider accepted the request"
    }] : []),
    {
      previousStatus: bookingPlan.key.endsWith("14") ? "Accepted" : "Requested",
      newStatus: "Cancelled",
      changedBy: customerUser._id,
      note: "Sample booking cancelled"
    }
  ];
  const bookedAt = booking.bookedAt || new Date(bookingPlan.scheduledFor.getTime() - 3 * 24 * 60 * 60 * 1000);

  return timeline.map((entry, index) => ({
    bookingId: booking._id,
    ...entry,
    changedAt: new Date(bookedAt.getTime() + index * 30 * 60 * 1000)
  }));
};

const ensureBooking = async (
  plan,
  customer,
  customerUser,
  provider,
  providerUser,
  service,
  availability,
  session,
  counts,
  trackingSequence
) => {
  let booking = await findOne(Booking, { bookingId: plan.key }, session);
  if (booking) {
    mark(counts, "bookings", "skipped");
    if (
      String(booking.customerId) !== String(customer._id) ||
      String(booking.providerId) !== String(provider._id) ||
      String(booking.serviceId) !== String(service._id)
    ) return null;
  } else {
    trackingSequence.value += 1;
    if (trackingSequence.value > 9999) {
      throw new Error(`Tracking number capacity reached for ${trackingSequence.year}`);
    }
    const trackingNumber = `SH-${trackingSequence.year}-${String(trackingSequence.value).padStart(4, "0")}`;
    [booking] = await Booking.create([{
      bookingId: plan.key,
      trackingNumber,
      customerId: customer._id,
      providerId: provider._id,
      availabilityId: availability._id,
      serviceId: service._id,
      area: plan.area,
      bookedAt: new Date(plan.scheduledFor.getTime() - 3 * 24 * 60 * 60 * 1000),
      scheduledFor: plan.scheduledFor,
      scheduledEndAt: plan.scheduledEndAt,
      status: plan.status,
      quotedPricePKR: plan.quotedPricePKR,
      confirmedPricePKR: plan.confirmedPricePKR,
      channel: "App"
    }], { session });
    mark(counts, "bookings", "inserted");
  }

  const existingHistory = await findOne(BookingStatusHistory, { bookingId: booking._id }, session);
  if (existingHistory) {
    mark(counts, "bookingStatusHistory", "skipped");
  } else {
    await BookingStatusHistory.create(
      buildHistory({ ...plan, status: booking.status }, booking, customerUser, providerUser),
      { session }
    );
    mark(counts, "bookingStatusHistory", "inserted");
  }
  return booking;
};

const ensureNotification = async (data, session, counts) => {
  const existing = await findOne(Notification, {
    userId: data.userId,
    bookingId: data.bookingId,
    title: data.title
  }, session);
  if (existing) {
    mark(counts, "notifications", "skipped");
    return;
  }
  await Notification.create([data], { session });
  mark(counts, "notifications", "inserted");
};

const isPaymentEligible = (status) =>
  ["Accepted", "On the way", "In Progress", "Completed"].includes(status);

const ensurePayment = async (booking, customer, wallet, customerUser, index, session, counts) => {
  if (!isPaymentEligible(booking.status)) {
    mark(counts, "payments", "skipped");
    return false;
  }
  const idempotencyKey = `seed-payment-${booking.bookingId}`;
  const existingPayment = await findOne(Payment, { idempotencyKey }, session);
  if (existingPayment) {
    mark(counts, "payments", "skipped");
    const existingTransaction = await findOne(WalletTransaction, { idempotencyKey }, session);
    if (existingTransaction) mark(counts, "walletTransactions", "skipped");
    return existingPayment.status === "Paid";
  }

  const amountPKR = booking.confirmedPricePKR ?? booking.quotedPricePKR;
  const existingTransaction = await findOne(WalletTransaction, { idempotencyKey }, session);
  if (existingTransaction && (
    existingTransaction.type !== "Debit" ||
    String(existingTransaction.walletId) !== String(wallet._id) ||
    String(existingTransaction.bookingId) !== String(booking._id) ||
    existingTransaction.amountPKR !== amountPKR
  )) {
    throw new Error("Existing seed payment transaction conflicts with this seed plan");
  }

  if (!existingTransaction) {
    const updatedWallet = await Wallet.findOneAndUpdate(
      { _id: wallet._id, balancePKR: { $gte: amountPKR } },
      { $inc: { balancePKR: -amountPKR }, $set: { updatedAt: new Date() } },
      { new: true, session, runValidators: true }
    );
    if (!updatedWallet) {
      mark(counts, "payments", "skipped");
      return false;
    }
    await WalletTransaction.create([{
      walletId: wallet._id,
      bookingId: booking._id,
      idempotencyKey,
      type: "Debit",
      amountPKR,
      status: "Completed"
    }], { session });
    mark(counts, "walletTransactions", "inserted");
  } else {
    mark(counts, "walletTransactions", "skipped");
  }

  const receiptNumber = `SH-RCP-SEED-${String(index + 1).padStart(4, "0")}`;
  const receiptConflict = await findOne(Payment, { receiptNumber }, session);
  if (receiptConflict) {
    throw new Error("A sample payment receipt number is already in use");
  }
  await Payment.create([{
    bookingId: booking._id,
    customerId: customer._id,
    method: "Wallet",
    amountPKR,
    status: "Paid",
    idempotencyKey,
    paidAt: new Date(),
    receiptNumber
  }], { session });
  mark(counts, "payments", "inserted");
  await ensureNotification({
    userId: customerUser._id,
    bookingId: booking._id,
    title: "Payment completed",
    message: `Payment for booking ${booking.trackingNumber} was successful`,
    type: "Payment",
    isRead: index % 2 === 0
  }, session, counts);
  return true;
};

const ensureReview = async (booking, customer, provider, index, session, counts) => {
  if (booking.status !== "Completed") {
    mark(counts, "reviews", "skipped");
    return;
  }
  const existing = await findOne(Review, { bookingId: booking._id }, session);
  if (existing) {
    mark(counts, "reviews", "skipped");
    return;
  }
  await Review.create([{
    bookingId: booking._id,
    customerId: customer._id,
    providerId: provider._id,
    rating: [5, 4, 5][index % 3],
    comment: [
      "Excellent service and very professional.",
      "Arrived on time and completed the work neatly.",
      "Friendly team and good value for money."
    ][index % 3]
  }], { session });
  mark(counts, "reviews", "inserted");
};

const seedRecords = async (session) => {
  const counts = emptyCounts();
  const plan = buildSeedPlan();
  const users = new Map();
  for (const userPlan of plan.users) {
    users.set(userPlan.key, await ensureUser(userPlan, session, counts));
  }

  const adminUser = users.get("admin");
  const customers = new Map();
  const wallets = new Map();
  for (const profile of plan.customers) {
    const { customer, wallet } = await ensureCustomer(
      profile,
      users.get(profile.userKey),
      session,
      counts
    );
    customers.set(profile.userKey, customer);
    wallets.set(profile.userKey, wallet);
    await ensureWalletCredit(customer, wallet, adminUser, session, counts);
  }

  const providers = new Map();
  for (const profile of plan.providers) {
    providers.set(profile.userKey, await ensureProvider(
      profile,
      users.get(profile.userKey),
      session,
      counts
    ));
  }

  const services = new Map();
  for (const servicePlan of plan.services) {
    const provider = providers.get(servicePlan.providerKey);
    services.set(servicePlan.key, await ensureService(servicePlan, provider, session, counts));
  }

  const year = new Date().getFullYear();
  const prefix = `SH-${year}-`;
  const latest = await Booking.findOne({
    trackingNumber: { $regex: `^${prefix}` }
  }).sort({ trackingNumber: -1 }).session(session);
  const trackingSequence = {
    year,
    value: latest ? Number(latest.trackingNumber.slice(prefix.length)) : 0
  };

  for (let index = 0; index < plan.bookings.length; index += 1) {
    const bookingPlan = plan.bookings[index];
    const customer = customers.get(bookingPlan.customerKey);
    const customerUser = users.get(bookingPlan.customerKey);
    const provider = providers.get(bookingPlan.providerKey);
    const providerUser = users.get(bookingPlan.providerKey);
    const service = services.get(bookingPlan.serviceKey);
    if (
      !provider.verified ||
      provider.verificationStatus !== "Approved" ||
      !service ||
      !service.isActive ||
      (service.providerId && String(service.providerId) !== String(provider._id))
    ) {
      mark(counts, "providerAvailability", "skipped");
      mark(counts, "bookings", "skipped");
      mark(counts, "bookingStatusHistory", "skipped");
      mark(counts, "reviews", "skipped");
      continue;
    }

    const availability = await ensureAvailability(bookingPlan, provider, session, counts);
    if (!availability) {
      mark(counts, "bookings", "skipped");
      mark(counts, "bookingStatusHistory", "skipped");
      mark(counts, "reviews", "skipped");
      continue;
    }
    const booking = await ensureBooking(
      bookingPlan,
      customer,
      customerUser,
      provider,
      providerUser,
      service,
      availability,
      session,
      counts,
      trackingSequence
    );
    if (!booking) {
      mark(counts, "bookingStatusHistory", "skipped");
      mark(counts, "reviews", "skipped");
      continue;
    }

    const statusMessages = {
      Requested: ["Booking requested", "Your service request has been sent to the provider."],
      Accepted: ["Booking accepted", "Your provider has accepted the booking."],
      "On the way": ["Provider on the way", "Your provider is on the way."],
      "In Progress": ["Service in progress", "Your service is currently in progress."],
      Completed: ["Service completed", "Your service has been completed."],
      Cancelled: ["Booking cancelled", "The booking has been cancelled."]
    };
    const [title, message] = statusMessages[booking.status];
    await ensureNotification({
      userId: customerUser._id,
      bookingId: booking._id,
      title,
      message,
      type: booking.status === "Requested" ? "Booking" : "Status",
      isRead: index % 2 === 0
    }, session, counts);
    await ensureNotification({
      userId: providerUser._id,
      bookingId: booking._id,
      title: booking.status === "Requested" ? "New booking request" : title,
      message: booking.status === "Requested"
        ? `Booking ${booking.trackingNumber} is awaiting your response.`
        : message,
      type: booking.status === "Requested" ? "Booking" : "Status",
      isRead: index % 3 === 0
    }, session, counts);

    await ensurePayment(
      booking,
      customer,
      wallets.get(bookingPlan.customerKey),
      customerUser,
      index,
      session,
      counts
    );
    await ensureReview(booking, customer, provider, index, session, counts);
  }

  return counts;
};

const printSummary = (counts) => {
  console.log("Seed summary (inserted / skipped):");
  for (const [collection, values] of Object.entries(counts)) {
    console.log(`  ${collection}: ${values.inserted} / ${values.skipped}`);
  }
};

const printDryRun = () => {
  console.log("Dry run only. No database connection or writes were made.");
  console.log("Planned maximum additions:");
  console.log("  users: 1 Admin, 5 Customers, 5 Providers");
  console.log("  customers: 5 profiles and 5 wallets");
  console.log("  providers: 4 Approved, 1 Pending");
  console.log("  services: 12 (including inactive examples)");
  console.log("  providerAvailability: 16 non-overlapping slots");
  console.log("  bookings: 16 across all six statuses");
  console.log("  bookingStatusHistory: complete lifecycle history per booking");
  console.log("  walletTransactions: customer credits and eligible payment debits");
  console.log("  payments: up to 11 successful payments for eligible bookings");
  console.log("  notifications: customer/provider updates and payment notices");
  console.log("  reviews: 4 reviews for completed bookings");
  console.log("Run with --confirm-write and NODE_ENV=development to proceed.");
};

const confirmTarget = async () => {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Database writes require an interactive terminal for confirmation");
  }
  const host = mongoose.connection.host;
  const expected = `SEED sahulat_app at ${host}`;
  console.log(`Seed target: ${host}/sahulat_app`);
  const prompt = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  try {
    const answer = await prompt.question(`Type "${expected}" to authorize writes: `);
    if (answer.trim() !== expected) {
      throw new Error("Seed confirmation did not match; no records were written");
    }
  } finally {
    prompt.close();
  }
};

const redactError = (message) =>
  String(message).replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[redacted MongoDB URI]");

const main = async () => {
  const args = new Set(process.argv.slice(2));
  for (const arg of args) {
    if (!["--dry-run", "--confirm-write"].includes(arg)) {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (args.has("--dry-run") && args.has("--confirm-write")) {
    throw new Error("Choose either --dry-run or --confirm-write");
  }
  if (!args.has("--confirm-write")) {
    printDryRun();
    return;
  }
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Writes are allowed only when NODE_ENV=development");
  }

  try {
    await connectDatabase();
    if (mongoose.connection.name !== "sahulat_app") {
      throw new Error("Refusing to seed: connected database is not sahulat_app");
    }
    await confirmTarget();
    const session = await mongoose.startSession();
    let counts;
    try {
      await session.withTransaction(async () => {
        counts = await seedRecords(session);
      });
    } finally {
      await session.endSession();
    }
    printSummary(counts);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`Seed failed: ${redactError(error.message)}`);
    process.exitCode = 1;
  });
}

module.exports = {
  buildSeedPlan,
  buildHistory,
  bookingStatuses,
  isPaymentEligible
};
