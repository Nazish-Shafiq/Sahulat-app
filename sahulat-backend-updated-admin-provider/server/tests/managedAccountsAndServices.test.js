const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const authRoutes = require("../routes/authRoutes");
const authService = require("../services/authService");
const { validateManagedCustomer, validateManagedProvider } = require("../validators/authValidators");
const Service = require("../models/Service");
const Provider = require("../models/Provider");
const serviceController = require("../controllers/serviceController");

test("public customer and provider registration routes return 403", () => {
  for (const path of ["/register/customer", "/register/provider"]) {
    const route = authRoutes.stack.find((layer) => layer.route?.path === path);
    assert.ok(route);
    const handler = route.route.stack.at(-1).handle;
    let nextError;
    handler({}, {}, (error) => { nextError = error; });
    assert.equal(nextError.statusCode, 403);
  }
});

test("managed account validators reject incomplete role-specific accounts", () => {
  const customer = validateManagedCustomer({
    name: "Customer",
    email: "customer@example.test",
    password: "StrongPassword123!",
    phone: "invalid"
  });
  assert.equal(customer.valid, false);

  const provider = validateManagedProvider({
    name: "Provider",
    email: "provider@example.test",
    password: "StrongPassword123!",
    providerName: " ",
    category: "",
    areasServed: []
  });
  assert.equal(provider.valid, false);
});

test("managed provider creation ignores a supplied role and starts pending", async () => {
  const originalStartSession = mongoose.startSession;
  const created = {};
  const session = {
    withTransaction: async (callback) => callback(),
    endSession: async () => {}
  };
  mongoose.startSession = async () => session;

  const ProviderCreate = Provider.create;
  Provider.create = async ([data]) => {
    created.profile = data;
    return [{ _id: new mongoose.Types.ObjectId(), ...data }];
  };
  const User = require("../models/User");
  const originalUserCreate = User.create;
  const originalUserFindOne = User.findOne;
  User.findOne = () => ({ session: async () => null });
  User.create = async ([data]) => [{
    _id: new mongoose.Types.ObjectId(),
    ...data,
    role: data.role
  }];

  try {
    const result = await authService.createManagedUser({
      name: "Provider",
      email: "provider@example.test",
      password: "StrongPassword123!",
      role: "Admin",
      providerName: "Provider Services",
      category: "Home Services",
      areasServed: ["Gulshan"],
      yearsExperience: 3
    }, "Provider");
    assert.equal(result.user.role, "Provider");
    assert.equal(created.profile.verified, false);
    assert.equal(created.profile.verificationStatus, "Pending");
    assert.deepEqual(created.profile.serviceIds, []);
    assert.deepEqual(created.profile.documents, []);
  } finally {
    mongoose.startSession = originalStartSession;
    Provider.create = ProviderCreate;
    User.create = originalUserCreate;
    User.findOne = originalUserFindOne;
  }
});

test("service model supports optional provider ownership", async () => {
  const globalService = new Service({
    category: "Home Services",
    serviceName: "Cleaning",
    minPricePKR: 100,
    maxPricePKR: 500,
    durationMinutes: 60
  });
  await globalService.validate();
  assert.equal(globalService.providerId, null);

  const providerId = new mongoose.Types.ObjectId();
  const ownedService = new Service({
    providerId,
    category: "Home Services",
    serviceName: "Cleaning",
    minPricePKR: 100,
    maxPricePKR: 500,
    durationMinutes: 60
  });
  await ownedService.validate();
  assert.equal(String(ownedService.providerId), String(providerId));
});

test("provider cannot deactivate a service owned by another provider", async () => {
  const originals = {
    findOne: Provider.findOne,
    exists: Service.exists
  };
  Provider.findOne = async () => ({ _id: new mongoose.Types.ObjectId() });
  Service.exists = async () => null;

  try {
    await new Promise((resolve) => {
      let nextError;
      serviceController.deactivateService(
        {
          params: { serviceId: new mongoose.Types.ObjectId().toString() },
          user: { _id: new mongoose.Types.ObjectId(), role: "Provider" }
        },
        {},
        (error) => {
          nextError = error;
          assert.equal(nextError.statusCode, 403);
          resolve();
        }
      );
    });
  } finally {
    Provider.findOne = originals.findOne;
    Service.exists = originals.exists;
  }
});
