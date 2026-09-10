const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const TimerState = vm.runInNewContext(
  readFileSync(path.join(__dirname, "../timer-state.js"), "utf8") + "\nTimerState;",
);
const command = (state, type, now, actor = "alice", extra = {}) =>
  TimerState.change(state, { type, ...extra }, actor, now);

test("start, pause, resume and completion use a shared wall-clock deadline", () => {
  const running = command(TimerState.initial(), "toggle", 1_000);
  assert.equal(running.timing.deadline, 31_000);
  assert.equal(TimerState.remaining(running, 11_000), 20_000);
  const paused = command(running, "toggle", 11_000);
  assert.equal(TimerState.phase(paused, 50_000), "paused");
  assert.equal(TimerState.remaining(paused, 50_000), 20_000);
  const resumed = command(paused, "toggle", 50_000);
  assert.equal(resumed.timing.deadline, 70_000);
  assert.equal(TimerState.phase(resumed, 70_000), "finished");
  assert.equal(TimerState.remaining(resumed, 80_000), 0);
  assert.equal(command(resumed, "toggle", 80_000).timing.deadline, 110_000);
});

test("reset and duration selection replace the whole timer state", () => {
  const running = command(TimerState.initial(), "toggle", 1_000);
  const reset = command(running, "reset", 2_000);
  assert.equal(TimerState.phase(reset, 3_000), "ready");
  assert.equal(TimerState.remaining(reset, 3_000), 30_000);
  for (const durationMs of [30_000, 45_000, 60_000]) {
    const selected = command(running, "duration", 2_000, "bob", { durationMs });
    assert.equal(selected.durationMs, durationMs);
    assert.equal(selected.timing.kind, "ready");
    assert.equal(selected.revision, running.revision + 1);
  }
});

test("late joiners adopt the deadline rather than restarting the countdown", () => {
  const running = command(TimerState.initial(), "toggle", 1_000);
  const joined = TimerState.merge(TimerState.initial(), JSON.parse(JSON.stringify(running)));
  assert.equal(TimerState.remaining(joined, 10_000), 21_000);
  assert.equal(TimerState.phase(joined, 40_000), "finished");
});

test("simultaneous changes converge regardless of message ordering", () => {
  const initial = TimerState.initial();
  const alice = command(initial, "toggle", 1_000, "alice");
  const bob = command(initial, "duration", 1_000, "bob", { durationMs: 60_000 });
  assert.equal(TimerState.merge(alice, bob), bob);
  assert.equal(TimerState.merge(bob, alice), bob);
  const next = command(bob, "toggle", 2_000, "alice");
  assert.equal(TimerState.merge(bob, next), next);
  assert.equal(TimerState.merge(next, bob), next);
  assert.equal(TimerState.merge(next, JSON.parse(JSON.stringify(next))), next);
});

test("stale initial snapshots and malformed network data cannot replace state", () => {
  const current = command(TimerState.initial(), "toggle", 1_000);
  const invalid = [
    null, {}, [], "timer", TimerState.initial(),
    { ...current, revision: -1 },
    { ...current, revision: Infinity },
    { ...current, revision: 2, actor: "" },
    { ...current, revision: 2, durationMs: 500 },
    { ...current, revision: 2, timing: { kind: "running", deadline: NaN } },
    { ...current, revision: 2, timing: { kind: "paused", remainingMs: -1 } },
    { ...current, revision: 2, timing: { kind: "paused", remainingMs: 40_000 } },
    { ...current, revision: 2, timing: { kind: "finished" } },
  ];
  for (const incoming of invalid) assert.equal(TimerState.merge(current, incoming), current);
});
