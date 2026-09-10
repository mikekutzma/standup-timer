const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element extends EventTarget {
  children = [];
  style = { setProperty() {} };
  append(...children) {
    for (const child of children) child.parent = this;
    this.children.push(...children);
  }
  remove() {
    this.parent.children = this.parent.children.filter((child) => child !== this);
  }
}

function harness() {
  const layer = new Element();
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: new Element(),
    querySelector: () => layer,
    createElement: () => new Element(),
  });
  const window = Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 500 });
  const timers = new Map();
  let timerId = 0;
  const context = vm.createContext({
    document, window, Date,
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    setInterval(fn) { timers.set(++timerId, fn); return timerId; },
    clearInterval(id) { timers.delete(id); },
  });
  const connect = vm.runInContext(
    readFileSync(path.join(__dirname, "../collaboration.js"), "utf8") + "\nconnectCollaboration;",
    context,
  );
  const actions = new Map();
  const sent = [];
  const received = [];
  const counts = [];
  let left = false;
  const room = {
    makeAction(name) {
      const action = {
        send(data, options) { sent.push({ name, data, options }); return Promise.resolve(); },
      };
      actions.set(name, action);
      return action;
    },
    leave() { left = true; return Promise.resolve(); },
  };
  const state = { revision: 3, actor: "alice", durationMs: 30_000, timing: { kind: "running", deadline: 31_000 } };
  const connection = connect(room, {
    getState: () => state,
    receiveState: (value) => received.push(value),
    onPeers: (count) => counts.push(count),
    onError: (error) => { throw error; },
  });
  return { layer, document, window, timers, room, actions, sent, received, counts, state, connection, hasLeft: () => left };
}

test("joining peers receive a targeted timer snapshot; local changes broadcast", () => {
  const h = harness();
  h.room.onPeerJoin("bob");
  assert.deepEqual(h.counts, [0, 1]);
  const snapshot = h.sent.find((message) => message.name === "timer-v1");
  assert.equal(snapshot.data, h.state);
  assert.equal(snapshot.options.target, "bob");
  h.connection.publish(h.state);
  assert.equal(h.sent.at(-1).options.target, undefined);
  h.actions.get("timer-v1").onMessage(h.state, { peerId: "bob" });
  assert.equal(h.received[0], h.state);
  h.room.onPeerLeave("bob");
  assert.deepEqual(h.counts, [0, 1, 0]);
  h.connection.close();
});

test("remote cursors use normalized coordinates and disappear on hide or disconnect", () => {
  const h = harness();
  const receive = h.actions.get("cursor-v1").onMessage;
  receive({ x: 0.25, y: 0.75 }, { peerId: "bob" });
  assert.equal(h.layer.children.length, 1);
  assert.equal(h.layer.children[0].style.left, "25%");
  assert.equal(h.layer.children[0].style.top, "75%");
  receive({ x: 2, y: 0 }, { peerId: "invalid" });
  assert.equal(h.layer.children.length, 1);
  receive(null, { peerId: "bob" });
  assert.equal(h.layer.children.length, 0);
  receive({ x: 0, y: 0 }, { peerId: "bob" });
  h.room.onPeerLeave("bob");
  assert.equal(h.layer.children.length, 0);
  h.connection.close();
});

test("pointer updates are throttled and cleared when the tab loses focus", () => {
  const h = harness();
  const move = (clientX) => h.document.dispatchEvent(Object.assign(new Event("pointermove"), {
    pointerType: "mouse", clientX, clientY: 100,
  }));
  move(100);
  move(500);
  assert.equal(h.sent.length, 0);
  assert.equal(h.timers.size, 2); // One heartbeat and one coalesced pointer update.
  [...h.timers.values()].at(-1)();
  assert.equal(h.sent.at(-1).data.x, 0.5);
  assert.equal(h.sent.at(-1).data.y, 0.2);
  h.window.dispatchEvent(new Event("blur"));
  assert.equal(h.sent.at(-1).data, null);
  h.connection.close();
});

test("cleanup leaves the room and removes event listeners and remote cursors", () => {
  const h = harness();
  h.actions.get("cursor-v1").onMessage({ x: 0, y: 0 }, { peerId: "bob" });
  h.connection.close();
  assert.equal(h.hasLeft(), true);
  assert.equal(h.layer.children.length, 0);
  assert.equal(h.timers.size, 0);
  assert.equal(h.room.onPeerJoin, null);
  assert.equal(h.actions.get("timer-v1").onMessage, null);
  h.window.dispatchEvent(new Event("blur"));
  assert.equal(h.sent.length, 0);
});
