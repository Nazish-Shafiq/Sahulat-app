const test = require("node:test");
const assert = require("node:assert/strict");
const Notification = require("../models/Notification");
const socketServer = require("../sockets/socketServer");

const setupNotifications = () => {
  const events = [];
  let persisted = false;
  let committed = false;
  const originalCreate = Notification.create;
  const fakeIo = {
    use() {},
    on() {},
    to(room) {
      return {
        emit(event, payload) {
          events.push({ room, event, payload, persisted, committed });
        }
      };
    }
  };
  socketServer.initializeSockets(fakeIo);
  Notification.create = async ([data]) => {
    persisted = true;
    return [{
      ...data,
      _id: "notification-id",
      isRead: false,
      createdAt: new Date()
    }];
  };
  const notificationService = require("../services/notificationService");
  return {
    events,
    notificationService,
    setCommitted: (value) => { committed = value; },
    restore: () => { Notification.create = originalCreate; }
  };
};

test("non-transactional notifications emit only after persistence", async (t) => {
  const setup = setupNotifications();
  t.after(setup.restore);
  await setup.notificationService.createNotification({
    userId: "user-1",
    title: "Test notification",
    message: "Persist first",
    type: "System"
  });

  assert.equal(setup.events.length, 1);
  assert.equal(setup.events[0].room, "user:user-1");
  assert.equal(setup.events[0].event, "notification:new");
  assert.equal(setup.events[0].persisted, true);
});

test("transactional notifications wait for the caller to confirm commit", async (t) => {
  const setup = setupNotifications();
  t.after(setup.restore);
  const notification = await setup.notificationService.createNotification({
    userId: "user-2",
    title: "Committed notification",
    message: "Wait for commit",
    type: "Booking"
  }, {});

  assert.equal(setup.events.length, 0);
  setup.setCommitted(true);
  setup.notificationService.emitNotification(notification);
  assert.equal(setup.events.length, 1);
  assert.equal(setup.events[0].room, "user:user-2");
  assert.equal(setup.events[0].committed, true);
});
