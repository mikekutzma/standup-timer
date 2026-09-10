const TimerState = (() => {
  const durations = [30_000, 45_000, 60_000];

  function initial() {
    return { revision: 0, actor: "", durationMs: 30_000, timing: { kind: "ready" } };
  }

  function remaining(state, now) {
    switch (state.timing.kind) {
      case "running": return Math.max(0, Math.min(state.durationMs, state.timing.deadline - now));
      case "paused": return state.timing.remainingMs;
      case "ready": return state.durationMs;
    }
  }

  function phase(state, now) {
    return remaining(state, now) === 0 ? "finished" : state.timing.kind;
  }

  function change(state, command, actor, now) {
    let durationMs = state.durationMs;
    let timing;
    switch (command.type) {
      case "toggle": {
        const left = remaining(state, now);
        timing = phase(state, now) === "running"
          ? { kind: "paused", remainingMs: left }
          : { kind: "running", deadline: now + (left || durationMs) };
        break;
      }
      case "reset":
        timing = { kind: "ready" };
        break;
      case "duration":
        if (!durations.includes(command.durationMs)) throw new Error("Invalid duration");
        durationMs = command.durationMs;
        timing = { kind: "ready" };
        break;
      default:
        throw new Error("Unknown timer command");
    }
    return { revision: state.revision + 1, actor, durationMs, timing };
  }

  function isValid(state) {
    if (!state || !Number.isSafeInteger(state.revision) || state.revision < 0 ||
        typeof state.actor !== "string" || state.actor.length > 128 ||
        !durations.includes(state.durationMs) || !state.timing) return false;
    if (state.revision === 0) {
      return state.actor === "" && state.durationMs === 30_000 && state.timing.kind === "ready";
    }
    if (!state.actor) return false;
    switch (state.timing.kind) {
      case "ready": return true;
      case "running": return Number.isSafeInteger(state.timing.deadline) && state.timing.deadline > 0;
      case "paused": return Number.isFinite(state.timing.remainingMs) &&
        state.timing.remainingMs > 0 && state.timing.remainingMs <= state.durationMs;
      default: return false;
    }
  }

  function merge(current, incoming) {
    if (!isValid(incoming)) return current;
    return incoming.revision > current.revision ||
      (incoming.revision === current.revision && incoming.actor > current.actor)
      ? incoming : current;
  }

  return { initial, remaining, phase, change, merge };
})();
