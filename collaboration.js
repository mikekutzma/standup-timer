function connectCollaboration(room, { getState, receiveState, onPeers, onError }) {
  const timer = room.makeAction("timer-v1");
  const cursor = room.makeAction("cursor-v1");
  const peers = new Set();
  const cursors = new Map();
  const layer = document.querySelector("#cursors");
  let position = null;
  let pointerTimer = 0;

  function send(action, data, target) {
    action.send(data, { target }).catch(onError);
  }

  function removeCursor(peerId) {
    cursors.get(peerId)?.element.remove();
    cursors.delete(peerId);
  }

  timer.onMessage = (state) => receiveState(state);
  cursor.onMessage = (point, { peerId }) => {
    if (point === null) {
      removeCursor(peerId);
      return;
    }
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return;

    let remote = cursors.get(peerId);
    if (!remote) {
      const element = document.createElement("div");
      element.className = "peer-cursor";
      const arrow = document.createElement("span");
      arrow.className = "peer-cursor-arrow";
      const label = document.createElement("span");
      label.className = "peer-cursor-label";
      label.textContent = `Guest ${peerId.slice(0, 4)}`;
      let hue = 0;
      for (const char of peerId) hue = (hue * 31 + char.charCodeAt(0)) % 360;
      element.style.setProperty("--peer-color", `hsl(${hue} 85% 72%)`);
      element.append(arrow, label);
      layer.append(element);
      remote = { element, lastSeen: 0 };
      cursors.set(peerId, remote);
    }
    remote.element.style.left = `${point.x * 100}%`;
    remote.element.style.top = `${point.y * 100}%`;
    remote.lastSeen = Date.now();
  };

  room.onPeerJoin = (peerId) => {
    peers.add(peerId);
    onPeers(peers.size);
    send(timer, getState(), peerId);
    send(cursor, position, peerId);
  };
  room.onPeerLeave = (peerId) => {
    peers.delete(peerId);
    removeCursor(peerId);
    onPeers(peers.size);
  };

  function move(event) {
    if (event.pointerType === "touch") return;
    position = {
      x: Math.max(0, Math.min(1, event.clientX / window.innerWidth)),
      y: Math.max(0, Math.min(1, event.clientY / window.innerHeight)),
    };
    if (pointerTimer) return;
    pointerTimer = setTimeout(() => {
      pointerTimer = 0;
      send(cursor, position);
    }, 50);
  }

  function hide() {
    clearTimeout(pointerTimer);
    pointerTimer = 0;
    position = null;
    send(cursor, null);
  }

  function visibility() {
    if (document.hidden) hide();
    else send(timer, getState());
  }

  document.addEventListener("pointermove", move);
  document.documentElement.addEventListener("pointerleave", hide);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("blur", hide);
  window.addEventListener("resize", hide);

  // Periodic snapshots also reconcile peers after a temporary network partition.
  const heartbeat = setInterval(() => {
    send(timer, getState());
    send(cursor, position);
    for (const [peerId, remote] of cursors) {
      if (Date.now() - remote.lastSeen > 15_000) removeCursor(peerId);
    }
  }, 5_000);
  onPeers(0);

  return {
    publish: (state) => send(timer, state),
    close() {
      clearInterval(heartbeat);
      clearTimeout(pointerTimer);
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", hide);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", hide);
      window.removeEventListener("resize", hide);
      room.onPeerJoin = null;
      room.onPeerLeave = null;
      timer.onMessage = null;
      cursor.onMessage = null;
      for (const peerId of cursors.keys()) removeCursor(peerId);
      room.leave().catch(onError);
    },
  };
}
